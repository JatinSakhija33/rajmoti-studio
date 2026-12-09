import io
import unittest
from PIL import Image
from sanitize import sanitize


class SanitizationTests(unittest.TestCase):
    def test_real_decode_reencode_removes_metadata_and_preserves_source(self):
        image = Image.new("RGB", (32, 24), "red")
        metadata = Image.Exif()
        metadata[270] = "SYNTHETIC-GPS-PRIVATE-METADATA"
        source = io.BytesIO()
        image.save(source, "JPEG", exif=metadata)
        original = source.getvalue()
        output = sanitize(original)
        self.assertEqual(source.getvalue(), original)
        self.assertNotIn(b"SYNTHETIC-GPS", output)
        with Image.open(io.BytesIO(output)) as result:
            result.load()
            self.assertEqual(result.size, (32, 24))
            self.assertEqual(dict(result.getexif()), {})

    def test_truncated_executable_svg_and_animated_inputs_fail(self):
        for data in [b"\xff\xd8\xff", b"MZexecutable", b"<svg onload='alert(1)'/>"]:
            with self.assertRaises((ValueError, OSError)):
                sanitize(data)
        frames = [Image.new("RGB", (8, 8), color) for color in ("red", "blue")]
        source = io.BytesIO()
        frames[0].save(source, "PNG", save_all=True, append_images=frames[1:])
        with self.assertRaises(ValueError):
            sanitize(source.getvalue())
