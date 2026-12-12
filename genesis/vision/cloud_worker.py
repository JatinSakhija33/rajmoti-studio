"""Portable serverless CPU media processing worker for Rajmoti Event Intelligence.

Designed for Cloud Run request-based CPU allocation:
- Executes bounded synchronous batches within the HTTP request lifecycle so CPU is
  never throttled before jobs are committed.
- Never accepts request-controlled workerEndpoint overrides (SSRF/secret-exfil prevention).
- Authenticates via X-Rajmoti-Worker-Secret (preferred with Cloud Run IAM OIDC) or Bearer.
- Renews job leases actively during processing and triggers durable continuation when queued jobs remain.
"""

from __future__ import annotations

import hashlib
import hmac
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import io
import json
import os
from pathlib import Path
import sys
import tempfile
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
import uuid

# Bound native BLAS/OMP threads before importing NumPy/Pillow.
os.environ.setdefault("OPENBLAS_NUM_THREADS", "1")
os.environ.setdefault("OMP_NUM_THREADS", "1")
os.environ.setdefault("MKL_NUM_THREADS", "1")

sys.path.insert(0, str(Path(__file__).resolve().parent))
from media_pipeline import RECIPE, process_bytes  # noqa: E402
from PIL import Image, ImageOps, __version__ as PILLOW_VERSION  # noqa: E402
from quality import MAX_PIXELS, VERSION as QUALITY_VERSION, analyze_image  # noqa: E402


MAX_BATCH_CAP = int(os.environ.get("CLOUD_WORKER_MAX_BATCH", "25"))
MAX_EVENT_BUDGET = int(os.environ.get("CLOUD_WORKER_EVENT_BUDGET", "5000"))
MAX_CONCURRENCY = max(1, min(2, int(os.environ.get("CLOUD_WORKER_CONCURRENCY", "2"))))


def validate_worker_endpoint(endpoint: str, allow_local: bool = False) -> str:
    parsed = urllib.parse.urlsplit(endpoint)
    is_prod = (
        parsed.scheme == "https"
        and parsed.hostname == "rajmotistudio.in"
        and parsed.port in (None, 443)
    )
    is_local = (
        allow_local
        and parsed.scheme == "http"
        and parsed.hostname in ("127.0.0.1", "localhost")
    )
    if (
        not (is_prod or is_local)
        or parsed.path != "/api/studio/cloud-worker"
        or parsed.username
        or parsed.password
        or parsed.query
        or parsed.fragment
    ):
        raise ValueError("Trusted immutable CLOUD_WORKER_ENDPOINT required")
    return endpoint


def _json_response(handler: BaseHTTPRequestHandler, status: int, payload: dict) -> None:
    body = json.dumps(payload, separators=(",", ":")).encode("utf-8")
    handler.send_response(status)
    handler.send_header("Content-Type", "application/json")
    handler.send_header("Cache-Control", "no-store")
    handler.send_header("Content-Length", str(len(body)))
    handler.end_headers()
    handler.wfile.write(body)


def _authorized(headers, secret: str) -> bool:
    if not secret:
        return False
    header_secret = headers.get("X-Rajmoti-Worker-Secret")
    if header_secret and hmac.compare_digest(header_secret.encode("utf-8"), secret.encode("utf-8")):
        return True
    auth_header = headers.get("Authorization")
    if auth_header and auth_header.startswith("Bearer "):
        token = auth_header[len("Bearer ") :]
        return hmac.compare_digest(token.encode("utf-8"), secret.encode("utf-8"))
    return False


def analyze_preview_bytes(
    preview_bytes: bytes,
    original_sha256: str,
    original_metadata: dict | None = None,
) -> dict:
    """Analyze a validated 480px preview only when original dimensions/EXIF are already preserved."""
    if not 0 < len(preview_bytes) <= 300 * 1024:
        raise ValueError("Invalid preview byte budget")
    if not original_metadata or not all(
        k in original_metadata for k in ("format", "width", "height", "orientation")
    ):
        raise ValueError("Original metadata required before using preview-only analysis")
    if original_metadata["width"] * original_metadata["height"] > MAX_PIXELS:
        raise ValueError("Original pixel budget exceeded")

    with Image.open(io.BytesIO(preview_bytes)) as img:
        if img.format not in ("JPEG", "PNG", "WEBP"):
            raise ValueError("Unsupported preview format")
        rgb = ImageOps.exif_transpose(img).convert("RGB")
        metrics = analyze_image(rgb)
        return {
            "schemaVersion": RECIPE,
            "recipe": RECIPE,
            "metricsSchema": QUALITY_VERSION,
            "sha256": original_sha256,
            "metrics": metrics,
            "metadata": original_metadata,
            "preview": {
                "recipe": "genesis-preview-jpeg-480-v1",
                "sha256": hashlib.sha256(preview_bytes).hexdigest(),
                "bytes": len(preview_bytes),
                "width": rgb.width,
                "height": rgb.height,
                "mime": "image/jpeg",
            },
            "modelVersions": {
                "quality": QUALITY_VERSION,
                "decoder": "Pillow-" + PILLOW_VERSION,
                "pretrainedModels": [],
            },
        }


def _api_post(endpoint: str, secret: str, payload: dict, timeout: int = 30) -> tuple[int, dict]:
    body = json.dumps(payload, allow_nan=False, separators=(",", ":")).encode("utf-8")
    req = urllib.request.Request(
        endpoint,
        data=body,
        headers={
            "Content-Type": "application/json",
            "Authorization": "Bearer " + secret,
        },
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            raw = resp.read(1024 * 1024)
            return resp.status, json.loads(raw.decode("utf-8"))
    except urllib.error.HTTPError as err:
        raw = err.read(65536)
        try:
            data = json.loads(raw.decode("utf-8"))
        except Exception:
            data = {"error": f"HTTP {err.code}"}
        return err.code, data


def _fetch_media(
    endpoint: str, secret: str, event_id: str, asset_id: str, prefer_preview: bool
) -> tuple[bytes, str]:
    body = json.dumps(
        {
            "eventId": event_id,
            "action": "fetch_media",
            "assetId": asset_id,
            "preferPreview": prefer_preview,
        },
        separators=(",", ":"),
    ).encode("utf-8")
    req = urllib.request.Request(
        endpoint,
        data=body,
        headers={
            "Content-Type": "application/json",
            "Authorization": "Bearer " + secret,
        },
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=45) as resp:
        variant = resp.headers.get("X-Rajmoti-Media-Variant", "original")
        return resp.read(25 * 1024 * 1024 + 1), variant


def _process_single_job(
    endpoint: str, processor_secret: str, event_id: str, job: dict, out_path: Path
) -> tuple[bool, bool]:
    """Process one claimed job with active 30s lease renewal. Returns (succeeded, preview_reused)."""
    job_id = job["id"]
    lease_token = job["leaseToken"]
    asset_id = job["assetId"]
    expected_sha = job["sha256"]
    original_meta = job.get("originalMetadata")

    stopped = threading.Event()
    lease_lost: list[str] = []

    def renew_lease() -> None:
        while not stopped.wait(30):
            status, _ = _api_post(
                endpoint,
                processor_secret,
                {
                    "eventId": event_id,
                    "action": "heartbeat",
                    "jobId": job_id,
                    "leaseToken": lease_token,
                },
            )
            if status != 200:
                lease_lost.append(f"Heartbeat rejected ({status})")
                return

    hb_thread = threading.Thread(target=renew_lease, daemon=True)
    hb_thread.start()
    try:
        prefer_preview = bool(original_meta)
        media_bytes, variant = _fetch_media(
            endpoint, processor_secret, event_id, asset_id, prefer_preview=prefer_preview
        )
        preview_reused = False
        if variant == "preview" and original_meta:
            result = analyze_preview_bytes(media_bytes, expected_sha, original_meta)
            preview_reused = True
        else:
            result = process_bytes(media_bytes, out_path, expected_sha256=expected_sha)

        if lease_lost:
            return False, False

        result["eventId"] = event_id
        result["assetId"] = asset_id
        fin_status, fin_body = _api_post(
            endpoint,
            processor_secret,
            {
                "eventId": event_id,
                "action": "finish",
                "jobId": job_id,
                "leaseToken": lease_token,
                "result": result,
            },
        )
        return (fin_status == 200 and bool(fin_body.get("completed"))), preview_reused
    except Exception:
        _api_post(
            endpoint,
            processor_secret,
            {
                "eventId": event_id,
                "action": "fail",
                "jobId": job_id,
                "leaseToken": lease_token,
            },
        )
        return False, False
    finally:
        stopped.set()
        hb_thread.join(timeout=2)


def run_bounded_batch(
    event_id: str,
    worker_endpoint: str,
    processor_secret: str,
    max_jobs: int = 25,
) -> dict:
    """Execute a bounded synchronous batch and trigger durable continuation if jobs remain."""
    uuid.UUID(event_id)
    capped = max(1, min(max_jobs, MAX_BATCH_CAP, MAX_EVENT_BUDGET))
    started = time.perf_counter()
    processed = 0
    failed = 0
    preview_reused = 0
    original_decoded = 0
    more_may_remain = False

    with tempfile.TemporaryDirectory(prefix="rajmoti-cloud-") as tmpdir:
        for index in range(capped):
            status, claimed = _api_post(
                worker_endpoint,
                processor_secret,
                {"eventId": event_id, "action": "claim"},
            )
            if status != 200:
                failed += 1
                break
            job = claimed.get("job")
            if not job:
                break

            ok, reused = _process_single_job(
                worker_endpoint,
                processor_secret,
                event_id,
                job,
                Path(tmpdir) / f"{job['assetId']}-{index}.jpg",
            )
            if ok:
                processed += 1
                if reused:
                    preview_reused += 1
                else:
                    original_decoded += 1
            else:
                failed += 1
        else:
            more_may_remain = True

    # Ask the server to check for any remaining/newly-arrived queued jobs and continue durably.
    continuation_dispatched = False
    if more_may_remain or processed > 0:
        cont_status, cont_body = _api_post(
            worker_endpoint,
            processor_secret,
            {"eventId": event_id, "action": "continue"},
            timeout=10,
        )
        if cont_status == 200 and cont_body.get("continued"):
            continuation_dispatched = True

    return {
        "eventId": event_id,
        "processed": processed,
        "failed": failed,
        "previewReused": preview_reused,
        "originalDecoded": original_decoded,
        "moreMayRemain": more_may_remain,
        "continuationDispatched": continuation_dispatched,
        "biometrics": False,
        "seconds": round(time.perf_counter() - started, 4),
    }


def make_handler(processor_secret: str, trusted_endpoint: str, allow_local: bool = False):
    immutable_endpoint = validate_worker_endpoint(trusted_endpoint, allow_local=allow_local)
    in_flight_events: set[str] = set()
    lock = threading.Lock()

    class CloudWorkerHandler(BaseHTTPRequestHandler):
        def log_message(self, format: str, *args) -> None:
            return

        def do_GET(self) -> None:
            if self.path == "/health":
                _json_response(
                    self,
                    200,
                    {
                        "ok": True,
                        "mode": "quality-only",
                        "biometrics": False,
                        "recipe": RECIPE,
                        "maxBatch": MAX_BATCH_CAP,
                    },
                )
                return
            _json_response(self, 404, {"error": "Not found"})

        def do_POST(self) -> None:
            if self.path != "/process-event":
                _json_response(self, 404, {"error": "Not found"})
                return
            if not _authorized(self.headers, processor_secret):
                _json_response(self, 401, {"error": "Unauthorized"})
                return
            try:
                length = int(self.headers.get("Content-Length", "0"))
                if length <= 0 or length > 16384:
                    _json_response(self, 400, {"error": "Invalid request size"})
                    return
                body = json.loads(self.rfile.read(length).decode("utf-8"))
                event_id = str(uuid.UUID(str(body.get("eventId", ""))))
                max_jobs = int(body.get("maxJobs", MAX_BATCH_CAP))
            except Exception:
                _json_response(self, 400, {"error": "Invalid event payload"})
                return

            with lock:
                if event_id in in_flight_events:
                    _json_response(
                        self,
                        202,
                        {"eventId": event_id, "coalesced": True, "biometrics": False},
                    )
                    return
                in_flight_events.add(event_id)

            try:
                # Always use the immutable server-configured endpoint; never accept request overrides.
                summary = run_bounded_batch(
                    event_id, immutable_endpoint, processor_secret, max_jobs=max_jobs
                )
                _json_response(self, 200, summary)
            finally:
                with lock:
                    in_flight_events.discard(event_id)

    return CloudWorkerHandler


def main() -> None:
    port = int(os.environ.get("PORT", "8080"))
    secret = os.environ.get("CLOUD_PROCESSOR_SECRET", "")
    endpoint = os.environ.get(
        "CLOUD_WORKER_ENDPOINT", "https://rajmotistudio.in/api/studio/cloud-worker"
    )
    allow_local = os.environ.get("CLOUD_WORKER_ALLOW_LOCAL") == "1"
    server = ThreadingHTTPServer(
        ("0.0.0.0", port), make_handler(secret, endpoint, allow_local=allow_local)
    )
    print(f"Rajmoti Cloud Worker listening on 0.0.0.0:{port} (biometrics=False)", flush=True)
    server.serve_forever()


if __name__ == "__main__":
    main()
