# Local intelligence and durable processing

## Scope and inspected source

This work extends the canonical normalized event implementation from c5efa7f. The principal architect owns promotion of the additive SQL and integration with storage, collections, permissions and the existing admin interface.

Inspected files include `genesis/vision/quality.py`, `run_manifest.py`, `derivatives.py`, `face_pipeline.py`, `index_event.py`, `private_index.py`, `face-model-registry.json`, both vision requirements files, existing quality/sanitization/derivative tests, `functions/_lib/event-catalogue.js`, `vision-quality.js`, `security.js`, canonical event SQL, private-delivery SQL and their real-PostgreSQL-compatible fixture. The earlier JSON-based event-worker checkpoint was inspected as a reference. Canonical results use relational event/asset records.

The Windows/F-drive Photo Finder source, original customer photographs, studio laptop, Photoshop workload and connected private Drive/OneDrive accounts are unavailable in this execution environment. No claim of profiling those systems is made.

## Findings and decisions

- Existing quality metrics use Pillow and NumPy without pretrained models. The manifest runner has a metric cache, but traverses and hashes the selected archive on each invocation and lacks durable leased jobs.
- Existing derivative generation uses optional pyvips and separate outputs. The permitted local pipeline shares one bounded, orientation-corrected reduced decode for quality, safe metadata and a 480-pixel JPEG preview. Existing metric mathematics remains available through its original entry point.
- SQLite supplies durable local job state and content cache. Supabase remains the authoritative event, asset and processing-job store. SQLite state stays on the photographer's machine.
- Each server job binds an event UUID, asset UUID, original SHA-256, permitted kind and recipe version. The server reserves immutable photo identity before analysis. Analysis may overlap archival upload, while publication and guest retrieval require verified archived bytes and manually approved associations.
- The default worker count is one, with a hard maximum of two. Native math threads are limited to one, and the command lowers its own OS scheduling priority where supported.
- Face model imports, inference and automatic collection assignment are absent from the default worker. There are no face embeddings or person identifiers in its report schema.
- The existing face registry records YuNet and AuraFace revisions, checksums and candidate license labels, with `production_approved=false`. These remain local-evaluation candidates. Licensing provenance, consent, accuracy calibration, children's safeguards and independent privacy review remain gates before any sensitive feature can be enabled.

No new application frameworks, paid model APIs, cloud AI subscriptions, Rust or FAISS were introduced. Existing Pillow/NumPy provide the required permitted operations. A separate vector index would add work without improving indexed approved-collection retrieval.

Pillow's JPEG draft decoder supports reduced decode before loading. EXIF orientation is applied before derivatives are generated. The generated preview carries no source EXIF, GPS, XMP, camera serial number or comment. Originals remain byte-for-byte untouched. [Pillow image formats](https://pillow.readthedocs.io/en/stable/handbook/image-file-formats.html) [Pillow ImageOps](https://pillow.readthedocs.io/en/stable/reference/ImageOps.html)

## Interfaces and ownership

| Interface | Contract |
| --- | --- |
| `GET /api/owner/events/:eventId/worker` | Authenticated administrator status with independent queued/running/done/failed counts and worker connection/expiry state |
| `POST` to the same path | `action` is pair, revoke, enqueue or retry. Pair returns a private 30-minute event-scoped connection file. Enqueue/backfill and terminal-job retry are bounded to 500 records per request |
| `GET /api/owner/events/:eventId/analysis?after=<assetUUID>&limit=24` | Administrator-only persisted quality results, cursor pagination up to 50 rows, zero original-image reads |
| `POST /api/studio/worker` | Outbound bearer capability with ping, claim, heartbeat, finish, fail and complete actions |
| `genesis-media-v1` | SHA-bound ordinary metadata, numerical quality metrics, dHash and preview manifest |
| `genesis-preview-jpeg-480-v1` | Generated private JPEG, longest dimension 480, at most 300 KiB |
| `event_analysis_results` | One row per event, asset, kind and recipe with FK-enforced event scope and versioned results |
| Local SQLite | Per-event source inventory, immutable asset mapping, leased jobs, content/recipe cache and bounded perceptual review candidates |

The connection file contains a short-lived capability. Its token is stored hashed on the server. It conveys no Supabase service key, provider OAuth credential, provider folder identifier or local source path. The CLI accepts the file path, avoiding tokens in shell history. Normal operation permits only `https://rajmotistudio.in/api/studio/worker` and rejects redirects. Explicit `--allow-local-test` permits loopback HTTP for synthetic validation.

```bash
python genesis/vision/studio_worker.py --connection /private/event-worker.json --folder /private/event-originals --state /private/event-worker-state
```

State and generated previews must be outside the originals directory. On POSIX the state directory is 0700 and database/connection files are 0600. Windows scheduling and account/file ACL behavior still require validation on the studio PC.

## Durable behavior and security

Server claims use SKIP LOCKED and fresh UUID lease tokens. Leases are 90 seconds by default, with 30-second heartbeats and a 30–300-second validated SQL bound. Expired work is reclaimable. Attempts are bounded by the canonical job row and transient failures use capped backoff. Explicit administrator retry resets terminal ordinary jobs. A newly authorized remote claim can reset corresponding failed local state.

Local claims run under SQLite immediate transactions. A process can be terminated after claiming work and a fresh process can recover the same persistent job with a new token after expiry. Stale tokens cannot heartbeat or finish. Local completion follows remote acknowledgement. The server accepts an identical repeated acknowledged finish from the original scoped worker and completed lease, supporting a lost response without duplicating results.

Claim, heartbeat, finish and enqueue lock the event row before job rows. Archive transitions serialize on that row. Archived events reject worker completion and new work. The security reviewer inspected this ordering after identifying and correcting an earlier lifecycle race.

Every request rechecks capability expiry/revocation and the administrator owner's current role. Integrated `has_role` must require confirmed exact allowlisted email and the existing admin role. A capability cannot grant gallery access, modify publication or assign collections. Similarity suggestions never authorize photographs.

The API reconstructs nested result fields from strict allowlists. Hidden biometric arrays, GPS, source paths, arbitrary model labels and unsupported fields fail validation. SQL verifies event, asset, canonical hash, recipe and live lease again before transactional result upsert and job completion. RLS denies customer/anonymous access to worker sessions and results. Only administrators can retrieve persisted ordinary results.

Source containment rejects absolute paths, parent traversal, symbolic links, linked parent directories and supported Windows junctions. Each newly claimed source is SHA-256 checked. Warm inventory fingerprints avoid rehashing unchanged files during discovery, while actual new processing revalidates original bytes. Preview cache hits verify the generated preview checksum. Pixel count, byte size, formats and animation are bounded before processing. HTTP request and response bodies have explicit limits.

Exact duplicates reuse a content/recipe cache. Perceptual candidates use six indexed dHash bands and Hamming distance at most five, with bounded 256-row candidate windows and a truncation indicator. They are review hints with no calibrated identity or subject-quality claim. Hash identity is never used to merge distinct event authorization scopes.

## Changes

- Shared reduced-decoding metrics in `quality.py` and `media_pipeline.py`.
- Durable SQLite inventory, jobs, leases, retry, cache and duplicate candidates in `local_queue.py`.
- Authenticated outbound CLI in `studio_worker.py`.
- Owner worker, analysis and scoped worker API handlers with strict shared validation.
- Additive worker sessions/results tables, asset-ingestion enqueue trigger and scoped service-only RPCs in `worker-schema-extension.sql` for principal-architect promotion.
- Synthetic Python and real SQL/API negative regression tests.
- Reproducible loopback import-to-analysis benchmark.

## Executed validation

Fresh reconstruction tests passed after host pruning removed the original temporary worktrees. The recovery source is checkpointed in ordinary Git commits. The earlier measured runs are superseded below by fresh persisted benchmark evidence.

| Command | Actual result |
| --- | --- |
| `python -m unittest discover -s genesis/vision -p 'test_quality.py' -v` | 2 passed |
| `python -m unittest discover -s genesis/vision -p 'test_local_queue.py' -v` | 6 passed in 0.079 seconds |
| `python -m unittest discover -s genesis/vision -p 'test_studio_worker.py' -v` | 3 passed in 0.176 seconds |
| Node 22 with `--import ./tests/json-imports.mjs --test tests/event-worker.test.mjs` | 3 passed in 8.20 seconds |
| Full Python discovery with existing pinned pyvips binary dependency installed | 17 passed in 1.597 seconds |

The tests cover original preservation, metadata-free previews, unchanged metric behavior, incremental discovery, idempotent insertion, cache reuse, modified-source rejection, path containment, event-scoped duplicate hints, capability rejection, cross-event claims, stale leases, archive closure, removed admin role, hash-bound result commit, identical replay, persisted cursor reads, terminal retry and absence of publication/grant side effects.

The process-recovery regression launches and terminates a real subprocess holding a durable lease. It advances the test clock past lease expiry before recovering. Its timing demonstrates test execution. Production lease-expiry duration is governed by the configured lease and heartbeat settings.

A complete Python discovery initially passed 13 tests and failed importing the pre-existing derivative suite because pyvips was absent. Installed the existing pinned `pyvips[binary]==3.2.0` into a workspace test dependency directory, then full discovery passed 17 tests in 1.597 seconds. The standalone quality path needs Pillow and NumPy only. The full-suite command used `PYTHONPATH=/workspace/scratch/d9faf623915f/worker-python-deps python -m unittest discover -s genesis/vision -p 'test_*.py'`.

## Measured performance and requests

Fresh execution-host measurements use deterministic synthetic 1024×768 random JPEGs, no people, one worker, a loopback HTTP private sink, streamed original transfer, actual local worker, numerical analysis, generated previews, local commit and server-message acknowledgement. Inputs are generated before timing. The synthetic provider/server contract is emulated in the benchmark. Separate real SQL/API regressions execute the normalized lease/result functions.

| Photographs | Original bytes | Transfer seconds | Import to analysis-ready seconds | Worker seconds | Preview bytes | Peak process RSS KiB | Warm inventory seconds |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 10 | 5,949,599 | 0.0582 | 1.0965 | 1.0383 | 734,203 | 57,848 | 0.0018 |
| 50 | 29,747,639 | 0.2769 | 4.0537 | 3.7767 | 3,671,742 | 58,128 | 0.0118 |
| 100 | 59,492,684 | 0.5171 | 8.2138 | 7.6965 | 7,343,308 | 58,408 | 0.0127 |

All runs completed every job with zero failed jobs, exactly one archived original per synthetic source, one preview per content hash and unchanged originals. Warm inventory hashed zero bytes. Preview overhead was approximately 12.3% of original bytes on this synthetic high-noise dataset. Real event image compressibility changes that proportion.

Worker HTTP calls per batch are N+1 claims, N finishes, one ping and one complete, plus heartbeats for jobs exceeding 30 seconds. The benchmark records N synthetic upload requests separately. Each API handler may make multiple Supabase requests, and real provider resumable upload requests are accounted for by the storage implementation. No cloud throughput or capacity estimate is derived from loopback timing.

The execution host reports Python 3.12.16, Pillow 13.0.0, NumPy 2.3.5, Linux 6.18.64, AMD EPYC 7763 and nine visible CPUs. Benchmarks used default single-worker execution. Studio i5/8 GB, concurrent Photoshop and Windows performance remain unmeasured.

```bash
python scripts/benchmarks/local-intelligence.py --count 10
python scripts/benchmarks/local-intelligence.py --count 50
python scripts/benchmarks/local-intelligence.py --count 100
```

The raw JSON files alongside this report preserve exact counts, original-preservation checks, request counts, RSS and timings. They contain synthetic records only.

## Limits and remaining configuration

- The analysis recipe supports single-frame JPEG, PNG and WebP originals up to 10 MiB and 40 million pixels. RAW, HEIC, TIFF, video and larger files need a separately tested processing recipe. The worker never rewrites a rejected original.
- The generated local preview currently stays in private local state. Browser ingestion independently creates and privately archives its provider preview. Remote preview-manifest results alone do not establish a verified provider location. Integrating worker-generated preview transfer should reuse the existing authorized storage path before replacing that flow.
- Folder discovery is incremental per worker launch. Continuous filesystem watching is outside this foundation. Gallery/collection retrieval uses relational records and never invokes the inventory runner.
- Original upload and analysis jobs are independently represented. The benchmark transfers before processing to measure a reproducible sequential baseline. Production overlap and actual memory-card throughput require studio hardware testing.
- Capabilities expire after 30 minutes and are revoked on normal worker completion. Long batches require a fresh administrator pairing. Customer data and credentials must remain out of pairing diagnostics.
- Local cache retention is explicit private state on the studio disk. This release has no automatic disk-pressure eviction. Interrupted writes can leave an unreferenced generated preview, while original files remain unchanged. Back up the SQLite state and apply operator retention rules for temporary derivatives.
- The available worker connects only to the production hostname unless explicit loopback testing is selected. A future staging hostname needs a deliberate allowlist extension.
- Live Google Drive and OneDrive throttling, OAuth refresh, archive readback and concurrent mobile access need separately authorized provider tests. This module activates no provider, billing or R2 service.
- Applying the additive migration, the exact-email role predicate and the existing event feature flag is an integration prerequisite. The principal architect owns backup, migration rehearsal, release gating and deployment.

## Combined normal-entry worker validation

Executed `node --import ./tests/json-imports.mjs tests/event-intelligence-worker-browser-bridge.mjs` against the integrated local HTTP server and complete migrated SQL fixture. The run passed in 4.53 seconds including fixture initialization. It created an event through the owner HTTP handler, selected a synthetic private Drive account, reserved a canonical original, downloaded a scoped pairing file and asynchronously launched the actual Python CLI. The CLI communicated over HTTP with the production worker handlers, claimed a real PostgreSQL job and committed strict analysis while archival state remained pending. The same test then streamed original and preview through the existing authenticated resumable-upload handlers and verified provider-file identity, byte hash, ingestion readiness and unchanged event URL. Publication remained coming soon, guest grants stayed empty and the local original was unchanged. Provider HTTP/OAuth alone were synthetic. No live cloud account was used.

The bridge has a 30-second child-process budget and cleans up its private connection file, originals and state. Its sanitized evidence is written to `security-results/private-gallery/python-worker-bridge.json` by the integrated test server. The Python subprocess runs asynchronously so Node can continue serving its requests.
