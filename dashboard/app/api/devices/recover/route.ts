import { userScopedClient, bearerToken, adminClient } from '../../../../lib/google-integration.ts';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const json = (body: object, status = 200) =>
  Response.json(body, { status, headers: { 'Cache-Control': 'no-store, max-age=0' } });

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Owner-initiated recovery: invalidate the device's bearer tokens without deleting the
// node, forcing the companion to re-enroll with a fresh one-time pairing code. This is
// the safe response to a lost/stolen phone or a corrupted local token.
export async function POST(request: Request) {
  const client = userScopedClient(request);
  const token = bearerToken(request);
  if (!client || !token) return json({ error: 'Sign in to manage devices.' }, 401);
  const { data: auth, error: authError } = await client.auth.getUser(token);
  if (authError || !auth.user) return json({ error: 'Your session is invalid. Sign in again.' }, 401);

  const admin = adminClient();
  if (!admin) return json({ error: 'Device recovery is not configured on this server.' }, 503);

  let body: any;
  try {
    const raw = await request.text();
    if (raw.length > 2000) return json({ error: 'Request is too large.' }, 413);
    body = JSON.parse(raw);
  } catch {
    return json({ error: 'Request body must be valid JSON.' }, 400);
  }
  const deviceId = typeof body?.deviceId === 'string' ? body.deviceId.trim() : '';
  if (!UUID.test(deviceId)) return json({ error: 'Device id is invalid.' }, 400);

  const { data: device, error: deviceError } = await client
    .from('device_nodes')
    .select('id,display_name,revoked_at')
    .eq('id', deviceId)
    .maybeSingle();
  if (deviceError || !device) return json({ error: 'Device not found.' }, 404);
  if (device.revoked_at) return json({ error: 'Device is revoked. Remove the node and re-pair with a new code.' }, 409);

  const { data: count, error: rpcError } = await admin.rpc('jarvis_invalidate_device_tokens', {
    p_device_id: deviceId,
    p_user_id: auth.user.id,
  });
  if (rpcError) return json({ error: 'Device recovery could not be completed.' }, 503);

  return json({
    deviceId,
    displayName: device.display_name,
    tokensRevoked: Number(count) || 0,
    reEnrollRequired: true,
    message: 'Existing device tokens were revoked. Re-pair the device with a new one-time code.',
  });
}
