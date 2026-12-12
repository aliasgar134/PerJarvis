import { userScopedClient, bearerToken, adminClient } from '../../../../lib/google-integration.ts';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const json = (body: object, status = 200) =>
  Response.json(body, { status, headers: { 'Cache-Control': 'no-store, max-age=0' } });
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Owner deletes a transfer record and its private Storage object. Ownership is enforced
// first through RLS on the metadata row, then the object is removed server-side.
export async function DELETE(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  if (!UUID.test(id)) return json({ error: 'File id is invalid.' }, 400);

  const client = userScopedClient(request);
  const token = bearerToken(request);
  if (!client || !token) return json({ error: 'Sign in to manage files.' }, 401);
  const { data: auth, error: authError } = await client.auth.getUser(token);
  if (authError || !auth.user) return json({ error: 'Your session is invalid. Sign in again.' }, 401);

  const admin = adminClient();
  if (!admin) return json({ error: 'File transfer storage is not configured on this server.' }, 503);

  const { data: record, error: readError } = await client
    .from('file_transfers')
    .select('id,storage_object')
    .eq('id', id)
    .maybeSingle();
  if (readError) return json({ error: 'File could not be loaded.' }, 503);
  if (!record) return json({ error: 'File not found.' }, 404);

  const { error: removeError } = await admin.storage.from('jarvis-files').remove([record.storage_object]);
  if (removeError) return json({ error: 'Stored file could not be removed.' }, 503);

  const { error: deleteError } = await client.from('file_transfers').delete().eq('id', id);
  if (deleteError) return json({ error: 'Transfer record could not be removed.' }, 503);

  return json({ deleted: true, id });
}
