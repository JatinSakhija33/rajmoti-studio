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

import {recoveryId,planRecovery,sameDriveAccount,expiration,retentionReport} from "../functions/_lib/event-recovery.js";
test("file restart recovery skips archived content and reuses pending IDs",()=>{
 const a="a".repeat(64),b="b".repeat(64),c="c".repeat(64);
 const plan=planRecovery([a,b,b,c],[{id:"old-ready",sha256:a,status:"ready"},{id:"old-pending",sha256:b,status:"pending"}]);
 assert.equal(plan[0].skip,true);assert.equal(plan[1].id,"old-pending");assert.equal(plan[1].skip,false);assert.equal(plan[2].skip,true);
 assert.equal(plan[3].id,recoveryId(c));assert.match(plan[3].id,/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/);
 assert.throws(()=>recoveryId("bad"));
});
test("Drive reconnect rejects account substitutions and legacy display names",()=>{
 assert.equal(sameDriveAccount({permissionId:"a"},{permissionId:"b"}),false);
 assert.equal(sameDriveAccount({permissionId:"a"},{permissionId:"a"}),true);
 assert.equal(sameDriveAccount({name:"Studio"},{permissionId:"a",displayName:"Studio"}),false);
 assert.equal(sameDriveAccount({name:"owner@example.test"},{permissionId:"a",emailAddress:"OWNER@example.test"}),true);
});
test("configurable expiry and non-destructive storage review",()=>{
 const now=Date.parse("2026-12-03T00:00:00Z");assert.equal(expiration(1,now),"2026-12-04T00:00:00.000Z");assert.throws(()=>expiration(91,now));
 const assets=[{status:"ready",bytes:100,checksumVerified:true},{status:"ready",bytes:200,checksumVerified:false},{status:"pending",bytes:300}];
 const r=retentionReport({published:true,expiresAt:"2026-12-02T00:00:00Z"},assets,now);
 assert.equal(r.originalDeliveryBytes,300);assert.equal(r.reviewBytes,100);assert.equal(r.automaticDeletion,false);
 assert.equal(retentionReport({published:false},assets,now).reviewBytes,0);
});

import {zipStream,validateZip,crcUpdate} from "../functions/_lib/event-zip.js";
test("bounded streaming ZIP stores accurate names, bytes and checksums",async()=>{
 const bytes=new TextEncoder().encode("123456789");
 const photos=[{id:"a",name:"../photo.jpg",bytes:bytes.length},{id:"b",name:"photo.jpg",bytes:bytes.length}];
 assert.throws(()=>validateZip(Array(21).fill(photos[0])));
 assert.throws(()=>validateZip([{bytes:101*1024*1024}]));
 const stream=zipStream(photos,async()=>({size:bytes.length,body:new Response(bytes).body}));
 const zip=new Uint8Array(await new Response(stream).arrayBuffer()),d=new DataView(zip.buffer);
 assert.equal(d.getUint32(0,true),0x04034b50);assert.equal(d.getUint32(zip.length-22,true),0x06054b50);
 assert.equal(d.getUint16(zip.length-12,true),2);
 const central=d.getUint32(zip.length-6,true);assert.equal(d.getUint32(central,true),0x02014b50);
 assert.equal(d.getUint32(central+16,true),0xcbf43926);
 assert.equal((crcUpdate(0xffffffff,bytes)^0xffffffff)>>>0,0xcbf43926);
 const filename=new TextDecoder().decode(zip.slice(30,30+d.getUint16(26,true)));assert.equal(filename.includes("/"),false);
});
test("ZIP stream fails closed if an authorised object disappears",async()=>{
 const stream=zipStream([{name:"photo.jpg",bytes:1}],async()=>null);
 await assert.rejects(()=>new Response(stream).arrayBuffer());
});

test("guest ZIP endpoint rejects unauthorised and foreign asset IDs",async()=>{
 const id=crypto.randomUUID(),asset=crypto.randomUUID(),foreign=crypto.randomUUID(),data=new Uint8Array([1,2,3]);
 const env={EVENT_GALLERY_SECRET:"test-secret".repeat(4),STUDIO_PRIVATE_FILES:{async get(key){
  if(key.endsWith("/collections/"+id+".json"))return {json:async()=>collection};
  if(key.endsWith("/delivery/"+id+"/"+asset+"/original"))return {body:new Response(data).body,size:data.length};
  throw Error("Unexpected storage access");
 }}};
 const collection={id,name:"Test",published:true,expiresAt:new Date(Date.now()+3600000).toISOString(),codeHash:await signature(env,"gallery-code",id+".test"),photos:[{id:asset,name:"photo.jpg",mime:"image/jpeg",bytes:data.length}]};
 const ticket="rajmoti_gallery="+await session(env,collection),url="https://example.test/event-gallery/"+id;
 const req=(query,cookie)=>onRequest({request:new Request(url+query,{headers:cookie?{Cookie:cookie}:{}}),env,params:{id}});
 assert.equal((await req("?zip="+asset)).status,403);
 assert.equal((await req("?zip="+foreign,ticket)).status,404);
 assert.equal((await req("?zip="+asset+"&zip="+asset,ticket)).status,400);
 const response=await req("?zip="+asset,ticket);assert.equal(response.status,200);assert.equal(response.headers.get("Content-Type"),"application/zip");
 const bytes=new Uint8Array(await response.arrayBuffer());assert.equal(new DataView(bytes.buffer).getUint32(0,true),0x04034b50);
 collection.published=false;
 assert.equal((await req("?zip="+asset,ticket)).status,404);
});
