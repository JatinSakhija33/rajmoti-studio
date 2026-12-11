"""Pinned YuNet + AuraFace CPU evaluation. Production activation requires approval."""

import hashlib
import json
from pathlib import Path
import time
import cv2
import numpy as np
import onnxruntime as ort

ort.disable_telemetry_events()
from PIL import Image, ImageOps
from private_index import normalized

PREPROCESSING = "arcface-five-point-bilinear-rgb-v1"
TARGET = np.array(
    [
        [38.2946, 51.6963],
        [73.5318, 51.5014],
        [56.0252, 71.7366],
        [41.5493, 92.3655],
        [70.7299, 92.2041],
    ],
    dtype=np.float64,
)


def checksum(path):
    digest = hashlib.sha256()
    with Path(path).open("rb") as source:
        for block in iter(lambda: source.read(256 * 1024), b""):
            digest.update(block)
    return digest.hexdigest()


def aligned_tensor(rgb, landmarks):
    source = np.asarray(landmarks, dtype=np.float64)
    if source.shape != (5, 2) or not np.isfinite(source).all():
        raise ValueError("Five finite landmarks are required")
    center, target_center = source.mean(axis=0), TARGET.mean(axis=0)
    s, t = source - center, TARGET - target_center
    denominator = float(np.sum(s * s))
    if denominator < 1e-8:
        raise ValueError("Degenerate face landmarks")
    a = float(np.sum(s[:, 0] * t[:, 0] + s[:, 1] * t[:, 1]) / denominator)
    b = float(np.sum(s[:, 0] * t[:, 1] - s[:, 1] * t[:, 0]) / denominator)
    tx = target_center[0] - a * center[0] + b * center[1]
    ty = target_center[1] - b * center[0] - a * center[1]
    determinant = a * a + b * b
    if determinant < 1e-12:
        raise ValueError("Degenerate face transform")
    y, x = np.mgrid[0:112, 0:112]
    u = (a * (x - tx) + b * (y - ty)) / determinant
    v = (-b * (x - tx) + a * (y - ty)) / determinant
    left, top = np.floor(u).astype(int), np.floor(v).astype(int)
    dx, dy = u - left, v - top
    result = np.zeros((112, 112, 3), dtype=np.float64)
    for ox, oy, weight in [
        (0, 0, (1 - dx) * (1 - dy)),
        (1, 0, dx * (1 - dy)),
        (0, 1, (1 - dx) * dy),
        (1, 1, dx * dy),
    ]:
        sx, sy = left + ox, top + oy
        valid = (sx >= 0) & (sy >= 0) & (sx < rgb.shape[1]) & (sy < rgb.shape[0])
        result[valid] += rgb[sy[valid], sx[valid]] * weight[valid, None]
    pixels = np.floor(result + 0.5)
    return np.ascontiguousarray(
        ((pixels - 127.5) / 127.5).transpose(2, 0, 1)[None], dtype=np.float32
    )


class FaceEngine:
    def __init__(self, model_directory, registry_path=None, local_evaluation=False):
        registry_path = registry_path or Path(__file__).with_name(
            "face-model-registry.json"
        )
        self.registry = json.loads(Path(registry_path).read_text(encoding="utf8"))
        if not self.registry["production_approved"] and not local_evaluation:
            raise ValueError("Biometric production model approval is disabled")
        root = Path(model_directory)
        for model in self.registry["models"].values():
            path = root / model["filename"]
            if checksum(path) != model["sha256"]:
                raise ValueError("Pinned model checksum mismatch")
        cv2.setNumThreads(1)
        detector = self.registry["models"]["detector"]
        self.detector = cv2.FaceDetectorYN.create(
            str(root / detector["filename"]),
            "",
            (640, 640),
            score_threshold=0.85,
            nms_threshold=0.3,
        )
        options = ort.SessionOptions()
        options.intra_op_num_threads = 1
        options.inter_op_num_threads = 1
        options.execution_mode = ort.ExecutionMode.ORT_SEQUENTIAL
        self.encoder = ort.InferenceSession(
            str(root / self.registry["models"]["embedding"]["filename"]),
            sess_options=options,
            providers=["CPUExecutionProvider"],
        )
        self.input = self.encoder.get_inputs()[0]
        if self.input.shape[1:] != [3, 112, 112] or self.input.type != "tensor(float)":
            raise ValueError("Unsupported embedding tensor contract")

    def embed(self, tensor):
        value = np.asarray(tensor, dtype=np.float32)
        if (
            value.shape != (1, 3, 112, 112)
            or not np.isfinite(value).all()
            or np.max(np.abs(value)) > 1.001
        ):
            raise ValueError("Invalid aligned face tensor")
        return normalized(
            self.encoder.run(None, {self.input.name: value})[0].reshape(-1), 512
        )

    def detect(self, rgb):
        height, width = rgb.shape[:2]
        if height * width > 40_000_000:
            raise ValueError("Photograph exceeds the decoding pixel limit")
        # Full frame plus bounded overlapping tiles. Large group recall needs labelled evaluation.
        windows = [(0, 0, width, height)]
        if max(width, height) > 1600:
            for y in range(0, height, 768):
                for x in range(0, width, 768):
                    windows.append((x, y, min(width, x + 1024), min(height, y + 1024)))
        if len(windows) > 80:
            raise ValueError(
                "This photograph requires a separately benchmarked tiling recipe"
            )
        faces = []
        for x0, y0, x1, y1 in windows:
            tile = rgb[y0:y1, x0:x1]
            scale = min(1, 640 / max(tile.shape[:2]))
            small = cv2.resize(
                tile,
                (
                    max(1, round(tile.shape[1] * scale)),
                    max(1, round(tile.shape[0] * scale)),
                ),
            )
            self.detector.setInputSize((small.shape[1], small.shape[0]))
            _, detected = self.detector.detect(cv2.cvtColor(small, cv2.COLOR_RGB2BGR))
            for row in ([] if detected is None else detected):
                rect = row[:4] / scale
                rect[:2] += [x0, y0]
                landmarks = row[4:14].reshape(5, 2) / scale + [x0, y0]
                if min(rect[2:]) >= 32:
                    faces.append(
                        {
                            "bbox": rect,
                            "landmarks": landmarks,
                            "confidence": float(row[14]),
                        }
                    )
        kept = []
        for face in sorted(faces, key=lambda row: -row["confidence"]):
            x, y, w, h = face["bbox"]
            duplicate = False
            for old in kept:
                a, b, c, d = old["bbox"]
                overlap = max(0, min(x + w, a + c) - max(x, a)) * max(
                    0, min(y + h, b + d) - max(y, b)
                )
                if overlap / max(1, w * h + c * d - overlap) > 0.4:
                    duplicate = True
                    break
            if not duplicate:
                kept.append(face)
        if len(kept) > 100:
            raise ValueError("Face count exceeds the reviewed processing recipe")
        return kept

    def photo(self, original):
        original = Path(original)
        if not 0 < original.stat().st_size <= 20 * 1024 * 1024:
            raise ValueError("Unsupported original size")
        with Image.open(original) as source:
            if (
                source.format not in ("JPEG", "PNG", "WEBP", "TIFF")
                or getattr(source, "n_frames", 1) != 1
                or source.width * source.height > 40_000_000
            ):
                raise ValueError("Unsupported photograph")
            source.load()
            rgb = np.asarray(ImageOps.exif_transpose(source).convert("RGB"))
        started = time.perf_counter()
        result = []
        for face in self.detect(rgb):
            result.append(
                {
                    "confidence": face["confidence"],
                    "bbox": face["bbox"].tolist(),
                    "landmarks": face["landmarks"].tolist(),
                    "embedding": self.embed(aligned_tensor(rgb, face["landmarks"])),
                }
            )
        return result, time.perf_counter() - started
