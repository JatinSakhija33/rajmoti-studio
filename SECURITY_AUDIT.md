# Production security audit

## Event intelligence review on 11 December 2026

Draft PR33 extends the existing site on `feat/event-intelligence-20261211`. Verified Auth email eligibility is restricted to jatinsakhija@gmail.com, rajmotistudio@gmail.com and pankajsakhija44@gmail.com, together with an existing administrator role. Browser checks, fresh server Auth validation, Cloudflare Access identity and SQL role predicates enforce the same boundary. Public registration creates a profile and grants no administrator role.

The review branch promotes additive normalized event, collection, private-provider, shared physical-object and scoped non-biometric worker migrations. Full native PostgreSQL17 migration/contract rehearsal and a real Python-to-HTTP-to-SQL ingestion test passed. Private provider and browser adversarial tests use synthetic data. Those new migrations and admin restrictions have not been applied to production in this pass. The earlier 9 December live access repair remains separately documented below.

Private event archival and local processing use Drive/OneDrive connection metadata in Supabase without a mandatory R2 binding. Existing commerce and legacy gallery compatibility retain their current storage paths. R2 activation, public provider sharing and biometric identification remain disabled. Real account throughput, OAuth console configuration, studio Windows performance and Cloudflare deployment validation remain untested.

A workspace restart removed unpublished temporary worktrees. Specialists recovered source from retained work and reran tests. Fresh results and actual million-photo evidence are linked in `docs/event-intelligence/RELEASE_ACCEPTANCE.md`. Lost pre-restart raw outputs are excluded from final acceptance.

## Review scope and deployment status

Reviewed on 9 December 2026 for `JatinSakhija33/rajmoti-studio` and `https://rajmotistudio.in`.

The original security audit began at main commit `1853b125fa76eacb7d1ecc63a6c6c162bf10e78c` on isolated branch `security/production-audit-20261209`. The existing `security/hardening-20261203` branch was integrated through a normal merge to reuse its Origin, payment-cap, bounded-parser, dependency and legacy OAuth fixes. That audit was subsequently published through PR 31. The current main revision is `bcf88790433ebc2bb0e07cfb30364b6773b7098f`. The additional private-provider and distributed-delivery work remains in draft PR 32 on `feat/private-provider-gallery-20261209`. Its schema and biometric gates await real staging validation.

Baseline verification passed 68 application tests, TypeScript and Vite production build. A source/configuration archive was captured before changes. The archive contains no production database backup. All active attack exercises used synthetic local data.

The user selected Supabase project `clxtxzeqzckgplwsotgh`. Connector calls remained denied, while the authenticated official dashboard provided access. Its live PostgreSQL 17.12 schema was inventoried, backed up as restricted metadata and repaired through an explicitly approved guarded transaction. Existing row counts and the administrator role were preserved. The live result has 43 RLS-enabled public tables, two invoker-security views, 18 audit triggers and zero broad signed-in policies or client TRUNCATE grants. Details, rehearsal limits and deployment/rollback steps are recorded in `docs/SUPABASE_PROJECT.md`. Cloudflare account configuration and runtime bindings remain unavailable. Earlier benign production requests returned HTTP 403. DNS/TLS, caching, rate controls, origin exposure and production cutover remain unverified.

## Actual architecture

The deployed source is a Vite 7, React 19, TypeScript 5, Tailwind 4 and TanStack Router SPA, with Cloudflare Pages Functions. The package name includes TanStack Start, while the active build uses Vite. `src/routes/api` and `legacy-server-routes` contain inactive server-route implementations.

Cloudflare D1 stores checkout orders and payment/audit ledgers. Private R2 stores customer originals, studio work and gallery records. R2 optionally stores merchant catalogue prices with ETag concurrency control. Supabase provides Auth, PostgREST, PostgreSQL RLS and Storage. Google Drive OAuth supports the owner-operated event archive. Local Python/Pillow/NumPy performs CPU image metrics and exports structured results. Optional event-v2 database definitions remain in a schema candidate document.

### Endpoint inventory

| Surface | Methods | Boundary |
|---|---|---|
| `/api/gifts/config` | GET | Public checkout configuration and public merchant identifier |
| `/api/catalogue-prices` | GET, POST | Public filtered prices, owner-authorized same-origin edits |
| `/api/orders` | POST | Same-origin, Turnstile, backend-priced transactional checkout |
| `/api/orders/:id/photos` | POST | Expiring order-bound upload grant, open-order check |
| `/api/orders/:id/payment` | POST | Order capability, customer reference submission remains pending |
| `/api/track/:id` | GET | Expiring order-bound tracking grant |
| `/api/owner/orders` | GET | Verified owner |
| `/api/owner/orders/:id` | GET, PATCH | Verified owner, mutation Origin check |
| `/api/owner/orders/:id/payments` | GET, POST | Verified owner, manual bank check, transactional audit |
| `/api/owner/orders/:id/photos/:photoId` | GET | Verified owner, order/photo association |
| `/api/owner/studio-files` | GET, POST | Verified owner, generated immutable private keys |
| `/api/owner/connections` | GET | Verified owner, sanitized health information |
| `/api/owner/event-galleries` | GET, POST | Verified owner, OAuth initiation, private uploads and publication |
| `/api/owner/event-projects-v2` | GET, POST | Owner bearer and feature flag, Supabase RLS, candidate schema dependency |
| `/api/owner/event-vision` | GET, POST | Verified owner, bounded structured metrics and private preview access |
| `/api/event-drive-callback` | GET | Cookie-bound state, expiry and atomic consumption |
| `/event-gallery/:id` | GET, POST | Private code exchange, expiring/revocable cookie, asset membership |
| Supabase `submit-gift-order` | POST, OPTIONS | Explicit origins and Turnstile, private request intake, service key stays server-side |
| Supabase Auth/REST/Storage/RPC | Provider endpoints | Independent RLS, approved live access repair verified, managed Auth/Storage behavior partly untested |
| Public HTML/assets | GET, HEAD | Portfolio, products, SEO and public CMS media |

The global Pages middleware now secures Function responses as well as static HTML. Private routes receive no-store/noindex and restrictive referrer policy. Public search-shell behavior retains its indexing and structured-data tests.

### Database and storage inventory

The full source migration history plus this branch creates 41 public tables and 74 public/storage policies in the local PostgreSQL fixture. PGlite executes PostgreSQL 19 internally. The selected live project has 43 public tables after repair, including note/contact import and decision tables. Its two views use invoker security. A separate reconstruction of its pre-repair metadata exercises synthetic role-policy tests. See `docs/SUPABASE_PROJECT.md` for version and service limitations.

| Domain | Public-schema tables |
|---|---|
| Identity and audit | profiles, user_roles, admin_audit_events |
| Portfolio/CMS | categories, subcategories, images, packages, package_features, testimonials, settings, site_content, slug_redirects, reels |
| Media intelligence/favorites | image_favorites, image_faces, image_similar_groups, image_similar_members |
| Enquiries and booking | inquiries, booking_slots, booking_services, booking_packages, booking_themes, booking_poses, booking_hours, booking_blocked_dates, booking_offers, bookings |
| CRM and work | customers, customer_dates, milestone_configs, reminder_offers, message_templates, reminders, calendar_events, studio_notes, contact_notes, contact_tasks, studio_jobs |
| Integrations and gifting | google_contact_accounts, google_oauth_states, gift_orders |

D1 source tables are `orders`, `order_photos`, `order_events` and `order_payments`. `event_projects`, `event_ceremonies`, `event_media_assets`, `event_asset_locations`, `event_media_derivatives`, `event_collections`, `event_collection_assets` and `event_processing_jobs` belong to `docs/event-v2/schema-candidate.sql`, and are absent from the selected live baseline. Their activation remains gated.

Source Supabase buckets are `gallery`, `gift-order-photos` and `studio-job-files`, each with public=false in source. The selected live project currently has zero buckets, so upload readiness is pending provisioning and policy validation. The `gallery` policy intentionally permits site assets and image-linked visible objects. The two customer/work buckets require an administrator. A `reels` storage policy exists, but its bucket provisioning is absent from source and must be inventoried live. R2 binding names are `ORDER_PHOTOS`, `STUDIO_PRIVATE_FILES` and optional `CATALOGUE_STORE`. Actual bucket names, public domains and lifecycle settings require Cloudflare account access.

All source functions and policies were inventoried through the executing fixture. SECURITY DEFINER functions include `has_role`, `handle_new_user`, `gallery_object_public`, `get_taken_slots`, `generate_upcoming_reminders`, `reels_enforce_short_id` and the new audit trigger. `generate_upcoming_reminders` already had EXECUTE revoked by a later historical migration. That revocation is preserved. Trigger functions are restricted as in source. `get_taken_slots` intentionally exposes slot strings. No historical source views were found. The inspected live project has two invoker-security phone/contact views, with phone-linked profiling preserved by synthetic regression tests. `scripts/security/inspect-schema.sql` supplies the required read-only inventory queries.

### Bindings, secrets and public values

Secret-bearing server configuration includes `ORDER_UPLOAD_SECRET`, `EVENT_GALLERY_SECRET`, `EVENT_DRIVE_CLIENT_SECRET`, `TURNSTILE_SECRET_KEY` and the Supabase Edge Function's `SUPABASE_SERVICE_ROLE_KEY`. None is needed in a frontend bundle.

Other server bindings/configuration include `ORDER_DB`, `ORDER_PHOTOS`, `STUDIO_PRIVATE_FILES`, `CATALOGUE_STORE`, `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `CF_ACCESS_ISSUER`, `CF_ACCESS_AUD`, `OWNER_EMAILS`, `EVENT_DRIVE_CLIENT_ID`, `ALLOWED_SITE_ORIGINS`, `ACTIVE_MEDIA_BYTES_LIMIT`, `GIFT_CHECKOUT_ENABLED`, `GIFT_PRODUCTION_APPROVED` and `EVENT_ENGINE_V2_ENABLED`.

Public values include the Turnstile site key, Supabase URL/publishable key, `VITE_DATA_MODE`, corresponding public `VITE_*` build values and the merchant UPI payee details. Privileged credential values and customer data are excluded from this report.

## Confirmed findings and remediation

### F01 — Critical — Signed-in accounts inherited database and storage administration

**Evidence and affected code.** `supabase/migrations/20260826152147_e11666bd-5634-4369-940c-ad4dc709ec4e.sql` rewrites administrator policy predicates into `auth.uid() IS NOT NULL`. `20260826141001_f9e46413-11fc-45ef-8fad-d2ec3f8118c8.sql` adds permissive staff policies. Public signup is available.

**Impact.** A normal signup could directly read customer records and alter privileged records through PostgREST while bypassing dashboard checks. Storage administration was also weakened. The same broad policy pattern was confirmed in the selected live project and repaired with approval. Historical exploitation was not investigated.

**Remediation.** The additive `20261209075123_production_security_controls.sql` removes the broad staff policies and reverses the exact historical predicate rewrite while retaining object predicates, commands and role lists.

**Regression.** Full-history PostgreSQL tests reproduce unauthorized customer reads, updates and settings insertion before the repair. After it, ordinary users cannot read customer/work records, mutate settings, insert gallery objects or assign roles. Anonymous and known administrator paths are tested separately. New audit metadata is readable only to administrators.

### F02 — High — Checkout idempotency conflict could return another payload's credentials

**Evidence and affected code.** `functions/api/orders.js` performed an initial key lookup, an INSERT ON CONFLICT, and a final lookup followed by credential issuance. A competing writer could win between the first read and insert.

**Impact.** A reused request reference with a conflicting payload could receive order-bound upload/tracking credentials for the winning order.

**Remediation.** `sameOrderRequest` compares the persisted canonical customer/order/fulfilment fields on both return paths before issuing any grant.

**Regression.** A deterministic interleaving hides the initial row, forces the conflict and checks HTTP 409, absent credentials and a single retained order.

### F03 — High — Concurrent verified receipts could exceed an order total

**Evidence and affected code.** An application-only balance check cannot enforce the aggregate across competing writers. This was addressed on the incorporated security branch through `db/migrations/0006_verified_payment_caps.sql` and the owner payment endpoint.

**Impact.** Incorrect paid totals could release goods or corrupt reconciliation.

**Remediation.** Database INSERT/UPDATE triggers cap verified receipt sums. Explicit bank review, unique references, idempotent receipts and transactional payment/audit writes remain in place.

**Regression.** Tests attempt direct competing-writer inserts and status changes exceeding the total, test rollback on injected failures, partial payments, duplicate UTR and repeated verification.

### F04 — Medium — Request limits depended on buffering or declared length

**Evidence and affected code.** Active owner event APIs and guest gallery intake used unbounded text/form parsing before checking size. The Supabase gifting intake trusted Content-Length before multipart parsing. Earlier owner/order parsers were repaired by the incorporated branch.

**Impact.** Chunked or forged-length input could consume worker memory and processing capacity.

**Remediation.** Stream-enforced JSON, multipart and guest-form budgets now stop reading at actual-byte limits. Owner event limits preserve the existing supported file and metrics budgets.

**Regression.** Missing-length oversized multipart, streamed text, invalid encoding and non-object/non-JSON payloads are rejected. Existing normal handler tests pass.

### F05 — Medium — Incomplete CSRF coverage

**Evidence and affected code.** The guest gallery accepted missing Origin. The incorporated branch repaired permissive Origin checks and owner private-file mutations.

**Impact.** Cross-origin submissions could misuse an ambient session or force a gallery session exchange.

**Remediation.** Exact same-origin checks fail closed for missing, foreign and null Origin on relevant mutations.

**Regression.** Shared authorization regressions cover missing/foreign/null origins and valid same-origin requests. Normal browser order and owner receipt flows are exercised separately.

### F06 — Medium — Function responses missed static security/cache headers

**Evidence and affected code.** Cloudflare Pages `_headers` applies to static assets. Function response headers require explicit implementation. Some existing private handlers already set no-store, while coverage was incomplete.

**Impact.** Private API/receipt responses could be cached by an unsafe intermediary configuration and lose framing/referrer protections.

**Remediation.** Global middleware adds security headers and no-store/noindex on private paths, removes conflicting CDN-cache instructions and preserves public SEO behavior.

**Regression.** Search discovery and API response tests verify payload preservation, no-store, nosniff and indexing rules. Live account cache rules remain untested.

### F07 — Medium — Image-prefix validation accepted malformed content

**Evidence and affected code.** Customer/owner/event uploads and Edge gifting intake accepted a small JPEG/PNG/WebP prefix. Previous tests used truncated fake JPEG bytes as positive fixtures.

**Impact.** Unsupported or oversized encodings could reach downstream image processing. Customer-facing derivatives could retain unnecessary metadata.

**Remediation.** A shared structural validator checks MIME/signature, encoded dimensions, size/container constraints and supported formats, including owner TIFF. Original bytes remain private and immutable. Event JPEG previews receive bounded structural checks and removal of EXIF/XMP, ICC/IPTC and comment segments, including metadata between scan segments. The existing local Python tooling now includes a full Pillow decoder/re-encoder with orientation handling, single-frame checks and metadata-free derivatives. It preserves the source file and refuses to overwrite an existing output.

**Regression.** Real synthetic JPEG fixtures replace invalid positive samples. Tests reject SVG, executables, truncation, huge dimensions and invalid encoding. A metadata-bearing input loses its synthetic GPS marker after worker metadata filtering and local Python re-encoding. Original archive bytes remain identical in lifecycle tests.

**Remaining.** Structural validation cannot establish full pixel validity for large immutable originals, animated/multipage content or malicious decoder edge cases. The local decoder is an explicit preprocessing command. It is not automatically connected to remote uploads. An isolated server-side validation stage remains required before complete upload-sanitization acceptance. A trial worker-side WASM decoder used 143.81 ms of Node CPU for a 1.92-megapixel JPEG on this executor. This exceeds the published free-tier request CPU allowance and provides a portability warning, without measuring actual workerd execution. That dependency was removed.

Cloudflare documents a 10 ms CPU allowance on Workers Free and applies Workers quotas to Pages Functions. The final request path uses structural validation and metadata filtering. Full decoding runs in the existing local Python environment. [Workers limits](https://developers.cloudflare.com/workers/platform/limits/) · [Pages Functions pricing](https://developers.cloudflare.com/pages/functions/pricing/)

### F08 — Medium — Public enquiries accepted privileged workflow fields

**Evidence and affected code.** The public INSERT policy bounded string lengths but permitted caller-selected `status`, `admin_notes` and `customer_id`.

**Impact.** A public submission could appear booked or carry forged internal context.

**Remediation.** Public submissions require new status, no internal note and no existing customer association. Existing length bounds and authorized admin operations remain intact. Submitted quote/advance amounts are advisory enquiry data and cannot confirm a D1 payment.

**Regression.** PostgreSQL tests allow a normal enquiry and reject forged status/admin metadata.

### F09 — High — Dependency advisories

**Evidence and affected code.** The incorporated branch updates Seroval/Seroval Plugins and Zod. npm subsequently identified development-tool advisories in cross-spawn/minimatch. Trivy identified 43 Pillow advisories for local vision's Pillow 12.3.0.

**Impact.** Dependency attack surfaces include browser serialization, developer tooling and hostile image processing in the local vision pipeline.

**Remediation.** Targeted overrides use cross-spawn 7.1.1 and minimatch 11.0.12 for the affected dependency path. Pillow is pinned to 13.0.0. Both npm and Bun locks are synchronized.

**Regression.** Final npm audit reports zero advisories across development and production dependencies. OSV scans all three source lock/requirements files with zero findings. Trivy's final full-severity local run reports zero dependency findings. Python vision tests pass with the updated Pillow. Future advisory coverage can change.

### F10 — Medium — Incomplete durable administrator audit

**Evidence and affected code.** D1 order/payment audit existed. Supabase business-table edits lacked a shared append-only administrator trail.

**Impact.** Privileged customer, product and workflow changes were harder to attribute.

**Remediation.** A restricted audit table and SECURITY DEFINER trigger record actor, time, table, action, record identifier, changed field names and status transitions on 18 business tables. Full customer values, photographs and private note text are omitted. Authenticated users cannot modify audit rows.

**Regression.** Administrator mutation creates attributed metadata, ordinary users cannot read it and administrators cannot delete it through the application role.

**Remaining.** Some R2 catalogue-price/event mutations lack equivalent durable per-action history. External database/service operators remain outside application-role audit guarantees.

## Scanner evidence and testing

| Check | Observed result |
|---|---|
| Baseline application | 68 passed, typecheck/build passed |
| Hardened native suite | 86 passed, zero failed/skipped |
| PostgreSQL role tests | Complete source migration history, reproduction and repaired anonymous/customer/admin checks passed |
| Python vision and sanitization | 4 passed with Pillow 13.0.0 |
| TypeScript / Vite | Passed, existing bundle-size warnings remain |
| Cloudflare Functions | Wrangler 4.94.0 compiled actual functions successfully |
| Semgrep 1.188.0 | 83 rules, 246 files, zero findings with OWASP and local rules |
| Gitleaks 8.30.1 | 301 historical commits scanned, zero untriaged findings after exact exceptions |
| npm audit | Zero vulnerabilities in final audited lock |
| OSV-Scanner 2.7.1 | Three source lock/requirements files, zero findings |
| Trivy 0.77.0 | Zero final vulnerabilities/secrets, no supported IaC configuration detected |
| ZAP 2.17.1 | Local active/passive scan, zero high alerts, 36 medium CSP alerts and 9 informational alerts across local responses |
| Playwright | 13 journey/renderer/responsive checks passed, zero page errors, synthetic owner sign-in and real customer/owner handlers |

Raw runs were kept outside the source tree. CI recreates reports and retains local ZAP results for seven days. No real customer records were included in fixtures or screenshots.

Gitleaks' eight exact historical exceptions cover four demo queue idempotency strings, one localStorage key, two fixed synthetic test signing fixtures and one Firebase public browser API key. The Firebase key's provider restrictions remain unverified. This is a public-client credential classification, with no claim that its Google API restrictions were verified. The selected project's intentionally public publishable key also has an exact-value, exact-path Gitleaks allowlist. Default detection remains enabled and a synthetic secret in the same file path is still detected. No history rewriting was performed.

## Deployment integration observations

The branch's GitHub security aggregate and the three existing verification workflows passed on commit `53aef67fb389df83f27af94e079ff55166b68802`. Cloudflare Pages reported a successful branch-preview build. A separate `Workers Builds: rajmoti-studio` integration reported failure. Its diagnostic link requires an authenticated Cloudflare account, so the cause and that integration's deployment configuration remain unverified. This check is separate from the successful Pages preview. Inspect it before production approval.

## Unresolved and untested components

- The approved Supabase access repair is live. Reconcile its missing migration-history ledger, provision private buckets and validate remaining D1/private-gallery changes in staging with a recoverable backup.
- Verify Cloudflare DNS, TLS mode, origin exposure, bypass/cache rules, Turnstile hostnames and free-tier rate controls in the actual account. Protect owner/Auth/gallery-code endpoints without blocking portfolio indexing or legitimate crawlers.
- Configure and verify provider MFA, OTP/password throttling, signup/email confirmation, redirect allowlists and session policies. Existing owner passwords and historical admin role rows require account review.
- Connect the local full-decoding tool or another isolated validation stage to the remote upload lifecycle before claiming complete pixel validation. Benchmark the final parsers under realistic workerd concurrency.
- Public enquiry INSERT remains an anonymous intake surface. Verify spam controls and provider quotas, and plan a server-verified CAPTCHA intake before claiming abuse-rate protection.
- Complete durable R2 price/event auditing. Review retention/export access for the new audit table.
- Review medium CSP warnings. The compatibility-preserving policy covers framing, base URI and objects. A strict script/style/source policy requires a browser-verified inventory of Turnstile, maps, Instagram, fonts, media and animations.
- The live views, functions, policies and bucket count were inventoried. GraphQL limits, Realtime publications, deployed secrets and Auth controls still need provider verification.
- Activate required-check protection for `Security gates / deployment-gate` and connect deployment approval to it. A workflow file alone cannot prevent a direct main push from triggering the current Cloudflare deployment integration.

This audit establishes tested source improvements and reproducible security gates. Its results cover the stated scope and limitations.

## Distributed delivery staging extension, 9 December 2026

This extension remains in draft PR 32. Production migration, credentials, model approval and live provider benchmarks are pending. The original 34-check matrix remains the baseline for the commercial website.

| Finding | Severity and evidence | Business impact | Remediation and regression |
| --- | --- | --- | --- |
| Native inference telemetry attempted outbound access | Medium privacy concern, automatic review stopped the first local CPU batch after ONNX Runtime attempted Microsoft telemetry | Execution metadata could leave a local-only processing boundary | Explicit telemetry disable before session creation. Linux benchmark additionally denies and verifies IPv4/IPv6 socket creation through seccomp. Offline guard test and complete rerun pass. The interrupted run is excluded from evidence |
| New distributed uploads require atomic tenant capacity accounting | Preventive control for newly introduced ingestion | Duplicate or concurrent submissions could exceed the purchased photographer allowance | Tenant row locks, stable reservation reference and single-transaction catalogue/quota commit. Negative, duplicate and cross-tenant tests pass locally. True concurrent PostgreSQL regression is added to CI and its result must be checked before approval |
| Client face embeddings are untrusted | High-impact trust boundary covered by preventive design and negative tests | A forged vector could otherwise discover private event photographs | Trusted matching intersects current existing guest asset grants, validates tenant/event/model/hash and publication, and creates a five-minute session-bound discovery reference. It creates no photo access grant. Tests include no-match, another event, revocation, consent and throttling |
| Large candidate browser model exceeds experimental download budget | Medium availability/usability constraint, actual 260,694,151-byte AuraFace weight | Budget phones may incur slow downloads or memory pressure | Default 32 MiB budget rejects the model. Only an explicit localhost synthetic lab override permits it. Physical mobile tests, a smaller approved model and guest selfie activation remain pending |

Private indexes, originals and pre-generated previews are private provider objects. Admin index ingestion streams provider verification into a bounded 9 MiB parser, validates all rows and same-event asset IDs, then commits through an audited server-only function. Quota reservation release after expiry requires verified provider cleanup. No automatic customer-object deletion is added.

The private CPU fallback is a prepared artifact. Its production registry rejects unapproved models, and real Cloud Run IAM, model delivery, gateway invocation, deployment, billing and cross-instance replay behavior remain unverified. Face recognition accuracy requires consented labelled data and an independently recorded threshold. Model licences and hashes are preserved under `docs/genesis-models` and the registry. This work establishes no claim of complete application security.

OSV also identified vulnerable older transitive AnyIO, certifi and idna versions allowed by the initial optional Python service requirements. The installed evaluation environment already used patched releases. Explicit pins now require AnyIO 4.16.0, certifi 2026.11.20 and idna 3.21 for reproducible service dependency selection. Native ZIP browser regression exposed Origin-null form behavior under no-referrer. A purpose-scoped, expiring HMAC form permit now preserves CSRF validation, private referrer handling and native streaming downloads.

## Selected-project access repair and admin connection portal

### F13 — Critical — Client TRUNCATE and auxiliary table privileges

**Evidence.** Live grants gave anonymous/authenticated roles TRUNCATE, TRIGGER and REFERENCES on public tables. RLS does not govern TRUNCATE. This was verified through metadata and a synthetic reconstruction. Production destructive operations were excluded.

**Impact.** A SQL-capable client path could bypass row-level protection for destructive table operations. PostgREST exposure alone does not establish a working TRUNCATE exploit.

**Remediation and verification.** `20261209152841_least_privilege_project_access.sql` revokes these privileges on current tables and postgres-owned future defaults. The approved live receipt shows zero client TRUNCATE grants. Synthetic tests preserve ordinary owner operations and reject customer privileges.

### F14 — High — Email-derived registration roles and broad profile/settings reads

**Evidence.** The inspected `handle_new_user` assigned an admin role from a matching email string. Authenticated profile/settings reads exceeded the intended customer boundary.

**Impact.** Email/provider identity assumptions could confer administrator privileges, and ordinary accounts could read internal profile/configuration records. Actual account takeover was not attempted.

**Remediation and verification.** The new migration restricts registration to profile creation, removes client trigger-function EXECUTE, permits own-profile/admin reads and allowlists public settings. The existing administrator remains present. Live function metadata confirms email-derived admin assignment is removed. Synthetic tests cover role injection, profile/settings boundaries, replay and phone-linked notes.

The admin connection portal adds owner-only sanitized configuration diagnostics, project alignment checks, per-table results, setup dialogs and actual PKCE Connect entry points. `docs/SUPABASE_PROJECT.md` records the receipt and remaining provider/deployment validation. The CLI telemetry interruption and guarded-preflight corrections are recorded there.
