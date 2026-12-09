import hashlib
from pathlib import Path
import tempfile
import unittest
from PIL import Image

from derivatives import process, SIZES


class DerivativeTests(unittest.TestCase):
    def test_private_derivatives_are_oriented_stripped_and_original_unchanged(self):
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary)
            original = root / "original.jpg"
            exif = Image.Exif()
            exif[274] = 6
            exif[315] = "Synthetic identifying metadata"
            Image.new("RGB", (800, 400), "coral").save(original, exif=exif)
            before = hashlib.sha256(original.read_bytes()).hexdigest()
            result = process(original, root / "processed")
            self.assertEqual(result["source_sha256"], before)
            self.assertEqual(hashlib.sha256(original.read_bytes()).hexdigest(), before)
            self.assertEqual(len(result["derivatives"]), 4)
            for size in SIZES:
                with Image.open(root / "processed" / f"{size}.jpg") as image:
                    self.assertGreater(image.height, image.width)
                    self.assertLessEqual(max(image.size), min(size, 800))
                    self.assertEqual(len(image.getexif()), 0)
                    self.assertEqual(image.mode, "RGB")
            with self.assertRaises(ValueError):
                process(original, root / "processed")

    def test_rejects_animation_and_invalid_files(self):
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary)
            invalid = root / "bad.jpg"
            invalid.write_bytes(b"<svg onload='alert(1)'/>")
            with self.assertRaises(ValueError):
                process(invalid, root / "bad-output")
            animated = root / "animated.webp"
            Image.new("RGB", (10, 10), "red").save(animated, save_all=True,
                append_images=[Image.new("RGB", (10, 10), "blue")], duration=100)
            with self.assertRaises(ValueError):
                process(animated, root / "animation-output")
            self.assertFalse((root / "animation-output").exists())

    def test_rejects_pixel_bomb_before_thumbnail_processing(self):
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary)
            original = root / "large.png"
            Image.new("RGB", (7000, 6000), "white").save(original)
            with self.assertRaises(ValueError):
                process(original, root / "large-output")


class WebPDerivativeTests(unittest.TestCase):
    def test_webp_derivatives_are_processed_and_metadata_free(self):
        with tempfile.TemporaryDirectory() as temporary:
            root=Path(temporary)
            original=root/'source.jpg'
            exif=Image.Exif();exif[315]='Synthetic metadata'
            Image.new('RGB',(800,400),'coral').save(original,exif=exif)
            result=process(original,root/'webp',image_format='webp')
            self.assertTrue(result['recipe'].endswith('-webp'))
            for size in SIZES:
                with Image.open(root/'webp'/f'{size}.webp') as image:
                    self.assertEqual(image.format,'WEBP')
                    self.assertEqual(len(image.getexif()),0)
