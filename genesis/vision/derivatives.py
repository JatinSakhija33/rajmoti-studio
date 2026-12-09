"""Pre-generate private gallery JPEGs using bounded, CPU-only libvips processing."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import tempfile

os.environ.setdefault("VIPS_CONCURRENCY", "1")
import pyvips

MAX_BYTES = 20 * 1024 * 1024
MAX_PIXELS = 40_000_000
SIZES = (256, 640, 1280, 2560)
RECIPE = "gallery-srgb-v1"
pyvips.cache_set_max_mem(64 * 1024 * 1024)
pyvips.cache_set_max(0)


def file_hash(path):
    digest = hashlib.sha256()
    with Path(path).open("rb") as source:
        for chunk in iter(lambda: source.read(256 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def process(original, output, image_format="jpeg"):
    if image_format not in ("jpeg", "webp"):
        raise ValueError("Use JPEG or WebP derivatives")
    original, output = Path(original).resolve(), Path(output).resolve()
    if not original.is_file() or not 0 < original.stat().st_size <= MAX_BYTES:
        raise ValueError("Original must be a supported photograph up to 20 MiB")
    with original.open("rb") as source:
        signature = source.read(16)
    supported = (signature.startswith(b"\xff\xd8") or signature.startswith(b"\x89PNG\r\n\x1a\n")
                 or signature.startswith((b"II\x2a\x00", b"MM\x00\x2a"))
                 or signature[:4] == b"RIFF" and signature[8:12] == b"WEBP")
    if not supported:
        raise ValueError("Use JPEG, PNG, WebP or single-page TIFF")
    info = pyvips.Image.new_from_file(str(original), access="sequential", fail_on="error")
    pages = info.get("n-pages") if info.get_typeof("n-pages") else 1
    if pages != 1 or not 0 < info.width * info.height <= MAX_PIXELS:
        raise ValueError("Unsupported dimensions, animation or multiple pages")
    digest = file_hash(original)
    if output.exists():
        raise ValueError("Choose a new output directory for this processing attempt")
    output.parent.mkdir(parents=True, exist_ok=True)
    # Publish the manifest and every derivative together. Failed decodes leave no ready directory.
    with tempfile.TemporaryDirectory(prefix=".gallery-processing-", dir=output.parent) as temporary:
        staging = Path(temporary)
        derivatives = []
        for size in SIZES:
            image = pyvips.Image.thumbnail(str(original), size, height=size, size="down",
                                          fail_on="error", no_rotate=False)
            if image.get_typeof("icc-profile-data"):
                image = image.icc_transform("srgb", embedded=True)
            else:
                image = image.colourspace("srgb")
            if image.hasalpha():
                image = image.flatten(background=[255, 255, 255])
            filename = f"{size}." + ("webp" if image_format == "webp" else "jpg")
            destination = staging / filename
            if image_format == "webp":
                image.webpsave(str(destination), Q=82, strip=True)
            else:
                image.jpegsave(str(destination), Q=85, strip=True, optimize_coding=True, interlace=True)
            derivatives.append({"file": filename, "width": image.width, "height": image.height,
                                "bytes": destination.stat().st_size, "sha256": file_hash(destination),
                                "mime": "image/webp" if image_format == "webp" else "image/jpeg"})
        if file_hash(original) != digest:
            raise ValueError("Original changed during processing. Retry from an immutable source")
        manifest = {"recipe": RECIPE if image_format == "jpeg" else RECIPE+"-webp", "source_sha256": digest, "source_bytes": original.stat().st_size,
                    "libvips": ".".join(str(pyvips.version(i)) for i in range(3)),
                    "derivatives": derivatives}
        (staging / "manifest.json").write_text(json.dumps(manifest, indent=2), encoding="utf8")
        staging.rename(output)
    return manifest


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("original", type=Path)
    parser.add_argument("output", type=Path)
    parser.add_argument("--format", choices=["jpeg", "webp"], default="jpeg")
    args = parser.parse_args()
    print(json.dumps(process(args.original, args.output, args.format), indent=2))


if __name__ == "__main__":
    main()
