# Event lifecycle and frontend engineering

## Source discovery and ownership

This consolidated lifecycle/QR and frontend role inspected canonical private-provider commit `c5efa7f348089776964710bedd13b4e5f3c2fe1f`. Inspected sources include admin event routes, legacy galleries, canonical private-provider workspace, upload queue, contacts/session APIs, QR renderer, `/e/[publicCode]`, owner events/assets/lifecycle/publication/invitation handlers, guest session/matches/photo/ZIP delivery, guest JavaScript/CSS and canonical event/private-provider migrations.

The canonical path already creates empty events, stable public identifiers, holding pages, private provider OAuth/resumable transfers, normalized media assets and session-authorized guest pages. Existing legacy UI depends on collection-first JSON retrieval and is retained in a collapsed compatibility section. The canonical path is now primary.

| Area | Source changes |
| --- | --- |
| Lifecycle | Existing draft/shooting/production/delivered transitions, closure by archive, restore, optimistic version checks |
| Stable event locator | Existing SVG/PDF QR plus new 1800×2190 PNG, no invitation embedded |
| Provider connections | Independent provider readiness and missing setup reasons, Drive-first status, account/quota health, optional R2 |
| Customer | Existing contact search and linked customer during event creation |
| Uploads | Existing resumable queue reused with files, folder picker, drag/drop files, bounded batches and independent archive progress |
| Review | Cursor photo pages, pending-ingestion approval blocked, owner-authenticated preview/download on intent |
| Collections | Manual many-to-many associations, reverse lookup, paged retrieval, version conflicts, approved publication/invitation snapshots |
| Worker | Quality-only pair/revoke, heartbeat, counters, failed-job recovery |
| Guest | Controlled near-viewport thumbnail loading, Save-Data behavior, bounded tab favorites, existing selections, secure Range downloads and file sharing |

Shared authentication, SQL, provider adapters and worker endpoints remain with their corresponding agents. Integration preserves our GET-only pagination hunk and storage's POST ingestion hunk in the shared assets endpoint. No shared security source or SQL was edited here.

## Architecture contracts

The public event code is a locator. Invitations, sessions, publication, expiry and per-photo grants independently authorize access. Additional uploads preserve the same URL/QR and require intentional approval/release and fresh invitations. Existing grants never silently expand. Archive controls rely on the database agent's atomic publication pause/access-version increment. Restore remains paused until explicitly republished.

`GET /api/owner/events/:eventId/assets?limit=48&cursor=<uuid>` returns `{assets,cursor}`. Limits are integers 1–100. It filters the event, orders IDs and requests one extra row. Approval UI rejects pending ingestion. No-cursor callers receive a bounded first page.

`GET /api/owner/connections` supplies per-provider readiness. `POST /api/owner/storage-connections` action `test` returns private-root, writable and quota information. A null writable result is displayed as awaiting actual upload. OAuth navigation is restricted to HTTPS official Google/Microsoft authorization hosts. R2 is not consulted by Drive connection logic.

The normalized collection UI uses these database-owned endpoints.

| Route below `/api/owner/events/:eventId` | Contract |
| --- | --- |
| GET/POST `/collections` | `{items,cursor}` or create `{name,customerId?,requestId}` |
| GET `/collections/:collectionId/assets` | `{collection,items,cursor}`, 24 rows |
| POST `/collections/:collectionId/assets` | `{action,assetIds,approved,version}`, maximum 500 selected references |
| GET `/assets/:assetId/collections` | Paged reverse associations |
| POST `/collections/:collectionId/publication` | `{expiresAt,downloadsEnabled,approved:true}` |
| POST `/collections/:collectionId/invitations` | `{expiresAt}`, returns explicit one-use invitation |

Junctions persist membership. Removing an association preserves originals. Archived events disable creation/addition/publication but permit privacy corrections. Publishing establishes the current event release and invalidates prior sessions. The interface asks for fresh invitations.

GET `/api/owner/events/:eventId/worker` reports readiness and queued/running/done/failed counts. POST `pair` downloads a private event-scoped config, `revoke` invalidates it, `retry` requeues bounded terminal ordinary analysis jobs. Polling occurs every 30 seconds while visible. No token is placed into a visible command or repository file. Experimental face-index import is absent from the primary interface. The permitted worker mode is quality-only.

## Delivery safeguards

Guest previews receive source URLs near the viewport and use lazy image decoding. Save-Data disables automatic page fetching. Favorites contain at most 500 UUID references in tab session storage, with in-memory fallback. Favorites confer no access. Existing five-photo ZIP selections remain authorized by the server.

The shared browser downloader starts after user intent. It requests 512 KiB ranges and verifies strong ETag, If-Match, Content-Range, byte counts, supported image type and total size. At most 20 MiB is assembled in the browser, with one preparation at a time. Transport interruption halves the range to a 64 KiB minimum with at most three retries. Authorization changes, immutable identity changes and malformed ranges fail without releasing partial data. Throttling establishes a cooldown.

Server streaming remains independently authorized and bounded. Native browser download remains a fallback. Web Share requires file support and a fresh user tap after preparation. No broad phone-storage permission or automatic Photos-save claim is introduced. Failed API response bodies and the successful session response body are cancelled to release browser resources.

Original uploads reuse existing resumable queue metadata. Browser batches accept up to 200 JPEG/PNG/WebP images, retaining the existing 10 MiB per-image limit. Archive transfer and local analysis progress are separate. Pending/failed transfer metadata remains recoverable through same-file reselection.

## Verification and evidence

Workspace maintenance removed the first unpublished worktrees. Source was reconstructed on a fresh canonical worktree and committed incrementally. The following results were rerun against recovered source.

| Command | Actual result |
| --- | --- |
| Node 22 `--import ./tests/json-imports.mjs --test tests/event-workspace-ui.test.mjs tests/private-photo-download.test.mjs` | 7 passed, 0 failed, 0 skipped |
| `npm run typecheck` | Passed |
| `npm run build` | Passed, 15.55 seconds, existing large-chunk warnings |
| Recovered-source `tests/event-qr-browser.mjs` with real Chromium | Valid 1800×2190 PNG, 158,420 bytes, stable locator with no embedded authorization |
| Virtual 10 MiB at 128 kbit/s fixture | 20 range requests, 640 virtual seconds, maximum 32 seconds and six 5-second guard rechecks per segment |
| Interrupted transfer fixture | Two retries reduced ranges to 128 KiB and completed with stable ETag |
| Negative delivery fixtures | 403 revocation, 412 identity change and malformed ranges rejected without partial files |

The bandwidth fixture executes the real downloader with synthetic numerical time. It is not a live provider performance claim. Actual three-sample low-bandwidth browser measurements against integrated source are supplied by the release role. `tests/event-qr-browser.mjs` exercises real Chromium PNG generation on loopback and records dimensions/signature when a browser binary is available. Its recovered-source result is recorded above.

## Remaining configuration and limitations

- Owner access depends on verified allowlisted email plus role, enforced by the security agent. RLS, immutable event identity, atomic archival and membership mutations depend on the integrated database migration.
- Canonical event/private-provider schema, additive collection/worker migrations and server OAuth configuration must be deployed. A disabled environment shows genuine missing setup requirements.
- Live provider OAuth, real quota, upload/retrieval concurrency and production account acceptance remain unverified in this role. No Drive/OneDrive speed or capacity is promised.
- Prepared browser downloads are limited to 20 MiB. Native streams remain subject to provider/edge limits. Closing the tab loses its in-memory preparation.
- Favorites last for the current tab. Collections use one current event publication. New photographs require explicit release/invitation work.
- Provider checksums/deduplication, token refresh, streaming revocation and worker recovery are tested by their subsystem owners and integrated acceptance suite.
- Biometric consent, licensing, accuracy and privacy validation remain required before any identification or automatic person assignment.
- No billing method, paid subscription, R2 activation, cloud AI, new framework or new database was introduced.
