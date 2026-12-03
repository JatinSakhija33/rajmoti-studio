# Private event galleries — controlled studio pilot

This is an additive feature for the existing Rajmoti Studio admin panel. It does not alter public portfolio, gifts, bookings or existing storage routes.

## Setup (preview deployment first)

1. Confirm the existing STUDIO_PRIVATE_FILES binding points to a **private** R2 bucket. Use an isolated preview bucket for test data. Do not enable public bucket access. This feature uses the separate event-pilot/v1/ prefix; never expose that prefix through a generic object endpoint.
2. Enable Google Drive API in the studio's Google Cloud project. Create an OAuth web application, add the owner as an authorised test user if appropriate, and register the exact HTTPS callback URI: https://rajmotistudio.in/api/event-drive-callback (or the exact preview hostname). The app requests only drive.file. Google OAuth testing-mode refresh tokens may expire; reconnect when required.
3. Set Cloudflare Pages server secrets EVENT_DRIVE_CLIENT_ID, EVENT_DRIVE_CLIENT_SECRET, EVENT_GALLERY_SECRET (at least 32 random characters). Never use VITE_ variables for secrets or place them in Git. Keep the secret stable: rotation invalidates prior codes and encrypted refresh tokens.
4. Log in at /auth as an existing verified admin. Open Event galleries in the sidebar (/admin/events). Click Connect Google Drive, then Test connection. The callback creates a dedicated Rajmoti-Memories-Testing root; no existing folders are scanned. A new connection creates a new root; previous events retain their original connection records.
5. Create an event, create a customer/attendee collection, upload approved test JPEG/PNG/WebP files. Individual photos are limited to 10 MB and collections to 200 files for this pilot. Original bytes are uploaded to Google Drive and private R2 delivery copies plus previews are created. Keep R2 private. Costs are usage-based; do not use real customer photos before acceptance.
6. Confirm sharing approval, publish, copy the one-time displayed access code separately from the link/QR. Each collection has an independent random code, seven-day expiry and revocation. Guest sessions last at most one hour. QR is encoded locally by the existing qrcode dependency.
7. Scan with an actual phone; try wrong code, then correct code; download original and compare SHA-256. Confirm another collection's asset is denied. Revoke and verify existing browser session and download no longer work.

## Security and scope

- Verified admin role on every owner API request, same-origin mutations, random OAuth state bound to HttpOnly cookie, server-encrypted refresh tokens, narrowly scoped Drive files.
- High entropy random 128-bit access codes are stored as HMACs. Session is scoped to the collection and current code. No code is included in the QR or URL. Revoking or rotating invalidates earlier sessions.
- Private delivery uses R2, not Drive as a public CDN. Every photo and preview request rechecks collection access; no public bucket URLs. Original Drive files are retained. No biometric recognition: create separate photographer-approved collections; a shared code gives access to all photos in that collection.
- This is a bounded pilot, not commercial mass delivery. No bulk ZIP, existing Drive folder import, automatic retention deletion, or biometric matching. Expiry revokes access but **does not** remove R2 copies. Review and clean only pilot delivery prefixes manually after testing. Never delete Drive originals. Plan a durable retention worker, monitoring, rate limits, large resumable uploads and independent security testing before production. An upload interrupted after Drive creation can be retried with the same asset ID during the same browser session; an abandoned pending record needs owner reconciliation. Avoid simultaneous operators until quota concurrency and live upload recovery are validated.
- Live OAuth, R2 permissions, Drive upload integrity, preview deployment, browser flows and real-device access must be verified before merging to production. The draft branch does not provision resources or configure accounts.

Official references: https://developers.google.com/workspace/drive/api/guides/api-specific-auth ; https://developers.google.com/identity/protocols/oauth2/web-server ; https://developers.google.com/workspace/drive/api/guides/manage-uploads ; https://developers.cloudflare.com/r2/api/workers/workers-api-reference/
