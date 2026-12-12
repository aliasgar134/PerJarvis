import type { SupabaseClient } from '@supabase/supabase-js';

export type DeliveryResult = { scanned: number; notified: number };

/**
 * Invoke the server-side, idempotent SQL function that converts due reminders into
 * in-app notifications. The database owns the due-scan, the unique-key de-duplication,
 * and the last_reminded_at stamp, so repeated cron/edge invocations are safe.
 */
export async function deliverDueReminders(admin: SupabaseClient): Promise<DeliveryResult> {
  const { data, error } = await admin.rpc('jarvis_create_reminder_notifications');
  if (error) throw new Error('Reminder delivery service is unavailable.');
  const scanned = typeof data === 'number' ? data : 0;
  return { scanned, notified: scanned };
}
