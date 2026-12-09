-- Review-only extension after the existing V2 and private-delivery rehearsals.
-- Actual project inspection remains required before creating production migrations.
-- The server-only index registrar checks the current admin role through the existing helper.
begin;
alter table public.upload_sessions add column if not exists upload_kind text not null default 'photo', add column if not exists model_id uuid, add column if not exists canonical_index_id uuid;
alter table public.upload_sessions alter column preview_sha256 drop not null, alter column preview_bytes drop not null, alter column preview_mime drop not null;
grant execute on function public.has_role(uuid,public.app_role) to service_role;
alter table public.storage_connections drop constraint if exists storage_connections_provider_check;
alter table public.storage_connections add constraint storage_connections_provider_check check(provider in ('drive','onedrive','b2'));
alter table public.event_asset_locations drop constraint if exists event_asset_locations_provider_check;
alter table public.event_asset_locations add constraint event_asset_locations_provider_check check(provider in ('drive','onedrive','b2','s3','r2','local'));
create table if not exists public.photographer_tenants (
 id uuid primary key default gen_random_uuid(), name text not null,
 quota_bytes bigint not null default 100000000000 check(quota_bytes>0),
 committed_bytes bigint not null default 0 check(committed_bytes>=0),
 reserved_bytes bigint not null default 0 check(reserved_bytes>=0),
 search_enabled boolean not null default false,
 check(committed_bytes+reserved_bytes<=quota_bytes)
);
alter table public.event_projects add column if not exists tenant_id uuid references public.photographer_tenants(id);
create unique index if not exists event_tenant_identity on public.event_projects(tenant_id,id);
create table if not exists public.genesis_models (
 id uuid primary key default gen_random_uuid(), model_name text not null,
 revision text not null, weight_sha256 text not null check(weight_sha256 ~ '^[a-f0-9]{64}$'),
 preprocessing text not null, dimension integer not null check(dimension between 1 and 1024),
 license_spdx text not null, license_source text not null,
 commercial_approved boolean not null default false,
 recognition_calibrated boolean not null default false,
 threshold real check(threshold between -1 and 1),
 model_bytes bigint not null check(model_bytes>0),
 unique(weight_sha256,preprocessing),
 check(not recognition_calibrated or threshold is not null)
);
create table if not exists public.event_face_index_shards (
 id uuid primary key default gen_random_uuid(), tenant_id uuid not null, event_id uuid not null,
 model_id uuid not null references public.genesis_models(id),
 connection_id uuid not null references public.storage_connections(id), provider text not null check(provider in ('drive','onedrive','b2')),
 provider_file_id text not null, provider_version text not null,
 sha256 text not null check(sha256 ~ '^[a-f0-9]{64}$'), bytes bigint not null check(bytes between 12 and 9437184),
 face_count integer not null check(face_count between 1 and 4096),
 precision text not null default 'float32' check(precision in ('float32','float16','int8')),
 publication_version bigint not null, verified_at timestamptz not null,
 expires_at timestamptz not null, retired_at timestamptz,
 foreign key(tenant_id,event_id) references public.event_projects(tenant_id,id),
 unique(event_id,model_id,sha256)
);
create unique index if not exists face_index_event_identity on public.event_face_index_shards(event_id,id);
do $$ begin
 if not exists(select 1 from pg_constraint where conname='upload_input_kind_v3' and conrelid='public.upload_sessions'::regclass) then
  alter table public.upload_sessions add constraint upload_input_kind_v3 check(
   (upload_kind='photo' and preview_sha256 is not null and preview_bytes is not null and preview_mime is not null and model_id is null and canonical_index_id is null)
   or (upload_kind='index' and preview_sha256 is null and preview_bytes is null and preview_mime is null and model_id is not null and canonical_asset_id is null));
  alter table public.upload_sessions add constraint upload_index_model_fk foreign key(model_id) references public.genesis_models(id);
  alter table public.upload_sessions add constraint upload_index_event_fk foreign key(event_id,canonical_index_id) references public.event_face_index_shards(event_id,id);
 end if;
end $$;
create table if not exists public.guest_face_search_results (
 token_hash text primary key check(token_hash ~ '^[a-f0-9]{64}$'),
 event_id uuid not null, session_id uuid not null,
 access_version bigint not null, asset_ids uuid[] not null,
 expires_at timestamptz not null default now()+interval '5 minutes',
 foreign key(event_id,session_id) references public.guest_sessions(event_id,id),
 check(cardinality(asset_ids)<=100)
);
create table if not exists public.guest_face_search_budget (
 session_id uuid primary key references public.guest_sessions(id),
 window_at timestamptz not null, attempts integer not null check(attempts>0),
 consent_at timestamptz not null
);
create table if not exists public.tenant_quota_reservations (
 id uuid primary key, tenant_id uuid not null references public.photographer_tenants(id),
 bytes bigint not null check(bytes>0), state text not null default 'reserved' check(state in ('reserved','committed','released')),
 expires_at timestamptz not null, created_at timestamptz not null default now(),
 unique(tenant_id,id)
);
do $$ declare name text; begin
 foreach name in array array['photographer_tenants','genesis_models','event_face_index_shards','guest_face_search_results','guest_face_search_budget','tenant_quota_reservations'] loop
  execute format('alter table public.%I enable row level security',name);
  execute format('revoke all on public.%I from public,anon,authenticated',name);
  execute format('grant all on public.%I to service_role',name);
 end loop;
end $$;
create or replace function public.event_guest_allowed_assets_v3(p_hash text,p_assets uuid[])
returns uuid[] language plpgsql stable security invoker set search_path='' as $$
declare ctx jsonb; result uuid[]; begin
 if p_assets is null or cardinality(p_assets)>4096 then raise exception 'Invalid index candidates'; end if;
 ctx:=public.event_guest_context_v2(p_hash);if ctx is null then return null; end if;
 select coalesce(array_agg(distinct a.id),'{}'::uuid[]) into result from public.event_media_assets a
 join public.guest_asset_grants g on (g.event_id,g.asset_id)=(a.event_id,a.id)
 join public.event_collection_assets c on (c.event_id,c.asset_id)=(a.event_id,a.id)
 where a.event_id=(ctx->>'event_id')::uuid and a.id=any(p_assets) and a.review_state='approved'
  and g.session_id=(ctx->>'session_id')::uuid and c.collection_id=(ctx->>'collection_id')::uuid;
 return result;
end $$;
create or replace function public.event_claim_face_search_v3(p_hash text)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare ctx jsonb; count_attempts integer; begin
 ctx:=public.event_guest_context_v2(p_hash);if ctx is null then return null; end if;
 insert into public.guest_face_search_budget(session_id,window_at,attempts,consent_at)
 values((ctx->>'session_id')::uuid,now(),1,now())
 on conflict(session_id) do update set attempts=case when guest_face_search_budget.window_at<=now()-interval '1 minute' then 1 else guest_face_search_budget.attempts+1 end,
 window_at=case when guest_face_search_budget.window_at<=now()-interval '1 minute' then now() else guest_face_search_budget.window_at end,consent_at=now()
 returning attempts into count_attempts;
 if count_attempts>5 then return jsonb_build_object('limited',true); end if;
 return ctx;
end $$;
create or replace function public.event_save_face_search_v3(p_hash text,p_token text,p_assets uuid[])
returns boolean language plpgsql security invoker set search_path='' as $$
declare ctx jsonb; allowed uuid[]; begin
 ctx:=public.event_guest_context_v2(p_hash);if ctx is null then return false; end if;
 if p_assets is null or cardinality(p_assets)>100 then raise exception 'Invalid search result'; end if;
 allowed:=public.event_guest_allowed_assets_v3(p_hash,p_assets);
 if cardinality(allowed)<>cardinality(p_assets) then return false; end if;
 insert into public.guest_face_search_results(token_hash,event_id,session_id,access_version,asset_ids)
 values(p_token,(ctx->>'event_id')::uuid,(ctx->>'session_id')::uuid,(ctx->>'access_version')::bigint,p_assets);
 return true;
end $$;
create or replace function public.event_face_search_matches_v3(p_hash text,p_token text,p_after uuid default null,p_limit integer default 25)
returns jsonb language plpgsql stable security invoker set search_path='' as $$
declare ctx jsonb; result public.guest_face_search_results; allowed uuid[]; items jsonb; begin
 ctx:=public.event_guest_context_v2(p_hash);if ctx is null then return null; end if;
 select * into result from public.guest_face_search_results where token_hash=p_token and session_id=(ctx->>'session_id')::uuid
 and event_id=(ctx->>'event_id')::uuid and access_version=(ctx->>'access_version')::bigint and expires_at>now();
 if not found or p_limit not between 1 and 49 then return null; end if;
 allowed:=public.event_guest_allowed_assets_v3(p_hash,result.asset_ids);
 select coalesce(jsonb_agg(to_jsonb(page) order by page.id),'[]'::jsonb) into items from
 (select id,filename,mime,bytes from public.event_media_assets where id=any(allowed) and (p_after is null or id>p_after) order by id limit p_limit) page;
 return jsonb_build_object('context',ctx,'items',items);
end $$;
revoke all on function public.event_guest_allowed_assets_v3(text,uuid[]),public.event_claim_face_search_v3(text),public.event_save_face_search_v3(text,text,uuid[]),public.event_face_search_matches_v3(text,text,uuid,integer) from public,anon,authenticated;
grant execute on function public.event_guest_allowed_assets_v3(text,uuid[]),public.event_claim_face_search_v3(text),public.event_save_face_search_v3(text,text,uuid[]),public.event_face_search_matches_v3(text,text,uuid,integer) to service_role;
-- Serialize all reservation and finalization changes on the tenant row.
create or replace function public.tenant_reserve_bytes_v3(p_tenant uuid,p_request uuid,p_bytes bigint,p_expires timestamptz)
returns boolean language plpgsql security invoker set search_path='' as $$
declare tenant public.photographer_tenants; prior public.tenant_quota_reservations; begin
 if p_bytes is null or p_bytes<1 or p_expires is null or p_expires<=now() or p_expires>now()+interval '24 hours' then raise exception 'Invalid quota reservation'; end if;
 select * into tenant from public.photographer_tenants where id=p_tenant for update;if not found then return false; end if;
 select * into prior from public.tenant_quota_reservations where id=p_request;
 if found then
  if prior.tenant_id<>p_tenant or prior.bytes<>p_bytes then raise exception 'Reservation reference already used'; end if;
  return prior.state in ('reserved','committed') and (prior.state='committed' or prior.expires_at>now());
 end if;
 -- Expired partial uploads can still consume provider storage. Release only after verified cleanup.
 if tenant.committed_bytes+tenant.reserved_bytes+p_bytes>tenant.quota_bytes then return false; end if;
 insert into public.tenant_quota_reservations(id,tenant_id,bytes,expires_at) values(p_request,p_tenant,p_bytes,p_expires);
 update public.photographer_tenants set reserved_bytes=reserved_bytes+p_bytes where id=p_tenant;
 return true;
end $$;
create or replace function public.tenant_finish_reservation_v3(p_tenant uuid,p_request uuid,p_commit boolean)
returns boolean language plpgsql security invoker set search_path='' as $$
declare reservation public.tenant_quota_reservations; begin
 perform 1 from public.photographer_tenants where id=p_tenant for update;
 select * into reservation from public.tenant_quota_reservations where id=p_request and tenant_id=p_tenant for update;
 if not found or p_commit is null then return false; end if;
 if reservation.state<>'reserved' then return (reservation.state='committed')=p_commit; end if;
 if p_commit and reservation.expires_at<=now() then return false; end if;
 update public.photographer_tenants set reserved_bytes=reserved_bytes-reservation.bytes,
 committed_bytes=committed_bytes+case when p_commit then reservation.bytes else 0 end where id=p_tenant;
 update public.tenant_quota_reservations set state=case when p_commit then 'committed' else 'released' end where id=p_request;
 return true;
end $$;
revoke all on function public.tenant_reserve_bytes_v3(uuid,uuid,bigint,timestamptz),public.tenant_finish_reservation_v3(uuid,uuid,boolean) from public,anon,authenticated;
grant execute on function public.tenant_reserve_bytes_v3(uuid,uuid,bigint,timestamptz),public.tenant_finish_reservation_v3(uuid,uuid,boolean) to service_role;
alter table public.upload_sessions add column if not exists tenant_id uuid references public.photographer_tenants(id), add column if not exists quota_reservation_id uuid;
do $$ begin
 if not exists(select 1 from pg_constraint where conname='upload_tenant_quota_fk' and conrelid='public.upload_sessions'::regclass) then
  alter table public.upload_sessions add constraint upload_tenant_quota_fk foreign key(tenant_id,quota_reservation_id) references public.tenant_quota_reservations(tenant_id,id);
 end if;
end $$;
create or replace function public.event_prepare_upload_v3(p_id uuid,p_event uuid,p_connection uuid,p_hash text,p_bytes bigint,p_filename text,p_mime text,p_preview_hash text,p_preview_bytes bigint,p_preview_mime text default 'image/jpeg')
returns boolean language plpgsql security definer set search_path='' as $$
declare tenant uuid; begin
 if not public.has_role(auth.uid(),'admin') then raise exception 'Administrator required' using errcode='42501'; end if;
 select tenant_id into tenant from public.event_projects where id=p_event;
 if tenant is null then raise exception 'Assign a validated photographer tenant and quota'; end if;
 if exists(select 1 from public.upload_sessions where id=p_id and state='committed' and quota_reservation_id is null) then raise exception 'Legacy upload needs quota reconciliation'; end if;
 if not public.tenant_reserve_bytes_v3(tenant,p_id,p_bytes+p_preview_bytes,now()+interval '24 hours') then raise exception 'Photographer storage quota is full or the reservation expired' using errcode='23514'; end if;
 perform public.event_prepare_upload_v2(p_id,p_event,p_connection,p_hash,p_bytes,p_filename,p_mime,p_preview_hash,p_preview_bytes,p_preview_mime);
 update public.upload_sessions set tenant_id=tenant,quota_reservation_id=p_id where id=p_id;
 return true;
end $$;
create or replace function public.event_commit_processed_asset_v3(p_session uuid,p_original jsonb,p_preview jsonb,p_lease uuid)
returns uuid language plpgsql security invoker set search_path='' as $$
declare upload public.upload_sessions; asset uuid; begin
 select * into upload from public.upload_sessions where id=p_session;
 if not found or upload.tenant_id is null or upload.quota_reservation_id is null then raise exception 'Upload has no quota reservation'; end if;
 perform 1 from public.photographer_tenants where id=upload.tenant_id for update;
 asset:=public.event_commit_processed_asset_v2(p_session,p_original,p_preview,p_lease);
 if not public.tenant_finish_reservation_v3(upload.tenant_id,upload.quota_reservation_id,true) then raise exception 'Quota reservation is no longer valid'; end if;
 return asset;
end $$;
revoke all on function public.event_prepare_upload_v3(uuid,uuid,uuid,text,bigint,text,text,text,bigint,text) from public,anon;
grant execute on function public.event_prepare_upload_v3(uuid,uuid,uuid,text,bigint,text,text,text,bigint,text) to authenticated;
revoke all on function public.event_commit_processed_asset_v3(uuid,jsonb,jsonb,uuid) from public,anon,authenticated;
grant execute on function public.event_commit_processed_asset_v3(uuid,jsonb,jsonb,uuid) to service_role;
create or replace function public.event_validate_index_assets_v3(p_event uuid,p_assets uuid[])
returns boolean language plpgsql stable security invoker set search_path='' as $$ begin
 if p_assets is null or cardinality(p_assets)>4096 then return false; end if;
 return (select count(*) from public.event_media_assets where event_id=p_event and id=any(p_assets))=cardinality(p_assets);
end $$;
create or replace function public.event_register_face_index_v3(p_event uuid,p_model uuid,p_connection uuid,p_file text,p_version text,p_sha text,p_bytes bigint,p_faces integer,p_precision text,p_actor uuid)
returns uuid language plpgsql security invoker set search_path='' as $$
declare project public.event_projects; identifier uuid; provider_name text; begin
 if not public.has_role(p_actor,'admin') then raise exception 'Administrator required' using errcode='42501'; end if;
 select * into project from public.event_projects where id=p_event for key share;
 if not found or project.tenant_id is null or project.original_connection_id<>p_connection then raise exception 'Event storage binding changed'; end if;
 select provider into provider_name from public.storage_connections where id=p_connection and status='connected';
 if provider_name is null or not exists(select 1 from public.genesis_models where id=p_model and commercial_approved) then raise exception 'Model or storage unavailable'; end if;
 if p_precision<>'float32' then raise exception 'Index precision requires separate accuracy approval'; end if;
 insert into public.event_face_index_shards(tenant_id,event_id,model_id,connection_id,provider,provider_file_id,provider_version,sha256,bytes,face_count,precision,publication_version,verified_at,expires_at)
 values(project.tenant_id,p_event,p_model,p_connection,provider_name,p_file,p_version,p_sha,p_bytes,p_faces,p_precision,
 case when project.publication_state='published' then project.access_version else project.access_version+1 end,now(),least(coalesce(project.expires_at,now()+interval '30 days'),now()+interval '30 days'))
 on conflict(event_id,model_id,sha256) do update set provider_file_id=excluded.provider_file_id,provider_version=excluded.provider_version,connection_id=excluded.connection_id,provider=excluded.provider,publication_version=excluded.publication_version,verified_at=excluded.verified_at,expires_at=excluded.expires_at,retired_at=null
 returning id into identifier;
 insert into public.event_delivery_audit(event_id,actor_id,action,detail) values(p_event,p_actor,'register_private_face_index',jsonb_build_object('index_id',identifier,'model_id',p_model,'face_count',p_faces));
 return identifier;
end $$;
revoke all on function public.event_validate_index_assets_v3(uuid,uuid[]),public.event_register_face_index_v3(uuid,uuid,uuid,text,text,text,bigint,integer,text,uuid) from public,anon,authenticated;
grant execute on function public.event_validate_index_assets_v3(uuid,uuid[]),public.event_register_face_index_v3(uuid,uuid,uuid,text,text,text,bigint,integer,text,uuid) to service_role;
create or replace function public.event_prepare_index_upload_v3(p_id uuid,p_event uuid,p_model uuid,p_hash text,p_bytes bigint,p_filename text)
returns boolean language plpgsql security definer set search_path='' as $$
declare project public.event_projects; prior public.upload_sessions; begin
 if not public.has_role(auth.uid(),'admin') then raise exception 'Administrator required' using errcode='42501'; end if;
 select * into project from public.event_projects where id=p_event;
 if not found or project.tenant_id is null or project.original_connection_id is null or project.archive_folder_state<>'ready' then raise exception 'Validated private event storage required'; end if;
 if not exists(select 1 from public.genesis_models where id=p_model and commercial_approved) or p_bytes not between 12 and 9437184 then raise exception 'Approved model and bounded index required'; end if;
 if not public.tenant_reserve_bytes_v3(project.tenant_id,p_id,p_bytes,now()+interval '24 hours') then raise exception 'Photographer storage quota is full or the reservation expired'; end if;
 insert into public.upload_sessions(id,event_id,connection_id,expected_sha256,expected_bytes,filename,mime,created_by,upload_kind,model_id,tenant_id,quota_reservation_id,preview_sha256,preview_bytes,preview_mime)
 values(p_id,p_event,project.original_connection_id,p_hash,p_bytes,p_filename,'application/octet-stream',auth.uid(),'index',p_model,project.tenant_id,p_id,null,null,null) on conflict(id) do nothing;
 select * into prior from public.upload_sessions where id=p_id;
 if (prior.event_id,prior.connection_id,prior.expected_sha256,prior.expected_bytes,prior.upload_kind,prior.model_id)
  is distinct from(p_event,project.original_connection_id,p_hash,p_bytes,'index'::text,p_model) then raise exception 'Index request reference already used'; end if;
 return true;
end $$;
create or replace function public.event_commit_index_upload_v3(p_upload uuid,p_lease uuid,p_file text,p_version text,p_faces integer)
returns uuid language plpgsql security invoker set search_path='' as $$
declare upload public.upload_sessions; identifier uuid; begin
 select * into upload from public.upload_sessions where id=p_upload;
 if not found or upload.upload_kind<>'index' or upload.tenant_id is null then raise exception 'Index upload is unavailable'; end if;
 perform 1 from public.photographer_tenants where id=upload.tenant_id for update;
 select * into upload from public.upload_sessions where id=p_upload and lease_token=p_lease and lease_until>now() and expires_at>now() for update;
 if not found then raise exception 'Index upload lease expired'; end if;
 if upload.state='committed' then return upload.canonical_index_id; end if;
 if upload.state<>'verified' then raise exception 'Verify provider index bytes first'; end if;
 identifier:=public.event_register_face_index_v3(upload.event_id,upload.model_id,upload.connection_id,p_file,p_version,upload.expected_sha256,upload.expected_bytes,p_faces,'float32',upload.created_by);
 if not public.tenant_finish_reservation_v3(upload.tenant_id,upload.quota_reservation_id,true) then raise exception 'Index quota reservation changed'; end if;
 update public.upload_sessions set canonical_index_id=identifier,state='committed',provider_state=null,lease_token=null,lease_until=null where id=p_upload;
 return identifier;
end $$;
revoke all on function public.event_prepare_index_upload_v3(uuid,uuid,uuid,text,bigint,text) from public,anon;
grant execute on function public.event_prepare_index_upload_v3(uuid,uuid,uuid,text,bigint,text) to authenticated;
revoke all on function public.event_commit_index_upload_v3(uuid,uuid,text,text,integer) from public,anon,authenticated;
grant execute on function public.event_commit_index_upload_v3(uuid,uuid,text,text,integer) to service_role;
alter table public.photographer_tenants add column if not exists daily_search_limit integer not null default 1000 check(daily_search_limit between 1 and 50000),
 add column if not exists processing_mode text not null default 'local' check(processing_mode in ('local','browser','hybrid')),
 add column if not exists monthly_spend_limit_inr integer not null default 0 check(monthly_spend_limit_inr between 0 and 100000),
 add column if not exists cloud_fallback_requested boolean not null default false;
create table if not exists public.tenant_face_search_counters(tenant_id uuid not null references public.photographer_tenants(id),day date not null,attempts integer not null check(attempts>0),primary key(tenant_id,day));
alter table public.tenant_face_search_counters enable row level security;
revoke all on public.tenant_face_search_counters from public,anon,authenticated;
grant all on public.tenant_face_search_counters to service_role;
create or replace function public.event_claim_tenant_search_v3(p_tenant uuid)
returns boolean language plpgsql security invoker set search_path='' as $$
declare maximum integer; used integer; begin
 select daily_search_limit into maximum from public.photographer_tenants where id=p_tenant and search_enabled for update;
 if not found then return false; end if;
 insert into public.tenant_face_search_counters(tenant_id,day,attempts) values(p_tenant,(now() at time zone 'UTC')::date,1)
 on conflict(tenant_id,day) do update set attempts=tenant_face_search_counters.attempts+1 returning attempts into used;
 return used<=maximum;
end $$;
revoke all on function public.event_claim_tenant_search_v3(uuid) from public,anon,authenticated;
grant execute on function public.event_claim_tenant_search_v3(uuid) to service_role;
create or replace function public.genesis_admin_configure_v3(p_action text,p_tenant uuid,p_name text default null,p_quota bigint default null,p_daily integer default null,p_mode text default null,p_spend integer default null,p_cloud boolean default null)
returns boolean language plpgsql security definer set search_path='' as $$ begin
 if not public.has_role(auth.uid(),'admin') then raise exception 'Administrator required' using errcode='42501'; end if;
 if p_action='create' then
  if p_name is null or length(trim(p_name)) not between 1 and 120 or p_quota is null or p_quota<1000000000 or p_quota>2000000000000 then raise exception 'Invalid photographer configuration'; end if;
  insert into public.photographer_tenants(id,name,quota_bytes) values(p_tenant,trim(p_name),p_quota) on conflict(id) do nothing;
  if not exists(select 1 from public.photographer_tenants where id=p_tenant and name=trim(p_name) and quota_bytes=p_quota) then raise exception 'Photographer request reference already used'; end if;
 elsif p_action='limits' then
  perform 1 from public.photographer_tenants where id=p_tenant for update;if not found then return false; end if;
  if p_quota is null or p_quota<1000000000 or p_quota>2000000000000 or p_daily is null or p_daily not between 1 and 50000 or p_mode is null or p_mode not in ('local','browser','hybrid') or p_spend is null or p_spend not between 0 and 100000 or p_cloud is null or (p_cloud and p_spend=0) then raise exception 'Invalid photographer limits'; end if;
  update public.photographer_tenants set quota_bytes=p_quota,daily_search_limit=p_daily,processing_mode=p_mode,monthly_spend_limit_inr=p_spend,cloud_fallback_requested=p_cloud where id=p_tenant;
 else raise exception 'Unknown infrastructure action'; end if;
 insert into public.event_delivery_audit(actor_id,action,detail) values(auth.uid(),'configure_photographer',jsonb_build_object('tenant_id',p_tenant,'action',p_action));
 return true;
end $$;
revoke all on function public.genesis_admin_configure_v3(text,uuid,text,bigint,integer,text,integer,boolean) from public,anon;
grant execute on function public.genesis_admin_configure_v3(text,uuid,text,bigint,integer,text,integer,boolean) to authenticated;
commit;
