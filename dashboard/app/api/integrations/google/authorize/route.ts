import { randomBytes } from 'node:crypto';
import { authenticatedUser, adminClient, GOOGLE_SCOPES, googleConfig, signOAuthState, GOOGLE_STATE_COOKIE } from '../../../../../lib/google-integration.ts';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
const json = (body: object, status = 200, headers?: HeadersInit) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store, max-age=0', ...Object.fromEntries(new Headers(headers).entries()) } });

export async function POST(request: Request) {
  const auth = await authenticatedUser(request);
  if ('error' in auth) return json({ error: auth.error }, auth.status);
  const config = googleConfig();
  if (!config.configured || !adminClient()) return json({ error: 'Google read-only integration is not configured. The server owner must set its OAuth client, callback URL, token-encryption key, state secret, and secure Supabase storage first.' }, 503);
  let callback: URL;
  try { callback = new URL(config.redirectUri); if (callback.protocol !== 'https:' || callback.username || callback.password || callback.search || callback.hash) throw new Error(); }
  catch { return json({ error: 'The approved Google callback URL must be a clean HTTPS URL.' }, 503); }
  const state = randomBytes(32).toString('base64url');
  const signedState = signOAuthState({ state, userId: auth.userId, createdAt: Date.now() });
  const authorizationUrl = new URL('https://accounts.google.com/o/oauth2/v2/auth');
  authorizationUrl.search = new URLSearchParams({
    client_id: config.clientId,
    redirect_uri: config.redirectUri,
    response_type: 'code',
    scope: GOOGLE_SCOPES.join(' '),
    access_type: 'offline',
    prompt: 'consent',
    include_granted_scopes: 'false',
    state,
  }).toString();
  return json({ authorizationUrl: authorizationUrl.toString(), scopes: ['Calendar read-only', 'Gmail headers/labels only'] }, 200, {
    'Set-Cookie': `${GOOGLE_STATE_COOKIE}=${signedState}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=600`,
  });
}
