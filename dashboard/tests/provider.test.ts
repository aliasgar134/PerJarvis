import assert from 'node:assert/strict';
import test from 'node:test';
import { invokeNonBillable, localAiBaseUrl, localAiBaseUrls, paidProvidersEnabled, providerReadiness, remoteProvider, serverDailyCap, serverMonthlyCap } from '../lib/assistant/providers.ts';

test('mock provider is deterministic, labeled, and never calls an inference service', async () => {
  const response = await invokeNonBillable('mock', 'mock-v1', [{ role: 'user', content: 'hello' }], 'system');
  assert.match(response.content, /^MOCK PROVIDER/);
  assert.equal(response.costUsd, 0);
  assert.equal(response.mode, 'mock');
  assert.equal(response.inputTokens, null);
});

test('remote provider dispatch is opt-in and all unspecified caps are zero', () => {
  const original = {
    enabled: process.env.JARVIS_PAID_PROVIDERS_ENABLED,
    daily: process.env.JARVIS_MAX_DAILY_SPEND_USD,
    monthly: process.env.JARVIS_MAX_MONTHLY_SPEND_USD,
  };
  delete process.env.JARVIS_PAID_PROVIDERS_ENABLED;
  delete process.env.JARVIS_MAX_DAILY_SPEND_USD;
  delete process.env.JARVIS_MAX_MONTHLY_SPEND_USD;
  try {
    assert.equal(remoteProvider('groq'), true);
    assert.equal(paidProvidersEnabled(), false);
    assert.equal(serverDailyCap(), 0);
    assert.equal(serverMonthlyCap(), 0);
  } finally {
    if (original.enabled === undefined) delete process.env.JARVIS_PAID_PROVIDERS_ENABLED; else process.env.JARVIS_PAID_PROVIDERS_ENABLED = original.enabled;
    if (original.daily === undefined) delete process.env.JARVIS_MAX_DAILY_SPEND_USD; else process.env.JARVIS_MAX_DAILY_SPEND_USD = original.daily;
    if (original.monthly === undefined) delete process.env.JARVIS_MAX_MONTHLY_SPEND_USD; else process.env.JARVIS_MAX_MONTHLY_SPEND_USD = original.monthly;
  }
});

test('LAN llama-server URL must be a private-LAN http base', () => {
  const original = process.env.JARVIS_LOCAL_AI_URL;
  try {
    process.env.JARVIS_LOCAL_AI_URL = 'http://192.168.1.145:8080';
    assert.equal(localAiBaseUrl(), 'http://192.168.1.145:8080');
    process.env.JARVIS_LOCAL_AI_URL = 'http://192.168.1.145:8080/v1/';
    assert.equal(localAiBaseUrl(), 'http://192.168.1.145:8080');
    process.env.JARVIS_LOCAL_AI_URL = 'https://example.com:8080';
    assert.equal(localAiBaseUrl(), null);
    process.env.JARVIS_LOCAL_AI_URL = 'http://8.8.8.8:8080';
    assert.equal(localAiBaseUrl(), null);
    process.env.JARVIS_LOCAL_AI_URL = 'http://user@192.168.1.145:8080';
    assert.equal(localAiBaseUrl(), null);
    delete process.env.JARVIS_LOCAL_AI_URL;
    assert.equal(localAiBaseUrl(), null);
  } finally {
    if (original === undefined) delete process.env.JARVIS_LOCAL_AI_URL; else process.env.JARVIS_LOCAL_AI_URL = original;
  }
});

test('LAN llama-server drives the local provider when JARVIS_LOCAL_AI_URL is set', async () => {
  const original = process.env.JARVIS_LOCAL_AI_URL;
  const oldFetch = globalThis.fetch;
  process.env.JARVIS_LOCAL_AI_URL = 'http://192.168.1.145:8080';
  globalThis.fetch = (async (input: string | URL | Request) => {
    const url = String(input);
    if (url === 'http://192.168.1.145:8080/v1/models') return Response.json({ data: [{ id: 'jarvis-local' }] });
    if (url === 'http://192.168.1.145:8080/v1/chat/completions') return Response.json({ choices: [{ message: { content: 'LAN OK' } }], usage: { prompt_tokens: 5, completion_tokens: 2 } });
    throw new Error(`unexpected fetch url: ${url}`);
  }) as typeof fetch;
  try {
    const readiness = await providerReadiness();
    const ollama = readiness.providers.find(provider => provider.id === 'ollama');
    assert.equal(ollama?.available, true);
    assert.deepEqual(ollama?.models, ['jarvis-local']);
    const answer = await invokeNonBillable('ollama', 'jarvis-local', [{ role: 'user', content: 'hello' }], 'system');
    assert.equal(answer.content, 'LAN OK');
    assert.equal(answer.mode, 'local');
    assert.equal(answer.inputTokens, 5);
    assert.equal(answer.outputTokens, 2);
  } finally {
    globalThis.fetch = oldFetch;
    if (original === undefined) delete process.env.JARVIS_LOCAL_AI_URL; else process.env.JARVIS_LOCAL_AI_URL = original;
  }
});

test('LAN local provider falls through a dead host to the next llama-server', async () => {
  const original = process.env.JARVIS_LOCAL_AI_URL;
  const oldFetch = globalThis.fetch;
  process.env.JARVIS_LOCAL_AI_URL = 'http://192.168.1.145:8080, http://192.168.1.110:8080';
  assert.deepEqual(localAiBaseUrls(), ['http://192.168.1.145:8080', 'http://192.168.1.110:8080']);
  globalThis.fetch = (async (input: string | URL | Request) => {
    const url = String(input);
    if (url.startsWith('http://192.168.1.145:8080')) throw new Error('connect ECONNREFUSED');
    if (url === 'http://192.168.1.110:8080/v1/models') return Response.json({ data: [{ id: 'jarvis-local' }] });
    if (url === 'http://192.168.1.110:8080/v1/chat/completions') return Response.json({ choices: [{ message: { content: 'SECOND HOST OK' } }], usage: { prompt_tokens: 7, completion_tokens: 3 } });
    throw new Error(`unexpected fetch url: ${url}`);
  }) as typeof fetch;
  try {
    const answer = await invokeNonBillable('ollama', 'jarvis-local', [{ role: 'user', content: 'hello' }], 'system');
    assert.equal(answer.content, 'SECOND HOST OK');
    assert.equal(answer.mode, 'local');
  } finally {
    globalThis.fetch = oldFetch;
    if (original === undefined) delete process.env.JARVIS_LOCAL_AI_URL; else process.env.JARVIS_LOCAL_AI_URL = original;
  }
});

test('provider readiness reports missing exact rates and never calls remote inference', async () => {
  const names = ['JARVIS_PAID_PROVIDERS_ENABLED', 'JARVIS_MAX_DAILY_SPEND_USD', 'JARVIS_MAX_MONTHLY_SPEND_USD', 'SUPABASE_SERVICE_ROLE_KEY', 'GROQ_API_KEY', 'JARVIS_MODEL_RATES_JSON', 'JARVIS_LOCAL_AI_URL'];
  const original = Object.fromEntries(names.map(name => [name, process.env[name]]));
  const oldFetch = globalThis.fetch;
  delete process.env.JARVIS_LOCAL_AI_URL;
  process.env.JARVIS_PAID_PROVIDERS_ENABLED = 'true';
  process.env.JARVIS_MAX_DAILY_SPEND_USD = '1';
  process.env.JARVIS_MAX_MONTHLY_SPEND_USD = '5';
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-service-role';
  process.env.GROQ_API_KEY = 'test-provider-key';
  process.env.JARVIS_MODEL_RATES_JSON = '{}';
  globalThis.fetch = (async (input: string | URL | Request) => {
    assert.equal(String(input), 'http://127.0.0.1:11434/api/tags');
    return Response.json({ models: [] });
  }) as typeof fetch;
  try {
    const missingRate = await providerReadiness();
    const groqMissing = missingRate.providers.find(provider => provider.id === 'groq');
    assert.equal(groqMissing?.available, false);
    assert.match(groqMissing?.reason || '', /exact provider:model price/);

    process.env.JARVIS_MODEL_RATES_JSON = JSON.stringify({ 'groq:verified-model': { inputPerMillion: 0.1, outputPerMillion: 0.2 } });
    const configured = await providerReadiness();
    const groqReady = configured.providers.find(provider => provider.id === 'groq');
    assert.equal(groqReady?.available, true);
    assert.deepEqual(groqReady?.models, ['verified-model']);
  } finally {
    globalThis.fetch = oldFetch;
    for (const name of names) {
      const value = original[name];
      if (value === undefined) delete process.env[name]; else process.env[name] = value;
    }
  }
});
