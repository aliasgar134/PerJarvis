import assert from 'node:assert/strict';
import test from 'node:test';
import {
  VoiceService,
  VoiceServiceNotConfiguredError,
  voiceServiceConfigFromEnv,
  createVoiceService,
} from '../lib/voice/voice-service.ts';
import { WYOMING_DEFAULT_PORTS, type WyomingClientOptions } from '../lib/voice/wyoming.ts';

test('voiceServiceConfigFromEnv parses and validates values', () => {
  assert.deepEqual(voiceServiceConfigFromEnv({}), {
    host: undefined,
    ttsPort: undefined,
    sttPort: undefined,
    wakePort: undefined,
    connectTimeoutMs: undefined,
    readTimeoutMs: undefined,
  });

  const parsed = voiceServiceConfigFromEnv({
    WYOMING_HOST: '  192.168.1.10  ',
    WYOMING_TTS_PORT: '10201',
    WYOMING_STT_PORT: '10301',
    WYOMING_WAKE_PORT: '10401',
    WYOMING_CONNECT_TIMEOUT_MS: '1500',
    WYOMING_READ_TIMEOUT_MS: '30000',
  });
  assert.deepEqual(parsed, {
    host: '192.168.1.10',
    ttsPort: 10201,
    sttPort: 10301,
    wakePort: 10401,
    connectTimeoutMs: 1500,
    readTimeoutMs: 30000,
  });

  assert.throws(() => voiceServiceConfigFromEnv({ WYOMING_TTS_PORT: '0' }), /WYOMING_TTS_PORT/);
  assert.throws(() => voiceServiceConfigFromEnv({ WYOMING_STT_PORT: '65536' }), /WYOMING_STT_PORT/);
  assert.throws(() => voiceServiceConfigFromEnv({ WYOMING_CONNECT_TIMEOUT_MS: '0' }), /WYOMING_CONNECT_TIMEOUT_MS/);
});

test('an unconfigured service reports not-configured and fails loudly instead of network-erroring', async () => {
  const service = createVoiceService('tts', {});
  assert.equal(service.isConfigured(), false);
  await assert.rejects(service.describe(), (error: unknown) => error instanceof VoiceServiceNotConfiguredError);
  await assert.rejects(service.synthesize('hello'), (error: unknown) => error instanceof VoiceServiceNotConfiguredError);
  await assert.rejects(
    service.transcribe(Buffer.from([1, 2, 3]), { rate: 16000, width: 2, channels: 1 }),
    (error: unknown) => error instanceof VoiceServiceNotConfiguredError,
  );
  await assert.rejects(
    service.detectWakeWord([Buffer.from([1])], { rate: 16000, width: 2, channels: 1 }),
    (error: unknown) => error instanceof VoiceServiceNotConfiguredError,
  );
});

test('a configured service delegates to the Wyoming client with the expected defaults', async () => {
  const calls: Array<{ kind: string; host: string; options: Record<string, unknown> }> = [];
  const fakeClient = {
    describe: async () => ({ tts: { models: [] } }),
    synthesize: async (text: string) => ({ audio: Buffer.from([1]), rate: 24000, width: 2, channels: 1, text }),
    transcribe: async () => ({ text: 'hello' }),
    detectWakeWord: async () => ({ detected: true, name: 'jarvis' }),
    disconnect: async () => undefined,
  };
  const createClient = (kind: string, host: string, overrides?: Partial<WyomingClientOptions>) => {
    calls.push({ kind, host, options: { ...overrides } });
    return fakeClient as never;
  };

  const service = createVoiceService('tts', { host: '127.0.0.1' }, createClient);
  assert.equal(service.isConfigured(), true);

  await service.describe();
  assert.deepEqual(calls[0], { kind: 'tts', host: '127.0.0.1', options: { port: WYOMING_DEFAULT_PORTS.tts, connectTimeoutMs: undefined, readTimeoutMs: undefined } });

  const tts = createVoiceService('stt', { host: '127.0.0.1' }, createClient);
  await tts.transcribe(Buffer.from([1, 2]), { rate: 16000, width: 2, channels: 1 });
  assert.equal(calls[1].options.port, WYOMING_DEFAULT_PORTS.stt);

  const wake = createVoiceService('wake', { host: '127.0.0.1', wakePort: 10401 }, createClient);
  await wake.detectWakeWord([Buffer.from([1])], { rate: 16000, width: 2, channels: 1 });
  assert.equal(calls[2].options.port, 10401);

  // Optional per-kind ports are honored.
  const ttsWithPort = createVoiceService('tts', { host: '127.0.0.1', ttsPort: 10201 }, createClient);
  await ttsWithPort.synthesize('hi');
  assert.equal(calls[3].options.port, 10201);
});
