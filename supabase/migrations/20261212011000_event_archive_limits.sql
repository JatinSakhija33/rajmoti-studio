-- Keep a single bounded original per storage connection. Preview limits stay independent.
begin;
alter table public.upload_sessions
  drop constraint upload_sessions_expected_bytes_check,
  add constraint upload_sessions_expected_bytes_check check (expected_bytes between 1 and 26214400);
alter table public.event_storage_objects
  drop constraint event_storage_objects_bytes_check,
  add constraint event_storage_objects_bytes_check check (bytes between 1 and 26214400);
commit;
