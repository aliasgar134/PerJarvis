import { userScopedClient, bearerToken } from '../../../../lib/google-integration.ts';
import { summarizeDeviceDiagnostics, ONLINE_WINDOW_MS, STALE_WINDOW_MS } from '../../../../lib/devices/diagnostics.ts';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const json = (body: object, status = 200) =>
  Response.json(body, { status, headers: { 'Cache-Control': 'no-store, max-age=0' } });

// Owner-scoped device health aggregation. Reads only the signed-in user's own
// device_nodes and device_heartbeats through RLS; never crosses accounts.
export async function GET(request: Request) {
  const client = userScopedClient(request);
  const token = bearerToken(request);
  if (!client || !token) return json({ error: 'Sign in to view device diagnostics.' }, 401);
  const { data: auth, error: authError } = await client.auth.getUser(token);
  if (authError || !auth.user) return json({ error: 'Your session is invalid. Sign in again.' }, 401);

  const [{ data: devices, error: deviceError }, { data: heartbeats, error: heartbeatError }] = await Promise.all([
    client.from('device_nodes').select('*').order('created_at', { ascending: false }),
    client.from('device_heartbeats').select('*').order('received_at', { ascending: true }),
  ]);
  if (deviceError || heartbeatError) return json({ error: 'Device diagnostics could not be loaded.' }, 503);

  const byDevice = new Map<string, any[]>();
  for (const h of heartbeats || []) {
    if (!byDevice.has(h.device_id)) byDevice.set(h.device_id, []);
    byDevice.get(h.device_id)!.push(h);
  }
  const diagnostics = (devices || []).map(d => summarizeDeviceDiagnostics(d, byDevice.get(d.id) || [], new Date()));
  return json({ onlineWindowMs: ONLINE_WINDOW_MS, staleWindowMs: STALE_WINDOW_MS, diagnostics });
}
