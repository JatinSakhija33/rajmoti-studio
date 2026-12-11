"""Synthetic outbound-worker and killed-process recovery regressions."""
import hashlib
import io
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest
import uuid
from unittest.mock import patch
from PIL import Image
from local_queue import LocalQueue
from media_pipeline import RECIPE
from studio_worker import configuration, process, PROTOCOL


class StudioWorkerTests(unittest.TestCase):
    def test_configuration_rejects_redirect_and_biometric_scopes(self):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "connection.json"
            config = {"endpoint": "https://rajmotistudio.in/api/studio/worker", "eventId": str(uuid.uuid4()), "version": PROTOCOL, "token": "a" * 64, "mode": "quality-only", "biometrics": False}
            path.write_text(json.dumps(config))
            self.assertEqual(configuration(path), config)
            for changed in ({"endpoint": "https://evil.invalid/api/studio/worker"}, {"endpoint": "https://user@rajmotistudio.in/api/studio/worker"}, {"endpoint": config["endpoint"] + "?token=a"}, {"mode": "faces"}, {"biometrics": True}):
                path.write_text(json.dumps({**config, **changed}))
                with self.assertRaises(ValueError):
                    configuration(path)

    def test_real_analysis_pipeline_with_synthetic_outbound_transport(self):
        with tempfile.TemporaryDirectory() as directory:
            base = Path(directory)
            root = base / "originals"
            root.mkdir()
            image = io.BytesIO()
            Image.new("RGB", (64, 48), "green").save(image, "PNG")
            data = image.getvalue()
            source = root / "synthetic.png"
            source.write_bytes(data)
            config = {"eventId": str(uuid.uuid4())}
            job = {"eventId": config["eventId"], "assetId": str(uuid.uuid4()), "id": str(uuid.uuid4()), "leaseToken": str(uuid.uuid4()), "sha256": hashlib.sha256(data).hexdigest(), "bytes": len(data), "kind": "quality", "recipe": RECIPE}
            actions = []
            def transport(_config, action, **extra):
                actions.append((action, extra))
                if action == "claim":
                    return {"job": job if sum(a == "claim" for a, _ in actions) == 1 else None}
                return {"completed": True}
            with patch("studio_worker.request", transport):
                summary = process(config, root, base / "state")
            self.assertEqual(summary["processed"], 1)
            self.assertEqual(summary["localQueue"], {"done": 1})
            result = next(extra["result"] for action, extra in actions if action == "finish")
            self.assertEqual(result["sha256"], job["sha256"])
            self.assertEqual(result["assetId"], job["assetId"])
            self.assertNotIn("synthetic.png", json.dumps(result))
            self.assertEqual(result["modelVersions"]["pretrainedModels"], [])
            self.assertEqual(source.read_bytes(), data)
            self.assertEqual(len(list(root.iterdir())), 1)

    def test_terminated_process_reclaims_persistent_lease(self):
        with tempfile.TemporaryDirectory() as directory:
            base = Path(directory)
            root = base / "originals"
            root.mkdir()
            source = root / "synthetic.png"
            Image.new("RGB", (64, 48), "green").save(source)
            original = source.read_bytes()
            database = base / "state" / "queue.sqlite3"
            previews = base / "state" / "previews"
            queue = LocalQueue(database, root, previews)
            queue.enqueue(str(uuid.uuid4()), [{"id": str(uuid.uuid4()), "path": source.name, "sha256": hashlib.sha256(original).hexdigest(), "bytes": len(original)}])
            code = "import json,sys,time; from local_queue import LocalQueue; q=LocalQueue(*sys.argv[1:]); print(json.dumps(q.claim()),flush=True); time.sleep(3600)"
            child = subprocess.Popen([sys.executable, "-c", code, str(database), str(root), str(previews)], cwd=Path(__file__).parent, stdout=subprocess.PIPE, text=True)
            try:
                first = json.loads(child.stdout.readline())
                child.terminate()
                child.wait(timeout=10)
                reopened = LocalQueue(database, root, previews)
                # Actual process termination, with an advanced test clock for lease expiry.
                now = first["lease_until"] + 1
                second = reopened.claim(now=now)
                self.assertEqual(second["id"], first["id"])
                self.assertNotEqual(second["lease_token"], first["lease_token"])
                self.assertFalse(reopened.finish(first["id"], first["lease_token"], {"stale": True}, now=now))
                result, _ = reopened.process(second)
                self.assertTrue(reopened.finish(second["id"], second["lease_token"], result, now=now))
                self.assertEqual(source.read_bytes(), original)
            finally:
                if child.poll() is None:
                    child.kill()
                    child.wait()
                child.stdout.close()


if __name__ == "__main__":
    unittest.main()
