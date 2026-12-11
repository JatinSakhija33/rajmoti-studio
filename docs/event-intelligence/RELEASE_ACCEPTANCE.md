# Event intelligence release acceptance

Reviewed 11 December 2026. Review branch `feat/event-intelligence-20261211`, draft PR #33. Integration extends the existing Rajmoti Studio application. Production remains on its existing deployment. The latest new migrations and exact-email predicate have not been applied live in this pass.

## Verified architecture and evidence

The architecture contract and specialist reports list actual inspected files, design decisions, interfaces, rejected alternatives, commands, results and limits. Six independent specialists consolidated the requested lifecycle/frontend, storage, database, AI/worker, security and FinOps roles with the root architect. The FinOps specialist completed initial measurements before a usage limit. Root completed the final native PostgreSQL, shaped-mobile and release verification.

| Acceptance | Observed synthetic validation |
|---|---|
| Empty event | Existing owner handler creates a persistent event before storage or photographs |
| Persistent QR | Real Chromium exports SVG, PDF and 1800×2190 PNG containing the permanent event locator |
| Pre-event page | Same public URL opens a holding page with zero photographs/provider reads |
| Drive without R2 | Owner connection readiness and PKCE OAuth initiation succeed without R2. Real provider consent remains untested |
| Authorized upload | Real handlers archive synthetic JPEG/WebP originals and generated previews through emulated official private Drive APIs |
| Provider IDs and integrity | Persistent asset IDs, provider IDs/versions and readback hashes are verified. Physical reservations prevent repeated registered originals |
| Local processing | Actual Python CLI communicates outbound through HTTP worker handlers to migrated PostgreSQL. Quality result commits while archival is independently pending |
| Many-to-many approval | Browser creates manual collections, associates the same asset twice without another original, and verifies reverse lookup |
| Indexed retrieval | Native PostgreSQL 17 EXPLAIN ANALYZE/BUFFERS proves forward/reverse association indexes at 10,000, 100,000 and 1,000,000 photos |
| Additional uploads | The event UUID/public code remain stable. Approval, publication and recipient grants stay explicit |
| Interrupted upload | Resumable status, lost-response recovery, immutable identity and fenced leases pass regressions |
| Terminated worker | A real subprocess is terminated. Durable SQLite jobs recover after an explicitly advanced lease-expiry test clock |
| Cross-event denial | Guest/admin/worker/association negative tests reject cross-event identifiers and manipulated requests |
| Consistent removal | Removing membership revokes source grants transactionally and preserves original provider references |
| No paid activation | No R2/billing/subscription/card or paid-AI activation action was performed. Provider account billing inventories were not independently audited |

Current native suite passes 154/154 before final metadata-only report edits. Storage/gallery targeted suite passes 31/31, Python vision 17/17 and Genesis 7/7. Real-browser gifting checks pass 13 stages, connection checks 5, event/guest workflow 14, demo-admin denial 3, and QR export. TypeScript, Vite and actual Cloudflare Functions compilation pass. Existing Vite chunk-size warnings remain. Exact-head hosted CI results are recorded on PR #33.

The combined worker receipt and browser workflow JSON in `evidence/` contain synthetic identifiers only. All raw benchmark classifications distinguish loopback/emulated provider boundaries from live service behavior.

## Capacity and cost

Native PostgreSQL 17.12 inserted one million photos and two million associations. Three measured relation sizes total 1,320,624,128 bytes. Whole fixture database size is 1,721,579,187 bytes, including one million queued quality jobs using 388,890,624 bytes. Warm forward/reverse owner SQL medians are 0.135 / 0.074 ms for bounded pages. These timings exclude gateway, provider and network. Synthetic metadata insertion across all stages took 371.735 seconds and includes actual database triggers.

Supabase Free currently includes 500 MB for the entire database. This benchmark exceeds that allowance. Keeping active pilot metadata bounded, reviewing queue/audit retention and measuring actual remaining project space are required before growing the real archive. No infrastructure plan was upgraded. The observed public-relation footprint from the live read-only inventory is not the full database size.

Cloudflare Free currently documents 100,000 requests/day, 10 ms CPU, 128 MB isolate memory, 50 external subrequests/invocation and 6 simultaneous outgoing connections. Private streams cap authorization rechecks at 20 guest / 8 owner with 5-second cadence. Source-derived worst-case provider/retry/auth accounting is 46 subrequests. Segmented 512 KiB browser downloads reduce slow-transfer rechecks. Real Cloudflare CPU/budget enforcement still requires deployed staging evidence.

Google Drive Standard Tier carries no Cloud billing charges under current official documentation, with published quotas and an April 2027 quota-policy transition. Account-specific limits and existing subscription utilization remain unverified. Microsoft Graph requires respecting 429 / Retry-After and reducing request frequency. Neither storage account has been benchmarked live. R2 remains optional and disabled.

Official references checked 11 December 2026 are at the ends of this paragraph. [Supabase pricing](https://supabase.com/pricing) · [Cloudflare limits](https://developers.cloudflare.com/workers/platform/limits/) · [Drive quotas](https://developers.google.com/workspace/drive/api/guides/quotas) · [Graph throttling](https://learn.microsoft.com/en-us/graph/throttling)

## Mobile measurements and selected optimization

Real Chromium used a 390×844 viewport, 150 ms simulated latency and 4× CPU slowdown with three fresh contexts at each speed. Each synthetic private preview was 480×640 and 170,697 bytes. The application served 24 cursor records initially. No original was downloaded before user intent, and there were zero page errors.

| Shaped download speed | Baseline first-preview median | Two-at-a-time preview median |
|---|---|---|
| 512 kbit/s | 12.163 seconds | 6.878 seconds |
| 2 Mbit/s | 3.886 seconds | 2.441 seconds |

The selected change caps simultaneous preview loading at two, with one when Save-Data is active. It preserves near-viewport observation and cursor paging. The final benchmark checks that served guest-module bytes match current source and records their SHA-256. The earlier baseline lacks that digest. Three local samples with emulated provider responses establish this fixture comparison. Actual Drive and OneDrive latency, concurrent capacity and Cloudflare CPU remain unmeasured. Existing browser workflows passed again after rebuilding the optimized source.

Reproduce with the normal synthetic browser build, then `EDGE_PATH=<local Chromium> SECURITY_DIST_DIR=<browser build> node --import ./tests/json-imports.mjs scripts/benchmarks/mobile-gallery.mjs`. Final and baseline JSON are saved in `evidence/`.

## Configuration and unresolved limits

- Production needs reconciled migration history and a fresh restricted schema/function backup. The selected project has no canonical event tables in the observed live inventory. Never replay historical migrations blindly against it.
- Apply only the reviewed additive migrations in order. The foundation refuses pre-existing candidate event tables to prevent accidental drift. Existing customers, commerce, notes and role rows remain preserved.
- Configure existing server Supabase credentials, server-only storage encryption key, Google OAuth client and registered callback. Existing Google callback defaults to `/api/event-drive-callback`. OneDrive uses its separate callback. R2 is unnecessary for event archival.
- Activate the existing event feature flag only after database, OAuth and authorization checks. Keep recognition/model/biometric gates off.
- The three eligible email addresses still need their existing explicit admin roles and verified Auth emails. This change grants no new role automatically. Public account or studio registration cannot enter Rajmoti administration.
- Current ordinary-media recipe handles single-frame JPEG/PNG/WebP up to 10 MiB and 40 MP. RAW, HEIC, TIFF, video and larger originals need another tested recipe. Rejected originals remain unchanged.
- Physical deduplication covers registered objects within the same provider connection/hash/variant. Unadopted legacy files are blocked from copying and require manifest reconciliation.
- Worker previews currently remain in private local state. Browser ingestion generates and archives private provider previews. A future worker-preview transfer must reuse authenticated storage verification.
- Real Drive/OneDrive OAuth refresh, private folder capabilities, concurrent mobile throughput, quota/backoff, studio i5 / 8 GB performance, Photoshop coexistence and the original Windows PhotoFinder.py were inaccessible. No face model is downloaded or activated by ordinary quality processing.
- Capabilities expire after 30 minutes. Local cache/SQLite retention requires explicit operator maintenance. Production backup restoration remains untested with live data.

## Rollback

Keep the previous Cloudflare Pages deployment available. Disable the event feature flag and worker pairing before reverting application deployment. Revoke newly issued event sessions and provider connections as needed through authorized controls. Preserve additive tables and provider originals while investigating. Avoid destructive down migrations, bucket deletion or provider-folder removal. Restore changed security function definitions only from the restricted pre-change snapshot after review. Re-run owner/customer/anonymous authorization and commerce tests following rollback. Source commits remain append-only.
