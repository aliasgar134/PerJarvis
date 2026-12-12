import assert from 'node:assert/strict';
import test from 'node:test';
import { conservativeInputTokenEstimate, recordModelUsage, type ModelUsageRecord } from '../lib/assistant/usage.ts';

const baseRecord = {
  user_id: 'user-1', provider: 'ollama' as const, model: 'local-test', input_tokens: 3,
  output_tokens: 4, cost_usd: 0, latency_ms: 12, status: 'succeeded' as const,
};

test('input reservation uses UTF-8 bytes and framing allowance, not an average character ratio', () => {
  const messages = [{ role: 'user' as const, content: 'नमस्ते🙂' }];
  const estimate = conservativeInputTokenEstimate('system', messages);
  assert.equal(estimate, Buffer.byteLength('system', 'utf8') + Buffer.byteLength('नमस्ते🙂', 'utf8') + 64);
  assert.ok(estimate > 'नमस्ते🙂'.length + 'system'.length);
});

test('usage is recorded by the API client and write failure is reported without throwing', async () => {
  let inserted: unknown;
  const client = { from: (table: 'model_usage') => ({ insert: async (record: ModelUsageRecord) => { assert.equal(table, 'model_usage'); inserted = record; return { error: null }; } }) };
  assert.equal(await recordModelUsage(client, baseRecord), true);
  assert.deepEqual(inserted, baseRecord);

  const failingClient = { from: () => ({ insert: async () => ({ error: new Error('offline') }) }) };
  assert.equal(await recordModelUsage(failingClient, baseRecord), false);
});
