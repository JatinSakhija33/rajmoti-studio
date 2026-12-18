"""Compare complete quality + preview recipes on identical synthetic originals."""
from hashlib import sha256
from io import BytesIO
import json
from pathlib import Path
from statistics import median
import sys
from tempfile import TemporaryDirectory
from time import perf_counter
from unittest.mock import patch

import numpy as np
from PIL import Image, ImageFilter, JpegImagePlugin, __version__, features

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "genesis" / "vision"))
from media_pipeline import process_bytes


def originals():
    rng = np.random.default_rng(20261212)
    # A mix of smooth regions, edges and fine texture. Vary clipping and focus.
    texture = rng.integers(0, 256, (375, 500, 3), dtype=np.uint8)
    source = Image.fromarray(texture).resize((4000, 3000), Image.Resampling.BICUBIC)
    for name, image in [
        ("sharp", source),
        ("soft", source.filter(ImageFilter.GaussianBlur(5))),
        ("clipped", source.point(lambda value: (value - 128) * 2.5 + 128)),
    ]:
        encoded = BytesIO()
        image.save(encoded, format="JPEG", quality=90)
        yield name, encoded.getvalue()


def benchmark(data, path):
    recipes = {"full": None, "current": 1024, "candidate": 512}
    elapsed = {name: [] for name in recipes}
    outputs = {}
    sizes = {}
    original_draft = JpegImagePlugin.JpegImageFile.draft
    digest = sha256(data).hexdigest()

    def draft(image, mode, size):
        if size == (1024, 1024):
            if target:
                original_draft(image, mode, (target, target))
            sizes[name] = image.size
        else:
            return original_draft(image, mode, size)

    with patch.object(JpegImagePlugin.JpegImageFile, "draft", draft):
        for trial in range(6):
            for name in (recipes if trial % 2 else reversed(recipes)):
                target = recipes[name]
                start = perf_counter()
                result = process_bytes(data, path, expected_sha256=digest)
                duration = perf_counter() - start
                path.unlink()
                if trial:
                    elapsed[name].append(duration * 1000)
                outputs[name] = result
    baseline = outputs["current"]
    report = {}
    for name, result in outputs.items():
        assert result["metadata"] == baseline["metadata"] and result["sha256"] == digest
        metrics = result["metrics"]
        distance = int(metrics["dhash"], 16) ^ int(baseline["metrics"]["dhash"], 16)
        report[name] = {
            "decoded": sizes[name],
            "medianMs": round(median(elapsed[name]), 2),
            "dhashDistanceFromCurrent": distance.bit_count(),
            "laplacian": metrics["laplacian"],
            "shadow": metrics["shadow"],
            "highlight": metrics["highlight"],
            "previewIdenticalToCurrent": result["preview"] == baseline["preview"],
        }
    return report


if __name__ == "__main__":
    with TemporaryDirectory() as folder:
        print(json.dumps({
            "pillow": __version__,
            "libjpegTurbo": features.check_feature("libjpeg_turbo"),
            "measuredRepetitions": 5,
            "synthetic": {name: benchmark(data, Path(folder) / "preview.jpg") for name, data in originals()},
        }, indent=2))
