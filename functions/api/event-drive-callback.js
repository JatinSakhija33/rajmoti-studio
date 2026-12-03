import * as g from "../_lib/event-galleries.js";
import {sameDriveAccount} from "../_lib/event-recovery.js";
const clear="rajmoti_drive_state=; Path=/api/event-drive-callback; HttpOnly; Secure; SameSite=Lax; Max-Age=0";
export async function onRequestGet({request,env}){
 const redirect=status=>new Response(null,{status:303,headers:{...g.privateHeaders,Location:"/admin/events?drive="+status,"Set-Cookie":clear}});
 try{
  g.requireConfigured(env);
  const url=new URL(request.url),state=url.searchParams.get("state")||"",code=url.searchParams.get("code");
  if(!/^[A-Za-z0-9_-]{22}$/.test(state)||state!==g.cookieValue(request,"rajmoti_drive_state")||!code)return redirect("failed");
  const key=g.PREFIX+"oauth/"+state+".json",saved=await g.required(env,key);
  if(saved.data.used||saved.data.expires<Date.now()||saved.data.origin!==url.origin)return redirect("failed");
  // Conditional claim prevents two callbacks consuming the same OAuth state.
  await g.write(env,key,{...saved.data,used:true},saved.etag);
  const tokens=await g.exchange(env,code,url.origin);
  if(!tokens.refresh_token||!tokens.access_token)return redirect("failed");
  const about=await g.drive(tokens.access_token,"https://www.googleapis.com/drive/v3/about?fields=user(displayName,emailAddress,permissionId)");
  const user=about.user;
  if(!user?.permissionId)return redirect("failed");
  if(saved.data.target){
   const connectionKey=g.path("connections",saved.data.target),previous=await g.required(env,connectionKey);
   if(!sameDriveAccount(previous.data,user))return redirect("failed");
   const root=await g.drive(tokens.access_token,"https://www.googleapis.com/drive/v3/files/"+encodeURIComponent(previous.data.rootId)+"?fields=id,mimeType,trashed,capabilities(canAddChildren)");
   if(root.id!==previous.data.rootId||root.trashed||root.mimeType!=="application/vnd.google-apps.folder"||!root.capabilities?.canAddChildren)return redirect("failed");
   await g.write(env,connectionKey,{...previous.data,permissionId:user.permissionId,refresh:await g.encrypt(env,tokens.refresh_token),reconnectedAt:new Date().toISOString()},previous.etag);
   // Keep old event/collection references, do not change active account if another tab switched it.
   await g.bucket(env).delete(key);
   return redirect("connected");
  }
  const rootId=await g.folder(tokens.access_token,"Rajmoti-Memories-Testing");
  const id=crypto.randomUUID();
  await g.write(env,g.path("connections",id),{id,rootId,name:about.user?.emailAddress||about.user?.displayName||"Google Drive",permissionId:user.permissionId,refresh:await g.encrypt(env,tokens.refresh_token),connectedAt:new Date().toISOString()},null);
  await g.write(env,g.PREFIX+"active-connection.json",{id});
  await g.bucket(env).delete(key);
  return redirect("connected");
 }catch{return redirect("failed");}
}
