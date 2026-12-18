-- Optional service-only catalogue export. One snapshot across all selected tables.
begin;
create or replace function public.event_metadata_snapshot_v1() returns json
language plpgsql stable security invoker set search_path='' as $$
declare snapshot json;
begin
  select json_build_object(
    'version', 1, 'captured_at', now(),
    'event_projects', (select json_agg(p) from (
      select id,name,event_date,due_on,customer_id,booking_id,notes,lifecycle,previous_lifecycle,version,
        created_at,updated_at,public_code,publication_state,expires_at,downloads_enabled,access_version,
        published_collection_id,original_connection_id,archive_folder_state,archived_at from public.event_projects) p),
    'event_ceremonies', (select json_agg(c) from public.event_ceremonies c),
    'event_media_assets', (select json_agg(a) from (
      select id,event_id,ceremony_id,sha256,bytes,filename,mime,created_at,review_state,ingestion_state from public.event_media_assets) a),
    'event_media_derivatives', (select json_agg(d) from public.event_media_derivatives d),
    'storage_connections', (select json_agg(c) from (
      select id,provider,account_id,drive_id,root_id,display_name from public.storage_connections) c),
    'event_storage_roots', (select json_agg(r) from public.event_storage_roots r),
    'event_storage_objects', (select json_agg(o) from (
      select id,connection_id,sha256,variant,bytes,mime,parent_folder_id,provider_file_id,provider_version,
        state,verified_at,created_at from public.event_storage_objects) o),
    'event_asset_locations', (select json_agg(l) from public.event_asset_locations l),
    'event_collections', (select json_agg(c) from public.event_collections c),
    'event_collection_assets', (select json_agg(m) from public.event_collection_assets m),
    'event_delivery_audit', (select json_agg(c) from (
      select id,event_id,actor_id,action,created_at from public.event_delivery_audit where action='create_project') c),
    'event_processing_jobs', (select json_agg(j) from (
      select id,event_id,asset_id,kind,recipe_version,state,attempts,finished_at from public.event_processing_jobs) j),
    'event_analysis_results', (select json_agg(q) from (
      select event_id,asset_id,kind,recipe_version,source_sha256,metrics,metadata,preview,model_versions,processed_at
      from public.event_analysis_results where recipe_version='genesis-media-v1') q)
  ) into snapshot;
  if octet_length(snapshot::text)>33554432 then raise exception 'Snapshot exceeds V1 backup budget'; end if;
  return snapshot;
end $$;
revoke all on function public.event_metadata_snapshot_v1() from public,anon,authenticated;
grant execute on function public.event_metadata_snapshot_v1() to service_role;
commit;
