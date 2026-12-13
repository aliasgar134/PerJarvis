import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { createServer, type AddressInfo, type Server, type Socket } from 'node:net';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import {
  WyomingClient,
  WyomingError,
  WyomingEventDecoder,
  decodeWyomingEvent,
  encodeWyomingEvent,
  createWyomingClient,
  WYOMING_DEFAULT_PORTS,
  WYOMING_PROTOCOL_VERSION,
  type WyomingEvent,
} from '../lib/voice/wyoming.ts';

/* ------------------------------------------------------------------ */
/* Wire codec                                                          */
/* ------------------------------------------------------------------ */

test('encodeWyomingEvent serializes header line, data block, and payload in the 1.7.0 format', () => {
  const payload = Buffer.from([0x01, 0x02, 0x03, 0xfe]);
  const bytes = encodeWyomingEvent({
    type: 'audio-chunk',
    data: { rate: 24000, width: 2, channels: 1, note: 'héllo' },
    payload,
  });

  const newline = bytes.indexOf(0x0a);
  const headerLine = bytes.toString('utf8', 0, newline);
  const header = JSON.parse(headerLine);
  assert.equal(header.type, 'audio-chunk');
  assert.equal(header.version, WYOMING_PROTOCOL_VERSION);
  assert.equal(header.data_length, Buffer.byteLength(JSON.stringify({ rate: 24000, width: 2, channels: 1, note: 'héllo' }), 'utf8'));
  assert.equal(header.payload_length, payload.length);

  const dataBytes = bytes.subarray(newline + 1, newline + 1 + header.data_length);
  assert.deepEqual(JSON.parse(dataBytes.toString('utf8')), { rate: 24000, width: 2, channels: 1, note: 'héllo' });
  assert.deepEqual(bytes.subarray(newline + 1 + header.data_length), payload);
});

test('encodeWyomingEvent omits empty data/payload, including null-ish payloads', () => {
  const bytes = encodeWyomingEvent({ type: 'audio-stop', data: {}, payload: Buffer.alloc(0) });
  const newline = bytes.indexOf(0x0a);
  const header = JSON.parse(bytes.toString('utf8', 0, newline));
  assert.equal(header.type, 'audio-stop');
  assert.equal(header.data_length, undefined);
  assert.equal(header.payload_length, undefined);
  assert.equal(bytes.length, newline + 1);
});

test('encodeWyomingEvent rejects non-serializable data and invalid events', () => {
  assert.throws(() => encodeWyomingEvent({ type: '', data: {} }), (error: unknown) => error instanceof WyomingError && error.kind === 'validation');
  // An empty data object is valid (it simply omits the data block), as in the official writer.
  const empty = encodeWyomingEvent({ type: 'audio-stop', data: {} });
  assert.equal(JSON.parse(empty.toString('utf8', 0, empty.indexOf(0x0a))).data_length, undefined);
  const circular: Record<string, unknown> = {};
  circular.self = circular;
  assert.throws(() => encodeWyomingEvent({ type: 'x', data: circular }), (error: unknown) => error instanceof WyomingError && error.kind === 'validation');
  const arrayData = [1, 2, 3] as never;
  assert.throws(() => encodeWyomingEvent({ type: 'x', data: arrayData }), (error: unknown) => error instanceof WyomingError && error.kind === 'validation');
});

test('decodeWyomingEvent round-trips an encoded event', () => {
  const event: WyomingEvent = {
    type: 'transcript',
    data: { text: 'hello world', language: 'en' },
    payload: Buffer.from([1, 2, 3]),
  };
  const decoded = decodeWyomingEvent(encodeWyomingEvent(event));
  assert.equal(decoded.type, 'transcript');
  assert.equal(decoded.data?.text, 'hello world');
  assert.deepEqual(decoded.payload, Buffer.from([1, 2, 3]));
});

test('decodeWyomingEvent tolerates inline data in the header and merges the data block', () => {
  const header = { type: 'info', version: '1.7.0', data: { a: 1, ignore: 'inline' }, data_length: 13 };
  // data block JSON is {"b":2} — 10 bytes — so fix the header to match
  const block = Buffer.from('{"b":2}', 'utf8');
  const bytes = Buffer.concat([Buffer.from(JSON.stringify({ type: 'info', version: '1.7.0', data: { a: 1 }, data_length: block.length }) + '\n', 'utf8'), block]);
  void header;
  const decoded = decodeWyomingEvent(bytes);
  assert.equal(decoded.data?.a, 1);
  assert.equal(decoded.data?.b, 2);
  assert.equal(decoded.data?.ignore, undefined);
});

test('decoder feeds bytes incrementally and waits for incomplete events', () => {
  const bytes = encodeWyomingEvent({ type: 'audio-stop', data: {} });
  const decoder = new WyomingEventDecoder();
  assert.deepEqual(decoder.feed(bytes.subarray(0, 10)), []);
  // Feeding more bytes + a trailing second event works.
  const second = encodeWyomingEvent({ type: 'info', data: { wake: true } });
  const events = decoder.feed(bytes.subarray(10));
  assert.equal(events.length, 1);
  assert.equal(events[0].type, 'audio-stop');
  const events2 = decoder.feed(second);
  assert.equal(events2.length, 1);
  assert.equal(events2[0].type, 'info');
});

test('decoder rejects malformed headers, missing types, oversized blocks, and bad payload lengths', () => {
  const decoder = new WyomingEventDecoder();
  assert.throws(() => decoder.feed(Buffer.from('not json\n', 'utf8')), (error: unknown) => error instanceof WyomingError && error.kind === 'protocol');

  const missingType = new WyomingEventDecoder();
  assert.throws(() => missingType.feed(Buffer.from('{"version":"1.7.0"}\n', 'utf8')), (error: unknown) => error instanceof WyomingError);

  const huge = new WyomingEventDecoder(100, 100, 100);
  assert.throws(() => huge.feed(Buffer.from('x'.repeat(101) + '\n', 'utf8')), (error: unknown) => error instanceof WyomingError);

  const badLen = new WyomingEventDecoder();
  assert.throws(
    () => badLen.feed(Buffer.from('{"type":"x","data_length":"not-a-number"}\n', 'utf8')),
    (error: unknown) => error instanceof WyomingError && error.kind === 'protocol',
  );

  const tooBig = new WyomingEventDecoder(65536, 4, 4);
  // data block of 5 bytes exceeds the 4-byte cap
  const bytes = Buffer.concat([Buffer.from('{"type":"x","data_length":5}\n', 'utf8'), Buffer.from('12345', 'utf8')]);
  assert.throws(() => tooBig.feed(bytes), (error: unknown) => error instanceof WyomingError && error.kind === 'protocol');
});

test('decodeWyomingEvent rejects buffers that hold more than one complete event', () => {
  const first = encodeWyomingEvent({ type: 'a' });
  const second = encodeWyomingEvent({ type: 'b' });
  assert.throws(() => decodeWyomingEvent(Buffer.concat([first, second])), (error: unknown) => error instanceof WyomingError && error.kind === 'protocol');
});


test('decodeWyomingEvent decodes the Python reference fixture (byte-level parity)', () => {
  const fixturePath = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'mcp-server', 'tests', 'fixtures', 'transcript.wire');
  const raw = readFileSync(fixturePath);
  const decoded = decodeWyomingEvent(raw);
  assert.equal(decoded.type, 'transcript');
  assert.equal(decoded.data?.text, 'héllo world');
  assert.equal(decoded.data?.language, 'en');
  assert.deepEqual(decoded.payload, Buffer.from([0x01, 0x02, 0x03, 0xfe, 0x00]));
});

/* ------------------------------------------------------------------ */
/* Wyoming client against an in-process mock server                    */
/* ------------------------------------------------------------------ */

class MockConnection {
  readonly received: Array<{ event: WyomingEvent; index: number }> = [];
  private decoder = new WyomingEventDecoder();

  private readonly socket: Socket;

  constructor(socket: Socket) {
    this.socket = socket;
    socket.on('data', (chunk: Buffer) => {
      for (const event of this.decoder.feed(chunk)) {
        this.received.push({ event, index: this.received.length });
      }
    });
  }

  send(event: WyomingEvent): void {
    this.socket.write(encodeWyomingEvent(event));
  }

  writeRaw(bytes: Buffer | string): void {
    this.socket.write(typeof bytes === 'string' ? Buffer.from(bytes, 'utf8') : bytes);
  }

  destroy(): void {
    this.socket.destroy();
  }
}

class MockWyomingServer {
  private server: Server | undefined;
  readonly connections = new Set<MockConnection>();
  errors: Error[] = [];
  port = 0;

  private readonly onConnection?: (conn: MockConnection, server: MockWyomingServer) => Promise<void>;

  constructor(onConnection?: (conn: MockConnection, server: MockWyomingServer) => Promise<void>) {
    this.onConnection = onConnection;
  }

  async start(): Promise<void> {
    this.server = createServer(socket => {
      const conn = new MockConnection(socket);
      this.connections.add(conn);
      socket.once('close', () => this.connections.delete(conn));
      if (this.onConnection) {
        Promise.resolve(this.onConnection(conn, this)).catch(error => {
          this.errors.push(error instanceof Error ? error : new Error(String(error)));
        });
      }
    });
    await new Promise<void>((resolve, reject) => {
      this.server!.once('error', reject);
      this.server!.listen(0, '127.0.0.1', () => {
        const address = this.server!.address() as AddressInfo;
        this.port = address.port;
        resolve();
      });
    });
  }

  /** Wait until the client has received at least count events from the server. */
  async waitForReceived(conn: MockConnection, count: number, timeoutMs = 5000): Promise<void> {
    const start = Date.now();
    while (conn.received.length < count) {
      if (Date.now() - start > timeoutMs) {
        throw new Error(`Timed out waiting for ${count} events, got ${conn.received.length}`);
      }
      await new Promise(resolve => setTimeout(resolve, 5));
    }
  }

  async stop(): Promise<void> {
    for (const conn of [...this.connections]) conn.destroy();
    await new Promise<void>(resolve => {
      if (!this.server) return resolve();
      this.server.close(() => resolve());
      setTimeout(resolve, 200);
    });
  }
}

test('describe() against a live in-process server', async () => {
  const server = new MockWyomingServer(async (conn) => {
    await server.waitForReceived(conn, 1);
    conn.send({ type: 'info', data: { asr: { models: [] }, tts: { models: [] } } });
  });
  await server.start();
  try {
    const client = new WyomingClient({ host: '127.0.0.1', port: server.port, readTimeoutMs: 5000 });
    const info = await client.describe();
    assert.deepEqual(info, { asr: { models: [] }, tts: { models: [] } });
    await client.disconnect();
  } finally {
    assert.deepEqual(server.errors, [], 'server-side handler errors');
    await server.stop();
  }
});

test('client describe() throws a response error when the service answers with the wrong event', async () => {
  const server = new MockWyomingServer(async (conn) => {
    await server.waitForReceived(conn, 1);
    conn.send({ type: 'audio-start', data: { rate: 24000, width: 2, channels: 1 } });
  });
  await server.start();
  try {
    const client = new WyomingClient({ host: '127.0.0.1', port: server.port, readTimeoutMs: 5000 });
    await assert.rejects(client.describe(), (error: unknown) => error instanceof WyomingError && error.kind === 'response');
    await client.disconnect();
  } finally {
    assert.deepEqual(server.errors, [], 'server-side handler errors');
    await server.stop();
  }
});

test('synthesize() assembles PCM audio chunks and validates the format', async () => {
  const chunkA = Buffer.from([0x01, 0x02, 0x03, 0x04]);
  const chunkB = Buffer.from([0x05, 0x06]);

  const server = new MockWyomingServer(async (conn) => {
    await server.waitForReceived(conn, 1);
    const [event] = conn.received;
    assert.equal(event.event.type, 'synthesize');
    assert.equal(event.event.data?.text, 'hello world');

    conn.send({ type: 'audio-start', data: { rate: 24000, width: 2, channels: 1 } });
    conn.send({ type: 'audio-chunk', data: { rate: 24000, width: 2, channels: 1 }, payload: chunkA });
    conn.send({ type: 'audio-chunk', data: { rate: 24000, width: 2, channels: 1 }, payload: chunkB });
    conn.send({ type: 'audio-stop' });
  });
  await server.start();
  try {
    const client = new WyomingClient({ host: '127.0.0.1', port: server.port, readTimeoutMs: 5000 });
    const result = await client.synthesize('hello world');
    assert.equal(result.rate, 24000);
    assert.equal(result.width, 2);
    assert.equal(result.channels, 1);
    assert.deepEqual(result.audio, Buffer.concat([chunkA, chunkB]));
    await client.disconnect();
  } finally {
    assert.deepEqual(server.errors, [], 'server-side handler errors');
    await server.stop();
  }
});

test('synthesize() rejects empty text before touching the network', async () => {
  const client = new WyomingClient({ host: '127.0.0.1', port: 1 });
  await assert.rejects(client.synthesize(''), (error: unknown) => error instanceof WyomingError && error.kind === 'validation');
  await client.disconnect();
});

test('transcribe() sends transcribe + audio and returns the transcript text', async () => {
  const audio = Buffer.from([0x10, 0x20, 0x30, 0x40]);

  const server = new MockWyomingServer(async (conn) => {
    await server.waitForReceived(conn, 4);
    const types = conn.received.map(r => r.event.type);
    assert.deepEqual(types, ['transcribe', 'audio-start', 'audio-chunk', 'audio-stop']);
    assert.equal(conn.received[1].event.data?.rate, 16000);
    assert.deepEqual(conn.received[2].event.payload, audio);

    conn.send({ type: 'transcript', data: { text: 'open the door', language: 'en' } });
  });
  await server.start();
  try {
    const client = new WyomingClient({ host: '127.0.0.1', port: server.port, readTimeoutMs: 5000 });
    const result = await client.transcribe(audio, { rate: 16000, width: 2, channels: 1, language: 'en' });
    assert.equal(result.text, 'open the door');
    assert.equal(result.language, 'en');
    await client.disconnect();
  } finally {
    assert.deepEqual(server.errors, [], 'server-side handler errors');
    await server.stop();
  }
});

test('detectWakeWord() returns detection when the service reports one', async () => {
  const chunk = Buffer.from([0x01, 0x02]);

  const server = new MockWyomingServer(async (conn) => {
    await server.waitForReceived(conn, 4);
    const types = conn.received.map(r => r.event.type);
    assert.deepEqual(types, ['detect', 'audio-start', 'audio-chunk', 'audio-stop']);
    conn.send({ type: 'detection', data: { name: 'jarvis' } });
  });
  await server.start();
  try {
    const client = new WyomingClient({ host: '127.0.0.1', port: server.port, readTimeoutMs: 5000 });
    const result = await client.detectWakeWord([chunk], { rate: 16000, width: 2, channels: 1, names: ['jarvis'] });
    assert.equal(result.detected, true);
    assert.equal(result.name, 'jarvis');
    await client.disconnect();
  } finally {
    assert.deepEqual(server.errors, [], 'server-side handler errors');
    await server.stop();
  }
});

test('detectWakeWord() returns not-detected when the service reports none', async () => {
  const server = new MockWyomingServer(async (conn) => {
    await server.waitForReceived(conn, 4);
    conn.send({ type: 'not-detected' });
  });
  await server.start();
  try {
    const client = new WyomingClient({ host: '127.0.0.1', port: server.port, readTimeoutMs: 5000 });
    const result = await client.detectWakeWord([Buffer.from([0x01])], { rate: 16000, width: 2, channels: 1 });
    assert.equal(result.detected, false);
    await client.disconnect();
  } finally {
    assert.deepEqual(server.errors, [], 'server-side handler errors');
    await server.stop();
  }
});

test('client surfaces a read timeout when the service never responds', async () => {
  const server = new MockWyomingServer(async () => { /* never sends anything */ });
  await server.start();
  try {
    const client = new WyomingClient({ host: '127.0.0.1', port: server.port, readTimeoutMs: 100 });
    await assert.rejects(client.describe(), (error: unknown) => error instanceof WyomingError && error.kind === 'timeout');
    await client.disconnect();
  } finally {
    assert.deepEqual(server.errors, [], 'server-side handler errors');
    await server.stop();
  }
});

test('client surfaces a protocol error when the service sends garbage', async () => {
  const server = new MockWyomingServer(async (conn) => {
    await server.waitForReceived(conn, 1);
    conn.writeRaw('not-a-wyoming-line\n');
  });
  await server.start();
  try {
    const client = new WyomingClient({ host: '127.0.0.1', port: server.port, readTimeoutMs: 5000 });
    await assert.rejects(client.describe(), (error: unknown) => error instanceof WyomingError && error.kind === 'protocol');
    await client.disconnect();
  } finally {
    assert.deepEqual(server.errors, [], 'server-side handler errors');
    await server.stop();
  }
});

test('client surfaces a connection error when the service is unavailable', async () => {
  // Port 1 is reserved; connecting should fail fast.
  const client = new WyomingClient({ host: '127.0.0.1', port: 1, connectTimeoutMs: 500 });
  await assert.rejects(client.describe(), (error: unknown) => error instanceof WyomingError && error.kind === 'connection');
});

test('createWyomingClient wires the default port for the service kind', () => {
  const client = createWyomingClient('tts', '127.0.0.1');
  assert.equal(client['options'].port, WYOMING_DEFAULT_PORTS.tts);
  const stt = createWyomingClient('stt', '127.0.0.1');
  assert.equal(stt['options'].port, WYOMING_DEFAULT_PORTS.stt);
  const wake = createWyomingClient('wake', '127.0.0.1');
  assert.equal(wake['options'].port, WYOMING_DEFAULT_PORTS.wake);
});

test('client constructor validates host and port', () => {
  assert.throws(() => new WyomingClient({ host: '', port: 10200 }), (error: unknown) => error instanceof WyomingError);
  assert.throws(() => new WyomingClient({ host: '127.0.0.1', port: 0 }), (error: unknown) => error instanceof WyomingError);
  assert.throws(() => new WyomingClient({ host: '127.0.0.1', port: 65536 }), (error: unknown) => error instanceof WyomingError);
});
