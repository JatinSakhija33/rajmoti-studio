"""Create a fresh, synthetic event in batches accepted by the admin folder picker."""
import argparse
import hashlib
import json
import random
from pathlib import Path

from PIL import Image, ImageDraw

parser = argparse.ArgumentParser()
parser.add_argument("count", type=int, choices=[50, 500, 2000, 5000])
parser.add_argument("directory", type=Path)
parser.add_argument("--pages-budget", type=int, required=True,
                    help="Remaining daily requests after reserving normal website traffic")
args = parser.parse_args()
# One original chunk per synthetic JPEG, one preview and 3 upload API calls.
# Allow 3 processing calls, 2 spare calls per photo plus guest activity.
budget = 10 * args.count + 500
if args.pages_budget < budget:
    parser.error(f"Reserve at least {budget} Pages calls for this rung before generating it")
args.directory.mkdir(parents=True, exist_ok=False)
manifest = []
rng = random.Random(args.count)
for i in range(args.count):
    folder = args.directory / f"batch-{1 + i // 200:02}"
    folder.mkdir(exist_ok=True)
    source = Image.frombytes("RGB", (96, 64), rng.randbytes(96 * 64 * 3))
    image = source.resize((960, 640), Image.Resampling.BILINEAR)
    ImageDraw.Draw(image).text((20, 20), f"GENESIS TEST {args.count} / {i+1}", font_size=40)
    path = folder / f"genesis-{args.count}-{i+1:04}.jpg"
    image.save(path, quality=84)
    manifest.append(hashlib.sha256(path.read_bytes()).hexdigest())
if len(set(manifest)) != args.count:
    raise SystemExit("Duplicate synthetic bytes")
(args.directory / "manifest.json").write_text(json.dumps(sorted(manifest)))
print(f"Prepared {args.count} synthetic JPEGs in {(args.count + 199) // 200} batches")
