# Serverless Cloud Processing Architecture (Studio PC Off)

## Objective
Ensure verified event uploads are processed automatically (thumbnails, EXIF, dHash duplicate detection, sharpness/exposure scoring) **even when the Rajmoti Studio PC and laptop are switched off**, while reusing existing `event_processing_jobs`, `event_media_assets`, `event_collections`, and `/api/studio/worker` contracts—with **biometric identification disabled**.

---

## 1. Cheapest Viable Serverless CPU Architecture & Google AI Pro Credits

| Option | Always-Free / Included Allowance | Google AI Pro Credit Eligibility | Payment Card Required? | Notes |
|---|---|---|---|---|
| **Google Cloud Run (Request-based CPU)** *(Recommended once approved)* | **180,000 vCPU-sec + 360,000 GiB-sec + 2M requests/month Always Free** | **Yes** — Google AI Pro includes **$10 USD/month** in Google Cloud / GenAI developer credits (accumulating up to 12 months), usable on Cloud Run pay-as-you-go | Yes (Cloud Billing account required to claim credits / deploy) | Scales to zero (`$0` idle); 1,000 photos (~0.35s CPU each) uses ~350 vCPU-sec (< 0.2% of free tier) |
| **GitHub Actions Dispatched CPU Runner** *(Zero-card fallback)* | **2,000 min/month** free (private repo) / **unlimited** (public repo) | N/A | **No** | Triggered via `workflow_dispatch` or `repository_dispatch`; ~15–25s cold start per batch |
| **Cloudflare Pages Functions** *(Already deployed)* | **100,000 requests/day Free** | N/A | Already active (no R2) | Orchestrates uploads, DB state, Drive transfers, and webhook dispatch; delegates heavy pixel decoding to the CPU runner |

---

## 2. Automatic Processing Flow (Implemented)

1. **Verified Upload Commit** (`POST /api/owner/events/:eventId/uploads/:uploadId`):
   - Commits original Drive file ID + SHA-256 + preview into `event_media_assets`.
   - PostgreSQL trigger `event_enqueue_media_job_v1` (and explicit `event_enqueue_quality_v1` RPC) guarantees a persistent `'queued'` row in `event_processing_jobs`.
   - If `CLOUD_PROCESSOR_URL` and `CLOUD_PROCESSOR_SECRET` are configured, Cloudflare dispatches a non-blocking `waitUntil` `POST ${CLOUD_PROCESSOR_URL}/process-event` wake-up with `{ eventId, assetId, reason: "verified_upload", biometrics: false }`.
2. **On-Demand Cloud Dispatch** (`POST /api/owner/events/:eventId/worker` with `action: "dispatch_cloud"`):
   - Allows the owner to re-trigger cloud processing for queued/retried jobs at any time from `/admin/events`.
3. **Persistent Retries & Lease Fencing**:
   - Claims jobs via `event_claim_worker_job_v1`, renews via `event_heartbeat_worker_job_v1`, and commits non-biometric `genesis-media-v1` results via `event_finish_worker_job_v1` (which rejects `faces`, `embeddings`, `identities`, `people`, or `assignments` fields at the SQL boundary).

---

## 3. Approval Gate
No paid service, R2 bucket, or Google Cloud Billing payment method has been activated. To activate Google Cloud Run with your Google AI Pro developer credits:
1. Claim the $10/month developer credits in Google AI Studio under your Google AI Pro account.
2. Deploy `genesis/vision` as a Cloud Run CPU service (`--memory=512Mi --cpu=1 --min-instances=0 --max-instances=2`).
3. Set `CLOUD_PROCESSOR_URL` and `CLOUD_PROCESSOR_SECRET` in Cloudflare Pages Production variables.
