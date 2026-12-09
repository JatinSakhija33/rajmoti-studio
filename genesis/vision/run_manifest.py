"""Explicit folder + exported event manifest. Cache metrics, not images or local paths."""
from contextlib import closing
import argparse
import json
import os
from pathlib import Path
import re
import sqlite3
import sys
import time
import uuid
from quality import analyze,digest,VERSION,MAX_BYTES

HASH=re.compile(r"^[0-9a-f]{64}$")
UUID=re.compile(r"^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$")
EXTS={".jpg",".jpeg",".png",".webp"}

def run(manifest,root,cache,output):
    root=Path(root).resolve(strict=True); cache=Path(cache).resolve(); output=Path(output).resolve()
    if not root.is_dir() or root==Path(root.anchor):
        raise ValueError("Select one explicit event directory, not a drive root")
    if cache.is_relative_to(root) or output.is_relative_to(root) or cache==output or output.suffix.lower()!=".json":
        raise ValueError("Cache and report must be separate from the original event directory")
    if output.exists():
        raise ValueError("Report already exists; choose a new output filename")
    collection=manifest.get("collectionId","")
    assets=manifest.get("assets")
    if manifest.get("version")!=VERSION or not UUID.fullmatch(collection) or not isinstance(assets,list) or not 1<=len(assets)<=200:
        raise ValueError("Invalid pilot event manifest")
    wanted={}
    ids=set()
    for a in assets:
        if not UUID.fullmatch(a.get("id","")) or not HASH.fullmatch(a.get("sha256","")) or a["id"] in ids or type(a.get("bytes")) is not int or not 0<a["bytes"]<=MAX_BYTES:
            raise ValueError("Invalid asset record")
        ids.add(a["id"]);wanted.setdefault(a["sha256"],[]).append(a)
    results=[]; matched=set(); scanned=0; errors=0; hits=0
    t=time.perf_counter()
    cache.parent.mkdir(parents=True,exist_ok=True)
    with closing(sqlite3.connect(cache)) as db, db:
        db.execute("create table if not exists quality_cache (hash text, version text, result text not null, primary key(hash,version))")
        for folder,dirs,files in os.walk(root,followlinks=False):
            dirs[:]=[d for d in dirs if not (Path(folder)/d).is_symlink() and not getattr(Path(folder)/d,"is_junction",lambda:False)()]
            for name in files:
                if len(matched)==len(wanted):break
                p=Path(folder)/name
                if p.suffix.lower() not in EXTS or p.is_symlink():continue
                try:
                    if not p.resolve().is_relative_to(root) or not p.is_file() or not 0<p.stat().st_size<=MAX_BYTES:continue
                    with p.open("rb") as f:data=f.read(MAX_BYTES+1)
                    if len(data)>MAX_BYTES:continue
                    scanned+=1; sha=digest(data)
                    if sha not in wanted or sha in matched:continue
                    if any(a["bytes"]!=len(data) for a in wanted[sha]):raise ValueError("Size mismatch")
                    row=db.execute("select result from quality_cache where hash=? and version=?",(sha,VERSION)).fetchone()
                    if row:metrics=json.loads(row[0]);hits+=1
                    else:
                        metrics=analyze(data)
                        db.execute("insert into quality_cache values(?,?,?)",(sha,VERSION,json.dumps(metrics,allow_nan=False)))
                        db.commit()
                    for a in wanted[sha]:results.append({"id":a["id"],"sha256":sha,"metrics":metrics})
                    matched.add(sha)
                except (OSError,ValueError,DecompressionBombError,DecompressionBombWarning,RuntimeError):
                    errors+=1
            if len(matched)==len(wanted):break
    report={"version":VERSION,"collectionId":collection,"results":results}
    output.parent.mkdir(parents=True,exist_ok=True)
    with output.open("x",encoding="utf-8") as f:json.dump(report,f,allow_nan=False,separators=(",",":"))
    return {"expected":len(assets),"processed":len(results),"unmatched":len(assets)-len(results),"scanned":scanned,"errors":errors,"cacheHits":hits,"seconds":round(time.perf_counter()-t,3)}

from PIL.Image import DecompressionBombError,DecompressionBombWarning
def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("--manifest",required=True,type=Path);p.add_argument("--folder",required=True,type=Path)
    p.add_argument("--cache",required=True,type=Path);p.add_argument("--output",required=True,type=Path)
    a=p.parse_args()
    if a.manifest.stat().st_size>256000:raise ValueError("Manifest too large")
    print(json.dumps(run(json.loads(a.manifest.read_text(encoding="utf-8")),a.folder,a.cache,a.output),indent=2))

if __name__=="__main__":main()
