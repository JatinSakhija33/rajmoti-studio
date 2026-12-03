"""One explicit collection; outbound HTTPS only; no admin credentials or photo uploads."""
import argparse
import getpass
import json
from pathlib import Path
import tempfile
import time
import urllib.request
import urllib.error
from run_manifest import run,UUID

ENDPOINT="https://rajmotistudio.in/api/owner/event-vision"
class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self,*args,**kwargs):
        raise RuntimeError("Unexpected API redirect")
opener=urllib.request.build_opener(NoRedirect())

def call(collection,token,body=None):
    if not UUID.fullmatch(collection):raise ValueError("Invalid collection ID")
    if len(token)!=43 or not all(c.isascii() and (c.isalnum() or c in "_-") for c in token):raise ValueError("Invalid worker code")
    req=urllib.request.Request(ENDPOINT+"?collection="+collection,data=json.dumps(body,separators=(",",":")).encode() if body else None,headers={"X-Genesis-Worker":token,"Content-Type":"application/json","Accept":"application/json"})
    for attempt in range(4):
        try:
            with opener.open(req,timeout=45) as response:
                data=response.read(256001)
                if len(data)>256000:raise RuntimeError("Response too large")
                return json.loads(data)
        except urllib.error.HTTPError as e:
            if e.code not in (409,429,502,503,504) or attempt==3:raise RuntimeError("API rejected request (HTTP "+str(e.code)+")") from None
        except (urllib.error.URLError,TimeoutError):
            if attempt==3:raise RuntimeError("Network unavailable; rerun with same cache") from None
        time.sleep(2**attempt)

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--collection",required=True)
    parser.add_argument("--folder",required=True,type=Path)
    parser.add_argument("--cache",required=True,type=Path)
    args=parser.parse_args()
    token=getpass.getpass("Worker code (not displayed): ").strip()
    manifest=call(args.collection,token)
    if manifest.get("collectionId")!=args.collection:raise RuntimeError("Collection mismatch")
    if not manifest.get("assets"):print("No ready assets");return
    with tempfile.TemporaryDirectory(prefix="genesis-vision-") as tmp:
        report=Path(tmp)/"report.json"
        stats=run(manifest,args.folder,args.cache,report)
        results=json.loads(report.read_text(encoding="utf-8"))["results"]
        for i in range(0,len(results),10):
            call(args.collection,token,{"version":manifest["version"],"collectionId":args.collection,"results":results[i:i+10]})
            print("Synced",min(i+10,len(results)),"/",len(results),flush=True)
        print(json.dumps(stats,indent=2))
if __name__=="__main__":main()
