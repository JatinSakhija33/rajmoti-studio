begin;

alter table public.event_projects add column drive_folder_id text
  check(drive_folder_id ~ '^[A-Za-z0-9_-]{1,150}$');
alter table public.event_projects add column drive_folder_connection_id uuid
  references public.storage_connections(id);
alter table public.event_projects add constraint event_drive_folder_pair
  check ((drive_folder_id is null) = (drive_folder_connection_id is null));
alter table public.event_asset_locations add column drive_source_folder text
  check(drive_source_folder ~ '^[A-Za-z0-9_-]{1,150}$');
create unique index event_drive_import_file_uidx
  on public.event_asset_locations(event_id,connection_id,object_id)
  where provider='drive' and derivative_id is null and drive_source_folder is not null;

create function public.event_link_drive_folder_v1(p_event uuid,p_connection uuid,p_folder text)
returns boolean language plpgsql security invoker set search_path='' as $$
declare project public.event_projects;
begin
  select * into project from public.event_projects where id=p_event and lifecycle<>'archived' for update;
  if not found or (project.original_connection_id is not null and project.original_connection_id<>p_connection)
    or (project.drive_folder_id is not null and project.drive_folder_id<>p_folder)
    or not exists(select 1 from public.storage_connections where id=p_connection and provider='drive' and status='connected')
  then return false; end if;
  update public.event_projects set drive_folder_id=p_folder,drive_folder_connection_id=p_connection,
    original_connection_id=p_connection,
    archive_folder_state=case when project.original_connection_id is null then 'pending' else project.archive_folder_state end
    where id=p_event;
  insert into public.event_storage_roots(event_id,connection_id) values(p_event,p_connection) on conflict do nothing;
  return true;
end $$;

create function public.event_drive_source_v1(p_event uuid)
returns jsonb language sql stable security invoker set search_path='' as $$
  select jsonb_build_object('folder',coalesce(e.drive_folder_id,r.provider_folder_id),'connection',c.id)
  from public.event_projects e
  join public.event_storage_roots r on (r.event_id,r.connection_id)=(e.id,e.original_connection_id)
  join public.storage_connections c on c.id=r.connection_id
  where e.id=p_event and e.lifecycle<>'archived' and r.setup_state='ready' and r.provider_folder_id is not null
    and c.provider='drive' and c.status='connected'
    and (e.drive_folder_connection_id is null or e.drive_folder_connection_id=c.id)
$$;

create function public.event_import_drive_page_v1(p_event uuid,p_connection uuid,p_folder text,p_files jsonb)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare source jsonb; file record; asset uuid; old_hash text; old_version text;
 added integer:=0; unchanged integer:=0; conflicts integer:=0;
begin
  perform 1 from public.event_projects where id=p_event and lifecycle<>'archived' for update;
  source:=public.event_drive_source_v1(p_event);
  if source->>'folder' is distinct from p_folder or source->>'connection' is distinct from p_connection::text
    or jsonb_typeof(p_files) is distinct from 'array' or jsonb_array_length(p_files)>1000
  then raise exception 'Drive import source changed'; end if;
  for file in select * from jsonb_to_recordset(p_files)
    as f(id text,name text,"mimeType" text,size bigint,"sha256Checksum" text,version text)
  loop
    if file.id is null or file.id !~ '^[A-Za-z0-9_-]{1,150}$' or file.version is null
      or file.version !~ '^[0-9]{1,30}$' or file.size is null or file.size not between 1 and 10485760
      or file."mimeType" is null or file."mimeType" not in ('image/jpeg','image/png','image/webp')
      or file."sha256Checksum" is null or file."sha256Checksum" !~ '^[a-f0-9]{64}$'
    then raise exception 'Invalid Drive photo metadata'; end if;

    select a.sha256,l.provider_version into old_hash,old_version from public.event_asset_locations l
    join public.event_media_assets a on (a.event_id,a.id)=(l.event_id,l.asset_id)
    where l.event_id=p_event and l.connection_id=p_connection and l.provider='drive'
      and l.derivative_id is null and l.object_id=file.id limit 1;
    if found then
      if old_hash=file."sha256Checksum" and old_version=file.version then unchanged:=unchanged+1;
      else conflicts:=conflicts+1; end if;
      continue;
    end if;
    -- Existing canonical hashes stay immutable. Keep one event asset per exact photo.
    insert into public.event_media_assets(event_id,sha256,bytes,filename,mime,ingestion_state)
    values(p_event,file."sha256Checksum",file.size,file.name,file."mimeType",'ready')
    on conflict(event_id,sha256) do nothing returning id into asset;
    if asset is null then unchanged:=unchanged+1; continue; end if;
    -- The existing AFTER INSERT trigger enqueues in this transaction. Web delivery checks
    -- still require an independently verified original and a private thumbnail.
    insert into public.event_asset_locations(event_id,asset_id,provider,connection_id,object_id,
      provider_version,verification_method,drive_source_folder)
    values(p_event,asset,'drive',p_connection,file.id,file.version,'drive_sha256',p_folder);
    added:=added+1;
  end loop;
  return jsonb_build_object('added',added,'unchanged',unchanged,'conflicts',conflicts);
end $$;

revoke all on function public.event_link_drive_folder_v1(uuid,uuid,text),
  public.event_drive_source_v1(uuid),public.event_import_drive_page_v1(uuid,uuid,text,jsonb)
  from public,anon,authenticated;
grant execute on function public.event_link_drive_folder_v1(uuid,uuid,text),
  public.event_drive_source_v1(uuid),public.event_import_drive_page_v1(uuid,uuid,text,jsonb) to service_role;

create or replace view public.event_cloud_due_v1 with (security_invoker=true) as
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
      and ((l.availability='verified' and l.verification_method='readback_sha256' and l.verified_at is not null)
        or (l.availability='pending' and l.verification_method='drive_sha256' and l.drive_source_folder is not null))
      and l.provider_version is not null
      and c.status='connected' and (c.throttled_until is null or c.throttled_until<=now())
  );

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
      else exists(select from public.event_media_assets a where a.id=j.asset_id and a.bytes<=10485760
        and not exists(select 1 from public.event_asset_locations l where l.asset_id=a.id and l.event_id=a.event_id
          and l.availability='pending' and l.verification_method='drive_sha256')) end
  order by j.priority desc,j.available_at,j.id limit 1 for update of j skip locked;
  if not found then return null; end if;
  update public.event_processing_jobs set state='running',attempts=attempts+1,
    lease_token=gen_random_uuid(),lease_until=clock_timestamp()+make_interval(secs=>p_seconds),worker_session_id=p_worker
    where id=job.id returning * into job;
  update public.event_worker_sessions set last_seen_at=clock_timestamp() where id=p_worker;
  return (select jsonb_build_object('id',job.id,'eventId',p_event,'assetId',a.id,'kind',job.kind,
    'recipe',job.recipe_version,'leaseToken',job.lease_token,'leaseUntil',job.lease_until,
    'sha256',a.sha256,'bytes',a.bytes,'filename',a.filename)
    || case when cloud and exists(select 1 from public.event_asset_locations l where l.asset_id=a.id and l.event_id=a.event_id
      and l.availability='pending' and l.verification_method='drive_sha256')
      then jsonb_build_object('driveImport',true) else '{}'::jsonb end
    || case when cloud and r.metadata is not null then jsonb_build_object('originalMetadata',r.metadata) else '{}'::jsonb end
    from public.event_media_assets a left join public.event_analysis_results r
      on (r.event_id,r.asset_id,r.kind,r.recipe_version,r.source_sha256)=(p_event,a.id,job.kind,job.recipe_version,a.sha256)
    where a.event_id=p_event and a.id=job.asset_id);
end $$;

create or replace function public.event_cloud_media_v1(p_event uuid,p_worker uuid,p_id uuid,p_token uuid,p_asset uuid,p_preview boolean)
returns jsonb language sql security invoker set search_path='' as $$
  select jsonb_build_object('provider',l.provider,'connection_id',l.connection_id,
    'file_id',l.object_id,'provider_version',l.provider_version,
    'drive_source_folder',case when l.verification_method='drive_sha256' then l.drive_source_folder end,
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
    and a.ingestion_state='ready' and l.connection_id is not null and l.provider_version is not null
    and ((l.availability='verified' and l.verification_method='readback_sha256' and l.verified_at is not null)
      or (not p_preview and l.availability='pending' and l.verification_method='drive_sha256'
        and l.drive_source_folder is not null))
    and ((not p_preview and l.derivative_id is null and a.bytes between 1 and 26214400)
      or (p_preview and d.kind='thumbnail' and d.bytes between 1 and 307200
        and d.recipe_version ~ '^guest-preview-v1:image/(jpeg|webp):[a-f0-9]{64}$'))
  order by l.verified_at desc,l.id limit 1
$$;

-- A Drive import becomes deliverable only after the active cloud lease has
-- checked the original digest and the server has read back a private thumbnail.
create function public.event_finish_drive_import_v1(p_event uuid,p_worker uuid,p_id uuid,p_token uuid,
  p_result jsonb,p_preview jsonb)
returns boolean language plpgsql security invoker set search_path='' as $$
declare original record; derivative uuid; asset uuid:=(p_result->>'assetId')::uuid; recipe text;
begin
  perform 1 from public.event_projects where id=p_event and lifecycle<>'archived' for share;
  if not found then return false; end if;
  select * into original from public.event_cloud_media_v1(p_event,p_worker,p_id,p_token,asset,false)
    as m(data);
  if original.data->>'drive_source_folder' is null then return false; end if;
  recipe:='guest-preview-v1:image/jpeg:'||(p_result->'preview'->>'sha256');
  insert into public.event_media_derivatives(event_id,asset_id,kind,recipe_version,private_object_key,bytes,mime)
    values(p_event,asset,'thumbnail',recipe,'drive-import:'||p_event||':'||asset||':'||recipe,
      (p_result->'preview'->>'bytes')::bigint,'image/jpeg')
    on conflict(private_object_key) do update set private_object_key=excluded.private_object_key returning id into derivative;
  insert into public.event_asset_locations(event_id,asset_id,provider,object_id,connection_id,provider_version,
    derivative_id,availability,verification_method,verified_at)
    values(p_event,asset,'drive',p_preview->>'file_id',(original.data->>'connection_id')::uuid,p_preview->>'version',
      derivative,'verified','readback_sha256',now())
    on conflict(event_id,asset_id,provider,object_id) do nothing;
  update public.event_asset_locations set availability='verified',verification_method='readback_sha256',verified_at=now()
    where event_id=p_event and asset_id=asset and derivative_id is null and verification_method='drive_sha256'
      and object_id=original.data->>'file_id' and connection_id=(original.data->>'connection_id')::uuid;
  if not found then raise exception 'Unverified Drive original'; end if;
  if not public.event_finish_worker_job_v1(p_event,p_worker,p_id,p_token,true,p_result)
    then raise exception 'Drive import lease expired'; end if;
  return true;
end $$;
revoke all on function public.event_finish_drive_import_v1(uuid,uuid,uuid,uuid,jsonb,jsonb) from public,anon,authenticated;
grant execute on function public.event_finish_drive_import_v1(uuid,uuid,uuid,uuid,jsonb,jsonb) to service_role;
-- Older workers must not silently complete a Drive import without its preview.
create function public.event_require_drive_readback_v1() returns trigger
language plpgsql security invoker set search_path='' as $$
begin
  if exists(select 1 from public.event_asset_locations l where l.event_id=new.event_id and l.asset_id=new.asset_id
    and l.verification_method='drive_sha256' and l.availability='pending') then
    raise exception 'Drive import requires cloud readback and a verified private preview';
  end if;
  return new;
end $$;
create trigger event_require_drive_readback_v1 before update of state on public.event_processing_jobs
for each row when (new.state='done') execute function public.event_require_drive_readback_v1();
commit;
