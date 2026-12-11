import {prepareJpegPreview} from "../../_lib/image-preview.js";
import { requireOwner, assertOrigin, json, failure, readLimitedJson, readLimitedFormData } from "../../_lib/security.js";
import * as g from "../../_lib/event-galleries.js";
import {expiration,retentionReport} from "../../_lib/event-recovery.js";
const activeKey=g.PREFIX+"active-connection.json";
const collectionPath=id=>g.path("collections",id);
const eventPath=id=>g.path("events",id);
const handle=error=>failure(error?.status?error.message:"Event gallery operation failed. Check configuration and retry.",error?.status||500);
export async function onRequestGet({request,env}){
 try{
  await requireOwner(request,env);
  const configuration=g.configuration(env);
  if(!configuration.deliveryReady)return json({configured:false,configuration,connection:null,events:[],collections:[]});
  const active=await g.read(env,activeKey);
  const connection=active?await g.read(env,g.path("connections",active.data.id)):null;
  const id=new URL(request.url).searchParams.get("collection");
  if(id){
   const c=(await g.required(env,collectionPath(id))).data;
   const assets=await g.records(env,g.assetPrefix(c.id),g.MAX_COLLECTION+1);
   return json({collection:g.safeCollection(c),assets:assets.map(a=>({id:a.id,name:a.name,bytes:a.bytes,status:a.status,checksumVerified:a.checksumVerified===true,sha256:a.sha256}))});
  }
  const [events,collections]=await Promise.all([g.records(env,g.PREFIX+"events/"),g.records(env,g.PREFIX+"collections/")]);
  return json({configured:configuration.archiveReady,configuration,connection:connection?{name:connection.data.name,connectedAt:connection.data.connectedAt}:null,events:events.map(e=>({id:e.id,name:e.name,date:e.date,createdAt:e.createdAt})),collections:collections.map(g.safeCollection)});
 }catch(e){return handle(e);}
}
export async function onRequestPost({request,env}){
 try{
  await requireOwner(request,env);assertOrigin(request);
  if(env.EVENT_PILOT_WRITES_DISABLED==="true")return failure("The pilot catalogue is read-only after migration. Use the event workspace.",409);
  g.requireConfigured(env);
  if(Number(request.headers.get("Content-Length")||0)>g.MAX_PHOTO+g.MAX_PREVIEW+200000)return failure("Upload exceeds pilot limit",413);
  if(request.headers.get("Content-Type")?.startsWith("multipart/form-data"))return await upload(request,env);
  const body=await readLimitedJson(request,5000);
  const origin=new URL(request.url).origin;
  if(body.action==="storage_review"){
   const c=(await g.required(env,collectionPath(body.collectionId))).data;
   const assets=await g.records(env,g.assetPrefix(c.id),g.MAX_COLLECTION+1);
   return json(retentionReport(c,assets));
  }
  if(body.action==="connect"||body.action==="reconnect"){
   const state=g.randomCode();
   const target=body.action==="reconnect"?(await g.required(env,activeKey)).data.id:null;
   await g.write(env,g.PREFIX+"oauth/"+state+".json",{expires:Date.now()+600000,origin,target},null);
   const url=new URL("https://accounts.google.com/o/oauth2/v2/auth");
   url.search=new URLSearchParams({client_id:env.EVENT_DRIVE_CLIENT_ID,redirect_uri:g.callbackUrl(origin),response_type:"code",scope:g.SCOPE,access_type:"offline",prompt:"consent",state}).toString();
   return Response.json({url:url.href},{headers:{...g.privateHeaders,"Set-Cookie":"rajmoti_drive_state="+state+"; Path=/api/event-drive-callback; HttpOnly; Secure; SameSite=Lax; Max-Age=600"}});
  }
  if(body.action==="test"){
   const active=(await g.required(env,activeKey)).data;
   const token=await g.accessToken(env,active.id);
   const about=await g.drive(token,"https://www.googleapis.com/drive/v3/about?fields=user(displayName,emailAddress),storageQuota(limit,usage)");
   const connection=(await g.required(env,g.path("connections",active.id))).data;
   await g.verifyArchiveRoot(token,connection.rootId);
   await g.verifyPrivateStorage(env);
   return json({name:about.user?.emailAddress||about.user?.displayName||"Google Drive",quota:about.storageQuota||null,health:{accountAuthorized:true,privateR2Verified:true,archiveWritable:true,checkedAt:new Date().toISOString()}});
  }
  if(body.action==="create"){
   const active=(await g.required(env,activeKey)).data;
   const connection=(await g.required(env,g.path("connections",active.id))).data;
   const name=g.label(body.name),date=typeof body.date==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(body.date)?body.date:"";
   const id=crypto.randomUUID(), token=await g.accessToken(env,active.id);
   const folderId=await g.folder(token,name+" "+id.slice(0,8),connection.rootId);
   const event={id,name,date,connectionId:active.id,folderId,createdAt:new Date().toISOString()};
   await g.write(env,eventPath(id),event,null);
   return json({id,name,date},201);
  }
  if(body.action==="collection"){
   const event=(await g.required(env,eventPath(body.eventId))).data;
   const name=g.label(body.name),id=crypto.randomUUID(),token=await g.accessToken(env,event.connectionId);
   const folderId=await g.folder(token,name+" "+id.slice(0,8),event.folderId);
   const c={id,eventId:event.id,name,connectionId:event.connectionId,folderId,published:false,photos:[],expiresAt:null,codeHash:null};
   await g.write(env,collectionPath(id),c,null);
   return json(g.safeCollection(c),201);
  }
  if(body.action==="publish"||body.action==="revoke"){
   const {data:c,etag}=await g.required(env,collectionPath(body.collectionId));
   if(body.action==="revoke"){
    await g.write(env,collectionPath(c.id),{...c,published:false,codeHash:null,expiresAt:null,photos:[]},etag);
    return json({revoked:true});
   }
   if(body.approved!==true)throw g.fail("Confirm that all photos in this folder may be shared with the intended recipients");
   const assets=await g.records(env,g.assetPrefix(c.id),g.MAX_COLLECTION+1);
   if(assets.length>g.MAX_COLLECTION||assets.some(a=>a.status!=="ready"))throw g.fail("Finish or resolve all uploads before publishing",409);
   if(!assets.length)throw g.fail("Upload photos first");
   const days=body.days??7;
   if(!Number.isInteger(days)||days<1||days>90)throw g.fail("Choose 1–90 days of gallery access");
   const code=g.randomCode(),expiresAt=expiration(days);
   const photos=assets.map(a=>({id:a.id,name:a.name,bytes:a.bytes,mime:a.mime})).sort((a,b)=>a.name.localeCompare(b.name));
   await g.write(env,collectionPath(c.id),{...c,published:true,expiresAt,codeHash:await g.signature(env,"gallery-code",c.id+"."+code),photos},etag);
   return json({url:origin+"/event-gallery/"+c.id,code,expiresAt});
  }
  throw g.fail("Unknown gallery action");
 }catch(e){return handle(e);}
}
async function upload(request,env){
 const form=await readLimitedFormData(request,g.MAX_PHOTO+g.MAX_PREVIEW+200000);
 const id=g.validId(String(form.get("collectionId")||"")),asset=g.validId(String(form.get("assetId")||""));
 const c=(await g.required(env,collectionPath(id))).data;
 if(c.published)throw g.fail("Revoke this link before adding more photos",409);
 const file=form.get("photo"),preview=form.get("preview");
 if(!(file instanceof File)||!(preview instanceof File)||file.size<1||file.size>g.MAX_PHOTO||preview.size<1||preview.size>g.MAX_PREVIEW)throw g.fail("Choose a photo up to 10 MB and a preview up to 300 KB",413);
 const bytes=await file.arrayBuffer(),thumb=await preview.arrayBuffer();
 if(!g.validImage(bytes,file.type)||preview.type!=="image/jpeg"||!g.validImage(thumb,preview.type))throw g.fail("Invalid JPEG, PNG or WebP image",415);
 const sanitizedPreview=prepareJpegPreview(thumb);
 const hash=await g.sha256(bytes),key=g.assetKey(id,asset);
 let saved=await g.read(env,key);
 if(saved&&saved.data.sha256!==hash)throw g.fail("Upload ID already belongs to another photo",409);
 if(saved?.data.status==="ready")return json({id:asset,status:"ready",alreadyUploaded:true});
 const token=await g.accessToken(env,c.connectionId);
 if(!saved){
  const records=await g.records(env,g.assetPrefix(id),g.MAX_COLLECTION);
  if(records.length>=g.MAX_COLLECTION)throw g.fail("Pilot folder limit: 200 photographs. Create another collection.",409);
  const record={id:asset,name:g.label(file.name,180),bytes:file.size,mime:file.type,sha256:hash,driveId:await g.newDriveId(token),folderId:c.folderId,status:"pending"};
  await g.write(env,key,record,null);saved=await g.required(env,key);
 }
 // Deterministic keys and pre-generated Drive ID make a retry safe.
 const checksumVerified=await g.archivePhoto(token,saved.data,bytes);
 await g.bucket(env).put(g.deliveryKey(id,asset,"original"),bytes,{httpMetadata:{contentType:file.type}});
 await g.bucket(env).put(g.deliveryKey(id,asset,"preview"),sanitizedPreview,{httpMetadata:{contentType:"image/jpeg"}});
 await g.write(env,key,{...saved.data,status:"ready",checksumVerified},saved.etag);
 return json({id:asset,status:"ready",checksumVerified},201);
}
