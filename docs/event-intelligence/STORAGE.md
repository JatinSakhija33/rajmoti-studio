# Private archive storage engineering

## Verified implementation map

The canonical `c5efa7f` source already contains normalized event projects, media assets, derivatives, locations, storage connections, event storage roots, upload sessions, guest sessions and asset grants. Provider adapters live under `functions/_lib/providers`. The legacy `event-drive-callback.js` and `/api/events/*` flows coexist with normalized `/api/owner/*` routes. The root architecture contract selects the normalized event schema. The earlier generic metadata checkpoint is excluded.

Files inspected include `storage-connections.js`, `event-uploads.js`, `guest-delivery.js`, `provider-ingest.js`, `image-validation.js`, `image-preview.js`, `webp-preview.js`, all provider adapters, owner storage/event/upload routes, both callback paths, event/private schema candidates, fixtures and regression tests.

## Implementation and interfaces

| Area                | Contract                                                                                                                                                                                                                                                                                       |
| ------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Google OAuth        | Existing `drive.file` scope, PKCE, one-use state, encrypted refresh tokens. R2 contributes no authorization dependency.                                                                                                                                                                        |
| Registered callback | Drive defaults to `/api/event-drive-callback`. Normalized 64-hex state delegates to the canonical handler. Legacy state handling remains available. `EVENT_DRIVE_CALLBACK_PATH` accepts only this path or `/api/storage/callback/drive`.                                                       |
| OneDrive            | Existing Graph app-folder adapter retains `offline_access User.Read Files.ReadWrite.AppFolder`. Personal account write, permission-listing and resumable-upload capability remain untested against a real account. Scopes are never widened automatically.                                     |
| Connection health   | Owner `POST /api/owner/storage-connections` with `{action:"test",connectionId}` checks the private root and quota. Returns `status`, `checkedAt`, `health`, normalized `quota`, `r2Optional:true`. A OneDrive root read returns `writable:null` until an upload demonstrates writes.           |
| Canonical photos    | Upload preparation returns a persistent `assetId` immediately and creates the canonical photo with `ingestion_state=pending`. Existing rows default to ready. Verified completion atomically records locations and marks ready.                                                                |
| Physical objects    | `event_storage_objects` has unique `(connection_id,sha256,variant)` and unique registered provider file identity. Event assets reference these immutable objects. Collection membership never copies originals.                                                                                |
| Recovery            | Physical-object leases fence concurrent uploads. Encrypted resumable capabilities bind to physical IDs. Drive reserves its provider file ID before upload initialization. Recovery inspects provider-confirmed offsets and deterministic filenames. Expired leases are reclaimable.            |
| Provider failures   | Drive storage exhaustion maps to 507. Daily/download/rate limits map to 429 and persist Retry-After. Safe reads allow one retry when the delay fits the 1.5-second budget. Mutations have no automatic replay.                                                                                 |
| Private permissions | Drive requires an explicit permission list without anyone/domain grants. OneDrive inspects up to three permission pages and rejects anonymous/organization links. Metadata/version checks precede byte retrieval. Preauthorized OneDrive transfer URLs never receive OAuth bearer credentials. |
| Owner media         | `/api/owner/events/:eventId/assets/:assetId/preview` and `/download` bind the exact event and ready photo, including unpublished owner review. They stream through the backend with safe filename, MIME, private no-store headers, Range, opaque ETag, X-Photo-Bytes and If-Match.             |
| Guest media         | Existing `/api/guest/matches`, `/api/guest/assets/:assetId/preview` and `/download` retain session, publication, event and asset-grant authorization. QR or photo similarity cannot authorize access.                                                                                          |
| Archive             | New reservations and transfer chunks pause. Fully copied pre-archive reservations can finalize private metadata under current leases. Event-before-upload row locks serialize lifecycle checks. Finalization creates no approval, publication or guest grant.                                  |
| Request budget      | Five-second/1 MiB stream authorization checks remain. Guest streams allow 20 rechecks and owner streams 8. Exhaustion cancels upstream. Segmented Range recovery supports long slow downloads without loosening the revocation interval.                                                       |

The additive SQL is `storage-schema-extension.sql`. Root promotes it to an ordered migration after independent verification. It adds columns, one private physical-object table, indexes, immutable identity constraints and RPCs. Physical claim/checkpoint/verify/commit functions are service-only. The owner reservation function also requires administrator authorization. Service-role deletion of physical-object rows is unavailable.

The shared reservation returns `{asset_id,original_object_id,preview_object_id}` and persists those references in upload sessions. The commit checks expected SHA-256, size, MIME, variant, provider file ID, version and connection identity before recording `event_asset_locations.storage_object_id`.

Deduplication covers registered shared ingestions within a connection. `drive.file` cannot enumerate arbitrary pre-existing account files. Verified legacy originals are detected through existing metadata and block another physical upload until an authorized manifest-adoption path is implemented. Unindexed files elsewhere in the existing 5 TB account remain outside this guarantee. No automatic original deletion or public sharing is introduced.

## Dependencies and rejected alternatives

The implementation reuses existing Supabase relations, provider abstraction, incremental Noble hashing and bounded media validation. No dependency or framework was added. R2, B2 and cloud AI remain disabled in this workstream. Biometric flags remain off.

Whole-account enumeration with broader OAuth scope was rejected because it requires additional authorization and cannot be inferred from existing `drive.file` access. Error fallback to public Drive links or a paid provider was rejected. Lengthening authorization intervals to accommodate slow transfers was rejected. Backend streaming and version-bound client Range recovery preserve the current revocation checks.

## Verification

```sh
node --import ./tests/json-imports.mjs --test --test-concurrency=1 tests/private-provider-adapters.test.mjs tests/private-provider-upload.test.mjs tests/private-storage-hardening.test.mjs tests/shared-private-storage.test.mjs
```

The fresh post-recovery integrated run passed all 31 tests with zero failures and zero skips in 49.496 seconds. It included the four suites above plus `private-provider-gallery.test.mjs` and `event-v2-schema.test.mjs`, using the root canonical source, full migration history, current database/worker integration and verified administrator fixtures. The log is `storage-recovered-integrated.log` in the shared workspace. Recovered standalone adapters and hardening suites also passed 7 and 8 cases respectively.

Host maintenance removed the earlier temporary worktrees and logs. Recovery reconstructed source from retained conversation evidence into the persistent workspace and checkpointed incremental commits through root. Release conclusions rely on the fresh integrated run.

The actual Pages-handler tests use PostgreSQL/PGlite with synthetic provider HTTP boundaries. They cover JPEG/WebP previews, checksum corruption, confirmed-offset replay, idempotent commit, two-event physical dedup, pending-to-ready state, archived private finalization with no provider create/PUT, denied private metadata access, immutable provider ID, physical deletion denial, expired lease recovery, bounded retry, quota errors, ACL checks, callback allowlisting, owner event binding, Range/If-Match, stream cancellation, revoked refresh fencing and legacy duplicate-upload blocking. The connection-check handler verifies a synthetic private root and synthetic quota without an R2 binding.

The two-event test reserves exactly two physical rows before transfer and creates four logical location references to those rows. Second-event completion creates zero additional provider objects. This is synthetic-boundary evidence. It makes no claim about live provider latency or capacity.

The FinOps agent previously drove the actual delivery helper with virtual bandwidth and numeric streams. For 10 MiB at 128 kbit/s, the bounded full-request strategy completed through 7 authorized suffix requests with at most 21 authorization RPCs per request. Fixed 512 KiB segments used 20 requests with at most 8 authorization RPCs each. The source-derived worst successful OneDrive path includes 21 provider/retry/throttling requests and 3 refresh requests, keeping the complete guest/owner accounting at 46 subrequests with the 20/8 guard caps. The FinOps workstream must regenerate its source digest and evidence after recovery. These are deterministic request-budget measurements, with live edge/provider performance still untested.

## Configuration and remaining limits

Real provider OAuth credentials and Drive/OneDrive test accounts were unavailable to this workstream. No provider folders, ACLs, accounts, subscriptions or billing settings were changed. Register the exact selected callback, configure encrypted token keys and provider OAuth clients, apply the reviewed migration, then connect authorized staging accounts. Measure API calls, throughput, token rotation, throttling, concurrent guests and mobile latency separately for each provider before capacity promises.

The inherited browser gateway limits originals to 10 MiB, previews to 300 KiB and chunks to five provider alignment units. RAW/video and larger originals need a separately authorized direct local-worker transfer contract before pilot expansion. Avoid routine large-original proxying through Pages and broad OAuth disclosure. This implementation does not claim delivery capacity for the complete 5 TB archive.

Original verification re-reads each new physical file once with incremental hashing and bounded header capture. Generated previews use existing metadata-stripping validation. Reused verified objects check current private ACL and provider version before using their certificate. Provider readback and thumbnail storage overhead belong in live account benchmarks.

Backups must include normalized metadata, encrypted provider tokens and versioned encryption keys. Physical files can span events. Event deletion or archival must preserve shared originals. A dedicated reference-aware retention/adoption tool remains future work. Rollback pauses ingestion and restores source while retaining private files and additive schema. Never drop populated physical tables or identity constraints during rollback.

## Official documentation

- Google resumable upload and 256 KiB alignment. https://developers.google.com/workspace/drive/api/guides/manage-uploads
- Google Drive quota and permission errors. https://developers.google.com/workspace/drive/api/guides/handle-errors
- OneDrive resumable sessions, 320 KiB alignment and preauthorized URLs. https://learn.microsoft.com/en-us/graph/api/driveitem-createuploadsession?view=graph-rest-1.0
- Microsoft Graph throttling and Retry-After. https://learn.microsoft.com/en-us/graph/throttling
- Microsoft app-folder scope and Personal account context. https://learn.microsoft.com/en-us/graph/onedrive-sharepoint-appfolder
