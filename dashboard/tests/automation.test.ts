import assert from 'node:assert/strict';
import test from 'node:test';
import {
  MqttAutomationAdapter,
  AutomationError,
  AutomationNotConfiguredError,
  MAX_PAYLOAD_BYTES,
  validateEventName,
  validateTopicPrefix,
  automationConfigFromEnv,
  type MqttClientLike,
} from '../lib/automation/mqtt.ts';

/* ------------------------------------------------------------------ */
/* Validation helpers                                                   */
/* ------------------------------------------------------------------ */

test('validateEventName accepts lowercase dotted names and rejects junk', () => {
  assert.equal(validateEventName('voice.transcribed'), 'voice.transcribed');
  assert.equal(validateEventName('automation'), 'automation');
  assert.equal(validateEventName('x'), 'x');
  assert.throws(() => validateEventName('Voice.Transcribed'), AutomationError);
  assert.throws(() => validateEventName('/voice.transcribed'), AutomationError);
  assert.throws(() => validateEventName('voice.transcribed;'), AutomationError);
  assert.throws(() => validateEventName('voice.transcribed#1'), AutomationError);
  assert.throws(() => validateEventName('a'.repeat(65)), AutomationError);
  assert.throws(() => validateEventName(''), AutomationError);
});

test('validateTopicPrefix accepts segmented prefixes and rejects wildcards/empties', () => {
  assert.equal(validateTopicPrefix('jarvis/v1/automation'), 'jarvis/v1/automation');
  assert.equal(validateTopicPrefix('/jarvis/v1/'), 'jarvis/v1'); // trimmed
  assert.throws(() => validateTopicPrefix('jarvis/v1/' + '#'.repeat(1)), AutomationError);
  assert.throws(() => validateTopicPrefix('a/b//c'), AutomationError);
  assert.throws(() => validateTopicPrefix(''), AutomationError);
  assert.throws(() => validateTopicPrefix('a'.repeat(129)), AutomationError);
});

test('topicFor builds the base topic plus event', () => {
  const adapter = new MqttAutomationAdapter({ url: 'mqtt://127.0.0.1:1883' });
  assert.equal(adapter.topicFor('voice.transcribed'), 'jarvis/v1/automation/voice.transcribed');
  assert.equal(adapter.topicFor('Wake.Detected'.toLowerCase()), 'jarvis/v1/automation/wake.detected');
});

test('isConfigured requires a broker URL', () => {
  assert.equal(new MqttAutomationAdapter({}).isConfigured(), false);
  assert.equal(new MqttAutomationAdapter({ url: '   ' }).isConfigured(), false);
  assert.equal(new MqttAutomationAdapter({ url: 'mqtt://127.0.0.1:1883' }).isConfigured(), true);
});

/* ------------------------------------------------------------------ */
/* Mock broker                                                          */
/* ------------------------------------------------------------------ */

class MockMqttClient implements MqttClientLike {
  private listeners = new Map<string, Array<(...args: any[]) => void>>();
  publishes: Array<{ topic: string; payload: Buffer; opts: Record<string, unknown> }> = [];
  subscribedTopics: string[] = [];
  unsubscribedTopics: string[] = [];
  disconnected = false;
  endCalls = 0;
  subscribeError: Error | null = null;

  constructor(autoConnect = true) {
    if (autoConnect) queueMicrotask(() => this.emit('connect'));
  }

  on(event: string, listener: (...args: any[]) => void): this {
    const list = this.listeners.get(event) ?? [];
    list.push(listener);
    this.listeners.set(event, list);
    return this;
  }

  once(event: string, listener: (...args: any[]) => void): this {
    const onceListener = (...args: any[]) => {
      this.off(event, onceListener);
      listener(...args);
    };
    this.on(event, onceListener);
    return this;
  }

  off(event: string, listener: (...args: any[]) => void): this {
    const list = this.listeners.get(event);
    if (list) this.listeners.set(event, list.filter(l => l !== listener));
    return this;
  }

  emit(event: string, ...args: any[]): void {
    for (const listener of [...(this.listeners.get(event) ?? [])]) listener(...args);
  }

  publish(topic: string, payload: Buffer | string, opts?: Record<string, unknown>, cb?: (err?: Error | null) => void): void {
    const bytes = Buffer.isBuffer(payload) ? payload : Buffer.from(String(payload), 'utf8');
    this.publishes.push({ topic, payload: bytes, opts: opts ?? {} });
    setTimeout(() => {
      // Deliver to local subscribers (like a broker routing within the test).
      for (const topic2 of [...this.subscribedTopics]) {
        if (topic2 === topic) {
          this.emit('message', topic2, bytes);
        }
      }
      cb?.(null);
    }, 0);
  }

  subscribe(topic: string, _opts: Record<string, unknown> | undefined, cb?: (err: Error | null, granted?: Array<{ topic: string; qos: number }>) => void): void {
    setTimeout(() => {
      if (this.subscribeError) {
        cb?.(this.subscribeError);
        return;
      }
      if (!this.subscribedTopics.includes(topic)) this.subscribedTopics.push(topic);
      cb?.(null, [{ topic, qos: 1 }]);
    }, 0);
  }

  unsubscribe(topic: string, _cb?: (err?: Error | null) => void): void {
    this.unsubscribedTopics.push(topic);
    this.subscribedTopics = this.subscribedTopics.filter(t => t !== topic);
  }

  end(_force?: boolean, _opts?: { reconnect?: boolean }, cb?: (err?: Error | null) => void): void {
    this.endCalls++;
    this.disconnected = true;
    cb?.(null);
  }

  disconnect(): void {
    this.end(true, { reconnect: false }, () => undefined);
  }
}

/* ------------------------------------------------------------------ */
/* Adapter behavior                                                     */
/* ------------------------------------------------------------------ */

test('publish sends a JSON envelope to the derived topic with qos 1', async () => {
  const mock = new MockMqttClient();
  const adapter = new MqttAutomationAdapter(
    { url: 'mqtt://127.0.0.1:1883', clientId: 'test-client' },
    () => mock,
  );
  await adapter.connect();
  await adapter.publish('voice.transcribed', { text: 'hello' });

  assert.equal(mock.publishes.length, 1);
  const { topic, payload, opts } = mock.publishes[0];
  assert.equal(topic, 'jarvis/v1/automation/voice.transcribed');
  assert.equal(opts.qos, 1);
  const envelope = JSON.parse(payload.toString('utf8'));
  assert.equal(envelope.type, 'voice.transcribed');
  assert.deepEqual(envelope.payload, { text: 'hello' });
  assert.match(envelope.ts, /^\d{4}-\d{2}-\d{2}T/);
  await adapter.disconnect();
});

test('publish rejects oversized payloads and non-serializable payloads', async () => {
  const mock = new MockMqttClient();
  const adapter = new MqttAutomationAdapter({ url: 'mqtt://127.0.0.1:1883' }, () => mock);
  await adapter.connect();
  const tooBig = { blob: 'x'.repeat(MAX_PAYLOAD_BYTES) };
  await assert.rejects(adapter.publish('voice.transcribed', tooBig), (error: unknown) => error instanceof AutomationError && /too large/.test((error as Error).message));
  const circular: Record<string, unknown> = {};
  circular.self = circular;
  await assert.rejects(adapter.publish('voice.transcribed', circular), (error: unknown) => error instanceof AutomationError && /not JSON-serializable/.test((error as Error).message));
  await adapter.disconnect();
});

test('publish before connect fails with a clear error', async () => {
  const mock = new MockMqttClient();
  const adapter = new MqttAutomationAdapter({ url: 'mqtt://127.0.0.1:1883' }, () => mock);
  await assert.rejects(adapter.publish('voice.transcribed', {}), (error: unknown) => error instanceof AutomationError && /not connected/.test((error as Error).message));
});

test('subscribe delivers parsed messages and unsubscribe removes the handler', async () => {
  const mock = new MockMqttClient();
  const adapter = new MqttAutomationAdapter({ url: 'mqtt://127.0.0.1:1883' }, () => mock);
  await adapter.connect();

  const received: Array<{ event: string; data: Record<string, unknown>; timestamp: string }> = [];
  const unsubscribe = await adapter.subscribe('voice.transcribed', message => received.push(message));

  await adapter.publish('voice.transcribed', { text: 'hi' });
  // Allow the in-process broker to deliver.
  await new Promise(resolve => setTimeout(resolve, 50));
  assert.equal(received.length, 1);
  assert.equal(received[0].event, 'voice.transcribed');
  assert.equal(received[0].data.text, 'hi');

  unsubscribe();
  await adapter.publish('voice.transcribed', { text: 'again' });
  await new Promise(resolve => setTimeout(resolve, 50));
  assert.equal(received.length, 1);
  await adapter.disconnect();
});

test('two subscribers on one topic both receive messages; unsubscribing one keeps the other', async () => {
  const mock = new MockMqttClient();
  const adapter = new MqttAutomationAdapter({ url: 'mqtt://127.0.0.1:1883' }, () => mock);
  await adapter.connect();

  const first: string[] = [];
  const second: string[] = [];
  const unsubscribeFirst = await adapter.subscribe('voice.transcribed', m => first.push(String(m.data.text)));
  await adapter.subscribe('voice.transcribed', m => second.push(String(m.data.text)));

  await adapter.publish('voice.transcribed', { text: 'one' });
  await new Promise(resolve => setTimeout(resolve, 50));
  assert.deepEqual(first, ['one']);
  assert.deepEqual(second, ['one']);

  unsubscribeFirst();
  await adapter.publish('voice.transcribed', { text: 'two' });
  await new Promise(resolve => setTimeout(resolve, 50));
  assert.deepEqual(first, ['one']); // kept from before, not re-delivered
  assert.deepEqual(second, ['one', 'two']);
  await adapter.disconnect();
});

test('the broker sees a single unsubscribe when the last subscriber goes away', async () => {
  const mock = new MockMqttClient();
  const adapter = new MqttAutomationAdapter({ url: 'mqtt://127.0.0.1:1883' }, () => mock);
  await adapter.connect();

  const unsubscribeFirst = await adapter.subscribe('voice.wake', () => undefined);
  const unsubscribeSecond = await adapter.subscribe('voice.wake', () => undefined);
  assert.equal(mock.subscribedTopics.length, 1); // one subscription per topic

  unsubscribeFirst();
  assert.equal(mock.unsubscribedTopics.length, 0); // still one consumer
  unsubscribeSecond();
  assert.equal(mock.unsubscribedTopics.length, 1);
  await adapter.disconnect();
});

test('subscribe error rolls back the handler and rejects', async () => {
  const mock = new MockMqttClient();
  mock.subscribeError = new Error('broker denied subscription');
  const adapter = new MqttAutomationAdapter({ url: 'mqtt://127.0.0.1:1883' }, () => mock);
  await adapter.connect();

  await assert.rejects(adapter.subscribe('voice.wake', () => undefined), (error: unknown) => error instanceof AutomationError && /denied/.test((error as Error).message));
  await adapter.disconnect();
});

test('connect rejects when the broker never confirms', async () => {
  const mock = new MockMqttClient(false); // never emits 'connect'
  const adapter = new MqttAutomationAdapter({ url: 'mqtt://127.0.0.1:1883', connectTimeoutMs: 100 }, () => mock);
  await assert.rejects(adapter.connect(), (error: unknown) => error instanceof AutomationError && /timed out/.test((error as Error).message));
  await adapter.disconnect();
});

test('connect rejects when the broker reports an error', async () => {
  const mock = new MockMqttClient(false);
  const adapter = new MqttAutomationAdapter({ url: 'mqtt://127.0.0.1:1883' }, () => {
    queueMicrotask(() => mock.emit('error', new Error('connection refused')));
    return mock;
  });
  await assert.rejects(adapter.connect(), (error: unknown) => error instanceof AutomationError && /refused/.test((error as Error).message));
  await adapter.disconnect();
});

test('unconfigured adapter reports not-configured and fails loudly', async () => {
  const adapter = new MqttAutomationAdapter({});
  assert.equal(adapter.isConfigured(), false);
  await assert.rejects(adapter.publish('voice.wake', {}), (error: unknown) => error instanceof AutomationNotConfiguredError);
  await assert.rejects(adapter.subscribe('voice.wake', () => undefined), (error: unknown) => error instanceof AutomationNotConfiguredError);
  await assert.rejects(adapter.connect(), (error: unknown) => error instanceof AutomationNotConfiguredError);
});

test('automationConfigFromEnv parses and validates env values', () => {
  assert.deepEqual(automationConfigFromEnv({}), { url: undefined, topicPrefix: undefined, clientId: undefined, connectTimeoutMs: undefined, keepaliveMs: undefined, reconnectPeriodMs: undefined });

  const parsed = automationConfigFromEnv({
    MQTT_URL: '  mqtt://127.0.0.1:1883  ',
    MQTT_TOPIC_PREFIX: 'jarvis/v1/automation',
    MQTT_CLIENT_ID: 'test',
    MQTT_CONNECT_TIMEOUT_MS: '8000',
    MQTT_KEEPALIVE_MS: '30000',
    MQTT_RECONNECT_PERIOD_MS: '1000',
  });
  assert.deepEqual(parsed, {
    url: 'mqtt://127.0.0.1:1883',
    topicPrefix: 'jarvis/v1/automation',
    clientId: 'test',
    connectTimeoutMs: 8000,
    keepaliveMs: 30000,
    reconnectPeriodMs: 1000,
  });

  assert.throws(() => automationConfigFromEnv({ MQTT_CONNECT_TIMEOUT_MS: '0' }), AutomationError);
  assert.throws(() => automationConfigFromEnv({ MQTT_KEEPALIVE_MS: '500' }), AutomationError);
  assert.throws(() => automationConfigFromEnv({ MQTT_RECONNECT_PERIOD_MS: '-1' }), AutomationError);
});
