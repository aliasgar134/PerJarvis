import { randomUUID } from 'node:crypto';
import { userScopedClient, bearerToken, adminClient } from '../../../../lib/google-integration.ts';
import { validateFileUpload, safeStorageKey, normalizeDirection } from '../../../../lib/files/storage.ts';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const json = (body: object, status = 200) =>
  Response.json(body, { status, headers: { 'Cache-Control': 'no-store, max-age=0' } });
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Owner request for a signed upload URL. The server records transfer metadata under the
// owner's id and returns a short-lived signed URL that writes only into their Storage prefix.
export async function POST(request: Request) {
  const client = userScopedClient(request);
  const token = bearerToken(request);
  if (!client || !token) return json({ error: 'Sign in to transfer files.' }, 401);
  const { data: auth, error: authError } = await client.auth.getUser(token);
  if (authError || !auth.user) return json({ error: 'Your session is invalid. Sign in again.' }, 401);

  const admin = adminClient();
  if (!admin) return json({ error: 'File transfer storage is not configured on this server.' }, 503);

  let body: any;
  try {
    const raw = await request.text();
    if (raw.length > 2000) return json({ error: 'Request is too large.' }, 413);
    body = JSON.parse(raw);
  } catch {
    return json({ error: 'Request body must be valid JSON.' }, 400);
  }

  const validated = validateFileUpload({
    filename: body?.filename,
    contentType: body?.contentType ?? 'application/octet-stream',
    sizeBytes: body?.sizeBytes,
  });
  if (!validated.ok) return json({ error: validated.error }, 400);
  const direction = normalizeDirection(body?.direction) ?? 'upload';
  const deviceId = typeof body?.deviceId === 'string' && UUID.test(body.deviceId.trim()) ? body.deviceId.trim() : null;

  if (deviceId) {
    const { data: device, error: deviceError } = await client
      .from('device_nodes')
      .select('id')
      .eq('id', deviceId)
      .maybeSingle();
    if (deviceError || !device) return json({ error: 'Device not found.' }, 404);
  }

  const fileId = randomUUID();
  const storageObject = safeStorageKey(auth.user.id, fileId);

  let signedUrl: string | null = null;
  if (direction === 'upload') {
    const { data: upload, error: signError } = await admin.storage
      .from('jarvis-files')
      .createSignedUploadUrl(storageObject);
    if (signError || !upload?.signedUrl) return json({ error: 'Could not prepare the secure upload URL.' }, 503);
    signedUrl = upload.signedUrl;
  } else {
    const { data: download, error: signError } = await admin.storage
      .from('jarvis-files')
      .createSignedUrl(storageObject, 900);
    if (signError || !download?.signedUrl) return json({ error: 'Could not prepare the secure download URL.' }, 503);
    signedUrl = download.signedUrl;
  }

  const { data: record, error: insertError } = await client
    .from('file_transfers')
    .insert({
      user_id: auth.user.id,
      device_id: deviceId,
      filename: validated.filename,
      content_type: validated.contentType,
      size_bytes: validated.sizeBytes,
      storage_object: storageObject,
      direction,
      status: 'pending',
    })
    .select('id,direction,status,created_at')
    .single();
  if (insertError) return json({ error: 'Transfer record could not be created.' }, 503);

  return json({ fileId: record.id, storageObject, signedUrl, direction: record.direction, status: record.status });
}
