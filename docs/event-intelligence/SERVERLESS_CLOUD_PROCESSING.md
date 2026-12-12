# Private cloud processing | Development review, 12 December 2026

The existing Docker HTTP worker runs quality analysis only. PostgreSQL owns job eligibility, identity, leases, attempts and completion. The studio PC may be off. Commercial onboarding and biometric processing stay disabled.

## Request and recovery contract

- Upload preparation can queue local work. The verified transition also inserts the required quality job in the asset transaction. The unique event, asset, kind and recipe key preserves an existing result. A failed insert rolls the transition back. Cloud claims require a ready asset and verified original on a connected provider outside its cooldown.
- Upload notification is a latency optimization. A timeout, HTTP 202, 429 or 503 leaves the response in queued_dispatch_pending. A 200 handshake reports dispatched. Only a database commit establishes completion. The legacy continue action returns status and never calls the processor.
- One HTTP request runs one bounded drain inside an isolated Python child. Each iteration claims a single job. The batch size defaults to 25. A failed or empty claim ends the drain. The request stops claiming at 90% of the default 240-second deadline. Linux terminates the child at the hard limit. The 5,000-job event guard still applies.
- The default semaphore permits one drain per worker process. Keep a single instance for this pilot. Saturated requests receive 429 and Retry-After. The event guard is process-local. SQL serializes claims, so multiple processes cannot own the same live lease.
- The event creator must have exactly one creation audit record and still be an approved administrator. Missing provenance needs review. Session upserts preserve identity across expiry and reject revoked sessions. Explicit revoke covers the cloud session. Pairing a local worker only supersedes prior local pairings.
- fetch_media requires eventId, assetId, jobId and leaseToken. A service-only SQL lookup binds the active cloud session, event, running job, current lease and verified location. Drive and OneDrive receive the recorded byte count and provider_version. SHA-256 covers the original and each fetched thumbnail.
- The original limit is 25 MiB and 40 MP for a configured cloud worker, 10 MiB locally. JPEG/PNG above 12 MP, WebP above 4 MP and originals above 10 MiB use the verified private preview for quality analysis. First analysis still reads and hashes the full original for metadata. Same-source recorded metadata can avoid that read. Preview input is limited to 300 KiB and 4 MP. The decoder writes a temporary JPEG up to 480 px. Preview-derived quality has lower detail than full-resolution analysis. The WebP header reader depends on the pinned Pillow 13 implementation.
- A 416 MiB address-space ceiling applies to the drain child. The parent, HTTP threads and container overhead also use memory. The deadline and lease expiry recover from a terminated decoder. The 90-second lease renews every 30 seconds. Jobs that exhaust attempts require operator retry.

## One optional schedule

The selected Free project's Extensions page listed pg_cron 1.6.4 and pg_net 0.20.4 as available for installation. No live configuration was changed. After separate review, rehearse the four 20261212 migrations on a matching staging schema before enabling the schedule. Pause dispatch during rollout and update Pages and Docker together because the old worker omits lease credentials.

1. Verify pg_cron, pg_net and Vault are installed. Provision a fresh random scheduler-only value of at least 32 characters as cloud_reconcile_secret in Vault and CLOUD_RECONCILE_SECRET in Pages. Keep the processor credential separate. Keep the service role inside Pages.
2. Review scripts/event-intelligence/install-cloud-reconciliation.sql. It pins the production Pages endpoint. For staging, substitute an approved isolated Pages URL and use isolated credentials. Apply once as the database operator. The migration itself installs no extensions or schedule.
3. Every minute SQL checks up to 500 asset IDs for absent jobs, closes up to 50 exhausted expired leases and rotates across events with eligible jobs. A full repair pass takes approximately one minute per 500 assets. Normal verification enqueues immediately. No eligible work produces no HTTP call. Pages rechecks eligibility and session authority before contacting Render. A missed HTTP request leaves the next tick able to retry.
4. Inspect cron.job_run_details and persisted processing counts. A successful schedule invocation means only that the SQL ran. Keep provider credentials, lease values, HTTP headers and exchanged media out of logs.
5. To pause, run `select cron.unschedule('studio-quality-reconciliation');` as the installing operator and disable cloud dispatch. Preserve the additive schema, archived files and completed jobs. Keep prior versions of Pages and Docker paired. Review any files over the old 10 MiB limit before rolling back application support.

## Evidence

At de62343 a real Python HTTP reproduction with 60 private preview jobs completed 25 and stranded 35 while reporting continuationDispatched=true. A fresh original run failed its first 25 reads because provider bytes were missing. Expired sessions returned HTTP 503 on a unique token hash. A 10,551,927-byte JPEG was rejected with HTTP 400.

On development, the real HTTP test completed 60/60 previews in three batches and 100/100 originals in four. It killed the worker before commit, expired the lease, checked stale reads and writes, restarted, retried after checksum failure, injected a late upload, simulated a cold dispatch timeout and removed a required job. The final original event had 104 completed jobs. Session expiry advanced by 150 seconds per original, covering 4 h 10 min of simulated aging. Native PostgreSQL 17 exercised 12 concurrent clients and 4 simulated hours. The large JPEG prepared with HTTP 201 and survived exact-byte verification and replay.

One isolated Linux loopback run used synthetic 3200 × 2400 files. Each timing includes a fresh drain and retrieval from the fixture. Linux child high-water figures can include inherited pre-exec memory.

| Format | Original bytes | Seconds | Child peak KiB |
| --- | ---: | ---: | ---: |
| JPEG | 15,182,049 | 0.488 | 89,044 |
| PNG | 23,049,735 | 0.493 | 110,496 |
| WebP | 23,040,218 | 0.474 | 287,264 |

Run npm test with the Python vision requirements installed. Run Python unittest discovery under genesis/vision and genesis/tests with the pinned AI test dependencies. Run scripts/event-intelligence/rehearse-postgres.sh only on a disposable loopback PostgreSQL database. Its cron, Vault and net fixtures execute the schedule body and capture outbound instructions locally. Live extension execution, provider latency, sustained real-time soak, Docker image startup, Render memory and cold-start behavior, and Cloudflare CPU headroom still need staging validation.
