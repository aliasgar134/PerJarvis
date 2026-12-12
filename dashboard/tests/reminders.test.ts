import assert from 'node:assert/strict';
import test from 'node:test';
import { dueReminders, isReminderDue, reminderUrgency, shouldNotifyReminder, type ReminderRow } from '../lib/reminders/due.ts';

const now = new Date('2026-12-12T12:00:00.000Z');
const due = (overrides: Partial<ReminderRow> = {}): ReminderRow => ({
  id: 'id-1', title: 'Task', due_at: '2026-12-12T11:00:00.000Z', ...overrides,
});

test('isReminderDue requires an incomplete, parseable, past due time', () => {
  assert.equal(isReminderDue(due(), now), true);
  assert.equal(isReminderDue(due({ due_at: '2026-12-12T13:00:00.000Z' }), now), false);
  assert.equal(isReminderDue(due({ completed_at: '2026-12-12T11:30:00.000Z' }), now), false);
  assert.equal(isReminderDue(due({ due_at: null }), now), false);
  assert.equal(isReminderDue(due({ due_at: 'not-a-date' }), now), false);
});

test('dueReminders filters the full set', () => {
  const list = [
    due({ id: 'a', due_at: '2026-12-12T11:00:00.000Z' }),
    due({ id: 'b', due_at: '2026-12-12T13:00:00.000Z' }),
    due({ id: 'c', due_at: '2026-12-12T10:00:00.000Z', completed_at: '2026-12-12T09:00:00.000Z' }),
  ];
  const dueList = dueReminders(list, now);
  assert.deepEqual(dueList.map(r => r.id), ['a']);
});

test('reminderUrgency classifies overdue, today, and upcoming', () => {
  assert.equal(reminderUrgency(due({ due_at: '2026-12-12T11:00:00.000Z' }), now), 'overdue');
  assert.equal(reminderUrgency(due({ due_at: '2026-12-12T14:00:00.000Z' }), now), 'today');
  assert.equal(reminderUrgency(due({ due_at: '2026-12-20T14:00:00.000Z' }), now), 'upcoming');
  assert.equal(reminderUrgency(due({ due_at: null }), now), 'none');
  assert.equal(reminderUrgency(due({ completed_at: 'x' }), now), 'none');
});

test('shouldNotifyReminder is idempotent once reminded for the current due time', () => {
  const before = due({ last_reminded_at: null });
  assert.equal(shouldNotifyReminder(before, now), true);
  const afterSameDue = due({ last_reminded_at: '2026-12-12T11:30:00.000Z' });
  assert.equal(shouldNotifyReminder(afterSameDue, now), false);
  // A rescheduled (later) due time should be notified again.
  const rescheduled = due({ due_at: '2026-12-12T11:30:00.000Z', last_reminded_at: '2026-12-12T11:00:00.000Z' });
  assert.equal(shouldNotifyReminder(rescheduled, now), true);
  assert.equal(shouldNotifyReminder(due({ completed_at: 'x' }), now), false);
});
