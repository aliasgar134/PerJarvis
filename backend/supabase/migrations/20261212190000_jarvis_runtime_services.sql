-- Runtime services added after the core orchestration work:
--  * reminder delivery markers + a server-side, idempotent notification creator
--  * owner-scoped cloud file transfer metadata + a private Storage bucket
--  * device token invalidation for recovery (keeps the node, forces re-enrollment)

-- Reminder delivery: record the last time we notified about a reminder so the
-- delivery worker is idempotent across cron/edge invocations.
alter table public.reminders add column if not exists last_reminded_at timestamptz;
create index if not exists reminders_owner_reminded on public.reminders(user_id, last_reminded_at)
  where completed_at is null;

-- Notifications can be linked to a reminder so the delivery worker never
-- duplicates a reminder notice for the same reminder.
alter table public.notifications add column if not exists reminder_id uuid
  references public.reminders(id) on delete cascade;
create unique index if not exists notifications_user_reminder_unique
  on public.notifications(user_id, reminder_id) where reminder_id is not null;
create trigger notifications_updated before update on public.notifications
  for each row execute function public.set_updated_at();

-- Owner-scoped cloud file transfer metadata. Actual bytes live in a private
-- Storage bucket; this table records intent, ownership and lifecycle.
create table if not exists public.file_transfers (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  device_id uuid references public.device_nodes(id) on delete set null,
  filename text not null check (char_length(filename) between 1 and 255),
  content_type text not null default 'application/octet-stream' check (char_length(content_type) between 1 and 128),
  size_bytes bigint not null check (size_bytes >= 0 and size_bytes <= 52428800),
  storage_object text not null check (char_length(storage_object) between 1 and 512),
  direction text not null check (direction in ('upload','download')),
  status text not null default 'pending' check (status in ('pending','ready','completed','failed','cancelled')),
  created_at timestamptz not null default now(),
  expires_at timestamptz,
  updated_at timestamptz not null default now()
);
create index if not exists file_transfers_owner_created on public.file_transfers(user_id, created_at desc);
create trigger file_transfers_updated before update on public.file_transfers
  for each row execute function public.set_updated_at();
alter table public.file_transfers enable row level security;
revoke all on public.file_transfers from public, anon, authenticated;
grant select, insert, update, delete on public.file_transfers to authenticated;
create policy own_file_transfers on public.file_transfers
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

-- Private Storage bucket for personal files. Objects live at "<user_id>/<file_id>".
insert into storage.buckets (id, name, public)
values ('jarvis-files', 'jarvis-files', false)
on conflict (id) do nothing;

-- Signed-in browser users may manage only the prefix that equals their own user id.
drop policy if exists jarvis_files_owner on storage.objects;
create policy jarvis_files_owner on storage.objects
  for all to authenticated
  using (bucket_id = 'jarvis-files' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'jarvis-files' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- Idempotent reminder -> notification delivery. Service-role only. Scans due,
-- uncompleted reminders whose current due time has not yet been notified, creates
-- one in-app notification per reminder, and stamps last_reminded_at.
create or replace function public.jarvis_create_reminder_notifications()
returns integer language plpgsql security definer set search_path = '' as $$
declare created integer := 0; r record;
begin
  for r in
    select id, user_id, title, due_at from public.reminders
    where completed_at is null and due_at is not null and due_at <= pg_catalog.now()
      and (last_reminded_at is null or last_reminded_at < due_at)
    for update skip locked
  loop
    insert into public.notifications(user_id, title, body, reminder_id)
      values (r.user_id,
              'Reminder: ' || left(coalesce(r.title, 'Task'), 200),
              'Due ' || to_char(r.due_at at time zone 'UTC', 'YYYY-MM-DD HH24:MI UTC'),
              r.id)
    on conflict (user_id, reminder_id) do nothing;
    update public.reminders set last_reminded_at = pg_catalog.now() where id = r.id;
    created := created + 1;
  end loop;
  return created;
end;
$$;
revoke all on function public.jarvis_create_reminder_notifications() from public, anon, authenticated;
grant execute on function public.jarvis_create_reminder_notifications() to service_role;

-- Device recovery: invalidate a device's bearer tokens without deleting the node,
-- so the owner can re-enroll it with a fresh one-time code. Ownership enforced.
create or replace function public.jarvis_invalidate_device_tokens(p_device_id uuid, p_user_id uuid)
returns integer language plpgsql security definer set search_path = '' as $$
declare n integer;
begin
  if auth.role() <> 'service_role' or p_device_id is null or p_user_id is null then
    raise exception 'not authorized or invalid recovery request';
  end if;
  update public.jarvis_device_access_tokens t
    set revoked_at = pg_catalog.now()
    from public.device_nodes d
    where t.device_id = d.id and d.id = p_device_id and d.user_id = p_user_id and t.revoked_at is null;
  get diagnostics n = row_count;
  return n;
end;
$$;
revoke all on function public.jarvis_invalidate_device_tokens(uuid, uuid) from public, anon, authenticated;
grant execute on function public.jarvis_invalidate_device_tokens(uuid, uuid) to service_role;
