"""One bounded Pillow decode for local quality, safe metadata and a private preview."""
import hashlib
import io
import os
from pathlib import Path
import re
import warnings
from PIL import Image, ImageOps, __version__ as PILLOW_VERSION
from quality import MAX_BYTES, MAX_PIXELS, VERSION, analyze_image

RECIPE = "genesis-media-v1"
PREVIEW_RECIPE = "genesis-preview-jpeg-480-v1"
PREVIEW_MAX_BYTES = 300 * 1024
ALLOWED_FORMATS = {"JPEG", "PNG", "WEBP"}
DATETIME = re.compile(r"^\d{4}:\d{2}:\d{2} \d{2}:\d{2}:\d{2}$")


def image_metadata(source):
    if getattr(source, "n_frames", 1) != 1:
        raise ValueError("Unsupported image format or animation")
    # PNG.getexif loads the full raster when EXIF is absent. Read only header metadata.
    return checked_metadata(source.format, source.width, source.height, Image.Image.getexif(source))


def checked_metadata(fmt, width, height, exif):
    if fmt not in ALLOWED_FORMATS or width * height > MAX_PIXELS or min(width, height) < 3:
        raise ValueError("Unsupported original dimensions")
    metadata = {"format": fmt, "width": width, "height": height, "orientation": int(exif.get(274, 1))}
    if not 1 <= metadata["orientation"] <= 8:
        raise ValueError("Unsupported EXIF orientation")
    captured = exif.get(36867)
    if isinstance(captured, str) and DATETIME.fullmatch(captured):
        metadata["exifDatetimeOriginal"] = captured
    return metadata


def process_bytes(data, preview_path, expected_sha256=None, *, max_decode_pixels=None):
    if not 0 < len(data) <= MAX_BYTES:
        raise ValueError("Unsupported original size")
    digest = hashlib.sha256(data).hexdigest()
    if expected_sha256 is not None and digest != expected_sha256:
        raise ValueError("Original checksum changed")
    preview_path = Path(preview_path)
    if preview_path.exists():
        raise ValueError("Preview output already exists")
    with warnings.catch_warnings():
        warnings.simplefilter("error", Image.DecompressionBombWarning)
        with Image.open(io.BytesIO(data)) as source:
            metadata = image_metadata(source)
            source.draft("RGB", (1024, 1024))
            if max_decode_pixels is not None and source.width * source.height > max_decode_pixels:
                raise ValueError("Reduced decode exceeds memory budget")
            oriented = ImageOps.exif_transpose(source).convert("RGB")
            metrics = analyze_image(oriented)
            oriented.thumbnail((480, 480), Image.Resampling.LANCZOS)
            output = io.BytesIO()
            # Pillow can preserve an input JPEG comment from Image.info even after RGB conversion.
            oriented.info.clear()
            oriented.save(output, format="JPEG", quality=82, optimize=True)
            preview = output.getvalue()
            if len(preview) > PREVIEW_MAX_BYTES:
                raise ValueError("Processed preview exceeds the supported budget")
            preview_path.parent.mkdir(parents=True, exist_ok=True)
            descriptor = os.open(preview_path, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
            with os.fdopen(descriptor, "wb") as destination:
                destination.write(preview)
            return {"schemaVersion": RECIPE, "recipe": RECIPE, "metricsSchema": VERSION, "sha256": digest, "metrics": metrics, "metadata": metadata, "preview": {"recipe": PREVIEW_RECIPE, "sha256": hashlib.sha256(preview).hexdigest(), "bytes": len(preview), "width": oriented.width, "height": oriented.height, "mime": "image/jpeg"}, "modelVersions": {"quality": VERSION, "decoder": "Pillow-" + PILLOW_VERSION, "pretrainedModels": []}}
