import { createHash, randomBytes } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
const json = (body: object, status = 200) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store, max-age=0' } });
const digest = (value: string) => createHash('sha256').update(value, 'utf8').digest('hex');

export async function POST(request: Request) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!url || !key) return json({ error: 'Secure device enrollment is not configured on this server.' }, 503);
  let body: any;
  try {
    const raw = await request.text();
    if (raw.length > 3000) return json({ error: 'Request is too large.' }, 413);
    body = JSON.parse(raw);
  } catch { return json({ error: 'Request body must be valid JSON.' }, 400); }
  const code = typeof body?.code === 'string' ? body.code.trim().toUpperCase() : '';
  const deviceKey = typeof body?.deviceKey === 'string' ? body.deviceKey.trim().toLowerCase() : '';
  const deviceName = typeof body?.deviceName === 'string' ? body.deviceName.trim() : '';
  const osVersion = typeof body?.osVersion === 'string' ? body.osVersion.trim() : '';
  const agentVersion = typeof body?.agentVersion === 'string' ? body.agentVersion.trim() : '';
  if (!/^[A-F0-9]{16}$/.test(code) || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(deviceKey) || !deviceName || deviceName.length > 80 || osVersion.length > 80 || agentVersion.length > 40) {
    return json({ error: 'Pairing code or device identity is invalid.' }, 400);
  }
  const accessToken = randomBytes(32).toString('base64url');
  const admin = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await admin.rpc('jarvis_claim_device_pairing', {
    p_code_hash: digest(code), p_token_hash: digest(accessToken), p_device_key: deviceKey,
    p_device_name: deviceName, p_platform: 'Android', p_os_version: osVersion, p_agent_version: agentVersion,
  });
  const row = Array.isArray(data) ? data[0] : null;
  if (error || !row?.device_id) return json({ error: 'Pairing code is invalid, expired, or already used.' }, 403);
  return json({ deviceId: row.device_id, accessToken, tokenType: 'Bearer' });
}
