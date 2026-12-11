# Security test matrix

Reviewed 9 December 2026. Classification applies to the inspected repository and synthetic local runtime. The selected live Supabase schema and approved access repair were verified. Cloudflare infrastructure and real provider integration remain partly untested. **Confirmed** describes an observed source weakness, including one repaired on this branch. **Protected** describes the stated control and its tested boundary. **Not applicable** means the inspected application lacks that mechanism. **Untested** requires provider evidence or a separate staging environment.

| # | Check | Classification | Evidence, outcome and limitation |
|---|---|---|---|
| 1 | HTTP/2 Rapid Reset | Untested | Cloudflare terminates HTTP/2. No edge-account access or availability attack was performed. |
| 2 | Username length/truncation | Protected | Authorization uses provider UUIDs and explicit roles. Order display names are bounded and never select an account. Supabase identity-provider length behavior requires provider verification. |
| 3 | SAML bypass | Not applicable | No SAML integration in active source. |
| 4 | OAuth/nOAuth identity confusion | Protected | Active Drive OAuth requires owner initiation, cookie-bound random state, atomic consume and archive-account verification. Legacy Contacts callback hardening is retained, its routes are inactive in Vite. Live provider settings untested. |
| 5 | GraphQL alias abuse | Untested | No app-owned GraphQL endpoint. Supabase project GraphQL exposure and limits cannot be enumerated through the available account. |
| 6 | Two-factor replay | Untested | Provider MFA enforcement and replay behavior were inaccessible. Password-only owner sessions remain supported. |
| 7 | ReDoS | Protected | Active request bodies and string inputs have bounded lengths. Regex inspection and Semgrep found no confirmed catastrophic pattern. This includes no exhaustive CPU profiling of every dependency. |
| 8 | JWT algorithm confusion | Protected | Access tokens require RS256, trusted issuer, audience, time and signature. Supabase bearers are validated at Auth before role lookup. Forged/ordinary identities fail authorization tests. |
| 9 | Request smuggling | Untested | Cloudflare controls HTTP parsing and upstream transport. No raw framing attack against production. |
| 10 | Cache poisoning | Confirmed | Static `_headers` alone omitted Function responses. Middleware now enforces private no-store on API/auth/admin/tracking/gallery paths. SEO/public HTML behavior has regression coverage. Live cache rules untested. |
| 11 | Spoofed IP headers | Protected | Identity decisions use verified tokens and roles. IP hints are used only for Turnstile. Live proxy sanitation remains unverified. |
| 12 | Views bypassing RLS | Protected | Both live phone/contact views use security_invoker=true. Synthetic reconstructed-schema tests retain admin profiling and deny ordinary customer access. Managed-service execution remains outside local rehearsal. |
| 13 | Math.random security tokens | Protected | Active grants/codes use Web Crypto. Unused preview bridge request IDs were changed to randomUUID and parent-source checking. UI random widths/template selection have no authorization role. |
| 14 | Timing attacks | Protected | HMAC verification uses Web Crypto. Auth credential validation is delegated to providers. No live statistical timing study. |
| 15 | Padding oracle | Not applicable | App encryption uses authenticated AES-GCM and HMAC. No CBC/custom padding decryption endpoint found. |
| 16 | Prototype pollution | Protected | Catalogue options use allowlists and parsed primitive fields. No request-controlled prototype/deep-merge sink found. Semgrep completed with zero findings. |
| 17 | Server-side template injection | Not applicable | No user-controlled template interpreter. Server HTML encodes gallery labels. |
| 18 | XXE | Protected | The optional B2 transport uses a bounded literal-tag XML decoder and rejects DOCTYPE/ENTITY declarations. It performs no entity resolution. SVG photo uploads are rejected. Native B2 tests cover the parser boundary. |
| 19 | Cross-site WebSocket hijacking | Untested | No app-owned WebSocket server. Supabase Realtime project publication/authorization configuration is inaccessible. |
| 20 | Unicode identity confusion | Protected | Principal IDs are provider UUIDs, Access email allowlists accompany signed issuer/audience validation, customer phone normalization is separate from authorization. No display-name account matching. |
| 21 | Unauthorized admin endpoints | Confirmed | Historical global RLS rewrite let ordinary accounts perform privileged database operations. Full-history PostgreSQL tests reproduce and verify repaired policy enforcement. Owner API checks remain independent. |
| 22 | IDOR/object authorization | Confirmed | Checkout conflict could issue credentials for another persisted payload. Winner-row comparison now runs after transactional insert/conflict. Cross-order tokens, private reads and expiry have negative tests. |
| 23 | Exposed privileged keys | Protected | Full-history Gitleaks triage found synthetic identifiers and a public Firebase client key, with exact fingerprint exceptions. No confirmed privileged credential found. Production secret stores inaccessible. |
| 24 | Client-side prices | Protected | Server recalculates allowlisted product/variant/options and shipping from canonical merchant prices. Forged totals fail. Browser test uses an explicit synthetic merchant price. |
| 25 | Negative/invalid orders | Protected | Integer quantities 1–50, supported options, positive bounded totals and D1 constraints. Regression tests reject zero, negative, fractional and oversized quantities. |
| 26 | Fake payment confirmation | Protected | Customer reference submissions remain pending. Owner must confirm bank review. Verified-sum constraints reject overpayment and duplicate references, with atomic ledger/audit writes. |
| 27 | Coupons/races | Confirmed | No redeemable coupon subsystem in active checkout. The checkout idempotency race and verified-payment aggregate race are repaired and tested independently. |
| 28 | Registration escalation | Confirmed | Public signup combined with signed-in-only RLS effectively conferred staff access. Repaired policies require admin. Metadata role injection grants no role in full migration tests. The selected live project retained its one admin role. Email-derived admin registration was removed with approval. |
| 29 | OTP brute force | Untested | Supabase Auth OTP, CAPTCHA and rate-limit configuration inaccessible. High-entropy gallery codes have expiry/revocation, live edge throttling unverified. |
| 30 | AI prompt injection | Not applicable | Active vision intake processes bounded structured metrics. No natural-language agent with credentials/tool execution in the deployed application. |
| 31 | XSS | Protected | React escapes customer strings and server gallery HTML uses escapeHtml. SEO structured data encodes `<`. Local chart style injection uses code-owned config. Semgrep and local ZAP found no exploitable XSS. Medium CSP warnings remain. |
| 32 | Malicious uploads | Confirmed | Magic-prefix-only acceptance and unbounded intake were present. Structural image/dimension validation, streaming budgets, preview metadata filtering and a separate CPU-local full decode/re-encode tool are added. Remote full-pixel validation remains open. |
| 33 | Environment/Git secrets | Protected | Frontend uses public configuration keys. Full-history scan passes after eight narrowly reviewed fingerprints. Firebase browser-key restrictions, secret-store inventory and rotation state remain unverified. |
| 34 | SQL injection | Protected | D1 values use bound statements, PostgREST filters are encoded and dynamic SQL identifiers use format `%I`. Source review and scans found no confirmed SQL injection. |

## Additional checks

| Check | Classification | Result |
|---|---|---|
| CSRF | Confirmed | Strict Origin validates JSON mutations and owner multipart uploads. Native guest ZIP forms require a 60-second HMAC permit minted through a same-origin JSON request and bound to session, event, publication and exact selection. Missing, altered, expired and cross-session permits fail. Foreign Origin is rejected even with a permit. |
| SSRF | Protected | Active server fetches use configured Supabase or allowlisted Google, Microsoft, Turnstile and official Backblaze HTTPS endpoints. Provider IDs, generated object keys and tenant namespaces are validated. No arbitrary remote URL fetch endpoint identified. |
| Dependencies | Confirmed | Previous Seroval/Zod fixes integrated. Cross-spawn/minimatch overrides and Pillow 13.0.0 resolve findings. Final npm, OSV and Trivy runs report zero advisories at their configured coverage. |
| Open redirects | Protected | Active OAuth callback uses the current origin and fixed paths. Legacy callback state-origin redirect was repaired in the incorporated branch. |
| Session fixation | Protected | Provider-generated Auth sessions, signed short-lived gallery cookies, atomically consumed OAuth state and gallery revocation. Real provider session rotation untested. |
| CORS | Protected | Same-origin Pages APIs, explicit Edge Function origins, no wildcard credential response. Live provider CORS settings unverified. |
| Path traversal | Protected | Generated UUID keys, strict owner R2 key regex and gallery asset membership. Existing private-storage tests reject traversal and cross-order reads. |
| Direct storage access | Confirmed | The global policy rewrite weakened storage administration. Migration restores role checks. Public CMS gallery objects retain their explicit visibility predicate. Customer buckets remain private in source. |
| Administrative auditing | Confirmed | New append-only Supabase audit metadata captures mutations on 18 business tables. D1 payment audit remains transactional. R2 price/event operations need additional durable audit coverage. |
| Infrastructure/configuration | Untested | Production requests returned HTTP 403 to this executor. Cloudflare/D1/R2 deployment inventory remains unavailable. The selected Supabase schema, 0 buckets and approved access repair were inspected through its authenticated dashboard. |

## Regression entry points

- `tests/supabase-security.test.mjs` executes every source migration against PostgreSQL through PGlite, reproduces the original exposure and verifies anonymous/customer/admin boundaries, metadata role injection, private storage and append-only audit protections.
- `tests/production-security.test.mjs` exercises checkout conflict interleaving, hostile/truncated/oversized image input, metadata removal and streamed byte limits.
- `tests/security-hardening.test.mjs` covers CSRF, JSON/multipart limits, payment aggregates, token binding/expiry and private response headers.
- `tests/gift-journey.test.mjs`, `tests/hybrid-private-r2.test.mjs` and event suites cover real handlers with synthetic external services.
- `tests/gift-browser.mjs` drives the normal customer and owner screens. Authentication and external database services are synthetic. Real Cloudflare Pages/D1/R2 deployment behavior requires staging confirmation.

The CI aggregate job blocks when any required suite fails. Repository branch-rule enforcement and Cloudflare's relationship to that check remain deployment prerequisites.

## Distributed delivery additions

| Boundary | Regression coverage | Environment |
| --- | --- | --- |
| Tenant reservation, duplicate completion and capacity | `tests/genesis-search.test.mjs`, `scripts/genesis/test_quota_concurrency.py` | Real SQL in local disposable PGlite, true PostgreSQL concurrency scheduled in CI |
| Private shard registration and native chunk upload | Same-event asset set, private root, actual checksum, model binding, actor role, quota commit | Actual handlers and SQL with mocked Drive HTTP |
| Face discovery and result pagination | Consent, calibration gates, scoped sessions, no match, foreign asset, revoked access, per-guest and tenant budgets | Actual trusted matcher and SQL with synthetic vectors |
| B2 optional adapter | SigV4 signing, private ACL, namespace traversal rejection and multipart recovery | Mocked official HTTP boundary, no live account |
| Browser inference | Consent rejection, budget rejection, verified weights, CPU/WASM parity, no external request | Actual localhost WASM on headless Chromium, synthetic input |
| Python image processing | Metadata-free WebP, existing JPEG derivatives and cache recovery | Python 3.13 locally, 3.12/3.13 CI matrix |
| Local-only inference boundary | Native ORT telemetry disable and seccomp socket denial | Completed offline CPU benchmark and subprocess regression |
| Multi-photo downloads | Entire selection authorized before provider reads, stream errors, safe ZIP names, native download | Native tests plus browser checks |
| Existing portfolio and gifting | Existing 13 browser checks, authoritative UPI/checkout/admin regressions | Local browser with synthetic external services |

Live Drive and OneDrive concurrency, physical phones, actual Asus i5, consented recognition precision/recall, cloud IAM deployment, production schema drift, existing tenant usage backfill and automated retention cleanup remain untested. See `docs/genesis/ENGINEERING_LEDGER.md` for verified run results.

Selected-project verification and current limitations are recorded in `docs/SUPABASE_PROJECT.md`. Native regressions additionally reject client TRUNCATE, profile/settings over-read and email-based registration escalation. The synthetic admin browser check exercises both actual OAuth initiation handlers while intercepting provider navigation locally.

## Event intelligence regression extension, 11 December 2026

Exact verified-email eligibility plus existing roles, profile-only registration, demo-admin denial, event-isolated associations, source-grant revocation, immutable public locators and photo identity, private upload/deduplication/lease recovery, expired invitations, unauthorized downloads and worker hash/lease/scope checks are covered by the new native and browser regressions. The existing 34-check classifications retain their stated source/live boundaries. Provider MFA, real account configuration, production edge behavior and hardware accuracy remain untested. A similarity result never grants photo access.
