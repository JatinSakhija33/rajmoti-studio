"""Explicit pinned checkpoint download; no remote model code; local-only inference."""
import argparse
import hashlib
import json
import os
from pathlib import Path
from PIL import Image

REGISTRY=json.loads(Path(__file__).with_name("model-registry.json").read_text(encoding="utf-8"))
def checksum(path):
    h=hashlib.sha256()
    with path.open("rb") as f:
        for block in iter(lambda:f.read(1024*1024),b""):h.update(block)
    return h.hexdigest()
def model_path(download=False):
    from huggingface_hub import snapshot_download
    p=Path(snapshot_download(repo_id=REGISTRY["id"],revision=REGISTRY["revision"],allow_patterns=REGISTRY["files"],local_files_only=not download,token=False))
    if not all((p/f).is_file() for f in REGISTRY["files"]):raise RuntimeError("Incomplete model")
    if checksum(p/REGISTRY["weights"])!=REGISTRY["sha256"]:raise RuntimeError("Model SHA-256 mismatch")
    return p
class Encoder:
    def __init__(self):
        import torch
        from transformers import AutoModel,AutoProcessor
        self.torch=torch
        torch.set_num_threads(2)
        p=model_path()
        self.processor=AutoProcessor.from_pretrained(p,local_files_only=True,trust_remote_code=False)
        self.model=AutoModel.from_pretrained(p,local_files_only=True,trust_remote_code=False,use_safetensors=True).to("cpu").eval()
    def features(self,inputs,method):
        torch=self.torch
        with torch.inference_mode():
            v=getattr(self.model,method)(**inputs)
            if not isinstance(v,torch.Tensor):v=v.pooler_output
            return torch.nn.functional.normalize(v.float(),dim=-1).cpu().numpy()
    def image(self,image):
        return self.features(self.processor(images=image,return_tensors="pt"),"get_image_features")[0]
    def text(self,texts):
        return self.features(self.processor(text=texts,padding="max_length",truncation=True,return_tensors="pt"),"get_text_features")
def main():
    p=argparse.ArgumentParser(description=__doc__);p.add_argument("--download",action="store_true");p.add_argument("--smoke",action="store_true");args=p.parse_args()
    model_path(args.download);print("Pinned weights SHA-256 verified")
    if args.smoke:
        import numpy as np
        e=Encoder();a=e.image(Image.new("RGB",(224,224),"red"));b=e.text(["a red background","a blue background"])
        if b.shape!=(2,a.size) or not np.isfinite(a).all() or not np.isfinite(b).all():raise RuntimeError("Invalid model output")
        print("Real CPU model smoke passed; dimension",a.size,"(not an accuracy benchmark)")
if __name__=="__main__":main()
