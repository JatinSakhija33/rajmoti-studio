-- Execute with a read-only connection. All results stay in the test process.
with project as (
  select id,public_code,published_collection_id,created_at
  from public.event_projects
  where id=$1 and lifecycle<>'archived' and publication_state='published'
    and downloads_enabled and expires_at>now() and name like 'GENESIS TEST %'
), verified as (
  select l.event_id,l.asset_id,
    count(*) filter (where l.derivative_id is null) as originals,
    count(*) filter (where d.kind='thumbnail') as previews
  from public.event_asset_locations l
  left join public.event_media_derivatives d on (d.event_id,d.asset_id,d.id)=(l.event_id,l.asset_id,l.derivative_id)
  where l.event_id=$1 and l.provider='drive' and l.availability='verified'
    and l.connection_id is not null and l.verified_at is not null and l.provider_version is not null
    and l.verification_method='readback_sha256'
  group by l.event_id,l.asset_id
), proof as (
  select json_object_agg(a.id,a.sha256) as photos,
    count(*) filter (where a.ingestion_state='ready' and a.review_state='approved'
      and v.originals=1 and v.previews>=1 and m.asset_id is not null
      and j.state='done' and s.is_cloud and r.source_sha256=a.sha256
      and r.worker_session_id=j.worker_session_id) as complete,
    max(j.finished_at) as analysed
  from project p join public.event_media_assets a on a.event_id=p.id
  left join verified v on (v.event_id,v.asset_id)=(p.id,a.id)
  left join public.event_collection_assets m on (m.event_id,m.asset_id,m.collection_id)=(p.id,a.id,p.published_collection_id)
  left join public.event_processing_jobs j on (j.event_id,j.asset_id)=(p.id,a.id)
    and j.kind='quality' and j.recipe_version='genesis-media-v1'
  left join public.event_analysis_results r on (r.event_id,r.asset_id,r.kind,r.recipe_version)=(p.id,a.id,j.kind,j.recipe_version)
  left join public.event_worker_sessions s on (s.event_id,s.id)=(p.id,j.worker_session_id)
), audit as (
  select max(a.created_at) filter (where a.action='shared_processed_asset') as uploaded,
    max(a.created_at) filter (where a.action in ('publish','publish_collection')
       and a.detail->>'collection_id'=p.published_collection_id::text) as published
  from project p join public.event_delivery_audit a on a.event_id=p.id
)
select json_build_object('id',p.id,'code',p.public_code,'collection',p.published_collection_id,
 'created',p.created_at,'photos',q.photos,'complete',q.complete,'uploaded',a.uploaded,
 'analysed',q.analysed,'published',a.published)
from project p cross join proof q cross join audit a;
