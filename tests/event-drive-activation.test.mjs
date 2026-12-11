import {readFileSync} from "node:fs";
import test from "node:test";
import assert from "node:assert/strict";
import * as g from "../functions/_lib/event-galleries.js";
import {onRequestGet as callback} from "../functions/api/event-drive-callback.js";
import {onRequestGet as overview,onRequestPost as owner} from "../functions/api/owner/event-galleries.js";
import {onRequest as gallery} from "../functions/event-gallery/[id].js";

function storage(){
 const records=new Map();
 return {records,
  async put(key,value,options){const old=records.get(key),cond=options?.onlyIf;if(cond?.etagDoesNotMatch==="*"&&old||cond?.etagMatches&&cond.etagMatches!==old?.etag)return null;const bytes=typeof value==="string"?new TextEncoder().encode(value):new Uint8Array(value);const saved={bytes:bytes.slice(),etag:crypto.randomUUID()};records.set(key,saved);return {etag:saved.etag};},
  async get(key){const r=records.get(key);return r?{etag:r.etag,size:r.bytes.length,body:new Response(r.bytes).body,json:async()=>JSON.parse(new TextDecoder().decode(r.bytes)),text:async()=>new TextDecoder().decode(r.bytes)}:null;},
  async list({prefix,limit=100}){const keys=[...records.keys()].filter(k=>k.startsWith(prefix));return {objects:keys.slice(0,limit).map(key=>({key})),truncated:false};},
  async delete(key){records.delete(key);}
 };
}
const environment=()=>({EVENT_GALLERY_SECRET:"synthetic-secret-".repeat(4),EVENT_DRIVE_CLIENT_ID:"synthetic-client-id",EVENT_DRIVE_CLIENT_SECRET:"synthetic-client-secret",STUDIO_PRIVATE_FILES:storage(),SUPABASE_URL:"https://auth.test",SUPABASE_PUBLISHABLE_KEY:"synthetic-public-key"});
function mock(t,handler){const previous=globalThis.fetch;globalThis.fetch=async(url,init={})=>{const href=String(url);if(href.startsWith("https://auth.test/auth/v1/user"))return Response.json({id:"owner",email:"rajmotistudio@gmail.com",email_confirmed_at:"2026-12-01T00:00:00Z"});if(href.startsWith("https://auth.test/rest/v1/user_roles"))return Response.json(init.headers.Authorization==="Bearer owner"?[{role:"admin"}]:[]);return handler(href,init);};t.after(()=>{globalThis.fetch=previous;});}
const rootInfo=id=>({id,mimeType:"application/vnd.google-apps.folder",trashed:false,capabilities:{canAddChildren:true}});
const post=(env,body)=>owner({env,request:new Request("https://example.test/api/owner/event-galleries",{method:"POST",headers:{Authorization:"Bearer owner",Origin:"https://example.test",...(body instanceof FormData?{}:{"Content-Type":"application/json"})},body:body instanceof FormData?body:JSON.stringify(body)})});

test("configuration names each missing component without returning confidential values",()=>{
 assert.deepEqual(g.configuration({}).missing,["EVENT_DRIVE_CLIENT_ID","EVENT_DRIVE_CLIENT_SECRET","STUDIO_PRIVATE_FILES","EVENT_GALLERY_SECRET (at least 32 characters)"]);
 const env=environment(),c=g.configuration(env);assert.equal(c.archiveReady,true);assert.equal(c.deliveryReady,true);
 const json=JSON.stringify(c);for(const key of ["EVENT_DRIVE_CLIENT_ID","EVENT_DRIVE_CLIENT_SECRET","EVENT_GALLERY_SECRET"])assert.equal(json.includes(env[key]),false);
 assert.equal(g.configuration({...env,EVENT_GALLERY_SECRET:"short"}).gallerySecretConfigured,false);
 assert.throws(()=>g.requireConfigured({}),/EVENT_DRIVE_CLIENT_ID/);
});

test("dedicated root lookup reuses exactly named app-authorised folder and rejects ambiguity",async t=>{
 let files=[{id:"dedicated-root",capabilities:{canAddChildren:true}}],created=0;
 mock(t,async(url,init)=>{assert.match(url,/googleapis\.com\/drive\/v3\/files\?/);if(init.method==="POST"){created++;return Response.json({id:"new-root"});}const q=new URL(url).searchParams.get("q");assert.equal(q,"name = 'Rajmoti-Memories-Testing' and mimeType = 'application/vnd.google-apps.folder' and 'root' in parents and trashed = false");return Response.json({files});});
 assert.equal(await g.archiveRoot("synthetic-access"),"dedicated-root");assert.equal(created,0);
 files=[...files,{id:"duplicate",capabilities:{canAddChildren:true}}];await assert.rejects(()=>g.archiveRoot("synthetic-access"),/Multiple dedicated/);assert.equal(created,0);
 files=[{id:"read-only",capabilities:{canAddChildren:false}}];await assert.rejects(()=>g.archiveRoot("synthetic-access"),/not writable/);assert.equal(created,0);
 files=[];assert.equal(await g.archiveRoot("synthetic-access"),"new-root");assert.equal(created,1);
});

test("normal reconnect reuses same account record and root, stores encrypted refresh, and rejects replay",async t=>{
 const env=environment(),id=crypto.randomUUID(),state=g.randomCode(),rootId="existing-root";
 await g.write(env,g.path("connections",id),{id,rootId,permissionId:"studio-account",name:"owner@example.test",connectedAt:"2026-12-01",refresh:await g.encrypt(env,"old-synthetic-refresh")});
 const stateKey=g.PREFIX+"oauth/"+state+".json";
 await g.write(env,stateKey,{origin:"https://example.test",expires:Date.now()+60000,target:null});
 mock(t,async(url,init)=>{if(url==="https://oauth2.googleapis.com/token"){assert.equal(init.body.get("grant_type"),"authorization_code");return Response.json({access_token:"synthetic-access",refresh_token:"new-synthetic-refresh"});}if(url.includes("/about?"))return Response.json({user:{permissionId:"studio-account",emailAddress:"owner@example.test"}});if(url.includes("/files/existing-root?"))return Response.json(rootInfo(rootId));throw Error("Unexpected request: "+url);});
 const request=new Request("https://example.test/api/event-drive-callback?code=synthetic-code&state="+state,{headers:{Cookie:"rajmoti_drive_state="+state}});
 const response=await callback({request,env});assert.equal(response.headers.get("Location"),"/admin/events?drive=connected");
 assert.equal((await g.required(env,g.PREFIX+"active-connection.json")).data.id,id);
 const saved=(await g.required(env,g.path("connections",id))).data;assert.equal(saved.rootId,rootId);assert.equal(await g.decrypt(env,saved.refresh),"new-synthetic-refresh");assert.equal(JSON.stringify(saved).includes("new-synthetic-refresh"),false);
 assert.equal((await g.records(env,g.PREFIX+"connections/")).length,1);
 assert.match((await callback({request,env})).headers.get("Location"),/drive=failed&reason=state/);
});

test("new connection recovers app-authorised archive root without creating another",async t=>{
 const env=environment(),state=g.randomCode();await g.write(env,g.PREFIX+"oauth/"+state+".json",{origin:"https://example.test",expires:Date.now()+60000});
 mock(t,async(url,init)=>{if(url==="https://oauth2.googleapis.com/token")return Response.json({access_token:"synthetic-access",refresh_token:"synthetic-refresh"});if(url.includes("/about?"))return Response.json({user:{permissionId:"studio-account",emailAddress:"owner@example.test"}});assert.notEqual(init.method,"POST");assert.ok(new URL(url).searchParams.get("q").includes("Rajmoti-Memories-Testing"));return Response.json({files:[{id:"recovered-root",capabilities:{canAddChildren:true}}]});});
 const response=await callback({env,request:new Request("https://example.test/api/event-drive-callback?code=test&state="+state,{headers:{Cookie:"rajmoti_drive_state="+state}})});assert.equal(response.headers.get("Location"),"/admin/events?drive=connected");
 const connection=(await g.records(env,g.PREFIX+"connections/"))[0];assert.equal(connection.rootId,"recovered-root");
});

test("owner diagnostics preserve stored collection access when OAuth is absent",async t=>{
 mock(t,()=>{throw Error("Unexpected external request");});const env=environment();delete env.EVENT_DRIVE_CLIENT_SECRET;
 const id=crypto.randomUUID();await g.write(env,g.path("collections",id),{id,name:"Stored collection",published:false});
 const request=new Request("https://example.test/api/owner/event-galleries",{headers:{Authorization:"Bearer owner"}});
 const result=await (await overview({env,request})).json();assert.equal(result.configured,false);assert.equal(result.configuration.deliveryReady,true);assert.equal(result.collections.length,1);assert.deepEqual(result.configuration.missing,["EVENT_DRIVE_CLIENT_SECRET"]);
 assert.equal((await overview({env,request:new Request(request,{headers:{Authorization:"Bearer guest"}})})).status,403);
});

test("connection test refreshes token, reads quota and checks private R2 without retaining probe data",async t=>{
 const env=environment(),id=crypto.randomUUID();await g.write(env,g.PREFIX+"active-connection.json",{id});await g.write(env,g.path("connections",id),{id,rootId:"archive-root",refresh:await g.encrypt(env,"synthetic-refresh")});
 let refreshed=false;
 mock(t,async(url,init)=>{if(url==="https://oauth2.googleapis.com/token"){assert.equal(init.body.get("grant_type"),"refresh_token");assert.equal(init.body.get("refresh_token"),"synthetic-refresh");refreshed=true;return Response.json({access_token:"synthetic-access"});}assert.equal(init.headers.Authorization,"Bearer synthetic-access");if(url.includes("/about?"))return Response.json({user:{emailAddress:"owner@example.test"},storageQuota:{usage:"0",limit:"15000000000"}});return Response.json(rootInfo("archive-root"));});
 const result=await (await post(env,{action:"test"})).json();assert.equal(refreshed,true);assert.equal(result.quota.usage,"0");assert.equal(result.health.privateR2Verified,true);assert.equal([...env.STUDIO_PRIVATE_FILES.records.keys()].some(k=>k.includes("/health/")),false);
 env.STUDIO_PRIVATE_FILES.put=async()=>{throw Error("Storage denied")};assert.equal((await post(env,{action:"test"})).status,500);
});

test("mocked upload and gallery lifecycle verifies originals, delivery, private access and revocation",async t=>{
 const env=environment(),connectionId=crypto.randomUUID(),driveId="synthetic-drive-file",bytes=new Uint8Array(readFileSync(new URL("./helpers/synthetic-photo.jpg",import.meta.url))),hash=await g.sha256(bytes);
 await g.write(env,g.PREFIX+"active-connection.json",{id:connectionId});await g.write(env,g.path("connections",connectionId),{id:connectionId,rootId:"archive-root",refresh:await g.encrypt(env,"synthetic-refresh")});
 let folder=0,archived=false;
 mock(t,async(url,init)=>{if(url==="https://oauth2.googleapis.com/token")return Response.json({access_token:"synthetic-access"});if(url.includes("generateIds"))return Response.json({ids:[driveId]});if(url.includes("/files/"+driveId))return new Response(null,{status:404});if(url.includes("upload/drive/v3")){const body=new Uint8Array(await init.body.arrayBuffer());assert.ok(body.some((_,i)=>bytes.every((b,j)=>body[i+j]===b)));archived=true;return Response.json({id:driveId,size:String(bytes.length),sha256Checksum:hash,parents:["folder-2"],trashed:false});}if(init.method==="POST"){folder++;return Response.json({id:"folder-"+folder});}throw Error("Unexpected request "+url);});
 const event=await (await post(env,{action:"create",name:"Synthetic integration test"})).json();assert.ok(event.id);
 const collection=await (await post(env,{action:"collection",eventId:event.id,name:"Synthetic approved images"})).json();const assetId=crypto.randomUUID(),form=new FormData();form.set("collectionId",collection.id);form.set("assetId",assetId);form.set("photo",new Blob([bytes],{type:"image/jpeg"}),"synthetic.jpg");form.set("preview",new Blob([bytes],{type:"image/jpeg"}),"preview.jpg");
 const upload=await post(env,form);assert.equal(upload.status,201);assert.equal((await upload.json()).checksumVerified,true);assert.equal(archived,true);
 assert.deepEqual(env.STUDIO_PRIVATE_FILES.records.get(g.deliveryKey(collection.id,assetId,"original")).bytes,bytes);assert.ok(env.STUDIO_PRIVATE_FILES.records.has(g.deliveryKey(collection.id,assetId,"preview")));
 const invitation=await (await post(env,{action:"publish",collectionId:collection.id,approved:true})).json();assert.match(invitation.code,/^[A-Za-z0-9_-]{22}$/);assert.equal(invitation.url.includes(invitation.code),false);
 const get=(suffix="",cookie)=>gallery({env,params:{id:collection.id},request:new Request(invitation.url+suffix,{headers:cookie?{Cookie:cookie}:{}})});
 assert.equal((await get("?photo="+assetId)).status,403);
 const login=code=>gallery({env,params:{id:collection.id},request:new Request(invitation.url,{method:"POST",headers:{Origin:"https://example.test"},body:new URLSearchParams({code})})});
 assert.equal((await login(g.randomCode())).status,403);const accepted=await login(invitation.code);assert.equal(accepted.status,303);const cookie=accepted.headers.get("Set-Cookie").split(";")[0];
 assert.match(await (await get("",cookie)).text(),/Download original/);assert.equal((await get("?photo="+crypto.randomUUID(),cookie)).status,404);
 const download=await get("?photo="+assetId,cookie);assert.equal(await g.sha256(await download.arrayBuffer()),hash);
 await post(env,{action:"revoke",collectionId:collection.id});assert.equal((await get("?photo="+assetId,cookie)).status,404);assert.equal(archived,true);assert.ok(env.STUDIO_PRIVATE_FILES.records.has(g.assetKey(collection.id,assetId)));
});
