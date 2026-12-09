# Verification evidence and unresolved risks

## Local results

| Check                            | Result                             | Scope                                                                                                                                     |
| -------------------------------- | ---------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| Native JavaScript suite          | 103 passed, zero failed or skipped | Existing features plus provider/gallery regressions                                                                                       |
| Python suite                     | 7 passed                           | Existing quality/sanitize tests and three libvips derivative tests                                                                        |
| New browser checks               | 9 passed, zero page errors         | Existing admin event route, QR/SVG/browser PDF, holding page, mobile preview-first gallery, pagination, download, both Share paths, pause |
| Existing browser checks          | 13 passed, zero page errors        | Homepage, portfolio, checkout, manual UPI verification, private photos, admin order workflow and product renderers                        |
| TypeScript                       | Passed                             | Full application                                                                                                                          |
| Vite production build            | Passed                             | Existing application and incremental hash worker                                                                                          |
| Cloudflare Pages Functions build | Passed                             | Real edge bundle compilation                                                                                                              |
| npm audit                        | Zero reported vulnerabilities      | Locked JavaScript dependencies at verification time                                                                                       |

The browser fixture uses actual Pages handlers and disposable PostgreSQL. Official provider HTTP, Supabase Auth/PostgREST transport and Turnstile are simulated where relevant. Native tests exercise PostgreSQL permissions and functions using the complete source migration fixture plus the V2 candidate and the new extension, applied twice. These are local regression results. They do not verify the inaccessible production schema or live provider performance.

## Security properties tested

- Empty events and permanent QR creation with no storage account or worker, retry idempotency and immutable public codes.
- Active session, event binding, publication membership/version, approval, expiry, invitation replay, excluded assets, download-disabled events and revocation.
- Guessed foreign IDs and cross-event foreign-key relationships fail. Anonymous/customer roles cannot read guest secrets or provider token columns.
- Cursors are tied to event, session and access version. Provider relocation retains canonical asset and event identities.
- Attachment filenames reject path/control characters. Single-range validation checks requested and returned bounds.
- Download streams avoid whole-file reads. Mid-stream authorization failure cancels upstream. Shared cache headers are disabled.
- Graph capability URLs remain on the server and receive no OAuth bearer. Arbitrary redirect hosts, credentials and unsafe schemes fail.
- Provider-specific chunk alignment, lost upload response recovery, lease fencing, hash verification, canonical hash/recipe deduplication and token-refresh revision fencing.
- Original files remain immutable while derivative orientation, metadata stripping and pixel limits are validated.
- A configured R2 binding never silently activates the new guest path.

## Findings corrected during implementation

| Issue                                                        | Impact                                                       | Remediation and regression                                                                                                                 |
| ------------------------------------------------------------ | ------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------ |
| Pilot coupled catalogue and delivery bytes to R2             | Cloud storage could become a prerequisite before measurement | New gated Supabase-backed identity and private provider adapters, explicit refusal of automatic fallback                                   |
| Provider URLs or credentials could become guest capabilities | Unbounded folder/file access if leaked                       | Same-origin per-asset streaming, encrypted sessions, no provider values in guest response, redirect and bearer tests                       |
| Lost upload responses and concurrent completion              | Duplicate/corrupt catalogue state                            | Provider-confirmed offset recovery, database leases, streamed read-back SHA, transactional canonical commit and recipe deduplication tests |
| Revoked publication or stale invitation                      | Previously authorized access could survive a change          | Access-version checks, one-use invitations, per-request grants and bounded stream rechecks                                                 |
| Provider Retry-After longer than one hour                    | Early retry could violate throttling                         | Preserve the provider's valid delay, regression includes a two-hour delay                                                                  |

## Pending verification

Actual Supabase schema inspection, real migrations, advisors, live role/grant tests, official OAuth consent, reconnect and refresh rotation, root permissions and app-folder behavior are pending authorized account access. Drive and OneDrive capacity and latency remain untested. Real browser Safari/Android sharing behavior, Cloudflare streaming cancellation and edge resource ceilings also need staging evidence.

Large-file ingestion, atomic quota reservations, automatic orphan/session cleanup, worker device pairing/revocation, server-side decoding/quarantine dispatch, licensed model/biometric registry, selfie consent/expiry cleanup, legacy import/reconciliation and reviewed cutover remain pending architecture slices. The browser pilot uses 10 MiB originals and organizer-selected grants. Key rotation and provider account revocation require operational rehearsal.

The existing broad application threat model and security audit remain in the repository root. This feature requires review and staging sign-off before activation.
