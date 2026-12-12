export type ReminderRow = {
  id: string;
  title?: string | null;
  due_at?: string | null;
  completed_at?: string | null;
  last_reminded_at?: string | null;
};

export type Urgency = 'overdue' | 'today' | 'upcoming' | 'none';

/** A reminder is due only when it is incomplete, has a parseable due time, and that time has passed. */
export function isReminderDue(reminder: ReminderRow, now: Date = new Date()): boolean {
  if (reminder.completed_at) return false;
  if (!reminder.due_at) return false;
  const due = Date.parse(reminder.due_at);
  if (!Number.isFinite(due)) return false;
  return due <= now.getTime();
}

export function dueReminders(reminders: ReminderRow[], now: Date = new Date()): ReminderRow[] {
  return reminders.filter(reminder => isReminderDue(reminder, now));
}

export function reminderUrgency(reminder: ReminderRow, now: Date = new Date()): Urgency {
  if (reminder.completed_at || !reminder.due_at) return 'none';
  const due = Date.parse(reminder.due_at);
  if (!Number.isFinite(due)) return 'none';
  if (due <= now.getTime()) return 'overdue';
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const endOfToday = startOfToday + 24 * 3_600_000;
  if (due >= startOfToday && due < endOfToday) return 'today';
  return 'upcoming';
}

/**
 * Idempotency check for the delivery worker: a reminder should be notified only
 * when it is currently due and we have not already notified for its current due time.
 */
export function shouldNotifyReminder(reminder: ReminderRow, now: Date = new Date()): boolean {
  if (!isReminderDue(reminder, now)) return false;
  if (reminder.last_reminded_at) {
    const reminded = Date.parse(reminder.last_reminded_at);
    const due = reminder.due_at ? Date.parse(reminder.due_at) : NaN;
    if (Number.isFinite(reminded) && Number.isFinite(due) && reminded >= due) return false;
  }
  return true;
}
