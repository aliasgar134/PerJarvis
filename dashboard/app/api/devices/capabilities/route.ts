import { createHash } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';
import { userScopedClient, bearerToken, adminClient } from '../../../../lib/google-integration.ts';
import { parseDeviceCapabilities, DEVICE_CAPABILITIES } from '../../../../lib/devices/capabilities.ts';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const json = (body: object, status = 200) =>
  Response.json(body, { status, headers: { 'Cache-Control': 'no-store, max-age=0' } });
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Device-scoped capability report: the companion authenticates with its per-device bearer
// (never a Supabase user JWT) and records which telemetry it can provide.
export async function POST(request: Request) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!url || !key) return json({ error: 'Device capability reporting is not configured on this server.' }, 503);

  const bearer = request.headers.get('authorization')?.match(/^Bearer\s+(.+)$/i)?.[1];
  if (!bearer || bearer.length < 40 || bearer.length > 256) return json({ error: 'Device credential is missing or invalid.' }, 401);

  let body: any;
  try {
    const raw = await request.text();
    if (raw.length > 2000) return json({ error: 'Request is too large.' }, 413);
    body = JSON.parse(raw);
  } catch {
    return json({ error: 'Request body must be valid JSON.' }, 400);
  }

  const capabilities = parseDeviceCapabilities(body?.capabilities);
  if (!capabilities) return json({ error: 'Capabilities payload is invalid.' }, 400);

  const admin = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const tokenHash = createHash('sha256').update(bearer, 'utf8').digest('hex');
  const { data: credential, error: tokenError } = await admin
    .from('jarvis_device_access_tokens')
    .select('device_id')
    .eq('token_hash', tokenHash)
    .is('revoked_at', null)
    .maybeSingle();
  if (tokenError || !credential) return json({ error: 'Device credential is invalid or revoked.' }, 401);

  const rows = DEVICE_CAPABILITIES.map(name => ({
    device_id: credential.device_id,
    capability: name,
    supported: capabilities[name],
    details: {},
  }));
  const { error: upsertError } = await admin
    .from('device_capabilities')
    .upsert(rows, { onConflict: 'device_id,capability' });
  if (upsertError) return json({ error: 'Capabilities could not be stored.' }, 503);

  return json({ accepted: true, capabilities });
}

// Owner-scoped read of recorded capabilities for one device or all owned devices.
export async function GET(request: Request) {
  const client = userScopedClient(request);
  const token = bearerToken(request);
  if (!client || !token) return json({ error: 'Sign in to view device capabilities.' }, 401);
  const { data: auth, error: authError } = await client.auth.getUser(token);
  if (authError || !auth.user) return json({ error: 'Your session is invalid. Sign in again.' }, 401);

  const deviceId = new URL(request.url).searchParams.get('deviceId')?.trim();
  let query = client.from('device_capabilities').select('device_id,capability,supported,details,updated_at');
  if (deviceId) {
    if (!UUID.test(deviceId)) return json({ error: 'Device id is invalid.' }, 400);
    query = query.eq('device_id', deviceId);
  }
  const { data, error } = await query.order('device_id').order('capability');
  if (error) return json({ error: 'Capabilities could not be loaded.' }, 503);
  return json({ capabilities: data || [] });
}
