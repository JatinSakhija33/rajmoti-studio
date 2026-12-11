"""Portable serverless CPU media processing worker for Rajmoti Event Intelligence.

Designed for Cloud Run request-based CPU allocation:
- Executes bounded synchronous batches within the HTTP request lifecycle so CPU is
  never throttled before jobs are committed.
- Reuses genesis/vision quality + preview pipelines with strict non-biometric limits.
- Enforces constant-time bearer authentication, per-request batch caps, and thread limits.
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
import urllib.request
import uuid

# Bound native BLAS/OMP threads before importing NumPy/Pillow.
os.environ.setdefault("OPENBLAS_NUM_THREADS", "1")
os.environ.setdefault("OMP_NUM_THREADS", "1")
os.environ.setdefault("MKL_NUM_THREADS", "1")

sys.path.insert(0, str(Path(__file__).resolve().parent))
from media_pipeline import RECIPE, process_bytes  # noqa: E402
from PIL import Image, ImageOps, __version__ as PILLOW_VERSION  # noqa: E402
from quality import VERSION as QUALITY_VERSION, analyze_image  # noqa: E402


MAX_BATCH_CAP = int(os.environ.get("CLOUD_WORKER_MAX_BATCH", "25"))
MAX_EVENT_BUDGET = int(os.environ.get("CLOUD_WORKER_EVENT_BUDGET", "5000"))
MAX_CONCURRENCY = max(1, min(2, int(os.environ.get("CLOUD_WORKER_CONCURRENCY", "2"))))


def _json_response(handler: BaseHTTPRequestHandler, status: int, payload: dict) -> None:
    body = json.dumps(payload, separators=(",", ":")).encode("utf-8")
    handler.send_response(status)
    handler.send_header("Content-Type", "application/json")
    handler.send_header("Cache-Control", "no-store")
    handler.send_header("Content-Length", str(len(body)))
    handler.end_headers()
    handler.wfile.write(body)


def _authorized(header_value: str | None, secret: str) -> bool:
    if not secret or not header_value or not header_value.startswith("Bearer "):
        return False
    token = header_value[len("Bearer ") :]
    return hmac.compare_digest(token.encode("utf-8"), secret.encode("utf-8"))


def analyze_preview_bytes(preview_bytes: bytes, original_sha256: str) -> dict:
    """Reuse an already-validated 480px preview for fast CPU-only quality analysis."""
    if not 0 < len(preview_bytes) <= 300 * 1024:
        raise ValueError("Invalid preview byte budget")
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
            "metadata": {
                "format": img.format,
                "width": rgb.width,
                "height": rgb.height,
                "orientation": 1,
            },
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


def _fetch_media(endpoint: str, secret: str, event_id: str, asset_id: str) -> tuple[bytes, str]:
    body = json.dumps(
        {"eventId": event_id, "action": "fetch_media", "assetId": asset_id},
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


def run_bounded_batch(
    event_id: str,
    worker_endpoint: str,
    processor_secret: str,
    max_jobs: int = 25,
) -> dict:
    """Execute a bounded synchronous batch of non-biometric quality jobs."""
    uuid.UUID(event_id)
    capped = max(1, min(max_jobs, MAX_BATCH_CAP, MAX_EVENT_BUDGET))
    started = time.perf_counter()
    processed = 0
    failed = 0
    preview_reused = 0
    original_decoded = 0
    remaining_hint = False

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

            job_id = job["id"]
            lease_token = job["leaseToken"]
            asset_id = job["assetId"]
            expected_sha = job["sha256"]
            try:
                media_bytes, variant = _fetch_media(
                    worker_endpoint, processor_secret, event_id, asset_id
                )
                if variant == "preview":
                    result = analyze_preview_bytes(media_bytes, expected_sha)
                    preview_reused += 1
                else:
                    out_path = Path(tmpdir) / f"{asset_id}-{index}.jpg"
                    result = process_bytes(media_bytes, out_path, expected_sha256=expected_sha)
                    original_decoded += 1

                result["eventId"] = event_id
                result["assetId"] = asset_id
                fin_status, fin_body = _api_post(
                    worker_endpoint,
                    processor_secret,
                    {
                        "eventId": event_id,
                        "action": "finish",
                        "jobId": job_id,
                        "leaseToken": lease_token,
                        "result": result,
                    },
                )
                if fin_status == 200 and fin_body.get("completed"):
                    processed += 1
                else:
                    failed += 1
            except Exception:
                failed += 1
                _api_post(
                    worker_endpoint,
                    processor_secret,
                    {
                        "eventId": event_id,
                        "action": "fail",
                        "jobId": job_id,
                        "leaseToken": lease_token,
                    },
                )
        else:
            remaining_hint = True

    return {
        "eventId": event_id,
        "processed": processed,
        "failed": failed,
        "previewReused": preview_reused,
        "originalDecoded": original_decoded,
        "moreMayRemain": remaining_hint,
        "biometrics": False,
        "seconds": round(time.perf_counter() - started, 4),
    }


def make_handler(processor_secret: str, default_endpoint: str):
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
            if not _authorized(self.headers.get("Authorization"), processor_secret):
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
                endpoint = body.get("workerEndpoint") or default_endpoint
                if not endpoint:
                    _json_response(self, 503, {"error": "CLOUD_WORKER_ENDPOINT not configured"})
                    return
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
                summary = run_bounded_batch(event_id, endpoint, processor_secret, max_jobs=max_jobs)
                _json_response(self, 200, summary)
            finally:
                with lock:
                    in_flight_events.discard(event_id)

    return CloudWorkerHandler


def main() -> None:
    port = int(os.environ.get("PORT", "8080"))
    secret = os.environ.get("CLOUD_PROCESSOR_SECRET", "")
    endpoint = os.environ.get("CLOUD_WORKER_ENDPOINT", "https://rajmotistudio.in/api/studio/cloud-worker")
    server = ThreadingHTTPServer(("0.0.0.0", port), make_handler(secret, endpoint))
    print(f"Rajmoti Cloud Worker listening on 0.0.0.0:{port} (biometrics=False)", flush=True)
    server.serve_forever()


if __name__ == "__main__":
    main()
