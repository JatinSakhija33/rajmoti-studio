"""Versioned private face-index shards. Inputs and outputs contain biometric data."""

import hashlib
import itertools
import json
import math
from pathlib import Path
import struct
import uuid
import numpy as np

MAGIC = b"GNSIDX1\n"
MAX_ROWS = 4096
MAX_DIMENSION = 1024
PRECISIONS = {"float32": "<f4", "float16": "<f2", "int8": "i1"}


def normalized(vector, dimension=None):
    value = np.asarray(vector, dtype=np.float32)
    if (
        value.ndim != 1
        or not 1 <= value.size <= MAX_DIMENSION
        or not np.isfinite(value).all()
    ):
        raise ValueError("Invalid embedding")
    if dimension is not None and value.size != dimension:
        raise ValueError("Embedding dimension mismatch")
    length = float(np.linalg.norm(value))
    if not math.isfinite(length) or length < 1e-8:
        raise ValueError("Embedding has no usable direction")
    return value / length


def validate_binding(binding):
    for field in ("tenant_id", "event_id"):
        uuid.UUID(binding[field])
    if (
        binding.get("format") != "genesis-index-v1"
        or not 1 <= binding["dimension"] <= MAX_DIMENSION
    ):
        raise ValueError("Unsupported index contract")
    if (
        binding.get("precision") not in PRECISIONS
        or len(binding.get("model_sha256", "")) != 64
    ):
        raise ValueError("Unpinned model or unsupported precision")
    bytes.fromhex(binding["model_sha256"])
    if not binding.get("preprocessing") or len(binding["preprocessing"]) > 100:
        raise ValueError("Missing preprocessing recipe")


def write_shards(rows, binding, output):
    """Write to a new private directory. Each shard is bounded and checksummed."""
    validate_binding(binding)
    output = Path(output)
    output.mkdir(parents=True, mode=0o700, exist_ok=False)
    iterator, shards = iter(rows), []
    while batch := list(itertools.islice(iterator, MAX_ROWS)):
        metadata = {**binding, "rows": len(batch)}
        header = json.dumps(metadata, separators=(",", ":"), sort_keys=True).encode()
        if len(header) > 4096:
            raise ValueError("Index header is oversized")
        name = f"index-{len(shards):05d}.bin"
        digest = hashlib.sha256()
        with (output / name).open("xb") as destination:

            def write(data):
                digest.update(data)
                destination.write(data)

            write(MAGIC + struct.pack("<I", len(header)) + header)
            for row in batch:
                asset = uuid.UUID(row["asset_id"])
                confidence = float(row["confidence"])
                if not math.isfinite(confidence) or not 0 <= confidence <= 1:
                    raise ValueError("Invalid face detection confidence")
                vector = normalized(row["embedding"], binding["dimension"])
                if binding["precision"] == "int8":
                    encoded = np.clip(np.rint(vector * 127), -127, 127).astype("i1")
                else:
                    encoded = vector.astype(PRECISIONS[binding["precision"]])
                write(asset.bytes + struct.pack("<f", confidence) + encoded.tobytes())
        (output / name).chmod(0o600)
        shards.append(
            {
                "file": name,
                "sha256": digest.hexdigest(),
                "bytes": (output / name).stat().st_size,
                "rows": len(batch),
            }
        )
    manifest = {
        **binding,
        "shards": shards,
        "face_count": sum(row["rows"] for row in shards),
    }
    (output / "manifest.json").write_text(
        json.dumps(manifest, indent=2), encoding="utf8"
    )
    (output / "manifest.json").chmod(0o600)
    return manifest


def search_shard(path, expected_sha256, binding, query, allowed_assets, threshold):
    validate_binding(binding)
    q = normalized(query, binding["dimension"])
    digest, scores = hashlib.sha256(), {}
    with Path(path).open("rb") as source:

        def read(count):
            value = source.read(count)
            digest.update(value)
            if len(value) != count:
                raise ValueError("Truncated private index")
            return value

        if read(8) != MAGIC:
            raise ValueError("Invalid private index")
        size = struct.unpack("<I", read(4))[0]
        if not 1 <= size <= 4096:
            raise ValueError("Oversized index header")
        header = json.loads(read(size))
        if any(header.get(key) != value for key, value in binding.items()):
            raise ValueError("Index belongs to a different event, tenant or model")
        if not 1 <= header.get("rows", 0) <= MAX_ROWS:
            raise ValueError("Invalid shard size")
        dtype = np.dtype(PRECISIONS[binding["precision"]])
        for _ in range(header["rows"]):
            asset = str(uuid.UUID(bytes=read(16)))
            confidence = struct.unpack("<f", read(4))[0]
            if not math.isfinite(confidence) or not 0 <= confidence <= 1:
                raise ValueError("Invalid confidence")
            vector = normalized(
                np.frombuffer(read(dtype.itemsize * q.size), dtype=dtype), q.size
            )
            if asset in allowed_assets:
                score = float(vector @ q)
                if score >= threshold:
                    scores[asset] = max(scores.get(asset, -1), score)
        if source.read(1) or digest.hexdigest() != expected_sha256:
            raise ValueError("Private index checksum or length mismatch")
    return sorted(scores.items(), key=lambda row: (-row[1], row[0]))
