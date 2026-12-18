begin;
-- Keep maintenance bounded even when every asset already has its job.
create table public.event_reconciliation_cursor (
  singleton boolean primary key default true check(singleton),
  last_asset uuid, last_event uuid
);
alter table public.event_reconciliation_cursor enable row level security;
revoke all on public.event_reconciliation_cursor from public,anon,authenticated,service_role;
insert into public.event_reconciliation_cursor default values;

create function public.event_reconcile_quality_v1() returns uuid
language plpgsql security invoker set search_path='' as $$
declare cursor_row public.event_reconciliation_cursor; next_asset uuid; target uuid;
begin
  select * into cursor_row from public.event_reconciliation_cursor for update skip locked;
  if not found then return null; end if;

  with page as materialized (
    select id,event_id,ingestion_state from public.event_media_assets
    where id>coalesce(cursor_row.last_asset,'00000000-0000-0000-0000-000000000000'::uuid)
    order by id limit 500
  ), repair as (
    insert into public.event_processing_jobs(event_id,asset_id,kind,recipe_version)
    select a.event_id,a.id,'quality','genesis-media-v1' from page a
    join public.event_projects e on e.id=a.event_id
    where a.ingestion_state='ready' and e.lifecycle<>'archived'
      and not exists (select 1 from public.event_processing_jobs j where
        (j.event_id,j.asset_id,j.kind,j.recipe_version)=(a.event_id,a.id,'quality','genesis-media-v1'))
    on conflict(event_id,asset_id,kind,recipe_version) do nothing
  )
  select id into next_asset from page offset 499;

  update public.event_processing_jobs set state='failed',lease_token=null,lease_until=null,
    worker_session_id=null,finished_at=now()
  where id in (select j.id from public.event_processing_jobs j join public.event_projects e on e.id=j.event_id
    where j.state='running' and j.lease_until<=now() and j.attempts>=j.max_attempts
      and j.kind in ('quality','metadata','thumbnail','duplicate') and j.recipe_version='genesis-media-v1'
      and e.lifecycle<>'archived' order by j.lease_until limit 50 for update of j skip locked);

  select event_id into target from (select distinct event_id from public.event_cloud_due_v1) due
  where (public.event_worker_status_v1(event_id)#>>'{processing,done}')::integer<5000
  order by event_id<=cursor_row.last_event,event_id limit 1;
  update public.event_reconciliation_cursor set last_asset=next_asset,last_event=coalesce(target,last_event)
    where last_asset is distinct from next_asset or (target is not null and last_event is distinct from target);
  return target;
end $$;
revoke all on function public.event_reconcile_quality_v1() from public,anon,authenticated,service_role;

create function public.event_cloud_ready_v1(p_event uuid) returns boolean
language sql stable security invoker set search_path='' as $$
  select exists(select 1 from public.event_cloud_due_v1 where event_id=p_event)
    and (public.event_worker_status_v1(p_event)#>>'{processing,done}')::integer<5000
$$;
revoke all on function public.event_cloud_ready_v1(uuid) from public,anon,authenticated;
grant execute on function public.event_cloud_ready_v1(uuid) to service_role;
commit;
