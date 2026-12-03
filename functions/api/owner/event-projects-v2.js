import { requireOwner, assertOrigin, json, failure } from "../../_lib/security.js";
import { parseProject, projectChange, projectPage, uuid } from "../../_lib/event-projects-v2.js";
const fields="id,name,event_date,due_on,customer_id,booking_id,notes,lifecycle,previous_lifecycle,version,created_at,updated_at";
async function context(request,env){
 // Intentionally disabled until isolated schema and staging checks pass.
 if(env.EVENT_ENGINE_V2_ENABLED!=="true")throw Object.assign(Error("Event Engine V2 is not enabled"),{status:503});
 const bearer=request.headers.get("Authorization");
 if(!bearer?.startsWith("Bearer "))throw Object.assign(Error("Studio login required"),{status:401});
 await requireOwner(request,env);
 const origin=(env.SUPABASE_URL||env.VITE_SUPABASE_URL||"").replace(/\/$/,"");
 const key=env.SUPABASE_PUBLISHABLE_KEY||env.VITE_SUPABASE_PUBLISHABLE_KEY;
 return {origin,headers:{Authorization:bearer,apikey:key,"Content-Type":"application/json",Prefer:"return=representation"}};
}
async function db(ctx,table,params,method="GET",body){
 const r=await fetch(ctx.origin+"/rest/v1/"+table+"?"+new URLSearchParams(params),{method,headers:ctx.headers,...(body?{body:JSON.stringify(body)}:{})});
 if(!r.ok)throw Object.assign(Error(r.status===409?"Record conflict":"Event database unavailable or request rejected"),{status:r.status===409?409:r.status===403?403:502});
 return r.json();
}
const handle=e=>failure(e?.status?e.message:"Event project request failed",e?.status||500);
export async function onRequestGet({request,env}){
 try{
  const ctx=await context(request,env),p=projectPage(new URL(request.url).searchParams);
  const detail=new URL(request.url).searchParams.get("project");
  if(detail){
   const project=(await db(ctx,"event_projects",{select:fields,id:"eq."+uuid(detail),limit:"1"}))[0];
   if(!project)return failure("Event project not found",404);
   const booking=project.booking_id?(await db(ctx,"bookings",{select:"id,package_name,total_amount,paid_amount,balance_amount",id:"eq."+project.booking_id,deleted_at:"is.null",limit:"1"}))[0]||null:null;
   return json({project,booking});
  }
  const rows=await db(ctx,"event_projects",{select:fields,order:"created_at.desc,id.desc",limit:String(p.limit+1),...(p.cursor?{or:"(created_at.lt."+p.cursor.at+",and(created_at.eq."+p.cursor.at+",id.lt."+p.cursor.id+"))"}:{})});
  const items=rows.slice(0,p.limit),last=items.at(-1);
  return json({items,next:rows.length>p.limit&&last?{at:last.created_at,id:last.id}:null});
 }catch(e){return handle(e)}
}
export async function onRequestPost({request,env}){
 try{
  const ctx=await context(request,env);assertOrigin(request);
  if(Number(request.headers.get("Content-Length")||0)>12000)return failure("Request too large",413);
  const raw=await request.text();if(raw.length>12000)return failure("Request too large",413);
  let body;try{body=JSON.parse(raw)}catch{return failure("Invalid JSON",400)}
  if(body?.action==="create"){
   const row=parseProject(body);
   // Booking/customer coherence: use the existing booking's customer, not a duplicate profile.
   if(row.booking_id){
    const booking=(await db(ctx,"bookings",{select:"id,customer_id",id:"eq."+row.booking_id,deleted_at:"is.null",limit:"1"}))[0];
    if(!booking)return failure("Booking not found",404);
    if(row.customer_id&&row.customer_id!==booking.customer_id)return failure("Customer does not match booking",409);
    row.customer_id=booking.customer_id;
   }
   const result=await db(ctx,"event_projects",{select:fields},"POST",row);
   return json(result[0],201);
  }
  const id=uuid(body?.id),version=body?.version;
  if(!Number.isSafeInteger(version)||version<1)return failure("A valid project revision is required",400);
  const current=(await db(ctx,"event_projects",{select:fields,id:"eq."+id,limit:"1"}))[0];
  if(!current)return failure("Event project not found",404);
  if(current.version!==version)return failure("Project changed. Refresh and retry.",409);
  const changes=projectChange(current,body);
  const result=await db(ctx,"event_projects",{select:fields,id:"eq."+id,version:"eq."+version},"PATCH",changes);
  if(result.length!==1)return failure("Project changed. Refresh and retry.",409);
  return json(result[0]);
 }catch(e){return handle(e)}
}
