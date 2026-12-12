import assert from 'node:assert/strict';
import test from 'node:test';
import { GET, POST } from '../app/api/assistant/chat/route.ts';

test('provider readiness rejects unauthenticated requests without leaking configuration', async () => {
  const response = await GET(new Request('https://app.example/api/assistant/chat'));
  assert.equal(response.status, 401);
  assert.deepEqual(await response.json(), { error: 'Sign in to view provider readiness.' });
});

test('assistant endpoint fails closed before parsing or contacting a provider without auth config', async () => {
  const response = await POST(new Request('https://app.example/api/assistant/chat', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{not json',
  }));
  assert.equal(response.status, 401);
  assert.deepEqual(await response.json(), { error: 'Sign in to use JARVIS.' });
});
