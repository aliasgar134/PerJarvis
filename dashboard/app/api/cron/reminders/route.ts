import { adminClient } from '../../../../lib/google-integration.ts';
import { deliverDueReminders } from '../../../../lib/reminders/delivery.ts';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 30;

const json = (body: object, status = 200) =>
  Response.json(body, { status, headers: { 'Cache-Control': 'no-store, max-age=0' } });

function authorized(request: Request): boolean {
  const expected = process.env.JARVIS_CRON_SECRET?.trim();
  if (!expected) return false;
  const header = request.headers.get('x-cron-secret') || '';
  const query = new URL(request.url).searchParams.get('secret') || '';
  return header === expected || query === expected;
}

// Scheduled reminder delivery. Triggered by Vercel Cron (GET) or a manual POST. Guarded by a
// server-only shared secret; it never runs on an unauthenticated request.
export async function GET(request: Request) {
  if (!authorized(request)) return json({ error: 'Unauthorized.' }, 401);
  const admin = adminClient();
  if (!admin) return json({ error: 'Reminder delivery is not configured on this server.' }, 503);
  try {
    const result = await deliverDueReminders(admin);
    return json({ ok: true, ...result });
  } catch (error) {
    return json({ ok: false, error: error instanceof Error ? error.message : 'Delivery failed.' }, 503);
  }
}

export const POST = GET;
