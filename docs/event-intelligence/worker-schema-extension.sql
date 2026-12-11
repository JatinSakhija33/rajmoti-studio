-- Additive ordinary-media worker extension. Requires canonical V2 event tables.
begin;
grant execute on function public.has_role(uuid,public.app_role) to service_role;
create table if not exists public.event_worker_sessions (
 id uuid primary key default gen_random_uuid(), event_id uuid not null references public.event_projects(id),
 owner_id uuid not null references auth.users(id), token_hash text not null unique check(token_hash ~ '^[a-f0-9]{64}$'),
 mode text not null default 'quality-only' check(mode='quality-only'), expires_at timestamptz not null,
 last_seen_at timestamptz, revoked_at timestamptz, completed_at timestamptz, created_at timestamptz not null default now(), unique(event_id,id)
);
create index if not exists event_worker_sessions_event on public.event_worker_sessions(event_id,created_at desc,id);
alter table public.event_worker_sessions enable row level security;
revoke all on public.event_worker_sessions from public,anon,authenticated;
grant select,insert,update on public.event_worker_sessions to service_role;
alter table public.event_processing_jobs add column if not exists worker_session_id uuid;
alter table public.event_processing_jobs add column if not exists completed_lease_token uuid;
do $$ begin
 if not exists(select 1 from pg_constraint where conname='event_job_worker_scope') then
  alter table public.event_processing_jobs add constraint event_job_worker_scope foreign key(event_id,worker_session_id) references public.event_worker_sessions(event_id,id);
 end if;
end $$;
create index if not exists event_worker_job_claim on public.event_processing_jobs(event_id,state,available_at,id) where kind in ('quality','metadata','thumbnail','duplicate');
create table if not exists public.event_analysis_results (
 event_id uuid not null, asset_id uuid not null, kind text not null check(kind in ('quality','metadata','thumbnail','duplicate')),
 recipe_version text not null check(char_length(recipe_version) between 1 and 128), source_sha256 text not null check(source_sha256 ~ '^[a-f0-9]{64}$'),
 metrics jsonb not null check(jsonb_typeof(metrics)='object' and octet_length(metrics::text)<=8192),
 metadata jsonb not null check(jsonb_typeof(metadata)='object' and octet_length(metadata::text)<=4096),
 preview jsonb not null check(jsonb_typeof(preview)='object' and octet_length(preview::text)<=4096),
 model_versions jsonb not null check(jsonb_typeof(model_versions)='object' and octet_length(model_versions::text)<=2048),
 worker_session_id uuid not null, processed_at timestamptz not null default now(), primary key(event_id,asset_id,kind,recipe_version),
 foreign key(event_id,asset_id) references public.event_media_assets(event_id,id),
 foreign key(event_id,worker_session_id) references public.event_worker_sessions(event_id,id)
);
create index if not exists event_analysis_results_recent on public.event_analysis_results(event_id,processed_at desc,asset_id);
alter table public.event_analysis_results enable row level security;
revoke all on public.event_analysis_results from public,anon,authenticated;
grant select on public.event_analysis_results to authenticated;
grant select,insert,update on public.event_analysis_results to service_role;
drop policy if exists studio_analysis_admin_read on public.event_analysis_results;
create policy studio_analysis_admin_read on public.event_analysis_results for select to authenticated using(public.has_role(auth.uid(),'admin'));

-- Fixed trigger enqueues quality only. It cannot publish or assign photographs.
create or replace function public.event_enqueue_media_job_v1() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 perform 1 from public.event_projects where id=new.event_id and lifecycle<>'archived' for share;
 if not found then raise exception 'Restore archived event before ingestion'; end if;
 insert into public.event_processing_jobs(event_id,asset_id,kind,recipe_version) values(new.event_id,new.id,'quality','genesis-media-v1')
 on conflict(event_id,asset_id,kind,recipe_version) do nothing;
 return new;
end $$;
revoke all on function public.event_enqueue_media_job_v1() from public,anon,authenticated;
drop trigger if exists event_enqueue_media_job_v1 on public.event_media_assets;
create trigger event_enqueue_media_job_v1 after insert on public.event_media_assets for each row execute function public.event_enqueue_media_job_v1();

create or replace function public.event_worker_scope_v1(p_event uuid,p_worker uuid) returns boolean
language sql stable security invoker set search_path='' as $$
 select exists(select 1 from public.event_worker_sessions s where s.id=p_worker and s.event_id=p_event and s.mode='quality-only'
 and s.revoked_at is null and s.expires_at>now() and public.has_role(s.owner_id,'admin'))
$$;
revoke all on function public.event_worker_scope_v1(uuid,uuid) from public,anon,authenticated;
grant execute on function public.event_worker_scope_v1(uuid,uuid) to service_role;

create or replace function public.event_enqueue_quality_v1(p_event uuid,p_limit integer default 500) returns integer
language plpgsql security invoker set search_path='' as $$
declare changed integer;
begin
 if p_limit is null or p_limit not between 1 and 500 then raise exception 'Invalid enqueue bound'; end if;
 perform 1 from public.event_projects where id=p_event and lifecycle<>'archived' for share;
 if not found then raise exception 'Event unavailable'; end if;
 insert into public.event_processing_jobs(event_id,asset_id,kind,recipe_version)
 select a.event_id,a.id,'quality','genesis-media-v1' from public.event_media_assets a where a.event_id=p_event
 and not exists(select 1 from public.event_processing_jobs j where j.event_id=a.event_id and j.asset_id=a.id and j.kind='quality' and j.recipe_version='genesis-media-v1')
 order by a.id limit p_limit on conflict(event_id,asset_id,kind,recipe_version) do nothing;
 get diagnostics changed=row_count;
 return changed;
end $$;
revoke all on function public.event_enqueue_quality_v1(uuid,integer) from public,anon,authenticated;
grant execute on function public.event_enqueue_quality_v1(uuid,integer) to service_role;

create or replace function public.event_retry_quality_v1(p_event uuid,p_limit integer default 500) returns integer
language plpgsql security invoker set search_path='' as $$
declare changed integer;
begin
 if p_limit is null or p_limit not between 1 and 500 then raise exception 'Invalid retry bound'; end if;
 perform 1 from public.event_projects where id=p_event and lifecycle<>'archived' for share;
 if not found then raise exception 'Event unavailable'; end if;
 update public.event_processing_jobs set state='queued',attempts=0,lease_token=null,lease_until=null,worker_session_id=null,completed_lease_token=null,available_at=clock_timestamp(),finished_at=null
 where id in(select id from public.event_processing_jobs where event_id=p_event and state='failed' and kind in ('quality','metadata','thumbnail','duplicate') and recipe_version='genesis-media-v1' order by id limit p_limit for update skip locked);
 get diagnostics changed=row_count;
 return changed;
end $$;
revoke all on function public.event_retry_quality_v1(uuid,integer) from public,anon,authenticated;
grant execute on function public.event_retry_quality_v1(uuid,integer) to service_role;

create or replace function public.event_claim_worker_job_v1(p_event uuid,p_worker uuid,p_seconds integer default 90) returns jsonb
language plpgsql security invoker set search_path='' as $$
declare job public.event_processing_jobs; asset public.event_media_assets;
begin
 if p_seconds is null or p_seconds not between 30 and 300 or not public.event_worker_scope_v1(p_event,p_worker) then raise exception 'Worker scope unavailable'; end if;
 perform 1 from public.event_projects where id=p_event and lifecycle<>'archived' for share;
 if not found then raise exception 'Event is archived'; end if;
 update public.event_processing_jobs set state='failed',lease_token=null,lease_until=null,worker_session_id=null,finished_at=clock_timestamp()
 where id in(select j.id from public.event_processing_jobs j where j.event_id=p_event and j.kind in ('quality','metadata','thumbnail','duplicate') and j.state='running' and j.lease_until<=clock_timestamp() and j.attempts>=j.max_attempts order by j.lease_until limit 50 for update skip locked);
 select j.* into job from public.event_processing_jobs j where j.event_id=p_event and j.kind in ('quality','metadata','thumbnail','duplicate') and j.recipe_version='genesis-media-v1'
 and j.attempts<j.max_attempts and ((j.state='queued' and j.available_at<=clock_timestamp()) or (j.state='running' and j.lease_until<=clock_timestamp()))
 order by j.priority desc,j.available_at,j.id limit 1 for update skip locked;
 if not found then return null; end if;
 update public.event_processing_jobs set state='running',attempts=attempts+1,lease_token=gen_random_uuid(),lease_until=clock_timestamp()+make_interval(secs=>p_seconds),worker_session_id=p_worker where id=job.id returning * into job;
 update public.event_worker_sessions set last_seen_at=clock_timestamp() where id=p_worker;
 select * into asset from public.event_media_assets where id=job.asset_id and event_id=p_event;
 return jsonb_build_object('id',job.id,'eventId',job.event_id,'assetId',job.asset_id,'kind',job.kind,'recipe',job.recipe_version,'leaseToken',job.lease_token,'leaseUntil',job.lease_until,'sha256',asset.sha256,'bytes',asset.bytes,'filename',asset.filename);
end $$;
revoke all on function public.event_claim_worker_job_v1(uuid,uuid,integer) from public,anon,authenticated;
grant execute on function public.event_claim_worker_job_v1(uuid,uuid,integer) to service_role;

create or replace function public.event_heartbeat_worker_job_v1(p_event uuid,p_worker uuid,p_id uuid,p_token uuid,p_seconds integer default 90) returns boolean
language plpgsql security invoker set search_path='' as $$
begin
 if p_seconds is null or p_seconds not between 30 and 300 or not public.event_worker_scope_v1(p_event,p_worker) then return false; end if;
 perform 1 from public.event_projects where id=p_event and lifecycle<>'archived' for share;
 if not found then return false; end if;
 update public.event_processing_jobs set lease_until=clock_timestamp()+make_interval(secs=>p_seconds)
 where id=p_id and event_id=p_event and worker_session_id=p_worker and state='running' and lease_token=p_token and lease_until>clock_timestamp();
 if not found then return false; end if;
 update public.event_worker_sessions set last_seen_at=clock_timestamp() where id=p_worker;
 return true;
end $$;
revoke all on function public.event_heartbeat_worker_job_v1(uuid,uuid,uuid,uuid,integer) from public,anon,authenticated;
grant execute on function public.event_heartbeat_worker_job_v1(uuid,uuid,uuid,uuid,integer) to service_role;

create or replace function public.event_finish_worker_job_v1(p_event uuid,p_worker uuid,p_id uuid,p_token uuid,p_ok boolean,p_result jsonb default null) returns boolean
language plpgsql security invoker set search_path='' as $$
declare job public.event_processing_jobs; asset public.event_media_assets;
begin
 if p_ok is null or not public.event_worker_scope_v1(p_event,p_worker) then return false; end if;
 perform 1 from public.event_projects where id=p_event and lifecycle<>'archived' for share;
 if not found then return false; end if;
 select * into job from public.event_processing_jobs where id=p_id and event_id=p_event and worker_session_id=p_worker and state='running' and lease_token=p_token and lease_until>clock_timestamp() for update;
 if not found then
  return exists(select 1 from public.event_processing_jobs j where j.id=p_id and j.event_id=p_event and j.worker_session_id=p_worker and j.state='done' and j.completed_lease_token=p_token and p_ok and j.result=p_result);
 end if;
 if job.kind not in ('quality','metadata','thumbnail','duplicate') or job.recipe_version<>'genesis-media-v1' then raise exception 'Unsupported job'; end if;
 if p_ok then
  select * into asset from public.event_media_assets where id=job.asset_id and event_id=p_event;
  if p_result is null or jsonb_typeof(p_result)<>'object' or octet_length(p_result::text)>32768
  or p_result->>'schemaVersion' is distinct from 'genesis-media-v1' or p_result->>'recipe' is distinct from job.recipe_version
  or p_result->>'eventId' is distinct from p_event::text or p_result->>'assetId' is distinct from job.asset_id::text
  or p_result->>'sha256' is distinct from asset.sha256 or jsonb_typeof(p_result->'metrics') is distinct from 'object'
  or jsonb_typeof(p_result->'metadata') is distinct from 'object' or jsonb_typeof(p_result->'preview') is distinct from 'object'
  or jsonb_typeof(p_result->'modelVersions') is distinct from 'object'
  or p_result ?| array['faces','embeddings','identities','people','assignments'] then raise exception 'Result identity or schema mismatch'; end if;
  insert into public.event_analysis_results(event_id,asset_id,kind,recipe_version,source_sha256,metrics,metadata,preview,model_versions,worker_session_id)
  values(p_event,job.asset_id,job.kind,job.recipe_version,asset.sha256,p_result->'metrics',p_result->'metadata',p_result->'preview',p_result->'modelVersions',p_worker)
  on conflict(event_id,asset_id,kind,recipe_version) do update set source_sha256=excluded.source_sha256,metrics=excluded.metrics,metadata=excluded.metadata,preview=excluded.preview,model_versions=excluded.model_versions,worker_session_id=excluded.worker_session_id,processed_at=clock_timestamp();
 end if;
 update public.event_processing_jobs set state=case when p_ok then 'done' when attempts>=max_attempts then 'failed' else 'queued' end,
 lease_token=null,lease_until=null,worker_session_id=case when p_ok then p_worker else null end,completed_lease_token=case when p_ok then p_token else null end,result=case when p_ok then p_result else null end,
 available_at=case when not p_ok then clock_timestamp()+make_interval(secs=>least(300,15*attempts)) else available_at end,
 finished_at=case when p_ok or attempts>=max_attempts then clock_timestamp() else null end where id=p_id;
 update public.event_worker_sessions set last_seen_at=clock_timestamp() where id=p_worker;
 return true;
end $$;
revoke all on function public.event_finish_worker_job_v1(uuid,uuid,uuid,uuid,boolean,jsonb) from public,anon,authenticated;
grant execute on function public.event_finish_worker_job_v1(uuid,uuid,uuid,uuid,boolean,jsonb) to service_role;

create or replace function public.event_worker_status_v1(p_event uuid) returns jsonb
language sql stable security invoker set search_path='' as $$
 select jsonb_build_object('processing',jsonb_build_object('queued',count(*) filter(where state='queued'),'running',count(*) filter(where state='running'),'done',count(*) filter(where state='done'),'failed',count(*) filter(where state='failed')))
 from public.event_processing_jobs where event_id=p_event and kind in ('quality','metadata','thumbnail','duplicate') and recipe_version='genesis-media-v1'
$$;
revoke all on function public.event_worker_status_v1(uuid) from public,anon,authenticated;
grant execute on function public.event_worker_status_v1(uuid) to service_role;
commit;
