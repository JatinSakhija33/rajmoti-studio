-- Additive shared physical-object contract. Root promotes after independent verification.
begin;
alter table public.event_projects add column if not exists archived_at timestamptz;
alter table public.event_media_assets add column if not exists ingestion_state text not null default 'ready'
 check(ingestion_state in ('pending','ready','failed'));
create table if not exists public.event_storage_objects (
 id uuid primary key default gen_random_uuid(),
 connection_id uuid not null references public.storage_connections(id),
 sha256 text not null check(sha256 ~ '^[a-f0-9]{64}$'),
 variant text not null check(variant in ('original','preview')),
 bytes bigint not null check(bytes between 1 and 10485760),
 mime text not null check(mime in ('image/jpeg','image/png','image/webp')),
 parent_folder_id text not null check(length(parent_folder_id) between 1 and 300),
 provider_file_id text check(length(provider_file_id) between 1 and 300),
 provider_version text,
 state text not null default 'pending' check(state in ('pending','verified')),
 encrypted_transfer jsonb check(encrypted_transfer is null or octet_length(encrypted_transfer::text)<=16384),
 lease_owner uuid references public.upload_sessions(id), lease_token uuid, lease_until timestamptz,
 verified_at timestamptz, created_at timestamptz not null default now(),
 unique(connection_id,sha256,variant),
 check(variant<>'preview' or bytes<=307200),
 check((state='verified')=(verified_at is not null)),
 check(state<>'verified' or (provider_file_id is not null and provider_version is not null and encrypted_transfer is null))
);
create unique index if not exists event_storage_object_provider_identity_idx on public.event_storage_objects(connection_id,provider_file_id) where provider_file_id is not null;
alter table public.event_storage_objects enable row level security;
revoke all on public.event_storage_objects from public,anon,authenticated,service_role;
grant select,insert,update on public.event_storage_objects to service_role;
alter table public.upload_sessions
 add column if not exists use_shared_objects boolean not null default false,
 add column if not exists original_storage_object_id uuid references public.event_storage_objects(id),
 add column if not exists preview_storage_object_id uuid references public.event_storage_objects(id);
alter table public.event_asset_locations add column if not exists storage_object_id uuid references public.event_storage_objects(id);
create index if not exists event_location_shared_object_idx on public.event_asset_locations(storage_object_id) where storage_object_id is not null;
create or replace function public.event_storage_object_identity_v1() returns trigger
language plpgsql security invoker set search_path='' as $$ begin
 if (new.id,new.connection_id,new.sha256,new.variant,new.bytes,new.mime,new.parent_folder_id,new.created_at)
  is distinct from (old.id,old.connection_id,old.sha256,old.variant,old.bytes,old.mime,old.parent_folder_id,old.created_at)
  or (old.provider_file_id is not null and new.provider_file_id is distinct from old.provider_file_id)
  or (old.state='verified' and (new.provider_version,new.state,new.verified_at) is distinct from (old.provider_version,old.state,old.verified_at))
 then raise exception 'Physical object identity is immutable' using errcode='23514'; end if;
 return new;
end $$;
revoke all on function public.event_storage_object_identity_v1() from public,anon,authenticated;
drop trigger if exists event_storage_object_identity_v1 on public.event_storage_objects;
create trigger event_storage_object_identity_v1 before update on public.event_storage_objects for each row execute function public.event_storage_object_identity_v1();

create or replace function public.event_link_shared_upload_v1(p_session uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare upload public.upload_sessions; original uuid; preview uuid; root text; asset uuid; project public.event_projects;
begin
 if not public.has_role(auth.uid(),'admin') then raise exception 'Administrator required' using errcode='42501'; end if;
 select * into upload from public.upload_sessions where id=p_session;
 if not found then raise exception 'Upload unavailable'; end if;
 select * into project from public.event_projects where id=upload.event_id for share;
 if not found or project.lifecycle='archived' then raise exception 'Restore event before uploading'; end if;
 select * into upload from public.upload_sessions where id=p_session for update;
 if not found or upload.expires_at<=now() then raise exception 'Upload unavailable'; end if;
 if upload.state='committed' then return jsonb_build_object('asset_id',upload.canonical_asset_id); end if;
 select provider_folder_id into root from public.event_storage_roots where event_id=upload.event_id and connection_id=upload.connection_id and setup_state='ready';
 if root is null then raise exception 'Private storage is not ready'; end if;
 insert into public.event_media_assets(id,event_id,sha256,bytes,filename,mime,ingestion_state)
 values(upload.id,upload.event_id,upload.expected_sha256,upload.expected_bytes,upload.filename,upload.mime,'pending') on conflict(event_id,sha256) do nothing;
 select id into asset from public.event_media_assets where event_id=upload.event_id and sha256=upload.expected_sha256;
 if exists(select 1 from public.event_media_assets a join public.event_asset_locations l on (l.event_id,l.asset_id)=(a.event_id,a.id) where a.sha256=upload.expected_sha256 and l.connection_id=upload.connection_id and l.derivative_id is null and l.availability='verified' and l.verification_method='readback_sha256' and l.storage_object_id is null) then raise exception 'A legacy verified original exists. Adopt its manifest before uploading these bytes again' using errcode='23505'; end if;
 insert into public.event_storage_objects(connection_id,sha256,variant,bytes,mime,parent_folder_id)
 values(upload.connection_id,upload.expected_sha256,'original',upload.expected_bytes,upload.mime,root) on conflict(connection_id,sha256,variant) do nothing;
 select id into original from public.event_storage_objects where connection_id=upload.connection_id and sha256=upload.expected_sha256 and variant='original' and bytes=upload.expected_bytes and mime=upload.mime;
 insert into public.event_storage_objects(connection_id,sha256,variant,bytes,mime,parent_folder_id)
 values(upload.connection_id,upload.preview_sha256,'preview',upload.preview_bytes,upload.preview_mime,root) on conflict(connection_id,sha256,variant) do nothing;
 select id into preview from public.event_storage_objects where connection_id=upload.connection_id and sha256=upload.preview_sha256 and variant='preview' and bytes=upload.preview_bytes and mime=upload.preview_mime;
 if original is null or preview is null then raise exception 'Physical content identity conflicts'; end if;
 update public.upload_sessions set use_shared_objects=true,canonical_asset_id=asset,original_storage_object_id=original,preview_storage_object_id=preview where id=p_session;
 return jsonb_build_object('asset_id',asset,'original_object_id',original,'preview_object_id',preview);
end $$;
revoke all on function public.event_link_shared_upload_v1(uuid) from public,anon;
grant execute on function public.event_link_shared_upload_v1(uuid) to authenticated;

create or replace function public.event_claim_storage_object_v1(p_id uuid,p_request uuid) returns jsonb
language plpgsql security invoker set search_path='' as $$
declare object public.event_storage_objects; token uuid:=gen_random_uuid();
begin
 if not exists(select 1 from public.upload_sessions where id=p_request and use_shared_objects and expires_at>now() and p_id in (original_storage_object_id,preview_storage_object_id)) then raise exception 'Storage object is outside this upload'; end if;
 select * into object from public.event_storage_objects where id=p_id for update;
 if not found then return null; end if;
 if object.state='verified' then return to_jsonb(object); end if;
 if object.lease_until>now() and object.lease_owner is distinct from p_request then return null; end if;
 update public.event_storage_objects set lease_owner=p_request,lease_token=coalesce(case when lease_owner=p_request and lease_until>now() then lease_token end,token),lease_until=now()+interval '5 minutes' where id=p_id returning * into object;
 return to_jsonb(object);
end $$;
create or replace function public.event_checkpoint_storage_object_v1(p_id uuid,p_request uuid,p_lease uuid,p_file text,p_transfer jsonb) returns boolean
language plpgsql security invoker set search_path='' as $$ begin
 update public.event_storage_objects set provider_file_id=coalesce(provider_file_id,p_file),encrypted_transfer=p_transfer
 where id=p_id and state='pending' and lease_owner=p_request and lease_token=p_lease and lease_until>now()
  and (provider_file_id is null or p_file is null or provider_file_id=p_file);
 return found;
end $$;
create or replace function public.event_verify_storage_object_v1(p_id uuid,p_request uuid,p_lease uuid,p_file text,p_version text,p_hash text,p_bytes bigint) returns jsonb
language plpgsql security invoker set search_path='' as $$
declare object public.event_storage_objects;
begin
 select * into object from public.event_storage_objects where id=p_id for update;
 if not found or object.sha256 is distinct from p_hash or object.bytes is distinct from p_bytes or p_file is null or p_version is null or p_version='' or (object.provider_file_id is not null and object.provider_file_id<>p_file) then raise exception 'Physical verification mismatch'; end if;
 if object.state='verified' then
  if object.provider_file_id<>p_file or object.provider_version<>p_version then raise exception 'Verified physical identity changed'; end if;
  return to_jsonb(object);
 end if;
 if object.lease_owner is distinct from p_request or object.lease_token is distinct from p_lease or object.lease_until<=now() then raise exception 'Physical object lease expired'; end if;
 update public.event_storage_objects set provider_file_id=p_file,provider_version=p_version,state='verified',verified_at=now(),encrypted_transfer=null,lease_owner=null,lease_token=null,lease_until=null where id=p_id returning * into object;
 return to_jsonb(object);
end $$;
revoke all on function public.event_claim_storage_object_v1(uuid,uuid),public.event_checkpoint_storage_object_v1(uuid,uuid,uuid,text,jsonb),public.event_verify_storage_object_v1(uuid,uuid,uuid,text,text,text,bigint) from public,anon,authenticated;
grant execute on function public.event_claim_storage_object_v1(uuid,uuid),public.event_checkpoint_storage_object_v1(uuid,uuid,uuid,text,jsonb),public.event_verify_storage_object_v1(uuid,uuid,uuid,text,text,text,bigint) to service_role;

create or replace function public.event_commit_shared_asset_v1(p_session uuid,p_original jsonb,p_preview jsonb,p_lease uuid) returns uuid
language plpgsql security invoker set search_path='' as $$
declare upload public.upload_sessions; original public.event_storage_objects; preview public.event_storage_objects; asset uuid; derivative uuid:=gen_random_uuid(); selected_provider text; quota_ok boolean; project public.event_projects;
begin
 select * into upload from public.upload_sessions where id=p_session;
 if not found then raise exception 'Shared upload unavailable'; end if;
 select * into project from public.event_projects where id=upload.event_id for update;
 if not found then raise exception 'Event unavailable'; end if;
 select * into upload from public.upload_sessions where id=p_session for update;
 if not found or not upload.use_shared_objects then raise exception 'Shared upload unavailable'; end if;
 if upload.state='committed' then return upload.canonical_asset_id; end if;
 if project.lifecycle='archived' and (project.archived_at is null or upload.created_at>project.archived_at) then raise exception 'Only pre-archive reservations can be privately finalized'; end if;
 if upload.expires_at<=now() or upload.lease_token is distinct from p_lease or upload.lease_until<=now() or upload.state<>'verified' then raise exception 'Upload lease or verification expired'; end if;
 select * into original from public.event_storage_objects where id=upload.original_storage_object_id and state='verified';
 select * into preview from public.event_storage_objects where id=upload.preview_storage_object_id and state='verified';
 if original.id is null or preview.id is null or original.variant<>'original' or preview.variant<>'preview' or original.bytes<>upload.expected_bytes or preview.bytes<>upload.preview_bytes or original.mime<>upload.mime or preview.mime<>upload.preview_mime or original.connection_id<>upload.connection_id or preview.connection_id<>upload.connection_id or original.sha256<>upload.expected_sha256 or preview.sha256<>upload.preview_sha256
  or p_original->>'storage_object_id' is distinct from original.id::text or p_preview->>'storage_object_id' is distinct from preview.id::text
  or p_original->>'file_id' is distinct from original.provider_file_id or p_preview->>'file_id' is distinct from preview.provider_file_id
  or p_original->>'version' is distinct from original.provider_version or p_preview->>'version' is distinct from preview.provider_version then raise exception 'Verified physical identity conflicts'; end if;
 select provider into selected_provider from public.storage_connections where id=upload.connection_id and status='connected';
 if selected_provider is null then raise exception 'Storage connection unavailable'; end if;
 asset:=upload.canonical_asset_id;
 if not exists(select 1 from public.event_media_assets where id=asset and event_id=upload.event_id and sha256=original.sha256 and bytes=original.bytes) then raise exception 'Canonical photo identity is missing'; end if;
 insert into public.event_media_derivatives(id,event_id,asset_id,kind,recipe_version,private_object_key,bytes,mime)
 values(derivative,upload.event_id,asset,'thumbnail','guest-preview-v1:'||preview.mime||':'||preview.sha256,'event:'||upload.event_id||':asset:'||asset||':preview:'||preview.sha256,preview.bytes,preview.mime)
 on conflict(event_id,asset_id,kind,recipe_version) do update set bytes=excluded.bytes returning id into derivative;
 insert into public.event_asset_locations(event_id,asset_id,provider,object_id,connection_id,provider_version,storage_object_id,verified_at,verification_method,availability)
 values(upload.event_id,asset,selected_provider,original.provider_file_id,upload.connection_id,original.provider_version,original.id,now(),'readback_sha256','verified')
 on conflict(event_id,asset_id,provider,object_id) do update set storage_object_id=excluded.storage_object_id,verified_at=excluded.verified_at;
 insert into public.event_asset_locations(event_id,asset_id,provider,object_id,connection_id,provider_version,storage_object_id,derivative_id,verified_at,verification_method,availability)
 values(upload.event_id,asset,selected_provider,preview.provider_file_id,upload.connection_id,preview.provider_version,preview.id,derivative,now(),'readback_sha256','verified')
 on conflict(event_id,asset_id,provider,object_id) do update set storage_object_id=excluded.storage_object_id,verified_at=excluded.verified_at;
 if to_jsonb(upload)->>'quota_reservation_id' is not null then
  execute 'select public.tenant_finish_reservation_v3($1,$2,true)' into quota_ok using (to_jsonb(upload)->>'tenant_id')::uuid,(to_jsonb(upload)->>'quota_reservation_id')::uuid;
  if not quota_ok then raise exception 'Quota reservation is no longer valid'; end if;
 end if;
 update public.event_media_assets set ingestion_state='ready' where id=asset and event_id=upload.event_id;
 update public.upload_sessions set state='committed',provider_state=null,lease_token=null,lease_until=null where id=p_session;
 insert into public.event_delivery_audit(event_id,actor_id,action,detail) values(upload.event_id,upload.created_by,'shared_processed_asset',jsonb_build_object('asset_id',asset,'original_object_id',original.id,'preview_object_id',preview.id));
 return asset;
end $$;
revoke all on function public.event_commit_shared_asset_v1(uuid,jsonb,jsonb,uuid) from public,anon,authenticated;
grant execute on function public.event_commit_shared_asset_v1(uuid,jsonb,jsonb,uuid) to service_role;
commit;
