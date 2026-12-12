-- Credentials and one-time pairing material are never browser-readable.
create table public.jarvis_device_pairing_codes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  code_hash text not null unique check (code_hash ~ '^[a-f0-9]{64}$'),
  expires_at timestamptz not null,
  used_at timestamptz,
  created_at timestamptz not null default now()
);
create index jarvis_device_pairing_owner_expiry on public.jarvis_device_pairing_codes(user_id, expires_at desc);
alter table public.jarvis_device_pairing_codes enable row level security;
revoke all on public.jarvis_device_pairing_codes from public, anon, authenticated;
grant select, insert, update, delete on public.jarvis_device_pairing_codes to service_role;

create table public.jarvis_device_access_tokens (
  id uuid primary key default gen_random_uuid(),
  device_id uuid not null references public.device_nodes(id) on delete cascade,
  token_hash text not null unique check (token_hash ~ '^[a-f0-9]{64}$'),
  created_at timestamptz not null default now(),
  last_used_at timestamptz,
  revoked_at timestamptz
);
create index jarvis_device_access_active on public.jarvis_device_access_tokens(device_id) where revoked_at is null;
alter table public.jarvis_device_access_tokens enable row level security;
revoke all on public.jarvis_device_access_tokens from public, anon, authenticated;
grant select, insert, update, delete on public.jarvis_device_access_tokens to service_role;

create or replace function public.jarvis_claim_device_pairing(
  p_code_hash text, p_token_hash text, p_device_key text, p_device_name text,
  p_platform text, p_os_version text, p_agent_version text
) returns table(device_id uuid) language plpgsql security definer set search_path = '' as $$
declare pairing public.jarvis_device_pairing_codes%rowtype; new_device uuid;
begin
  if auth.role() <> 'service_role' or p_code_hash is null or p_code_hash !~ '^[a-f0-9]{64}$'
    or p_token_hash is null or p_token_hash !~ '^[a-f0-9]{64}$'
    or p_device_key is null or p_device_key !~ '^[a-f0-9-]{36}$'
    or p_device_name is null or char_length(p_device_name) not between 1 and 80
    or p_platform is distinct from 'Android' or char_length(coalesce(p_os_version,'')) > 80 or char_length(coalesce(p_agent_version,'')) > 40 then
    raise exception 'not authorized or invalid pairing data';
  end if;
  select * into pairing from public.jarvis_device_pairing_codes
    where code_hash=p_code_hash and used_at is null and expires_at > pg_catalog.now() for update;
  if not found then return; end if;
  update public.jarvis_device_pairing_codes set used_at=pg_catalog.now() where id=pairing.id and used_at is null;
  if not found then return; end if;
  insert into public.device_nodes(user_id,display_name,platform,os_version,agent_version,device_key)
    values(pairing.user_id,p_device_name,'Android',nullif(p_os_version,''),nullif(p_agent_version,''),p_device_key)
    returning id into new_device;
  insert into public.jarvis_device_access_tokens(device_id,token_hash) values(new_device,p_token_hash);
  return query select new_device;
end;
$$;
revoke all on function public.jarvis_claim_device_pairing(text,text,text,text,text,text,text) from public, anon, authenticated;
grant execute on function public.jarvis_claim_device_pairing(text,text,text,text,text,text,text) to service_role;

create or replace function public.jarvis_revoke_device_tokens()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.revoked_at is not null and old.revoked_at is null then
    update public.jarvis_device_access_tokens set revoked_at=pg_catalog.now()
    where device_id=new.id and revoked_at is null;
  end if;
  return new;
end;
$$;
create trigger jarvis_device_revoke_tokens after update of revoked_at on public.device_nodes
for each row execute function public.jarvis_revoke_device_tokens();
revoke all on function public.jarvis_revoke_device_tokens() from public, anon, authenticated;
