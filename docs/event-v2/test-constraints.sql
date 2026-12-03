begin;
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',true);
insert into public.event_projects(id,name) values ('00000000-0000-4000-8000-000000000010','Test event'),('00000000-0000-4000-8000-000000000011','Other event');
insert into public.event_media_assets(event_id,sha256,bytes,filename,mime)
select '00000000-0000-4000-8000-000000000010',lpad(to_hex(i),64,'0'),100,'photo-'||i||'.jpg','image/jpeg' from generate_series(1,10000)i;
insert into public.event_collections(event_id,name) select '00000000-0000-4000-8000-000000000010','Collection '||i from generate_series(1,5)i;
insert into public.event_collection_assets(event_id,collection_id,asset_id)
select c.event_id,c.id,a.id from public.event_collections c cross join lateral(select id from public.event_media_assets where event_id=c.event_id order by id limit 1)a;
do $$begin
 if (select count(*) from public.event_media_assets)<>10000 or (select count(*) from public.event_collection_assets)<>5 or (select count(distinct asset_id) from public.event_collection_assets)<>1 then raise exception 'catalogue test failed'; end if;
 begin
 insert into public.event_media_assets(id,event_id,sha256,bytes,filename,mime) values('00000000-0000-4000-8000-000000000099','00000000-0000-4000-8000-000000000011',repeat('a',64),100,'other.jpg','image/jpeg');
 insert into public.event_collection_assets(event_id,collection_id,asset_id) select event_id,collection_id,'00000000-0000-4000-8000-000000000099' from public.event_collection_assets limit 1;
 raise exception 'cross-event membership accepted';
 exception when foreign_key_violation then null; end;
end$$;
update public.event_projects set lifecycle='production' where id='00000000-0000-4000-8000-000000000010';
do $$begin if (select version from public.event_projects where id='00000000-0000-4000-8000-000000000010')<>2 then raise exception 'revision failed';end if;end$$;
do $$begin
 begin update public.event_projects set lifecycle='delivered' where id='00000000-0000-4000-8000-000000000011';raise exception 'invalid transition accepted';exception when check_violation then null;end;
end$$;
update public.event_projects set lifecycle='archived',previous_lifecycle='production' where id='00000000-0000-4000-8000-000000000010';
do $$begin
 begin update public.event_projects set name='bad edit' where id='00000000-0000-4000-8000-000000000010';raise exception 'archived update accepted';exception when check_violation then null;end;
end$$;
update public.event_projects set lifecycle='production',previous_lifecycle=null where id='00000000-0000-4000-8000-000000000010';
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

reset role;
set local role service_role;
insert into public.event_processing_jobs(event_id,asset_id,kind,recipe_version)
select event_id,id,'thumbnail','v1' from public.event_media_assets order by id limit 1;
do $$
declare first_lease public.event_processing_jobs; second_lease public.event_processing_jobs;
begin
 select * into first_lease from public.event_claim_job_v2(30);
 if first_lease.id is null or first_lease.attempts<>1 or first_lease.lease_token is null then raise exception 'Claim failed'; end if;
 if exists(select 1 from public.event_claim_job_v2(30)) then raise exception 'Job claimed twice'; end if;
 if not public.event_heartbeat_job_v2(first_lease.id,first_lease.lease_token,30) then raise exception 'Heartbeat failed'; end if;
 update public.event_processing_jobs set lease_until=clock_timestamp()-interval '1 second' where id=first_lease.id;
 select * into second_lease from public.event_claim_job_v2(30);
 if second_lease.attempts<>2 or second_lease.lease_token=first_lease.lease_token then raise exception 'Lease recovery failed'; end if;
 if public.event_finish_job_v2(first_lease.id,first_lease.lease_token,true,'{}') then raise exception 'Stale worker accepted'; end if;
 if not public.event_finish_job_v2(second_lease.id,second_lease.lease_token,true,'{"verified":true}') then raise exception 'Completion failed'; end if;
 if (select state from public.event_processing_jobs where id=second_lease.id)<>'done' then raise exception 'Completion not persisted'; end if;
end $$;
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',true);
do $$begin
 begin perform public.event_claim_job_v2(30);raise exception 'browser could claim job';exception when insufficient_privilege then null;end;
end$$;
rollback;
