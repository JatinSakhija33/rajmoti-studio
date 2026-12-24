"""Verification of the temporary, official upstream Pillow security-fix pin."""
import json
from importlib.metadata import distribution
import subprocess
import sys
import unittest

from PIL import features

SOURCE_COMMIT = "f1d7ae17507a9131ee5f7599dd045a6ef4d40e08"


class PillowSecurityTests(unittest.TestCase):
    def test_verified_upstream_source_and_codecs(self):
        installed = distribution("Pillow")
        self.assertEqual(installed.version, "13.1.0.dev0")
        direct_url = json.loads(installed.read_text("direct_url.json") or "{}")
        self.assertEqual(direct_url.get("url"), "https://github.com/python-pillow/Pillow.git")
        self.assertEqual(direct_url.get("vcs_info", {}).get("commit_id"), SOURCE_COMMIT)
        for codec in ("jpg", "zlib", "webp", "libtiff"):
            self.assertTrue(features.check(codec), f"Missing Pillow codec: {codec}")

    def test_upstream_integer_math_regression(self):
        # A synthetic, in-memory pixel reproduces the upstream arithmetic boundary case.
        # Isolate in a subprocess so an unpatched library cannot crash the test runner.
        source = '''
from PIL import Image, ImageMath
a = Image.new("I", (1, 1), -(2 ** 31))
b = Image.new("I", (1, 1), -1)
assert ImageMath.lambda_eval(lambda args: args["a"] / args["b"], a=a, b=b).getpixel((0, 0)) == -(2 ** 31)
assert ImageMath.lambda_eval(lambda args: args["a"] % args["b"], a=a, b=b).getpixel((0, 0)) == 0
'''
        result = subprocess.run([sys.executable, "-c", source], capture_output=True, text=True, timeout=20)
        self.assertEqual(result.returncode, 0, result.stderr)
