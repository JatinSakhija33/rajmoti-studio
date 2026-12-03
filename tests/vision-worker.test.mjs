import test from "node:test";
import assert from "node:assert/strict";
import {issueWorker,revokeWorker,workerAccess} from "../functions/_lib/vision-worker.js";
import {suggestions,highlightIds} from "../functions/_lib/vision-quality.js";
test("worker credentials are scoped, expiring, hashed and revocable",async()=>{
 const map=new Map(),env={EVENT_GALLERY_SECRET:"x".repeat(32),STUDIO_PRIVATE_FILES:{async get(k){const r=map.get(k);return r?{etag:r.etag,json:async()=>r.data}:null},async put(k,v,o){const old=map.get(k);if(o.onlyIf?.etagDoesNotMatch==="*"&&old||o.onlyIf?.etagMatches&&o.onlyIf.etagMatches!==old?.etag)return null;const r={data:JSON.parse(v),etag:crypto.randomUUID()};map.set(k,r);return r}}};
 const id=crypto.randomUUID(),other=crypto.randomUUID(),now=Date.now(),a=await issueWorker(env,id,now);
 assert.equal(JSON.stringify([...map.values()]).includes(a.token),false);
 await workerAccess(env,id,a.token,now);
 await assert.rejects(()=>workerAccess(env,other,a.token,now));
 await assert.rejects(()=>workerAccess(env,id,a.token,now+13*3600000));
 const b=await issueWorker(env,id,now);
 await assert.rejects(()=>workerAccess(env,id,a.token,now));
 await workerAccess(env,id,b.token,now);await revokeWorker(env,id);
 await assert.rejects(()=>workerAccess(env,id,b.token,now));
});
test("technical culling prefers sharp candidate and avoids low-texture grouping",()=>{
 const metrics={regional:1000,texture:30,shadow:.02,highlight:.02,dhash:"0000000000000000"};
 const rows=[{id:"a",sha256:"a",metrics},{id:"b",sha256:"b",metrics:{...metrics,regional:10}},{id:"c",sha256:"c",metrics:{...metrics,texture:2}}];
 const s=suggestions(rows);
 assert.equal(s[0].recommended,true);assert.equal(s[1].groupLeader,"a");assert.equal(s[2].groupSize,1);assert.ok(s[0].qualityScore>s[1].qualityScore);
});

test("highlight candidates prioritize picks, exclude rejected and diversify groups",()=>{
 const rows=[{id:"a",groupLeader:"a",qualityScore:99,decision:"reject"},{id:"b",groupLeader:"b",qualityScore:90},{id:"c",groupLeader:"b",qualityScore:20,decision:"pick"},{id:"d",groupLeader:"d",qualityScore:60}];
 assert.deepEqual(highlightIds(rows),["c","d"]);
});
