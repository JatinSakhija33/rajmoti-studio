begin;

alter table public.event_worker_sessions add column if not exists is_cloud boolean not null default false;

-- Event creation v3 records auth.uid() in the same transaction as the project.
create index if not exists event_creator_audit_idx on public.event_delivery_audit(event_id)
 where action='create_project';

create or replace function public.event_cloud_session_v1(p_event uuid, p_hash text)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare
  creator uuid;
  worker uuid;
begin
  perform 1 from public.event_projects where id=p_event and lifecycle<>'archived' for share;
  if not found then return null; end if;

  -- Missing or ambiguous provenance requires explicit studio review.
  select min(actor_id::text)::uuid into creator from public.event_delivery_audit
    where event_id=p_event and action='create_project' having count(*)=1;
  if creator is null or not public.has_role(creator,'admin') then return null; end if;

  -- No write per heartbeat, fetch or completion. Renew ahead of the 90s job lease.
  select id into worker from public.event_worker_sessions
    where is_cloud and token_hash=p_hash and event_id=p_event and owner_id=creator
      and revoked_at is null and completed_at is null and mode='quality-only'
      and expires_at>clock_timestamp()+interval '5 minutes';
  if not found then
    insert into public.event_worker_sessions as s(event_id,owner_id,token_hash,expires_at,is_cloud)
      values(p_event,creator,p_hash,clock_timestamp()+interval '1 hour',true)
    on conflict(token_hash) do update set is_cloud=true,expires_at=greatest(s.expires_at,excluded.expires_at)
      where s.event_id=excluded.event_id and s.owner_id=excluded.owner_id
        and s.revoked_at is null and s.completed_at is null and s.mode='quality-only'
    returning s.id into worker;
  end if;
  if worker is null then return null; end if;
  return jsonb_build_object('id',worker);
end $$;

revoke all on function public.event_cloud_session_v1(uuid,text) from public,anon,authenticated;
grant execute on function public.event_cloud_session_v1(uuid,text) to service_role;
commit;
