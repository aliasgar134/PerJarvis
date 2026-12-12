import { adminClient, GOOGLE_SCOPES, googleConfig, GOOGLE_STATE_COOKIE, readCookie, TokenBundle, decryptTokenBundle, encryptTokenBundle, verifyOAuthState } from '../../../../../lib/google-integration.ts';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

async function revokeBestEffort(token: string) {
  if (!token) return;
  try { await fetch('https://oauth2.googleapis.com/revoke', { method: 'POST', cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(8000), headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ token }) }); } catch { /* Best-effort cleanup; never log a credential. */ }
}

function finish(redirectUri: string, result: string) {
  const origin = new URL(redirectUri).origin;
  return new Response(null, { status: 303, headers: {
    Location: `${origin}/?google=${encodeURIComponent(result)}`,
    'Cache-Control': 'no-store, max-age=0',
    'Set-Cookie': `${GOOGLE_STATE_COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`,
  } });
}

export async function GET(request: Request) {
  const config = googleConfig();
  if (!config.configured) return new Response('Google OAuth is not configured.', { status: 503, headers: { 'Cache-Control': 'no-store' } });
  const url = new URL(request.url);
  const state = url.searchParams.get('state') || '';
  const code = url.searchParams.get('code') || '';
  if (url.searchParams.has('error')) return finish(config.redirectUri, 'cancelled');
  const cookie = readCookie(request, GOOGLE_STATE_COOKIE);
  const stateData = verifyOAuthState(cookie, state);
  if (!stateData || code.length < 8 || code.length > 2048) return finish(config.redirectUri, 'error');
  const admin = adminClient();
  if (!admin) return finish(config.redirectUri, 'error');

  let cleanupToken = '';
  try {
    const tokenResponse = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST', cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(15_000),
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ code, client_id: config.clientId, client_secret: config.clientSecret, redirect_uri: config.redirectUri, grant_type: 'authorization_code' }),
    });
    const tokenData: any = await tokenResponse.json().catch(() => null);
    cleanupToken = typeof tokenData?.refresh_token === 'string' ? tokenData.refresh_token : typeof tokenData?.access_token === 'string' ? tokenData.access_token : '';
    if (!tokenResponse.ok || typeof tokenData?.access_token !== 'string' || typeof tokenData?.refresh_token !== 'string') {
      await revokeBestEffort(cleanupToken);
      return finish(config.redirectUri, 'error');
    }
    const scopes = typeof tokenData.scope === 'string' ? tokenData.scope.split(/\s+/).filter(Boolean) : [];
    if (!GOOGLE_SCOPES.every(scope => scopes.includes(scope))) { await revokeBestEffort(cleanupToken); return finish(config.redirectUri, 'scope'); }

    const profileResponse = await fetch('https://openidconnect.googleapis.com/v1/userinfo', {
      headers: { Authorization: `Bearer ${tokenData.access_token}` }, cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(10_000),
    });
    const profile: any = await profileResponse.json().catch(() => null);
    if (!profileResponse.ok || typeof profile?.email !== 'string' || profile.email_verified !== true) { await revokeBestEffort(cleanupToken); return finish(config.redirectUri, 'error'); }

    const bundle: TokenBundle = {
      access_token: tokenData.access_token,
      refresh_token: tokenData.refresh_token,
      expires_at: Date.now() + Math.max(60, Number(tokenData.expires_in) || 3600) * 1000,
      scope: scopes,
    };
    const { data: previous, error: previousError } = await admin.from('jarvis_google_credentials').select('encrypted_token_bundle').eq('user_id', stateData.userId).maybeSingle();
    if (previousError) { await revokeBestEffort(cleanupToken); return finish(config.redirectUri, 'error'); }
    const { error } = await admin.from('jarvis_google_credentials').upsert({
      user_id: stateData.userId,
      encrypted_token_bundle: encryptTokenBundle(bundle),
      granted_scopes: scopes,
      account_email: profile.email,
      access_expires_at: new Date(bundle.expires_at).toISOString(),
      connected_at: new Date().toISOString(),
    }, { onConflict: 'user_id' });
    if (error) { await revokeBestEffort(cleanupToken); return finish(config.redirectUri, 'error'); }
    if (previous?.encrypted_token_bundle) {
      try {
        const oldBundle = decryptTokenBundle(previous.encrypted_token_bundle);
        if (oldBundle.refresh_token && oldBundle.refresh_token !== cleanupToken) await revokeBestEffort(oldBundle.refresh_token);
      } catch { /* New credentials are stored; an unreadable old bundle cannot be revoked safely. */ }
    }
    return finish(config.redirectUri, 'connected');
  } catch {
    await revokeBestEffort(cleanupToken);
    return finish(config.redirectUri, 'error');
  }
}
