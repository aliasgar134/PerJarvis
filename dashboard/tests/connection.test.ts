import assert from 'node:assert/strict';
import { test, type TestContext } from 'node:test';
import { RealtimeChannel, RealtimeClient } from '@supabase/supabase-js';
import { GET } from '../app/api/health/route.ts';
import { isReport } from '../lib/report.ts';

// Isolate all network IO, including when this suite runs before the Vercel live check.
function intercept(t: TestContext, overrides: Partial<Record<string, () => Response>> = {}, realtime = 'SUBSCRIBED') {
  process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://fixture.supabase.co';
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_fixture';
  const endpoints: Record<string, () => Response> = {
    '/auth/v1/settings': () => Response.json({ external: { email: true } }),
    '/rest/v1/rpc/pdx_connection_check': () => Response.json(new Date().toISOString()),
    '/storage/v1/bucket': () => Response.json([{ name: 'private-bucket' }]),
    ...overrides,
  };
  const calls = t.mock.method(globalThis, 'fetch', async (url: string, init: RequestInit) => {
    assert.equal(new Headers(init.headers).get('apikey'), 'sb_publishable_fixture');
    assert.equal(init.cache, 'no-store');
    assert.equal(init.redirect, 'error');
    assert.ok(init.signal);
    return endpoints[new URL(url).pathname]();
  });
  t.mock.method(RealtimeClient.prototype, 'disconnect', async () => 'ok');
  t.mock.method(RealtimeChannel.prototype, 'subscribe', function (this: RealtimeChannel, callback: (state: string) => void) {
    callback(realtime);
    return this;
  });
  return calls;
}

test('no valid configuration: no network calls and no fallback credentials', async (t) => {
  const fetch = intercept(t);
  for (const key of ['', 'sb_secret_invalid', 'not-a-publishable-key']) {
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = key;
    const response = await GET();
    assert.equal(response.status, 503);
    const result = await response.json();
    assert.ok(isReport(result));
    assert.ok(result.checks.every(c => c.state === 'configuration' && c.durationMs === null));
  }
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_fixture';
  process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://fixture.supabase.co.example.org';
  assert.equal((await GET()).status, 503);
  assert.equal(fetch.mock.callCount(), 0);
});

test('all four checks must succeed, and only status and timings leave the server', async (t) => {
  const fetch = intercept(t);
  const [response, duplicate] = await Promise.all([GET(), GET()]);
  const result = await response.json();
  assert.equal(fetch.mock.callCount(), 3);
  assert.deepEqual(result, await duplicate.json());
  assert.ok(isReport(result));
  assert.equal(result.ok, true);
  assert.equal(response.status, 200);
  assert.match(response.headers.get('Cache-Control')!, /no-store/);
  assert.doesNotMatch(JSON.stringify(result), /private-bucket|fixture|apikey/);
  await GET();
  assert.equal(fetch.mock.callCount(), 6, 'completed checks are not cached');
});

test('an unavailable RPC and a rejected key do not give false positive status', async (t) => {
  intercept(t, {
    '/rest/v1/rpc/pdx_connection_check': () => Response.json({message: 'private example'}, {status: 404}),
    '/auth/v1/settings': () => Response.json({error: 'private example'}, {status: 401}),
    '/storage/v1/bucket': () => { throw new Error('private example'); },
  }, 'TIMED_OUT');
  const response = await GET();
  assert.equal(response.status, 503);
  const result = await response.json();
  assert.ok(isReport(result));
  assert.deepEqual(result.checks.map(c => c.state), ['missing', 'denied', 'unavailable', 'timeout']);
  assert.doesNotMatch(JSON.stringify(result), /private example/);
});

test('stale data or the wrong response shape cannot count as connected', async (t) => {
  intercept(t, {
    '/rest/v1/rpc/pdx_connection_check': () => Response.json('2000-01-01T00:00:00Z'),
    '/auth/v1/settings': () => Response.json({}),
    '/storage/v1/bucket': () => Response.json([]),
  });
  const result = await (await GET()).json();
  assert.ok(isReport(result));
  assert.deepEqual(result.checks.map(c => c.state), ['invalid', 'invalid', 'ok', 'ok']);
  assert.equal(isReport({...result, ok: true}), false);
  assert.equal(isReport({...result, checks: []}), false);
  assert.equal(isReport('<html>Login</html>'), false);
});
