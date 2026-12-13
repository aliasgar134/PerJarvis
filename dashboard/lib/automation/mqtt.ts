/**
 * Automation adapter — publishes/subscribes to an MQTT broker for
 * dashboard voice/automation events.
 *
 * Node-only (the MQTT client is loaded lazily). Uses the `mqtt` package
 * (mqtt.js 5.16.1, MIT) against any standard broker — e.g. Eclipse
 * Mosquitto 2.1.2 (EPL/EDL). No credentials are stored here; broker URLs
 * come from the environment and never appear in browser code.
 *
 * Wire shape: every published message is a single JSON object:
 *   { "type": "<event>", "ts": "<ISO-8601>", "payload": <event payload> }
 * under the topic `${topicPrefix}/${event}`.
 */

import { createRequire } from 'node:module';

export const DEFAULT_MQTT_TOPIC_PREFIX = 'jarvis/v1/automation';

export const MAX_PAYLOAD_BYTES = 16 * 1024;

export interface MqttAutomationConfig {
  /** Broker URL, e.g. "mqtt://127.0.0.1:1883". Required for a live adapter. */
  url?: string;
  /** Base topic prefix. Default "jarvis/v1/automation". */
  topicPrefix?: string;
  /** MQTT client identifier. */
  clientId?: string;
  /** Seconds to keep the connection alive. */
  keepaliveMs?: number;
  /** Milliseconds to wait for a connection before failing. */
  connectTimeoutMs?: number;
  /** Reconnect period (ms). Default 5000. */
  reconnectPeriodMs?: number;
}

export type MqttEventHandler = (message: { event: string; data: Record<string, unknown>; timestamp: string }) => void;

export interface MqttClientLike {
  on(event: string, listener: (...args: any[]) => void): this;
  once(event: string, listener: (...args: any[]) => void): this;
  off(event: string, listener: (...args: any[]) => void): this;
  connect?: () => void;
  end(force?: boolean, opts?: { reconnect?: boolean }, cb?: (err?: Error | null) => void): void;
  publish(topic: string, payload: Buffer | Uint8Array | string, opts?: Record<string, unknown>, cb?: (err?: Error | null) => void): void;
  subscribe(topic: string, opts?: Record<string, unknown>, cb?: (err: Error | null, granted?: Array<{ topic: string; qos: number }>) => void): void;
  unsubscribe(topic: string, cb?: (err?: Error | null) => void): void;
  disconnect(): void;
}

export type MqttConnectFactory = (
  url: string,
  options: { clientId?: string; keepalive?: number; reconnectPeriod?: number },
) => MqttClientLike;

export class AutomationNotConfiguredError extends Error {
  constructor() {
    super('MQTT automation is not configured — set MQTT_URL (e.g. mqtt://127.0.0.1:1883)');
    this.name = 'AutomationNotConfiguredError';
  }
}

export class AutomationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'AutomationError';
  }
}

const EVENT_NAME_RE = /^[a-z][a-z0-9._-]{0,63}$/;

/** Validate an event name (used as the last topic level). */
export function validateEventName(event: string): string {
  if (typeof event !== 'string' || !EVENT_NAME_RE.test(event)) {
    throw new AutomationError(
      'Event names must match ^[a-z][a-z0-9._-]{0,63}$ (e.g. "voice.transcribed")',
    );
  }
  return event;
}

/** Validate the base topic prefix. */
export function validateTopicPrefix(prefix: string): string {
  const trimmed = typeof prefix === 'string' ? prefix.trim().replace(/^\/+|\/+$/g, '') : '';
  if (trimmed.length === 0 || trimmed.length > 128) {
    throw new AutomationError('MQTT topic prefix must be 1-128 characters');
  }
  const parts = trimmed.split('/');
  if (parts.some(part => part.length === 0 || part.length > 64 || !/^[A-Za-z0-9_-]+$/.test(part))) {
    throw new AutomationError('MQTT topic prefix segments must be 1-64 characters of [A-Za-z0-9_-]');
  }
  return trimmed;
}

function messagePayload(event: string, payload: unknown, now = Date.now()): Buffer {
  let json: string;
  try {
    json = JSON.stringify(payload);
  } catch {
    throw new AutomationError('MQTT payload is not JSON-serializable');
  }
  if (json === undefined) {
    throw new AutomationError('MQTT payload is not JSON-serializable');
  }
  const message = JSON.stringify({ type: event, ts: new Date(now).toISOString(), payload: payload ?? null });
  const bytes = Buffer.from(message, 'utf8');
  if (bytes.length > MAX_PAYLOAD_BYTES) {
    throw new AutomationError(`MQTT message is too large (${bytes.length} bytes; max ${MAX_PAYLOAD_BYTES})`);
  }
  return bytes;
}

function parseMessage(eventTopic: string, raw: Buffer | string): { event: string; data: Record<string, unknown>; timestamp: string } {
  const text = Buffer.isBuffer(raw) ? raw.toString('utf8') : String(raw);
  let parsed: Record<string, unknown>;
  try {
    parsed = JSON.parse(text) as Record<string, unknown>;
  } catch {
    throw new AutomationError('MQTT message is not valid JSON');
  }
  if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new AutomationError('MQTT message must be a JSON object');
  }
  const ts = typeof parsed.ts === 'string' ? parsed.ts : '';
  return {
    event: typeof parsed.type === 'string' ? parsed.type : eventTopic,
    data: parsed.payload !== undefined ? (parsed.payload as Record<string, unknown>) : parsed,
    timestamp: ts,
  };
}

const defaultConnect: MqttConnectFactory = (url, options) => {
  // Lazy: keep the `mqtt` package out of any browser bundle and out of cold
  // starts that only need the pure validation helpers.
  const require2 = createRequire(import.meta.url);
  const mqtt = require2('mqtt') as {
    connect: (this: any, url: string, opts?: Record<string, unknown>) => MqttClientLike;
  };
  return mqtt.connect(url, options);
};

/**
 * MQTT automation adapter. `connect()` resolves when the broker confirms the
 * session; handlers attached via `subscribe()` receive parsed messages.
 */
export class MqttAutomationAdapter {
  private client: MqttClientLike | undefined;
  private connected = false;
  private readonly handlers = new Map<string, Set<MqttEventHandler>>();
  private readonly refCounts = new Map<string, number>();
  private readonly listeners = new Map<string, (topic: string, raw: Buffer | string) => void>();

  private readonly config: MqttAutomationConfig;
  private readonly factory: MqttConnectFactory;

  constructor(config: MqttAutomationConfig, factory: MqttConnectFactory = defaultConnect) {
    this.config = config;
    this.factory = factory;
    if (config.topicPrefix !== undefined) {
      // Fail fast on a malformed base topic, not on first publish/subscribe.
      config.topicPrefix = validateTopicPrefix(config.topicPrefix);
    }
  }

  isConfigured(): boolean {
    return typeof this.config.url === 'string' && this.config.url.trim().length > 0;
  }

  get topicPrefix(): string {
    return this.config.topicPrefix ?? DEFAULT_MQTT_TOPIC_PREFIX;
  }

  topicFor(event: string): string {
    return `${this.topicPrefix}/${validateEventName(event)}`;
  }

  async connect(): Promise<void> {
    if (!this.isConfigured()) throw new AutomationNotConfiguredError();
    if (this.connected) return Promise.resolve();

    const url = this.config.url as string;
    let client: MqttClientLike;
    try {
      client = this.factory(url, {
        clientId: this.config.clientId ?? `jarvis-automation-${Math.random().toString(36).slice(2, 10)}`,
        keepalive: Math.max(1, Math.floor((this.config.keepaliveMs ?? 30_000) / 1000)),
        reconnectPeriod: this.config.reconnectPeriodMs ?? 5000,
      });
    } catch (error) {
      throw new AutomationError(`MQTT client unavailable: ${error instanceof Error ? error.message : String(error)}`);
    }
    this.client = client;

    return new Promise((resolve, reject) => {
      const connectTimeout = this.config.connectTimeoutMs ?? 5000;
      let settled = false;
      const finish = (error?: AutomationError) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        if (error) reject(error);
        else resolve();
      };
      const timer = setTimeout(() => {
        this.connected = false;
        try { client.disconnect(); } catch { /* already gone */ }
        finish(new AutomationError(`MQTT connection timed out after ${connectTimeout} ms`));
      }, connectTimeout);

      client.once('connect', () => {
        this.connected = true;
        finish();
      });
      client.once('error', (error: unknown) => {
        this.connected = false;
        const msg = error instanceof Error ? error.message : String(error);
        finish(new AutomationError(`MQTT connection failed: ${msg}`));
      });
      // A mock or test factory may hand back an already-connected client.
      if ((client as { connected?: boolean }).connected === true) {
        this.connected = true;
        finish();
      }
    });
  }

  disconnect(): Promise<void> {
    const client = this.client;
    this.client = undefined;
    this.connected = false;
    this.handlers.clear();
    this.refCounts.clear();
    this.listeners.clear();
    if (!client) return Promise.resolve();
    return new Promise(resolve => {
      try {
        client.end(true, { reconnect: false }, () => resolve());
      } catch {
        resolve();
      }
      setTimeout(resolve, 250).unref();
    });
  }

  isConnected(): boolean {
    return this.connected;
  }

  async publish(event: string, payload: unknown): Promise<void> {
    if (!this.isConfigured()) throw new AutomationNotConfiguredError();
    if (!this.connected || !this.client) throw new AutomationError('MQTT client is not connected');
    validateEventName(event);

    const bytes = messagePayload(event, payload);
    const topic = this.topicFor(event);

    return new Promise((resolve, reject) => {
      this.client!.publish(topic, bytes, { qos: 1, retain: false }, err => {
        if (err) reject(new AutomationError(`Failed to publish "${event}": ${err.message ?? String(err)}`));
        else resolve();
      });
    });
  }

  async subscribe(event: string, handler: MqttEventHandler): Promise<() => void> {
    if (!this.isConfigured()) throw new AutomationNotConfiguredError();
    if (!this.connected || !this.client) throw new AutomationError('MQTT client is not connected');
    validateEventName(event);
    const topic = this.topicFor(event);
    const client = this.client;

    const handlerSet = this.handlers.get(topic) ?? new Set<MqttEventHandler>();
    handlerSet.add(handler);
    this.handlers.set(topic, handlerSet);
    this.refCounts.set(topic, (this.refCounts.get(topic) ?? 0) + 1);

    return new Promise((resolve, reject) => {
      client.subscribe(topic, { qos: 1 }, (err, _granted) => {
        if (err) {
          handlerSet.delete(handler);
          this.refCounts.set(topic, (this.refCounts.get(topic) ?? 1) - 1);
          if (this.refCounts.get(topic) === 0) {
            this.handlers.delete(topic);
            this.refCounts.delete(topic);
          }
          reject(new AutomationError(`Failed to subscribe to "${topic}": ${err.message ?? String(err)}`));
          return;
        }
        // Parse incoming messages for this topic and invoke handlers.
        // One listener per topic, shared by every handler subscription.
        if (!this.listeners.has(topic)) {
          const onMessage = (_topic: string, raw: Buffer | string) => {
            if (this.refCounts.get(topic) === 0 || !this.handlers.has(topic)) return;
            let parsed: { event: string; data: Record<string, unknown>; timestamp: string };
            try {
              parsed = parseMessage(topic, raw);
            } catch (e) {
              parsed = { event: 'malformed', data: { error: String(e instanceof Error ? e.message : e) }, timestamp: '' };
            }
            for (const h of [...(this.handlers.get(topic) ?? [])]) {
              try { h(parsed); } catch { /* handler errors never kill the bus */ }
            }
          };
          client.on('message', onMessage);
          this.listeners.set(topic, onMessage);
        }

        let released = false;
        const unsubscribe = () => {
          if (released) return;
          released = true;
          handlerSet.delete(handler);
          const remaining = (this.refCounts.get(topic) ?? 1) - 1;
          this.refCounts.set(topic, remaining);
          if (handlerSet.size === 0) this.handlers.delete(topic);
          if (remaining <= 0) {
            this.refCounts.delete(topic);
            // Last consumer: drop the listener and unsubscribe from the broker.
            const listener = this.listeners.get(topic);
            if (listener) {
              this.listeners.delete(topic);
              try { client.off('message', listener); } catch { /* best effort */ }
            }
            try { client.unsubscribe(topic); } catch { /* best effort */ }
          }
        };
        resolve(unsubscribe);
      });
    });
  }

}

/** Read MQTT automation config from the environment (server-side only). */
export function automationConfigFromEnv(
  env: Record<string, string | undefined> = process.env as Record<string, string | undefined>,
): MqttAutomationConfig {
  const url = env.MQTT_URL?.trim();
  const prefix = env.MQTT_TOPIC_PREFIX?.trim();
  const clientId = env.MQTT_CLIENT_ID?.trim();
  const connectTimeoutMs = env.MQTT_CONNECT_TIMEOUT_MS ? Number(env.MQTT_CONNECT_TIMEOUT_MS) : undefined;
  const keepaliveMs = env.MQTT_KEEPALIVE_MS ? Number(env.MQTT_KEEPALIVE_MS) : undefined;
  const reconnectPeriodMs = env.MQTT_RECONNECT_PERIOD_MS ? Number(env.MQTT_RECONNECT_PERIOD_MS) : undefined;
  if (connectTimeoutMs !== undefined && (!Number.isSafeInteger(connectTimeoutMs) || connectTimeoutMs <= 0)) {
    throw new AutomationError('MQTT_CONNECT_TIMEOUT_MS must be a positive integer (milliseconds)');
  }
  if (keepaliveMs !== undefined && (!Number.isSafeInteger(keepaliveMs) || keepaliveMs < 1000)) {
    throw new AutomationError('MQTT_KEEPALIVE_MS must be a positive integer of at least 1000 (milliseconds)');
  }
  if (reconnectPeriodMs !== undefined && (!Number.isSafeInteger(reconnectPeriodMs) || reconnectPeriodMs < 0)) {
    throw new AutomationError('MQTT_RECONNECT_PERIOD_MS must be a non-negative integer (milliseconds)');
  }
  return {
    url: url || undefined,
    topicPrefix: prefix || undefined,
    clientId: clientId || undefined,
    connectTimeoutMs,
    keepaliveMs,
    reconnectPeriodMs,
  };
}
