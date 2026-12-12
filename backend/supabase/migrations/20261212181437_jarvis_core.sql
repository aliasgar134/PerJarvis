-- JARVIS core data plane. Additive, owner-scoped schema; no device is fabricated.
create extension if not exists pgcrypto with schema extensions;

create or replace function public.set_updated_at()
returns trigger language plpgsql set search_path = '' as $$
begin new.updated_at = pg_catalog.now(); return new; end;
$$;

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default 'JARVIS User' check (char_length(display_name) between 1 and 80),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table public.settings (
  user_id uuid primary key references auth.users(id) on delete cascade,
  values jsonb not null default '{"assistant_name":"JARVIS","personality":"Helpful, calm, intelligent, direct, honest about uncertainty.","language":"en","memory_enabled":true,"require_confirmation":true,"theme":"dark","daily_ai_limit_usd":0}'::jsonb,
  updated_at timestamptz not null default now(),
  check (jsonb_typeof(values) = 'object')
);
create table public.device_nodes (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
  display_name text not null check (char_length(display_name) between 1 and 80), platform text not null default 'unknown',
  os_version text, agent_version text, device_key text, enrolled_at timestamptz not null default now(), revoked_at timestamptz,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(), unique(user_id, device_key)
);
create table public.device_capabilities (
  id uuid primary key default gen_random_uuid(), device_id uuid not null references public.device_nodes(id) on delete cascade,
  capability text not null check (char_length(capability) between 1 and 80), supported boolean not null default true,
  details jsonb not null default '{}'::jsonb, updated_at timestamptz not null default now(), unique(device_id, capability)
);
create table public.device_heartbeats (
  id bigint generated always as identity primary key, device_id uuid not null references public.device_nodes(id) on delete cascade,
  received_at timestamptz not null default now(), battery_percent smallint check (battery_percent between 0 and 100),
  storage_total_bytes bigint check (storage_total_bytes >= 0), storage_free_bytes bigint check (storage_free_bytes >= 0),
  memory_total_bytes bigint check (memory_total_bytes >= 0), memory_available_bytes bigint check (memory_available_bytes >= 0),
  network_state text, cpu_arch text, payload jsonb not null default '{}'::jsonb
);
create index device_heartbeats_device_time on public.device_heartbeats(device_id, received_at desc);
create table public.conversations (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
  title text not null default 'New conversation' check (char_length(title) <= 160), archived_at timestamptz,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index conversations_owner_updated on public.conversations(user_id, updated_at desc);
create table public.messages (
  id uuid primary key default gen_random_uuid(), conversation_id uuid not null references public.conversations(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('user','assistant','system','tool')), content text not null check (char_length(content) <= 30000),
  provider text, model text, tool_calls jsonb, usage jsonb, created_at timestamptz not null default now()
);
create index messages_conversation_time on public.messages(conversation_id, created_at);
create table public.memories (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
  category text not null default 'preference' check (char_length(category) between 1 and 60), content text not null check (char_length(content) between 1 and 4000),
  source text not null default 'user-approved', enabled boolean not null default true, created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table public.skills (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
  slug text not null check (slug ~ '^[a-z0-9][a-z0-9_-]{1,60}$'), name text not null check (char_length(name) between 1 and 100),
  enabled boolean not null default false, config jsonb not null default '{}'::jsonb, created_at timestamptz not null default now(), unique(user_id, slug)
);
create table public.tool_permissions (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
  tool_name text not null, allowed boolean not null default false, confirmation_required boolean not null default true,
  updated_at timestamptz not null default now(), unique(user_id, tool_name)
);
create table public.tool_executions (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
  tool_name text not null, status text not null check (status in ('queued','running','succeeded','failed','denied','cancelled')),
  input_summary jsonb not null default '{}'::jsonb, result_summary jsonb, error_code text, requested_at timestamptz not null default now(), completed_at timestamptz
);
create table public.reminders (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 300), due_at timestamptz, completed_at timestamptz,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table public.calendar_events (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
  external_id text, source text not null default 'manual', title text not null, starts_at timestamptz not null, ends_at timestamptz,
  details text, created_at timestamptz not null default now(), check (ends_at is null or ends_at >= starts_at)
);
create table public.notes (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 200), body text not null default '' check (char_length(body) <= 30000),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table public.activity_logs (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
  event_type text not null, summary text not null, metadata jsonb not null default '{}'::jsonb, created_at timestamptz not null default now()
);
create table public.ai_providers (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
  provider text not null check (provider in ('gemini','groq','openrouter','openai_compatible')),
  model text not null check (char_length(model) between 1 and 160), enabled boolean not null default true, is_default boolean not null default false,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(), unique(user_id, provider, model)
);
create unique index ai_provider_one_default on public.ai_providers(user_id) where is_default;
create table public.model_usage (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
  provider text not null, model text not null, input_tokens integer, output_tokens integer,
  cost_usd numeric(12,8) check (cost_usd is null or cost_usd >= 0), latency_ms integer check (latency_ms >= 0), status text not null,
  created_at timestamptz not null default now()
);
create table public.sync_jobs (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
  device_id uuid references public.device_nodes(id) on delete set null, job_type text not null,
  status text not null default 'queued' check (status in ('queued','running','succeeded','failed','cancelled')),
  payload jsonb not null default '{}'::jsonb, result jsonb, attempts integer not null default 0 check (attempts >= 0),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table public.notifications (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
  title text not null, body text not null default '', read_at timestamptz, created_at timestamptz not null default now()
);

-- Every browser-visible personal table is isolated to the signed-in user's identity.
do $$
declare t text;
begin
  foreach t in array array['settings','device_nodes','conversations','memories','skills','tool_permissions','tool_executions','reminders','calendar_events','notes','activity_logs','ai_providers','model_usage','sync_jobs','notifications'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy owner_all on public.%I for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
  end loop;
  foreach t in array array['profiles','device_capabilities','device_heartbeats','messages'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
  end loop;
end $$;
grant usage, select on sequence public.device_heartbeats_id_seq to authenticated;
create policy own_profile on public.profiles for all to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));

create or replace function public.create_jarvis_profile()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles(id, display_name) values (new.id, coalesce(nullif(new.raw_user_meta_data->>'display_name',''), 'JARVIS User')) on conflict (id) do nothing;
  insert into public.settings(user_id) values (new.id) on conflict (user_id) do nothing;
  return new;
end;
$$;
create trigger jarvis_auth_user_created after insert on auth.users for each row execute function public.create_jarvis_profile();

-- Two-row ownership constraints and useful read paths.
create policy own_device_capabilities on public.device_capabilities for all to authenticated
  using (exists (select 1 from public.device_nodes d where d.id = device_id and d.user_id = (select auth.uid())))
  with check (exists (select 1 from public.device_nodes d where d.id = device_id and d.user_id = (select auth.uid())));
create policy own_device_heartbeats on public.device_heartbeats for all to authenticated
  using (exists (select 1 from public.device_nodes d where d.id = device_id and d.user_id = (select auth.uid())))
  with check (exists (select 1 from public.device_nodes d where d.id = device_id and d.user_id = (select auth.uid())));
create policy own_messages on public.messages for all to authenticated
  using (exists (select 1 from public.conversations c where c.id = conversation_id and c.user_id = (select auth.uid())) and user_id = (select auth.uid()))
  with check (exists (select 1 from public.conversations c where c.id = conversation_id and c.user_id = (select auth.uid())) and user_id = (select auth.uid()));

create trigger profile_updated before update on public.profiles for each row execute function public.set_updated_at();
create trigger settings_updated before update on public.settings for each row execute function public.set_updated_at();
create trigger device_updated before update on public.device_nodes for each row execute function public.set_updated_at();
create trigger conversation_updated before update on public.conversations for each row execute function public.set_updated_at();
create trigger memory_updated before update on public.memories for each row execute function public.set_updated_at();
create trigger note_updated before update on public.notes for each row execute function public.set_updated_at();
create trigger reminder_updated before update on public.reminders for each row execute function public.set_updated_at();
create trigger sync_updated before update on public.sync_jobs for each row execute function public.set_updated_at();
create trigger provider_updated before update on public.ai_providers for each row execute function public.set_updated_at();

create index reminders_owner_due on public.reminders(user_id, due_at) where completed_at is null;
create index notes_owner_updated on public.notes(user_id, updated_at desc);
create index memories_owner_enabled on public.memories(user_id, enabled, category);
create index activity_owner_time on public.activity_logs(user_id, created_at desc);
create index usage_owner_time on public.model_usage(user_id, created_at desc);
create index sync_owner_status on public.sync_jobs(user_id, status, created_at desc);
create index calendar_owner_time on public.calendar_events(user_id, starts_at);
create index notifications_owner_time on public.notifications(user_id, created_at desc);
