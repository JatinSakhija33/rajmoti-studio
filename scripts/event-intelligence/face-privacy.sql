-- Optional rehearsal only, after docs/genesis/schema-rehearsal.sql. Never required for V1.
begin;
alter table public.event_projects add column face_consent_enabled boolean not null default false;
alter table public.guest_sessions add column face_erasure_requested_at timestamptz;
create index event_face_erasure_queue on public.guest_sessions(event_id) where face_erasure_requested_at is not null;

-- All vectors in a verified shard share one immutable model identity.
alter table public.event_face_index_shards add column model_version text;
update public.event_face_index_shards s set model_version=m.revision,
  retired_at=coalesce(s.retired_at,now()), expires_at=least(s.expires_at,s.verified_at+interval '30 days')
  from public.genesis_models m where s.model_id=m.id;
alter table public.event_face_index_shards alter column model_version set not null;
alter table public.genesis_models add unique(id,revision);
alter table public.event_face_index_shards add foreign key(model_id,model_version)
  references public.genesis_models(id,revision);

create function public.event_face_shard_guard() returns trigger
language plpgsql security invoker set search_path='' as $$
begin
  if tg_op='UPDATE' then
    if (new.model_id,new.model_version,new.sha256,new.event_id,new.connection_id,new.provider_file_id)
      is distinct from (old.model_id,old.model_version,old.sha256,old.event_id,old.connection_id,old.provider_file_id)
      or (old.retired_at is not null and new.retired_at is null) then
      raise exception 'Create a fresh, reviewed index instead'; end if;
    new.expires_at:=least(new.expires_at,old.expires_at);
  else
    select revision into strict new.model_version from public.genesis_models
      where id=new.model_id and commercial_approved and btrim(revision)<>'';
  end if;
  if new.retired_at is null then
    perform 1 from public.event_projects where id=new.event_id and face_consent_enabled
      and lifecycle<>'archived' for share;
    if not found then raise exception 'Event consent is disabled'; end if;
    new.expires_at:=least(new.expires_at,now()+interval '30 days');
  end if;
  return new;
end $$;
create trigger event_face_shard_guard before insert or update on public.event_face_index_shards
  for each row execute function public.event_face_shard_guard();

-- Withdrawal is scoped by the live guest session. Never infer a person from an asset.
create function public.event_face_erase_v1(p_hash text,p_code text) returns boolean
language plpgsql security invoker set search_path='' as $$
declare ctx jsonb; sid uuid;
begin
  ctx:=public.event_guest_context_v2(p_hash,p_code);
  if ctx is null then return false; end if;
  sid:=(ctx->>'session_id')::uuid;
  update public.guest_sessions set face_erasure_requested_at=coalesce(face_erasure_requested_at,now())
    where id=sid and session_hash=p_hash and revoked_at is null and expires_at>clock_timestamp();
  if not found then return false; end if;
  delete from public.guest_face_search_results where session_id=sid;
  delete from public.guest_face_search_budget where session_id=sid;
  return true;
end $$;

-- Fence concurrent search claims and writes after a withdrawal.
create function public.event_face_session_guard() returns trigger
language plpgsql security invoker set search_path='' as $$
begin
  perform 1 from public.guest_sessions g join public.event_projects e on e.id=g.event_id
    where g.id=new.session_id and g.face_erasure_requested_at is null and e.face_consent_enabled
      and g.revoked_at is null and g.expires_at>clock_timestamp() for share of e,g;
  if not found then raise exception 'Face search unavailable'; end if;
  return new;
end $$;
create trigger face_claim_consent before insert or update on public.guest_face_search_budget
  for each row execute function public.event_face_session_guard();
create trigger face_result_consent before insert on public.guest_face_search_results
  for each row execute function public.event_face_session_guard();

create function public.event_face_policy_v1(p_event uuid,p_enabled boolean default null) returns jsonb
language plpgsql security invoker set search_path='' as $$
declare enabled boolean;
begin
  if p_enabled is not null then
    update public.event_projects set face_consent_enabled=p_enabled
      where id=p_event and (not p_enabled or lifecycle<>'archived');
    if not found then raise exception 'Event unavailable'; end if;
    if not p_enabled then
      delete from public.guest_face_search_results where event_id=p_event;
      update public.event_face_index_shards set retired_at=now() where event_id=p_event and retired_at is null;
    end if;
  end if;
  select face_consent_enabled into strict enabled from public.event_projects where id=p_event;
  return jsonb_build_object('enabled',enabled,'requests',
    (select count(*) from public.guest_sessions where event_id=p_event and face_erasure_requested_at is not null));
end $$;

create function public.event_face_retire_v1() returns void
language plpgsql security invoker set search_path='' as $$
begin
  update public.event_face_index_shards set retired_at=now() where expires_at<=now() and retired_at is null;
  delete from public.guest_face_search_results where expires_at<=now();
  delete from public.guest_face_search_budget b using public.guest_sessions s
    where b.session_id=s.id and (s.revoked_at is not null or s.expires_at<=now());
end $$;
revoke all on function public.event_face_shard_guard(),public.event_face_session_guard(),
  public.event_face_erase_v1(text,text),public.event_face_policy_v1(uuid,boolean),
  public.event_face_retire_v1() from public,anon,authenticated;
grant execute on function public.event_face_erase_v1(text,text),
  public.event_face_policy_v1(uuid,boolean) to service_role;
-- Retention remains independent of worker wakeups. Local tests call this RPC directly.
do $$
begin
  if exists (select from pg_extension where extname='pg_cron') then
    perform cron.schedule('studio-face-retention','17 * * * *','select public.event_face_retire_v1()');
  end if;
end $$;
commit;
