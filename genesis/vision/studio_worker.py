"""Outbound-only event quality worker with durable local state and bounded CPU use."""
import argparse
from concurrent.futures import ThreadPoolExecutor
import json
import os
from pathlib import Path
import re
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
import uuid

# Limit native math threads in this worker process before importing NumPy.
os.environ["OPENBLAS_NUM_THREADS"] = "1"
os.environ["OMP_NUM_THREADS"] = "1"
os.environ["MKL_NUM_THREADS"] = "1"
from local_queue import LocalQueue
from media_pipeline import RECIPE

PROTOCOL = "rajmoti-event-worker-v1"


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        raise ValueError("Worker redirects are blocked")


def configuration(path, allow_local=False):
    path = Path(path)
    if path.is_symlink() or path.stat().st_size > 4096:
        raise ValueError("Use a small private pairing file")
    if os.name != "nt":
        os.chmod(path, 0o600)
    data = json.loads(path.read_text(encoding="utf-8"))
    endpoint = urllib.parse.urlsplit(data.get("endpoint", ""))
    production = endpoint.scheme == "https" and endpoint.hostname == "rajmotistudio.in" and endpoint.port in (None, 443)
    local = allow_local and endpoint.scheme == "http" and endpoint.hostname in ("127.0.0.1", "localhost")
    if not (production or local) or endpoint.path != "/api/studio/worker" or endpoint.username or endpoint.password or endpoint.query or endpoint.fragment:
        raise ValueError("Pair only with the studio's HTTPS endpoint")
    event = uuid.UUID(data.get("eventId", ""))
    if event.version != 4 or data.get("version") != PROTOCOL or data.get("mode") != "quality-only" or data.get("biometrics") is not False or not re.fullmatch(r"[a-f0-9]{64}", data.get("token", "")):
        raise ValueError("Only scoped quality-only event pairing is supported")
    return data


def request(config, action, **extra):
    body = json.dumps({"eventId": config["eventId"], "action": action, **extra}, allow_nan=False, separators=(",", ":")).encode()
    if len(body) > 32768:
        raise ValueError("Quality report exceeds the supported budget")
    req = urllib.request.Request(config["endpoint"], body, headers={"Content-Type": "application/json", "Authorization": "Bearer " + config["token"]}, method="POST")
    for attempt in range(3):
        try:
            with urllib.request.build_opener(NoRedirect()).open(req, timeout=30) as response:
                data = response.read(65537)
                if len(data) > 65536:
                    raise ValueError("Studio response is too large")
                return json.loads(data)
        except urllib.error.HTTPError as error:
            if error.code not in (429, 502, 503, 504) or attempt == 2:
                raise
            delay = error.headers.get("Retry-After", "")
            time.sleep(min(30, max(1, int(delay) if delay.isdigit() else 2 ** attempt)))


def lower_priority():
    try:
        if os.name == "nt":
            import ctypes
            kernel = ctypes.windll.kernel32
            return "below_normal" if kernel.SetPriorityClass(kernel.GetCurrentProcess(), 0x4000) else "unavailable"
        os.nice(5)
        return "nice_5"
    except (OSError, AttributeError):
        return "unavailable"


def process_job(config, queue, job):
    if job.get("eventId") != config["eventId"] or job.get("recipe") != RECIPE or job.get("kind") not in ("quality", "metadata", "thumbnail", "duplicate"):
        raise ValueError("Server returned an unsupported job scope")
    stopped = threading.Event()
    errors = []
    local_lease = None

    def heartbeat():
        while not stopped.wait(30):
            try:
                request(config, "heartbeat", jobId=job["id"], leaseToken=job["leaseToken"])
                if local_lease and not queue.heartbeat(local_lease["id"], local_lease["lease_token"], seconds=60):
                    raise ValueError("Local worker lease expired")
            except (OSError, ValueError, urllib.error.URLError):
                errors.append("Worker lease connection interrupted")
                return

    thread = threading.Thread(target=heartbeat, daemon=True)
    thread.start()
    try:
        relative = queue.path_for_hash(job["sha256"])
        if relative is None:
            raise ValueError("A hash-matching original is missing from the selected event folder")
        queue.enqueue(job["eventId"], [{"id": job["assetId"], "sha256": job["sha256"], "bytes": job["bytes"], "path": relative}], kind=job["kind"])
        local = queue.result_for(job["eventId"], job["assetId"], job["kind"])
        if local["state"] == "failed":
            queue.retry_failed(local["id"])
        local_lease = queue.claim_job(local["id"], seconds=60)
        if local_lease is None and local["state"] != "done":
            raise ValueError("Local worker is processing this asset")
        result, evidence = queue.process(local_lease or local)
        if errors:
            raise ValueError(errors[0])
        request(config, "finish", jobId=job["id"], leaseToken=job["leaseToken"], result=result)
        if local_lease and not queue.finish(local_lease["id"], local_lease["lease_token"], result):
            raise ValueError("Local lease expired after the server acknowledged this result")
        return evidence
    except (OSError, ValueError, urllib.error.URLError):
        if local_lease:
            queue.finish(local_lease["id"], local_lease["lease_token"], error_code="transient")
        try:
            request(config, "fail", jobId=job["id"], leaseToken=job["leaseToken"])
        except (OSError, ValueError, urllib.error.URLError):
            pass
        raise
    finally:
        stopped.set()
        thread.join(timeout=35)


def process(config, folder, state, workers=1, max_jobs=10000):
    if workers not in (1, 2) or not 1 <= max_jobs <= 10000:
        raise ValueError("Use one or two workers and a bounded job batch")
    started = time.perf_counter()
    state = Path(state)
    queue = LocalQueue(state / "queue.sqlite3", folder, state / "previews")
    request(config, "ping")
    inventory = queue.index_folder()
    stats = {"processed": 0, "cacheHits": 0, "failed": 0}
    lock = threading.Lock()
    claimed = 0

    def consume():
        nonlocal claimed
        while True:
            with lock:
                if claimed >= max_jobs:
                    return
                claimed += 1
            job = request(config, "claim").get("job")
            if job is None:
                return
            try:
                evidence = process_job(config, queue, job)
                with lock:
                    stats["processed"] += 1
                    stats["cacheHits"] += int(evidence["cacheHit"])
            except (OSError, ValueError, urllib.error.URLError):
                with lock:
                    stats["failed"] += 1

    with ThreadPoolExecutor(max_workers=workers) as executor:
        futures = [executor.submit(consume) for _ in range(workers)]
        for future in futures:
            future.result()
    request(config, "complete")
    return {**stats, "inventory": inventory, "localQueue": queue.counts(), "workers": workers, "seconds": round(time.perf_counter() - started, 4), "biometrics": False}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--connection", required=True, type=Path)
    parser.add_argument("--folder", required=True, type=Path)
    parser.add_argument("--state", required=True, type=Path)
    parser.add_argument("--workers", type=int, choices=(1, 2), default=1)
    parser.add_argument("--max-jobs", type=int, default=10000)
    parser.add_argument("--allow-local-test", action="store_true")
    args = parser.parse_args()
    priority = lower_priority()
    result = process(configuration(args.connection, args.allow_local_test), args.folder, args.state, args.workers, args.max_jobs)
    print(json.dumps({**result, "priority": priority}, indent=2))
    if result["failed"]:
        raise SystemExit(2)


if __name__ == "__main__":
    main()
