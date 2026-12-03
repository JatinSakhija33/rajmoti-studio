// Private Rajmoti event pilot. No public Drive permissions, no biometric matching.
export const PREFIX = "event-pilot/v1/";
export const MAX_PHOTO = 10 * 1024 * 1024;
export const MAX_PREVIEW = 300 * 1024;
export const MAX_COLLECTION = 200;
export const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export const SCOPE = "https://www.googleapis.com/auth/drive.file";
const enc = new TextEncoder();
const dec = new TextDecoder();
export const b64 = bytes => btoa(String.fromCharCode(...bytes)).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"");
const unb64 = value => Uint8Array.from(atob(value.replace(/-/g,"+").replace(/_/g,"/")), c=>c.charCodeAt(0));
export const randomCode = () => b64(crypto.getRandomValues(new Uint8Array(16)));
export const fail = (message,status=400) => Object.assign(new Error(message),{status});
export function bucket(env) { if (!env.STUDIO_PRIVATE_FILES) throw fail("Private R2 binding is not configured",503); return env.STUDIO_PRIVATE_FILES; }
export function deliveryConfigured(env) { return Boolean(env.STUDIO_PRIVATE_FILES && env.EVENT_GALLERY_SECRET?.length>=32); }
export function requireDeliveryConfigured(env) { if(!deliveryConfigured(env)) throw fail("Private gallery delivery is not configured",503); }
export function configured(env) { return Boolean(deliveryConfigured(env) && env.EVENT_DRIVE_CLIENT_ID && env.EVENT_DRIVE_CLIENT_SECRET); }
export function configuration(env) {
 const privateR2Bound=Boolean(env.STUDIO_PRIVATE_FILES),gallerySecretConfigured=Boolean(env.EVENT_GALLERY_SECRET?.length>=32);
 const oauthClientIdConfigured=Boolean(env.EVENT_DRIVE_CLIENT_ID),oauthClientSecretConfigured=Boolean(env.EVENT_DRIVE_CLIENT_SECRET);
 const missing=[];
 if(!oauthClientIdConfigured)missing.push("EVENT_DRIVE_CLIENT_ID");
 if(!oauthClientSecretConfigured)missing.push("EVENT_DRIVE_CLIENT_SECRET");
 if(!privateR2Bound)missing.push("STUDIO_PRIVATE_FILES");
 if(!gallerySecretConfigured)missing.push("EVENT_GALLERY_SECRET (at least 32 characters)");
 return {oauthConfigured:oauthClientIdConfigured&&oauthClientSecretConfigured,oauthClientIdConfigured,oauthClientSecretConfigured,privateR2Bound,gallerySecretConfigured,deliveryReady:deliveryConfigured(env),archiveReady:configured(env),missing};
}
export function requireConfigured(env) { const c=configuration(env);if(!c.archiveReady)throw fail("Owner setup required: "+c.missing.join(", ")+". Update Cloudflare Pages production settings and redeploy.",503); }
export function validId(id) { if (!ID.test(id||"")) throw fail("Invalid identifier"); return id; }
export function label(value,max=100) { if(typeof value!=="string" || !value.trim() || value.trim().length>max || /[\x00-\x1f]/.test(value)) throw fail("Enter a valid name"); return value.trim(); }
export const path = (kind,id) => PREFIX+kind+"/"+validId(id)+".json";
export const assetPrefix = id => PREFIX+"assets/"+validId(id)+"/";
export const assetKey = (id,asset) => assetPrefix(id)+validId(asset)+".json";
export const deliveryKey = (id,asset,variant) => PREFIX+"delivery/"+validId(id)+"/"+validId(asset)+"/"+(variant==="preview"?"preview":"original");
export async function read(env,key) { const o=await bucket(env).get(key); return o?{data:await o.json(),etag:o.etag}:null; }
export async function required(env,key) { const value=await read(env,key); if(!value)throw fail("Record not found",404); return value; }
export async function write(env,key,data,etag) {
 const options={httpMetadata:{contentType:"application/json"}};
 if(etag!==undefined) options.onlyIf=etag===null?{etagDoesNotMatch:"*"}:{etagMatches:etag};
 const result=await bucket(env).put(key,JSON.stringify(data),options);
 if(!result) throw fail("Record changed. Refresh and retry.",409);
}
export async function records(env,prefix,limit=1000) {
 const out=[]; let cursor;
 do {
  const page=await bucket(env).list({prefix,limit:Math.min(100,limit-out.length),...(cursor?{cursor}:{})});
  for(const key of page.objects){const o=await read(env,key.key);if(o)out.push(o.data);}
  cursor=page.truncated?page.cursor:undefined;
 }while(cursor && out.length<limit);
 return out;
}
async function derived(env,purpose){if(!env.EVENT_GALLERY_SECRET||env.EVENT_GALLERY_SECRET.length<32)throw fail("Event secret not configured",503);return crypto.subtle.digest("SHA-256",enc.encode(purpose+"\0"+env.EVENT_GALLERY_SECRET));}
async function hmac(env,purpose){return crypto.subtle.importKey("raw",await derived(env,purpose),{name:"HMAC",hash:"SHA-256"},false,["sign","verify"]);}
export async function signature(env,purpose,value){return b64(new Uint8Array(await crypto.subtle.sign("HMAC",await hmac(env,purpose),enc.encode(value))));}
export async function verify(env,purpose,value,sig){try{return await crypto.subtle.verify("HMAC",await hmac(env,purpose),unb64(sig),enc.encode(value));}catch{return false;}}
export async function encrypt(env,value){const iv=crypto.getRandomValues(new Uint8Array(12));const key=await crypto.subtle.importKey("raw",await derived(env,"drive-token"),"AES-GCM",false,["encrypt"]);return {iv:b64(iv),cipher:b64(new Uint8Array(await crypto.subtle.encrypt({name:"AES-GCM",iv},key,enc.encode(value))))};}
export async function decrypt(env,value){const key=await crypto.subtle.importKey("raw",await derived(env,"drive-token"),"AES-GCM",false,["decrypt"]);return dec.decode(await crypto.subtle.decrypt({name:"AES-GCM",iv:unb64(value.iv)},key,unb64(value.cipher)));}
export const cookieValue=(request,name)=> (request.headers.get("Cookie")||"").split(";").map(x=>x.trim()).find(x=>x.startsWith(name+"="))?.slice(name.length+1)||"";
export const callbackUrl=origin=>origin+"/api/event-drive-callback";
async function tokenRequest(env,params){
 const response=await fetch("https://oauth2.googleapis.com/token",{method:"POST",body:new URLSearchParams({...params,client_id:env.EVENT_DRIVE_CLIENT_ID,client_secret:env.EVENT_DRIVE_CLIENT_SECRET})});
 if(!response.ok)throw fail("Google authorisation failed. Reconnect Drive.",502);
 return response.json();
}
export const exchange=(env,code,origin)=>tokenRequest(env,{code,redirect_uri:callbackUrl(origin),grant_type:"authorization_code"});
export async function accessToken(env,id){
 requireConfigured(env);
 const connection=(await required(env,path("connections",id))).data;
 const result=await tokenRequest(env,{grant_type:"refresh_token",refresh_token:await decrypt(env,connection.refresh)});
 if(!result.access_token)throw fail("Google Drive token unavailable",502);
 return result.access_token;
}
export async function drive(token,url,init={}){
 const response=await fetch(url,{...init,headers:{...init.headers,Authorization:"Bearer "+token}});
 if(!response.ok)throw fail("Google Drive request failed ("+response.status+")",502);
 return response.json();
}
const api="https://www.googleapis.com/drive/v3/";
export async function verifyArchiveRoot(token,id){
 const root=await drive(token,api+"files/"+encodeURIComponent(id)+"?fields=id,mimeType,trashed,capabilities(canAddChildren)");
 if(root.id!==id||root.trashed||root.mimeType!=="application/vnd.google-apps.folder"||!root.capabilities?.canAddChildren)throw fail("Archive folder is unavailable or not writable. Restore its access before reconnecting.",409);
 return id;
}
export async function archiveRoot(token){
 // drive.file restricts this exact-name lookup to files already authorised for this app.
 const query=new URLSearchParams({q:"name = 'Rajmoti-Memories-Testing' and mimeType = 'application/vnd.google-apps.folder' and 'root' in parents and trashed = false",pageSize:"2",fields:"nextPageToken,files(id,capabilities(canAddChildren))"});
 const result=await drive(token,api+"files?"+query);
 if(!Array.isArray(result.files))throw fail("Could not check the dedicated archive folder",502);
 if(result.nextPageToken||result.files.length>1)throw fail("Multiple dedicated archive folders exist. Resolve the archive selection before connecting.",409);
 if(result.files.length){if(!result.files[0].id||!result.files[0].capabilities?.canAddChildren)throw fail("The dedicated archive folder is not writable",409);return result.files[0].id;}
 return folder(token,"Rajmoti-Memories-Testing");
}
export async function verifyPrivateStorage(env){
 const key=PREFIX+"health/"+crypto.randomUUID()+".txt",value="Rajmoti private storage check";
 let written=false;
 try{
  const saved=await bucket(env).put(key,value,{httpMetadata:{contentType:"text/plain"},onlyIf:{etagDoesNotMatch:"*"}});
  if(!saved)throw fail("Private R2 write check failed",503);written=true;
  const object=await bucket(env).get(key);
  if(!object||await object.text()!==value)throw fail("Private R2 read/write check failed",503);
 }finally{if(written)await bucket(env).delete(key);}
}
export async function folder(token,name,parent){
 const data=await drive(token,api+"files?fields=id",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({name,mimeType:"application/vnd.google-apps.folder",...(parent?{parents:[parent]}:{})})});
 if(!data.id)throw fail("Google folder creation failed",502);
 return data.id;
}
export async function newDriveId(token){const data=await drive(token,api+"files/generateIds?count=1&space=drive");if(!data.ids?.[0])throw fail("Drive ID unavailable",502);return data.ids[0];}
export async function archivePhoto(token,record,bytes){
 const endpoint=api+"files/"+encodeURIComponent(record.driveId)+"?fields=id,size,sha256Checksum,parents,trashed";
 const existing=await fetch(endpoint,{headers:{Authorization:"Bearer "+token}});
 let result;
 if(existing.ok)result=await existing.json();
 else if(existing.status===404){
  const boundary="rajmoti_"+randomCode();
  const body=new Blob(["--"+boundary+"\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n",JSON.stringify({id:record.driveId,name:record.name,parents:[record.folderId],mimeType:record.mime}),"\r\n--"+boundary+"\r\nContent-Type: "+record.mime+"\r\n\r\n",bytes,"\r\n--"+boundary+"--\r\n"]);
  result=await drive(token,"https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,size,sha256Checksum,parents,trashed",{method:"POST",headers:{"Content-Type":"multipart/related; boundary="+boundary},body});
 }else throw fail("Could not confirm existing Drive file",502);
 if(result.id!==record.driveId || Number(result.size)!==record.bytes || result.trashed || !result.parents?.includes(record.folderId))throw fail("Drive archive verification failed",502);
 if(result.sha256Checksum && result.sha256Checksum.toLowerCase()!==record.sha256)throw fail("Drive checksum mismatch",502);
 return Boolean(result.sha256Checksum);
}
export async function sha256(bytes){return Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",bytes)),b=>b.toString(16).padStart(2,"0")).join("");}
export function validImage(bytes,mime){
 const b=new Uint8Array(bytes);
 return mime==="image/jpeg"?b[0]===255&&b[1]===216&&b[2]===255:mime==="image/png"?[137,80,78,71,13,10,26,10].every((v,i)=>b[i]===v):mime==="image/webp"?String.fromCharCode(...b.slice(0,4))==="RIFF"&&String.fromCharCode(...b.slice(8,12))==="WEBP":false;
}
export const safeCollection = c => ({id:c.id,eventId:c.eventId,name:c.name,published:c.published,expiresAt:c.expiresAt,photoCount:c.photos?.length||0});
export function available(c,now=Date.now()){return c.published===true&&typeof c.codeHash==="string"&&Date.parse(c.expiresAt)>now;}
export async function checkCode(env,c,code){return available(c)&&typeof code==="string"&&/^[A-Za-z0-9_-]{22}$/.test(code)&&verify(env,"gallery-code",c.id+"."+code,c.codeHash);}
export async function session(env,c,now=Date.now()){
 const expiry=Math.min(Math.floor(now/1000)+3600,Math.floor(Date.parse(c.expiresAt)/1000));
 return expiry+"."+await signature(env,"gallery-session",c.id+"."+c.codeHash+"."+expiry);
}
export async function checkSession(env,c,value,now=Date.now()){
 if(!available(c,now))return false;
 const parts=String(value).split(".");
 if(parts.length!==2||!/^\d{10}$/.test(parts[0])||Number(parts[0])<=now/1000||Number(parts[0])>now/1000+3600)return false;
 return verify(env,"gallery-session",c.id+"."+c.codeHash+"."+parts[0],parts[1]);
}
export const escapeHtml=value=>String(value??"").replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;").replaceAll("'","&#39;");
export const privateHeaders={"Cache-Control":"private, no-store, max-age=0","X-Robots-Tag":"noindex, nofollow","Referrer-Policy":"no-referrer","X-Content-Type-Options":"nosniff"};
