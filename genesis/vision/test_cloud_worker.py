import hashlib
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import io
import json
import threading
import unittest
import urllib.error
import urllib.request
import uuid

from PIL import Image

import cloud_worker


def make_jpeg_bytes(width: int = 800, height: int = 600) -> bytes:
    img = Image.new("RGB", (width, height), color=(180, 140, 110))
    buf = io.BytesIO()
    img.save(buf, format="JPEG", quality=85)
    return buf.getvalue()


class CloudWorkerTests(unittest.TestCase):
    def test_preview_reuse_and_bounded_synchronous_batch(self):
        event_id = str(uuid.uuid4())
        asset_id = str(uuid.uuid4())
        job_id = str(uuid.uuid4())
        lease_token = str(uuid.uuid4())
        secret = "cloud-secret-".ljust(32, "x")

        preview_bytes = make_jpeg_bytes(480, 360)
        original_sha = hashlib.sha256(b"synthetic-original-bytes").hexdigest()

        state = {
            "claimed": 0,
            "finished": [],
            "jobs": [
                {
                    "id": job_id,
                    "eventId": event_id,
                    "assetId": asset_id,
                    "sha256": original_sha,
                    "leaseToken": lease_token,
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
                    state["claimed"] += 1
                    job = state["jobs"].pop(0) if state["jobs"] else None
                    resp = json.dumps({"job": job}).encode("utf-8")
                    self.send_response(200)
                    self.send_header("Content-Type", "application/json")
                    self.send_header("Content-Length", str(len(resp)))
                    self.end_headers()
                    self.wfile.write(resp)
                    return
                if action == "fetch_media":
                    self.send_response(200)
                    self.send_header("Content-Type", "image/jpeg")
                    self.send_header("X-Rajmoti-Media-Variant", "preview")
                    self.send_header("Content-Length", str(len(preview_bytes)))
                    self.end_headers()
                    self.wfile.write(preview_bytes)
                    return
                if action == "finish":
                    state["finished"].append(body)
                    resp = json.dumps({"completed": True}).encode("utf-8")
                    self.send_response(200)
                    self.send_header("Content-Type", "application/json")
                    self.send_header("Content-Length", str(len(resp)))
                    self.end_headers()
                    self.wfile.write(resp)
                    return
                self.send_response(400)
                self.end_headers()

        studio_srv = ThreadingHTTPServer(("127.0.0.1", 0), MockStudioHandler)
        studio_port = studio_srv.server_address[1]
        threading.Thread(target=studio_srv.serve_forever, daemon=True).start()

        worker_srv = ThreadingHTTPServer(
            ("127.0.0.1", 0),
            cloud_worker.make_handler(secret, f"http://127.0.0.1:{studio_port}/api/studio/cloud-worker"),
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

            # 3. Authorized synchronous batch executes and reuses preview
            req_auth = urllib.request.Request(
                f"http://127.0.0.1:{worker_port}/process-event",
                data=json.dumps({"eventId": event_id, "maxJobs": 10}).encode("utf-8"),
                headers={"Content-Type": "application/json", "Authorization": "Bearer " + secret},
                method="POST",
            )
            with urllib.request.urlopen(req_auth, timeout=10) as r:
                summary = json.loads(r.read().decode("utf-8"))
                self.assertEqual(summary["processed"], 1)
                self.assertEqual(summary["failed"], 0)
                self.assertEqual(summary["previewReused"], 1)
                self.assertEqual(summary["originalDecoded"], 0)
                self.assertFalse(summary["biometrics"])

            self.assertEqual(len(state["finished"]), 1)
            submitted = state["finished"][0]["result"]
            self.assertEqual(submitted["sha256"], original_sha)
            self.assertNotIn("faces", submitted)
        finally:
            worker_srv.shutdown()
            worker_srv.server_close()
            studio_srv.shutdown()
            studio_srv.server_close()


if __name__ == "__main__":
    unittest.main()
