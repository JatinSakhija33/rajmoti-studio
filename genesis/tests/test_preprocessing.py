from pathlib import Path
import subprocess
import sys
import unittest
import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "vision"))
from face_pipeline import aligned_tensor


class PreprocessingTests(unittest.TestCase):
    def test_gradient_alignment_matches_browser_recipe(self):
        root = Path(__file__).resolve().parents[2]
        script = """
import {alignedTensor} from './src/lib/genesis/preprocess.js';
const rgb=Uint8Array.from({length:160*160*3},(_,i)=>(i*17+Math.floor(i/31))%256);
const tensor=alignedTensor(rgb,160,160,[[45,53],[110,55],[80,88],[55,120],[105,119]]);
process.stdout.write(Buffer.from(tensor.buffer));
"""
        result = subprocess.run(
            ["node", "--input-type=module", "-e", script],
            cwd=root,
            capture_output=True,
            check=True,
            timeout=30,
        )
        wasm_recipe = np.frombuffer(result.stdout, dtype="<f4")
        index = np.arange(160 * 160 * 3)
        rgb = ((index * 17 + index // 31) % 256).astype(np.uint8).reshape(160, 160, 3)
        cpu = aligned_tensor(
            rgb, [[45, 53], [110, 55], [80, 88], [55, 120], [105, 119]]
        )
        np.testing.assert_allclose(cpu.ravel(), wasm_recipe, rtol=0, atol=1e-7)
