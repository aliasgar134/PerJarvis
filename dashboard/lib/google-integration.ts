import { createCipheriv, createDecipheriv, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';

export const GOOGLE_SCOPES = [
  'openid',
  'https://www.googleapis.com/auth/userinfo.email',
  'https://www.googleapis.com/auth/calendar.readonly',
  'https://www.googleapis.com/auth/gmail.metadata',
] as const;
export const GOOGLE_STATE_COOKIE = '__Host-jarvis-google-state';
export type TokenBundle = { access_token: string; refresh_token: string; expires_at: number; scope: string[] };

export function googleConfig() {
  const clientId = process.env.GOOGLE_OAUTH_CLIENT_ID?.trim() || '';
  const clientSecret = process.env.GOOGLE_OAUTH_CLIENT_SECRET?.trim() || '';
  const redirectUri = process.env.JARVIS_GOOGLE_REDIRECT_URI?.trim() || '';
  const configured = !!clientId && !!clientSecret && !!redirectUri && !!encryptionKey() && !!stateSecret();
  return { configured, clientId, clientSecret, redirectUri };
}

function encryptionKey(): Buffer | null {
  const encoded = process.env.JARVIS_GOOGLE_TOKEN_KEY?.trim() || '';
  if (!/^[A-Za-z0-9+/]{43}=$/.test(encoded)) return null;
  try {
    const key = Buffer.from(encoded, 'base64');
    return key.length === 32 ? key : null;
  } catch { return null; }
}
function stateSecret() {
  const secret = process.env.JARVIS_GOOGLE_STATE_SECRET?.trim() || '';
  return secret.length >= 32 ? secret : '';
}

export function encryptTokenBundle(bundle: TokenBundle) {
  const key = encryptionKey();
  if (!key) throw new Error('Google token encryption is not configured.');
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const ciphertext = Buffer.concat([cipher.update(JSON.stringify(bundle), 'utf8'), cipher.final()]);
  return `v1.${iv.toString('base64url')}.${ciphertext.toString('base64url')}.${cipher.getAuthTag().toString('base64url')}`;
}

export function decryptTokenBundle(value: string): TokenBundle {
  const key = encryptionKey();
  if (!key) throw new Error('Google token encryption is not configured.');
  const [version, ivText, ciphertextText, tagText, extra] = value.split('.');
  if (version !== 'v1' || !ivText || !ciphertextText || !tagText || extra) throw new Error('Encrypted Google credentials are invalid.');
  const decipher = createDecipheriv('aes-256-gcm', key, Buffer.from(ivText, 'base64url'));
  decipher.setAuthTag(Buffer.from(tagText, 'base64url'));
  const plaintext = Buffer.concat([decipher.update(Buffer.from(ciphertextText, 'base64url')), decipher.final()]).toString('utf8');
  const parsed = JSON.parse(plaintext);
  if (typeof parsed?.access_token !== 'string' || typeof parsed?.refresh_token !== 'string' || !Number.isFinite(parsed?.expires_at) || !Array.isArray(parsed?.scope)) throw new Error('Encrypted Google credentials are invalid.');
  return parsed as TokenBundle;
}

export function signOAuthState(value: { state: string; userId: string; createdAt: number }) {
  const secret = stateSecret();
  if (!secret) throw new Error('Google OAuth state protection is not configured.');
  const payload = Buffer.from(JSON.stringify(value)).toString('base64url');
  const signature = createHmac('sha256', secret).update(payload).digest('base64url');
  return `${payload}.${signature}`;
}

export function verifyOAuthState(value: string, expectedState: string) {
  const secret = stateSecret();
  if (!secret || value.length > 4096) return null;
  const [payload, signature, extra] = value.split('.');
  if (!payload || !signature || extra) return null;
  const expected = createHmac('sha256', secret).update(payload).digest();
  let actual: Buffer;
  try { actual = Buffer.from(signature, 'base64url'); } catch { return null; }
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (parsed?.state !== expectedState || typeof parsed?.userId !== 'string' || !Number.isFinite(parsed?.createdAt)) return null;
    if (Date.now() - parsed.createdAt > 10 * 60_000 || parsed.createdAt > Date.now() + 30_000) return null;
    return { userId: parsed.userId as string };
  } catch { return null; }
}

export function readCookie(request: Request, name: string) {
  const cookie = request.headers.get('cookie') || '';
  for (const part of cookie.split(';')) {
    const [key, ...rest] = part.trim().split('=');
    if (key === name) return rest.join('=');
  }
  return '';
}

export function bearerToken(request: Request) {
  const token = request.headers.get('authorization')?.match(/^Bearer\s+(.+)$/i)?.[1] || '';
  return token.length <= 8192 ? token : '';
}

export function userScopedClient(request: Request) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim();
  const token = bearerToken(request);
  if (!url || !key || !token) return null;
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false }, global: { headers: { Authorization: `Bearer ${token}` } } });
}

export function adminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  return url && key ? createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } }) : null;
}

export async function accessTokenFor(userId: string) {
  const admin = adminClient();
  if (!admin) throw new Error('Google integration storage is not configured on this server.');
  const { data, error } = await admin.from('jarvis_google_credentials').select('encrypted_token_bundle,account_email').eq('user_id', userId).maybeSingle();
  if (error || !data) throw new Error('Connect Google from Settings first.');
  const bundle = decryptTokenBundle(data.encrypted_token_bundle);
  if (bundle.expires_at <= Date.now() + 60_000) {
    const config = googleConfig();
    if (!config.configured || !bundle.refresh_token) throw new Error('Google authorization expired. Disconnect and reconnect the account.');
    let response: Response;
    try {
      response = await fetch('https://oauth2.googleapis.com/token', {
        method: 'POST', cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(12_000),
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ client_id: config.clientId, client_secret: config.clientSecret, refresh_token: bundle.refresh_token, grant_type: 'refresh_token' }),
      });
    } catch { throw new Error('Google token refresh failed; no integration data was loaded.'); }
    const refreshed: any = await response.json().catch(() => null);
    if (!response.ok || typeof refreshed?.access_token !== 'string') throw new Error('Google token refresh was rejected. Reconnect the account.');
    const next: TokenBundle = {
      access_token: refreshed.access_token,
      refresh_token: bundle.refresh_token,
      expires_at: Date.now() + Math.max(60, Number(refreshed.expires_in) || 3600) * 1000,
      scope: Array.isArray(bundle.scope) ? bundle.scope : [],
    };
    const { error: updateError } = await admin.from('jarvis_google_credentials').update({ encrypted_token_bundle: encryptTokenBundle(next), access_expires_at: new Date(next.expires_at).toISOString() }).eq('user_id', userId);
    if (updateError) throw new Error('Refreshed Google credentials could not be saved securely.');
    return { accessToken: next.access_token, email: data.account_email, scopes: next.scope };
  }
  return { accessToken: bundle.access_token, email: data.account_email, scopes: bundle.scope };
}

export async function authenticatedUser(request: Request) {
  const client = userScopedClient(request);
  const token = bearerToken(request);
  if (!client || !token) return { error: 'Sign in to manage Google integrations.', status: 401 as const };
  const { data, error } = await client.auth.getUser(token);
  if (error || !data.user) return { error: 'Your session is invalid. Sign in again.', status: 401 as const };
  return { client, userId: data.user.id };
}
