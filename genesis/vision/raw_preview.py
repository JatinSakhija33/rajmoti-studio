"""Extract embedded JPEG previews from camera RAW containers without full Bayer demosaicing."""

from __future__ import annotations

import io
from PIL import Image

RAW_EXTENSIONS = {".cr2", ".cr3", ".nef", ".arw", ".dng", ".raf", ".orf", ".rw2"}
MAX_RAW_BYTES = 80 * 1024 * 1024


def extract_embedded_jpeg(raw_bytes: bytes) -> tuple[bytes, dict]:
    """Scan bounded RAW container bytes for the largest valid embedded JPEG preview.

    Avoids external native dependencies (dcraw/libraw) while supporting Canon, Nikon,
    Sony, Fuji, and DNG embedded JFIF/Exif previews in milliseconds.
    """
    if not 0 < len(raw_bytes) <= MAX_RAW_BYTES:
        raise ValueError("RAW payload outside supported byte limits")

    candidates: list[tuple[int, int, int, bytes]] = []
    pos = 0
    total = len(raw_bytes)

    while pos < total:
        soi = raw_bytes.find(b"\xff\xd8\xff", pos)
        if soi == -1:
            break
        eoi = raw_bytes.find(b"\xff\xd9", soi + 3)
        if eoi == -1:
            pos = soi + 3
            continue
        end = eoi + 2
        if end - soi >= 8192:
            segment = raw_bytes[soi:end]
            try:
                with Image.open(io.BytesIO(segment)) as img:
                    if img.format == "JPEG" and img.width >= 320 and img.height >= 240:
                        candidates.append((img.width * img.height, img.width, img.height, segment))
            except Exception:
                pass
        pos = end

    if not candidates:
        raise ValueError("No valid embedded JPEG preview found in RAW file")

    candidates.sort(key=lambda item: (item[0], len(item[3])), reverse=True)
    _, width, height, best = candidates[0]
    return best, {"width": width, "height": height, "bytes": len(best), "source": "embedded_jpeg"}
