import { authenticatedUser, adminClient, decryptTokenBundle, googleConfig } from '../../../../../lib/google-integration.ts';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
const json = (body: object, status = 200) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store, max-age=0' } });

export async function GET(request: Request) {
  const auth = await authenticatedUser(request);
  if ('error' in auth) return json({ error: auth.error }, auth.status);
  const admin = adminClient();
  const configured = googleConfig().configured && !!admin;
  if (!admin) return json({ configured: false, connected: false, error: 'Secure Google integration storage is not configured.' });
  const { data, error } = await admin.from('jarvis_google_credentials').select('account_email,granted_scopes,connected_at').eq('user_id', auth.userId).maybeSingle();
  if (error) return json({ configured, connected: false, error: 'Google integration status could not be loaded.' }, 503);
  const scopes: string[] = data?.granted_scopes || [];
  return json({ configured, connected: !!data, accountEmail: data?.account_email || null, connectedAt: data?.connected_at || null,
    calendarReadOnly: scopes.includes('https://www.googleapis.com/auth/calendar.readonly'),
    gmailMetadataOnly: scopes.includes('https://www.googleapis.com/auth/gmail.metadata') });
}

export async function DELETE(request: Request) {
  const auth = await authenticatedUser(request);
  if ('error' in auth) return json({ error: auth.error }, auth.status);
  const admin = adminClient();
  if (!admin) return json({ error: 'Secure Google integration storage is not configured.' }, 503);
  const { data, error } = await admin.from('jarvis_google_credentials').select('encrypted_token_bundle').eq('user_id', auth.userId).maybeSingle();
  if (error) return json({ error: 'Google integration status could not be loaded.' }, 503);
  let revocationConfirmed = false;
  if (data) {
    try {
      const bundle = decryptTokenBundle(data.encrypted_token_bundle);
      const response = await fetch('https://oauth2.googleapis.com/revoke', { method: 'POST', cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(8000), headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ token: bundle.refresh_token || bundle.access_token }) });
      revocationConfirmed = response.ok;
    } catch { /* Remove local access even if the provider revocation endpoint is unavailable. */ }
  }
  const { error: deleteError } = await admin.from('jarvis_google_credentials').delete().eq('user_id', auth.userId);
  if (deleteError) return json({ error: 'Google credentials could not be removed from JARVIS storage.' }, 503);
  return json({ connected: false, revocationConfirmed });
}
