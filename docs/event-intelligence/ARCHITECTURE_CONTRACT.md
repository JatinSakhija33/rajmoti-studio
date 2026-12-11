# Event intelligence integration contract

Reviewed 11 December 2026 against existing private-provider branch c5efa7f348089776964710bedd13b4e5f3c2fe1f. Preserve existing React/Vite/TanStack cream-and-green administration, Cloudflare Pages Functions, Supabase, commerce and portfolio. This extends the current website.

## Source map

| Subsystem | Existing implementation | Integration |
|---|---|---|
| Event lifecycle | functions/api/owner/events.js, functions/e/[publicCode].js | Empty events, immutable locator, pre-event page, invitation-authorized delivery |
| Metadata | docs/event-v2/schema-candidate.sql and docs/private-delivery/schema-rehearsal.sql | Promote guarded additive migrations, retain existing customers/bookings |
| Providers | functions/_lib/providers and storage-connections.js | Drive and OneDrive private OAuth, resumable transfer, independent readiness |
| Authorization | security.js, use-auth.tsx, has_role and guest grants | Verified three-email eligibility plus existing admin role, current per-photo grants |
| Processing | genesis/vision, event_processing_jobs | Non-biometric versioned results and scoped outbound durable worker |
| Legacy delivery | event-galleries.js, event-gallery/[id].js | Preserve existing compatibility, R2 remains optional |

## Invariants

- `event_projects` owns immutable event UUID/public code. QR is a locator and carries no photo authorization.
- `event_media_assets` owns persistent event/content identity. `event_asset_locations` owns private provider file IDs. Originals remain immutable.
- `event_collection_assets` stores normalized many-to-many rows with event-isolated foreign keys and forward/reverse B-tree indexes. No stored unbounded photo arrays.
- Shared physical objects are reserved by provider connection, content hash and variant. Collection membership never copies originals. Legacy objects require adoption before reuse.
- Approval is manual and pseudonymous, with typed provenance. Analysis results cannot publish, identify people or grant access.
- Jobs use current-owner authorization, scoped pairing, leases and heartbeat. Completion checks immutable photo/hash/recipe plus current lease.
- Only confirmed Auth emails jatinsakhija@gmail.com, rajmotistudio@gmail.com and pankajsakhija44@gmail.com with existing admin roles qualify. Registration grants no role. No additional role grants are authorized.
- New ingestion, association/publication and worker processing stop on archive. Already verified transferred bytes may receive private metadata-only finalization to prevent orphan storage.
- R2, biometric processing and optional Genesis paid/experimental services stay disabled. No billing/card actions.

## Ownership and recovery

Root owns shared contracts, migration ordering and integration. Six actual independent specialists consolidate the requested roles into lifecycle/frontend, storage, database, intelligence/worker, security and performance/release workstreams.

A workspace restart removed temporary unpublished worktrees during integration. Recovered source and fresh test results must be distinguished from retained pre-restart observations. Raw lost benchmark outputs cannot serve as current reproducible evidence. Publish append-only review checkpoints to preserve recovered work. Production deployment and real provider/studio-PC validation remain separate gates.

## Deployment boundary

A read-only official Supabase dashboard query on 11 December observed PostgreSQL 17.12, 43 public tables, 43 with RLS, zero canonical event tables, zero storage buckets, one existing verified allowed admin and no other admin roles. Connector access denied that project, while the dashboard session was authenticated. Existing migration history is not assumed applied in production. Never replay historical migrations blindly against this project. Capture a fresh restricted schema/function backup and reconcile the ledger before applying only reviewed additive changes.

Synthetic provider and local browser results do not establish live Drive/OneDrive throughput, account quota or Cloudflare deployment readiness. Keep the production site unchanged until exact-head acceptance and configuration validation are complete.
