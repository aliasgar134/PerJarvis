import { accessTokenFor, authenticatedUser } from '../../../../../lib/google-integration.ts';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
const json = (body: object, status = 200) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store, max-age=0' } });

export async function POST(request: Request) {
  const auth = await authenticatedUser(request);
  if ('error' in auth) return json({ error: auth.error }, auth.status);
  try {
    const credentials = await accessTokenFor(auth.userId);
    if (!credentials.scopes.includes('https://www.googleapis.com/auth/calendar.readonly')) return json({ error: 'Calendar read-only permission is missing. Reconnect Google and approve that scope.' }, 403);
    const url = new URL('https://www.googleapis.com/calendar/v3/calendars/primary/events');
    url.search = new URLSearchParams({ timeMin: new Date().toISOString(), singleEvents: 'true', orderBy: 'startTime', maxResults: '20', fields: 'items(id,summary,start,end),nextPageToken' }).toString();
    const response = await fetch(url, { headers: { Authorization: `Bearer ${credentials.accessToken}` }, cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(12_000) });
    const data: any = await response.json().catch(() => null);
    if (!response.ok) return json({ error: response.status === 401 ? 'Google access expired. Reconnect the account.' : 'Google Calendar could not be read.' }, response.status === 401 ? 401 : 502);
    const events = Array.isArray(data?.items) ? data.items.slice(0, 20).map((item: any) => ({
      id: typeof item?.id === 'string' ? item.id.slice(0, 240) : '',
      title: typeof item?.summary === 'string' ? item.summary.slice(0, 300) : '(untitled event)',
      startsAt: item?.start?.dateTime || item?.start?.date || null,
      endsAt: item?.end?.dateTime || item?.end?.date || null,
    })) : [];
    return json({ source: 'Google Calendar (read-only)', events });
  } catch (error) {
    return json({ error: error instanceof Error ? error.message : 'Google Calendar is not available.' }, 503);
  }
}
