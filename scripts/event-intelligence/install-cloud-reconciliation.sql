-- Optional operator step after review. Requires pg_cron, pg_net and Vault.
-- Store a fresh dedicated CLOUD_RECONCILE_SECRET in Vault as cloud_reconcile_secret
-- and in Pages secrets. Cron history contains only the lookup, never the value.
begin;
do $install$
declare origin text := current_setting('studio.reconcile_origin',true);
begin
  if origin is null or origin not in ('https://rajmotistudio.in','https://staging.rajmotistudio.in')
    then raise exception 'Explicit approved studio.reconcile_origin required'; end if;
  if to_regprocedure('public.event_reconcile_quality_v1()') is null or
     to_regprocedure('public.event_cloud_ready_v1(uuid)') is null then
    raise exception 'Apply reviewed worker migrations first';
  end if;
  if not exists (select from vault.decrypted_secrets where name='cloud_reconcile_secret'
    and length(decrypted_secret)>=32) then raise exception 'Missing scheduler credential'; end if;
  perform cron.schedule('studio-quality-reconciliation','* * * * *',format($tick$
  do $job$
  declare target uuid; credential text;
  begin
    target:=public.event_reconcile_quality_v1();
    if target is null then return; end if;
    select decrypted_secret into strict credential from vault.decrypted_secrets
      where name='cloud_reconcile_secret' and length(decrypted_secret)>=32;
    perform net.http_post(
      url:=%L,
      headers:=jsonb_build_object('Content-Type','application/json','Authorization','Bearer '||credential),
      body:=jsonb_build_object('eventId',target), timeout_milliseconds:=70000
    );
  end $job$;
$tick$,origin||'/api/studio/reconcile'));
end $install$;
commit;
