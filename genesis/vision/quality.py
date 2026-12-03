"""Versioned CPU-only, non-destructive photography metrics. No pretrained models."""
import hashlib
import io
import math
import warnings
import numpy as np
from PIL import Image, ImageOps

VERSION = "genesis-quality-v1"
MAX_BYTES = 10 * 1024 * 1024
MAX_PIXELS = 40_000_000
Image.MAX_IMAGE_PIXELS = MAX_PIXELS

def analyze(data: bytes) -> dict:
    if not 0 < len(data) <= MAX_BYTES:
        raise ValueError("Unsupported file size")
    with warnings.catch_warnings():
        warnings.simplefilter("error", Image.DecompressionBombWarning)
        with Image.open(io.BytesIO(data)) as source:
            if source.format not in ("JPEG", "PNG", "WEBP") or getattr(source, "n_frames", 1) != 1:
                raise ValueError("Unsupported image format")
            if source.width * source.height > MAX_PIXELS or min(source.size) < 3:
                raise ValueError("Unsupported image dimensions")
            source.draft("RGB", (1024, 1024))
            image = ImageOps.exif_transpose(source).convert("RGB")
            image.thumbnail((512, 512), Image.Resampling.LANCZOS)
            if min(image.size) < 3:
                raise ValueError("Image aspect ratio is too extreme for analysis")
            gray = np.asarray(image.convert("L"), dtype=np.float32)
            lap = gray[:-2,1:-1]+gray[2:,1:-1]+gray[1:-1,:-2]+gray[1:-1,2:]-4*gray[1:-1,1:-1]
            # Generic region maximum, not a subject detector or learned sharpness score.
            h,w=gray.shape
            regions=np.array_split(lap,3,axis=0)
            regional=[float(np.var(tile)) for row in regions for tile in np.array_split(row,3,axis=1) if tile.size>=9]
            gx=np.diff(gray,axis=1); gy=np.diff(gray,axis=0)
            texture=float(np.std(gray))
            p=np.percentile(gray,[5,50,95])
            tiny=np.asarray(image.convert("L").resize((9,8),Image.Resampling.LANCZOS),dtype=np.int16)
            bits=(tiny[:,1:]>tiny[:,:-1]).ravel()
            dhash=format(sum(int(bit) << (63-i) for i,bit in enumerate(bits)),"016x")
            result={
                "laplacian":round(float(np.var(lap)),4),
                "regional":round(max(regional,default=float(np.var(lap))),4),
                "tenengrad":round(float(np.mean(gx*gx)+np.mean(gy*gy)),4),
                "texture":round(texture,4),
                "shadow":round(float(np.mean(gray<=5)),6),
                "highlight":round(float(np.mean(gray>=250)),6),
                "median":round(float(p[1]),4),
                "contrast":round(float(p[2]-p[0]),4),
                "dhash":dhash,
            }
            return result

def digest(data:bytes)->str:
    return hashlib.sha256(data).hexdigest()
