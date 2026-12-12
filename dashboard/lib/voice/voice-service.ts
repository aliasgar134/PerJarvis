/**
 * Voice service adapter — the honest bridge between the dashboard and a
 * Wyoming-speaking service (Piper TTS, whisper.cpp STT, openWakeWord wake word).
 *
 * Pure configuration/wrapping code: no env secrets, no network I/O beyond the
 * Wyoming TCP client itself. When the voice host is not configured the
 * adapter reports `notConfigured` instead of pretending to work.
 *
 * Server-side only (imports the Wyoming client, which uses `node:net`).
 */

import {
  WyomingClient,
  WyomingError,
  createWyomingClient,
  WYOMING_DEFAULT_PORTS,
  type WyomingPortKind,
  type WyomingInfo,
  type WyomingClientOptions,
  type SynthesizeResult,
  type TranscribeResult,
  type WakeDetectionResult,
} from './wyoming.ts';

export { WyomingError };

export type VoiceKind = WyomingPortKind;

export interface VoiceServiceConfig {
  /** Host of the Wyoming service (e.g. "127.0.0.1", "192.168.1.10"). */
  host?: string;
  /** TCP ports per kind; default to the Wyoming standard ports. */
  ttsPort?: number;
  sttPort?: number;
  wakePort?: number;
  connectTimeoutMs?: number;
  readTimeoutMs?: number;
}

export class VoiceServiceNotConfiguredError extends Error {
  readonly kind: VoiceKind;

  constructor(kind: VoiceKind) {
    super(`Voice service "${kind}" is not configured — set WYOMING_HOST (and optionally WYOMING_${kind.toUpperCase()}_PORT)`);
    this.name = 'VoiceServiceNotConfiguredError';
    this.kind = kind;
  }
}

/** Read voice service configuration from the environment (server-side only). */
export function voiceServiceConfigFromEnv(
  env: Record<string, string | undefined> = process.env as Record<string, string | undefined>,
): VoiceServiceConfig {
  const host = env.WYOMING_HOST?.trim();
  const port = (raw: string | undefined, kind: string): number | undefined => {
    if (raw === undefined || raw.trim() === '') return undefined;
    const n = Number(raw);
    if (!Number.isSafeInteger(n) || n < 1 || n > 65535) {
      throw new Error(`Invalid ${kind} port "${raw}" — expected an integer between 1 and 65535`);
    }
    return n;
  };
  const timeout = (raw: string | undefined, kind: string): number | undefined => {
    if (raw === undefined || raw.trim() === '') return undefined;
    const n = Number(raw);
    if (!Number.isSafeInteger(n) || n <= 0) {
      throw new Error(`Invalid ${kind} — expected a positive integer (milliseconds)`);
    }
    return n;
  };
  return {
    host: host || undefined,
    ttsPort: port(env.WYOMING_TTS_PORT, 'WYOMING_TTS_PORT'),
    sttPort: port(env.WYOMING_STT_PORT, 'WYOMING_STT_PORT'),
    wakePort: port(env.WYOMING_WAKE_PORT, 'WYOMING_WAKE_PORT'),
    connectTimeoutMs: timeout(env.WYOMING_CONNECT_TIMEOUT_MS, 'WYOMING_CONNECT_TIMEOUT_MS'),
    readTimeoutMs: timeout(env.WYOMING_READ_TIMEOUT_MS, 'WYOMING_READ_TIMEOUT_MS'),
  };
}

/**
 * One adapter per Wyoming service kind. Use `isConfigured()` before calling;
 * it throws VoiceServiceNotConfiguredError if the host is absent, so callers
 * can surface "not configured" instead of a confusing network error.
 */
export class VoiceService {
  readonly kind: VoiceKind;
  private readonly host: string | undefined;
  private readonly client: WyomingClient;

  constructor(
    kind: VoiceKind,
    config: VoiceServiceConfig,
    createClient: (kind: VoiceKind, host: string, overrides?: Partial<WyomingClientOptions>) => WyomingClient = createWyomingClient,
  ) {
    this.kind = kind;
    this.host = config.host?.trim() || undefined;
    const port = this.portFor(kind, config);
    this.client = createClient(kind, this.host ?? '127.0.0.1', {
      port,
      connectTimeoutMs: config.connectTimeoutMs,
      readTimeoutMs: config.readTimeoutMs,
    });
  }

  private portFor(kind: VoiceKind, config: VoiceServiceConfig): number {
    const port =
      kind === 'tts' ? config.ttsPort : kind === 'stt' ? config.sttPort : config.wakePort;
    return port ?? WYOMING_DEFAULT_PORTS[kind];
  }

  isConfigured(): boolean {
    return this.host !== undefined && this.host.length > 0;
  }

  private requireConfigured(): void {
    if (!this.isConfigured()) throw new VoiceServiceNotConfiguredError(this.kind);
  }

  /** Send the `describe` request and return the service's advertised capabilities. */
  async describe(): Promise<WyomingInfo> {
    this.requireConfigured();
    return this.client.describe();
  }

  /** Synthesize speech from text. Returns the full PCM audio. */
  async synthesize(text: string, opts: { voiceName?: string; voiceLanguage?: string; timeoutMs?: number } = {}): Promise<SynthesizeResult> {
    this.requireConfigured();
    return this.client.synthesize(text, opts);
  }

  /** Transcribe PCM audio into text. */
  async transcribe(
    audio: Buffer | Uint8Array,
    opts: { rate: number; width: number; channels: number; language?: string; name?: string; timeoutMs?: number },
  ): Promise<TranscribeResult> {
    this.requireConfigured();
    return this.client.transcribe(audio, opts);
  }

  /** Detect a wake word in PCM audio chunks. */
  async detectWakeWord(
    chunks: Array<Buffer | Uint8Array>,
    opts: { rate: number; width: number; channels: number; names?: string[]; timeoutMs?: number },
  ): Promise<WakeDetectionResult> {
    this.requireConfigured();
    return this.client.detectWakeWord(chunks, opts);
  }

  async disconnect(): Promise<void> {
    await this.client.disconnect();
  }
}

/** Build one adapter for a voice kind from an environment-derived config. */
export function createVoiceService(
  kind: VoiceKind,
  config: VoiceServiceConfig,
  createClient?: (kind: VoiceKind, host: string, overrides?: Partial<WyomingClientOptions>) => WyomingClient,
): VoiceService {
  return new VoiceService(kind, config, createClient);
}
