import hashlib
import io
import json
import os
from pathlib import Path
import tempfile
import time
import unittest
import uuid
from PIL import Image
from local_queue import LocalQueue
from media_pipeline import RECIPE, process_bytes
from quality import analyze


def picture(color="green"):
    output = io.BytesIO()
    exif = Image.Exif()
    exif[270] = "SYNTHETIC-PRIVATE-COMMENT"
    Image.new("RGB", (128, 96), color).save(output, "JPEG", exif=exif)
    return output.getvalue()


class QueueTests(unittest.TestCase):
    def setUp(self):
        self.temporary = tempfile.TemporaryDirectory()
        self.base = Path(self.temporary.name)
        self.root = self.base / "originals"
        self.root.mkdir()
        self.source = self.root / "source.jpg"
        self.data = picture()
        self.source.write_bytes(self.data)
        self.event = str(uuid.uuid4())
        self.asset = {"id": str(uuid.uuid4()), "path": "source.jpg", "sha256": hashlib.sha256(self.data).hexdigest(), "bytes": len(self.data)}
        self.queue = LocalQueue(self.base / "state" / "queue.sqlite3", self.root, self.base / "state" / "previews")

    def tearDown(self):
        self.temporary.cleanup()

    def test_shared_decode_preserves_metrics_original_and_private_preview(self):
        target = self.base / "preview.jpg"
        result = process_bytes(self.data, target)
        self.assertEqual(result["metrics"], analyze(self.data))
        self.assertEqual(self.source.read_bytes(), self.data)
        with Image.open(target) as preview:
            self.assertFalse(preview.getexif())
            self.assertLessEqual(max(preview.size), 480)
        self.assertNotIn("SYNTHETIC-PRIVATE", json.dumps(result))
        self.assertEqual(result["modelVersions"]["pretrainedModels"], [])

    def test_idempotent_incremental_inventory_and_queue(self):
        self.assertEqual(self.queue.index_folder()["hashed"], 1)
        warm = self.queue.index_folder()
        self.assertEqual(warm["bytesHashed"], 0)
        self.assertEqual(warm["fingerprintHits"], 1)
        self.assertEqual(self.queue.path_for_hash(self.asset["sha256"]), "source.jpg")
        self.assertEqual(self.queue.enqueue(self.event, [self.asset]), 1)
        self.assertEqual(self.queue.enqueue(self.event, [self.asset]), 0)
        job = self.queue.claim()
        result, evidence = self.queue.process(job)
        self.assertFalse(evidence["cacheHit"])
        self.assertTrue(self.queue.finish(job["id"], job["lease_token"], result))
        self.assertEqual(self.queue.counts(), {"done": 1})
        with self.assertRaises(ValueError):
            self.queue.enqueue(self.event, [{**self.asset, "sha256": "f" * 64}])

    def test_expired_worker_lease_reclaims_and_rejects_stale_commit(self):
        self.queue.enqueue(self.event, [self.asset])
        now = time.time() + 1
        first = self.queue.claim(now=now)
        self.assertIsNone(self.queue.claim(now=now + 1))
        second = self.queue.claim(now=now + 91)
        self.assertEqual(second["id"], first["id"])
        self.assertNotEqual(second["lease_token"], first["lease_token"])
        self.assertFalse(self.queue.heartbeat(first["id"], first["lease_token"], now=now + 92))
        self.assertFalse(self.queue.finish(first["id"], first["lease_token"], {"obsolete": True}, now=now + 92))
        result, _ = self.queue.process(second)
        self.assertTrue(self.queue.finish(second["id"], second["lease_token"], result, now=now + 92))

    def test_result_cache_reuses_decode_and_rejects_modified_source(self):
        self.queue.enqueue(self.event, [self.asset])
        first = self.queue.claim()
        self.queue.process(first)
        self.queue.enqueue(self.event, [self.asset], kind="metadata")
        second = self.queue.claim()
        result, evidence = self.queue.process(second)
        self.assertTrue(evidence["cacheHit"])
        self.assertEqual(result["recipe"], RECIPE)
        self.source.write_bytes(picture("blue"))
        with self.assertRaises(ValueError):
            self.queue.process(second)

    def test_paths_and_biometric_kinds_are_rejected(self):
        for kind in ("face_detection", "face_identification", "semantic_search"):
            with self.assertRaises(ValueError):
                self.queue.enqueue(self.event, [self.asset], kind=kind)
        for path in ("../outside.jpg", str(self.source)):
            with self.assertRaises(ValueError):
                self.queue.enqueue(self.event, [{**self.asset, "path": path}])
        if hasattr(os, "symlink"):
            (self.root / "linked.jpg").symlink_to(self.source)
            with self.assertRaises(ValueError):
                self.queue.source("linked.jpg")
        if os.name != "nt":
            self.assertEqual(self.queue.database.stat().st_mode & 0o777, 0o600)
            self.assertEqual(self.queue.database.parent.stat().st_mode & 0o777, 0o700)
            self.assertEqual(self.queue.previews.stat().st_mode & 0o777, 0o700)

    def test_perceptual_candidates_are_review_only_and_event_scoped(self):
        self.queue.enqueue(self.event, [self.asset])
        result, _ = self.queue.process(self.queue.claim())
        data = picture("darkgreen")
        other = {"id": str(uuid.uuid4()), "path": "other.jpg", "sha256": hashlib.sha256(data).hexdigest(), "bytes": len(data)}
        (self.root / "other.jpg").write_bytes(data)
        self.queue.enqueue(self.event, [other])
        second_result, _ = self.queue.process(self.queue.claim())
        candidates = self.queue.duplicate_candidates(self.event, result["sha256"], result["metrics"]["dhash"])
        self.assertEqual(candidates["method"], "dhash-hamming-review-only-v1")
        self.assertTrue(any(item["sha256"] == second_result["sha256"] for item in candidates["candidates"]))
        self.assertEqual(self.queue.duplicate_candidates(str(uuid.uuid4()), result["sha256"], result["metrics"]["dhash"])["candidates"], [])


if __name__ == "__main__":
    unittest.main()
