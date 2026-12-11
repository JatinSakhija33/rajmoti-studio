-- Additive event foundation. Existing commerce, customer and booking data are preserved.
-- Reconcile any previously installed candidate schema before applying this migration.
begin;
do $$
declare relation text;
begin
 if to_regclass('public.customers') is null or to_regclass('public.bookings') is null
    or to_regclass('public.user_roles') is null then
  raise exception 'Existing Rajmoti customer, booking and role schema required';
 end if;
 foreach relation in array array['event_projects','event_media_assets','event_collections',
   'event_collection_assets','event_processing_jobs','event_asset_locations',
   'event_media_derivatives','storage_connections','guest_sessions','upload_sessions'] loop
  if to_regclass('public.'||relation) is not null then
   raise exception 'Existing event relation % requires baseline reconciliation', relation;
  end if;
 end loop;
end $$;
-- Source contract docs/event-v2/schema-candidate.sql
-- Existing public.customers, public.bookings and public.has_role(uuid, app_role) are reused.
create table public.event_projects (
 id uuid primary key default gen_random_uuid(),
 name text not null check(char_length(btrim(name)) between 1 and 120),
 event_date date, due_on date,
 customer_id uuid references public.customers(id) on delete restrict,
 booking_id uuid references public.bookings(id) on delete restrict,
 notes text not null default '' check(char_length(notes)<=4000),
 lifecycle text not null default 'draft' check(lifecycle in ('draft','shooting','production','delivered','archived')),
 previous_lifecycle text check(previous_lifecycle in ('draft','shooting','production','delivered')),
 version bigint not null default 1 check(version>0),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 check((lifecycle='archived')=(previous_lifecycle is not null))
);
create index event_projects_list_idx on public.event_projects(created_at desc,id desc);
create index event_projects_booking_idx on public.event_projects(booking_id);
create index event_projects_customer_idx on public.event_projects(customer_id);
create table public.event_ceremonies (
 id uuid primary key default gen_random_uuid(),
 event_id uuid not null references public.event_projects(id),
 name text not null check(char_length(btrim(name)) between 1 and 120),
 starts_at timestamptz, unique(event_id,id)
);
create table public.event_media_assets (
 id uuid primary key default gen_random_uuid(),
 event_id uuid not null references public.event_projects(id),
 ceremony_id uuid,
 sha256 text not null check(sha256 ~ '^[a-f0-9]{64}$'),
 bytes bigint not null check(bytes>0),
 filename text not null check(char_length(filename) between 1 and 255),
 mime text not null,
 created_at timestamptz not null default now(),
 unique(event_id,id), unique(event_id,sha256),
 foreign key(event_id,ceremony_id) references public.event_ceremonies(event_id,id)
);
create index event_media_assets_list_idx on public.event_media_assets(event_id,created_at,id);
create table public.event_asset_locations (
 id uuid primary key default gen_random_uuid(),
 event_id uuid not null,
 asset_id uuid not null,
 provider text not null check(provider in ('drive','r2','local')),
 object_id text not null,
 verified_at timestamptz,
 availability text not null default 'pending' check(availability in ('pending','verified','missing')),
 unique(event_id,asset_id,provider,object_id),
 foreign key(event_id,asset_id) references public.event_media_assets(event_id,id)
);
create table public.event_media_derivatives (
 id uuid primary key default gen_random_uuid(),
 event_id uuid not null, asset_id uuid not null,
 kind text not null check(kind in ('thumbnail','mobile','delivery_original','video_proxy')),
 recipe_version text not null,
 private_object_key text not null unique,
 bytes bigint not null check(bytes>0),
 expires_at timestamptz,
 unique(event_id,asset_id,kind,recipe_version),
 foreign key(event_id,asset_id) references public.event_media_assets(event_id,id)
);
create table public.event_collections (
 id uuid primary key default gen_random_uuid(),
 event_id uuid not null references public.event_projects(id),
 name text not null check(char_length(btrim(name)) between 1 and 120),
 created_at timestamptz not null default now(), unique(event_id,id)
);
create table public.event_collection_assets (
 event_id uuid not null, collection_id uuid not null, asset_id uuid not null,
 primary key(collection_id,asset_id),
 foreign key(event_id,collection_id) references public.event_collections(event_id,id),
 foreign key(event_id,asset_id) references public.event_media_assets(event_id,id)
);
create index event_collection_assets_asset_idx on public.event_collection_assets(asset_id);
-- Job records are a foundation, not a functioning worker. No biometric job kinds.
create table public.event_processing_jobs (
 id uuid primary key default gen_random_uuid(),
 event_id uuid not null, asset_id uuid not null,
 kind text not null check(kind in ('thumbnail','mobile','metadata','quality','duplicate','video_proxy')),
 recipe_version text not null,
 state text not null default 'queued' check(state in ('queued','running','done','failed','cancelled')),
 attempts integer not null default 0 check(attempts>=0),
 available_at timestamptz not null default now(),
 lease_until timestamptz,
 unique(event_id,asset_id,kind,recipe_version),
 foreign key(event_id,asset_id) references public.event_media_assets(event_id,id)
);
create index event_jobs_queue_idx on public.event_processing_jobs(state,available_at);
-- Explicit role grants and RLS. No guest direct-table access. Do not publish tokens here.
do $$
declare t text;
begin
 foreach t in array array['event_projects','event_ceremonies','event_media_assets','event_asset_locations','event_media_derivatives','event_collections','event_collection_assets','event_processing_jobs'] loop
  execute format('alter table public.%I enable row level security',t);
  execute format('revoke all on public.%I from public, anon, authenticated',t);
  execute format('grant select, insert, update on public.%I to authenticated',t);
  execute format('grant select, insert, update on public.%I to service_role',t);
  execute format('create policy studio_admin_only on public.%I for all to authenticated using ((select public.has_role(auth.uid(), ''admin''))) with check ((select public.has_role(auth.uid(), ''admin'')))',t);
 end loop;
end $$;
-- Version updates are database-controlled, even if an authorised client calls REST directly.
create function public.event_project_revision_v2() returns trigger
language plpgsql security invoker set search_path='' as $$
begin
 if new.id is distinct from old.id or new.created_at is distinct from old.created_at then raise exception 'Immutable event identity' using errcode='23514'; end if;
 if old.lifecycle='archived' then
  if new.lifecycle is distinct from old.previous_lifecycle or new.previous_lifecycle is not null then raise exception 'Restore archived project before editing' using errcode='23514'; end if;
  if (new.name,new.notes,new.event_date,new.due_on,new.customer_id,new.booking_id) is distinct from (old.name,old.notes,old.event_date,old.due_on,old.customer_id,old.booking_id) then raise exception 'Restore cannot modify event metadata' using errcode='23514'; end if;
 elsif new.lifecycle='archived' then
  if new.previous_lifecycle is distinct from old.lifecycle then raise exception 'Invalid archive transition' using errcode='23514'; end if;
 elsif new.lifecycle is distinct from old.lifecycle and not ((old.lifecycle='draft' and new.lifecycle in ('shooting','production')) or (old.lifecycle='shooting' and new.lifecycle='production') or (old.lifecycle='production' and new.lifecycle='delivered')) then
  raise exception 'Invalid event lifecycle transition' using errcode='23514';
 end if;
 new.version := old.version+1;
 new.updated_at := now();
 return new;
end $$;
revoke execute on function public.event_project_revision_v2() from public, anon, authenticated;
create trigger event_project_revision_v2 before update on public.event_projects
for each row execute function public.event_project_revision_v2();
-- Validate booking association on creation or association changes. Existing booking updates
-- are not modified by this candidate schema; later reconciliation is required.
create function public.event_project_booking_v2() returns trigger
language plpgsql security invoker set search_path='' as $$
declare booking_customer uuid;
begin
 if new.booking_id is not null then
  select b.customer_id into booking_customer from public.bookings b where b.id=new.booking_id and b.deleted_at is null;
  if not found or new.customer_id is distinct from booking_customer then raise exception 'Booking/customer mismatch' using errcode='23514'; end if;
 end if;
 return new;
end $$;
revoke execute on function public.event_project_booking_v2() from public, anon, authenticated;
create trigger event_project_booking_v2 before insert or update of booking_id,customer_id on public.event_projects
for each row execute function public.event_project_booking_v2();

-- Queue lease protocol. Only the server-side service role may mutate or claim jobs.
alter table public.event_processing_jobs
 add column priority integer not null default 0 check(priority between -10 and 10),
 add column max_attempts integer not null default 3 check(max_attempts between 1 and 10),
 add column lease_token uuid,
 add column result jsonb,
 add column finished_at timestamptz,
 add constraint event_job_lease_consistent check((state='running' and lease_token is not null and lease_until is not null) or (state<>'running' and lease_token is null and lease_until is null));
revoke insert, update on public.event_processing_jobs from authenticated;
create function public.event_claim_job_v2(p_seconds integer default 120)
returns setof public.event_processing_jobs language plpgsql security invoker set search_path='' as $$
begin
 if p_seconds is null or p_seconds not between 30 and 300 then raise exception 'Invalid lease duration'; end if;
 -- Bound cleanup so crashed workers cannot create infinite retries.
 update public.event_processing_jobs set state='failed',lease_token=null,lease_until=null,finished_at=clock_timestamp()
 where id in(select j.id from public.event_processing_jobs j where j.state='running' and j.lease_until<=clock_timestamp() and j.attempts>=j.max_attempts order by j.lease_until limit 50 for update skip locked);
 return query
 with candidate as (
  select j.id from public.event_processing_jobs j
  where j.attempts<j.max_attempts and ((j.state='queued' and j.available_at<=clock_timestamp()) or (j.state='running' and j.lease_until<=clock_timestamp()))
  order by j.priority desc,j.available_at,j.id limit 1 for update skip locked
 )
 update public.event_processing_jobs j set state='running',attempts=j.attempts+1,lease_token=gen_random_uuid(),lease_until=clock_timestamp()+make_interval(secs=>p_seconds)
 from candidate c where j.id=c.id returning j.*;
end $$;
create function public.event_heartbeat_job_v2(p_id uuid,p_token uuid,p_seconds integer default 120)
returns boolean language plpgsql security invoker set search_path='' as $$
begin
 if p_seconds is null or p_seconds not between 30 and 300 then raise exception 'Invalid lease duration'; end if;
 update public.event_processing_jobs set lease_until=clock_timestamp()+make_interval(secs=>p_seconds)
 where id=p_id and state='running' and lease_token=p_token and lease_until>clock_timestamp();
 return found;
end $$;
create function public.event_finish_job_v2(p_id uuid,p_token uuid,p_ok boolean,p_result jsonb default null)
returns boolean language plpgsql security invoker set search_path='' as $$
begin
 if p_ok is null or (p_result is not null and octet_length(p_result::text)>32768) then raise exception 'Invalid job result'; end if;
 update public.event_processing_jobs
 set state=case when p_ok then 'done' when attempts>=max_attempts then 'failed' else 'queued' end,
 lease_token=null,lease_until=null,
 result=p_result,
 available_at=case when not p_ok then clock_timestamp()+make_interval(secs=>least(300,15*attempts)) else available_at end,
 finished_at=case when p_ok or attempts>=max_attempts then clock_timestamp() else null end
 where id=p_id and state='running' and lease_token=p_token and lease_until>clock_timestamp();
 return found;
end $$;
revoke all on function public.event_claim_job_v2(integer), public.event_heartbeat_job_v2(uuid,uuid,integer),public.event_finish_job_v2(uuid,uuid,boolean,jsonb) from public,anon,authenticated;
grant execute on function public.event_claim_job_v2(integer), public.event_heartbeat_job_v2(uuid,uuid,integer),public.event_finish_job_v2(uuid,uuid,boolean,jsonb) to service_role;

-- Source contract docs/private-delivery/schema-rehearsal.sql
alter table public.event_projects
 add column if not exists creation_request_key uuid,
 add column if not exists public_code text not null default replace(gen_random_uuid()::text,'-',''),
 add column if not exists publication_state text not null default 'coming_soon',
 add column if not exists access_policy jsonb not null default '{"method":"organizer_invitation"}',
 add column if not exists expires_at timestamptz,
 add column if not exists downloads_enabled boolean not null default false,
 add column if not exists watermark_recipe jsonb,
 add column if not exists access_version bigint not null default 1,
 add column if not exists published_collection_id uuid,
 add column if not exists original_connection_id uuid,
 add column if not exists archive_folder_state text not null default 'unconfigured';
create unique index if not exists event_creation_key_unique on public.event_projects(creation_request_key);
create unique index if not exists event_public_code_unique on public.event_projects(public_code);
create unique index if not exists event_derivative_identity on public.event_media_derivatives(event_id,asset_id,id);
alter table public.event_media_assets add column if not exists review_state text not null default 'unreviewed';
alter table public.event_media_derivatives add column if not exists mime text not null default 'image/jpeg';
create table if not exists public.storage_connections (
 id uuid primary key default gen_random_uuid(),
 provider text not null check(provider in ('drive','onedrive')),
 account_id text not null, display_name text not null,
 drive_id text, root_id text not null,
 capabilities jsonb not null default '{}',
 encrypted_tokens jsonb not null,
 token_revision bigint not null default 1,
 token_expires_at timestamptz,
 refresh_lease uuid, refresh_lease_until timestamptz,
 status text not null default 'connected' check(status in ('connected','reconnect_required','disabled')),
 throttled_until timestamptz,
 last_checked_at timestamptz, last_success_at timestamptz,
 created_by uuid, created_at timestamptz not null default now(),
 unique(provider,account_id)
);
create table if not exists public.event_storage_roots (
 event_id uuid not null references public.event_projects(id),
 connection_id uuid not null references public.storage_connections(id),
 provider_folder_id text, setup_state text not null default 'pending'
   check(setup_state in ('pending','creating','ready','uncertain','failed')),
 operation_id uuid not null default gen_random_uuid(),
 primary key(event_id,connection_id)
);
create table if not exists public.event_storage_oauth_states (
 state_hash text primary key check(state_hash ~ '^[a-f0-9]{64}$'),
 provider text not null check(provider in ('drive','onedrive')),
 owner_id uuid not null, origin text not null,
 verifier jsonb not null, expires_at timestamptz not null,
 consumed_at timestamptz
);
alter table public.event_asset_locations
 add column if not exists connection_id uuid references public.storage_connections(id),
 add column if not exists derivative_id uuid,
 add column if not exists provider_version text,
 add column if not exists verification_method text;
alter table public.event_asset_locations drop constraint if exists event_asset_locations_provider_check;
alter table public.event_asset_locations add constraint event_asset_locations_provider_check check(provider in ('drive','onedrive','s3','r2','local'));
create unique index if not exists event_project_identity on public.event_projects(id,public_code);
create table if not exists public.guest_sessions (
 id uuid primary key default gen_random_uuid(),
 event_id uuid not null references public.event_projects(id),
 invite_hash text unique not null check(invite_hash ~ '^[a-f0-9]{64}$'),
 session_hash text unique check(session_hash ~ '^[a-f0-9]{64}$'),
 access_version bigint not null,
 expires_at timestamptz not null, redeemed_at timestamptz, revoked_at timestamptz,
 created_by uuid, unique(event_id,id)
);
create table if not exists public.guest_asset_grants (
 event_id uuid not null, session_id uuid not null, asset_id uuid not null,
 primary key(session_id,asset_id),
 foreign key(event_id,session_id) references public.guest_sessions(event_id,id),
 foreign key(event_id,asset_id) references public.event_media_assets(event_id,id)
);
create table if not exists public.event_delivery_audit (
 id uuid primary key default gen_random_uuid(), event_id uuid,
 actor_id uuid, action text not null, detail jsonb not null default '{}',
 created_at timestamptz not null default now()
);
create table if not exists public.event_legacy_mappings (
 legacy_event_id uuid primary key,
 event_id uuid unique not null references public.event_projects(id),
 inventory_sha256 text not null check(inventory_sha256 ~ '^[a-f0-9]{64}$'),
 reconciliation jsonb not null,
 state text not null check(state in ('frozen','reconciled','cutover','rolled_back')),
 created_at timestamptz not null default now()
);
do $$ begin
 if not exists(select 1 from pg_constraint where conname='event_publication_state_check' and conrelid='public.event_projects'::regclass) then
  alter table public.event_projects add constraint event_publication_state_check check(publication_state in ('coming_soon','published','paused','expired'));
  alter table public.event_projects add constraint event_access_version_check check(access_version>0);
  alter table public.event_projects add constraint event_published_collection_fk foreign key(id,published_collection_id) references public.event_collections(event_id,id);
  alter table public.event_projects add constraint event_original_connection_fk foreign key(original_connection_id) references public.storage_connections(id);
  alter table public.event_media_assets add constraint event_asset_review_check check(review_state in ('unreviewed','approved','excluded'));
  alter table public.event_asset_locations add constraint event_location_derivative_fk foreign key(event_id,asset_id,derivative_id) references public.event_media_derivatives(event_id,asset_id,id);
 end if;
end $$;
create or replace function public.event_public_identity_guard_v2() returns trigger
language plpgsql security invoker set search_path='' as $$ begin
 if new.public_code is distinct from old.public_code then raise exception 'Permanent event code is immutable' using errcode='23514'; end if;
 if (new.publication_state,new.downloads_enabled,new.expires_at,new.published_collection_id,new.access_policy)
   is distinct from (old.publication_state,old.downloads_enabled,old.expires_at,old.published_collection_id,old.access_policy) then
  new.access_version := old.access_version+1;
 elsif new.access_version is distinct from old.access_version then
  raise exception 'Access version is controlled by publication changes' using errcode='23514';
 end if;
 return new;
end $$;
drop trigger if exists event_public_identity_guard_v2 on public.event_projects;
create trigger event_public_identity_guard_v2 before update on public.event_projects for each row execute function public.event_public_identity_guard_v2();
revoke all on function public.event_public_identity_guard_v2() from public,anon,authenticated;
-- Service-only secrets and guest authorization tables. Browser roles receive no grants.
do $$ declare name text; begin
 foreach name in array array['storage_connections','event_storage_roots','event_storage_oauth_states','guest_sessions','guest_asset_grants','event_delivery_audit','event_legacy_mappings'] loop
  execute format('alter table public.%I enable row level security',name);
  execute format('revoke all on public.%I from public,anon,authenticated',name);
  execute format('grant select,insert,update,delete on public.%I to service_role',name);
 end loop;
end $$;
-- Admins can see safe connection fields and audit metadata, never encrypted tokens.
grant select(id,provider,account_id,display_name,capabilities,status,last_checked_at,last_success_at) on public.storage_connections to authenticated;
drop policy if exists storage_connection_admin_read on public.storage_connections;
create policy storage_connection_admin_read on public.storage_connections for select to authenticated using(public.has_role(auth.uid(),'admin'));
grant select on public.event_delivery_audit to authenticated;
drop policy if exists delivery_audit_admin_read on public.event_delivery_audit;
create policy delivery_audit_admin_read on public.event_delivery_audit for select to authenticated using(public.has_role(auth.uid(),'admin'));

create or replace function public.event_guest_context_v2(p_hash text,p_code text default null)
returns jsonb language sql stable security invoker set search_path='' as $$
 select jsonb_build_object('session_id',s.id,'event_id',e.id,'public_code',e.public_code,'name',e.name,
   'event_date',e.event_date,'access_version',e.access_version,'collection_id',e.published_collection_id,
   'downloads_enabled',e.downloads_enabled,'expires_at',least(s.expires_at,e.expires_at))
 from public.guest_sessions s join public.event_projects e on e.id=s.event_id
 where s.session_hash=p_hash and s.revoked_at is null and s.redeemed_at is not null
   and s.expires_at>now() and s.access_version=e.access_version
   and e.publication_state='published' and (e.expires_at is null or e.expires_at>now())
   and (p_code is null or p_code=e.public_code)
$$;
create or replace function public.event_guest_matches_v2(p_hash text,p_after uuid default null,p_limit integer default 24,p_version bigint default null)
returns jsonb language plpgsql stable security invoker set search_path='' as $$
declare ctx jsonb; items jsonb;
begin
 if p_limit not between 1 and 49 then raise exception 'Invalid page size'; end if;
 ctx:=public.event_guest_context_v2(p_hash);
 if ctx is null or (p_version is not null and p_version<>(ctx->>'access_version')::bigint) then return null; end if;
 select coalesce(jsonb_agg(to_jsonb(page) order by page.id),'[]'::jsonb) into items from (
  select a.id,a.filename,a.mime,a.bytes from public.event_media_assets a
  join public.guest_asset_grants g on (g.event_id,g.asset_id)=(a.event_id,a.id)
  join public.event_collection_assets m on (m.event_id,m.asset_id)=(a.event_id,a.id)
  where g.session_id=(ctx->>'session_id')::uuid and a.event_id=(ctx->>'event_id')::uuid
    and m.collection_id=(ctx->>'collection_id')::uuid and a.review_state='approved'
    and (p_after is null or a.id>p_after)
  order by a.id limit p_limit
 ) page;
 return jsonb_build_object('context',ctx,'items',items);
end $$;
create or replace function public.event_guest_asset_v2(p_hash text,p_asset uuid,p_variant text)
returns jsonb language plpgsql stable security invoker set search_path='' as $$
declare ctx jsonb; asset jsonb; location jsonb;
begin
 if p_variant not in ('preview','original') then return null; end if;
 ctx:=public.event_guest_context_v2(p_hash);
 if ctx is null or (p_variant='original' and not (ctx->>'downloads_enabled')::boolean) then return null; end if;
 select to_jsonb(a) into asset from public.event_media_assets a
 join public.guest_asset_grants g on (g.event_id,g.asset_id)=(a.event_id,a.id)
 join public.event_collection_assets m on (m.event_id,m.asset_id)=(a.event_id,a.id)
 where a.id=p_asset and a.event_id=(ctx->>'event_id')::uuid and a.review_state='approved'
   and g.session_id=(ctx->>'session_id')::uuid and m.collection_id=(ctx->>'collection_id')::uuid;
 if asset is null then return null; end if;
 select jsonb_build_object('provider',l.provider,'file_id',l.object_id,'connection_id',l.connection_id,
   'provider_version',l.provider_version,'mime',coalesce(d.mime,asset->>'mime'),
   'bytes',coalesce(d.bytes,(asset->>'bytes')::bigint),'verification_method',l.verification_method)
 into location from public.event_asset_locations l
 left join public.event_media_derivatives d on (d.event_id,d.asset_id,d.id)=(l.event_id,l.asset_id,l.derivative_id)
 where l.event_id=(ctx->>'event_id')::uuid and l.asset_id=p_asset
   and l.availability='verified' and l.verified_at is not null and l.verification_method='readback_sha256' and l.connection_id is not null
   and ((p_variant='original' and l.derivative_id is null) or (p_variant='preview' and d.kind in ('thumbnail','mobile')))
 order by case d.kind when 'thumbnail' then 0 else 1 end,l.verified_at desc limit 1;
 if location is null then return null; end if;
 return jsonb_build_object('context',ctx,'asset',asset,'location',location);
end $$;
create or replace function public.event_redeem_invitation_v2(p_code text,p_invite_hash text,p_session_hash text)
returns boolean language plpgsql security invoker set search_path='' as $$
declare s public.guest_sessions; e public.event_projects;
begin
 select * into e from public.event_projects where public_code=p_code and publication_state='published'
   and (expires_at is null or expires_at>now());
 if not found then return false; end if;
 select * into s from public.guest_sessions where invite_hash=p_invite_hash and event_id=e.id
   and access_version=e.access_version and redeemed_at is null and revoked_at is null and expires_at>now() for update;
 if not found then return false; end if;
 update public.guest_sessions set session_hash=p_session_hash,redeemed_at=now(),expires_at=least(expires_at,now()+interval '1 hour') where id=s.id;
 return true;
end $$;
create or replace function public.event_public_info_v2(p_code text) returns jsonb
language sql stable security invoker set search_path='' as $$
 select jsonb_build_object('public_code',public_code,'name',name,'event_date',event_date,
  'publication_state',case when expires_at<=now() then 'expired' else publication_state end)
 from public.event_projects where public_code=p_code
$$;
-- All guest gateway RPCs are server-only. No direct browser reads of guest grants.
revoke all on function public.event_guest_context_v2(text,text),public.event_guest_matches_v2(text,uuid,integer,bigint),public.event_guest_asset_v2(text,uuid,text),public.event_redeem_invitation_v2(text,text,text),public.event_public_info_v2(text) from public,anon,authenticated;
grant execute on function public.event_guest_context_v2(text,text),public.event_guest_matches_v2(text,uuid,integer,bigint),public.event_guest_asset_v2(text,uuid,text),public.event_redeem_invitation_v2(text,text,text),public.event_public_info_v2(text) to service_role;

create or replace function public.event_publish_v2(p_event uuid,p_assets uuid[],p_expires timestamptz,p_downloads boolean)
returns jsonb language plpgsql security definer set search_path='' as $$
declare collection uuid:=gen_random_uuid(); count_ready integer;
begin
 if not public.has_role(auth.uid(),'admin') then raise exception 'Administrator required' using errcode='42501'; end if;
 if array_length(p_assets,1) is null or array_length(p_assets,1)>5000 or p_expires is null or p_downloads is null or p_expires<=now() or p_expires>now()+interval '90 days' then raise exception 'Invalid publication'; end if;
 perform 1 from public.event_projects where id=p_event for update;
 if not found then raise exception 'Event missing'; end if;
 select count(distinct a.id) into count_ready from public.event_media_assets a
 where a.event_id=p_event and a.id=any(p_assets) and a.review_state='approved'
  and exists(select 1 from public.event_asset_locations l where l.event_id=p_event and l.asset_id=a.id and l.derivative_id is null and l.availability='verified' and l.verified_at is not null and l.verification_method='readback_sha256' and l.connection_id is not null)
  and exists(select 1 from public.event_asset_locations l join public.event_media_derivatives d on (d.event_id,d.asset_id,d.id)=(l.event_id,l.asset_id,l.derivative_id)
   where l.event_id=p_event and l.asset_id=a.id and d.kind in ('thumbnail','mobile') and l.availability='verified' and l.verified_at is not null and l.verification_method='readback_sha256' and l.connection_id is not null);
 if count_ready<>cardinality(p_assets) then raise exception 'Approve and verify every selected original and preview first'; end if;
 insert into public.event_collections(id,event_id,name) values(collection,p_event,'Approved publication');
 insert into public.event_collection_assets(event_id,collection_id,asset_id) select p_event,collection,unnest(p_assets);
 update public.event_projects set publication_state='published',published_collection_id=collection,expires_at=p_expires,downloads_enabled=p_downloads where id=p_event;
 insert into public.event_delivery_audit(event_id,actor_id,action,detail) values(p_event,auth.uid(),'publish',jsonb_build_object('collection_id',collection,'asset_count',count_ready));
 return (select jsonb_build_object('public_code',public_code,'access_version',access_version) from public.event_projects where id=p_event);
end $$;
create or replace function public.event_issue_invitation_v2(p_event uuid,p_assets uuid[],p_invite_hash text,p_expires timestamptz)
returns uuid language plpgsql security definer set search_path='' as $$
declare project public.event_projects; sid uuid:=gen_random_uuid(); valid_count integer;
begin
 if not public.has_role(auth.uid(),'admin') then raise exception 'Administrator required' using errcode='42501'; end if;
 select * into project from public.event_projects where id=p_event and publication_state='published' and expires_at>now() for update;
 if not found or p_assets is null or cardinality(p_assets) not between 1 and 5000 or p_expires is null or p_expires<=now() or p_expires>now()+interval '90 days' then raise exception 'Invalid invitation'; end if;
 select count(distinct a.id) into valid_count from public.event_media_assets a join public.event_collection_assets m on (m.event_id,m.asset_id)=(a.event_id,a.id)
 where a.event_id=p_event and a.id=any(p_assets) and a.review_state='approved' and m.collection_id=project.published_collection_id;
 if valid_count<>cardinality(p_assets) then raise exception 'Invitation includes ineligible assets'; end if;
 insert into public.guest_sessions(id,event_id,invite_hash,access_version,expires_at,created_by)
 values(sid,p_event,p_invite_hash,project.access_version,least(p_expires,project.expires_at),auth.uid());
 insert into public.guest_asset_grants(event_id,session_id,asset_id) select p_event,sid,unnest(p_assets);
 insert into public.event_delivery_audit(event_id,actor_id,action,detail) values(p_event,auth.uid(),'issue_invitation',jsonb_build_object('session_id',sid,'asset_count',valid_count));
 return sid;
end $$;
create or replace function public.event_revoke_guest_v2(p_session uuid) returns boolean
language plpgsql security definer set search_path='' as $$
declare event uuid;
begin
 if not public.has_role(auth.uid(),'admin') then raise exception 'Administrator required' using errcode='42501'; end if;
 update public.guest_sessions set revoked_at=now() where id=p_session returning event_id into event;
 if not found then return false; end if;
 insert into public.event_delivery_audit(event_id,actor_id,action,detail) values(event,auth.uid(),'revoke_guest',jsonb_build_object('session_id',p_session));
 return true;
end $$;
revoke all on function public.event_publish_v2(uuid,uuid[],timestamptz,boolean),public.event_issue_invitation_v2(uuid,uuid[],text,timestamptz),public.event_revoke_guest_v2(uuid) from public,anon;
grant execute on function public.event_publish_v2(uuid,uuid[],timestamptz,boolean),public.event_issue_invitation_v2(uuid,uuid[],text,timestamptz),public.event_revoke_guest_v2(uuid) to authenticated;

create or replace function public.event_claim_refresh_v2(p_connection uuid,p_revision bigint)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare lease uuid:=gen_random_uuid(); conn public.storage_connections;
begin
 update public.storage_connections set refresh_lease=lease,refresh_lease_until=now()+interval '60 seconds'
 where id=p_connection and token_revision=p_revision and status='connected'
  and (refresh_lease_until is null or refresh_lease_until<=now()) returning * into conn;
 if not found then return null; end if;
 return to_jsonb(conn);
end $$;
create or replace function public.event_finish_refresh_v2(p_connection uuid,p_lease uuid,p_revision bigint,p_tokens jsonb,p_expires timestamptz)
returns boolean language plpgsql security invoker set search_path='' as $$
begin
 update public.storage_connections set encrypted_tokens=p_tokens,token_expires_at=p_expires,token_revision=token_revision+1,refresh_lease=null,refresh_lease_until=null,last_success_at=now()
 where id=p_connection and refresh_lease=p_lease and token_revision=p_revision and refresh_lease_until>now();
 return found;
end $$;
create or replace function public.event_consume_oauth_v2(p_hash text,p_provider text,p_origin text)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare state public.event_storage_oauth_states;
begin
 update public.event_storage_oauth_states set consumed_at=now()
 where state_hash=p_hash and provider=p_provider and origin=p_origin and expires_at>now() and consumed_at is null returning * into state;
 if not found then return null; end if;
 return to_jsonb(state);
end $$;
create or replace function public.event_start_oauth_v2(p_hash text,p_provider text,p_origin text,p_verifier jsonb)
returns boolean language plpgsql security definer set search_path='' as $$
begin
 if not public.has_role(auth.uid(),'admin') then raise exception 'Administrator required' using errcode='42501'; end if;
 insert into public.event_storage_oauth_states(state_hash,provider,owner_id,origin,verifier,expires_at)
 values(p_hash,p_provider,auth.uid(),p_origin,p_verifier,now()+interval '10 minutes');
 return true;
end $$;
revoke all on function public.event_start_oauth_v2(text,text,text,jsonb) from public,anon;
grant execute on function public.event_start_oauth_v2(text,text,text,jsonb) to authenticated;
revoke all on function public.event_claim_refresh_v2(uuid,bigint),public.event_finish_refresh_v2(uuid,uuid,bigint,jsonb,timestamptz),public.event_consume_oauth_v2(text,text,text) from public,anon,authenticated;
grant execute on function public.event_claim_refresh_v2(uuid,bigint),public.event_finish_refresh_v2(uuid,uuid,bigint,jsonb,timestamptz),public.event_consume_oauth_v2(text,text,text) to service_role;

create or replace function public.event_create_project_v2(p_name text,p_date date,p_request uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare project public.event_projects;
begin
 if not public.has_role(auth.uid(),'admin') then raise exception 'Administrator required' using errcode='42501'; end if;
 if p_request is null or p_name is null or length(trim(p_name)) not between 1 and 120 then raise exception 'Invalid event'; end if;
 insert into public.event_projects(name,event_date,creation_request_key) values(p_name,p_date,p_request)
 on conflict(creation_request_key) do nothing;
 select * into project from public.event_projects where creation_request_key=p_request;
 if project.name is distinct from p_name or project.event_date is distinct from p_date then raise exception 'Request reference already used' using errcode='23505'; end if;
 return jsonb_build_object('id',project.id,'name',project.name,'event_date',project.event_date,'public_code',project.public_code,'publication_state',project.publication_state,'version',project.version);
end $$;
revoke all on function public.event_create_project_v2(text,date,uuid) from public,anon;
grant execute on function public.event_create_project_v2(text,date,uuid) to authenticated;

create table if not exists public.upload_sessions (
 id uuid primary key, event_id uuid not null references public.event_projects(id),
 connection_id uuid not null references public.storage_connections(id),
 expected_sha256 text not null check(expected_sha256 ~ '^[a-f0-9]{64}$'),
 expected_bytes bigint not null check(expected_bytes between 1 and 10485760),
 filename text not null, mime text not null, created_by uuid,
 preview_sha256 text not null check(preview_sha256 ~ '^[a-f0-9]{64}$'),
 preview_bytes bigint not null check(preview_bytes between 1 and 307200),
 preview_mime text not null default 'image/jpeg' check(preview_mime in ('image/jpeg','image/webp')),
 state text not null default 'prepared' check(state in ('prepared','transferring','verified','committed','failed')),
 provider_state jsonb, lease_token uuid, lease_until timestamptz,
 canonical_asset_id uuid,
 expires_at timestamptz not null default now()+interval '24 hours',
 created_at timestamptz not null default now(),
 foreign key(event_id,canonical_asset_id) references public.event_media_assets(event_id,id)
);
alter table public.upload_sessions enable row level security;
revoke all on public.upload_sessions from public,anon,authenticated;
grant all on public.upload_sessions to service_role;
create or replace function public.event_select_storage_v2(p_event uuid,p_connection uuid)
returns boolean language plpgsql security definer set search_path='' as $$ begin
 if not public.has_role(auth.uid(),'admin') then raise exception 'Administrator required' using errcode='42501'; end if;
 if not exists(select 1 from public.storage_connections where id=p_connection and status='connected') then raise exception 'Connection unavailable'; end if;
 update public.event_projects set original_connection_id=p_connection,archive_folder_state='pending' where id=p_event;
 if not found then return false; end if;
 insert into public.event_storage_roots(event_id,connection_id) values(p_event,p_connection) on conflict do nothing;
 insert into public.event_delivery_audit(event_id,actor_id,action,detail) values(p_event,auth.uid(),'select_storage',jsonb_build_object('connection_id',p_connection));
 return true;
end $$;
revoke all on function public.event_select_storage_v2(uuid,uuid) from public,anon;
grant execute on function public.event_select_storage_v2(uuid,uuid) to authenticated;

create or replace function public.event_commit_processed_asset_v2(p_session uuid,p_original jsonb,p_preview jsonb,p_lease uuid default null)
returns uuid language plpgsql security invoker set search_path='' as $$
declare upload public.upload_sessions; asset uuid; derivative uuid:=gen_random_uuid(); selected_provider text;
begin
 select * into upload from public.upload_sessions where id=p_session and expires_at>now() and lease_token=p_lease and lease_until>now() for update;
 if not found then raise exception 'Upload expired'; end if;
 if upload.state='committed' then return upload.canonical_asset_id; end if;
 if upload.state<>'verified' then raise exception 'Verify provider bytes before cataloguing'; end if;
 select c.provider into selected_provider from public.storage_connections c where c.id=upload.connection_id and status='connected';
 if selected_provider is null or p_original->>'file_id' is null or p_preview->>'file_id' is null or (p_preview->>'bytes')::bigint is distinct from upload.preview_bytes or (p_original->>'bytes')::bigint is distinct from upload.expected_bytes then raise exception 'Storage verification mismatch'; end if;
 insert into public.event_media_assets(id,event_id,sha256,bytes,filename,mime)
 values(p_session,upload.event_id,upload.expected_sha256,upload.expected_bytes,upload.filename,upload.mime)
 on conflict(event_id,sha256) do nothing;
 select id into asset from public.event_media_assets where event_id=upload.event_id and sha256=upload.expected_sha256;
 insert into public.event_media_derivatives(id,event_id,asset_id,kind,recipe_version,private_object_key,bytes,mime)
 values(derivative,upload.event_id,asset,'thumbnail','guest-preview-v1:'||upload.preview_mime||':'||upload.preview_sha256,selected_provider||':'||upload.connection_id||':'||(p_preview->>'file_id'),(p_preview->>'bytes')::bigint,upload.preview_mime)
 on conflict(event_id,asset_id,kind,recipe_version) do update set bytes=excluded.bytes returning id into derivative;
 insert into public.event_asset_locations(event_id,asset_id,provider,object_id,connection_id,provider_version,verified_at,verification_method,availability)
 values(upload.event_id,asset,selected_provider,p_original->>'file_id',upload.connection_id,p_original->>'version',now(),'readback_sha256','verified')
 on conflict(event_id,asset_id,provider,object_id) do update set verified_at=excluded.verified_at;
 insert into public.event_asset_locations(event_id,asset_id,provider,object_id,connection_id,derivative_id,provider_version,verified_at,verification_method,availability)
 values(upload.event_id,asset,selected_provider,p_preview->>'file_id',upload.connection_id,derivative,p_preview->>'version',now(),'readback_sha256','verified')
 on conflict(event_id,asset_id,provider,object_id) do update set verified_at=excluded.verified_at;
 update public.upload_sessions set state='committed',canonical_asset_id=asset,provider_state=null,lease_token=null,lease_until=null where id=p_session;
 insert into public.event_delivery_audit(event_id,actor_id,action,detail) values(upload.event_id,upload.created_by,'processed_asset',jsonb_build_object('asset_id',asset,'connection_id',upload.connection_id));
 return asset;
end $$;
revoke all on function public.event_commit_processed_asset_v2(uuid,jsonb,jsonb,uuid) from public,anon,authenticated;
grant execute on function public.event_commit_processed_asset_v2(uuid,jsonb,jsonb,uuid) to service_role;

create or replace function public.event_claim_upload_v2(p_id uuid) returns uuid
language plpgsql security invoker set search_path='' as $$
declare token uuid:=gen_random_uuid();
begin
 update public.upload_sessions set lease_token=token,lease_until=now()+interval '5 minutes'
 where id=p_id and state<>'committed' and expires_at>now() and (lease_until is null or lease_until<=now());
 if not found then return null; end if;
 return token;
end $$;
create or replace function public.event_release_upload_v2(p_id uuid,p_token uuid) returns boolean
language plpgsql security invoker set search_path='' as $$ begin
 update public.upload_sessions set lease_token=null,lease_until=null where id=p_id and lease_token=p_token;
 return found;
end $$;
revoke all on function public.event_claim_upload_v2(uuid),public.event_release_upload_v2(uuid,uuid) from public,anon,authenticated;
grant execute on function public.event_claim_upload_v2(uuid),public.event_release_upload_v2(uuid,uuid) to service_role;
-- Action RPCs keep each administrator change and its audit record atomic.
create or replace function public.event_prepare_upload_v2(p_id uuid,p_event uuid,p_connection uuid,p_hash text,p_bytes bigint,p_filename text,p_mime text,p_preview_hash text,p_preview_bytes bigint,p_preview_mime text default 'image/jpeg')
returns boolean language plpgsql security definer set search_path='' as $$
declare upload public.upload_sessions;
begin
 if not public.has_role(auth.uid(),'admin') then raise exception 'Administrator required' using errcode='42501'; end if;
 if not exists(select 1 from public.event_projects where id=p_event and original_connection_id=p_connection and archive_folder_state='ready') then raise exception 'Storage setup is not ready'; end if;
 if p_id is null or p_filename is null or length(p_filename) not between 1 and 255 or p_mime not in ('image/jpeg','image/png','image/webp') then raise exception 'Invalid upload'; end if;
 insert into public.upload_sessions(id,event_id,connection_id,expected_sha256,expected_bytes,filename,mime,created_by,preview_sha256,preview_bytes,preview_mime)
 values(p_id,p_event,p_connection,p_hash,p_bytes,p_filename,p_mime,auth.uid(),p_preview_hash,p_preview_bytes,p_preview_mime) on conflict(id) do nothing;
 select * into upload from public.upload_sessions where id=p_id;
 if (upload.event_id,upload.connection_id,upload.expected_sha256,upload.expected_bytes,upload.mime,upload.preview_sha256,upload.preview_bytes,upload.preview_mime) is distinct from (p_event,p_connection,p_hash,p_bytes,p_mime,p_preview_hash,p_preview_bytes,p_preview_mime) then raise exception 'Request reference already used' using errcode='23505'; end if;
 return true;
end $$;
create or replace function public.event_review_assets_v2(p_event uuid,p_assets uuid[],p_state text)
returns integer language plpgsql security definer set search_path='' as $$
declare changed integer;
begin
 if not public.has_role(auth.uid(),'admin') then raise exception 'Administrator required' using errcode='42501'; end if;
 if p_assets is null or cardinality(p_assets) not between 1 and 5000 or p_state not in ('approved','excluded') then raise exception 'Invalid review'; end if;
 update public.event_media_assets set review_state=p_state where event_id=p_event and id=any(p_assets);
 get diagnostics changed=row_count;
 if changed<>cardinality(p_assets) then raise exception 'Review includes missing or repeated assets'; end if;
 insert into public.event_delivery_audit(event_id,actor_id,action,detail) values(p_event,auth.uid(),'review',jsonb_build_object('state',p_state,'asset_ids',to_jsonb(p_assets)));
 return changed;
end $$;
create or replace function public.event_set_publication_v2(p_event uuid,p_version bigint,p_state text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare project public.event_projects;
begin
 if not public.has_role(auth.uid(),'admin') then raise exception 'Administrator required' using errcode='42501'; end if;
 if p_state not in ('coming_soon','paused','expired') then raise exception 'Invalid publication state'; end if;
 update public.event_projects set publication_state=p_state where id=p_event and version=p_version returning * into project;
 if not found then raise exception 'Event changed' using errcode='40001'; end if;
 insert into public.event_delivery_audit(event_id,actor_id,action,detail) values(p_event,auth.uid(),'publication_state',jsonb_build_object('state',p_state));
 return jsonb_build_object('id',project.id,'public_code',project.public_code,'publication_state',project.publication_state,'version',project.version);
end $$;
revoke all on function public.event_prepare_upload_v2(uuid,uuid,uuid,text,bigint,text,text,text,bigint,text),public.event_review_assets_v2(uuid,uuid[],text),public.event_set_publication_v2(uuid,bigint,text) from public,anon;
grant execute on function public.event_prepare_upload_v2(uuid,uuid,uuid,text,bigint,text,text,text,bigint,text),public.event_review_assets_v2(uuid,uuid[],text),public.event_set_publication_v2(uuid,bigint,text) to authenticated;
create or replace function public.event_throttle_connection_v2(p_connection uuid,p_seconds bigint)
returns boolean language plpgsql security invoker set search_path='' as $$ begin
 if p_seconds is null or p_seconds<1 then raise exception 'Invalid cooldown'; end if;
 update public.storage_connections set throttled_until=greatest(coalesce(throttled_until,now()),now()+p_seconds*interval '1 second') where id=p_connection;
 return found;
end $$;
revoke all on function public.event_throttle_connection_v2(uuid,bigint) from public,anon,authenticated;
grant execute on function public.event_throttle_connection_v2(uuid,bigint) to service_role;
commit;
