# Private provider guest delivery

Review branch `feat/private-provider-gallery-20261209`, based on `bcf88790433ebc2bb0e07cfb30364b6773b7098f`.

## Release status

The existing React admin, Cloudflare Pages Functions and Supabase authentication are reused. `/admin/events` contains the gated provider workspace. The existing operational pilot remains available. This branch adds tested guest-delivery slices, chunked ingestion and offline derivative processing.

`EVENT_ENGINE_V2_ENABLED` stays off in production. The SQL is a review-only rehearsal extending the existing V2 candidate. The connected Supabase account denied access to Rajmoti's project and listed an unrelated project. Actual production schema compatibility, project grants, provider OAuth and live provider performance remain unverified. No production migration, paid service, new R2 binding or deployment flag was enabled.

Guest access currently uses organizer-issued, one-use invitations granting selected approved assets. Selfie matching, face embeddings and semantic search are pending licensed-model and consent work. The `matches` route returns authorized grants.

## Implemented slices

| Slice                        | Implementation                                                                                                                                                             | Verification boundary                                                                                                 |
| ---------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| Empty event and permanent QR | Atomic event creation with idempotency key and immutable random code, holding/paused/expired pages, browser SVG and Print → Save as PDF                                    | Actual handlers and disposable PostgreSQL, browser UI and PDF export                                                  |
| Private connections          | Official OAuth authorization code with PKCE, owner-bound state, encrypted versioned tokens, reconnect identity and fenced refresh                                          | Mocked official APIs and database lease tests. Real consent pending                                                   |
| Ingestion                    | IndexedDB metadata queue, incremental Web Worker hash, provider-specific chunks, recover confirmed offsets, streamed server read-back SHA-256, canonical asset transaction | Actual HTTP handlers and PostgreSQL with mocked Drive HTTP, including lost response, corrupt bytes and duplicate hash |
| Processing                   | Browser canvas preview before upload, server JPEG metadata stripping check, offline libvips 256/640/1280/2560 JPEG recipe                                                  | Synthetic decoder, orientation, metadata, pixel-limit and immutability tests                                          |
| Guest delivery               | Session-bound cursor, 24 assets per page, lazy previews, authenticated streaming originals, ranges, bounded reauthorization, Download and Web Share fallback               | Actual authorization RPCs, mocked provider transport and mobile Chromium                                              |
| Provider evaluation          | Separate official Drive and Microsoft Graph adapters, live benchmark runner and synthetic gateway runner                                                                   | Live Drive and OneDrive runs blocked by missing test authorization                                                    |

## Request flow

1. An administrator creates an event before selecting storage. Its `/e/{public_code}` identity is committed in the database transaction.
2. Official consent connects a private application-owned root. Provider tokens are encrypted in server-only tables.
3. Folder setup uses a persistent operation and a reserved Drive ID or recovered OneDrive folder ID. Retries reconcile the existing operation.
4. The browser processes a small preview and hashes the selected original in bounded worker chunks. IndexedDB retains metadata. Source files require reselection after browser closure.
5. Authenticated API chunks enter the selected private account. Provider session capabilities stay encrypted on the server. Read-back verification precedes canonical catalogue creation.
6. An administrator approves and explicitly publishes a collection, then creates an invitation limited to chosen photographs.
7. Guests receive an opaque HttpOnly session. Each list, preview and original request checks the event, publication version, expiry, session, approval, collection membership and asset grant.
8. Provider bytes stream through the backend. Provider IDs, original folders, tokens and temporary provider capability URLs are absent from guest responses.

## Operational limits

The initial browser workflow accepts JPEG, PNG and WebP originals up to 10 MiB, with JPEG previews up to 300 KiB. Each API upload request buffers at most one provider chunk, 1.25 MiB for Drive or 1.5625 MiB for OneDrive. Original read-back hashing keeps a fixed header sample and footer. Full downloads pass through a readable stream. Web Share deliberately buffers a user-requested file in the guest browser, capped at 20 MiB, and requires another tap to share.

Browser previews are generated before upload. The server validates encoded signatures, dimensions, expected hashes and metadata boundaries. A server-side pixel decoder and quarantine worker are still required before opening ingestion to untrusted customers. The offline libvips tool performs a real decode and re-encode, but its output upload and worker dispatch are separate pending slices.

The local libvips cache is capped at 64 MiB and defaults to one processing thread. Decoder/native allocations can exceed the cache budget. No host-wide memory bound has been established. RAW, HEIC, multipage and animated inputs need a separately approved decoder workflow.

Revocation blocks future requests immediately after the database update. Transfers recheck before their first chunk and after 1 MiB or 5 seconds at subsequent pull boundaries. Bytes already delivered cannot be recalled. A blocked upstream read or a single large upstream chunk can extend that interval. Headers use `private, no-store`, and no shared cache stores authorization decisions.

## Provider setup

Use a dedicated staging project and test accounts. Put secrets in the hosting platform's encrypted environment settings, with production and preview environments configured separately. Never prefix them with `VITE_`.

| Server setting                                                          | Purpose                                                                       |
| ----------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| `EVENT_ENGINE_V2_ENABLED`                                               | Existing V2 gate. Enable only after actual schema review and staging approval |
| `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SERVICE_ROLE_KEY` | Existing project and server authorization                                     |
| `EVENT_GALLERY_SECRET`                                                  | At least 32 random characters, guest cursor HMAC and v1 encryption fallback   |
| `EVENT_STORAGE_KEY_V1`, `EVENT_STORAGE_KEY_VERSION`                     | Prefer a separate encryption key, current version `v1`                        |
| `EVENT_DRIVE_CLIENT_ID`, `EVENT_DRIVE_CLIENT_SECRET`                    | Google OAuth application, Drive API enabled                                   |
| `EVENT_ONEDRIVE_CLIENT_ID`, `EVENT_ONEDRIVE_CLIENT_SECRET`              | Microsoft Entra application                                                   |
| `EVENT_ONEDRIVE_TENANT`                                                 | Optional `common`, `consumers`, `organizations` or tenant UUID                |
| `EVENT_PILOT_WRITES_DISABLED`                                           | Reviewed pilot cutover freeze, default remains unset                          |

Register exact staging callback URLs `/api/storage/callback/drive` and `/api/storage/callback/onedrive`. Google requests `drive.file` for application-created files. Microsoft requests `offline_access User.Read Files.ReadWrite.AppFolder`. Tenant restrictions, app-folder API support, consent publication requirements and the hosting platform's request/CPU/subrequest limits require live validation. A read/write/delete probe belongs in a dedicated synthetic test folder.

Key rotation requires keeping old key versions available, decrypting and resealing stored envelopes under a new version, verifying counts and reconnecting any failed accounts. Removing an old key before resealing breaks stored authorization. No automatic key rotation is scheduled.

## Local verification

```bash
npm ci --ignore-scripts
npm test
npm run typecheck
npm run build
npx wrangler@4.94.0 pages functions build functions --outdir security-results/worker
VITE_DATA_MODE=supabase VITE_SUPABASE_URL=https://qa-auth.invalid VITE_SUPABASE_PUBLISHABLE_KEY=synthetic-browser-anon-key npm run build -- --outDir security-results/browser-dist
npx playwright install chromium
node --import ./tests/json-imports.mjs tests/private-gallery-browser.mjs
node --import ./tests/json-imports.mjs scripts/benchmarks/local-gallery.mjs
python -m pip install -r genesis/vision/requirements.txt
python -m unittest discover -s genesis/vision -p 'test_*.py'
```

Use the Python derivative tool on an immutable source and a new output directory. It emits a recipe/version manifest, hashes and metadata-free sRGB JPEGs. The original remains unchanged.

```bash
python genesis/vision/derivatives.py synthetic-original.jpg processing-output
```

## Remaining architecture work

Actual-schema migration generation, live RLS/advisor checks, legacy import/reconciliation and reviewed cutover are blocked on project access. Atomic quota reservations, durable upload-part rows, automatic cleanup scheduling, files over the pilot limit, outbound agent pairing/scopes/revocation, dispatched verification jobs, analysis/model registry, approved face matching, selfie consent/TTL cleanup, video processing and semantic search remain pending. Existing job constraints are preserved. A separate Genesis record owner was unavailable for contract inspection, so this branch uses the existing website V2 catalogue candidate and makes no second backend authoritative.

No S3/R2 adapter is enabled for the new guest path. Its explicit refusal prevents a configured binding or provider error from silently changing the storage choice. A future adapter requires a reviewed measurement and cost decision. The existing R2 pilot continues under its existing configuration.

See [API contract](API.md), [benchmark protocol and evidence](BENCHMARKS.md) and [migration and rollback](MIGRATION_AND_ROLLBACK.md).
