-- Review-only V2 schema candidate. Apply in an isolated database first.
-- Existing public.customers, public.bookings and public.has_role(uuid, app_role) are reused.
begin;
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
commit;
