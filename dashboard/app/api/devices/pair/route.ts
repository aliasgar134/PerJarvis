import { createHash, randomBytes } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
const json = (body: object, status = 200) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store, max-age=0' } });
const digest = (value: string) => createHash('sha256').update(value, 'utf8').digest('hex');
function supabaseAdmin() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  return url && key ? createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } }) : null;
}

// Signed-in owner creates a short-lived one-time code. The raw code is never stored.
export async function POST(request: Request) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const publishable = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim();
  const bearer = request.headers.get('authorization')?.match(/^Bearer\s+(.+)$/i)?.[1];
  if (!url || !publishable || !bearer || bearer.length > 8192) return json({ error: 'Sign in to pair a device.' }, 401);
  const owner = createClient(url, publishable, { auth: { persistSession: false, autoRefreshToken: false }, global: { headers: { Authorization: `Bearer ${bearer}` } } });
  const { data: auth, error: authError } = await owner.auth.getUser(bearer);
  if (authError || !auth.user) return json({ error: 'Your session is invalid. Sign in again.' }, 401);
  const admin = supabaseAdmin();
  if (!admin) return json({ error: 'Device pairing is not available: secure server-side database credentials are not configured.' }, 503);

  const { error: cleanupError } = await admin.from('jarvis_device_pairing_codes').delete().eq('user_id', auth.user.id).lt('expires_at', new Date().toISOString());
  if (cleanupError) return json({ error: 'Secure device pairing storage is unavailable.' }, 503);
  const recentCutoff = new Date(Date.now() - 15 * 60_000).toISOString();
  const { count, error: countError } = await admin.from('jarvis_device_pairing_codes').select('id', { count: 'exact', head: true }).eq('user_id', auth.user.id).gte('created_at', recentCutoff);
  if (countError) return json({ error: 'Secure device pairing storage is unavailable.' }, 503);
  if ((count ?? 0) >= 5) return json({ error: 'Pairing-code limit reached. Wait 15 minutes before creating another.' }, 429);

  const code = randomBytes(8).toString('hex').toUpperCase();
  const expiresAt = new Date(Date.now() + 10 * 60_000).toISOString();
  const { error } = await admin.from('jarvis_device_pairing_codes').insert({ user_id: auth.user.id, code_hash: digest(code), expires_at: expiresAt });
  if (error) return json({ error: 'Secure device pairing storage is unavailable.' }, 503);
  return json({ code, expiresAt, expiresInSeconds: 600, oneTime: true });
}
