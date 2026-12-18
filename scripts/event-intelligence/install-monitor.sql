-- Operator only. Set studio.reconcile_origin explicitly in this session first.
begin;
create schema if not exists studio_monitor;
revoke all on schema studio_monitor from public,anon,authenticated,service_role;
create table if not exists studio_monitor.samples (
  request_id bigint primary key, sampled_at timestamptz not null default now(),
  failed_jobs bigint not null, overdue_jobs bigint not null, scheduler_ok boolean not null,
  pages_ok boolean
);
revoke all on studio_monitor.samples from public,anon,authenticated,service_role;
do $install$
declare origin text:=current_setting('studio.reconcile_origin',true);
begin
  if origin is null or origin not in ('https://rajmotistudio.in','https://staging.rajmotistudio.in')
    then raise exception 'Explicit approved studio.reconcile_origin required'; end if;
  perform cron.schedule('studio-readiness','*/15 * * * *',format($tick$
    update studio_monitor.samples s set pages_ok=exists(
      select from net._http_response r where r.id=s.request_id and r.status_code=200
        and not coalesce(r.timed_out,false) and r.error_msg is null
        and r.content='{"genesis":"configured"}'
    ) where pages_ok is null and sampled_at<now()-interval '1 minute';
    delete from studio_monitor.samples where sampled_at<now()-interval '14 days';
    insert into studio_monitor.samples(request_id,failed_jobs,overdue_jobs,scheduler_ok)
    select net.http_get(url:=%L,timeout_milliseconds:=10000),
      (select count(*) from public.event_processing_jobs j join public.event_projects e on e.id=j.event_id
       where j.state='failed' and j.recipe_version='genesis-media-v1' and e.lifecycle<>'archived'),
      (select count(*) from public.event_cloud_due_v1 where available_at<now()-interval '15 minutes'),
      exists(select from cron.job j join cron.job_run_details r using(jobid)
        where j.jobname='studio-quality-reconciliation' and j.active and r.status='succeeded'
          and r.end_time>now()-interval '5 minutes');
  $tick$,origin||'/api/studio/health'));
end $install$;
commit;
