-- Disposable PostgreSQL rehearsal. Capture the real schedule and HTTP request locally.
create schema cron;
create schema net;
create schema vault;
create view vault.decrypted_secrets as select 'cloud_reconcile_secret' as name,repeat('x',32) as decrypted_secret;
create table cron.commands(command text);
create function cron.schedule(text,text,text) returns void language sql as
$$ insert into cron.commands values ($3) $$;
create table net.requests(body jsonb);
create function net.http_post(url text,headers jsonb,body jsonb,timeout_milliseconds integer)
returns void language plpgsql as $$
begin
  if url<>'https://staging.rajmotistudio.in/api/studio/reconcile'
     or headers->>'Authorization' is distinct from 'Bearer '||repeat('x',32)
     or timeout_milliseconds<>70000 then raise exception 'Unexpected scheduler request'; end if;
  insert into net.requests values(body);
end $$;
set studio.reconcile_origin='https://staging.rajmotistudio.in';
\ir install-cloud-reconciliation.sql

begin;
do $test$
declare tick text; project uuid:=gen_random_uuid(); asset uuid:=gen_random_uuid(); conn uuid:=gen_random_uuid();
begin
  select command into strict tick from cron.commands;
  insert into public.event_projects(id,name) values(project,'Scheduler rehearsal');
  insert into public.storage_connections(id,provider,account_id,display_name,root_id,encrypted_tokens)
    values(conn,'drive','synthetic','Private','root','{}');
  insert into public.event_media_assets(id,event_id,filename,sha256,mime,bytes,ingestion_state)
    values(asset,project,'test.jpg',repeat('c',64),'image/jpeg',12000000,'pending');
  execute tick;
  if exists(select from net.requests) then raise exception 'Pending upload dispatched'; end if;
  delete from public.event_processing_jobs where asset_id=asset;
  update public.event_media_assets set ingestion_state='ready' where id=asset;
  if (select count(*) from public.event_processing_jobs where asset_id=asset)<>1 then
    raise exception 'Verification failed to restore the job'; end if;
  insert into public.event_asset_locations(event_id,asset_id,provider,object_id,connection_id,provider_version,
    verified_at,verification_method,availability)
    values(project,asset,'drive','private',conn,'1',now(),'readback_sha256','verified');
  execute tick;
  if (select count(*) from net.requests where body=jsonb_build_object('eventId',project))<>1 then
    raise exception 'Expected one scoped notification'; end if;
  update public.event_processing_jobs set available_at=now()+interval '1 hour' where asset_id=asset;
  execute tick;
  update public.event_processing_jobs set state='running',attempts=max_attempts,
    lease_until=now()-interval '1 second',lease_token=gen_random_uuid() where asset_id=asset;
  execute tick;
  if (select count(*) from net.requests)<>1 or
     (select state from public.event_processing_jobs where asset_id=asset)<>'failed' then
    raise exception 'Delayed or exhausted work dispatched'; end if;
  if has_function_privilege('authenticated','public.event_reconcile_quality_v1()','EXECUTE')
    or has_function_privilege('anon','public.event_cloud_ready_v1(uuid)','EXECUTE') then
    raise exception 'Client privilege escaped'; end if;
end $test$;
rollback;
