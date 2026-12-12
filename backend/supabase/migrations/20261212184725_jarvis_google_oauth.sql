-- Store OAuth credentials only as application-encrypted server-side ciphertext.
-- Never grant browser roles access to refresh/access tokens.
create table public.jarvis_google_credentials (
  user_id uuid primary key references auth.users(id) on delete cascade,
  encrypted_token_bundle text not null check (char_length(encrypted_token_bundle) <= 12000),
  granted_scopes text[] not null default '{}',
  account_email text not null check (char_length(account_email) <= 320),
  access_expires_at timestamptz not null,
  connected_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.jarvis_google_credentials enable row level security;
revoke all on public.jarvis_google_credentials from public, anon, authenticated;
grant select, insert, update, delete on public.jarvis_google_credentials to service_role;
create trigger jarvis_google_credentials_updated before update on public.jarvis_google_credentials
for each row execute function public.set_updated_at();
