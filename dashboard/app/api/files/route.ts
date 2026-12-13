import { userScopedClient, bearerToken } from '../../../lib/google-integration.ts';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const json = (body: object, status = 200) =>
  Response.json(body, { status, headers: { 'Cache-Control': 'no-store, max-age=0' } });

// Owner-scoped list of file transfers (metadata only; bytes stay in private Storage).
export async function GET(request: Request) {
  const client = userScopedClient(request);
  const token = bearerToken(request);
  if (!client || !token) return json({ error: 'Sign in to view files.' }, 401);
  const { data: auth, error: authError } = await client.auth.getUser(token);
  if (authError || !auth.user) return json({ error: 'Your session is invalid. Sign in again.' }, 401);

  const { data, error } = await client
    .from('file_transfers')
    .select('id,device_id,filename,content_type,size_bytes,direction,status,created_at,expires_at')
    .order('created_at', { ascending: false })
    .limit(100);
  if (error) return json({ error: 'Files could not be loaded.' }, 503);
  return json({ files: data || [] });
}
