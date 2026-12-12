import { createHash } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
const json = (body: object, status = 200) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store, max-age=0' } });
const size = (value: unknown) => Number.isSafeInteger(value) && Number(value) >= 0 && Number(value) <= 10_000_000_000_000;

export async function POST(request: Request) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  const bearer = request.headers.get('authorization')?.match(/^Bearer\s+(.+)$/i)?.[1];
  if (!url || !key) return json({ error: 'Device reporting is not configured on this server.' }, 503);
  if (!bearer || bearer.length < 40 || bearer.length > 256) return json({ error: 'Device credential is missing or invalid.' }, 401);
  let body: any;
  try {
    const raw = await request.text();
    if (raw.length > 3000) return json({ error: 'Request is too large.' }, 413);
    body = JSON.parse(raw);
  } catch { return json({ error: 'Request body must be valid JSON.' }, 400); }
  const battery = body?.batteryPercent;
  const storageFree = body?.storageFreeBytes;
  const storageTotal = body?.storageTotalBytes;
  const memoryAvailable = body?.memoryAvailableBytes;
  const memoryTotal = body?.memoryTotalBytes;
  const arch = typeof body?.cpuArch === 'string' ? body.cpuArch : '';
  const network = typeof body?.networkState === 'string' ? body.networkState : 'unknown';
  const osVersion = typeof body?.osVersion === 'string' ? body.osVersion.slice(0, 80) : '';
  const agentVersion = typeof body?.agentVersion === 'string' ? body.agentVersion.slice(0, 40) : '';
  if (!(battery === null || Number.isInteger(battery) && battery >= 0 && battery <= 100)
    || !size(storageFree) || !size(storageTotal) || storageFree > storageTotal
    || !size(memoryAvailable) || !size(memoryTotal) || memoryAvailable > memoryTotal
    || !/^[A-Za-z0-9._-]{1,40}$/.test(arch) || !['wifi','mobile','ethernet','offline','unknown'].includes(network)) {
    return json({ error: 'Heartbeat fields are invalid.' }, 400);
  }
  const admin = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const tokenHash = createHash('sha256').update(bearer, 'utf8').digest('hex');
  const { data: credential, error: tokenError } = await admin.from('jarvis_device_access_tokens').select('id,device_id').eq('token_hash', tokenHash).is('revoked_at', null).maybeSingle();
  if (tokenError || !credential) return json({ error: 'Device credential is invalid or revoked.' }, 401);
  const { data: device, error: deviceError } = await admin.from('device_nodes').select('id,revoked_at').eq('id', credential.device_id).maybeSingle();
  if (deviceError || !device || device.revoked_at) return json({ error: 'Device is revoked or no longer registered.' }, 401);

  // Claim the heartbeat slot with one conditional UPDATE so concurrent requests cannot
  // all pass a read-then-write rate-limit check.
  const now = new Date();
  const cutoff = new Date(now.getTime() - 45_000).toISOString();
  const { data: slot, error: slotError } = await admin.from('jarvis_device_access_tokens')
    .update({ last_used_at: now.toISOString() }).eq('id', credential.id).is('revoked_at', null)
    .or(`last_used_at.is.null,last_used_at.lt.${cutoff}`).select('id').maybeSingle();
  if (slotError) return json({ error: 'Device rate limit service is unavailable.' }, 503);
  if (!slot) return json({ error: 'Heartbeat rate limit reached.' }, 429);

  const { error: insertError } = await admin.from('device_heartbeats').insert({
    device_id: credential.device_id, battery_percent: battery, storage_free_bytes: storageFree,
    storage_total_bytes: storageTotal, memory_available_bytes: memoryAvailable,
    memory_total_bytes: memoryTotal, network_state: network, cpu_arch: arch, payload: {},
  });
  if (insertError) return json({ error: 'Device heartbeat could not be recorded.' }, 503);
  const receivedAt = now.toISOString();
  const { error: deviceUpdateError } = await admin.from('device_nodes').update({ os_version: osVersion, agent_version: agentVersion }).eq('id', credential.device_id).is('revoked_at', null);
  if (deviceUpdateError) return json({ error: 'Heartbeat was recorded but status metadata could not be updated.' }, 503);
  return json({ accepted: true, receivedAt });
}
