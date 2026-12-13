/**
 * Wyoming protocol 1.7.0 client — pure, testable TypeScript.
 *
 * Wire format (per the Wyoming 1.7.0 spec, see OHF-Voice/wyoming):
 *   - One event = one newline-terminated JSON header line (UTF-8).
 *     The header carries `type`, `version`, optional `data_length`
 *     (bytes of UTF-8 JSON data block) and optional `payload_length`
 *     (bytes of raw binary payload). An optional inline `data` object is
 *     also tolerated on read and merged with the block, as in the
 *     official implementation.
 *   - Optional data block: `data_length` bytes of JSON (merged into `data`).
 *   - Optional binary payload: `payload_length` raw bytes (e.g. PCM audio).
 *
 * This module deliberately avoids any framework imports and browser access.
 * It is Node-only (uses `node:net`); server-side modules (route handlers,
 * scripts) are the intended consumers. Client components must not import it.
 *
 * Event flows implemented (Wyoming 1.7.0, OHF-Voice/wyoming README):
 *   - describe -> info
 *   - transcribe -> audio-start -> audio-chunk -> audio-stop -> transcript
 *   - synthesize -> audio-start(+audio-chunk*) -> audio-stop
 *   - detect -> audio-start -> audio-chunk* -> audio-stop -> detection | not-detected
 */

import { Socket } from 'node:net';

export const WYOMING_PROTOCOL_VERSION = '1.7.0';

/** Default TCP ports for Wyoming services. */
export const WYOMING_DEFAULT_PORTS = {
  /** Piper TTS */
  tts: 10200,
  /** whisper.cpp STT */
  stt: 10300,
  /** openWakeWord wake word */
  wake: 10400,
} as const;

export type WyomingPortKind = keyof typeof WYOMING_DEFAULT_PORTS;

export interface WyomingEvent {
  type: string;
  data?: Record<string, unknown>;
  payload?: Buffer | Uint8Array;
}

export interface WyomingInfo {
  [kind: string]: unknown;
}

export interface SynthesizeResult {
  /** Full PCM audio (the concatenated chunks). */
  audio: Buffer;
  rate: number;
  width: number;
  channels: number;
}

export interface TranscribeResult {
  text: string;
  language?: string;
}

export interface WakeDetectionResult {
  detected: boolean;
  name?: string;
}

export interface WyomingClientOptions {
  host: string;
  port: number;
  /** Milliseconds to wait for the TCP connect. Default 3000. */
  connectTimeoutMs?: number;
  /** Milliseconds to wait for each server event. Default 30000. */
  readTimeoutMs?: number;
  /** Bytes, cap for the single-line JSON header. Default 65536. */
  maxHeaderBytes?: number;
  /** Bytes, cap for the data block. Default 262144 (256 KiB). */
  maxDataBytes?: number;
  /** Bytes, cap for the binary payload. Default 67108864 (64 MiB). */
  maxPayloadBytes?: number;
}

export type WyomingErrorKind = 'validation' | 'connection' | 'timeout' | 'protocol' | 'response';

export class WyomingError extends Error {
  readonly kind: WyomingErrorKind;

  constructor(kind: WyomingErrorKind, message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = 'WyomingError';
    this.kind = kind;
  }
}

/** Validate + clamp a non-negative integer header field. */
function safeLength(value: unknown, field: string): number | undefined {
  if (value === undefined || value === null) return undefined;
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0) {
    throw new WyomingError('protocol', `Wyoming header has a malformed ${field}`);
  }
  return value;
}

/**
 * Serialize one Wyoming event into its exact wire bytes.
 * Mirrors the official writer byte-for-byte.
 */
export function encodeWyomingEvent(event: WyomingEvent, version: string = WYOMING_PROTOCOL_VERSION): Buffer {
  if (typeof event.type !== 'string' || event.type.length === 0 || event.type.length > 128) {
    throw new WyomingError('validation', 'Wyoming event type must be a non-empty string');
  }
  const header: Record<string, unknown> = { type: event.type, version };

  const data = event.data ?? {};
  if (data === null || typeof data !== 'object' || Array.isArray(data)) {
    throw new WyomingError('validation', 'Wyoming event data must be an object');
  }
  const keys = Object.keys(data);
  let dataBytes: Buffer | undefined;
  if (keys.length > 0) {
    let json: string;
    try {
      json = JSON.stringify(data);
    } catch {
      throw new WyomingError('validation', 'Wyoming event data is not JSON-serializable');
    }
    dataBytes = Buffer.from(json, 'utf8');
    header.data_length = dataBytes.length;
  }

  const payload = event.payload === undefined || event.payload === null ? undefined : Buffer.from(event.payload);
  if (payload !== undefined && payload.length > 0) {
    header.payload_length = payload.length;
  }

  const line = Buffer.from(`${JSON.stringify(header)}\n`, 'utf8');
  return Buffer.concat([line, dataBytes ?? Buffer.alloc(0), payload ?? Buffer.alloc(0)]);
}

/**
 * Incremental Wyoming event parser. Feed bytes as they arrive; it returns
 * every complete event it can parse. Throws WyomingError('protocol') on a
 * malformed or oversized header/block. Never throws on incomplete input —
 * it simply returns an empty list and waits for more data.
 */
export class WyomingEventDecoder {
  private buffer: Buffer = Buffer.alloc(0);

  private readonly maxHeaderBytes: number;
  private readonly maxDataBytes: number;
  private readonly maxPayloadBytes: number;

  constructor(
    maxHeaderBytes = 65536,
    maxDataBytes = 262144,
    maxPayloadBytes = 67108864,
  ) {
    this.maxHeaderBytes = maxHeaderBytes;
    this.maxDataBytes = maxDataBytes;
    this.maxPayloadBytes = maxPayloadBytes;
  }

  get pendingBytes(): number {
    return this.buffer.length;
  }

  feed(chunk: Buffer | Uint8Array): WyomingEvent[] {
    this.buffer = this.buffer.length === 0 ? Buffer.from(chunk) : Buffer.concat([this.buffer, Buffer.from(chunk)]);
    const events: WyomingEvent[] = [];

    for (;;) {
      const newline = this.buffer.indexOf(0x0a);
      if (newline === -1) {
        if (this.buffer.length > this.maxHeaderBytes) {
          throw new WyomingError('protocol', 'Wyoming header exceeds the maximum allowed size');
        }
        return events;
      }
      if (newline > this.maxHeaderBytes) {
        throw new WyomingError('protocol', 'Wyoming header exceeds the maximum allowed size');
      }

      const headerBytes = this.buffer.subarray(0, newline);
      const bodyStart = newline + 1;

      let header: Record<string, unknown>;
      try {
        header = JSON.parse(headerBytes.toString('utf8')) as Record<string, unknown>;
      } catch {
        throw new WyomingError('protocol', 'Wyoming header is not valid JSON');
      }
      if (header === null || typeof header !== 'object' || Array.isArray(header)) {
        throw new WyomingError('protocol', 'Wyoming header must be a JSON object');
      }
      if (typeof header.type !== 'string' || header.type.length === 0 || header.type.length > 128) {
        throw new WyomingError('protocol', 'Wyoming header is missing a valid "type"');
      }

      const dataLength = safeLength(header.data_length, 'data_length') ?? 0;
      const payloadLength = safeLength(header.payload_length, 'payload_length') ?? 0;
      if (dataLength > this.maxDataBytes) {
        throw new WyomingError('protocol', 'Wyoming data block exceeds the maximum allowed size');
      }
      if (payloadLength > this.maxPayloadBytes) {
        throw new WyomingError('protocol', 'Wyoming payload exceeds the maximum allowed size');
      }

      const available = this.buffer.length - bodyStart;
      if (available < dataLength + payloadLength) {
        // Incomplete: wait for more bytes. Leave the buffer untouched.
        return events;
      }

      this.buffer = this.buffer.subarray(bodyStart);
      const dataBytes = this.buffer.subarray(0, dataLength);
      const payload = this.buffer.subarray(dataLength, dataLength + payloadLength);
      this.buffer = this.buffer.subarray(dataLength + payloadLength);

      let data: Record<string, unknown> = {};
      if (header.data !== undefined && header.data !== null && typeof header.data === 'object' && !Array.isArray(header.data)) {
        data = header.data as Record<string, unknown>;
      }
      if (dataLength > 0) {
        let block: Record<string, unknown>;
        try {
          block = JSON.parse(dataBytes.toString('utf8')) as Record<string, unknown>;
        } catch {
          throw new WyomingError('protocol', 'Wyoming data block is not valid JSON');
        }
        if (block === null || typeof block !== 'object' || Array.isArray(block)) {
          throw new WyomingError('protocol', 'Wyoming data block must be a JSON object');
        }
        // Same merge rule as the official client: the block wins on conflicts.
        data = { ...data, ...block };
      }

      events.push({
        type: header.type,
        data,
        payload: payloadLength > 0 ? Buffer.from(payload) : undefined,
      });
    }
  }
}

/** Decode a buffer containing exactly one complete Wyoming event. */
export function decodeWyomingEvent(
  data: Buffer | Uint8Array,
  limits?: { maxHeaderBytes?: number; maxDataBytes?: number; maxPayloadBytes?: number },
): WyomingEvent {
  const decoder = new WyomingEventDecoder(
    limits?.maxHeaderBytes ?? 65536,
    limits?.maxDataBytes ?? 262144,
    limits?.maxPayloadBytes ?? 67108864,
  );
  const events = decoder.feed(data);
  if (events.length !== 1 || decoder.pendingBytes > 0) {
    throw new WyomingError('protocol', 'Expected exactly one complete Wyoming event');
  }
  return events[0];
}

/**
 * TCP Wyoming client. `connect()` opens the socket; all reads and writes are
 * serialized internally so a connection carries a single event stream at a
 * time. Do not share one client across concurrent calls.
 */
export class WyomingClient {
  private socket: Socket | undefined;
  private decoder = new WyomingEventDecoder();
  private eventQueue: Array<{ event: WyomingEvent } | { error: WyomingError }> = [];
  private waiters: Array<() => void> = [];
  private failed: WyomingError | undefined;
  private disposed = false;

  private readonly options: WyomingClientOptions;

  constructor(options: WyomingClientOptions) {
    this.options = options;
    if (typeof options.host !== 'string' || !/^[a-zA-Z0-9._:-]{1,253}$/.test(options.host)) {
      throw new WyomingError('validation', 'Wyoming host must be a valid hostname or IP literal');
    }
    if (typeof options.port !== 'number' || !Number.isSafeInteger(options.port) || options.port < 1 || options.port > 65535) {
      throw new WyomingError('validation', 'Wyoming port must be an integer between 1 and 65535');
    }
  }

  get isConnected(): boolean {
    return this.socket !== undefined && !this.socket.destroyed;
  }

  connect(): Promise<void> {
    if (this.socket && !this.socket.destroyed) return Promise.resolve();

    this.eventQueue = [];
    this.failed = undefined;

    const host = this.options.host;
    const port = this.options.port;
    const connectTimeoutMs = this.options.connectTimeoutMs ?? 3000;

    return new Promise((resolve, reject) => {
      let settled = false;
      const socket = new Socket();
      const timer = setTimeout(() => {
        if (settled) return;
        settled = true;
        cleanup();
        socket.destroy();
        reject(new WyomingError('timeout', `Timed out connecting to the Wyoming service (${connectTimeoutMs} ms)`));
      }, connectTimeoutMs);

      const cleanup = () => {
        socket.removeAllListeners();
        clearTimeout(timer);
      };

      socket.once('connect', () => {
        if (settled) return;
        settled = true;
        cleanup();
        this.socket = socket;
        this.attach(socket);
        resolve();
      });
      socket.once('error', error => {
        if (settled) return;
        settled = true;
        cleanup();
        socket.destroy();
        reject(new WyomingError('connection', `Could not connect to the Wyoming service: ${error.message}`));
      });

      socket.connect(port, host);
    });
  }

  private attach(socket: Socket): void {
    this.decoder = new WyomingEventDecoder(
      this.options.maxHeaderBytes ?? 65536,
      this.options.maxDataBytes ?? 262144,
      this.options.maxPayloadBytes ?? 67108864,
    );

    const isCurrent = () => this.socket === socket;

    socket.on('data', (chunk: Buffer) => {
      if (!isCurrent()) return;
      try {
        for (const event of this.decoder.feed(chunk)) {
          this.eventQueue.push({ event });
          this.wakeWaiters();
        }
      } catch (error) {
        if (!isCurrent()) return;
        this.pushError(error instanceof WyomingError ? error : new WyomingError('protocol', 'Malformed Wyoming event from service'));
      }
    });
    socket.on('error', error => {
      if (!isCurrent()) return;
      this.pushError(new WyomingError('connection', `Wyoming service connection error: ${error.message}`));
    });
    socket.on('close', () => {
      if (!isCurrent()) return;
      this.pushError(new WyomingError('connection', 'Wyoming service closed the connection'));
    });
  }

  private pushError(error: WyomingError): void {
    if (this.failed) return;
    this.failed = error;
    this.eventQueue.push({ error });
    this.wakeWaiters();
  }

  private wakeWaiters(): void {
    // Snapshot: waiters may remove themselves as they consume the queue.
    for (const waiter of [...this.waiters]) waiter();
  }

  disconnect(): Promise<void> {
    const socket = this.socket;
    this.socket = undefined;
    this.eventQueue = [];
    // Fail any pending read immediately so the caller does not hang.
    this.failed = new WyomingError('connection', 'Wyoming client disconnected');
    this.wakeWaiters();
    if (!socket) return Promise.resolve();
    return new Promise(resolve => {
      socket.once('close', () => resolve());
      socket.destroy();
      // Do not block forever on an unusual peer.
      setTimeout(resolve, 250).unref();
    });
  }

  private writeEvent(event: WyomingEvent): Promise<void> {
    if (this.disposed) return Promise.reject(new WyomingError('connection', 'Wyoming client is closed'));
    const socket = this.socket;
    if (!socket || socket.destroyed) return Promise.reject(new WyomingError('connection', 'Wyoming client is not connected'));

    const bytes = encodeWyomingEvent(event);
    return new Promise((resolve, reject) => {
      let settled = false;
      const done = (error: Error | undefined) => {
        if (settled) return;
        settled = true;
        socket.off('error', onError);
        if (error) reject(new WyomingError('connection', `Wyoming service write failed: ${error.message}`));
        else resolve();
      };
      const onError = (error: Error) => done(error);
      socket.once('error', onError);
      try {
        socket.write(bytes, 'utf8', () => done(undefined));
      } catch (error) {
        done(error instanceof Error ? error : new Error(String(error)));
      }
    });
  }

  private waitForEvent(timeoutMs: number): Promise<WyomingEvent> {
    return new Promise((resolve, reject) => {
      let settled = false;
      const cleanup = () => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        const idx = this.waiters.indexOf(wake);
        if (idx !== -1) this.waiters.splice(idx, 1);
      };
      const wake = () => {
        if (settled) return;
        const next = this.eventQueue.shift();
        if (next) {
          cleanup();
          if ('error' in next) reject(next.error);
          else resolve(next.event);
          return;
        }
        if (this.failed) {
          cleanup();
          reject(this.failed);
          return;
        }
        // Nothing yet: stay registered so the next data event (or error) re-wakes us.
      };
      const timer = setTimeout(() => {
        if (settled) return;
        cleanup();
        reject(new WyomingError('timeout', `Timed out waiting for a Wyoming event (${timeoutMs} ms)`));
      }, timeoutMs);

      this.waiters.push(wake);
      wake();
    });
  }

  /** Fetch the service description (`describe` -> `info`). */
  async describe(timeoutMs = this.readTimeoutMs()): Promise<WyomingInfo> {
    if (!this.socket || this.socket.destroyed) await this.connect();
    await this.writeEvent({ type: 'describe' });
    const event = await this.waitForEvent(timeoutMs);
    if (event.type !== 'info') {
      throw new WyomingError('response', `Expected an "info" event from the Wyoming service, got "${event.type}"`);
    }
    return event.data as WyomingInfo;
  }

  /** Synthesize speech. Returns the full PCM audio, assembled from the chunks. */
  async synthesize(
    text: string,
    opts: { voiceName?: string; voiceLanguage?: string; timeoutMs?: number } = {},
  ): Promise<SynthesizeResult> {
    if (typeof text !== 'string' || text.length === 0) {
      throw new WyomingError('validation', 'Synthesis text must be a non-empty string');
    }
    if (text.length > 200_000) {
      throw new WyomingError('validation', 'Synthesis text is too long (max 200,000 characters)');
    }
    if (!this.socket || this.socket.destroyed) await this.connect();

    const voice: Record<string, unknown> = {};
    if (opts.voiceName) voice.name = opts.voiceName;
    if (opts.voiceLanguage) voice.language = opts.voiceLanguage;

    const data: Record<string, unknown> = { text };
    if (Object.keys(voice).length > 0) data.voice = voice;

    await this.writeEvent({ type: 'synthesize', data });

    let rate = 0;
    let width = 0;
    let channels = 0;
    const chunks: Buffer[] = [];

    for (;;) {
      const event = await this.waitForEvent(opts.timeoutMs ?? this.readTimeoutMs());
      switch (event.type) {
        case 'audio-start': {
          const r = Number(event.data?.rate);
          const w = Number(event.data?.width);
          const c = Number(event.data?.channels);
          if (!Number.isSafeInteger(r) || r <= 0 || !Number.isSafeInteger(w) || w <= 0 || !Number.isSafeInteger(c) || c <= 0) {
            throw new WyomingError('response', 'Wyoming "audio-start" event has an invalid format');
          }
          rate = r; width = w; channels = c;
          break;
        }
        case 'audio-chunk': {
          if (!event.payload || event.payload.length === 0) {
            throw new WyomingError('response', 'Wyoming "audio-chunk" event carries no payload');
          }
          chunks.push(Buffer.from(event.payload));
          break;
        }
        case 'audio-stop': {
          if (rate === 0) {
            throw new WyomingError('response', 'Wyoming "audio-stop" arrived before "audio-start"');
          }
          return { audio: Buffer.concat(chunks), rate, width, channels };
        }
        default:
          throw new WyomingError('response', `Unexpected Wyoming event during synthesis: "${event.type}"`);
      }
    }
  }

  /** Transcribe PCM audio; the service echoes the sample format in audio-start. */
  async transcribe(
    audio: Buffer | Uint8Array,
    opts: { rate: number; width: number; channels: number; language?: string; name?: string; timeoutMs?: number },
  ): Promise<TranscribeResult> {
    if (!Buffer.isBuffer(audio) && !(audio instanceof Uint8Array)) {
      throw new WyomingError('validation', 'Transcription audio must be a Buffer or Uint8Array');
    }
    if (audio.length === 0) {
      throw new WyomingError('validation', 'Transcription audio must not be empty');
    }
    if (!Number.isSafeInteger(opts.rate) || opts.rate <= 0) throw new WyomingError('validation', 'Audio rate must be a positive integer');
    if (!Number.isSafeInteger(opts.width) || opts.width <= 0) throw new WyomingError('validation', 'Audio width must be a positive integer');
    if (!Number.isSafeInteger(opts.channels) || opts.channels <= 0) throw new WyomingError('validation', 'Audio channels must be a positive integer');
    if (opts.language !== undefined && (typeof opts.language !== 'string' || !/^[a-zA-Z]{2,3}(-[A-Za-z0-9]+)*$/.test(opts.language))) {
      throw new WyomingError('validation', 'Audio language must be a BCP-47-ish tag like "en" or "en-IN"');
    }
    if (!this.socket || this.socket.destroyed) await this.connect();

    const transcribeData: Record<string, unknown> = {};
    if (opts.name) transcribeData.name = opts.name;
    if (opts.language) transcribeData.language = opts.language;
    await this.writeEvent({ type: 'transcribe', data: transcribeData });
    await this.writeEvent({ type: 'audio-start', data: { rate: opts.rate, width: opts.width, channels: opts.channels } });
    await this.writeEvent({
      type: 'audio-chunk',
      data: { rate: opts.rate, width: opts.width, channels: opts.channels },
      payload: Buffer.from(audio),
    });
    await this.writeEvent({ type: 'audio-stop' });

    let text = '';
    for (;;) {
      const event = await this.waitForEvent(opts.timeoutMs ?? this.readTimeoutMs());
      switch (event.type) {
        case 'transcript': {
          const t = event.data?.text;
          const language = typeof event.data?.language === 'string' ? event.data.language : undefined;
          // Streaming services echo a final transcript after streaming chunks; prefer it.
          const finalText = typeof t === 'string' ? (t.length > 0 ? t : text) : text;
          return { text: finalText, ...(language ? { language } : {}) };
        }
        case 'transcript-start':
        case 'transcript-stop':
          break;
        case 'transcript-chunk': {
          const t = event.data?.text;
          if (typeof t === 'string') text += t;
          break;
        }
        default:
          throw new WyomingError('response', `Unexpected Wyoming event during transcription: "${event.type}"`);
      }
    }
  }

  /** Detect a wake word in PCM audio chunks. */
  async detectWakeWord(
    chunks: Array<Buffer | Uint8Array>,
    opts: { rate: number; width: number; channels: number; names?: string[]; timeoutMs?: number },
  ): Promise<WakeDetectionResult> {
    if (!Array.isArray(chunks) || chunks.length === 0) {
      throw new WyomingError('validation', 'Wake detection requires at least one audio chunk');
    }
    for (const chunk of chunks) {
      if (!(chunk instanceof Uint8Array)) {
        throw new WyomingError('validation', 'Each wake detection chunk must be a Buffer or Uint8Array');
      }
    }
    if (!Number.isSafeInteger(opts.rate) || opts.rate <= 0) throw new WyomingError('validation', 'Audio rate must be a positive integer');
    if (!Number.isSafeInteger(opts.width) || opts.width <= 0) throw new WyomingError('validation', 'Audio width must be a positive integer');
    if (!Number.isSafeInteger(opts.channels) || opts.channels <= 0) throw new WyomingError('validation', 'Audio channels must be a positive integer');
    if (opts.names !== undefined && (!Array.isArray(opts.names) || opts.names.some(name => typeof name !== 'string' || name.length === 0))) {
      throw new WyomingError('validation', 'Wake detection names must be an array of non-empty strings');
    }
    if (!this.socket || this.socket.destroyed) await this.connect();

    const detectData: Record<string, unknown> = {};
    if (opts.names !== undefined) detectData.names = opts.names;
    await this.writeEvent({ type: 'detect', data: detectData });
    await this.writeEvent({ type: 'audio-start', data: { rate: opts.rate, width: opts.width, channels: opts.channels } });
    for (const chunk of chunks) {
      await this.writeEvent({
        type: 'audio-chunk',
        data: { rate: opts.rate, width: opts.width, channels: opts.channels },
        payload: Buffer.from(chunk),
      });
    }
    await this.writeEvent({ type: 'audio-stop' });

    for (;;) {
      const event = await this.waitForEvent(opts.timeoutMs ?? this.readTimeoutMs());
      switch (event.type) {
        case 'detection': {
          const name = typeof event.data?.name === 'string' ? event.data.name : undefined;
          return { detected: true, ...(name ? { name } : {}) };
        }
        case 'not-detected':
          return { detected: false };
        default:
          throw new WyomingError('response', `Unexpected Wyoming event during wake detection: "${event.type}"`);
      }
    }
  }

  private readTimeoutMs(): number {
    return this.options.readTimeoutMs ?? 30000;
  }
}

/** Build a client for the given service kind with its default port. */
export function createWyomingClient(
  kind: WyomingPortKind,
  host: string,
  overrides: Partial<WyomingClientOptions> = {},
): WyomingClient {
  const { port, ...rest } = overrides;
  return new WyomingClient({
    host,
    port: port ?? WYOMING_DEFAULT_PORTS[kind],
    ...rest,
  });
}
