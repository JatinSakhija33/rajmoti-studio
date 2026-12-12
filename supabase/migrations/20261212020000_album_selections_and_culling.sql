-- Additive customer album selections linked to immutable original assets.
begin;

create table if not exists public.guest_album_selections (
  event_id uuid not null,
  session_id uuid not null references public.guest_sessions(id) on delete cascade,
  asset_id uuid not null,
  rating smallint not null default 5 check (rating between 1 and 5),
  note text,
  created_at timestamptz not null default now(),
  primary key (session_id, asset_id),
  foreign key (event_id, asset_id) references public.event_media_assets(event_id, id) on delete cascade
);

create index if not exists guest_album_selections_event_idx
  on public.guest_album_selections (event_id, session_id, created_at);

alter table public.guest_album_selections enable row level security;
revoke all on table public.guest_album_selections from public, anon, authenticated;
grant select, insert, update, delete on table public.guest_album_selections to authenticated, service_role;

drop policy if exists studio_admin_only on public.guest_album_selections;
create policy studio_admin_only on public.guest_album_selections
  for all to authenticated
  using ((select public.has_role(auth.uid(), 'admin')))
  with check ((select public.has_role(auth.uid(), 'admin')));

commit;
