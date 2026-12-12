import assert from 'node:assert/strict';
import test from 'node:test';
import { invokeNonBillable, paidProvidersEnabled, providerReadiness, remoteProvider, serverDailyCap, serverMonthlyCap } from '../lib/assistant/providers.ts';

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

test('provider readiness reports missing exact rates and never calls remote inference', async () => {
  const names = ['JARVIS_PAID_PROVIDERS_ENABLED', 'JARVIS_MAX_DAILY_SPEND_USD', 'JARVIS_MAX_MONTHLY_SPEND_USD', 'SUPABASE_SERVICE_ROLE_KEY', 'GROQ_API_KEY', 'JARVIS_MODEL_RATES_JSON'];
  const original = Object.fromEntries(names.map(name => [name, process.env[name]]));
  const oldFetch = globalThis.fetch;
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
