import { createHash } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';
import { parseDeviceHeartbeat, statusRequestSummary } from '../../../../lib/devices/heartbeat';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
const json = (body: object, status = 200) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store, max-age=0' } });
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
  const heartbeat = parseDeviceHeartbeat(body);
  if (!heartbeat) return json({ error: 'Heartbeat fields are invalid.' }, 400);
  const admin = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const tokenHash = createHash('sha256').update(bearer, 'utf8').digest('hex');
  const { data: credential, error: tokenError } = await admin.from('jarvis_device_access_tokens').select('id,device_id').eq('token_hash', tokenHash).is('revoked_at', null).maybeSingle();
  if (tokenError || !credential) return json({ error: 'Device credential is invalid or revoked.' }, 401);
  const { data: device, error: deviceError } = await admin.from('device_nodes').select('id,user_id,revoked_at').eq('id', credential.device_id).maybeSingle();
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
    device_id: credential.device_id, battery_percent: heartbeat.batteryPercent, storage_free_bytes: heartbeat.storageFreeBytes,
    storage_total_bytes: heartbeat.storageTotalBytes, memory_available_bytes: heartbeat.memoryAvailableBytes,
    memory_total_bytes: heartbeat.memoryTotalBytes, network_state: heartbeat.networkState, cpu_arch: heartbeat.cpuArch, payload: {},
  });
  if (insertError) return json({ error: 'Device heartbeat could not be recorded.' }, 503);
  const receivedAt = now.toISOString();
  const { error: deviceUpdateError } = await admin.from('device_nodes').update({ os_version: heartbeat.osVersion, agent_version: heartbeat.agentVersion }).eq('id', credential.device_id).is('revoked_at', null);
  if (deviceUpdateError) return json({ error: 'Heartbeat was recorded but status metadata could not be updated.' }, 503);

  // A status request is a fixed, read-only request fulfilled by the next regular
  // heartbeat. No command is sent to the phone and no shell/tool payload is run.
  let fulfilledStatusRequests = 0;
  const { data: pendingJobs, error: pendingJobsError } = await admin.from('sync_jobs')
    .select('id,payload').eq('device_id', credential.device_id).eq('job_type', 'status_request')
    .eq('status', 'queued').order('created_at', { ascending: true }).limit(10);
  if (!pendingJobsError) {
    const resultSummary = statusRequestSummary(heartbeat, receivedAt);
    for (const job of pendingJobs || []) {
      const executionId = typeof job.payload?.execution_id === 'string' && /^[0-9a-f-]{36}$/i.test(job.payload.execution_id)
        ? job.payload.execution_id : '';
      if (!executionId) continue;
      const { data: executionUpdated, error: executionError } = await admin.from('tool_executions').update({
        status: 'succeeded', result_summary: resultSummary, error_code: null, completed_at: receivedAt,
      }).eq('id', executionId).eq('user_id', device.user_id).eq('tool_name', 'device.request_status')
        .in('status', ['queued', 'succeeded']).select('id').maybeSingle();
      if (executionError || !executionUpdated) continue;
      const { data: fulfilled, error: fulfillError } = await admin.from('sync_jobs').update({
        status: 'succeeded', result: resultSummary, updated_at: receivedAt,
      }).eq('id', job.id).eq('status', 'queued').select('id').maybeSingle();
      if (!fulfillError && fulfilled) fulfilledStatusRequests += 1;
    }
  }
  return json({ accepted: true, receivedAt, fulfilledStatusRequests });
}
