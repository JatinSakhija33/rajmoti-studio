# Recovered integration security review

Reviewed 11 December 2026. Integration HEAD at the review was `56de783e770b09663953ab13bca3c1c050f77ea4`. Fingerprints below identify the inspected bytes. Later edits require fresh review of affected contracts.

## Fresh verification

The security recovery branch executed the following against the reconstructed authorization source and actual migration history.

- Full native suite passed 127 of 127 in 31.59 seconds, with zero failed or skipped tests.
- Targeted authorization, database and signed Cloudflare JWT suite passed 13 of 13.
- TypeScript checking passed.
- Explicit production demo build completed in 20.15 seconds with the existing chunk-size warning.
- Official headless Chrome executed all three demo admin entry-point checks successfully. A forged stored session with an approved confirmed email and admin metadata gave no access. Zero privileged remote requests and zero page errors were observed.

The integrated worker result parser was independently executed. One permitted quality result passed. Five variants carrying top-level faces, nested embeddings, GPS, a preview source path and an unapproved model were rejected.

## Integrated source review

The restored administrator checks require exactly the approved three addresses, fresh verified email and the existing database role. Registration stays profile-only. Cloudflare Access must satisfy the same current database eligibility check.

The recovered collection migration retains event-scoped source provenance and deletion-trigger revocation. Published-membership removal revokes all affected guest grants. Source-collection removal revokes grants from that source. This includes direct privileged cleanup.

The storage migration now locks the event before locking and rereading the upload. Reservation is denied after archive. Private finalization requires the pre-archive reservation, current lease and verified immutable original/preview references. It creates no association or guest grant. Worker completion has a separate archived-event denial.

Worker enqueue, claim, heartbeat and finish acquire the event row before job mutation. Event-specific capabilities additionally revalidate the pairing owner's current admin role. Result fields cannot publish photographs or approve collection membership.

The current recovered stream caps are 20 guest rechecks and 8 owner rechecks. Exhaustion fails closed and requires explicitly authorized Range continuation. These values supersede the initial draft limits in the historical workstream review. Native-browser automatic resume, live provider throughput and managed-service migration execution remain unverified by this workstream.

Recovered specialist database/worker/storage regression suites remain subject to the coordinator's integrated acceptance run. This source review adds no live mutation or billing change.

## Source fingerprints

| File | SHA-256 |
|---|---|
| `functions/_lib/security.js` | `c47b5176e72b25fee442589fcf7592237493615afed709844a13db772e9626bc` |
| `src/lib/use-auth.tsx` | `2c5abc967032105d10591a72b3eb6307f22d5d4b76980c365e8bb8445e501b70` |
| `supabase/migrations/20261211160000_rajmoti_admin_allowlist.sql` | `cc4551fa637be19b58a5b850f34390de0ad1555e25cd26178ffa00ba25191398` |
| `supabase/migrations/20261211170000_private_event_foundation.sql` | `6c237c1cb20bba09568a9e089110b4a18613f649e9c4a56fcae37e43aa10c4f0` |
| `supabase/migrations/20261211171000_event_collections.sql` | `f0f79a5fc69857e945c89f1c192ad9e275897c441ab2ff4bf0718b1a92587ac6` |
| `supabase/migrations/20261211172000_private_shared_storage.sql` | `8fb261d7d4f28a10e565c919ab07c63629b7574a6f81310fa2e4978bdc2b8a2f` |
| `supabase/migrations/20261211173000_local_quality_worker.sql` | `e74bc62682a437ddfb938ba135aba1f264e87b25d48bab9e0c4c6f708d59ce0f` |
| `functions/_lib/event-worker.js` | `5d76913fd7258e98143ecbf30a8abf1e05cd7141a283fea7787abf022a43f247` |
| `functions/_lib/guest-delivery.js` | `0e6a0b9c8746cfa306ebc4a1c3867c2ab5808dec9e6a19e037025305c52c3b7c` |
| `functions/_lib/owner-media.js` | `2ebfde216146d549729619aa3b231a33808ddd002356dd02151ed5cd7cb4e4f9` |
| `functions/_lib/shared-storage-uploads.js` | `6f6038077f884eeef362ec257a66e322638f7e8e9f4547a0475c6cf8d3c9d195` |
| `functions/api/studio/worker.js` | `e241a022124f3a9bdd15773fc13908075b7e43e598e93dc391bdd62b1f2034b5` |
