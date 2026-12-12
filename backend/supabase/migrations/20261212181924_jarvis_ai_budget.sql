-- Serialize AI spend reservations across stateless Vercel function instances.
create table public.jarvis_ai_budget_daily (
  user_id uuid not null references auth.users(id) on delete cascade,
  budget_date date not null,
  spent_usd numeric(14,8) not null default 0 check (spent_usd >= 0),
  reserved_usd numeric(14,8) not null default 0 check (reserved_usd >= 0),
  primary key (user_id, budget_date)
);
create table public.jarvis_ai_budget_reservations (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
  budget_date date not null, reserved_usd numeric(14,8) not null check (reserved_usd >= 0),
  status text not null default 'reserved' check (status in ('reserved','settled','released')),
  created_at timestamptz not null default now(), settled_at timestamptz
);
create index jarvis_ai_reservations_user_day on public.jarvis_ai_budget_reservations(user_id, budget_date, status);
alter table public.jarvis_ai_budget_daily enable row level security;
alter table public.jarvis_ai_budget_reservations enable row level security;
revoke all on public.jarvis_ai_budget_daily, public.jarvis_ai_budget_reservations from anon, authenticated, public;
grant select, insert, update, delete on public.jarvis_ai_budget_daily, public.jarvis_ai_budget_reservations to service_role;

create or replace function public.jarvis_reserve_ai_budget(p_user_id uuid, p_amount numeric, p_user_limit numeric, p_global_limit numeric)
returns uuid language plpgsql security definer set search_path = '' as $$
declare d date := (pg_catalog.now() at time zone 'UTC')::date; current_spent numeric; current_reserved numeric; reservation_id uuid;
begin
  if auth.role() <> 'service_role' or p_amount is null or p_amount < 0 or p_user_limit is null or p_global_limit is null or p_user_limit <= 0 or p_global_limit <= 0 then raise exception 'not authorized or invalid budget'; end if;
  insert into public.jarvis_ai_budget_daily(user_id,budget_date) values(p_user_id,d) on conflict do nothing;
  select spent_usd,reserved_usd into current_spent,current_reserved from public.jarvis_ai_budget_daily where user_id=p_user_id and budget_date=d for update;
  if current_spent + current_reserved + p_amount > least(p_user_limit,p_global_limit) then return null; end if;
  update public.jarvis_ai_budget_daily set reserved_usd=reserved_usd+p_amount where user_id=p_user_id and budget_date=d;
  insert into public.jarvis_ai_budget_reservations(user_id,budget_date,reserved_usd) values(p_user_id,d,p_amount) returning id into reservation_id;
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
end;
$$;
revoke all on function public.jarvis_reserve_ai_budget(uuid,numeric,numeric,numeric) from public, anon, authenticated;
revoke all on function public.jarvis_settle_ai_budget(uuid,numeric) from public, anon, authenticated;
revoke all on function public.jarvis_release_ai_budget(uuid) from public, anon, authenticated;
grant execute on function public.jarvis_reserve_ai_budget(uuid,numeric,numeric,numeric) to service_role;
grant execute on function public.jarvis_settle_ai_budget(uuid,numeric) to service_role;
grant execute on function public.jarvis_release_ai_budget(uuid) to service_role;
