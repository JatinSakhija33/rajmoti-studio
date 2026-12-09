"""Synthetic processing timings on this execution host. No recognition-accuracy claim."""

import argparse
import json
from pathlib import Path
import platform
import resource
import statistics
import sys
import tempfile
import time
import uuid
import numpy as np
from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "genesis" / "vision"))

from private_index import write_shards, search_shard, normalized
from derivatives import process


def p95(values):
    return sorted(values)[max(0, int(np.ceil(len(values) * 0.95)) - 1)]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--models", required=True, type=Path)
    parser.add_argument("--out", required=True, type=Path)
    parser.add_argument("--counts", default="50,100,500")
    args = parser.parse_args()
    from offline import deny_network

    deny_network()
    from face_pipeline import FaceEngine, TARGET, aligned_tensor

    counts = [int(value) for value in args.counts.split(",")]
    if any(value < 1 or value > 500 for value in counts):
        raise ValueError("Use bounded batches up to 500")
    report = {
        "classification": "REAL_CPU_SYNTHETIC_INPUT",
        "host": platform.platform(),
        "python": platform.python_version(),
        "network": "IPv4 and IPv6 socket creation denied by seccomp",
        "telemetry": "disabled",
        "physical_asus_laptop_tested": False,
        "recognition_accuracy": None,
        "photo_batches": [],
        "embedding_batches": [],
        "index_representations": [],
    }
    start = time.perf_counter()
    engine = FaceEngine(args.models, local_evaluation=True)
    report["cold_model_load_seconds"] = time.perf_counter() - start
    with tempfile.TemporaryDirectory() as temporary:
        root = Path(temporary)
        # Gradients and coloured geometric patterns contain no identifiable people.
        y, x = np.mgrid[:768, :1024]
        photos = []
        for index in range(max(counts)):
            rgb = np.stack(
                (
                    (x + index * 3) % 256,
                    (y + index * 5) % 256,
                    ((x // 16 + y // 16 + index) % 2) * 150 + 50,
                ),
                axis=-1,
            ).astype(np.uint8)
            path = root / f"synthetic-{index}.jpg"
            Image.fromarray(rgb).save(path, quality=85)
            photos.append(path)
        for count in counts:
            latencies = []
            detected = 0
            began = time.perf_counter()
            for index, path in enumerate(photos[:count]):
                started = time.perf_counter()
                faces, _ = engine.photo(path)
                detected += len(faces)
                process(path, root / f"previews-{count}-{index}")
                latencies.append(time.perf_counter() - started)
            report["photo_batches"].append(
                {
                    "photos": count,
                    "dimensions": [1024, 768],
                    "seconds": time.perf_counter() - began,
                    "per_photo_p50_seconds": statistics.median(latencies),
                    "per_photo_p95_seconds": p95(latencies),
                    "detector_candidates_on_synthetic_patterns": detected,
                }
            )
            print("Completed synthetic photo batch", count, flush=True)
        tensor = aligned_tensor(np.zeros((112, 112, 3), dtype=np.uint8), TARGET)
        for count in counts:
            latencies = []
            for _ in range(count):
                started = time.perf_counter()
                engine.embed(tensor)
                latencies.append(time.perf_counter() - started)
            report["embedding_batches"].append(
                {
                    "aligned_synthetic_crops": count,
                    "seconds": sum(latencies),
                    "p50_seconds": statistics.median(latencies),
                    "p95_seconds": p95(latencies),
                }
            )
            print("Completed synthetic embedding batch", count, flush=True)
        rng = np.random.default_rng(42)
        vectors = rng.normal(size=(1000, 512)).astype(np.float32)
        vectors /= np.linalg.norm(vectors, axis=1, keepdims=True)
        assets = [str(uuid.uuid4()) for _ in vectors]
        for precision in ["float32", "float16", "int8"]:
            binding = {
                "format": "genesis-index-v1",
                "tenant_id": str(uuid.uuid4()),
                "event_id": str(uuid.uuid4()),
                "model_sha256": engine.registry["models"]["embedding"]["sha256"],
                "preprocessing": "arcface-five-point-bilinear-rgb-v1",
                "dimension": 512,
                "precision": precision,
            }
            output = root / precision
            manifest = write_shards(
                (
                    {"asset_id": asset, "confidence": 0.95, "embedding": vector}
                    for asset, vector in zip(assets, vectors)
                ),
                binding,
                output,
            )
            shard = manifest["shards"][0]
            started = time.perf_counter()
            matches = search_shard(
                output / shard["file"],
                shard["sha256"],
                binding,
                vectors[0],
                set(assets),
                0.8,
            )
            report["index_representations"].append(
                {
                    "precision": precision,
                    "faces": 1000,
                    "bytes": shard["bytes"],
                    "search_seconds": time.perf_counter() - started,
                    "synthetic_self_score": matches[0][1],
                    "recognition_accuracy": None,
                    "production_precision_approved": precision == "float32",
                }
            )
    report["peak_rss_kib"] = resource.getrusage(resource.RUSAGE_SELF).ru_maxrss
    report["versions"] = {
        "opencv": __import__("cv2").__version__,
        "onnxruntime": __import__("onnxruntime").__version__,
        "numpy": np.__version__,
    }
    args.out.parent.mkdir(parents=True, exist_ok=True)
    args.out.write_text(json.dumps(report, indent=2))
    print(json.dumps(report, indent=2))


if __name__ == "__main__":
    main()
