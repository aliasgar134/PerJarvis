import { userScopedClient, bearerToken } from '../../../lib/google-integration.ts';
import { dueReminders } from '../../../lib/reminders/due.ts';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const json = (body: object, status = 200) =>
  Response.json(body, { status, headers: { 'Cache-Control': 'no-store, max-age=0' } });

// Owner-scoped notifications plus a live count of due reminders. The dashboard
// can poll this to surface reminders without re-deriving due state client-side.
export async function GET(request: Request) {
  const client = userScopedClient(request);
  const token = bearerToken(request);
  if (!client || !token) return json({ error: 'Sign in to view notifications.' }, 401);
  const { data: auth, error: authError } = await client.auth.getUser(token);
  if (authError || !auth.user) return json({ error: 'Your session is invalid. Sign in again.' }, 401);

  const [{ data: notifications, error: notificationError }, { data: reminders, error: reminderError }] = await Promise.all([
    client
      .from('notifications')
      .select('id,title,body,read_at,created_at,reminder_id')
      .eq('user_id', auth.user.id)
      .order('created_at', { ascending: false })
      .limit(50),
    client.from('reminders').select('id,title,due_at,completed_at,last_reminded_at').eq('user_id', auth.user.id),
  ]);
  if (notificationError || reminderError) return json({ error: 'Notifications could not be loaded.' }, 503);

  return json({
    notifications: notifications || [],
    dueReminderCount: dueReminders(reminders || []).length,
  });
}
