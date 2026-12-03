"""Experimental global adjustment learning from photographer-verified XMP pairs.
No JPEG-to-XMP inference, no original or sidecar modifications.
"""
import argparse
import json
from pathlib import Path
import re
import xml.etree.ElementTree as ET
import numpy as np
from quality import analyze,MAX_BYTES

CRS="{http://ns.adobe.com/camera-raw-settings/1.0/}"
PARAMS={"Exposure2012":(-5,5),"Contrast2012":(-100,100),"Highlights2012":(-100,100),"Shadows2012":(-100,100),"Whites2012":(-100,100),"Blacks2012":(-100,100),"Vibrance":(-100,100),"Saturation":(-100,100)}
FEATURES=["regional","texture","shadow","highlight","median","contrast"]
def vector(metrics):
    return np.array([np.log1p(metrics["regional"]),metrics["texture"]/255,metrics["shadow"],metrics["highlight"],metrics["median"]/255,metrics["contrast"]/255],dtype=float)
def read_xmp(path):
    if path.stat().st_size>1024*1024:raise ValueError("XMP too large")
    root=ET.fromstring(path.read_bytes())
    values={}
    for element in root.iter():
        for name,(lo,hi) in PARAMS.items():
            val=element.attrib.get(CRS+name)
            if val is None and element.tag==CRS+name:val=element.text
            if val is not None:
                x=float(val)
                if not np.isfinite(x) or not lo<=x<=hi:raise ValueError("Invalid XMP parameter")
                if name in values and values[name]!=x:raise ValueError("Ambiguous XMP metadata")
                values[name]=x
    if set(values)!=set(PARAMS):raise ValueError("Require all supported global adjustments explicitly present")
    return [values[n] for n in PARAMS]
def checked(root,relative):
    if not isinstance(relative,str) or Path(relative).is_absolute():raise ValueError("Use relative paths")
    p=(root/relative).resolve(strict=True)
    if not p.is_relative_to(root) or not p.is_file():raise ValueError("File outside authorised folder")
    return p
def metrics_file(path):
    with path.open("rb") as f:data=f.read(MAX_BYTES+1)
    return analyze(data)
def fit(x,y,xt,yt):
    # Ridge regression over standardised features. No third-party model pickle.
    mean=x.mean(axis=0);scale=x.std(axis=0);scale[scale<1e-6]=1
    def design(a):return np.column_stack([np.ones(len(a)),(a-mean)/scale])
    X=design(x);reg=np.eye(X.shape[1]);reg[0,0]=0
    weights=np.linalg.solve(X.T@X+reg,X.T@y)
    pred=design(xt)@weights
    baseline=np.tile(y.mean(axis=0),(len(xt),1))
    return {"mean":mean.tolist(),"scale":scale.tolist(),"weights":weights.tolist(),"heldoutMAE":np.mean(abs(pred-yt),axis=0).tolist(),"baselineMAE":np.mean(abs(baseline-yt),axis=0).tolist()}
def write_new(path,root,data):
    p=path.resolve()
    if p.is_relative_to(root) or p.suffix.lower()!=".json":raise ValueError("Write a new JSON outside originals")
    p.parent.mkdir(parents=True,exist_ok=True)
    with p.open("x",encoding="utf-8") as f:json.dump(data,f,indent=2,allow_nan=False)
def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("--folder",required=True,type=Path);p.add_argument("--output",required=True,type=Path)
    sub=p.add_subparsers(dest="mode",required=True)
    train=sub.add_parser("train");train.add_argument("--pairs",required=True,type=Path);train.add_argument("--holdout-event",required=True)
    predict=sub.add_parser("predict");predict.add_argument("--profile",required=True,type=Path);predict.add_argument("--image",required=True)
    a=p.parse_args();root=a.folder.resolve(strict=True)
    if not root.is_dir() or root==Path(root.anchor):raise ValueError("Choose explicit authorised dataset folder")
    if a.mode=="train":
        if a.pairs.stat().st_size>2_000_000:raise ValueError("Pair list too large")
        pairs=json.loads(a.pairs.read_text(encoding="utf-8"));train_x=[];train_y=[];test_x=[];test_y=[];seen=set()
        if not isinstance(pairs,list) or len(pairs)>5000:raise ValueError("Invalid pair list")
        for row in pairs:
            if row.get("approved") is not True or row.get("type")!="global" or not row.get("event"):raise ValueError("Only approved global edit pairs")
            path=checked(root,row["original"]);xmp=checked(root,row["xmp"])
            if xmp.suffix.lower()!=".xmp" or path in seen:raise ValueError("Invalid or duplicate pair")
            seen.add(path);x=vector(metrics_file(path));y=read_xmp(xmp)
            if row["event"]==a.holdout_event:test_x.append(x);test_y.append(y)
            else:train_x.append(x);train_y.append(y)
        if len(train_x)<30 or len(test_x)<10 or len({r["event"] for r in pairs if r["event"]!=a.holdout_event})<2:raise ValueError("Need >=30 training pairs across >=2 events and >=10 held-out pairs")
        profile=fit(*map(np.asarray,[train_x,train_y,test_x,test_y]))
        profile.update({"version":"global-ridge-v1","parameters":list(PARAMS),"trainCount":len(train_x),"holdoutCount":len(test_x),"reviewRequired":True})
        write_new(a.output,root,profile)
    else:
        if a.profile.stat().st_size>100000:raise ValueError("Profile too large")
        m=json.loads(a.profile.read_text(encoding="utf-8"))
        if m.get("version")!="global-ridge-v1" or m.get("parameters")!=list(PARAMS):raise ValueError("Unsupported profile")
        x=vector(metrics_file(checked(root,a.image)));scale=np.asarray(m["scale"]);mean=np.asarray(m["mean"]);w=np.asarray(m["weights"])
        if mean.shape!=(6,) or scale.shape!=(6,) or w.shape!=(7,len(PARAMS)) or not np.all(scale>0) or not np.isfinite(w).all() or not np.isfinite(mean).all():raise ValueError("Invalid profile")
        y=np.r_[1,(x-mean)/scale]@w
        if not np.isfinite(y).all():raise ValueError("Invalid prediction")
        write_new(a.output,root,{"reviewRequired":True,"version":m["version"],"adjustments":{n:round(float(np.clip(v,*PARAMS[n])),2) for n,v in zip(PARAMS,y)}})
if __name__=="__main__":main()
