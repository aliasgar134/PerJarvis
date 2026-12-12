import { accessTokenFor, authenticatedUser } from '../../../../../lib/google-integration.ts';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
const json = (body: object, status = 200) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store, max-age=0' } });

export async function POST(request: Request) {
  const auth = await authenticatedUser(request);
  if ('error' in auth) return json({ error: auth.error }, auth.status);
  try {
    const credentials = await accessTokenFor(auth.userId);
    if (!credentials.scopes.includes('https://www.googleapis.com/auth/gmail.metadata')) return json({ error: 'Gmail metadata permission is missing. Reconnect Google and approve that scope.' }, 403);
    const listUrl = new URL('https://gmail.googleapis.com/gmail/v1/users/me/messages');
    listUrl.search = new URLSearchParams({ labelIds: 'INBOX', maxResults: '10' }).toString();
    const listResponse = await fetch(listUrl, { headers: { Authorization: `Bearer ${credentials.accessToken}` }, cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(12_000) });
    const list: any = await listResponse.json().catch(() => null);
    if (!listResponse.ok) return json({ error: listResponse.status === 401 ? 'Google access expired. Reconnect the account.' : 'Gmail metadata could not be read.' }, listResponse.status === 401 ? 401 : 502);
    const refs: any[] = Array.isArray(list?.messages) ? list.messages.slice(0, 10) : [];
    const messages = await Promise.all(refs.map(async ref => {
      if (typeof ref?.id !== 'string' || !/^[A-Za-z0-9_-]{1,200}$/.test(ref.id)) return null;
      const detailUrl = new URL(`https://gmail.googleapis.com/gmail/v1/users/me/messages/${encodeURIComponent(ref.id)}`);
      const params = new URLSearchParams({ format: 'metadata', fields: 'id,payload(headers)' });
      for (const header of ['From', 'Subject', 'Date']) params.append('metadataHeaders', header);
      detailUrl.search = params.toString();
      const response = await fetch(detailUrl, { headers: { Authorization: `Bearer ${credentials.accessToken}` }, cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(10_000) });
      if (!response.ok) throw new Error('Gmail metadata request failed.');
      const message: any = await response.json().catch(() => null);
      const headers: any[] = Array.isArray(message?.payload?.headers) ? message.payload.headers : [];
      const header = (name: string) => headers.find(value => typeof value?.name === 'string' && value.name.toLowerCase() === name.toLowerCase())?.value;
      return {
        id: typeof message?.id === 'string' ? message.id : ref.id,
        from: typeof header('From') === 'string' ? header('From').slice(0, 300) : '',
        subject: typeof header('Subject') === 'string' ? header('Subject').slice(0, 300) : '(no subject)',
        date: typeof header('Date') === 'string' ? header('Date').slice(0, 120) : '',
      };
    }));
    return json({ source: 'Gmail (metadata-only, read-only)', messages: messages.filter(Boolean) });
  } catch (error) {
    return json({ error: error instanceof Error ? error.message : 'Gmail metadata is not available.' }, 503);
  }
}
