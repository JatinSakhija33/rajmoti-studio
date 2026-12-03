-- Disposable CI database only. Stand-in for the existing schema, not a production migration.
create role anon;
create role authenticated;
create role service_role bypassrls;
create schema auth;
create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
create type public.app_role as enum ('admin','user');
create function public.has_role(uuid,public.app_role) returns boolean language sql stable as $$select $1='00000000-0000-4000-8000-000000000001'::uuid and $2='admin'$$;
grant usage on schema auth to authenticated;
grant execute on function auth.uid() to authenticated;
create table public.customers(id uuid primary key);
create table public.bookings(id uuid primary key,customer_id uuid references public.customers(id),deleted_at timestamptz);
grant select on public.bookings to authenticated;
