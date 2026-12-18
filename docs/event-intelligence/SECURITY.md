# Security and privacy workstream

Reviewed 11 December 2026 against canonical integration base `c5efa7f348089776964710bedd13b4e5f3c2fe1f`.

## Ownership and files inspected

This workstream owns the fixed administrator identity contract, server and browser checks, restrictive SQL migration and authorization regressions. The coordinator owns shared event schemas and live operations. Storage, worker and collection changes receive independent review from this workstream.

- `functions/_lib/security.js`, owner endpoint imports and Cloudflare Access JWT validation.
- `src/lib/use-auth.tsx`, `src/lib/admin-auth.functions.ts`, `src/routes/auth.tsx` and admin route guards.
- Historical `has_role`, `handle_new_user`, role/profile/storage policies and production security migrations.
- `functions/_lib/face-search.js`, `guest-delivery.js`, private-index authorization and private-delivery/Genesis schema contracts.
- Collection specialist APIs/schema, physical-object storage and recovery, worker API/SQL, local queue and outbound protocol during the initial independent review.
- Native authorization fixtures, Cloudflare JWT tests and browser authentication fixtures.

## Findings and implemented controls

| Finding | Impact | Control |
|---|---|---|
| An account with an admin row could reach owner APIs outside the requested identity set | Excess administrator access | Fresh Auth verification requires an approved email and `email_confirmed_at`, followed by the separately assigned admin role |
| Configurable `OWNER_EMAILS` could widen Cloudflare Access authorization | Deployment values could expand access | Fixed email intersection, trusted signed Access JWT and service-only database verification of current confirmed admin role |
| Historical registration assigned admin from an email string | Signup could confer administrator rights | Profile-only registration trigger, with all existing role records preserved |
| Browser role lookup lacked the explicit verified email boundary | Navigation could expose administration before checks were aligned | Fresh `getUser`, fixed identity predicate and role lookup on session changes |
| Signup routed directly into Rajmoti administration | Ordinary account creation appeared to create studio access | Ordinary signup stays on sign-in flow, confirmation opens admin only after the complete check |

The exact fixed set lives in `shared/rajmoti-admin-emails.json`.

- `jatinsakhija@gmail.com`
- `rajmotistudio@gmail.com`
- `pankajsakhija44@gmail.com`

Matching trims outer whitespace and ignores ASCII email case. Aliases and Unicode lookalikes are rejected. `confirmed_at` alone is insufficient because it can represent phone confirmation. Editable user metadata, display names and client-provided roles confer no authority.

The existing administrator role remains a separate prerequisite. The additive migration creates no accounts, assigns no roles and deletes no users or roles. Existing public portfolio, signup and ordinary non-admin role behavior are preserved. Allowlisted signup alone grants no admin access.

## Interfaces, decisions and dependencies

- `public.has_role(_user_id uuid, _role public.app_role)` retains its signature. Admin decisions join the current Auth email and confirmation so existing RLS receives the fixed restriction.
- `public.rajmoti_admin_email_allowed(_email text)` is callable only by `service_role`. Cloudflare Access uses it after trusted JWT verification and needs the matching server-only Supabase credential.
- `functions/_lib/admin-access.js` exports email normalization and identity predicates. The typed browser predicate consumes the same JSON list.
- `20261211160000_rajmoti_admin_allowlist.sql` is replayable and restrictive. It preserves existing role counts.
- No package, paid provider or billing change is required. No automatic grants are introduced for the other eligible addresses.

## Independent review findings

The existing face matcher has deployment flags, explicit consent, tenant search enablement, model-commercial approval, weight/preprocessing integrity and recognition-calibration gates. Results are intersected with existing event grants before persistence. SQL persistence and retrieval independently intersect current grants. Similarity establishes no photograph access. Biometric flags remain disabled.

The collection model uses composite event foreign keys, immutable asset and association identity, bounded transient command arrays, manual approval and version checks. Initial review found removal from a non-default person collection could leave grants because sessions lacked source provenance. The corrected specialist draft adds event-bound `guest_sessions.source_collection_id`, source-aware invitations and a deletion trigger. Source removal revokes its grants, published-membership removal revokes every corresponding grant, including direct privileged cleanup. NULL-source selected-photo invitations retain documented snapshot semantics. Integrated regression execution must cover both paths.

The worker protocol is quality-only, outbound HTTPS to the studio endpoint and redirect-blocked. Strict nested result reconstruction permits numeric quality metrics, bounded safe metadata and previews, with an empty pretrained-model list. JPEG derivatives omit EXIF and GPS. Local original paths remain within the selected event folder and reject traversal and links. Hash verification preserves original identity. Initial review found an unlocked lifecycle read could race archival. The corrected specialist draft acquires the event row `FOR SHARE` before enqueue, claim, heartbeat and finish mutations. Integrated execution must retain that ordering.

Physical storage objects use connection/hash/variant uniqueness and service-only leases. Private finalization preserves verified references for pre-archive reservations without publishing or creating grants. New provider initialization and chunks are blocked on archived events. Consistent event-before-upload lock order and reread were requested for reservation/finalization. The coordinator must review the recovered implementation before release.

Slow stream authorization checks can exceed Cloudflare request budgets. The reviewed draft caps guest rechecks at 32 and owner rechecks at 12, then fails closed. Explicit authorized Range continuation and version checking support recovery. Native-browser automatic resumption remains unverified. FinOps owns provider speed, concurrency and low-bandwidth measurements.

## Verification and recovery evidence

Host maintenance removed the initial `/tmp` worktrees, unpublished commits and logs. Source and tests were reconstructed in a workspace worktree from the retained contracts. Results from the original pass are historical evidence and need fresh integrated verification.

The reconstructed targeted command completed with Node 22.24.0.

```bash
node --import ./tests/json-imports.mjs --test tests/admin-allowlist.test.mjs tests/supabase-security.test.mjs tests/production-security.test.mjs
```

All 13 tests passed with zero failed or skipped tests in 8.19 seconds. Tests exercise the real migration history under PGlite, ordinary-user RLS denial, allowed-but-unverified denial, outside-address admin denial, role metadata injection, role-free signup, email-change revocation and replay without changing role counts. Cloudflare tests deny forged signatures, wrong algorithms, issuer/audience/expiry errors, expanded environment allowlists and missing database roles.

The original full native suite passed 127 of 127 and typechecking passed. The original explicit demo production build passed all three browser checks against a forged stored approved confirmed admin session, with zero privileged requests and page errors. The original independent Python queue suite passed six tests and five extra path checks rejected absolute, parent and symlink variants. The reconstructed full native suite subsequently passed 127 of 127 in 31.59 seconds, typechecking passed and the reconstructed demo build passed all three browser checks. The recovered integration source review and fingerprints are recorded in SECURITY_RECOVERY_REVIEW.md.

```bash
node --import ./tests/json-imports.mjs --test tests/*.test.mjs tests/*.test.cjs
npm run typecheck
VITE_DATA_MODE=demo npm run build -- --outDir security-results/admin-demo-dist
EDGE_PATH=/path/to/chrome-headless-shell node tests/admin-demo-browser.mjs
```

The demo regression is included in `security-gates.yml`. Browser fixtures use synthetic confirmed admin identities. Provider storage-account identities remain separately authorized and may differ from the admin allowlist.

## Limitations and configuration

PGlite stubs managed Auth/Storage and executes a different PostgreSQL runtime from the managed project. Live managed-service acceptance, provider MFA and OTP settings, real Drive/OneDrive throughput, physical worker access, browser resume behavior and backup restoration require environment evidence.

This workstream performed no live database, account, provider, permission or billing mutation. The coordinator owns backups, managed-service migration verification and deployment decisions. Both email confirmation and owner-assigned administrator role remain mandatory for every eligible account.

## V1 private photo delivery audit · 12 December 2026

Scope covers normalized event routes on the development branch. Public portfolio, product photography and legacy galleries have separate policies.

- The printed event URL locates the event. An organizer can issue a one-use invitation valid up to 90 days. Redemption stores only hashes and caps the guest session at one hour. An earlier event or invitation expiry wins. The browser cookie is Secure, HttpOnly, SameSite=Lax and host-only.
- Preview and download paths contain the asset UUID only. Their paths are stable. Access expires through the server-checked session. Copying a path alone gives another browser no access. Every range request repeats grant, event, publication version, membership, approval and download checks. Owner routes require current administrator authorization and event membership of the asset.
- ZIP form permits expire in 60 seconds and bind the selection, publication version, event and session. Same-origin JSON downloads use the session directly. ZIP checks all entries upfront and authorizes each file again when opened. Each guest stream rechecks at 1 MiB or five seconds, including after a stalled read, and checks session expiry before forwarding bytes. Previously delivered bytes cannot be recalled. The 20-check guest budget and provider limits can interrupt large ZIPs. Prefer segmented individual downloads when this happens.
- API responses disable browser and CDN caching through middleware. Cloudflare passes through authenticated bytes. Provider URLs and OAuth credentials stay server-side. Drive read checks reject missing permission lists, anyone and domain grants. OneDrive checks anonymous and organization sharing links before consuming the temporary Graph download URL.
- Named collaborators may still have direct provider access. Before the pilot inspect the actual private Drive root, ancestors and existing file shares for unintended users or groups. Check deployed cache rules and verify from a second signed-out device that copied preview and download paths fail. On a staging event revoke the invitation and retry the original, preview and ZIP. Local tests use synthetic storage and migrated SQL. Live provider permissions and edge configuration require independent verification.
