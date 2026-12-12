import io
import time
import unittest

from PIL import Image

import culling
import raw_preview


def _jpeg(w: int, h: int, color=(140, 110, 90)) -> bytes:
    img = Image.new("RGB", (w, h), color=color)
    buf = io.BytesIO()
    img.save(buf, format="JPEG", quality=85)
    return buf.getvalue()


class RawAndCullingTests(unittest.TestCase):
    def test_extracts_largest_embedded_jpeg_from_synthetic_raw(self):
        thumb = _jpeg(160, 120)
        preview = _jpeg(1600, 1066)
        # Simulate RAW header + small IFD thumb + padding + full embedded JPEG preview
        synthetic_raw = b"II*\x00\x08\x00\x00\x00" + thumb + (b"\x00" * 4096) + preview + b"\x00\x00"

        started = time.perf_counter()
        extracted, info = raw_preview.extract_embedded_jpeg(synthetic_raw)
        elapsed_ms = (time.perf_counter() - started) * 1000

        self.assertEqual(extracted, preview)
        self.assertEqual(info["width"], 1600)
        self.assertEqual(info["height"], 1066)
        self.assertLess(elapsed_ms, 500.0)

    def test_burst_grouping_and_non_destructive_culling(self):
        assets = [
            {
                "assetId": "a1",
                "filename": "IMG_0001.CR2",
                "metadata": {"exifDatetimeOriginal": "2026:12:12 10:00:01"},
                "metrics": {
                    "dhash": "00000000000000ff",
                    "laplacian": 45.0,
                    "regional": 40.0,
                    "tenengrad": 35.0,
                    "contrast": 30.0,
                    "shadow": 0.05,
                    "highlight": 0.02,
                },
            },
            {
                "assetId": "a2",
                "filename": "IMG_0002.CR2",
                "metadata": {"exifDatetimeOriginal": "2026:12:12 10:00:02"},
                "metrics": {
                    "dhash": "00000000000000fe",  # 1-bit difference -> same burst
                    "laplacian": 110.0,
                    "regional": 120.0,
                    "tenengrad": 95.0,
                    "contrast": 42.0,
                    "shadow": 0.01,
                    "highlight": 0.01,
                },
            },
            {
                "assetId": "a3",
                "filename": "IMG_0003.CR2",
                "metadata": {"exifDatetimeOriginal": "2026:12:12 10:00:03"},
                "metrics": {
                    "dhash": "00000000000000fc",  # 2-bit difference -> same burst, blurry
                    "laplacian": 12.0,
                    "regional": 10.0,
                    "tenengrad": 11.0,
                    "contrast": 15.0,
                    "shadow": 0.1,
                    "highlight": 0.1,
                },
            },
        ]

        culled = culling.group_and_cull(assets)
        self.assertEqual(len(culled), 3)
        by_id = {c["assetId"]: c for c in culled}
        # All 3 grouped in one burst, ranked a2 (pick/5) > a1 (alternate/3) > a3 (review_blur/1)
        self.assertEqual(by_id["a2"]["burstGroupId"], by_id["a1"]["burstGroupId"])
        self.assertEqual(by_id["a2"]["recommendation"], "pick")
        self.assertEqual(by_id["a2"]["xmpRating"], 5)
        self.assertEqual(by_id["a1"]["recommendation"], "alternate")
        self.assertEqual(by_id["a1"]["xmpRating"], 3)
        self.assertEqual(by_id["a3"]["recommendation"], "review_blur")
        self.assertEqual(by_id["a3"]["xmpRating"], 1)


if __name__ == "__main__":
    unittest.main()
