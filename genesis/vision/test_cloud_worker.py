import hashlib
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import io
import json
import threading
import time
import unittest
from unittest.mock import patch
import urllib.error
import urllib.request
import uuid

import numpy as np
from PIL import Image

import cloud_worker


def make_jpeg_bytes(width: int = 800, height: int = 600) -> bytes:
    img = Image.new("RGB", (width, height), color=(180, 140, 110))
    buf = io.BytesIO()
    img.save(buf, format="JPEG", quality=85)
    return buf.getvalue()


class CloudWorkerTests(unittest.TestCase):
    def test_staging_cannot_use_production_callback(self):
        live = "https://rajmotistudio.in/api/studio/cloud-worker"
        stage = live.replace("://", "://staging.")
        with patch.dict("os.environ", CLOUD_WORKER_STAGING_HOST="staging.rajmotistudio.in"):
            self.assertEqual(cloud_worker.validate_worker_endpoint(stage), stage)
            with self.assertRaises(ValueError):
                cloud_worker.validate_worker_endpoint(live)
        with patch.dict("os.environ", CLOUD_WORKER_STAGING_HOST="unknown.invalid"):
            with self.assertRaises(ValueError):
                cloud_worker.validate_worker_endpoint(live)


    def test_webp_metadata_checks_dimensions_without_allocating_a_decoder_canvas(self):
        encoded = io.BytesIO()
        exif = Image.Exif()
        exif[274] = 6
        Image.new("RGB", (800, 600)).save(encoded, format="WEBP", exif=exif)
        data = encoded.getvalue()
        self.assertEqual(data[12:16], b"VP8X")
        with patch.object(Image, "open", side_effect=AssertionError("Raster decoder used")):
            self.assertEqual(cloud_worker._original_metadata(data)["orientation"], 6)
            oversized = data[:24] + (7999).to_bytes(3, "little") + (5999).to_bytes(3, "little") + data[30:]
            with self.assertRaises(ValueError):
                cloud_worker._original_metadata(oversized)
            with self.assertRaises(ValueError):
                cloud_worker._original_metadata(data[:-1])

    def test_ssrf_override_blocked_original_metadata_preserved_and_drain(self):
        event_id = str(uuid.uuid4())
        asset_id = str(uuid.uuid4())
        job_id = str(uuid.uuid4())
        lease_token = str(uuid.uuid4())
        secret = "cloud-secret-".ljust(32, "x")

        preview_bytes = make_jpeg_bytes(480, 360)
        original_sha = hashlib.sha256(b"synthetic-original-bytes").hexdigest()
        original_meta = {
            "format": "JPEG",
            "width": 4000,
            "height": 3000,
            "orientation": 1,
            "exifDatetimeOriginal": "2026:12:10 14:30:00",
        }

        state = {
            "claimed": 0,
            "original": None,
            "failed": [],
            "previewHash": hashlib.sha256(preview_bytes).hexdigest(),
            "continued": 0,
            "finished": [],
            "fetch": [],
            "jobs": [
                {
                    "id": job_id,
                    "eventId": event_id,
                    "assetId": asset_id,
                    "sha256": original_sha,
                    "leaseToken": lease_token,
                    "originalMetadata": original_meta,
                }
            ],
        }

        class MockStudioHandler(BaseHTTPRequestHandler):
            def log_message(self, format, *args):
                return

            def do_POST(self):
                length = int(self.headers.get("Content-Length", "0"))
                body = json.loads(self.rfile.read(length).decode("utf-8"))
                action = body.get("action")
                if action == "claim":
                    if state.get("stall"):
                        time.sleep(2)
                        return
                    state["claimed"] += 1
                    job = state["jobs"].pop(0) if state["jobs"] else None
                    resp = json.dumps({"job": job}).encode("utf-8")
                elif action == "fetch_media":
                    state["fetch"].append(body)
                    variant = "preview" if body["preferPreview"] else "original"
                    data = preview_bytes if variant == "preview" else state["original"]
                    self.send_response(200)
                    self.send_header("X-Rajmoti-Media-Variant", variant)
                    self.send_header("Content-Length", str(len(data)))
                    self.send_header("X-Rajmoti-Media-Sha256", state["previewHash"] if variant == "preview"
                                     else hashlib.sha256(data).hexdigest())
                    self.end_headers()
                    self.wfile.write(data)
                    return
                elif action == "fail":
                    state["failed"].append(body)
                    resp = json.dumps({"completed": True}).encode("utf-8")
                elif action == "finish":
                    state["finished"].append(body)
                    resp = json.dumps({"completed": True}).encode("utf-8")
                elif action == "continue":
                    state["continued"] += 1
                    resp = json.dumps({"continued": False, "queued": 0}).encode("utf-8")
                else:
                    self.send_response(400)
                    self.end_headers()
                    return

                self.send_response(200)
                self.send_header("Content-Type", "application/json")
                self.send_header("Content-Length", str(len(resp)))
                self.end_headers()
                self.wfile.write(resp)

        studio_srv = ThreadingHTTPServer(("127.0.0.1", 0), MockStudioHandler)
        studio_port = studio_srv.server_address[1]
        threading.Thread(target=studio_srv.serve_forever, daemon=True).start()

        worker_srv = ThreadingHTTPServer(
            ("127.0.0.1", 0),
            cloud_worker.make_handler(
                secret,
                f"http://127.0.0.1:{studio_port}/api/studio/cloud-worker",
                allow_local=True,
            ),
        )
        worker_port = worker_srv.server_address[1]
        threading.Thread(target=worker_srv.serve_forever, daemon=True).start()

        try:
            # 1. Health endpoint
            with urllib.request.urlopen(f"http://127.0.0.1:{worker_port}/health", timeout=5) as r:
                health = json.loads(r.read().decode("utf-8"))
                self.assertTrue(health["ok"])
                self.assertFalse(health["biometrics"])

            # 2. Unauthorized request fails closed
            req_unauth = urllib.request.Request(
                f"http://127.0.0.1:{worker_port}/process-event",
                data=json.dumps({"eventId": event_id}).encode("utf-8"),
                headers={"Content-Type": "application/json"},
                method="POST",
            )
            with self.assertRaises(urllib.error.HTTPError) as ctx:
                urllib.request.urlopen(req_unauth, timeout=5)
            self.assertEqual(ctx.exception.code, 401)

            # 3. Attacker-supplied workerEndpoint is ignored; X-Rajmoti-Worker-Secret auth works alongside Cloud Run OIDC Bearer
            req_auth = urllib.request.Request(
                f"http://127.0.0.1:{worker_port}/process-event",
                data=json.dumps(
                    {
                        "eventId": event_id,
                        "maxJobs": 10,
                        "workerEndpoint": "https://attacker.invalid/steal-secret",
                    }
                ).encode("utf-8"),
                headers={
                    "Content-Type": "application/json",
                    "Authorization": "Bearer simulated-google-oidc-id-token",
                    "X-Rajmoti-Worker-Secret": secret,
                },
                method="POST",
            )
            with urllib.request.urlopen(req_auth, timeout=10) as r:
                summary = json.loads(r.read().decode("utf-8"))
                self.assertEqual(summary["processed"], 1)
                self.assertEqual(summary["failed"], 0)
                self.assertEqual(summary["previewReused"], 1)
                self.assertFalse(summary["biometrics"])
                timings = summary["stageMs"]
                self.assertEqual(set(timings), {"claim", "fetchAndVerify", "qualityAndPreview", "finish"})
                self.assertTrue(all(ms > 0 for ms in timings.values()))
                self.assertLessEqual(sum(timings.values()), summary["seconds"] * 1000 + 1)

            self.assertEqual(state["claimed"], 2)
            self.assertEqual(state["continued"], 0)
            self.assertEqual(state["fetch"], [{
                "eventId": event_id, "action": "fetch_media", "assetId": asset_id,
                "jobId": job_id, "leaseToken": lease_token, "preferPreview": True
            }])
            self.assertEqual(len(state["finished"]), 1)
            submitted = state["finished"][0]["result"]
            # Original 4000x3000 dimensions and EXIF must be preserved, NOT overwritten with 480x360!
            self.assertEqual(submitted["metadata"]["width"], 4000)
            self.assertEqual(submitted["metadata"]["height"], 3000)
            self.assertEqual(submitted["metadata"]["exifDatetimeOriginal"], "2026:12:10 14:30:00")
            self.assertEqual(submitted["preview"]["width"], 480)
            self.assertNotIn("faces", submitted)

            # Real, high-entropy files exercise the bounded header-only path over HTTP.
            rng = np.random.default_rng(42)
            source = Image.fromarray(rng.integers(0, 256, (2400, 3200, 3), dtype=np.uint8))
            for fmt, options in (("JPEG", {"quality": 100}), ("PNG", {"compress_level": 0}),
                                 ("WEBP", {"lossless": True, "method": 0})):
                with self.subTest(fmt=fmt):
                    buf = io.BytesIO()
                    source.save(buf, format=fmt, **options)
                    data = state["original"] = buf.getvalue()
                    self.assertGreater(len(data), cloud_worker.MAX_BYTES)
                    self.assertLessEqual(len(data), cloud_worker.MAX_ARCHIVE_BYTES)
                    job = {"id": str(uuid.uuid4()), "leaseToken": str(uuid.uuid4()),
                           "assetId": str(uuid.uuid4()), "sha256": hashlib.sha256(data).hexdigest()}
                    state["jobs"].append(job)
                    start = time.monotonic()
                    with urllib.request.urlopen(req_auth, timeout=15) as response:
                        result = json.load(response)
                    elapsed = time.monotonic() - start
                    peak = result["peakRssKiB"]
                    print(f"{fmt} {len(data)} bytes: {elapsed:.3f}s, child high-water {peak} KiB")
                    self.assertEqual((result["processed"], result["failed"], result["previewReused"]), (1, 0, 1))
                    self.assertEqual([item["preferPreview"] for item in state["fetch"][-2:]], [False, True])
                    record = state["finished"][-1]["result"]
                    self.assertEqual(record["sha256"], job["sha256"])
                    self.assertEqual(record["metadata"], {
                        "format": fmt, "width": 3200, "height": 2400, "orientation": 1,
                    })
                    self.assertEqual(record["preview"]["width"], 480)

            state["jobs"].extend([{**job, "sha256": "0" * 64}, job])
            state["previewHash"] = "0" * 64
            with urllib.request.urlopen(req_auth, timeout=15) as response:
                result = json.load(response)
            self.assertEqual((result["processed"], result["failed"]), (0, 2))
            self.assertEqual(len(state["failed"]), 2)
            self.assertEqual(len(state["finished"]), 4)
            self.assertEqual(state["continued"], 0)

            state["stall"] = True
            with patch.object(cloud_worker, "TIMEOUT_SECONDS", 1):
                with self.assertRaises(urllib.error.HTTPError) as timeout:
                    urllib.request.urlopen(req_auth, timeout=5)
                self.assertEqual(timeout.exception.code, 503)
                self.assertEqual(timeout.exception.headers["Retry-After"], "5")
            state["stall"] = False
            with urllib.request.urlopen(req_auth, timeout=5) as response:
                self.assertEqual(json.load(response)["processed"], 0)
        finally:
            worker_srv.shutdown()
            worker_srv.server_close()
            studio_srv.shutdown()
            studio_srv.server_close()


if __name__ == "__main__":
    unittest.main()
