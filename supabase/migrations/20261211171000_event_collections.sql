-- Additive normalized collections, private correction and stable event lifecycle.
begin;
alter table public.event_projects add column if not exists archived_at timestamptz;
alter table public.event_collections
 add column if not exists customer_id uuid references public.customers(id) on delete restrict,
 add column if not exists public_id text not null default replace(gen_random_uuid()::text,'-',''),
 add column if not exists creation_request_key uuid,
 add column if not exists version bigint not null default 1 check(version>0);
create unique index if not exists event_collection_public_id on public.event_collections(public_id);
create unique index if not exists event_collection_creation_key on public.event_collections(creation_request_key) where creation_request_key is not null;
create index if not exists event_collections_event_page on public.event_collections(event_id,id);
create index if not exists event_collections_customer on public.event_collections(customer_id) where customer_id is not null;
create index if not exists event_collection_assets_forward on public.event_collection_assets(event_id,collection_id,asset_id);
create index if not exists event_collection_assets_reverse on public.event_collection_assets(event_id,asset_id,collection_id);
create index if not exists event_guest_grants_reverse on public.guest_asset_grants(event_id,asset_id,session_id);
alter table public.event_collection_assets
 add column if not exists approval_source text not null default 'legacy' check(approval_source in ('legacy','manual','publication')),
 add column if not exists approved_by uuid references auth.users(id) on delete set null,
 add column if not exists approved_at timestamptz;
alter table public.event_collection_assets alter column approval_source set default 'publication';
alter table public.event_collection_assets alter column approved_by set default auth.uid();
alter table public.event_collection_assets alter column approved_at set default now();
create or replace function public.event_asset_identity_v3() returns trigger
language plpgsql security invoker set search_path='' as $$
begin
 if (new.id,new.event_id,new.sha256,new.bytes,new.mime,new.created_at)
  is distinct from (old.id,old.event_id,old.sha256,old.bytes,old.mime,old.created_at)
 then raise exception 'Photo identity is immutable' using errcode='23514'; end if;
 return new;
end $$;
revoke all on function public.event_asset_identity_v3() from public,anon,authenticated;
drop trigger if exists event_asset_identity_v3 on public.event_media_assets;
create trigger event_asset_identity_v3 before update on public.event_media_assets for each row execute function public.event_asset_identity_v3();
create or replace function public.event_association_identity_v3() returns trigger
language plpgsql security invoker set search_path='' as $$
begin
 if (new.event_id,new.collection_id,new.asset_id) is distinct from (old.event_id,old.collection_id,old.asset_id)
 then raise exception 'Remove and add associations to correct membership' using errcode='23514'; end if;
 return new;
end $$;
revoke all on function public.event_association_identity_v3() from public,anon,authenticated;
drop trigger if exists event_association_identity_v3 on public.event_collection_assets;
create trigger event_association_identity_v3 before update on public.event_collection_assets for each row execute function public.event_association_identity_v3();
alter table public.guest_sessions add column if not exists source_collection_id uuid;
do $$ begin
 if not exists(select 1 from pg_constraint where conrelid='public.guest_sessions'::regclass and conname='guest_source_collection_event_fk') then
  alter table public.guest_sessions add constraint guest_source_collection_event_fk foreign key(event_id,source_collection_id) references public.event_collections(event_id,id);
 end if;
end $$;
create index if not exists event_guest_session_collection on public.guest_sessions(event_id,source_collection_id,id) where source_collection_id is not null;
grant delete on public.event_collection_assets to service_role;
create or replace function public.event_association_revoke_v3() returns trigger
language plpgsql security invoker set search_path='' as $$
declare revoked integer;
begin
 delete from public.guest_asset_grants g using public.guest_sessions s
 where g.event_id=old.event_id and g.asset_id=old.asset_id and (g.event_id,g.session_id)=(s.event_id,s.id)
  and (s.source_collection_id=old.collection_id or exists(select 1 from public.event_projects e where e.id=old.event_id and e.published_collection_id=old.collection_id));
 get diagnostics revoked=row_count;
 if auth.uid() is null then
  insert into public.event_delivery_audit(event_id,actor_id,action,detail)
  values(old.event_id,null,'privileged_association_remove',jsonb_build_object('collection_id',old.collection_id,'asset_id',old.asset_id,'revoked_grants',revoked));
 end if;
 return old;
end $$;
revoke all on function public.event_association_revoke_v3() from public,anon,authenticated;
drop trigger if exists event_association_revoke_v3 on public.event_collection_assets;
create trigger event_association_revoke_v3 after delete on public.event_collection_assets for each row execute function public.event_association_revoke_v3();
revoke insert,update,delete on public.event_collections,public.event_collection_assets from authenticated;
create or replace function public.event_collection_revision_v3() returns trigger
language plpgsql security invoker set search_path='' as $$
begin
 if (new.id,new.event_id,new.public_id,new.creation_request_key,new.created_at)
  is distinct from (old.id,old.event_id,old.public_id,old.creation_request_key,old.created_at)
 then raise exception 'Collection identity is immutable' using errcode='23514'; end if;
 new.version:=old.version+1;
 return new;
end $$;
revoke all on function public.event_collection_revision_v3() from public,anon,authenticated;
drop trigger if exists event_collection_revision_v3 on public.event_collections;
create trigger event_collection_revision_v3 before update on public.event_collections for each row execute function public.event_collection_revision_v3();
create or replace function public.event_archive_privacy_v3() returns trigger
language plpgsql security invoker set search_path='' as $$
begin
 if new.lifecycle='archived' then
  new.publication_state:='paused';
  new.archived_at:=case when old.lifecycle is distinct from new.lifecycle then clock_timestamp() else old.archived_at end;
 else new.archived_at:=null; end if;
 return new;
end $$;
revoke all on function public.event_archive_privacy_v3() from public,anon,authenticated;
drop trigger if exists event_00_archive_guard_v3 on public.event_projects;
create trigger event_00_archive_guard_v3 before update on public.event_projects for each row execute function public.event_archive_privacy_v3();
create or replace function public.event_create_project_v3(p_name text,p_date date,p_request uuid,p_customer uuid default null,p_booking uuid default null,p_due date default null,p_notes text default '')
returns jsonb language plpgsql security definer set search_path='' as $$
declare project public.event_projects; created integer;
begin
 if not public.has_role(auth.uid(),'admin') then raise exception 'Administrator required' using errcode='42501'; end if;
 if p_request is null or p_name is null or char_length(btrim(p_name)) not between 1 and 120 or p_notes is null or char_length(p_notes)>4000 then raise exception 'Invalid event'; end if;
 if p_customer is not null and not exists(select 1 from public.customers where id=p_customer and deleted_at is null) then raise exception 'Customer unavailable' using errcode='23514'; end if;
 insert into public.event_projects(name,event_date,due_on,customer_id,booking_id,notes,creation_request_key)
 values(btrim(p_name),p_date,p_due,p_customer,p_booking,p_notes,p_request) on conflict(creation_request_key) do nothing;
 get diagnostics created=row_count;
 select * into project from public.event_projects where creation_request_key=p_request;
 if (project.name,project.event_date,project.due_on,project.customer_id,project.booking_id,project.notes) is distinct from (btrim(p_name),p_date,p_due,p_customer,p_booking,p_notes) then raise exception 'Creation reference already used' using errcode='23505'; end if;
 if created=1 then insert into public.event_delivery_audit(event_id,actor_id,action,detail) values(project.id,auth.uid(),'create_project',jsonb_build_object('customer_id',p_customer,'booking_id',p_booking)); end if;
 return jsonb_build_object('id',project.id,'name',project.name,'event_date',project.event_date,'due_on',project.due_on,'customer_id',project.customer_id,'booking_id',project.booking_id,'public_code',project.public_code,'publication_state',project.publication_state,'version',project.version);
end $$;
revoke all on function public.event_create_project_v3(text,date,uuid,uuid,uuid,date,text) from public,anon;
grant execute on function public.event_create_project_v3(text,date,uuid,uuid,uuid,date,text) to authenticated;
create or replace function public.event_create_collection_v3(p_event uuid,p_name text,p_customer uuid default null,p_request uuid default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare collection public.event_collections;
begin
 if not public.has_role(auth.uid(),'admin') then raise exception 'Administrator required' using errcode='42501'; end if;
 if p_request is null or p_name is null or char_length(btrim(p_name)) not between 1 and 120 then raise exception 'Invalid collection'; end if;
 perform 1 from public.event_projects where id=p_event and lifecycle<>'archived' for update;
 if not found then raise exception 'Event unavailable' using errcode='23514'; end if;
 if p_customer is not null and not exists(select 1 from public.customers where id=p_customer and deleted_at is null) then raise exception 'Customer unavailable' using errcode='23514'; end if;
 insert into public.event_collections(event_id,name,customer_id,creation_request_key)
 values(p_event,btrim(p_name),p_customer,p_request) on conflict do nothing;
 select * into collection from public.event_collections where creation_request_key=p_request;
 if not found or (collection.event_id,collection.name,collection.customer_id) is distinct from (p_event,btrim(p_name),p_customer) then raise exception 'Creation reference already used' using errcode='23505'; end if;
 return jsonb_build_object('id',collection.id,'event_id',collection.event_id,'name',collection.name,'customer_id',collection.customer_id,'public_id',collection.public_id,'version',collection.version);
end $$;
create or replace function public.event_set_collection_assets_v3(p_event uuid,p_collection uuid,p_assets uuid[],p_action text,p_approved boolean,p_version bigint)
returns jsonb language plpgsql security definer set search_path='' as $$
declare collection public.event_collections; project public.event_projects; changed integer; valid integer; revoked integer:=0;
begin
 if not public.has_role(auth.uid(),'admin') then raise exception 'Administrator required' using errcode='42501'; end if;
 if p_assets is null or cardinality(p_assets) not between 1 and 500 or p_action is null or p_action not in ('add','remove') or p_version is null or p_version<1 then raise exception 'Invalid association batch'; end if;
 if p_action='add' and p_approved is not true then raise exception 'Manual approval required' using errcode='42501'; end if;
 select * into project from public.event_projects where id=p_event for update;
 if not found or (project.lifecycle='archived' and p_action='add') then raise exception 'Event unavailable' using errcode='23514'; end if;
 select * into collection from public.event_collections where event_id=p_event and id=p_collection for update;
 if not found then raise exception 'Collection outside event' using errcode='23514'; end if;
 if collection.version<>p_version then raise exception 'Collection changed' using errcode='40001'; end if;
 select count(distinct a.id) into valid from public.event_media_assets a where a.event_id=p_event and a.id=any(p_assets);
 if valid<>cardinality(p_assets) then raise exception 'Association includes foreign, missing or repeated photos' using errcode='23514'; end if;
 if p_action='add' then
  if exists(select 1 from public.event_media_assets a where a.event_id=p_event and a.id=any(p_assets) and a.review_state<>'approved') then raise exception 'Approve photographs before assigning' using errcode='23514'; end if;
  insert into public.event_collection_assets(event_id,collection_id,asset_id,approval_source,approved_by,approved_at)
   select p_event,p_collection,unnest(p_assets),'manual',auth.uid(),now() on conflict do nothing;
  get diagnostics changed=row_count;
 else
  select count(*) into revoked from public.guest_asset_grants g join public.guest_sessions s on (s.event_id,s.id)=(g.event_id,g.session_id)
  where g.event_id=p_event and g.asset_id=any(p_assets) and (s.source_collection_id=p_collection or project.published_collection_id=p_collection);
  delete from public.event_collection_assets where event_id=p_event and collection_id=p_collection and asset_id=any(p_assets);
  get diagnostics changed=row_count;
 end if;
 if changed>0 then update public.event_collections set name=name where id=p_collection returning * into collection; end if;
 insert into public.event_delivery_audit(event_id,actor_id,action,detail)
 values(p_event,auth.uid(),'collection_'||p_action,jsonb_build_object('collection_id',p_collection,'changed',changed,'revoked_grants',revoked,'version',collection.version,'approval','manual'));
 return jsonb_build_object('changed',changed,'version',collection.version,'revokedGrants',revoked);
end $$;
create or replace function public.event_collections_page_v3(p_event uuid,p_after uuid default null,p_limit integer default 24)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare items jsonb; more boolean; last_id uuid;
begin
 if not public.has_role(auth.uid(),'admin') then raise exception 'Administrator required' using errcode='42501'; end if;
 if p_limit is null or p_limit not between 1 and 48 then raise exception 'Invalid page size'; end if;
 if not exists(select 1 from public.event_projects where id=p_event) then raise exception 'Event unavailable'; end if;
 select coalesce(jsonb_agg(to_jsonb(q) order by q.id),'[]'::jsonb) into items from (
  select id,event_id,name,customer_id,public_id,version from public.event_collections
  where event_id=p_event and (p_after is null or id>p_after) order by id limit p_limit+1
 ) q;
 more:=jsonb_array_length(items)>p_limit;
 if more then items:=items-p_limit; end if;
 last_id:=(items->-1->>'id')::uuid;
 return jsonb_build_object('items',items,'cursor',case when more then last_id else null end);
end $$;
create or replace function public.event_collection_page_v3(p_event uuid,p_collection uuid,p_after uuid default null,p_limit integer default 24)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare collection public.event_collections; items jsonb; more boolean; last_id uuid;
begin
 if not public.has_role(auth.uid(),'admin') then raise exception 'Administrator required' using errcode='42501'; end if;
 if p_limit is null or p_limit not between 1 and 48 then raise exception 'Invalid page size'; end if;
 select * into collection from public.event_collections where event_id=p_event and id=p_collection;
 if not found then raise exception 'Collection outside event' using errcode='23514'; end if;
 select coalesce(jsonb_agg(to_jsonb(q) order by q.id),'[]'::jsonb) into items from (
  select a.id,a.filename,a.bytes,a.mime,a.review_state
  from public.event_collection_assets m join public.event_media_assets a on (a.event_id,a.id)=(m.event_id,m.asset_id)
  where m.event_id=p_event and m.collection_id=p_collection and (p_after is null or m.asset_id>p_after)
  order by m.asset_id limit p_limit+1
 ) q;
 more:=jsonb_array_length(items)>p_limit;
 if more then items:=items-p_limit; end if;
 last_id:=(items->-1->>'id')::uuid;
 return jsonb_build_object('collection',jsonb_build_object('id',collection.id,'event_id',collection.event_id,'name',collection.name,'customer_id',collection.customer_id,'public_id',collection.public_id,'version',collection.version),'items',items,'cursor',case when more then last_id else null end);
end $$;
create or replace function public.event_asset_collections_v3(p_event uuid,p_asset uuid,p_after uuid default null,p_limit integer default 24)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare items jsonb; more boolean; last_id uuid;
begin
 if not public.has_role(auth.uid(),'admin') then raise exception 'Administrator required' using errcode='42501'; end if;
 if p_limit is null or p_limit not between 1 and 48 then raise exception 'Invalid page size'; end if;
 if not exists(select 1 from public.event_media_assets where event_id=p_event and id=p_asset) then raise exception 'Photo outside event' using errcode='23514'; end if;
 select coalesce(jsonb_agg(to_jsonb(q) order by q.id),'[]'::jsonb) into items from (
  select c.id,c.event_id,c.name,c.customer_id,c.public_id,c.version
  from public.event_collection_assets m join public.event_collections c on (c.event_id,c.id)=(m.event_id,m.collection_id)
  where m.event_id=p_event and m.asset_id=p_asset and (p_after is null or m.collection_id>p_after)
  order by m.collection_id limit p_limit+1
 ) q;
 more:=jsonb_array_length(items)>p_limit;
 if more then items:=items-p_limit; end if;
 last_id:=(items->-1->>'id')::uuid;
 return jsonb_build_object('items',items,'cursor',case when more then last_id else null end);
end $$;
revoke all on function public.event_create_collection_v3(uuid,text,uuid,uuid),public.event_set_collection_assets_v3(uuid,uuid,uuid[],text,boolean,bigint),public.event_collections_page_v3(uuid,uuid,integer),public.event_collection_page_v3(uuid,uuid,uuid,integer),public.event_asset_collections_v3(uuid,uuid,uuid,integer) from public,anon;
grant execute on function public.event_create_collection_v3(uuid,text,uuid,uuid),public.event_set_collection_assets_v3(uuid,uuid,uuid[],text,boolean,bigint),public.event_collections_page_v3(uuid,uuid,integer),public.event_collection_page_v3(uuid,uuid,uuid,integer),public.event_asset_collections_v3(uuid,uuid,uuid,integer) to authenticated;
create or replace function public.event_collection_ready_v3(p_event uuid,p_collection uuid)
returns boolean language sql stable security invoker set search_path='' as $$
 select count(*)>0 and coalesce(bool_and(a.review_state='approved' and coalesce(to_jsonb(a)->>'ingestion_state','ready')='ready'
  and exists(select 1 from public.event_asset_locations l where l.event_id=a.event_id and l.asset_id=a.id and l.derivative_id is null and l.availability='verified' and l.verified_at is not null and l.verification_method='readback_sha256' and l.connection_id is not null)
  and exists(select 1 from public.event_asset_locations l join public.event_media_derivatives d on (d.event_id,d.asset_id,d.id)=(l.event_id,l.asset_id,l.derivative_id) where l.event_id=a.event_id and l.asset_id=a.id and d.kind in ('thumbnail','mobile') and l.availability='verified' and l.verified_at is not null and l.verification_method='readback_sha256' and l.connection_id is not null)),false)
 from public.event_collection_assets m join public.event_media_assets a on (a.event_id,a.id)=(m.event_id,m.asset_id)
 where m.event_id=p_event and m.collection_id=p_collection
$$;
revoke all on function public.event_collection_ready_v3(uuid,uuid) from public,anon,authenticated;
create or replace function public.event_publish_collection_v3(p_event uuid,p_collection uuid,p_expires timestamptz,p_downloads boolean)
returns jsonb language plpgsql security definer set search_path='' as $$
declare project public.event_projects;
begin
 if not public.has_role(auth.uid(),'admin') then raise exception 'Administrator required' using errcode='42501'; end if;
 if p_expires is null or p_expires<=now() or p_expires>now()+interval '90 days' or p_downloads is null then raise exception 'Invalid publication expiry'; end if;
 select * into project from public.event_projects where id=p_event and lifecycle<>'archived' for update;
 if not found or not exists(select 1 from public.event_collections where id=p_collection and event_id=p_event) then raise exception 'Collection outside active event' using errcode='23514'; end if;
 if not public.event_collection_ready_v3(p_event,p_collection) then raise exception 'Approve and verify every collection original and preview first' using errcode='23514'; end if;
 update public.event_projects set publication_state='published',published_collection_id=p_collection,expires_at=p_expires,downloads_enabled=p_downloads where id=p_event returning * into project;
 insert into public.event_delivery_audit(event_id,actor_id,action,detail) values(p_event,auth.uid(),'publish_collection',jsonb_build_object('collection_id',p_collection));
 return jsonb_build_object('public_code',project.public_code,'access_version',project.access_version,'collection_id',p_collection);
end $$;
create or replace function public.event_issue_collection_invitation_v3(p_event uuid,p_collection uuid,p_invite_hash text,p_expires timestamptz)
returns uuid language plpgsql security definer set search_path='' as $$
declare project public.event_projects; sid uuid:=gen_random_uuid(); total bigint; valid bigint;
begin
 if not public.has_role(auth.uid(),'admin') then raise exception 'Administrator required' using errcode='42501'; end if;
 if p_invite_hash is null or p_invite_hash!~'^[a-f0-9]{64}$' or p_expires is null or p_expires<=now() or p_expires>now()+interval '90 days' then raise exception 'Invalid invitation'; end if;
 select * into project from public.event_projects where id=p_event and lifecycle<>'archived' and publication_state='published' and expires_at>now() for update;
 if not found or not exists(select 1 from public.event_collections where id=p_collection and event_id=p_event) then raise exception 'Collection outside published event' using errcode='23514'; end if;
 if not public.event_collection_ready_v3(p_event,p_collection) then raise exception 'Collection is not approved and ready' using errcode='23514'; end if;
 select count(*),count(*) filter(where publication.asset_id is not null) into total,valid
 from public.event_collection_assets selected left join public.event_collection_assets publication
 on publication.event_id=selected.event_id and publication.asset_id=selected.asset_id and publication.collection_id=project.published_collection_id
 where selected.event_id=p_event and selected.collection_id=p_collection;
 if total<>valid then raise exception 'Collection contains unpublished photographs' using errcode='23514'; end if;
 insert into public.guest_sessions(id,event_id,invite_hash,access_version,expires_at,created_by,source_collection_id)
 values(sid,p_event,p_invite_hash,project.access_version,least(p_expires,project.expires_at),auth.uid(),p_collection);
 insert into public.guest_asset_grants(event_id,session_id,asset_id)
 select p_event,sid,asset_id from public.event_collection_assets where event_id=p_event and collection_id=p_collection;
 insert into public.event_delivery_audit(event_id,actor_id,action,detail) values(p_event,auth.uid(),'issue_collection_invitation',jsonb_build_object('session_id',sid,'collection_id',p_collection,'asset_count',total));
 return sid;
end $$;
revoke all on function public.event_publish_collection_v3(uuid,uuid,timestamptz,boolean),public.event_issue_collection_invitation_v3(uuid,uuid,text,timestamptz) from public,anon;
grant execute on function public.event_publish_collection_v3(uuid,uuid,timestamptz,boolean),public.event_issue_collection_invitation_v3(uuid,uuid,text,timestamptz) to authenticated;
commit;
