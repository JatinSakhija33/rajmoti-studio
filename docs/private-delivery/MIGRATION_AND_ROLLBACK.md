# Schema review, cutover and rollback

## Current boundary

`schema-rehearsal.sql` extends `docs/event-v2/schema-candidate.sql`. It is applied twice in disposable PostgreSQL tests. It is intentionally outside `supabase/migrations` until the actual project schema and its authoritative record owner can be inspected. Rajmoti project access was denied through the connected Supabase account. Applying candidate SQL blindly to production would violate the requested discovery gate.

No existing catalogue is imported or switched by this branch. The pilot remains the authority for its existing events. New feature code remains disabled in production. The global pilot mutation freeze exists for an explicitly reviewed future cutover.

## Before generating a real migration

1. Connect the Supabase account owning the repository's actual project. Inspect tables, constraints, indexes, policies, grants, triggers, functions, views, migration history and storage configuration with read-only queries.
2. Inspect any deployed Genesis API contract before assigning event-record ownership. Record one authoritative writer for each migrated event.
3. Export schema and relevant configuration securely. Back up pilot catalogue metadata and location mappings without copying OAuth secrets into Git or reports. Record the baseline deployment SHA and environment settings.
4. Compare actual schema with the candidate and extension. Validate existing enum values, NULLs, hash uniqueness, derivative recipe uniqueness, composite keys and RLS ownership. Split each drift correction into an explicit migration. The grouped rehearsal constraint guard is suitable for the candidate fixture and requires per-constraint checks for actual drift.
5. Use `supabase migration new private_provider_delivery` and create a reviewed, idempotent migration reflecting that inspected state. Rehearse against a staging copy, twice, and compare row counts and constraint definitions.
6. Run negative tests independently as anon, customer, administrator and server service role. Check advisors, secret column access, immutable codes, publication changes and storage authorization.
7. Configure staging secrets and exact OAuth callbacks. Connect dedicated test accounts. Execute real provider benchmarks before making a capacity promise or choosing additional delivery storage.

## Pilot import protocol

The `event_legacy_mappings` table stores the original pilot event ID, new authoritative event ID, inventory SHA-256, reconciliation report and state. It is a ledger for the future import, and an importer is still pending actual pilot access.

Before cutover, freeze pilot mutations with the reviewed `EVENT_PILOT_WRITES_DISABLED=true` setting. Reconcile event counts, photo IDs, original and preview checksums, collection membership, publication state, download policy and authorization mapping. Keep a row-level manifest for each legacy asset and provider location. Existing pilot links require a reviewed compatibility mapping to the authoritative event. Never rewrite a printed QR to a temporary deployment hostname.

Activate the new catalogue only after every mapped event is reconciled and the old writer is frozen. Keep the writer selection and import ledger consistent. A global freeze is appropriate only when all pilot events in that catalogue are ready for the same reviewed transition. Until then, develop on synthetic events in staging.

## Rollback

Before activation, roll back code by deploying the recorded previous revision. Keep the V2 production gate disabled. No provider data needs deletion.

After a reviewed future cutover, pause new guest access first, stop new ingestion and freeze both mutation paths. Export new catalogue changes and reconcile them back into the chosen authority before reopening the pilot writer. Record `rolled_back` in the mapping ledger. Re-enable a single writer only after checksum, selection and authorization parity is demonstrated. Retain private originals, derivatives, mapping rows and audit records for recovery. Reconnect or restore the applicable token encryption key if necessary.

Avoid destructive down-migrations against customer assets. Reverting application code is safer while additive schema and private objects are retained. Automatic provider cleanup, import reversal and key rotation require separate tested implementation. No cleanup job in this branch deletes customer originals.
