-- Disposable native PostgreSQL only. Never use the production Supabase database.
\set ON_ERROR_STOP on
\pset tuples_only on
\pset format unaligned
insert into public.event_projects(id,name) values('90000000-0000-4000-8000-000000000001','Synthetic benchmark event');
insert into public.event_collections(id,event_id,name)
select ('a0000000-0000-4000-8000-'||lpad(to_hex(i),12,'0'))::uuid,'90000000-0000-4000-8000-000000000001','Synthetic collection '||i from generate_series(1,100)i;
create temporary table collection_benchmark_control(inserted integer not null);
insert into collection_benchmark_control values(0);
create function pg_temp.synthetic_photo_uuid(p_hash text) returns uuid
language sql immutable as $$select (substr(p_hash,1,8)||'-'||substr(p_hash,9,4)||'-4'||substr(p_hash,14,3)||'-8'||substr(p_hash,18,3)||'-'||substr(p_hash,21,12))::uuid$$;
create function pg_temp.fill_collections_to(p_target integer) returns jsonb
language plpgsql as $$
declare current_count integer; next_count integer; started timestamptz:=clock_timestamp();
begin
 select inserted into current_count from collection_benchmark_control;
 while current_count<p_target loop
  next_count:=least(p_target,current_count+10000);
  with input as materialized(select i,md5('asset-'||i::text)h from generate_series(current_count+1,next_count)i)
  insert into public.event_media_assets(id,event_id,sha256,bytes,filename,mime,review_state)
  select pg_temp.synthetic_photo_uuid(h),'90000000-0000-4000-8000-000000000001',h||h,5242880,'synthetic-photograph-'||lpad(i::text,12,'0')||'.jpg','image/jpeg','approved' from input;
  with input as materialized(select i,md5('asset-'||i::text)h from generate_series(current_count+1,next_count)i)
  insert into public.event_collection_assets(event_id,collection_id,asset_id)
  select '90000000-0000-4000-8000-000000000001',('a0000000-0000-4000-8000-'||lpad(to_hex((i+offset_value)%100+1),12,'0'))::uuid,pg_temp.synthetic_photo_uuid(h)
  from input cross join(values(0),(37)) offsets(offset_value);
  current_count:=next_count;
 end loop;
 update collection_benchmark_control set inserted=current_count;
 return jsonb_build_object('stage','ingestion','photos',p_target,'milliseconds',extract(epoch from clock_timestamp()-started)*1000);
end $$;
create function pg_temp.measure_collection_query(p_query text) returns jsonb
language plpgsql as $$
declare plan json; times numeric[]:='{}'; sample integer; median_ms numeric; p95_ms numeric;
begin
 for sample in 1..7 loop
  execute 'explain(analyze,buffers,format json) '||p_query into plan;
  times:=array_append(times,(plan->0->>'Execution Time')::numeric);
 end loop;
 select percentile_cont(0.5) within group(order by value),max(value) into median_ms,p95_ms from unnest(times)value;
 return jsonb_build_object('medianSqlMs',median_ms,'p95SqlMs',p95_ms,'samplesSqlMs',times,'explain',plan->0);
end $$;
create function pg_temp.collection_benchmark_receipt(p_size integer) returns jsonb
language plpgsql as $$
declare cursor_id uuid; first_asset uuid; relations jsonb; forward_query text; reverse_query text; actual_photos bigint; actual_associations bigint;
begin
 select asset_id into cursor_id from public.event_collection_assets where event_id='90000000-0000-4000-8000-000000000001' and collection_id='a0000000-0000-4000-8000-000000000001' order by asset_id offset p_size/200 limit 1;
 select id into first_asset from public.event_media_assets where event_id='90000000-0000-4000-8000-000000000001' order by id limit 1;
 forward_query:=format('select a.id,a.filename,a.bytes,a.mime from public.event_collection_assets m join public.event_media_assets a on (a.event_id,a.id)=(m.event_id,m.asset_id) where m.event_id=%L::uuid and m.collection_id=%L::uuid and m.asset_id>%L::uuid order by m.asset_id limit 25','90000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000001',cursor_id);
 reverse_query:=format('select c.id,c.name from public.event_collection_assets m join public.event_collections c on (c.event_id,c.id)=(m.event_id,m.collection_id) where m.event_id=%L::uuid and m.asset_id=%L::uuid and m.collection_id>%L::uuid order by m.collection_id limit 25','90000000-0000-4000-8000-000000000001',first_asset,'00000000-0000-4000-8000-000000000000');
 select count(*) into actual_photos from public.event_media_assets where event_id='90000000-0000-4000-8000-000000000001';
 select count(*) into actual_associations from public.event_collection_assets where event_id='90000000-0000-4000-8000-000000000001';
 if actual_photos<>p_size or actual_associations<>2*p_size then raise exception 'Benchmark fixture counts differ'; end if;
 select jsonb_agg(jsonb_build_object('relation',relname,'tableBytes',pg_relation_size(oid),'indexBytes',pg_indexes_size(oid),'totalBytes',pg_total_relation_size(oid)) order by relname) into relations from pg_class where oid in ('public.event_media_assets'::regclass,'public.event_collections'::regclass,'public.event_collection_assets'::regclass);
 return jsonb_build_object('stage','query','classification','REAL_NATIVE_POSTGRES_SYNTHETIC_WARM_SQL','engine',version(),'photos',actual_photos,'associations',actual_associations,'associationDensity',actual_associations::numeric/actual_photos,'fullDatabaseBytes',pg_database_size(current_database()),'processingJobCount',(select count(*) from public.event_processing_jobs where event_id='90000000-0000-4000-8000-000000000001'),'processingJobBytes',pg_total_relation_size('public.event_processing_jobs'::regclass),'collections',100,'filenameUtf8Bytes',octet_length('synthetic-photograph-000000000001.jpg'),'forward',pg_temp.measure_collection_query(forward_query),'reverse',pg_temp.measure_collection_query(reverse_query),'relations',relations,'queryBoundary','Owner metadata query over synthetic approved review_state with fixture membership; no guest/publication authorization or provider retrieval is benchmarked','associationProvenance','Synthetic direct fixture insertion uses publication default; manual approvals are exercised by contract tests','excluded','Three-relation bytes exclude originals, provider objects, derivatives, jobs, embeddings and backups; whole database and job bytes are reported separately; timings exclude network and API gateway');
end $$;
select pg_temp.fill_collections_to(10000);
vacuum analyze public.event_media_assets;
vacuum analyze public.event_collection_assets;
analyze public.event_collections;
select pg_temp.collection_benchmark_receipt(10000);
select pg_temp.fill_collections_to(100000);
vacuum analyze public.event_media_assets;
vacuum analyze public.event_collection_assets;
analyze public.event_collections;
select pg_temp.collection_benchmark_receipt(100000);
select pg_temp.fill_collections_to(1000000);
vacuum analyze public.event_media_assets;
vacuum analyze public.event_collection_assets;
analyze public.event_collections;
select pg_temp.collection_benchmark_receipt(1000000);
