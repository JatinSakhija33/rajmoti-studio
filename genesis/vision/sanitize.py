"""CPU-local decoding and metadata-free derivatives, preserving camera originals."""
import argparse
import io
from pathlib import Path
import warnings
from PIL import Image, ImageOps

MAX_BYTES = 20 * 1024 * 1024
MAX_PIXELS = 40_000_000


def sanitize(data: bytes) -> bytes:
    if not 0 < len(data) <= MAX_BYTES:
        raise ValueError("Unsupported file size")
    with warnings.catch_warnings():
        warnings.simplefilter("error", Image.DecompressionBombWarning)
        with Image.open(io.BytesIO(data)) as source:
            if source.format not in ("JPEG", "PNG", "WEBP", "TIFF"):
                raise ValueError("Unsupported image format")
            if getattr(source, "n_frames", 1) != 1:
                raise ValueError("Animated and multipage images require review")
            if not 0 < source.width * source.height <= MAX_PIXELS:
                raise ValueError("Unsupported dimensions")
            source.load()
            oriented = ImageOps.exif_transpose(source)
            rgba = oriented.convert("RGBA")
            image = Image.new("RGB", rgba.size, "white")
            image.paste(rgba, mask=rgba.getchannel("A"))
            image.thumbnail((1600, 1600), Image.Resampling.LANCZOS)
            output = io.BytesIO()
            image.save(output, format="JPEG", quality=85, optimize=True)
            return output.getvalue()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("original", type=Path)
    parser.add_argument("derivative", type=Path)
    args = parser.parse_args()
    if args.original.resolve() == args.derivative.resolve():
        parser.error("Choose a separate derivative path")
    if args.original.stat().st_size > MAX_BYTES:
        parser.error("Original exceeds the supported size")
    output = sanitize(args.original.read_bytes())
    with args.derivative.open("xb") as destination:
        destination.write(output)


if __name__ == "__main__":
    main()
