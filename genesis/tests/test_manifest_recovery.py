import hashlib
import json
import os
from pathlib import Path
import sys
import tempfile
import unittest
import uuid
import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "vision"))
from index_event import index_manifest


class FakeEngine:
    registry = {
        "models": {"embedding": {"sha256": "a" * 64}, "detector": {"sha256": "b" * 64}}
    }

    def __init__(self):
        self.calls = 0
        self.interrupt = True

    def photo(self, path):
        self.calls += 1
        if self.interrupt and self.calls == 2:
            raise RuntimeError("Synthetic job interruption")
        vector = np.zeros(512, dtype=np.float32)
        vector[0] = 1
        return [{"embedding": vector, "confidence": 0.9}], None


class ManifestRecoveryTests(unittest.TestCase):
    def test_completed_cache_survives_interruption_and_originals_remain_immutable(self):
        with tempfile.TemporaryDirectory() as directory:
            base = Path(directory)
            root = base / "originals"
            root.mkdir()
            assets = []
            for number in range(2):
                source = root / f"synthetic-{number}.jpg"
                content = f"synthetic original {number}".encode()
                source.write_bytes(content)
                assets.append(
                    {
                        "id": str(uuid.uuid4()),
                        "path": source.name,
                        "sha256": hashlib.sha256(content).hexdigest(),
                        "bytes": len(content),
                    }
                )
            manifest = {
                "tenant_id": str(uuid.uuid4()),
                "event_id": str(uuid.uuid4()),
                "assets": assets,
            }
            engine = FakeEngine()
            cache = base / "cache.sqlite"
            with self.assertRaisesRegex(RuntimeError, "interruption"):
                index_manifest(manifest, root, cache, base / "interrupted", engine)
            self.assertFalse((base / "interrupted" / "manifest.json").exists())
            engine.interrupt = False
            result = index_manifest(manifest, root, cache, base / "completed", engine)
            self.assertEqual(
                result["processing"], {"assets": 2, "faces": 2, "cache_hits": 1}
            )
            self.assertEqual(engine.calls, 3)
            self.assertTrue((base / "completed" / "manifest.json").exists())
            if os.name != "nt":
                self.assertEqual((base / "completed").stat().st_mode & 0o777, 0o700)
                self.assertEqual(
                    (base / "completed" / "manifest.json").stat().st_mode & 0o777, 0o600
                )
                self.assertEqual(
                    (base / "completed" / "index-00000.bin").stat().st_mode & 0o777,
                    0o600,
                )
            for asset in assets:
                self.assertEqual(
                    hashlib.sha256((root / asset["path"]).read_bytes()).hexdigest(),
                    asset["sha256"],
                )
            invalid = json.loads(json.dumps(manifest))
            invalid["assets"][0]["path"] = "../cache.sqlite"
            with self.assertRaisesRegex(ValueError, "escapes"):
                index_manifest(invalid, root, cache, base / "invalid", engine)
