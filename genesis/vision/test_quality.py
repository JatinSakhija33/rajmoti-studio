import io
import json
from pathlib import Path
import tempfile
import unittest
import uuid
from PIL import Image,ImageDraw,ImageFilter
from quality import analyze,digest,VERSION
from run_manifest import run

def image_bytes(image):
    b=io.BytesIO();image.save(b,format="PNG");return b.getvalue()

class QualityTests(unittest.TestCase):
    def test_sharpness_and_exposure(self):
        im=Image.new("RGB",(512,512),"gray");draw=ImageDraw.Draw(im)
        for x in range(0,512,24):draw.rectangle((x,0,x+7,511),fill="white")
        a=analyze(image_bytes(im));b=analyze(image_bytes(im.filter(ImageFilter.GaussianBlur(5))))
        self.assertGreater(a["laplacian"],b["laplacian"])
        self.assertGreater(analyze(image_bytes(Image.new("RGB",(64,64),"black")))["shadow"],.99)
        self.assertGreater(analyze(image_bytes(Image.new("RGB",(64,64),"white")))["highlight"],.99)
        with self.assertRaises(OSError):analyze(b"not an image")
    def test_manifest_cache_and_original_preservation(self):
        with tempfile.TemporaryDirectory() as tmp:
            p=Path(tmp);root=p/"event";root.mkdir()
            data=image_bytes(Image.new("RGB",(128,128),"red"));sha=digest(data)
            (root/"source.png").write_bytes(data);(root/"copy.png").write_bytes(data)
            (root/"unrelated.png").write_bytes(image_bytes(Image.new("RGB",(128,128),"blue")))
            manifest={"version":VERSION,"collectionId":str(uuid.uuid4()),"assets":[{"id":str(uuid.uuid4()),"sha256":sha,"bytes":len(data)}]}
            a=run(manifest,root,p/"cache.sqlite",p/"report.json")
            b=run(manifest,root,p/"cache.sqlite",p/"report2.json")
            self.assertEqual(a["processed"],1);self.assertEqual(b["cacheHits"],1)
            self.assertEqual((root/"source.png").read_bytes(),data)
            report=json.loads((p/"report.json").read_text())
            self.assertEqual(report["results"][0]["sha256"],sha)
            self.assertNotIn("source.png",json.dumps(report))
            with self.assertRaises(ValueError):run(manifest,root,p/"cache.sqlite",root/"source.png")
if __name__=="__main__":unittest.main()
