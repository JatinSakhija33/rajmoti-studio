# Genesis V1 staging acceptance ladder

Use a dedicated Pages preview, isolated staging database, staging worker and a private disposable Drive folder. Match the Pages, scheduler and worker origins to staging before uploading. Use CLOUD_WORKER_STAGING_HOST and the staging endpoint in [V1_DEPLOYMENT.md](V1_DEPLOYMENT.md). Never direct staging credentials at production. Run one rung at a time and stop on any failure.

These thresholds are proposed studio acceptance targets. Actual capacity depends on staging measurements. The generator produces 960 × 640 JPEGs with visible sequence numbers. This checks request volume and catalogue correctness. Run a separate authorized camera-size rehearsal before selling a delivery-time guarantee.

| Photos | UI folders | Reserved Pages requests | Maximum final upload to cloud analysis | Maximum final upload to publication |
| ---: | ---: | ---: | ---: | ---: |
| 50 | 1 | 1,000 | 10 min | 40 min |
| 500 | 3 | 5,500 | 60 min | 90 min |
| 2,000 | 10 | 20,500 | 240 min | 270 min |
| 5,000 | 25 | 50,500 | 600 min | 630 min |

1. Check remaining daily Workers requests in Cloudflare after reserving ordinary site traffic, available Supabase storage, Drive quota and Render hours. Enter the actual remaining request allowance. The script refuses generation below the reserve. For fresh files, budget at least ceil(bytes / 1.25 MiB) + 4 upload calls, 3 processing calls and one additional read for large previews. A 5,000 × 25 MiB run needs at least 140,000 requests before retries. Split over quota windows if necessary. The synthetic estimate allows two spare calls per photo and 500 for guest/API activity. Stop at throttling, quota pressure or unexpected retry growth.
2. With Pillow installed, run from the repository root, replacing the count and output folder each time. Use a fresh event and folder per rung. Keep test material outside the repository.

```sh
python scripts/event-intelligence/acceptance-photos.py 50 ../pilot-50 --pages-budget 1000
```

3. Create a fresh event named **GENESIS TEST 50** (change the number each time). Record its UUID and QR. Scan the empty event, confirm zero guest photos, then select the private Drive connection. Upload each batch folder using the admin UI, at most 200 files per batch. Keep the browser open through upload verification. Manually review and approve all synthetic photographs, add them to one collection and publish it with downloads enabled. Choose a short test expiry. Confirm the original QR still works and requires a separate invitation.
4. Use Node 22+, psql and a read-only staging database connection via PGHOST, PGDATABASE, PGUSER, verified TLS and a protected password file. Supply LADDER_OWNER_TOKEN through a private environment variable with a fresh, authorized staging owner user access token. Use a trusted preview with a dedicated staging Supabase project. No service-role token is required. Replace the UUID and manifest path below.

```sh
node scripts/event-intelligence/acceptance.mjs --event EVENT_UUID --manifest ../pilot-50/manifest.json --staging https://staging.rajmotistudio.in
```

5. Save the JSON receipt. Success requires every manifest SHA-256 to match exactly, one verified Drive original per asset, a verified thumbnail, a completed quality job linked to the same cloud worker and original digest, current approved publication, and both timing thresholds. Timing uses server audit timestamps for last shared upload and publication, plus last job completion. It includes manual approval time in the publication result. A negative analysis gap indicates an early finish. A full smoke check creates one 15-minute invitation through the owner API, consumes it, traverses every cursor page exactly once and compares a guest download with the source checksum.
6. **50 simultaneous guests**. Repeat step 4 on the 50-photo event with `--fifty-guests`. The script provisions 50 independent 15-minute invitations serially, then starts all 50 matches-plus-preview requests together. Pass with 50 distinct sessions, zero errors, no unknown photo IDs, p95 ≤8 seconds and max ≤15 seconds. This measures HTTP delivery from one host, excluding invitation provisioning and browser painting.
7. **PC off**. Shut down the studio PC and any local worker before creating a fresh 50-photo event from a different device. Record the actual UTC shutdown timestamp. Upload, close the uploader after verification and wait for cloud processing. Publish from the second device. Run step 4 there with `--pc-off-since 2026-12-12T12:00:00Z` using the real timestamp. Pass only if the PC stayed off throughout, every result used a cloud worker, no manual processing dispatch occurred, and the 50-photo limits pass. Physical power state is operator-attested. The database verifies event timing and cloud provenance.
8. Pause the test gallery. Confirm previously authorized preview and download requests now fail and the QR shows the paused state. Clear LADDER_OWNER_TOKEN. Record operator results beside the machine receipt. Missing manual checks mean the rung is incomplete.
