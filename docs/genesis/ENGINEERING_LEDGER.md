# Distributed delivery engineering ledger

Work continues on the isolated `feat/private-provider-gallery-20261209` branch and draft PR 32. The starting revision is `81290101e0c7df23ec87386a4bb7a3b04677c899`. Production flags and infrastructure billing require separate staging review.

## Discovery

The repository uses React, TypeScript, Vite, Cloudflare Pages Functions and existing Supabase Auth/PostgreSQL. Existing private Drive/OneDrive delivery and the operational R2 pilot are reused. The unmerged `feature/genesis-vision-worker` branch includes pinned SigLIP 2, semantic search and outbound synchronization code. Its source was inspected for reuse. An independent Genesis repository was absent from the connected GitHub search. The user's Windows Genesis worktrees and physical Asus laptop are unavailable in this execution environment.

Supabase sign-in is deferred by the user. Candidate schema extensions remain rehearsal SQL until the actual project can be inspected. Private provider test accounts, Backblaze credentials, Google Cloud deployment/billing authorization, physical phones and consented labelled recognition data are unavailable.

## Implemented code stages

| Stage | Code | Current classification |
| --- | --- | --- |
| Python 3.13 compatibility | Existing Pillow/NumPy/libvips stack installed and exercised on Python 3.13.5. Explicitly close SQLite cache connections to resolve ResourceWarning introduced by 3.13 diagnostics | REAL on execution host |
| Pinned local inference | YuNet/OpenCV 5 CPU detection, tiled group-image recipe, five-point alignment, AuraFace/ONNX Runtime embeddings, immutable SHA-256 model registry | REAL CPU on synthetic inputs, production approval disabled |
| Private indexes | Versioned, bounded 4096-row shards, tenant/event/model/preprocessing binding, integrity hash, original asset IDs, float32/float16/INT8 encoding, cache-aware event CLI | REAL format and synthetic-vector tests. Recognition accuracy pending |
| Trusted matching | Existing guest session/approval/grant checks, consent, model/calibration gates, rate budget, private provider fetch, expiring search reference and paginated authorized results | MOCKED provider transport with actual PostgreSQL authorization |
| Tenant quota | Serialized reservations, idempotent commit/release, transaction wrappers for ingestion and catalogue commit | REAL SQL rehearsal. Existing production usage reconciliation pending |
| Managed Backblaze candidate | Private SigV4 S3 adapter, multipart recovery, namespace isolation, private bucket ACL check, conditional reads and inventory pagination | MOCKED HTTP tests. Account and pricing approval pending |
| Browser inference | Worker-based ONNX Runtime WASM, compatible alignment, model hash verification, same-origin model source, weight-only cache, explicit consent and download budget | Experimental local laboratory. Physical mobile tests pending |
| Admin diagnostics | Existing event workspace, real quota/model/job records when configured, explicit unavailable states for disconnected services | PARTIAL until actual project configuration |
| Costs | Current B2/R2 published prices with explicit FX/workload assumptions for 1/3/5/10 photographers, download sensitivity and unknown-cost accounting | PRICE-BASED ESTIMATE. Operating margin unverified |

## Model and dependency manifest

- YuNet `face_detection_yunet_2026may.onnx`, OpenCV Zoo revision `48b10fa505aeb51fbd127fc60a5c660040e823b7`, MIT, 229,738 bytes, SHA-256 `ebafce4e3c118d6554634be5c27ab333b4c047a9a8c3faf1d7cf93101c22f0f0`.
- AuraFace `glintr100.onnx`, fal revision `af6d057c9b0ec4071d4c49c80e3539258798b609`, Apache-2.0 model repository licence, 260,694,151 bytes, SHA-256 `a7933ea5330113b01c9b60351d8f4c33003f145d8470ac5f0e52ee2effe25c60`.
- Python CPU stack includes Python 3.13.5, OpenCV 5.1.0.95, ONNX Runtime 1.32.0, ONNX 1.23.2, NumPy 2.3.5, Pillow 13.0.0, pyvips 3.2.0 and libvips 8.18.8.
- Browser runtime is ONNX Runtime Web 1.31.1 with WASM as the compatibility baseline. Actual cross-runtime numerical parity and device performance are recorded separately when tested.
- Commercial production activation remains false. Only the named detector and embedding weights are downloaded for local evaluation. Other AuraFace repository weights and demographic prediction models are excluded from this implementation.

The publisher describes AuraFace as commercially usable and supplies Apache-2.0 terms. This records publisher evidence and the exact weight identity. Deployment approval and recognition calibration remain separate gates. Weight files stay outside Git. License notices are preserved in `docs/genesis-models`.

## Privacy finding

The first CPU batch benchmark was interrupted after automatic approval review observed an ONNX Runtime telemetry request to Microsoft. Its partial output cannot establish the requested 50/100/500 batch results. Inference startup now calls `disable_telemetry_events()` before constructing sessions. The local CPU benchmark additionally installs and verifies a Linux seccomp filter denying IPv4 and IPv6 socket creation before importing the model engine. The offline rerun has a separate result file. No approval was requested to transmit execution metadata.

## Remaining acceptance evidence

The full real flow of upload → licensed face indexing → private cloud storage → published QR → consented mobile selfie → trusted matching → authorized download still requires actual account configuration and consented recognition media. Synthetic vectors prove the authorization/data path and permit the local agent to be absent during serving. They establish no false-match, missed-match or real-event concurrency result.

Physical Asus i5 measurements, Android/iPhone Safari measurements, backend cloud CPU ceilings, private provider concurrency, tenant onboarding roles, quota backfill/reconciliation, automated cleanup, model distribution, serverless invocation, video, legacy migration and real production deployment remain pending. The implementation keeps the existing invitation gallery available while those gates are unresolved.

## Additional completed implementation

- Existing event Uploads now generates WebP previews before upload, preserving queued JPEG compatibility. The local libvips pipeline supports metadata-free WebP through `--format webp` while retaining its existing default JPEG recipe.
- Private index shards use the same owner-authenticated chunk transfer and provider-confirmed recovery path. Read-back validation and quota/catalogue finalization are atomic. The existing event UI exposes explicit private shard ingestion.
- Guest multi-select supports up to five originals in a bounded streaming ZIP. Browser testing exposed a native form Origin-null interaction with the private no-referrer policy. A same-origin preparation request now mints a 60-second HMAC permit bound to session, event, publication version and exact selection. Native form submission verifies it. Cross-origin, missing, altered and expired permits are rejected. The private referrer policy remains in force.
- Admin infrastructure records support photographer quota creation and audited processing/daily-search/budget preferences. Cloud request preferences require a nonzero budget preference but activate no service and enforce no monetary cap.
- The prepared private CPU service has authenticated bounded tensors, per-instance replay checks, one active inference and no persisted selfie. Cloud Run IAM/gateway invocation and container deployment remain pending.
- Deterministic OSV scanning found that unconstrained service HTTP dependencies could resolve to vulnerable older AnyIO, certifi and idna versions. The service now pins the installed patched versions, AnyIO 4.16.0, certifi 2026.11.20 and idna 3.21. The complete scanner rerun is recorded with verification results.

## Reproduction

Run `npm test`, `npm run typecheck`, `npm run build` and the pinned Wrangler Functions build. Execute both `genesis/vision` and `genesis/tests` unittest suites on Python 3.12 and 3.13. Run the existing two browser suites against the synthetic Supabase-mode build. `scripts/security/scan.sh` includes Python service sources in Semgrep. CI gates add the Python matrix, and disposable PostgreSQL CI applies both schema extensions twice and exercises 20 concurrent quota reservations plus duplicate commits.

Local benchmark commands are `scripts/genesis/benchmark_cpu.py`, `scripts/genesis/browser-lab.mjs`, `scripts/genesis/benchmark_matcher.mjs` and `scripts/genesis/cost-model.mjs`. Model-dependent local commands require the verified weights outside Git. CPU and browser lab inputs are synthetic. Sanitized measurements are under `docs/genesis/benchmarks` with interpretation in `BENCHMARKS.md` and `COSTS.md`.

## Local verification result

- JavaScript native suite passes 117 tests with zero failures or skips.
- Python 3.13.5 passes 8 existing vision/derivative tests and 7 inference/indexing tests. The latter include explicit interruption/cache recovery, private file permissions, invalid original paths and gradient alignment parity between Python and browser JavaScript. The Starlette TestClient emits a deprecation warning for its httpx driver. Functional assertions pass and the warning is retained.
- Browser suites pass 13 existing portfolio/gifting/checkout/admin checks and 11 private gallery/admin checks. External Supabase, provider transport and Web Share capability responses are synthetic. Real rendering, handlers, native downloads, SQL authorization and ZIP streaming are exercised.
- Full TypeScript check, Vite build and actual Wrangler 4.94 Pages Functions compilation pass. Vite retains its existing large-chunk advisory. Bun 1.4.5 accepts the synchronized frozen lockfile.
- npm audit reports zero vulnerabilities. OSV rerun exits successfully after patched transitive pins. Trivy reports no HIGH/CRITICAL findings under the configured filesystem scan. Semgrep reports zero findings across its selected application/Python rules. Gitleaks staged scan reports no exposed secrets.
- Actual offline CPU, local WASM and trusted-compute synthetic benchmark measurements are preserved in `benchmarks`. They establish no physical-device, real-provider, recognition accuracy or full cloud acceptance result.

The first verified code stage was published as `6f13ae0ea1e9b8db024c3f4e1cd9431f665f8f7c`. Subsequent application/quota/browser integration and hosted CI receipts are recorded by the next branch commit and PR status. PostgreSQL 16 concurrency and Python 3.12 are verified through hosted CI before this slice is called reviewed.

## Hosted CI receipt for application stage

Application stage `e17113ddb64432db136a839c1ef2bf5f2718f2f6` passed all three hosted workflows.

- Security gates run `48324206959` passed application/browser checks, Python 3.12/3.13, PostgreSQL 16, secrets, static analysis, dependencies, local synthetic ZAP and the final deployment gate.
- Event Engine V2 run `48324206939` passed.
- Private galleries run `48324206910` passed.

PostgreSQL used 20 concurrent reservation workers. Exactly 10 reservations were accepted within a 1000-byte synthetic quota. Ten duplicate commits left committed=1000, reserved=0 and quota=1000. Both Python versions passed 8 vision tests and 7 inference/indexing tests. The real Supabase deployment remains untested.

A final review also tightened the optional B2 health check to reject malformed ACL documents before reporting private storage. Its new negative test rejects entity declarations, oversized XML and absent owner/permission structure. The local application suite now passes 117 tests. Security documentation reflects the new XML decoder and purpose-bound native ZIP form permit. The final follow-up commit receives the same hosted gate before review completion.
