#!/usr/bin/env python3
"""Synthetic authenticated loopback transfer and real local quality worker.

The sink emulates provider bytes and server job messages. Results measure this
execution host. Google Drive, OneDrive and Cloudflare are outside this benchmark.
"""
import argparse
import hashlib
import http.client
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
import os
from pathlib import Path
import platform
import resource
import sys
import tempfile
import threading
import time
import uuid

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "genesis" / "vision"))
import numpy as np
from PIL import Image, __version__ as pillow_version
from local_queue import LocalQueue
from media_pipeline import RECIPE
from studio_worker import process


def benchmark(count):
    with tempfile.TemporaryDirectory(prefix="rajmoti-quality-benchmark-") as directory:
        base = Path(directory)
        originals = base / "originals"
        archive = base / "private-synthetic-provider"
        originals.mkdir()
        archive.mkdir()
        random = np.random.default_rng(20261211)
        event_id = str(uuid.uuid4())
        token = "a" * 64
        for index in range(count):
            pixels = random.integers(0, 256, (768, 1024, 3), dtype=np.uint8)
            Image.fromarray(pixels).save(originals / f"synthetic-{index:04}.jpg", quality=85)
        jobs = []
        results = {}
        requests = {"upload": 0, "ping": 0, "claim": 0, "finish": 0, "complete": 0}
        transferred = 0
        lock = threading.Lock()

        class Handler(BaseHTTPRequestHandler):
            def log_message(self, *_args):
                pass

            def reply(self, status, body):
                value = json.dumps(body).encode()
                self.send_response(status)
                self.send_header("Content-Type", "application/json")
                self.send_header("Content-Length", str(len(value)))
                self.end_headers()
                self.wfile.write(value)

            def do_PUT(self):
                nonlocal transferred
                digest = self.headers.get("X-Content-SHA256", "")
                if self.headers.get("Authorization") != "Bearer " + token or len(digest) != 64:
                    return self.reply(403, {})
                size = int(self.headers["Content-Length"])
                path = archive / digest
                checksum = hashlib.sha256()
                remaining = size
                with path.open("xb") as destination:
                    while remaining:
                        chunk = self.rfile.read(min(65536, remaining))
                        if not chunk:
                            raise ValueError("Interrupted synthetic transfer")
                        remaining -= len(chunk)
                        checksum.update(chunk)
                        destination.write(chunk)
                if checksum.hexdigest() != digest:
                    path.unlink()
                    return self.reply(409, {})
                with lock:
                    transferred += size
                    requests["upload"] += 1
                    jobs.append({"id": str(uuid.uuid4()), "eventId": event_id, "assetId": str(uuid.uuid4()), "kind": "quality", "recipe": RECIPE, "leaseToken": str(uuid.uuid4()), "sha256": digest, "bytes": size})
                self.reply(201, {"verified": True})

            def do_POST(self):
                if self.path != "/api/studio/worker" or self.headers.get("Authorization") != "Bearer " + token:
                    return self.reply(403, {})
                body = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
                action = body["action"]
                if body["eventId"] != event_id or action not in requests:
                    return self.reply(403, {})
                with lock:
                    requests[action] += 1
                    if action == "claim":
                        return self.reply(200, {"job": jobs.pop(0) if jobs else None})
                    if action == "finish":
                        result = body["result"]
                        if not (archive / result["sha256"]).is_file():
                            return self.reply(409, {})
                        results[result["assetId"]] = result
                self.reply(200, {"completed": True})

        server = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
        thread = threading.Thread(target=server.serve_forever, daemon=True)
        thread.start()
        started = time.perf_counter()
        try:
            for path in sorted(originals.iterdir()):
                connection = http.client.HTTPConnection("127.0.0.1", server.server_port)
                digest = hashlib.sha256(path.read_bytes()).hexdigest()
                connection.putrequest("PUT", "/synthetic-private-archive")
                connection.putheader("Authorization", "Bearer " + token)
                connection.putheader("X-Content-SHA256", digest)
                connection.putheader("Content-Length", str(path.stat().st_size))
                connection.endheaders()
                with path.open("rb") as source:
                    for chunk in iter(lambda: source.read(65536), b""):
                        connection.send(chunk)
                response = connection.getresponse()
                response.read()
                if response.status != 201:
                    raise ValueError("Synthetic transfer failed")
                connection.close()
            transfer_seconds = time.perf_counter() - started
            config = {"endpoint": f"http://127.0.0.1:{server.server_port}/api/studio/worker", "token": token, "eventId": event_id}
            worker = process(config, originals, base / "state", workers=1)
            ready_seconds = time.perf_counter() - started
            queue = LocalQueue(base / "state" / "queue.sqlite3", originals, base / "state" / "previews")
            warm_started = time.perf_counter()
            warm_inventory = queue.index_folder()
            warm_seconds = time.perf_counter() - warm_started
            with queue.connect() as db:
                done = dict(db.execute("select * from local_jobs where state='done' limit 1").fetchone())
            cache_started = time.perf_counter()
            _, cached = queue.process(done)
            cache_seconds = time.perf_counter() - cache_started
            archive_hashes = {path.name for path in archive.iterdir()}
            unchanged = all(hashlib.sha256(path.read_bytes()).hexdigest() in archive_hashes for path in originals.iterdir())
            previews = list((base / "state" / "previews").iterdir())
            return {"synthetic": True, "transport": "authenticated loopback HTTP private sink", "cloudProviderMeasured": False, "count": count, "originalBytes": transferred, "providerOriginalObjects": len(archive_hashes), "previewBytes": sum(path.stat().st_size for path in previews), "previewObjects": len(previews), "originalsUnchanged": unchanged, "transferSeconds": round(transfer_seconds, 4), "importToAnalysisReadySeconds": round(ready_seconds, 4), "worker": worker, "warmInventory": warm_inventory, "warmInventorySeconds": round(warm_seconds, 4), "cacheReuseSeconds": round(cache_seconds, 4), "cacheHit": cached["cacheHit"], "requests": requests, "committedResults": len(results), "peakRssKiB": resource.getrusage(resource.RUSAGE_SELF).ru_maxrss, "host": {"platform": platform.platform(), "python": platform.python_version(), "pillow": pillow_version, "numpy": np.__version__, "cpuCount": os.cpu_count()}, "biometrics": False}
        finally:
            server.shutdown()
            server.server_close()
            thread.join(timeout=5)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--count", type=int, default=10, choices=(10, 50, 100))
    args = parser.parse_args()
    print(json.dumps(benchmark(args.count), indent=2))
