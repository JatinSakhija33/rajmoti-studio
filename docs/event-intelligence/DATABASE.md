# Database and indexed retrieval engineering

## Architecture audit

The reviewed canonical baseline is `c5efa7f348089776964710bedd13b4e5f3c2fe1f`. Inspected source includes all Supabase migrations, generated integration types, `docs/event-v2/schema-candidate.sql`, `docs/private-delivery/schema-rehearsal.sql`, backend `event-catalogue.js`, `event-projects-v2.js`, owner events/assets/storage/uploads APIs, guest session/matches/preview/download handlers and real PostgreSQL-engine test fixtures.

Canonical rehearsal SQL already defines persistent event/photo UUIDs, normalized collections, composite event-bound association foreign keys, locations, derivatives, durable jobs, guest sessions, grants and private audit records. Source presence alone does not establish live deployment. The earlier generic Drive JSON metadata checkpoint is excluded from the normalized release contract.

| Relation | Ownership and boundary |
| --- | --- |
| event_projects | Stable UUID and immutable public locator, lifecycle, customer/booking links |
| event_media_assets | Persistent photo identity and hash, immutable event association |
| event_asset_locations / event_media_derivatives | Private physical references independent of collection membership |
| event_collections | Event-bound UUID, opaque public ID, optional typed customer FK, request key/version |
| event_collection_assets | Many-to-many membership, manual source/actor/time provenance |
| guest_sessions / guest_asset_grants | Explicit expiring snapshot authorization with source-collection provenance |
| event_delivery_audit | Transactional private mutation and cleanup evidence |

## Implementation decisions

Reused canonical tables and existing authentication. Added forward `(event_id,collection_id,asset_id)` and reverse `(event_id,asset_id,collection_id)` B-tree indexes, keyset cursors, maximum 48-item pages and maximum 500-ID mutation batches. Bounded API JSON transport is independent of relational persistence. No unbounded photo-ID lists are stored.

Owner security-definer RPCs use explicit role checks, empty search paths, event/collection locks, version compare-and-swap and request-key idempotency. Direct authenticated collection mutations are revoked. Typed approval provenance labels historical rows `legacy` without inventing historical approvers. Photo identity and collection identity are immutable. The security workstream additionally restricts the existing admin role to the three verified approved emails.

Removing membership revokes the relevant source-session grants. Removing current publication membership revokes affected event grants. An AFTER DELETE trigger also handles privileged service cleanup and audit. Original/provider/preview records remain intact. Re-adding membership does not recreate grants. Publication and invitations query normalized membership directly and retain explicit snapshot grants. Future uploads require reviewed new authorization.

Archive pauses publication before the existing access-version trigger executes, records archived_at and preserves the QR locator. Restore leaves publication paused. Storage engineering owns early pending photo IDs, global physical object deduplication and verified ready state. Worker engineering owns scoped leases and versioned permitted analysis. Collection readiness checks reject pending assets when ingestion_state exists.

Rejected extra databases, vectors, embeddings, archive rescanning for retrieval, automatic biometric assignment, public provider links and additional frameworks. These add cost or privacy boundaries without serving direct approved membership retrieval.

## API contract

All endpoints require existing owner authentication and the event feature gate. POSTs require same-origin requests.

- `GET/POST /api/owner/events/:eventId/collections` provides cursor pages and request-idempotent creation with `name`, optional `customerId`, UUID `requestId`.
- `GET/POST /api/owner/events/:eventId/collections/:collectionId/assets` returns `{collection,items,cursor}` and accepts `action`, distinct `assetIds`, `version`, explicit `approved` for addition. Mutation returns `{changed,version,revokedGrants}`.
- `GET /api/owner/events/:eventId/assets/:assetId/collections` performs reverse indexed lookup.
- Collection `/publication` accepts `expiresAt`, `downloadsEnabled`, `approved:true`.
- Collection `/invitations` accepts `expiresAt`, returning one-time `{invitation,sessionId}`.

Event create uses v3 to preserve customer/booking/due/notes metadata. Legacy three-argument v2 creation remains compatible.

## Verification and recovery disclosure

The original implementation passed five synthetic PostgreSQL/PGlite regression tests in 12.083 seconds before workspace maintenance removed all `/tmp`, including unpushed source commits and raw benchmark artifacts. The reviewed source and tests were reconstructed from retained conversation in a workspace-backed recovery branch. The reconstructed five-test suite was rerun and passed all five tests, zero failures or skips, in 12.268 seconds using Node22.24.0. Its retained raw output is `database-regression.tap`. The reconstructed standalone SQL contracts also passed on real PGlite after canonical and extension SQL. Fresh integrated native PostgreSQL17 CI remains the million-photo gate.

The retained observations below describe executed pre-maintenance file-backed PGlite19 measurements. Their original raw JSON/plans were lost, so these numbers are retained observations and require new independently retained evidence before release performance claims.

| Photos | Associations | Ingestion ms | Warm forward Node/PGlite median ms | Reverse ms | Three tables/indexes bytes |
| --- | --- | --- | --- | --- | --- |
| 10,000 | 20,000 | 1,428.831 | 1.263 | 0.889 | 13,549,568 |
| 100,000 | 200,000 | 14,395.062 | 1.292 | 0.930 | 131,735,552 |

Dataset used 100 collections, two memberships/photo, 37-byte synthetic filenames, metadata-only photos and seven warm samples after VACUUM ANALYZE. Actual association plans used forward/reverse indexes. Reverse lookup could scan 100 collection labels. Sizes include only photo, collection and association relations with indexes. Provider locations, derivatives, jobs, originals, customer records, backups, network and HTTP are excluded.

The in-memory million-photo attempt was killed with exit137 after 100k. File-backed retry retained 10k/100k then failed ENOSPC on a shared 4.9GiB temporary filesystem, with approximately 2.6GiB disposable dataset/WAL. No million-photo result was produced. No further large local PGlite retry is planned.

## Reproduction and release gate

```sh
node --import ./tests/json-imports.mjs --test --test-concurrency=1 tests/event-collections.test.mjs
psql -v ON_ERROR_STOP=1 -f docs/event-intelligence/test-collections.sql
psql -v ON_ERROR_STOP=1 -f docs/event-intelligence/benchmark-collections.sql > security-results/event-collections-native.log
python3 scripts/benchmarks/check-collection-receipt.py security-results/event-collections-native.log --output security-results/event-collections-native.json
```

Benchmark only an isolated disposable PostgreSQL17 database with sufficient disk. Validator requires actual 10k/100k/1m rows, two memberships/photo, association-index plans and bounded pages. Warm SQL timings establish neither mobile speed nor hosted free-tier capacity.

Apply guarded canonical event/private delivery migrations before this extension, then storage and worker extensions. Apply the security allowlist before exposing owners. Shared test fixtures must avoid replaying older rehearsal definitions after promoted migrations. Root owns actual migration promotion and native CI evidence. No live schema changes, paid infrastructure or biometric activation occurred in this database workstream.
