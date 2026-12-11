# Serverless Cloud Processing Architecture (Studio PC Off)

## Objective
Process verified event photographs automatically (quality scoring, dHash duplicate detection, EXIF metadata, preview reuse/generation) **even when the Rajmoti Studio PC and laptop are switched off**, reusing `event_processing_jobs`, `event_media_assets`, `event_collections`, and `/api/studio/cloud-worker` with **biometric identification disabled (`biometrics: false`)**.

---

## 1. Architecture Decision & Rejected Alternatives

| Option | Status | Decision & Rationale |
|---|---|---|
| **Google Cloud Run (Request-based CPU) + `genesis/vision/Dockerfile`** | **Selected** | Scales to `$0` when idle; **180,000 vCPU-sec + 360,000 GiB-sec + 2M requests/month Always Free**; **Google AI Pro** includes **$10 USD/month** Google Cloud/GenAI developer credits usable on Cloud Run. Runs bounded synchronous batches (`maxJobs <= 25`) inside the HTTP request lifecycle so request-based CPU throttling never kills background threads. |
| **GitHub Actions Hosted Runners** | **Rejected** | Hosted runner terms prohibit unrelated production application workloads. |
| **Cloudflare R2 + Paid GPU Workers** | **Rejected** | Unnecessary recurring cost; R2 and paid GPU services are not activated. |

---

## 2. Implemented Components

1. **Portable Cloud Container (`genesis/vision/cloud_worker.py` + `genesis/vision/Dockerfile`):**
   - Python 3.12-slim + pinned `Pillow==13.0.0`, `numpy==2.3.5`, `pyvips[binary]==3.2.0` (`ThreadingHTTPServer`, zero second web framework).
   - `GET /health`: returns `{ ok: true, mode: "quality-only", biometrics: false }`.
   - `POST /process-event`: constant-time bearer auth (`CLOUD_PROCESSOR_SECRET`), per-event in-flight coalescing (`202` if already running), bounded synchronous batch (`CLOUD_WORKER_MAX_BATCH=25`, `CLOUD_WORKER_EVENT_BUDGET=5000`), `OPENBLAS_NUM_THREADS=1`.
   - **Preview Reuse:** When `X-Rajmoti-Media-Variant: preview` is returned, analyzes the validated 480px preview directly (`analyze_preview_bytes`) instead of downloading 15 MB+ originals.
2. **Cloudflare Cloud Worker API (`functions/api/studio/cloud-worker.js`):**
   - Constant-time auth against `CLOUD_PROCESSOR_SECRET`.
   - Actions: `claim` (`event_claim_worker_job_v1`), `fetch_media` (prefers validated `thumbnail` derivative in `event_media_derivatives`, falls back to original in `event_asset_locations`), `heartbeat`, `finish` (`safeMediaResult` + `event_finish_worker_job_v1`), and `fail`.
3. **Honest Dispatch & Notification Coalescing (`functions/api/owner/events/[eventId]/uploads/[uploadId].js`):**
   - Persists job via `event_enqueue_quality_v1`.
   - Coalesces per-event notifications within a 15-second active window (`queued_coalesced`) so 5,000 uploads do not trigger 5,000 executions.
   - Reports honest states: `queued` (no cloud URL), `dispatched` (only on confirmed `200`/`202` handshake), or `queued_dispatch_failed` (on timeout/5xx — never fakes success; job remains queued for reconciliation).

---

## 3. Measured Results (PGlite PostgreSQL + Python 3.12)

- **Python `genesis/vision/test_cloud_worker.py`:** `1/1 OK` in `0.640s` (health, 401 fail-closed, preview reuse without original decode, `biometrics: false`).
- **Node `tests/cloud-worker.test.mjs`:**
  - Honest dispatch (`queued_dispatch_failed` on 502, `dispatched` on 202, `queued_coalesced` on subsequent uploads).
  - Concurrent worker claim safety (2 parallel workers claim distinct jobs).
  - Preview derivative reuse (`X-Rajmoti-Media-Variant: preview`).
  - Scale insert + indexed collection association + 24-item keyset retrieval:
    - **100 photos:** `59.75 ms`
    - **1,000 photos:** `398.90 ms`
    - **5,000 photos:** `1,858.29 ms`

---

## 4. Reproducible Cloud Run Deployment Commands (Artifact Registry — Owner Approval Required)

```bash
# 1. Create Artifact Registry repository (replaces deprecated gcr.io)
gcloud artifacts repositories create rajmoti \
  --repository-format=docker \
  --location=asia-south1

# 2. Build & push container (after owner links Cloud Billing / claims Google AI Pro credits)
gcloud builds submit genesis/vision \
  --tag asia-south1-docker.pkg.dev/<PROJECT_ID>/rajmoti/rajmoti-cloud-worker:latest

# 3. Deploy with strict CPU/concurrency/cost caps (min-instances=0 -> $0 idle, IAM-authenticated)
gcloud run deploy rajmoti-cloud-worker \
  --image asia-south1-docker.pkg.dev/<PROJECT_ID>/rajmoti/rajmoti-cloud-worker:latest \
  --region asia-south1 \
  --cpu 1 --memory 512Mi \
  --min-instances 0 --max-instances 2 \
  --concurrency 2 --timeout 300 \
  --no-allow-unauthenticated \
  --set-env-vars CLOUD_WORKER_MAX_BATCH=25,CLOUD_WORKER_EVENT_BUDGET=5000 \
  --set-secrets CLOUD_PROCESSOR_SECRET=CLOUD_PROCESSOR_SECRET:latest
```
Then set `CLOUD_PROCESSOR_URL`, `CLOUD_PROCESSOR_SECRET`, `CLOUD_PROCESSOR_SA_EMAIL`, and `CLOUD_PROCESSOR_SA_KEY` in Cloudflare Pages Production variables so Cloudflare mints Google OIDC ID tokens for `--no-allow-unauthenticated` alongside `X-Rajmoti-Worker-Secret`.
