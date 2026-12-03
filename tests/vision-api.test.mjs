import test from "node:test";
import assert from "node:assert/strict";
import {onRequestGet,onRequestPost} from "../functions/api/owner/event-vision.js";
import {path,assetKey,deliveryKey} from "../functions/_lib/event-galleries.js";

test("owner-only report import, preview and persisted decisions",async t=>{
 const collectionId=crypto.randomUUID(),id=crypto.randomUUID(),sha256="a".repeat(64);
 const metrics={dhash:"0".repeat(16),laplacian:10,regional:15,tenengrad:20,texture:30,shadow:.1,highlight:.2,median:120,contrast:80};
 const records=new Map();
 const put=(key,data)=>records.set(key,{data,etag:crypto.randomUUID()});
 put(path("collections",collectionId),{id:collectionId});
 put(assetKey(collectionId,id),{id,status:"ready",sha256,bytes:100});
 const originalFetch=globalThis.fetch;
 t.after(()=>{globalThis.fetch=originalFetch;});
 globalThis.fetch=async (url,options)=>{
  if(!String(url).startsWith("https://test.invalid/"))throw Error("Unexpected fetch");
  if(String(url).includes("/auth/v1/user"))return Response.json({id:"owner"});
  if(String(url).includes("/rest/v1/user_roles"))return Response.json(options.headers.Authorization==="Bearer admin"?[{role:"admin"}]:[]);
  throw Error("Unexpected auth route");
 };
 const env={SUPABASE_URL:"https://test.invalid",SUPABASE_PUBLISHABLE_KEY:"test",EVENT_GALLERY_SECRET:"test-secret".repeat(4),STUDIO_PRIVATE_FILES:{
  async list({prefix,limit}){return {objects:[...records.keys()].filter(k=>k.startsWith(prefix)).slice(0,limit).map(key=>({key})),truncated:false};},
  async get(key){if(key===deliveryKey(collectionId,id,"preview"))return {body:new Uint8Array([255,216,255]),size:3};const r=records.get(key);return r?{etag:r.etag,json:async()=>structuredClone(r.data)}:null;},
  async put(key,value,options){const old=records.get(key),cond=options?.onlyIf;if(cond?.etagDoesNotMatch==="*"&&old||cond?.etagMatches&&cond.etagMatches!==old?.etag)return null;put(key,JSON.parse(value));return {etag:records.get(key).etag};}
 }};
 const url="https://example.test/api/owner/event-vision?collection="+collectionId;
 const get=(suffix="",token="admin")=>onRequestGet({request:new Request(url+suffix,{headers:{Authorization:"Bearer "+token}}),env});
 const post=(body,token="admin")=>onRequestPost({request:new Request(url,{method:"POST",headers:{Authorization:"Bearer "+token,Origin:"https://example.test","Content-Type":"application/json"},body:JSON.stringify(body)}),env});
 const payload={version:"genesis-quality-v1",collectionId,results:[{id,sha256,metrics}]};
 assert.equal((await get("","guest")).status,403);
 assert.equal((await post(payload,"guest")).status,403);
 assert.equal((await post({...payload,results:[{id,sha256:"b".repeat(64),metrics}]})).status,409);
 assert.equal((await post(payload)).status,200);
 assert.equal((await post({action:"decision",collectionId,id,decision:"pick"})).status,200);
 assert.equal((await post(payload)).status,200);
 const data=await (await get()).json();assert.equal(data.results.length,1);assert.equal(data.results[0].decision,"pick");
 assert.equal((await get("&preview="+id,"guest")).status,403);
 assert.equal((await get("&preview="+crypto.randomUUID())).status,404);
 assert.equal((await get("&preview="+id)).headers.get("Content-Type"),"image/jpeg");
 const issued=await (await post({action:"issue_worker",collectionId})).json();
 assert.ok(issued.token);
 const manifest=await (await onRequestGet({request:new Request(url,{headers:{"X-Genesis-Worker":issued.token}}),env})).json();
 assert.deepEqual(manifest.assets,[{id,sha256,bytes:100}]);
 assert.equal(manifest.results,undefined);
 const workerPost=body=>onRequestPost({request:new Request(url,{method:"POST",headers:{"X-Genesis-Worker":issued.token,"Content-Type":"application/json"},body:JSON.stringify(body)}),env});
 assert.equal((await workerPost({action:"decision",collectionId,id,decision:"reject"})).status,403);
 assert.equal((await workerPost({...payload,collectionId:crypto.randomUUID()})).status,401);
 assert.equal((await workerPost(payload)).status,200);
 const privatePreview=await onRequestGet({request:new Request(url+"&preview="+id,{headers:{"X-Genesis-Worker":issued.token}}),env});
 assert.equal(privatePreview.status,403);
 assert.equal((await post({action:"revoke_worker",collectionId})).status,200);
 assert.equal((await workerPost(payload)).status,401);
});
