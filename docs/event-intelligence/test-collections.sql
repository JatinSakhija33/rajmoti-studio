-- Disposable contract checks after actual migrations. Synthetic data is rolled back.
\set ON_ERROR_STOP on
begin;
insert into auth.users(id,email,email_confirmed_at) values('88000000-0000-4000-8000-000000000001','rajmotistudio@gmail.com',now());
insert into public.user_roles(user_id,role) values('88000000-0000-4000-8000-000000000001','admin');
insert into public.event_projects(id,name) values('88000000-0000-4000-8000-000000000002','Synthetic contract event'),('88000000-0000-4000-8000-000000000003','Synthetic foreign event');
insert into public.event_media_assets(id,event_id,sha256,bytes,filename,mime,review_state) values
('88000000-0000-4000-8000-000000000004','88000000-0000-4000-8000-000000000002',repeat('a',64),3,'synthetic-a.jpg','image/jpeg','approved'),
('88000000-0000-4000-8000-000000000005','88000000-0000-4000-8000-000000000002',repeat('b',64),3,'synthetic-b.jpg','image/jpeg','approved'),
('88000000-0000-4000-8000-000000000006','88000000-0000-4000-8000-000000000003',repeat('c',64),3,'foreign.jpg','image/jpeg','approved');
create temporary table collection_contract_state(id uuid,second_id uuid,code text,access_version bigint);
grant all on collection_contract_state to authenticated,service_role;
select set_config('request.jwt.claim.sub','88000000-0000-4000-8000-000000000001',true);
set local role authenticated;
do $$
declare c jsonb; other jsonb; result jsonb; req uuid:=gen_random_uuid();
begin
 c:=public.event_create_collection_v3('88000000-0000-4000-8000-000000000002','Synthetic person',null,req);
 if (public.event_create_collection_v3('88000000-0000-4000-8000-000000000002','Synthetic person',null,req)->>'id')<>c->>'id' then raise exception 'Creation retry changed ID'; end if;
 other:=public.event_create_collection_v3('88000000-0000-4000-8000-000000000002','Second person',null,gen_random_uuid());
 insert into collection_contract_state(id,second_id,code,access_version) select (c->>'id')::uuid,(other->>'id')::uuid,public_code,access_version from public.event_projects where id='88000000-0000-4000-8000-000000000002';
 result:=public.event_set_collection_assets_v3('88000000-0000-4000-8000-000000000002',(c->>'id')::uuid,array['88000000-0000-4000-8000-000000000004'::uuid,'88000000-0000-4000-8000-000000000005'::uuid],'add',true,1);
 if result->>'changed'<>'2' or result->>'version'<>'2' then raise exception 'Association result differs'; end if;
 perform public.event_set_collection_assets_v3('88000000-0000-4000-8000-000000000002',(other->>'id')::uuid,array['88000000-0000-4000-8000-000000000004'::uuid],'add',true,1);
 result:=public.event_collection_page_v3('88000000-0000-4000-8000-000000000002',(c->>'id')::uuid,null,1);
 if jsonb_array_length(result->'items')<>1 or result->>'cursor' is null then raise exception 'Cursor page unbounded'; end if;
 result:=public.event_asset_collections_v3('88000000-0000-4000-8000-000000000002','88000000-0000-4000-8000-000000000004',null,24);
 if jsonb_array_length(result->'items')<>2 then raise exception 'Reverse membership differs'; end if;
 begin
  perform public.event_set_collection_assets_v3('88000000-0000-4000-8000-000000000002',(c->>'id')::uuid,array['88000000-0000-4000-8000-000000000006'::uuid],'add',true,2);
  raise exception 'Foreign association accepted';
 exception when check_violation then null; end;
 begin
  update public.event_media_assets set event_id='88000000-0000-4000-8000-000000000003' where id='88000000-0000-4000-8000-000000000004';
  raise exception 'Photo reassigned';
 exception when check_violation then null; end;
 begin
  update public.event_projects set public_code=repeat('d',32) where id='88000000-0000-4000-8000-000000000002';
  raise exception 'QR locator changed';
 exception when check_violation then null; end;
end $$;
reset role;
-- Synthetic source and legacy snapshot grants exercise direct privileged cleanup.
insert into public.guest_sessions(id,event_id,invite_hash,access_version,expires_at,source_collection_id)
select '88000000-0000-4000-8000-000000000007','88000000-0000-4000-8000-000000000002',repeat('e',64),access_version,now()+interval '1 hour',id from collection_contract_state;
insert into public.guest_asset_grants(event_id,session_id,asset_id) values('88000000-0000-4000-8000-000000000002','88000000-0000-4000-8000-000000000007','88000000-0000-4000-8000-000000000004');
select set_config('request.jwt.claim.sub','',true);
set local role service_role;
delete from public.event_collection_assets where event_id='88000000-0000-4000-8000-000000000002' and collection_id=(select id from collection_contract_state) and asset_id='88000000-0000-4000-8000-000000000004';
reset role;
do $$ begin
 if exists(select 1 from public.guest_asset_grants where session_id='88000000-0000-4000-8000-000000000007') then raise exception 'Privileged deletion retained grant'; end if;
 if not exists(select 1 from public.event_delivery_audit where event_id='88000000-0000-4000-8000-000000000002' and action='privileged_association_remove') then raise exception 'Privileged correction audit missing'; end if;
end $$;
select set_config('request.jwt.claim.sub','88000000-0000-4000-8000-000000000001',true);
set local role authenticated;
update public.event_projects set lifecycle='archived',previous_lifecycle='draft' where id='88000000-0000-4000-8000-000000000002';
do $$ begin
 if not exists(select 1 from public.event_projects e join collection_contract_state s on e.public_code=s.code where e.id='88000000-0000-4000-8000-000000000002' and e.publication_state='paused' and e.archived_at is not null and e.access_version>s.access_version) then raise exception 'Archive did not preserve QR/privacy'; end if;
 if (select count(*) from public.event_media_assets where event_id='88000000-0000-4000-8000-000000000002')<>2 then raise exception 'Association correction changed photo count'; end if;
 raise notice 'Normalized collection SQL contracts passed';
end $$;
reset role;
rollback;
