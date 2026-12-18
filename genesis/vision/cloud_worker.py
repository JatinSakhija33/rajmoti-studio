"""Portable serverless CPU media processing worker for Rajmoti Event Intelligence.

Designed for Cloud Run request-based CPU allocation:
- Executes bounded synchronous batches within the HTTP request lifecycle so CPU is
  never throttled before jobs are committed.
- Never accepts request-controlled workerEndpoint overrides (SSRF/secret-exfil prevention).
- Authenticates via X-Rajmoti-Worker-Secret (preferred with Cloud Run IAM OIDC) or Bearer.
- Renews job leases actively during processing and drains eligible jobs until the request budget expires.
"""

from __future__ import annotations

import base64
from contextlib import contextmanager
import hashlib
import hmac
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import io
import json
import os
from pathlib import Path
import sys
import subprocess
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
from media_pipeline import PREVIEW_MAX_BYTES, RECIPE, checked_metadata, image_metadata, process_bytes  # noqa: E402
from PIL import Image, WebPImagePlugin  # noqa: E402
from quality import MAX_BYTES, MAX_PIXELS  # noqa: E402


MAX_BATCH_CAP = max(1, min(25, int(os.environ.get("CLOUD_WORKER_MAX_BATCH", "25"))))
MAX_EVENT_BUDGET = max(1, min(5000, int(os.environ.get("CLOUD_WORKER_EVENT_BUDGET", "5000"))))
MAX_CONCURRENCY = max(1, min(2, int(os.environ.get("CLOUD_WORKER_CONCURRENCY", "1"))))
TIMEOUT_SECONDS = max(1, min(300, int(os.environ.get("CLOUD_WORKER_TIMEOUT_SECONDS", "240"))))
MAX_ARCHIVE_BYTES = 25 * 1024 * 1024
MAX_DECODE_PIXELS = 12_000_000
MAX_PREVIEW_PIXELS = 4_000_000
slots = threading.BoundedSemaphore(MAX_CONCURRENCY)


def validate_worker_endpoint(endpoint: str, allow_local: bool = False) -> str:
    parsed = urllib.parse.urlsplit(endpoint)
    staging = os.environ.get("CLOUD_WORKER_STAGING_HOST")
    if staging is not None and staging != "staging.rajmotistudio.in":
        raise ValueError("Unknown staging host")
    is_trusted = (
        parsed.scheme == "https"
        and parsed.hostname == (staging or "rajmotistudio.in")
        and parsed.port in (None, 443)
    )
    is_local = (
        allow_local
        and parsed.scheme == "http"
        and parsed.hostname in ("127.0.0.1", "localhost")
    )
    if (
        not (is_trusted or is_local)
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
    if status in (429, 503):
        handler.send_header("Retry-After", "5")
    handler.end_headers()
    try:
        handler.wfile.write(body)
    except (BrokenPipeError, ConnectionResetError):
        # An upload notification can time out long before the drain finishes.
        pass


def _authorized(headers, secret: str) -> bool:
    if len(secret) < 32:
        return False
    header_secret = headers.get("X-Rajmoti-Worker-Secret")
    if header_secret and hmac.compare_digest(header_secret.encode("utf-8"), secret.encode("utf-8")):
        return True
    auth_header = headers.get("Authorization")
    if auth_header and auth_header.startswith("Bearer "):
        token = auth_header[len("Bearer ") :]
        return hmac.compare_digest(token.encode("utf-8"), secret.encode("utf-8"))
    return False


class _NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args):
        return None  # Never forward worker credentials to a redirect target.


studio = urllib.request.build_opener(_NoRedirect)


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
        with studio.open(req, timeout=timeout) as resp:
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
    endpoint: str, secret: str, event_id: str, job: dict, prefer_preview: bool
) -> tuple[bytes, str]:
    body = json.dumps(
        {
            "eventId": event_id,
            "action": "fetch_media",
            "assetId": job["assetId"],
            "jobId": job["id"],
            "leaseToken": job["leaseToken"],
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
    with studio.open(req, timeout=45) as resp:
        variant = resp.headers.get("X-Rajmoti-Media-Variant", "original")
        if variant not in ("original", "preview") or (variant == "preview" and not prefer_preview):
            raise ValueError("Unexpected media variant")
        preview = variant == "preview"
        limit = PREVIEW_MAX_BYTES if preview else MAX_ARCHIVE_BYTES
        data = resp.read(limit + 1)
        if not 0 < len(data) <= limit:
            raise ValueError("Invalid media size")
        expected = resp.headers.get("X-Rajmoti-Media-Sha256") if preview else job["sha256"]
        if hashlib.sha256(data).hexdigest() != expected:
            raise ValueError("Media checksum mismatch")
        return data, variant


def _original_metadata(data):
    if data[:4] != b"RIFF" or data[8:12] != b"WEBP":
        with Image.open(io.BytesIO(data), formats=("JPEG", "PNG")) as source:
            return image_metadata(source)
    # Pillow 13 WebP.open allocates two full canvases, even for metadata.
    # Use its pinned header reader and skip raster chunks without decoding.
    size = WebPImagePlugin._get_size(data[:30])
    if not size or int.from_bytes(data[4:8], "little") + 8 != len(data):
        raise ValueError("Invalid WebP header")
    exif = Image.Exif()
    offset = 12
    pixels = False
    while offset + 8 <= len(data):
        kind = data[offset:offset + 4]
        length = int.from_bytes(data[offset + 4:offset + 8], "little")
        end = offset + 8 + length
        if end > len(data) or kind in (b"ANIM", b"ANMF"):
            raise ValueError("Invalid or animated WebP")
        if kind == b"EXIF":
            exif.load(data[offset + 8:end])
        elif kind in (b"VP8 ", b"VP8L"):
            pixels = True
        offset = end + length % 2
    if not pixels or offset != len(data):
        raise ValueError("Missing or truncated WebP frame")
    return checked_metadata("WEBP", *size, exif)


@contextmanager
def _measure(totals, stage):
    started = time.monotonic()
    try:
        yield
    finally:
        totals[stage] += time.monotonic() - started


def _analyze_job(endpoint, secret, event_id, job, out_path, timings):
    metadata = job.get("originalMetadata")
    with _measure(timings, "fetchAndVerify"):
        data, variant = _fetch_media(endpoint, secret, event_id, job, bool(metadata))
    if variant == "original":
        metadata = _original_metadata(data)
        pixels = metadata["width"] * metadata["height"]
        limit = MAX_PREVIEW_PIXELS if metadata["format"] == "WEBP" else MAX_DECODE_PIXELS
        imported_jpeg = job.get("driveImport") and metadata["format"] == "JPEG"
        if len(data) <= MAX_BYTES and (pixels <= limit or imported_jpeg):
            with _measure(timings, "qualityAndPreview"):
                return process_bytes(
                    data, out_path, expected_sha256=job["sha256"],
                    max_decode_pixels=limit if imported_jpeg else None,
                ), False
        # Large originals have already been hashed. Only decode a verified private derivative.
        del data
        with _measure(timings, "fetchAndVerify"):
            data, variant = _fetch_media(endpoint, secret, event_id, job, True)
    if variant != "preview" or not metadata or metadata["width"] * metadata["height"] > MAX_PIXELS:
        raise ValueError("Verified preview and original metadata required")
    preview = _original_metadata(data)
    if preview["format"] not in ("JPEG", "WEBP") or preview["width"] * preview["height"] > MAX_PREVIEW_PIXELS:
        raise ValueError("Unsupported preview")
    with _measure(timings, "qualityAndPreview"):
        result = process_bytes(data, out_path)
    result["sha256"] = job["sha256"]
    result["metadata"] = metadata
    return result, True


def _process_single_job(
    endpoint: str, processor_secret: str, event_id: str, job: dict, out_path: Path, timings: dict
) -> tuple[bool, bool]:
    """Process one claimed job with active 30s lease renewal. Returns (succeeded, preview_reused)."""
    job_id = job["id"]
    lease_token = job["leaseToken"]
    asset_id = job["assetId"]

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
        result, preview_reused = _analyze_job(endpoint, processor_secret, event_id, job, out_path, timings)

        if lease_lost:
            return False, False

        result["eventId"] = event_id
        result["assetId"] = asset_id
        with _measure(timings, "finish"):
            fin_status, fin_body = _api_post(
                endpoint,
                processor_secret,
                {
                    "eventId": event_id,
                    "action": "finish",
                    "jobId": job_id,
                    "leaseToken": lease_token,
                    "result": result,
                    **({"drivePreview": base64.b64encode(out_path.read_bytes()).decode("ascii")}
                       if job.get("driveImport") and not preview_reused else {}),
                },
            )
        if fin_status != 200 or not fin_body.get("completed"):
            raise RuntimeError("Processing result was not committed")
        return True, preview_reused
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
    max_jobs: int,
    deadline: float,
    out_dir: str,
) -> dict:
    """Drain batches synchronously. PostgreSQL owns retries and remaining work."""
    uuid.UUID(event_id)
    batch_size = max(1, min(max_jobs, MAX_BATCH_CAP))
    started = time.monotonic()
    timings = dict.fromkeys(("claim", "fetchAndVerify", "qualityAndPreview", "finish"), 0.0)
    processed = failed = preview_reused = batches = 0
    more_may_remain = True
    for index in range(MAX_EVENT_BUDGET):
        if time.monotonic() >= deadline:
            break
        with _measure(timings, "claim"):
            status, claimed = _api_post(worker_endpoint, processor_secret,
                                        {"eventId": event_id, "action": "claim"})
        if status != 200:
            failed += 1
            break
        job = claimed.get("job")
        if not job:
            more_may_remain = False
            break
        if index % batch_size == 0:
            batches += 1
        output = Path(out_dir) / "preview.jpg"
        try:
            ok, reused = _process_single_job(worker_endpoint, processor_secret, event_id, job, output, timings)
        finally:
            output.unlink(missing_ok=True)
        if ok:
            processed += 1
            preview_reused += int(reused)
        else:
            failed += 1
    return {
        "eventId": event_id,
        "processed": processed,
        "failed": failed,
        "batches": batches,
        "previewReused": preview_reused,
        "originalDecoded": processed - preview_reused,
        "moreMayRemain": more_may_remain,
        "continuationDispatched": False,
        "biometrics": False,
        "seconds": round(time.monotonic() - started, 4),
        "stageMs": {name: round(seconds * 1000, 3) for name, seconds in timings.items()},
    }


def _run_isolated(event_id, endpoint, secret, batch_size):
    # A Python thread timeout cannot terminate a stalled native decoder. Isolate
    # the entire drain once, keeping the credential out of process arguments.
    with tempfile.TemporaryDirectory(prefix="rajmoti-cloud-") as out_dir:
        deadline = time.monotonic() + TIMEOUT_SECONDS * 0.9
        child = subprocess.run(
            [sys.executable, __file__, "--drain"],
            input=json.dumps([event_id, endpoint, secret, batch_size, deadline, out_dir]),
            text=True, stdout=subprocess.PIPE, check=True, timeout=TIMEOUT_SECONDS,
            env={**os.environ, "MALLOC_ARENA_MAX": "1", "OPENBLAS_NUM_THREADS": "1"},
        )
        return json.loads(child.stdout)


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
                busy = event_id in in_flight_events
                acquired = not busy and slots.acquire(blocking=False)
                if acquired:
                    in_flight_events.add(event_id)
            if not acquired:
                _json_response(self, 429, {"eventId": event_id, "coalesced": busy, "biometrics": False})
                return

            try:
                summary = _run_isolated(event_id, immutable_endpoint, processor_secret, max_jobs)
            except (subprocess.SubprocessError, OSError, ValueError):
                _json_response(self, 503, {"error": "Processing interrupted. Check queue status."})
                return
            finally:
                with lock:
                    in_flight_events.discard(event_id)
                    slots.release()
            # Dispatchers may disconnect early. Keep only aggregate timings in Render logs.
            fields = ("processed", "failed", "seconds", "stageMs", "peakRssKiB")
            print(json.dumps({key: summary.get(key) for key in fields}), flush=True)
            _json_response(self, 200, summary)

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
    if sys.argv[1:] == ["--drain"]:
        try:
            import resource
        except ImportError:
            resource = None

        if resource is not None:
            # Linux Docker worker. Limit virtual address space including native allocations.
            limit = 416 * 1024 * 1024
            resource.setrlimit(resource.RLIMIT_AS, (limit, limit))
        summary = run_bounded_batch(*json.load(sys.stdin))
        summary["peakRssKiB"] = (
            resource.getrusage(resource.RUSAGE_SELF).ru_maxrss if resource is not None else 0
        )
        print(json.dumps(summary))
    else:
        main()
