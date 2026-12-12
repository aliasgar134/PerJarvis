-- A fresh PostgreSQL response without reading or granting access to any table.
create function public.pdx_connection_check()
returns timestamptz
language sql stable security invoker
set search_path = ''
as $$ select pg_catalog.statement_timestamp() $$;

revoke all on function public.pdx_connection_check() from public;
grant execute on function public.pdx_connection_check() to anon, authenticated;
