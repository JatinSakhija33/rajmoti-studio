-- Restrict existing administrator roles without creating accounts or assigning roles.
begin;
create or replace function public.has_role(_user_id uuid, _role public.app_role)
returns boolean language sql stable security definer set search_path='' as $$
  select exists (
    select 1 from public.user_roles r join auth.users u on u.id=r.user_id
    where r.user_id=_user_id and r.role=_role
      and (_role<>'admin'::public.app_role or (
        u.email_confirmed_at is not null and lower(btrim(u.email)) in (
          'jatinsakhija@gmail.com',
          'rajmotistudio@gmail.com',
          'pankajsakhija44@gmail.com'
        )
      ))
  )
$$;
revoke all on function public.has_role(uuid,public.app_role) from public;
grant execute on function public.has_role(uuid,public.app_role) to anon,authenticated,service_role;

-- Cloudflare Access assertions also require the current verified database role.
create or replace function public.rajmoti_admin_email_allowed(_email text)
returns boolean language sql stable security definer set search_path='' as $$
  select exists (
    select 1 from auth.users u
    where lower(btrim(u.email))=lower(btrim(_email))
      and public.has_role(u.id,'admin'::public.app_role)
  )
$$;
revoke all on function public.rajmoti_admin_email_allowed(text) from public,anon,authenticated;
grant execute on function public.rajmoti_admin_email_allowed(text) to service_role;

-- Registration creates a customer profile. Administrator assignment stays explicit.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  insert into public.profiles(id,display_name,avatar_url)
  values(new.id,coalesce(new.raw_user_meta_data->>'display_name',split_part(new.email,'@',1)),new.raw_user_meta_data->>'avatar_url')
  on conflict(id) do nothing;
  return new;
end;
$$;
commit;
