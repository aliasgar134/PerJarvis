-- Add non-billable development/local routes while keeping all remote providers locked off.
-- Existing settings are not overwritten; new accounts inherit zero-valued limits.
alter table public.ai_providers drop constraint if exists ai_providers_provider_check;
alter table public.ai_providers add constraint ai_providers_provider_check
  check (provider in ('mock','ollama','gemini','groq','openrouter','openai_compatible'));
alter table public.settings alter column values set default
  '{"assistant_name":"JARVIS","personality":"Helpful, calm, intelligent, direct, honest about uncertainty.","language":"en","memory_enabled":true,"require_confirmation":true,"theme":"dark","daily_ai_limit_usd":0,"monthly_ai_limit_usd":0,"paid_provider_access":false,"automatic_paid_fallback":false}'::jsonb;

-- A separate month ledger makes future, explicitly authorized paid calls obey both caps.
create table public.jarvis_ai_budget_monthly (
  user_id uuid not null references auth.users(id) on delete cascade,
  budget_month date not null check (extract(day from budget_month) = 1),
  spent_usd numeric(14,8) not null default 0 check (spent_usd >= 0),
  reserved_usd numeric(14,8) not null default 0 check (reserved_usd >= 0),
  primary key (user_id, budget_month)
);
alter table public.jarvis_ai_budget_monthly enable row level security;
revoke all on public.jarvis_ai_budget_monthly from public, anon, authenticated;
grant select, insert, update, delete on public.jarvis_ai_budget_monthly to service_role;

alter table public.jarvis_ai_budget_reservations add column if not exists budget_month date;
update public.jarvis_ai_budget_reservations set budget_month = date_trunc('month', budget_date)::date where budget_month is null;
alter table public.jarvis_ai_budget_reservations alter column budget_month set not null;
create index if not exists jarvis_ai_reservations_user_month on public.jarvis_ai_budget_reservations(user_id, budget_month, status);

-- Replace the daily-only RPC with an atomic daily + monthly reservation/settlement pair.
drop function if exists public.jarvis_reserve_ai_budget(uuid,numeric,numeric,numeric);
create or replace function public.jarvis_reserve_ai_budget(
  p_user_id uuid, p_amount numeric, p_user_daily_limit numeric, p_global_daily_limit numeric,
  p_user_monthly_limit numeric, p_global_monthly_limit numeric
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  d date := (pg_catalog.now() at time zone 'UTC')::date;
  m date := pg_catalog.date_trunc('month', pg_catalog.now() at time zone 'UTC')::date;
  daily_spent numeric; daily_reserved numeric; monthly_spent numeric; monthly_reserved numeric; reservation_id uuid;
begin
  if auth.role() <> 'service_role' or p_user_id is null or p_amount is null or p_amount <= 0
    or p_user_daily_limit is null or p_global_daily_limit is null or p_user_monthly_limit is null or p_global_monthly_limit is null
    or p_user_daily_limit <= 0 or p_global_daily_limit <= 0 or p_user_monthly_limit <= 0 or p_global_monthly_limit <= 0 then
    raise exception 'not authorized or invalid budget';
  end if;
  insert into public.jarvis_ai_budget_daily(user_id,budget_date) values(p_user_id,d) on conflict do nothing;
  insert into public.jarvis_ai_budget_monthly(user_id,budget_month) values(p_user_id,m) on conflict do nothing;
  select spent_usd,reserved_usd into daily_spent,daily_reserved from public.jarvis_ai_budget_daily where user_id=p_user_id and budget_date=d for update;
  select spent_usd,reserved_usd into monthly_spent,monthly_reserved from public.jarvis_ai_budget_monthly where user_id=p_user_id and budget_month=m for update;
  if daily_spent + daily_reserved + p_amount > least(p_user_daily_limit,p_global_daily_limit)
    or monthly_spent + monthly_reserved + p_amount > least(p_user_monthly_limit,p_global_monthly_limit) then return null; end if;
  update public.jarvis_ai_budget_daily set reserved_usd=reserved_usd+p_amount where user_id=p_user_id and budget_date=d;
  update public.jarvis_ai_budget_monthly set reserved_usd=reserved_usd+p_amount where user_id=p_user_id and budget_month=m;
  insert into public.jarvis_ai_budget_reservations(user_id,budget_date,budget_month,reserved_usd)
    values(p_user_id,d,m,p_amount) returning id into reservation_id;
  return reservation_id;
end;
$$;

create or replace function public.jarvis_settle_ai_budget(p_reservation_id uuid, p_actual numeric)
returns void language plpgsql security definer set search_path = '' as $$
declare r public.jarvis_ai_budget_reservations%rowtype; actual_amount numeric;
begin
  if auth.role() <> 'service_role' or p_actual is null or p_actual < 0 then raise exception 'not authorized or invalid settlement'; end if;
  select * into r from public.jarvis_ai_budget_reservations where id=p_reservation_id and status='reserved' for update;
  if not found then return; end if;
  actual_amount := greatest(0,p_actual);
  update public.jarvis_ai_budget_reservations set status='settled',settled_at=pg_catalog.now() where id=r.id;
  update public.jarvis_ai_budget_daily set reserved_usd=greatest(0,reserved_usd-r.reserved_usd),spent_usd=spent_usd+actual_amount where user_id=r.user_id and budget_date=r.budget_date;
  update public.jarvis_ai_budget_monthly set reserved_usd=greatest(0,reserved_usd-r.reserved_usd),spent_usd=spent_usd+actual_amount where user_id=r.user_id and budget_month=r.budget_month;
end;
$$;

create or replace function public.jarvis_release_ai_budget(p_reservation_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare r public.jarvis_ai_budget_reservations%rowtype;
begin
  if auth.role() <> 'service_role' then raise exception 'not authorized'; end if;
  select * into r from public.jarvis_ai_budget_reservations where id=p_reservation_id and status='reserved' for update;
  if not found then return; end if;
  update public.jarvis_ai_budget_reservations set status='released',settled_at=pg_catalog.now() where id=r.id;
  update public.jarvis_ai_budget_daily set reserved_usd=greatest(0,reserved_usd-r.reserved_usd) where user_id=r.user_id and budget_date=r.budget_date;
  update public.jarvis_ai_budget_monthly set reserved_usd=greatest(0,reserved_usd-r.reserved_usd) where user_id=r.user_id and budget_month=r.budget_month;
end;
$$;
revoke all on function public.jarvis_reserve_ai_budget(uuid,numeric,numeric,numeric,numeric,numeric) from public, anon, authenticated;
revoke all on function public.jarvis_settle_ai_budget(uuid,numeric) from public, anon, authenticated;
revoke all on function public.jarvis_release_ai_budget(uuid) from public, anon, authenticated;
grant execute on function public.jarvis_reserve_ai_budget(uuid,numeric,numeric,numeric,numeric,numeric) to service_role;
grant execute on function public.jarvis_settle_ai_budget(uuid,numeric) to service_role;
grant execute on function public.jarvis_release_ai_budget(uuid) to service_role;
