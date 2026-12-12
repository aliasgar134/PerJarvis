import assert from 'node:assert/strict';
import test from 'node:test';
import { invokeNonBillable, paidProvidersEnabled, remoteProvider, serverDailyCap, serverMonthlyCap } from '../lib/assistant/providers.ts';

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
