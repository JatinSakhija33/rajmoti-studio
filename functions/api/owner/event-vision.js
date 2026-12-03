import {requireOwner,assertOrigin,json,failure} from "../../_lib/security.js";
import * as g from "../../_lib/event-galleries.js";
import {VISION_VERSION,validateAnalysis,suggestions,validateDecision,highlightIds} from "../../_lib/vision-quality.js";
import {issueWorker,revokeWorker,workerAccess} from "../../_lib/vision-worker.js";
const key=id=>g.PREFIX+"vision/"+g.validId(id)+"/"+VISION_VERSION+".json";
const err=e=>failure(e?.status?e.message:"Media intelligence request failed",e?.status||500);
async function context(request,env){
 await requireOwner(request,env);g.requireDeliveryConfigured(env);
}
export async function onRequestGet({request,env}){
 try{
  const id=g.validId(new URL(request.url).searchParams.get("collection"));
  const worker=request.headers.get("X-Genesis-Worker");
  if(worker!==null){
   g.requireDeliveryConfigured(env);await workerAccess(env,id,worker);
   if(new URL(request.url).searchParams.has("preview"))return failure("Worker cannot access previews",403);
   await g.required(env,g.path("collections",id));
   const rows=await g.records(env,g.assetPrefix(id),g.MAX_COLLECTION+1);
   if(rows.length>g.MAX_COLLECTION)return failure("Pilot collection limit",409);
   return json({version:VISION_VERSION,collectionId:id,assets:rows.filter(a=>a.status==="ready"&&/^[a-f0-9]{64}$/.test(a.sha256||"")).map(a=>({id:a.id,sha256:a.sha256,bytes:a.bytes}))});
  }
  await context(request,env);
  await g.required(env,g.path("collections",id));
  const url=new URL(request.url),photo=url.searchParams.get("preview");
  if(photo){
   const a=(await g.required(env,g.assetKey(id,g.validId(photo)))).data;
   if(a.status!=="ready")return failure("Preview unavailable",404);
   const object=await g.bucket(env).get(g.deliveryKey(id,photo,"preview"));
   if(!object)return failure("Preview unavailable",404);
   return new Response(object.body,{headers:{...g.privateHeaders,"Content-Type":"image/jpeg","Content-Length":String(object.size)}});
  }
  const saved=await g.read(env,key(id));
  const results=suggestions(saved?.data.results||[]);
  return json({version:VISION_VERSION,results,highlightIds:highlightIds(results)});
 }catch(e){return err(e);}
}
export async function onRequestPost({request,env}){
 try{
  const worker=request.headers.get("X-Genesis-Worker");
  if(worker===null)await context(request,env);else g.requireDeliveryConfigured(env);
  assertOrigin(request);
  if(Number(request.headers.get("Content-Length")||0)>32000)return failure("Report batch too large",413);
  const raw=await request.text();if(raw.length>32000)return failure("Report batch too large",413);
  let body;try{body=JSON.parse(raw)}catch{return failure("Invalid JSON",400)}
  const id=g.validId(body?.collectionId);
  if(worker!==null){await workerAccess(env,id,worker);if(body.action!==undefined)return failure("Worker can submit analysis only",403);}
  await g.required(env,g.path("collections",id));
  if(body.action==="issue_worker")return json(await issueWorker(env,id));
  if(body.action==="revoke_worker"){await revokeWorker(env,id);return json({revoked:true});}
  if(body.action==="decision"){
   const asset=(await g.required(env,g.assetKey(id,g.validId(body.id)))).data;
   const old=await g.required(env,key(id));
   const row=old.data.results.find(r=>r.id===asset.id&&r.sha256===asset.sha256);
   if(!row||asset.status!=="ready")return failure("Analyze this asset first",409);
   const decision=validateDecision(body.decision);
   const results=old.data.results.map(r=>r.id===row.id?{...r,decision,reviewedAt:new Date().toISOString()}:r);
   await g.write(env,key(id),{...old.data,results,updatedAt:new Date().toISOString()},old.etag);
   return json({id:row.id,decision});
  }
  if(body.version!==VISION_VERSION||!Array.isArray(body.results)||body.results.length<1||body.results.length>10)return failure("Choose a valid report batch of 1–10 records",400);
  const incoming=[];
  for(const row of body.results){
   const asset=(await g.required(env,g.assetKey(id,g.validId(row?.id)))).data;
   incoming.push(validateAnalysis(row,asset));
  }
  const old=await g.read(env,key(id));
  const map=new Map((old?.data.results||[]).map(row=>[row.id,row]));
  for(const row of incoming){const previous=map.get(row.id);map.set(row.id,{...row,...(previous?.sha256===row.sha256&&previous.decision?{decision:previous.decision,reviewedAt:previous.reviewedAt}:{})});}
  if(map.size>g.MAX_COLLECTION)return failure("Pilot analysis limit exceeded",409);
  if(worker!==null)await workerAccess(env,id,worker);
  await g.write(env,key(id),{version:VISION_VERSION,results:[...map.values()],updatedAt:new Date().toISOString()},old?.etag??null);
  return json({saved:incoming.length,total:map.size});
 }catch(e){return err(e);}
}
