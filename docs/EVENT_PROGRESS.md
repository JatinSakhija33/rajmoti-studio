# Event Engine V2 — foundation status

Branch only. Existing R2 pilot remains authoritative; no live data migration, no new infrastructure. The separate /api/owner/event-projects-v2 endpoint is disabled unless EVENT_ENGINE_V2_ENABLED=true. Do not enable in production. Supabase owner bearer plus database RLS are both required; no service-role credential is used in this endpoint.

## Delivered in this slice
- Candidate relational schema with existing customer/booking foreign keys; project revisions, archive/restore, virtual collection membership and event-consistent foreign keys. No direct guest access or delete grants.
- Owner project CRUD subset: create, keyset list, edit, lifecycle transition, archive/restore; booking association on create and optimistic concurrency. No V2 UI or migration/cutover yet.
- Existing pilot gallery retrieval no longer requires Drive client credentials when R2 and gallery secret remain configured.
- Automated tests and isolated PostgreSQL 16 CI harness with synthetic 10,000 asset records and non-admin access checks.

## Remaining gates
- Verify full actual Supabase migration history in staging; candidate SQL is deliberately not a production migration. Generate migration via Supabase CLI after isolated validation, check advisors, confirm customer/booking schema and back up. Candidate DB triggers enforce transition rules and booking/customer association at creation/change. Test reconciliation when an existing booking changes, tighten write/audit grants before cutover. Test real RLS with project roles rather than CI stand-ins.
- Idempotent legacy R2 migration and rollback; preserve legacy gallery URLs and originals; no migration executed.
- Upload reservations, durable multipart checkpoints, file validation, Drive Picker/sync, derivatives/retention, lease worker, guest invitations/sessions, selection and activity tables/API, mobile gallery, CRM/finance, actual load testing and deployment all pending.
- Current pilot still has 200-file/10MB limits. Do not claim real-media capacity based on SQL inserts. No biometric matching enabled.
- Run CI, resolve failures, then provision isolated preview using owner-approved existing resources. No paid resources authorised or provisioned.

## Wave 2 pilot hardening (branch only)
- Reselect files after a browser restart: checksum-based identification skips ready originals and reuses pending IDs. No local customer image persistence. Still file-boundary retries, sequential, 200 assets/10 MB; partial-byte multipart transfers and transactional reservations remain pending. Only verified same-session or reselected files are processed.
- Explicit same-account Drive reconnect checks permission ID (legacy verified email fallback) and existing root folder access; existing event references preserved. New-account connection remains separate. Picker/import/change-feed sync still pending. Live OAuth test required.
- Read-only storage review counts catalogued ready originals and identifies expired checksum-verified originals for manual review. No deletion; preview bytes and actual bucket usage not included.
- Configurable 1–90 day gallery access. No change to collection-scoped authorisation. No biometric processing.

## Wave 3 initial backend components (branch only)
- SQL worker job leasing with SKIP LOCKED, server-only claims, heartbeat, bounded retries, stale-token fencing and completion. No running Windows/cloud worker or job scheduler yet. Admin browser cannot claim/mutate queue jobs.
- Collection-scoped selected ZIP, max 20 photographs and 100 MiB per request; no buffered full archive, no temporary objects. Checks current invitation on each photo. Already transferred bytes cannot be recalled. All-event export and live device testing pending.
- Event project detail returns the linked booking's existing financial fields, not a duplicate payment ledger. UI, selections, expense tracking and analytics pending.
- No production migration, provider configuration, paid services or automatic retention deletion.

### Release gates for this increment
The existing pilot can still be used only after owner configuration and isolated tests. R2 metadata quota checks are not transactional; concurrent multi-operator uploads remain unsupported. ZIP is limited to selected items on a single page. Revocation prevents subsequent asset reads, not bytes already sent. The Drive reconnect and file recovery code need real provider/browser verification. The local worker is not yet implemented or running; queue RPCs are schema candidates only. No migration or live deployment.

## Genesis Vision — first local quality increment
- Explicit collection manifest and local Python analyzer, SHA-256-bound metrics, persistent local cache, owner-only report import and technical review in existing Events panel. No separate media catalogue. R2 pilot metadata remains authoritative pending V2 cutover. No automatic queue polling, no model inference, no production deployment. See docs/GENESIS_VISION_PROGRESS.md.
