-- Opt in after configuring the matching Pages environment and securely escrowing the encryption key.
begin;
do $install$
declare origin text := current_setting('studio.reconcile_origin',true);
begin
  if origin is null or origin not in ('https://rajmotistudio.in','https://staging.rajmotistudio.in')
    then raise exception 'Explicit approved studio.reconcile_origin required'; end if;
  if to_regprocedure('public.event_metadata_snapshot_v1()') is null or
     not exists(select from vault.decrypted_secrets where name='studio_backup_secret' and length(decrypted_secret)>=32)
    then raise exception 'Missing backup RPC or scoped scheduler credential'; end if;
  perform cron.schedule('studio-metadata-backup','0 21 * * *',format($tick$
    select net.http_post(
      url:=%L, body:='{}'::jsonb, timeout_milliseconds:=90000,
      headers:=jsonb_build_object('Content-Type','application/json','Authorization','Bearer '||
        (select decrypted_secret from vault.decrypted_secrets where name='studio_backup_secret'))
    );
  $tick$,origin||'/api/studio/backup'));
end $install$;
commit;
