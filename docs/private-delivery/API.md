# Private event API contract

The existing V2 feature gate is required. Owner endpoints validate the Supabase bearer with the existing owner authorization. Owner mutations require same-origin requests. Guest endpoints use a random opaque session cookie. Credentials and provider capabilities are server-only.

## Public and guest routes

| Method and route                              | Input                                  | Success                                                           | Authorization                                                                  |
| --------------------------------------------- | -------------------------------------- | ----------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| `GET /e/:publicCode`                          | Immutable 32-character code            | Branded holding, access, paused or expired HTML                   | Public event name/date/state only                                              |
| `POST /api/guest/session`                     | JSON `{event, invitation}`             | `{ok:true}`, Secure HttpOnly SameSite cookie for at most one hour | One-use hashed invitation, matching published event, expiry and version        |
| `GET /api/guest/matches?cursor=...&event=...` | Optional signed cursor and event code  | `{event,items,cursor}` with at most 24 items                      | Active session, published event, current version and approved per-asset grants |
| `GET /api/guest/assets/:assetId/preview`      | Asset UUID                             | Processed image stream                                            | Same checks plus verified private derivative location                          |
| `GET /api/guest/assets/:assetId/download`     | Asset UUID, optional single byte range | Original stream, safe attachment filename                         | Same checks plus downloads enabled and verified original location              |

Each item contains `assetId`, `name`, `bytes`, a same-origin preview URL and an optional same-origin download URL. The response omits folder IDs, provider IDs, OAuth values and external signed URLs. The next cursor is bound to session hash, event and access version. Publication changes invalidate existing sessions and cursors.

Original responses carry the stored media type from an allowlist or `application/octet-stream`. Single closed, open-ended and suffix ranges are supported when the provider honors them. An ignored range may return a complete `200` response. Inconsistent `206` size or Content-Range values fail closed. Multiple ranges return `416`.

All authorization and media responses use private no-store headers. Missing cookies return `401`, inactive sessions return `403`, and unauthorized asset IDs return `404`. Busy providers return `429` and Retry-After. Invalid state or version conflicts return `409`. Provider failures are sanitized. No redirect delivers provider capability URLs to guests.

## Owner routes

| Method and route                                                             | Operation                                                                                                                        |
| ---------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| `GET /api/owner/events`                                                      | Safe event overview, disabled marker while gated                                                                                 |
| `POST /api/owner/events`                                                     | Empty event creation with `{name,event_date,clientRequestId}`                                                                    |
| `POST /api/owner/events`, action `review`                                    | Approve/exclude selected event assets, atomic audit                                                                              |
| Same route, action `publish`                                                 | Explicit reviewed collection, expiry within 90 days, download setting, atomic audit                                              |
| Same route, action `invite`                                                  | Selected-photo one-use invitation, raw secret returned once                                                                      |
| Same route, action `revoke_guest`                                            | Revoke a session and audit                                                                                                       |
| Same route, action `state`                                                   | Version-checked pause, coming-soon or expiry and audit                                                                           |
| `GET /api/owner/storage-connections`                                         | Safe account metadata                                                                                                            |
| `POST /api/owner/storage-connections`                                        | Owner-bound OAuth connection start                                                                                               |
| `GET /api/storage/callback/:provider`                                        | PKCE callback, one-use state, current administrator membership, encrypted tokens                                                 |
| `POST /api/owner/events/:eventId/storage`                                    | Durable asynchronous private root selection/setup                                                                                |
| `GET /api/owner/events/:eventId/assets`                                      | Asset IDs, filenames and review status                                                                                           |
| `POST /api/owner/events/:eventId/assets`                                     | Idempotent upload intent, expected original and preview hashes/sizes                                                             |
| `GET /api/owner/events/:eventId/uploads/:uploadId`                           | Recover confirmed offsets and provider-specific chunk size                                                                       |
| `PUT /api/owner/events/:eventId/uploads/:uploadId?variant=original&offset=N` | One bounded raw chunk with Content-Length, also supports `variant=preview`                                                       |
| `POST /api/owner/events/:eventId/uploads/:uploadId`                          | Complete through streamed provider read-back, validate SHA-256, signatures/dimensions and preview metadata, atomically catalogue |
| `GET /api/owner/events/:eventId/activity`                                    | Sanitized administrative audit metadata                                                                                          |

A client hash is a claim until server read-back verification. Upload intents require an existing private event root. A lease fences concurrent workers and completion. Confirmed provider offsets recover lost chunk responses. A committed session returns the same canonical asset on retry. Canonical assets stay unreviewed until an explicit administrator action.

Drive non-final chunks use 256 KiB multiples, with a current API request limit of five multiples. OneDrive uses 320 KiB multiples with the same multiplier. Provider capability URLs remain encrypted in `upload_sessions.provider_state`. Completed sessions clear that envelope. Expired sessions return `410` and require a fresh request ID.

The service-role database functions are revoked from anonymous and authenticated clients. Administrator RPCs explicitly check the database role and use a fixed empty search path. Composite foreign keys prevent cross-event grants and derivative links. Full per-route source tests live in `tests/private-provider-*.test.mjs`.

The machine-readable [OpenAPI 3.1 contract](openapi.json) covers the guest endpoints and empty-event creation. Full owner-action schemas and generated web/Flutter client integration remain pending. No Flutter application was available in this repository.
