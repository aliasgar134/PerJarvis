import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { services, type Check, type Report, type Service, type State } from './report.ts';

const TIMEOUT_MS = 7_000;
const elapsed = (start: number) => Math.round(performance.now() - start);

function httpFailure(status?: number): State {
  if (status === 401 || status === 403) return 'denied';
  if (status === 404) return 'missing';
  if (status === 408 || status === 504) return 'timeout';
  return 'unavailable';
}

// One short-lived, outbound channel join. No broadcast, presence data or DB subscriptions.
async function checkRealtime(client: SupabaseClient, signal: AbortSignal): Promise<State> {
  const channel = client.channel(`pdx-check-${crypto.randomUUID()}`);
  try {
    return await new Promise<State>((resolve) => {
      signal.addEventListener('abort', () => resolve('timeout'), { once: true });
      channel.subscribe(status => {
        if (status === 'SUBSCRIBED') resolve('ok');
        else if (status === 'TIMED_OUT') resolve('timeout');
        else resolve('unavailable');
      }, TIMEOUT_MS);
    });
  } finally {
    channel.teardown();
    await client.realtime.disconnect();
  }
}

export async function checkConnection(): Promise<Report> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim();
  // No user-supplied targets, privileged credentials or fallback to a service role.
  if (!url || !/^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/.test(url) || !key || !/^sb_publishable_[\w-]+$/.test(key)) {
    return {
      checkedAt: new Date().toISOString(), ok: false, durationMs: null,
      checks: services.map(service => ({ service, state: 'configuration', durationMs: null })),
    };
  }

  const start = performance.now();
  const signal = AbortSignal.timeout(TIMEOUT_MS);
  const request: typeof fetch = (input, init) => fetch(input, {
    ...init, redirect: 'error', cache: 'no-store', signal,
  });
  const client = createClient(url, key, {
    auth: { persistSession: false, detectSessionInUrl: false, autoRefreshToken: false },
    db: { retry: false },
    global: { fetch: request },
  });

  const probes: Record<Service, () => Promise<State>> = {
    async database() {
      const { data, error, status } = await client.rpc('pdx_connection_check');
      if (error) return httpFailure(status);
      // Reject stale responses, even if the upstream HTTP status was successful.
      return typeof data === 'string' && Math.abs(Date.now() - Date.parse(data)) < 60_000 ? 'ok' : 'invalid';
    },
    async auth() {
      const response = await request(new URL('/auth/v1/settings', url), { headers: { apikey: key } });
      if (!response.ok) return httpFailure(response.status);
      const settings = await response.json();
      return typeof settings?.external?.email === 'boolean' ? 'ok' : 'invalid';
    },
    async storage() {
      const { data, error } = await client.storage.listBuckets({ limit: 1 });
      if (error) return httpFailure(error.status);
      // An empty list is valid. Never return bucket or object metadata to the browser.
      return Array.isArray(data) ? 'ok' : 'invalid';
    },
    realtime: () => checkRealtime(client, signal),
  };

  const checks = await Promise.all(services.map(async (service): Promise<Check> => {
    const since = performance.now();
    let state: State;
    try {
      state = await probes[service]();
    } catch {
      // SDK errors may contain headers or project details. Only return known statuses.
      state = 'unavailable';
    }
    return { service, state: signal.aborted ? 'timeout' : state, durationMs: elapsed(since) };
  }));
  return {
    ok: checks.every(check => check.state === 'ok'),
    checkedAt: new Date().toISOString(), durationMs: elapsed(start), checks,
  };
}
