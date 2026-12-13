import { userScopedClient, bearerToken } from '../../../../lib/google-integration.ts';
import { dueReminders, reminderUrgency } from '../../../../lib/reminders/due.ts';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const json = (body: object, status = 200) =>
  Response.json(body, { status, headers: { 'Cache-Control': 'no-store, max-age=0' } });

// Returns reminders that are currently due for the signed-in user.
export async function GET(request: Request) {
  const client = userScopedClient(request);
  const token = bearerToken(request);
  if (!client || !token) return json({ error: 'Sign in to view reminders.' }, 401);
  const { data: auth, error: authError } = await client.auth.getUser(token);
  if (authError || !auth.user) return json({ error: 'Your session is invalid. Sign in again.' }, 401);

  const { data, error } = await client
    .from('reminders')
    .select('id,title,due_at,completed_at,last_reminded_at')
    .eq('user_id', auth.user.id)
    .order('due_at', { ascending: true });
  if (error) return json({ error: 'Reminders could not be loaded.' }, 503);

  const rows = data || [];
  const due = dueReminders(rows).map(r => ({ id: r.id, title: r.title, dueAt: r.due_at, urgency: reminderUrgency(r) }));
  return json({ count: due.length, reminders: due });
}
