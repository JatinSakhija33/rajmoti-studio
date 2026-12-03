import test from "node:test";
import assert from "node:assert/strict";
import {parseProject,projectChange,projectPage} from "../functions/_lib/event-projects-v2.js";
import {deliveryConfigured,configured,signature,checkSession,session} from "../functions/_lib/event-galleries.js";
import {onRequest} from "../functions/event-gallery/[id].js";
test("event validation rejects impossible dates and limits",()=>{
 assert.equal(parseProject({name:" Wedding ",event_date:"2026-12-03"}).name,"Wedding");
 assert.throws(()=>parseProject({name:"A",event_date:"2026-02-30"}));
 assert.throws(()=>parseProject({name:"A",customer_id:"not-an-id"}));
 assert.throws(()=>projectPage(new URLSearchParams("limit=101")));
 assert.throws(()=>projectPage(new URLSearchParams("before=bad")));
});
test("archive and restore preserve lifecycle; no edit on archived project",()=>{
 assert.deepEqual(projectChange({lifecycle:"production"},{action:"archive"}),{lifecycle:"archived",previous_lifecycle:"production"});
 assert.deepEqual(projectChange({lifecycle:"archived",previous_lifecycle:"production"},{action:"restore"}),{lifecycle:"production",previous_lifecycle:null});
 assert.throws(()=>projectChange({lifecycle:"archived"},{action:"edit",name:"Other"}));
 assert.throws(()=>projectChange({lifecycle:"draft"},{action:"transition",lifecycle:"delivered"}));
 assert.deepEqual(projectChange({lifecycle:"draft"},{action:"edit",notes:"Test",version:999}),{notes:"Test"});
});
test("existing private gallery remains available without Drive OAuth credentials",async()=>{
 const id=crypto.randomUUID(),asset=crypto.randomUUID(),code="test-code";
 const env={EVENT_GALLERY_SECRET:"test-secret".repeat(4),STUDIO_PRIVATE_FILES:{async get(key){
 if(key.endsWith("/collections/"+id+".json"))return {json:async()=>collection};
 if(key.endsWith("/delivery/"+id+"/"+asset+"/original"))return {body:new Uint8Array([1,2,3]),size:3};
 return null;
 }}};
 const collection={id,name:"Test",published:true,expiresAt:new Date(Date.now()+3600000).toISOString(),codeHash:await signature(env,"gallery-code",id+"."+code),photos:[{id:asset,name:"test.jpg",mime:"image/jpeg"}]};
 assert.equal(deliveryConfigured(env),true);assert.equal(configured(env),false);
 const url="https://example.test/event-gallery/"+id+"?photo="+asset;
 assert.equal((await onRequest({request:new Request(url),env,params:{id}})).status,403);
 const cookie="rajmoti_gallery="+await session(env,collection);
 const r=await onRequest({request:new Request(url,{headers:{Cookie:cookie}}),env,params:{id}});
 assert.equal(r.status,200);assert.deepEqual(Array.from(new Uint8Array(await r.arrayBuffer())),[1,2,3]);
 collection.published=false;
 assert.equal((await onRequest({request:new Request(url,{headers:{Cookie:cookie}}),env,params:{id}})).status,404);
});

import {onRequestGet as v2get} from "../functions/api/owner/event-projects-v2.js";
test("new API disabled by default and requires bearer when enabled",async()=>{
 const request=new Request("https://example.test/api/owner/event-projects-v2");
 assert.equal((await v2get({request,env:{}})).status,503);
 assert.equal((await v2get({request,env:{EVENT_ENGINE_V2_ENABLED:"true"}})).status,401);
});
