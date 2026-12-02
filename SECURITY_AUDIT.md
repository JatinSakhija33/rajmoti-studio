# SECURITY_AUDIT.md — Rajmoti Studio production hardening

**Review date:** 2026-12-03 (IST)  
**Source:** `JatinSakhija33/rajmoti-studio`, branch `security/hardening-20261203`, based on `main` at `f47e013`.  
**Scope:** Repository-side review of Cloudflare Pages Functions, the public TanStack Start OAuth callback, D1 migrations, Supabase client/RLS structure, private R2 media access, published frontend/admin boundaries, package configuration, and CI. This is a **targeted security hardening pass, not a complete penetration test**.

## Architecture and trust boundaries

| Boundary | Endpoints/data | Enforcement and assessment |
|---|---|---|
| Anonymous website → public gift ordering | `POST /api/orders`, `GET /api/gifts/config`, `GET /api/catalogue-prices` | Turnstile required for creating orders, server-side SKU pricing, D1 prepared statements, origin validation; strict multipart/JSON budget added |
| Guest with signed grant → existing order | `POST /api/orders/:id/photos`, `POST /api/orders/:id/payment`, `GET /api/track/:id` | Separate HMAC upload and tracking tokens, per-order verification, private R2, UTR is *pending* not proof of payment |
| Studio admin → privileged Cloudflare APIs | `/api/owner/*` | Supabase bearer authenticated user + admin role check or verified Cloudflare Access JWT; owner-only endpoints should not rely on frontend guards |
| Browser admin → Supabase | `src/routes/admin*`, database and Storage | Frontend role gate exists. Actual project RLS/Storage authorization policies **not live-tested**; verify on the correct Rajmoti project before deploy |
| Server → Google People OAuth | `/api/public/google-contacts/callback` | Service-role upsert, OAuth state; redirect/state vulnerabilities corrected; initiation is currently disabled in a demo wrapper |
| Studio admin → private originals | `/api/owner/studio-files` | Authenticated owner, immutable R2 object keys, MIME magic checks, bounded upload body and no-store response |
| Code → CI/deploy | GitHub Actions, lockfiles, Cloudflare Pages | New CI jobs for tests, Gitleaks, Semgrep, OSV and npm production critical audit. Live Cloudflare deploy secrets and controls not accessible |

**Trust model:** Client price/quantity/payment claims, browser cookie/session state, uploaded bytes, OAuth query strings, UTR values and public IDs are untrusted; privileged actions require server-side enforcement. Do not mix Google OAuth client tokens, Cloudflare Access assertions, and Supabase service-role credentials.

## Vulnerability register and implemented changes

| ID | Severity | File/endpoint | Root cause | Implemented fix | Verification |
|---|---|---|---|---|---|
| SEC-01 | High | `src/routes/api/public/google-contacts/callback.ts` and legacy copy | OAuth `state` appended a caller-controlled origin, used for redirect and token exchange: open redirect and authorization-flow confusion | Ignore embedded origin; bind callback and final return to actual request origin, validate state format, atomically consume with DELETE RETURNING | Static regression check in `tests/security-hardening.test.mjs`; live OAuth integration not tested |
| SEC-02 | High | `functions/_lib/security.js`; all mutating order/payment/catalogue APIs | Absent `Origin` header was accepted, reducing browser CSRF-origin assurance | `assertOrigin` rejects absent, null or mismatched Origin with 403 | Dynamic negative-origin regression; checkout fixture updated to include real browser Origin |
| SEC-03 | High | `functions/api/owner/orders/[id]/payments.js`, `db/migrations/0006_verified_payment_caps.sql` | Server allowed manual receipt amounts larger than remaining balance, and direct/concurrent DB inserts lacked an aggregate cap | Server-side outstanding-balance check; DB triggers prevent verified payments exceeding total on INSERT and UPDATE, including competing writers | Dynamic overpayment and direct SQLite trigger tests; production migration **not applied** |
| SEC-04 | Medium | `functions/_lib/security.js`; order UTR/payment and owner mutation endpoints | `request.json()` parsed unbounded bodies; Content-Length not sufficient for real resource protection | Stream-limited JSON parsing with strict object/type checks and 4–8 KB caps; replace unbounded JSON mutation reads | Parser regression tests (invalid type/oversize) |
| SEC-05 | High | `functions/api/orders/[id]/photos.js`, `functions/api/owner/studio-files.js` | `request.formData()` read the whole request before checking actual uploaded file size | Stream-enforced multipart budget; Content-Length checked only as early optimization; existing per-file MIME signature/size limits retained | Missing Content-Length oversize rejection regression; full malicious media scanning pending |
| SEC-06 | Medium | `functions/api/owner/studio-files.js` | Owner file POST was authenticated but lacked same-origin check | Enforce `assertOrigin` after `requireOwner` | Role/private-object tests; cross-origin negative test to be expanded |
| SEC-07 | Medium | Public/owner mutation exception handlers | Some database/service exception messages could reach clients | Generic 5xx responses, preserve useful 4xx validation and auth errors | Build/regression tests; manual fuzzing pending |
| SEC-08 | Medium | `public/_headers` and `functions/_lib/security.js` | Missing explicit CSP protection against framing and embedded objects; HSTS absent; JSON API responses lacked referrer/noindex restrictions | Added `frame-ancestors 'none'; base-uri 'self'; object-src 'none'`, HSTS, and JSON privacy/noindex/frame headers | Automated secure JSON-header test; live response/header verification pending |
| SEC-09 | High / partially fixed | Dependency lockfiles and `package.json` overrides | Old explicit `seroval@1.6.2` overrides exposed 6 high advisories; Zod 3.x and some developer packages remain vulnerable | Patched `seroval` and `seroval-plugins` to 1.6.12, regenerated both `bun.lock` and `package-lock.json`, verified npm/Bun install, tests, build and typecheck. Separate major-version Zod migration remains | OSV no longer lists Seroval advisories after patch; Zod and dev dependencies remain |

## Control review against requested areas

| Requested area | Current assessment |
|---|---|
| Unauthorized admin API | Owner API uses independently verified bearer + admin or signed Cloudflare Access JWT; no live account/role matrix tested |
| Privilege escalation / IDOR | Order media uses order-bound IDs/tokens and owner-only private endpoints; tenant-level resources/RLS still need authenticated staging tests |
| Credential leakage | Gitleaks v3 scan on this branch passed; historic exposure and runtime environment secrets not independently audited; rotate any leaked credentials |
| Negative quantity / price | `cleanOrder` rejects non-integer, negative, zero and extreme quantities; server recalculates SKU prices; regression exists |
| Coupons | No verified production coupon redemption endpoint in the inspected gift checkout; test any future coupon implementation separately |
| OTP / dev authentication | Admin use-auth role gating reviewed; real password reset/OTP flows and demo-mode deployment configuration not verified |
| SQL injection | Inspected D1 order/payments queries use bound parameters; full codebase static scan configured; no live SQLi fuzzing |
| Environment exposure | No secret .env uploaded here; `.env.example` contains placeholders; origin-hosted asset exposure untested |
| JWT | Cloudflare Access owner JWT verifies RS256 signature, issuer, audience, expiry/nbf and email allowlist; Supabase bearer verified with Auth server + role query |
| Rate limits | Turnstile on new order intake; **no verified distributed WAF/edge rate-limit policy** for all guest/owner endpoints. Still required |
| Password reset | No authenticated staging negative tests; manual test matrix required |
| XSS / CSRF / CORS | Origin enforcement hardened for mutating Pages Functions; multipart and JSON validation strengthened; dynamic XSS/CORS testing not done |
| Uploads | MIME signature and file-size verification exist; file re-encoding, content disarm and antivirus scanning not implemented |
| Payment/order tampering | Server prices, manual bank reconciliation, ledger idempotency and new overpayment DB triggers; no real bank webhook configured |
| Races / duplicate requests | D1 request_key unique, signed grants, versioned catalogue storage and payment aggregate triggers; Cloudflare WAF rate limits still open |
| Mass assignment | Order payload maps explicit approved fields; owner PATCH rejects financial fields; other admin modules require broader audit |
| SSRF | Google provider endpoints are fixed; callback redirect origin now local. No global SSRF sink scan/fuzz validation |
| Third-party components | OSV found vulnerable dependencies; fix safely before release |
| Private downloads | Owner-only private R2, per-order HMAC tracking/upload; validate signed link scope/expiry with staging and a revoke drill |
| AI prompt injection / tool execution | No authorized AI tool-execution backend in inspected production main; unmerged prototype feature branches are not audited here |
| AI credit/resource abuse | Turnstile only applies to order submit; any real AI event face-search backend needs quota limits and event-level authentication |
| Sensitive data logging | Public error leakage reduced; external logs/Supabase service-role behavior not reviewed end-to-end |
| Denial of service | Body budgets added; distributed rate limiting, upload CPU decode budgets and per-account quotas remain |
| Webhooks/replay | Gift checkout currently relies on manual UPI verification; no payment webhook replay test applicable until a verified gateway is integrated |

## CI evidence / command record

Workflow: `.github/workflows/security-gates.yml`:

- `npm ci`
- `npm test`
- `npm run build`
- `npm run typecheck`
- `npm audit --omit=dev --audit-level=critical`
- Gitleaks v3 full history scan
- Semgrep OWASP high-severity scan
- OSV scanner (initially advisory until known baseline can be triaged)

GitHub Actions [46967816823](https://github.com/JatinSakhija33/rajmoti-studio/actions/runs/46967816823) initially failed the test suite because older fixtures omitted mandatory browser Origin headers. Fixtures were corrected, not the CSRF rule.

**Latest verified run [46968326230](https://github.com/JatinSakhija33/rajmoti-studio/actions/runs/46968326230):**
- `npm ci`: **PASS**.
- `npm test`: **PASS, 52 passed / 0 failed**.
- `npm run build`: **PASS**.
- `npm run typecheck`: **PASS**.
- `npm audit --omit=dev --audit-level=critical`: **PASS at critical threshold** on initial run with seven high advisories. The Seroval patch removes its six advisories; **Zod still has a high-severity finding**. Re-run evidence on the final commit is tracked by GitHub Actions.
- Gitleaks v3: **PASS**.
- Semgrep OWASP rules: **PASS** (configured high-confidence ERROR severity).
- OSV dependency scan: **FINDINGS / non-blocking job failure** from known packages. The overall workflow cannot be considered a clean security bill of health.

The initial npm audit output included `seroval <=1.6.10` (6 advisories) and `zod <4.6.6` (1 advisory). Seroval and Seroval Plugins now use **1.6.12** with updated lockfiles, verified in isolated [PR #24](https://github.com/JatinSakhija33/rajmoti-studio/pull/24), merged into this security feature branch (not production). Zod requires a major-version transition.

The initial OSV run found `seroval@1.6.2`; the post-patch OSV scan no longer reports those Seroval advisories. It still reports production `zod@3.25.76` (GHSA-mrhx-c7xc-m3w5), development `cross-spawn@7.0.6` (GHSA-ghv9-86vm-4v8m), and `minimatch@10.2.6`. Consult the scanner for complete results, and do not double-count identical advisories across lockfiles.

## Remaining blockers to production approval

1. **Resolve outstanding Zod 3.x and development-dependency advisories**. Seroval is patched to 1.6.12 and both lockfiles regenerated/tested. Do not blindly bump Zod to v4 without migration tests.
2. **Apply and validate D1 migration `0006_verified_payment_caps.sql`** to the correct production/staging database after a backup, inspect pre-existing verified payment overages, and test payment workflows on a copied staging database.
3. **Staging authenticated user-role matrix:** anonymous, user, studio admin, expired/revoked user, cross-user/cross-order token and concurrent payment retries.
4. **Confirm actual Supabase project identity and RLS policy behavior** for all `admin` routes, storage buckets and server functions. Current connected Supabase may not represent Rajmoti; never run migrations on the wrong project.
5. **Configure edge-side rate limits** on order, tracking, UTR and upload endpoints; limit IPs/accounts/tenants, origin validation alone does not stop scripted abuse.
6. **Run ZAP against an explicitly authorized staging deployment**, not real customer data, with synthetic users and non-destructive rules.
7. **Validate real Cloudflare headers, cookies, routes, storage binding permissions, upload decoder, and admin session revocation** after staged deployment.
8. Consider a strict script/style `Content-Security-Policy` in report-only mode and then enforce after reviewing inline scripts and LightWidget.
9. Establish encrypted recovery backups and a restoration rehearsal for D1/R2/Supabase (retention and least-privilege keys).

## Production readiness

**NOT APPROVED FOR PRODUCTION DEPLOYMENT.** This branch contains security fixes and test gates, but dependency vulnerabilities remain and live/staging verification is incomplete. No customer data, live secrets, D1 database or production Cloudflare deployment was modified during this audit. Security scanner success is not a guarantee of complete security.
