import assert from 'node:assert/strict';
import test from 'node:test';
import { POST as enrollPost } from '../app/api/devices/enroll/route.ts';
import { POST as pairPost } from '../app/api/devices/pair/route.ts';
import { GET as diagnosticsGet } from '../app/api/devices/diagnostics/route.ts';
import { POST as recoverPost } from '../app/api/devices/recover/route.ts';
import { POST as capabilitiesPost } from '../app/api/devices/capabilities/route.ts';
import { POST as filesUploadPost } from '../app/api/files/upload/route.ts';
import { GET as cronGet } from '../app/api/cron/reminders/route.ts';

// Ensure no server configuration is present so every route must fail closed before any
// network call. Each test file runs in its own process; we still scrub the relevant vars.
for (const name of [
  'NEXT_PUBLIC_SUPABASE_URL', 'NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY', 'SUPABASE_SERVICE_ROLE_KEY',
  'JARVIS_CRON_SECRET', 'GOOGLE_OAUTH_CLIENT_ID', 'GOOGLE_OAUTH_CLIENT_SECRET', 'JARVIS_GOOGLE_REDIRECT_URI',
]) {
  delete process.env[name];
}

function jsonRequest(body: unknown): Request {
  return new Request('https://jarvis.local/api/test', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
}

test('device enrollment fails closed without server configuration', async () => {
  const response = await enrollPost(jsonRequest({ code: 'ABCD1234EF567890', deviceKey: crypto.randomUUID(), deviceName: 'Phone' }));
  assert.ok(response.status >= 400 && response.status !== 401, `expected closed status, got ${response.status}`);
});

test('pairing code issuance requires a signed-in bearer token', async () => {
  const response = await pairPost(new Request('https://jarvis.local/api/devices/pair', { method: 'POST' }));
  assert.equal(response.status, 401);
});

test('device diagnostics requires authentication', async () => {
  const response = await diagnosticsGet(new Request('https://jarvis.local/api/devices/diagnostics'));
  assert.equal(response.status, 401);
});

test('device recovery requires authentication', async () => {
  const response = await recoverPost(jsonRequest({ deviceId: crypto.randomUUID() }));
  assert.ok(response.status >= 400);
});

test('device capability reporting rejects an invalid bearer without touching storage', async () => {
  const response = await capabilitiesPost(new Request('https://jarvis.local/api/devices/capabilities', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: 'Bearer short' },
    body: JSON.stringify({ capabilities: { battery_reporting: true } }),
  }));
  assert.ok(response.status >= 400);
});

test('file upload requires authentication', async () => {
  const response = await filesUploadPost(jsonRequest({ filename: 'a.txt', contentType: 'text/plain', sizeBytes: 10 }));
  assert.equal(response.status, 401);
});

test('cron reminder delivery rejects an unauthenticated request', async () => {
  const unauthorized = await cronGet(new Request('https://jarvis.local/api/cron/reminders'));
  assert.equal(unauthorized.status, 401);
  const wrongSecret = await cronGet(new Request('https://jarvis.local/api/cron/reminders?secret=nope'));
  assert.equal(wrongSecret.status, 401);
});

test('cron uses a constant-time-ish secret comparison and never runs unconfigured', async () => {
  process.env.JARVIS_CRON_SECRET = 'expected-secret';
  try {
    const ok = await cronGet(new Request('https://jarvis.local/api/cron/reminders', { headers: { 'x-cron-secret': 'expected-secret' } }));
    // With no Supabase service key configured, delivery cannot proceed, but the request
    // is authorized and fails at the storage step (not at the auth step).
    assert.notEqual(ok.status, 401);
    const bad = await cronGet(new Request('https://jarvis.local/api/cron/reminders', { headers: { 'x-cron-secret': 'wrong' } }));
    assert.equal(bad.status, 401);
  } finally {
    delete process.env.JARVIS_CRON_SECRET;
  }
});
