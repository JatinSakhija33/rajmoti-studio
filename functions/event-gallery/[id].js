import * as g from "../_lib/event-galleries.js";
import {validateZip,zipStream} from "../_lib/event-zip.js";
const html=(title,body,status=200,extra={})=>new Response("<!doctype html><html lang=\"en\"><head><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\"><meta name=\"robots\" content=\"noindex,nofollow\"><title>"+g.escapeHtml(title)+" — Rajmoti Studio</title><style>body{margin:0;background:#f8f5ef;color:#253d30;font:16px system-ui,sans-serif}main{max-width:1100px;margin:auto;padding:24px}header{font-size:12px;letter-spacing:.18em;border-bottom:1px solid #d9d5c8;padding:12px 0}h1{font:normal clamp(30px,6vw,48px) Georgia,serif}form{max-width:360px;margin:40px auto;padding:24px;background:white;border:1px solid #d9d5c8;border-radius:16px}input:not([type=checkbox]),button,a.button{box-sizing:border-box;display:block;width:100%;padding:12px;border:1px solid #a7b1a7;border-radius:8px;font:inherit;margin-top:12px}button,a.button{background:#254737;color:white;text-align:center;text-decoration:none}small{color:#59675e}.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:14px}.photo{background:white;padding:8px;border-radius:10px;overflow:hidden}.photo img{width:100%;aspect-ratio:4/3;object-fit:contain;background:#f0eee9}.photo small{display:block;overflow-wrap:anywhere}nav{display:flex;gap:20px;margin:20px 0}a{color:#254737}</style></head><body><main><header>RAJMOTI STUDIO · PRIVATE MEMORIES</header>"+body+"</main></body></html>",{status,headers:{...g.privateHeaders,"Content-Type":"text/html; charset=utf-8","Content-Security-Policy":"default-src 'none'; style-src 'unsafe-inline'; img-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'",...extra}});
const login=(error="")=>html("Private gallery","<form method=\"post\"><h1>Find your memories.</h1><p>Enter the private access code shared by your photographer.</p>"+(error?"<p role=\"alert\">"+g.escapeHtml(error)+"</p>":"")+"<label for=\"code\">Access code</label><input id=\"code\" name=\"code\" autocomplete=\"off\" autocapitalize=\"off\" maxlength=\"22\" required><button>Open gallery</button><small>રાજમોતી સ્ટુડિયો · તમારો ખાનગી ફોટો કોડ દાખલ કરો</small></form>",error?403:200);
const unavailable=()=>html("Gallery unavailable","<h1>This gallery is unavailable.</h1><p>Contact Rajmoti Studio for a new private link.</p>",404);
export async function onRequest({request,env,params}){
 try{
  g.requireDeliveryConfigured(env);
  const id=g.validId(params.id),base="/event-gallery/"+id,url=new URL(request.url);
  const record=await g.read(env,g.path("collections",id));if(!record||!g.available(record.data))return unavailable();
  const c=record.data;
  if(request.method==="POST"){
   if(request.headers.get("Origin")&&request.headers.get("Origin")!==url.origin)return login("Invalid request.");
   if(Number(request.headers.get("Content-Length")||0)>2000)return login("Invalid request.");
   const raw=await request.text();if(raw.length>2000)return login("Invalid request.");
   const code=new URLSearchParams(raw).get("code")?.trim();
   if(!await g.checkCode(env,c,code))return login("Incorrect or expired code.");
   return new Response(null,{status:303,headers:{...g.privateHeaders,Location:base,"Set-Cookie":"rajmoti_gallery="+await g.session(env,c)+"; Path="+base+"; HttpOnly; Secure; SameSite=Lax; Max-Age=3600"}});
  }
  if(request.method!=="GET")return new Response(null,{status:405,headers:g.privateHeaders});
  const authorized=await g.checkSession(env,c,g.cookieValue(request,"rajmoti_gallery"));
  const photoId=url.searchParams.get("photo");
  if(!authorized)return photoId||url.searchParams.has("zip")?new Response(null,{status:403,headers:g.privateHeaders}):login();
  if(url.searchParams.has("zip")){
   const ids=url.searchParams.getAll("zip");
   if(new Set(ids).size!==ids.length||ids.length>20||ids.some(v=>!g.ID.test(v)))return new Response("Invalid selection",{status:400,headers:g.privateHeaders});
   const photos=ids.map(v=>c.photos.find(p=>p.id===v));
   if(photos.some(p=>!p))return new Response(null,{status:404,headers:g.privateHeaders});
   try{validateZip(photos)}catch(e){return new Response(e.message,{status:400,headers:g.privateHeaders});}
   const ticket=g.cookieValue(request,"rajmoti_gallery");
   const stream=zipStream(photos,async p=>{
    const current=await g.read(env,g.path("collections",id));
    if(!current||!await g.checkSession(env,current.data,ticket)||!current.data.photos.some(a=>a.id===p.id))throw Error("Gallery access ended");
    return g.bucket(env).get(g.deliveryKey(id,p.id,"original"));
   });
   return new Response(stream,{headers:{...g.privateHeaders,"Content-Type":"application/zip","Content-Disposition":"attachment; filename=Rajmoti-photos.zip"}});
  }
  if(photoId){
   const photo=c.photos.find(p=>p.id===photoId);if(!photo)return new Response(null,{status:404,headers:g.privateHeaders});
   const preview=url.searchParams.get("preview")==="1";
   const object=await g.bucket(env).get(g.deliveryKey(c.id,photo.id,preview?"preview":"original"));
   if(!object)return new Response(null,{status:404,headers:g.privateHeaders});
   const name=encodeURIComponent(photo.name).replace(/['()]/g,character=>'%'+character.charCodeAt(0).toString(16).toUpperCase()).replace(/\*/g,"%2A");
   return new Response(object.body,{headers:{...g.privateHeaders,"Content-Type":preview?"image/jpeg":photo.mime,"Content-Length":String(object.size),"Content-Disposition":preview?"inline":"attachment; filename*=UTF-8''"+name}});
  }
  const pageSize=24,total=Math.max(1,Math.ceil(c.photos.length/pageSize));
  const number=Number(url.searchParams.get("page")||1);const page=Number.isSafeInteger(number)?Math.min(total,Math.max(1,number)):1;
  const cards=c.photos.slice((page-1)*pageSize,page*pageSize).map(p=>'<article class="photo"><label><input type="checkbox" name="zip" value="'+p.id+'"> Select for ZIP</label><img loading="lazy" alt="'+g.escapeHtml(p.name)+'" src="'+base+'?photo='+p.id+'&amp;preview=1"><small>'+g.escapeHtml(p.name)+'</small><a class="button" href="'+base+'?photo='+p.id+'">Download original</a></article>').join("");
  const nav='<nav>'+ (page>1?'<a href="'+base+'?page='+(page-1)+'">Previous</a>':'')+'<span>Page '+page+' of '+total+'</span>'+(page<total?'<a href="'+base+'?page='+(page+1)+'">Next</a>':'')+'</nav>';
  return html(c.name,"<h1>"+g.escapeHtml(c.name)+"</h1><p>"+c.photos.length+" photographs · Private collection</p>"+nav+'<form method="get" style="max-width:none;margin:0;padding:0;background:none;border:0"><p>Select up to 20 photos on this page (100 MB total) for a ZIP. For larger selections, download in smaller groups.</p><div class="grid">'+cards+'</div><button type="submit">Download selected ZIP</button></form>'+nav);
 }catch{return unavailable();}
}
