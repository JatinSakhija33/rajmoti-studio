"""Local video metadata and sampled scene-change candidates using installed FFmpeg.
No automatic artistic highlight claims. Never overwrites original files.
"""
import argparse
import json
import re
from pathlib import Path
import shutil
import subprocess
def inspect(path,seconds=120):
    ffprobe=shutil.which("ffprobe");ffmpeg=shutil.which("ffmpeg")
    if not ffprobe or not ffmpeg:raise RuntimeError("Install a trusted FFmpeg build with ffprobe first")
    if not 1<=seconds<=300:raise ValueError("Sample duration must be 1–300 seconds")
    meta=subprocess.run([ffprobe,"-v","error","-protocol_whitelist","file,pipe","-show_entries","format=duration:stream=index,codec_type,codec_name,width,height,r_frame_rate","-of","json",str(path)],capture_output=True,check=True,timeout=30)
    result=json.loads(meta.stdout)
    # Downsample to 2 frames per second; candidates only, first bounded segment.
    proc=subprocess.run([ffmpeg,"-nostdin","-hide_banner","-loglevel","info","-protocol_whitelist","file,pipe","-threads","2","-t",str(seconds),"-i",str(path),"-an","-vf","fps=2,scale=320:-2,select='gt(scene,0.3)',showinfo","-f","null","-"],capture_output=True,check=True,timeout=300)
    stamps=sorted(set(float(s) for s in re.findall(rb"pts_time:([0-9]+(?:\.[0-9]+)?)",proc.stderr)))
    return {"metadata":result,"sampleLimitSeconds":seconds,"sceneCandidates":stamps,"reviewRequired":True,"method":"ffmpeg-sampled-scene-v1"}
def main():
    p=argparse.ArgumentParser(description=__doc__);p.add_argument("--folder",required=True,type=Path);p.add_argument("--video",required=True);p.add_argument("--output",required=True,type=Path);p.add_argument("--seconds",type=int,default=120);a=p.parse_args()
    root=a.folder.resolve(strict=True);path=(root/a.video).resolve(strict=True);out=a.output.resolve()
    if root==Path(root.anchor) or not path.is_relative_to(root) or not path.is_file() or path.suffix.lower() not in (".mp4",".mov",".mkv",".avi",".mxf") or out.is_relative_to(root) or out.suffix.lower()!=".json":raise ValueError("Use approved event video and new report outside originals")
    if out.exists():raise ValueError("Choose a new report filename")
    data=inspect(path,a.seconds);out.parent.mkdir(parents=True,exist_ok=True)
    with out.open("x",encoding="utf-8") as f:json.dump(data,f,indent=2)
if __name__=="__main__":main()
