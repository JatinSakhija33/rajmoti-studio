"""Experimental local semantic search, only for explicit manifest-matched images.
Never use this for identity search. Results are local, not public gallery authorization.
"""
import argparse
import json
import os
from pathlib import Path
import sqlite3
import numpy as np
from PIL import Image,ImageOps
from quality import digest,MAX_BYTES,MAX_PIXELS,VERSION
from run_manifest import UUID,HASH,EXTS
from model_setup import Encoder,REGISTRY

MODEL=REGISTRY["id"]+"@"+REGISTRY["revision"]
LABELS=["Haldi ceremony yellow floral decoration","Mehendi ceremony henna decoration","Garba dance celebration","Wedding mandap and rituals","Wedding reception stage","Floral decorations","Food and banquet","Outdoor garden portrait","Newborn studio props","Other scene"]
def rank(vectors,query):
    q=np.asarray(query,dtype=np.float32)
    matrix=np.asarray(vectors,dtype=np.float32)
    if q.ndim!=1 or matrix.ndim!=2 or matrix.shape[1]!=q.size or not np.isfinite(q).all() or not np.isfinite(matrix).all():raise ValueError("Invalid embeddings")
    return np.argsort(-(matrix@q))
def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("--manifest",required=True,type=Path);p.add_argument("--folder",required=True,type=Path);p.add_argument("--cache",required=True,type=Path)
    p.add_argument("--query");p.add_argument("--reference",type=Path);p.add_argument("--ceremonies",action="store_true");args=p.parse_args()
    if sum((bool(args.query),bool(args.reference),args.ceremonies))!=1:raise ValueError("Choose one search mode")
    root=args.folder.resolve(strict=True);cache=args.cache.resolve()
    if not root.is_dir() or root==Path(root.anchor) or cache.is_relative_to(root):raise ValueError("Use explicit event folder and separate cache")
    if args.manifest.stat().st_size>256000:raise ValueError("Manifest too large")
    manifest=json.loads(args.manifest.read_text(encoding="utf-8"));assets=manifest.get("assets",[])
    if manifest.get("version")!=VERSION or not UUID.fullmatch(manifest.get("collectionId","")) or not 1<=len(assets)<=200:raise ValueError("Invalid manifest")
    wanted={}
    for a in assets:
        if not UUID.fullmatch(a.get("id","")) or not HASH.fullmatch(a.get("sha256","")):raise ValueError("Invalid asset")
        wanted.setdefault(a["sha256"],[]).append(a)
    cache.parent.mkdir(parents=True,exist_ok=True);encoder=Encoder();found={}
    with sqlite3.connect(cache) as db:
        db.execute("create table if not exists semantic_cache (hash text,model text,vector blob,primary key(hash,model))")
        for folder,dirs,files in os.walk(root,followlinks=False):
            dirs[:]=[d for d in dirs if not (Path(folder)/d).is_symlink() and not getattr(Path(folder)/d,"is_junction",lambda:False)()]
            for name in files:
                f=Path(folder)/name
                if f.suffix.lower() not in EXTS or f.is_symlink() or not f.resolve().is_relative_to(root) or not f.is_file() or not 0<f.stat().st_size<=MAX_BYTES:continue
                with f.open("rb") as stream:data=stream.read(MAX_BYTES+1)
                if len(data)>MAX_BYTES:continue
                sha=digest(data)
                if sha not in wanted or sha in found:continue
                cached=db.execute("select vector from semantic_cache where hash=? and model=?",(sha,MODEL)).fetchone()
                if cached:v=np.frombuffer(cached[0],dtype="<f4")
                else:
                    import io
                    with Image.open(io.BytesIO(data)) as im:
                        if im.format not in ("JPEG","PNG","WEBP") or im.width*im.height>MAX_PIXELS or getattr(im,"n_frames",1)!=1:continue
                        im.draft("RGB",(1024,1024));img=ImageOps.exif_transpose(im).convert("RGB");img.thumbnail((1024,1024))
                    v=encoder.image(img).astype("<f4")
                    db.execute("insert into semantic_cache values(?,?,?)",(sha,MODEL,v.tobytes()));db.commit()
                found[sha]=v
            if len(found)==len(wanted):break
    if not found:raise RuntimeError("No matching originals")
    keys=list(found);matrix=np.stack([found[k] for k in keys])
    if args.ceremonies:
        label_vectors=encoder.text(LABELS);scores=matrix@label_vectors.T
        print(json.dumps([{"assetIds":[a["id"] for a in wanted[k]],"candidate":LABELS[int(np.argmax(s))],"score":float(np.max(s)),"reviewRequired":True} for k,s in zip(keys,scores)],indent=2));return
    if args.reference:
        if not args.reference.is_file() or not 0<args.reference.stat().st_size<=MAX_BYTES:raise ValueError("Reference size unsupported")
        with Image.open(args.reference) as im:
            if im.format not in ("JPEG","PNG","WEBP") or im.width*im.height>MAX_PIXELS or getattr(im,"n_frames",1)!=1:raise ValueError("Reference format or size unsupported")
            im.draft("RGB",(1024,1024));img=ImageOps.exif_transpose(im).convert("RGB");img.thumbnail((1024,1024))
        q=encoder.image(img)
    else:q=encoder.text([args.query[:300]])[0]
    order=rank(matrix,q)
    print(json.dumps([{"assetIds":[a["id"] for a in wanted[keys[i]]],"similarity":float(matrix[i]@q)} for i in order[:20]],indent=2))
if __name__=="__main__":main()
