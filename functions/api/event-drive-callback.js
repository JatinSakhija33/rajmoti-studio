import { onRequestGet as normalizedDriveCallback } from "./storage/callback/[provider].js";
import * as g from "../_lib/event-galleries.js";
import {sameDriveAccount} from "../_lib/event-recovery.js";
const clear="rajmoti_drive_state=; Path=/api/event-drive-callback; HttpOnly; Secure; SameSite=Lax; Max-Age=0";
export async function onRequestGet({request,env}){if(/^[a-f0-9]{64}$/.test(new URL(request.url).searchParams.get("state")||""))return normalizedDriveCallback({request,env,params:{provider:"drive"}});
 let stage="configuration";
 const redirect=status=>new Response(null,{status:303,headers:{...g.privateHeaders,Location:"/admin/events?drive="+status+(status==="failed"?"&reason="+stage:""),"Set-Cookie":clear}});
 try{
  g.requireConfigured(env);
  stage="state";
  const url=new URL(request.url),state=url.searchParams.get("state")||"",code=url.searchParams.get("code");
  if(url.searchParams.has("error")){stage="consent";return redirect("failed");}
  if(!/^[A-Za-z0-9_-]{22}$/.test(state)||state!==g.cookieValue(request,"rajmoti_drive_state")||!code)return redirect("failed");
  const key=g.PREFIX+"oauth/"+state+".json",saved=await g.required(env,key);
  if(saved.data.used||saved.data.expires<Date.now()||saved.data.origin!==url.origin)return redirect("failed");
  // Conditional claim prevents two callbacks consuming the same OAuth state.
  await g.write(env,key,{...saved.data,used:true},saved.etag);
  stage="token";
  const tokens=await g.exchange(env,code,url.origin);
  if(!tokens.refresh_token||!tokens.access_token)return redirect("failed");
  stage="account";
  const about=await g.drive(tokens.access_token,"https://www.googleapis.com/drive/v3/about?fields=user(displayName,emailAddress,permissionId)");
  const user=about.user;
  if(!user?.permissionId)return redirect("failed");
  stage="archive";
  // A normal Connect for the same account also reuses its existing connection and root.
  const previousConnections=saved.data.target?[]:await g.records(env,g.PREFIX+"connections/");
  const target=saved.data.target||previousConnections.find(c=>sameDriveAccount(c,user))?.id;
  if(target){
   const connectionKey=g.path("connections",target),previous=await g.required(env,connectionKey);
   if(!sameDriveAccount(previous.data,user))return redirect("failed");
   await g.verifyArchiveRoot(tokens.access_token,previous.data.rootId);
   stage="storage";
   await g.write(env,connectionKey,{...previous.data,permissionId:user.permissionId,refresh:await g.encrypt(env,tokens.refresh_token),reconnectedAt:new Date().toISOString()},previous.etag);
   if(!saved.data.target)await g.write(env,g.PREFIX+"active-connection.json",{id:target});
   // Keep old event/collection references, do not change active account if another tab switched it.
   await g.bucket(env).delete(key);
   return redirect("connected");
  }
  const rootId=await g.archiveRoot(tokens.access_token);
  const id=crypto.randomUUID();
  stage="storage";
  await g.write(env,g.path("connections",id),{id,rootId,name:about.user?.emailAddress||about.user?.displayName||"Google Drive",permissionId:user.permissionId,refresh:await g.encrypt(env,tokens.refresh_token),connectedAt:new Date().toISOString()},null);
  await g.write(env,g.PREFIX+"active-connection.json",{id});
  await g.bucket(env).delete(key);
  return redirect("connected");
 }catch{return redirect("failed");}
}
