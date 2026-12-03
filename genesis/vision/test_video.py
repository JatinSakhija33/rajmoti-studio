import unittest
from pathlib import Path
import shutil
import subprocess
import tempfile
from video import inspect
@unittest.skipUnless(shutil.which("ffmpeg") and shutil.which("ffprobe"),"FFmpeg not installed")
class VideoTests(unittest.TestCase):
    def test_real_synthetic_scene(self):
        with tempfile.TemporaryDirectory() as tmp:
            path=Path(tmp)/"fixture.mp4"
            subprocess.run(["ffmpeg","-nostdin","-v","error","-f","lavfi","-i","color=c=black:s=160x120:d=2","-f","lavfi","-i","color=c=white:s=160x120:d=2","-filter_complex","[0:v][1:v]concat=n=2:v=1:a=0[v]","-map","[v]","-c:v","mpeg4",str(path)],check=True,timeout=30)
            old=path.read_bytes()
            result=inspect(path,5)
            self.assertAlmostEqual(float(result["metadata"]["format"]["duration"]),4,places=1)
            self.assertTrue(any(1.0<=x<=3.0 for x in result["sceneCandidates"]))
            self.assertEqual(path.read_bytes(),old)
