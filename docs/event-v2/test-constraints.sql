begin;
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',true);
insert into public.event_projects(id,name) values ('00000000-0000-4000-8000-000000000010','Test event'),('00000000-0000-4000-8000-000000000011','Other event');
insert into public.event_media_assets(event_id,sha256,bytes,filename,mime)
select '00000000-0000-4000-8000-000000000010',lpad(to_hex(i),64,'0'),100,'photo-'||i||'.jpg','image/jpeg' from generate_series(1,10000)i;
insert into public.event_collections(event_id,name) select '00000000-0000-4000-8000-000000000010','Collection '||i from generate_series(1,5)i;
insert into public.event_collection_assets(event_id,collection_id,asset_id)
select c.event_id,c.id,a.id from public.event_collections c cross join lateral(select id from public.event_media_assets where event_id=c.event_id limit 1)a;
do $$begin
 if (select count(*) from public.event_media_assets)<>10000 or (select count(*) from public.event_collection_assets)<>5 or (select count(distinct asset_id) from public.event_collection_assets)<>1 then raise exception 'catalogue test failed'; end if;
 begin
 insert into public.event_collection_assets(event_id,collection_id,asset_id) select '00000000-0000-4000-8000-000000000011',collection_id,asset_id from public.event_collection_assets limit 1;
 raise exception 'cross-event membership accepted';
 exception when foreign_key_violation or unique_violation then null; end;
end$$;
update public.event_projects set lifecycle='production' where id='00000000-0000-4000-8000-000000000010';
do $$begin if (select version from public.event_projects where id='00000000-0000-4000-8000-000000000010')<>2 then raise exception 'revision failed';end if;end$$;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000002',true);
do $$begin
 if (select count(*) from public.event_projects)<>0 then raise exception 'ordinary user read private data';end if;
 begin insert into public.event_projects(name) values('Unauthorised'); raise exception 'ordinary user inserted event'; exception when insufficient_privilege then null;end;
end$$;
reset role;
set local role anon;
do $$begin
 begin perform count(*) from public.event_projects;raise exception 'anonymous access';exception when insufficient_privilege then null;end;
end$$;
rollback;
