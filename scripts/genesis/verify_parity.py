"""Compare the local synthetic WASM zero-input embedding with pinned CPU inference."""

import argparse
import json
from pathlib import Path
import sys

from offline import deny_network

deny_network()
sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "genesis" / "vision"))
import numpy as np
from face_pipeline import FaceEngine

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("--models", type=Path, required=True)
parser.add_argument(
    "--report", type=Path, default=Path("security-results/genesis-browser/report.json")
)
args = parser.parse_args()
report = json.loads(args.report.read_text())
if report.get("classification") != "REAL_BROWSER_WASM_SYNTHETIC_INPUT":
    raise ValueError("Only the explicit synthetic laboratory report is accepted")
engine = FaceEngine(args.models, local_evaluation=True)
cpu = engine.embed(np.full((1, 3, 112, 112), -1, dtype=np.float32))
wasm = np.asarray(
    next(
        row["embedding"]
        for row in report["results"]
        if row.get("check") == "warm-inference"
    ),
    dtype=np.float32,
)
if wasm.shape != (512,) or not np.isfinite(wasm).all():
    raise ValueError("Invalid synthetic WASM result")
cosine = float(cpu @ wasm / (np.linalg.norm(cpu) * np.linalg.norm(wasm)))
maximum = float(np.max(np.abs(cpu - wasm)))
if cosine < 0.99999 or maximum > 1e-4:
    raise ValueError("CPU and WASM preprocessing/runtime outputs diverged")
report["cpu_wasm_parity"] = {
    "cosine": cosine,
    "max_absolute_difference": maximum,
    "input": "synthetic zero RGB crop",
}
args.report.write_text(json.dumps(report, indent=2) + "\n")
print(json.dumps(report["cpu_wasm_parity"]))
