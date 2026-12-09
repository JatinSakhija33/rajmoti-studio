"""Index explicit verified originals into private cloud-ready shards. No public server."""

import argparse
from contextlib import closing
import json
import os
from pathlib import Path
import sqlite3
import uuid
from face_pipeline import FaceEngine, checksum, PREPROCESSING
from private_index import write_shards


def index_manifest(manifest, root, cache, output, engine, precision="float32"):
    root, cache = Path(root).resolve(strict=True), Path(cache).resolve()
    output = Path(output).resolve()
    if (
        not root.is_dir()
        or root == Path(root.anchor)
        or cache.is_relative_to(root)
        or output.is_relative_to(root)
    ):
        raise ValueError(
            "Choose explicit originals and separate private processing paths"
        )
    for field in ("tenant_id", "event_id"):
        uuid.UUID(manifest[field])
    assets = manifest.get("assets")
    if not isinstance(assets, list) or not 1 <= len(assets) <= 10000:
        raise ValueError("Use an explicit manifest with 1–10000 assets")
    if len({asset["id"] for asset in assets}) != len(assets):
        raise ValueError("Duplicate asset identifiers")
    model = engine.registry["models"]["embedding"]["sha256"]
    recipe = (
        engine.registry["models"]["detector"]["sha256"]
        + ":"
        + model
        + ":"
        + PREPROCESSING
    )
    cache.parent.mkdir(parents=True, exist_ok=True)
    cache.touch(mode=0o600, exist_ok=True)
    if os.name != "nt":
        os.chmod(cache, 0o600)
    stats = {"assets": 0, "faces": 0, "cache_hits": 0}

    def rows():
        with closing(sqlite3.connect(cache)) as db, db:
            db.execute(
                "create table if not exists face_cache(tenant text,event text,hash text,recipe text,result text,primary key(tenant,event,hash,recipe))"
            )
            for asset in assets:
                uuid.UUID(asset["id"])
                path = (root / asset["path"]).resolve(strict=True)
                if (
                    not path.is_relative_to(root)
                    or not path.is_file()
                    or (root / asset["path"]).is_symlink()
                ):
                    raise ValueError(
                        "Original path escapes the explicit event directory"
                    )
                if (
                    checksum(path) != asset["sha256"]
                    or path.stat().st_size != asset["bytes"]
                ):
                    raise ValueError("Original does not match its verified manifest")
                key = (
                    manifest["tenant_id"],
                    manifest["event_id"],
                    asset["sha256"],
                    recipe,
                )
                saved = db.execute(
                    "select result from face_cache where tenant=? and event=? and hash=? and recipe=?",
                    key,
                ).fetchone()
                if saved:
                    faces = json.loads(saved[0])
                    stats["cache_hits"] += 1
                else:
                    detected, _ = engine.photo(path)
                    faces = [
                        {**face, "embedding": face["embedding"].tolist()}
                        for face in detected
                    ]
                    db.execute(
                        "insert into face_cache values(?,?,?,?,?)",
                        (*key, json.dumps(faces, allow_nan=False)),
                    )
                    db.commit()
                stats["assets"] += 1
                for face in faces:
                    stats["faces"] += 1
                    yield {
                        "asset_id": asset["id"],
                        "confidence": face["confidence"],
                        "embedding": face["embedding"],
                    }

    binding = {
        "format": "genesis-index-v1",
        "tenant_id": manifest["tenant_id"],
        "event_id": manifest["event_id"],
        "model_sha256": model,
        "preprocessing": PREPROCESSING,
        "dimension": 512,
        "precision": precision,
    }
    result = write_shards(rows(), binding, output)
    return {"manifest": result, "processing": stats}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--manifest", required=True, type=Path)
    parser.add_argument("--folder", required=True, type=Path)
    parser.add_argument("--cache", required=True, type=Path)
    parser.add_argument("--output", required=True, type=Path)
    parser.add_argument("--models", required=True, type=Path)
    parser.add_argument("--local-evaluation", action="store_true")
    parser.add_argument("--consented-media", action="store_true")
    parser.add_argument(
        "--precision", choices=["float32", "float16", "int8"], default="float32"
    )
    args = parser.parse_args()
    if not args.consented_media:
        parser.error("Use only explicitly consented or synthetic media for indexing")
    if args.manifest.stat().st_size > 4 * 1024 * 1024:
        parser.error("Manifest exceeds the processing limit")
    engine = FaceEngine(args.models, local_evaluation=args.local_evaluation)
    report = index_manifest(
        json.loads(args.manifest.read_text()),
        args.folder,
        args.cache,
        args.output,
        engine,
        args.precision,
    )
    print(json.dumps(report, indent=2))


if __name__ == "__main__":
    main()
