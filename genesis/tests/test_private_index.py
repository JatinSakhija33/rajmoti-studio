import hashlib
import json
from pathlib import Path
import sys
import tempfile
import unittest
import uuid
import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "vision"))
from private_index import write_shards, search_shard, normalized
from face_pipeline import aligned_tensor, TARGET
from index_event import index_manifest


class PrivateIndexTests(unittest.TestCase):
    def setUp(self):
        self.binding = {
            "format": "genesis-index-v1",
            "tenant_id": str(uuid.uuid4()),
            "event_id": str(uuid.uuid4()),
            "model_sha256": "a" * 64,
            "preprocessing": "test-v1",
            "dimension": 4,
            "precision": "float32",
        }

    def test_encoding_precision_and_authorized_matches(self):
        ids = [str(uuid.uuid4()), str(uuid.uuid4())]
        rows = [
            {"asset_id": ids[0], "confidence": 0.9, "embedding": [1, 0, 0, 0]},
            {"asset_id": ids[1], "confidence": 0.95, "embedding": [0, 1, 0, 0]},
        ]
        for precision in ("float32", "float16", "int8"):
            with self.subTest(
                precision=precision
            ), tempfile.TemporaryDirectory() as temporary:
                binding = {**self.binding, "precision": precision}
                output = Path(temporary) / "private-index"
                manifest = write_shards(iter(rows), binding, output)
                shard = manifest["shards"][0]
                found = search_shard(
                    output / shard["file"],
                    shard["sha256"],
                    binding,
                    [1, 0, 0, 0],
                    set(ids),
                    0.8,
                )
                self.assertEqual(found[0][0], ids[0])
                self.assertEqual(
                    search_shard(
                        output / shard["file"],
                        shard["sha256"],
                        binding,
                        [1, 0, 0, 0],
                        {ids[1]},
                        0.8,
                    ),
                    [],
                )
                with self.assertRaises(ValueError):
                    search_shard(
                        output / shard["file"],
                        shard["sha256"],
                        {**binding, "event_id": str(uuid.uuid4())},
                        [1, 0, 0, 0],
                        set(ids),
                        0.8,
                    )
                data = (output / shard["file"]).read_bytes()
                (output / shard["file"]).write_bytes(data[:-1] + bytes([data[-1] ^ 1]))
                with self.assertRaises(ValueError):
                    search_shard(
                        output / shard["file"],
                        shard["sha256"],
                        binding,
                        [1, 0, 0, 0],
                        set(ids),
                        0.8,
                    )

    def test_invalid_vectors_fail_closed(self):
        for value in ([0, 0], [float("nan"), 1], [float("inf"), 1], [[1, 2]]):
            with self.assertRaises(ValueError):
                normalized(value)

    def test_alignment_contract_is_identity_for_canonical_landmarks(self):
        rgb = np.arange(112 * 112 * 3, dtype=np.uint8).reshape(112, 112, 3)
        tensor = aligned_tensor(rgb, TARGET)
        expected = (
            ((rgb.astype(np.float64) - 127.5) / 127.5)
            .transpose(2, 0, 1)[None]
            .astype(np.float32)
        )
        np.testing.assert_allclose(tensor, expected, atol=1e-6)
        with self.assertRaises(ValueError):
            aligned_tensor(rgb, np.zeros((5, 2)))
