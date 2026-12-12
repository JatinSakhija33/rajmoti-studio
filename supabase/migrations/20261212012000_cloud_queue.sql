begin;

-- Local jobs may start at import. Verification also repairs a missing job
-- inside the same transaction, including finalization after archival.
create or replace function public.event_enqueue_media_job_v1() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if tg_op='INSERT' then
    perform 1 from public.event_projects where id=new.event_id and lifecycle<>'archived' for share;
    if not found then raise exception 'Restore archived event before ingestion'; end if;
  end if;
  insert into public.event_processing_jobs(event_id,asset_id,kind,recipe_version)
  values(new.event_id,new.id,'quality','genesis-media-v1')
  on conflict(event_id,asset_id,kind,recipe_version) do nothing;
  return new;
end $$;
create trigger event_enqueue_verified_v1 after update of ingestion_state on public.event_media_assets
for each row when (new.ingestion_state='ready') execute function public.event_enqueue_media_job_v1();

create index event_cloud_expired_idx on public.event_processing_jobs(lease_until,event_id) where state='running';

-- Both the periodic wake-up and the cloud claim use precisely this predicate.
create view public.event_cloud_due_v1 with (security_invoker=true) as
select j.id,j.event_id,j.priority,j.available_at
from public.event_processing_jobs j
join public.event_projects e on e.id=j.event_id
join public.event_media_assets a on (a.event_id,a.id)=(j.event_id,j.asset_id)
where e.lifecycle<>'archived' and a.ingestion_state='ready'
  and j.kind in ('quality','metadata','thumbnail','duplicate') and j.recipe_version='genesis-media-v1'
  and j.attempts<j.max_attempts
  and ((j.state='queued' and j.available_at<=now()) or (j.state='running' and j.lease_until<=now()))
  and exists (
    select 1 from public.event_asset_locations l
    join public.storage_connections c on c.id=l.connection_id and c.provider=l.provider
    where (l.event_id,l.asset_id)=(j.event_id,j.asset_id) and l.derivative_id is null
      and l.availability='verified' and l.verification_method='readback_sha256'
      and l.verified_at is not null and l.provider_version is not null
      and c.status='connected' and (c.throttled_until is null or c.throttled_until<=now())
  );
revoke all on public.event_cloud_due_v1 from public,anon,authenticated;
grant select on public.event_cloud_due_v1 to service_role;

-- Keep the local claim contract. A paired folder worker can still analyze pending
-- originals within its 10 MiB recipe, before any cloud location exists.
create or replace function public.event_claim_worker_job_v1(p_event uuid,p_worker uuid,p_seconds integer default 90)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare job public.event_processing_jobs; cloud boolean;
begin
  if p_seconds is null or p_seconds not between 30 and 300 or not public.event_worker_scope_v1(p_event,p_worker)
    then raise exception 'Worker scope unavailable'; end if;
  perform 1 from public.event_projects where id=p_event and lifecycle<>'archived' for update;
  if not found then raise exception 'Event is archived'; end if;
  select is_cloud into cloud from public.event_worker_sessions where id=p_worker and revoked_at is null
    and completed_at is null and expires_at>clock_timestamp();
  if not found then return null; end if;
  if cloud and (public.event_worker_status_v1(p_event)#>>'{processing,done}')::integer>=5000 then
    return jsonb_build_object('budgetExhausted',true);
  end if;
  update public.event_processing_jobs set state='failed',lease_token=null,lease_until=null,
    worker_session_id=null,finished_at=clock_timestamp()
  where id in (select j.id from public.event_processing_jobs j where j.event_id=p_event
    and j.kind in ('quality','metadata','thumbnail','duplicate') and j.state='running'
    and j.lease_until<=clock_timestamp() and j.attempts>=j.max_attempts
    order by j.lease_until limit 50 for update skip locked);

  select j.* into job from public.event_processing_jobs j
  where j.event_id=p_event and j.kind in ('quality','metadata','thumbnail','duplicate')
    and j.recipe_version='genesis-media-v1' and j.attempts<j.max_attempts
    and ((j.state='queued' and j.available_at<=now()) or (j.state='running' and j.lease_until<=now()))
    and case when cloud then exists(select from public.event_cloud_due_v1 due where due.id=j.id)
      else exists(select from public.event_media_assets a where a.id=j.asset_id and a.bytes<=10485760) end
  order by j.priority desc,j.available_at,j.id limit 1 for update of j skip locked;
  if not found then return null; end if;
  update public.event_processing_jobs set state='running',attempts=attempts+1,
    lease_token=gen_random_uuid(),lease_until=clock_timestamp()+make_interval(secs=>p_seconds),worker_session_id=p_worker
    where id=job.id returning * into job;
  update public.event_worker_sessions set last_seen_at=clock_timestamp() where id=p_worker;
  return (select jsonb_build_object('id',job.id,'eventId',p_event,'assetId',a.id,'kind',job.kind,
    'recipe',job.recipe_version,'leaseToken',job.lease_token,'leaseUntil',job.lease_until,
    'sha256',a.sha256,'bytes',a.bytes,'filename',a.filename)
    || case when cloud and r.metadata is not null then jsonb_build_object('originalMetadata',r.metadata) else '{}'::jsonb end
    from public.event_media_assets a left join public.event_analysis_results r
      on (r.event_id,r.asset_id,r.kind,r.recipe_version,r.source_sha256)=(p_event,a.id,job.kind,job.recipe_version,a.sha256)
    where a.event_id=p_event and a.id=job.asset_id);
end $$;

-- One statement binds private storage lookup to the exact live job.
create function public.event_cloud_media_v1(p_event uuid,p_worker uuid,p_id uuid,p_token uuid,p_asset uuid,p_preview boolean)
returns jsonb language sql security invoker set search_path='' as $$
  select jsonb_build_object('provider',l.provider,'connection_id',l.connection_id,
    'file_id',l.object_id,'provider_version',l.provider_version,
    'variant',case when p_preview then 'preview' else 'original' end,
    'bytes',coalesce(d.bytes,a.bytes),'mime',coalesce(d.mime,a.mime),
    'sha256',case when p_preview then right(d.recipe_version,64) else a.sha256 end)
  from public.event_processing_jobs j
  join public.event_worker_sessions s on (s.event_id,s.id)=(j.event_id,j.worker_session_id)
  join public.event_projects e on e.id=j.event_id
  join public.event_media_assets a on (a.event_id,a.id)=(j.event_id,j.asset_id)
  join public.event_asset_locations l on (l.event_id,l.asset_id)=(a.event_id,a.id)
  left join public.event_media_derivatives d on (d.event_id,d.asset_id,d.id)=(l.event_id,l.asset_id,l.derivative_id)
  where j.id=p_id and j.event_id=p_event and j.asset_id=p_asset and j.state='running'
    and j.lease_token=p_token and j.lease_until>clock_timestamp()
    and j.kind in ('quality','metadata','thumbnail','duplicate') and j.recipe_version='genesis-media-v1'
    and s.id=p_worker and s.is_cloud and s.completed_at is null and s.expires_at>clock_timestamp()
    and public.event_worker_scope_v1(p_event,p_worker) and e.lifecycle<>'archived'
    and a.ingestion_state='ready' and l.availability='verified' and l.verified_at is not null
    and l.verification_method='readback_sha256' and l.connection_id is not null and l.provider_version is not null
    and ((not p_preview and l.derivative_id is null and a.bytes between 1 and 26214400)
      or (p_preview and d.kind='thumbnail' and d.bytes between 1 and 307200
        and d.recipe_version ~ '^guest-preview-v1:image/(jpeg|webp):[a-f0-9]{64}$'))
  order by l.verified_at desc,l.id limit 1
$$;
revoke all on function public.event_cloud_media_v1(uuid,uuid,uuid,uuid,uuid,boolean) from public,anon,authenticated;
grant execute on function public.event_cloud_media_v1(uuid,uuid,uuid,uuid,uuid,boolean) to service_role;
commit;
