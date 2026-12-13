// Supabase Edge Function: scheduled reminder delivery.
//
// Invoked by Supabase Cron (or manually). Uses the service-role key to call the
// idempotent SQL function `jarvis_create_reminder_notifications()`, which converts due,
// uncompleted reminders into in-app notifications and stamps `last_reminded_at` so that
// repeated invocations never duplicate a notice. Real push/email delivery (if configured)
// is performed by a separate notification adapter; this function owns only the durable
// "something is due" record so the rest of the system can react to it.
//
// Set the function secrets: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, and optionally
// JARVIS_REMINDER_WEBHOOK_URL to fan out to an external notifier.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const ALLOWED_WEBHOOK_HOSTS = ['hooks.slack.com', 'api.telegram.org'];

Deno.serve(async (_req) => {
  const url = Deno.env.get('SUPABASE_URL');
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !serviceKey) {
    return new Response(JSON.stringify({ ok: false, error: 'Reminder delivery is not configured.' }), {
      status: 503,
      headers: { 'content-type': 'application/json' },
    });
  }

  const admin = createClient(url, serviceKey, { auth: { persistSession: false } });

  let scanned = 0;
  try {
    const { data, error } = await admin.rpc('jarvis_create_reminder_notifications');
    if (error) throw error;
    scanned = typeof data === 'number' ? data : 0;
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Delivery failed.';
    return new Response(JSON.stringify({ ok: false, error: message }), {
      status: 502,
      headers: { 'content-type': 'application/json' },
    });
  }

  // Optional fan-out to a single allow-listed webhook (no arbitrary outbound URLs).
  const webhook = Deno.env.get('JARVIS_REMINDER_WEBHOOK_URL');
  if (webhook && scanned > 0) {
    try {
      const host = new URL(webhook).host;
      if (ALLOWED_WEBHOOK_HOSTS.includes(host)) {
        await fetch(webhook, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ type: 'jarvis.reminders.due', count: scanned }),
        });
      }
    } catch {
      // Best-effort fan-out; never fail the job because a webhook was unreachable.
    }
  }

  return new Response(JSON.stringify({ ok: true, scanned, notified: scanned }), {
    status: 200,
    headers: { 'content-type': 'application/json' },
  });
});
