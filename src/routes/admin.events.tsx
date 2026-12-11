import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { Cloud, FolderOpen, Images, Plus, QrCode, ShieldCheck, Upload, Copy, ExternalLink, RefreshCw } from "lucide-react";
import QRCode from "qrcode";
import { supabase } from "@/integrations/supabase/client";
import { planRecovery } from "@/lib/event-recovery";
import { PrivateProviderEvents } from "@/components/admin/private-provider-events";
import { EventVision } from "@/components/admin/event-vision";

export const Route = createFileRoute("/admin/events")({
  head: () => ({ meta: [{ title: "Event galleries — Rajmoti Studio" }, { name: "robots", content: "noindex,nofollow" }] }),
  component: EventGalleries,
  errorComponent: EventGalleryError,
});
type EventRecord = {id:string;name:string;date:string;createdAt:string};
type Collection = {id:string;eventId:string;name:string;published:boolean;expiresAt:string|null;photoCount:number};
type Asset = {id:string;name:string;bytes:number;status:string;checksumVerified:boolean;sha256?:string};
type StorageConfiguration = {oauthConfigured:boolean;oauthClientIdConfigured:boolean;oauthClientSecretConfigured:boolean;privateR2Bound:boolean;gallerySecretConfigured:boolean;deliveryReady:boolean;archiveReady:boolean;missing:string[]};
type Overview = {configured:boolean;configuration?:StorageConfiguration;connection:{name:string;connectedAt:string}|null;events:EventRecord[];collections:Collection[]};
type ConnectionHealth = {name:string;quota:{usage?:string;limit?:string}|null;health:{accountAuthorized:boolean;privateR2Verified:boolean;archiveWritable:boolean;checkedAt:string}};
type Invitation = {url:string;code:string;expiresAt:string};
type QueueItem = {id:string;file:File;status:"waiting"|"uploading"|"done"|"failed";error?:string};
const endpoint="/api/owner/event-galleries";
async function request<T>(body?:Record<string,unknown>|FormData,collection?:string):Promise<T>{
  const {data}=await supabase.auth.getSession();
  if(!data.session)throw Error("Sign in again as the studio owner.");
  const headers:Record<string,string>={Authorization:"Bearer "+data.session.access_token};
  if(body&&!(body instanceof FormData))headers["Content-Type"]="application/json";
  const response=await fetch(endpoint+(collection?"?collection="+encodeURIComponent(collection):""),{method:body?"POST":"GET",headers,body:body instanceof FormData?body:body?JSON.stringify(body):undefined,cache:"no-store"});
  if (!response.headers.get("content-type")?.includes("application/json")) throw Error("The event API has not loaded correctly. Refresh the page or ask the studio owner to check the Cloudflare deployment.");
  const value: unknown = await response.json();
  if (!value || typeof value !== "object" || Array.isArray(value)) throw Error("Unexpected event service response.");
  const record = value as Record<string, unknown>;
  if (!response.ok) throw Error(typeof record.error === "string" ? record.error : "Event service unavailable (" + response.status + ")");
  if (!body && !collection && (typeof record.configured !== "boolean" || !Array.isArray(record.events) || !Array.isArray(record.collections))) throw Error("The event service returned an invalid overview. Refresh and check the deployment.");
  if (!body && collection && !Array.isArray(record.assets)) throw Error("The event service returned an invalid photo list.");
  return value as T;
}
function EventGalleryError({ reset }: { reset: () => void }) {
  return <section className="studio-panel space-y-4" role="alert"><h1 className="font-display text-3xl">Event galleries could not load</h1><p className="text-sm">Your existing studio records have not been changed. Retry this page, or reload the website to fetch the latest deployed files.</p><div className="flex flex-wrap gap-2"><button className="studio-primary" onClick={reset}>Try again</button><button className="studio-secondary" onClick={()=>window.location.reload()}>Reload website</button><Link to="/admin" className="studio-secondary">Back to studio</Link></div></section>;
}
const errorText=(e:unknown)=>e instanceof Error?e.message:"Could not complete request";
async function makePreview(file:File):Promise<Blob>{
  if(!["image/jpeg","image/png","image/webp"].includes(file.type)||file.size>10*1024*1024||!file.size)throw Error("Choose JPEG, PNG or WebP, maximum 10 MB per photo.");
  const image=await createImageBitmap(file);
  try{
    const ratio=Math.min(1,480/Math.max(image.width,image.height));
    const canvas=document.createElement("canvas");
    canvas.width=Math.max(1,Math.round(image.width*ratio));canvas.height=Math.max(1,Math.round(image.height*ratio));
    const context=canvas.getContext("2d");if(!context)throw Error("Preview rendering unavailable.");
    context.fillStyle="#fff";context.fillRect(0,0,canvas.width,canvas.height);context.drawImage(image,0,0,canvas.width,canvas.height);
    return await new Promise<Blob>((resolve,reject)=>canvas.toBlob(blob=>blob&&blob.size<=300*1024?resolve(blob):reject(Error("Preview is too large")),"image/jpeg",.78));
  }finally{image.close();}
}
function EventGalleries(){
  const [legacyOpen,setLegacyOpen]=useState(false);
  return <div className="space-y-6"><PrivateProviderEvents/><details className="studio-panel" onToggle={event=>setLegacyOpen(event.currentTarget.open)}><summary className="cursor-pointer font-semibold">Existing archive compatibility</summary>{legacyOpen&&<LegacyEventGalleries/>}</details></div>;
}
function LegacyEventGalleries(){
  const [overview,setOverview]=useState<Overview|null>(null);
  const [eventId,setEventId]=useState("");
  const [collectionId,setCollectionId]=useState("");
  const [name,setName]=useState("");const [date,setDate]=useState("");
  const [collectionName,setCollectionName]=useState("");
  const [assets,setAssets]=useState<Asset[]>([]);
  const [queue,setQueue]=useState<QueueItem[]>([]);
  const [invitation,setInvitation]=useState<Invitation|null>(null);
  const [qr,setQr]=useState("");
  const [approved,setApproved]=useState(false);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");const [notice,setNotice]=useState("");
  const [checking,setChecking]=useState(true);
  const [health,setHealth]=useState<ConnectionHealth|null>(null);
  const [uploadVerified,setUploadVerified]=useState(false);
  const [days,setDays]=useState(7);
  const [storageReview,setStorageReview]=useState<{assetCount:number;readyCount:number;archiveVerifiedCount:number;originalDeliveryBytes:number;expired:boolean;reviewBytes:number;automaticDeletion:boolean}|null>(null);
  const fileInput=useRef<HTMLInputElement>(null);
  const selected=overview?.events.find(e=>e.id===eventId);
  const collections=overview?.collections.filter(c=>c.eventId===eventId)||[];
  const collection=collections.find(c=>c.id===collectionId);
  async function refresh(){const result=await request<Overview>();setOverview(result);return result;}
  async function refreshAssets(id:string){const result=await request<{assets:Asset[]}>(undefined,id);setAssets(result.assets);}
  useEffect(()=>{let active=true;request<Overview>().then(r=>{if(active)setOverview(r)}).catch(e=>{if(active)setError(errorText(e))}).finally(()=>{if(active)setChecking(false)});const params=new URLSearchParams(window.location.search);if(params.get("drive")==="failed"){const reasons:Record<string,string>={configuration:"Complete the missing Cloudflare production settings and redeploy.",state:"The connection request expired or its browser cookie is missing. Start Connect again in the same browser.",consent:"Google consent was cancelled or denied. Start Connect again and approve only the requested Drive files permission.",token:"Google did not issue usable offline credentials. Verify the OAuth client and exact callback, then reconnect.",account:"Google Drive account information could not be retrieved. Check that the Drive API is enabled.",archive:"The dedicated archive could not be selected or written. Check its access and resolve any duplicate dedicated roots.",storage:"Private R2 could not save the encrypted connection. Check the binding and bucket permissions."};setError("Google Drive connection did not complete. "+(reasons[params.get("reason")||""]||"Check the OAuth setup and try again."));}return()=>{active=false};},[]);
  useEffect(()=>{let active=true;setAssets([]);setQueue([]);setStorageReview(null);setInvitation(null);setQr("");setApproved(false);if(collectionId)request<{assets:Asset[]}>(undefined,collectionId).then(r=>{if(active)setAssets(r.assets)}).catch(e=>{if(active)setError(errorText(e))});return()=>{active=false};},[collectionId]);
  useEffect(()=>{let active=true;setQr("");if(invitation)QRCode.toDataURL(invitation.url,{width:640,margin:4,errorCorrectionLevel:"M"}).then(result=>{if(active)setQr(result)}).catch(()=>{if(active)setError("QR generation failed")});return()=>{active=false};},[invitation]);
  async function perform(action:()=>Promise<void>){setBusy(true);setError("");setNotice("");try{await action()}catch(e){setError(errorText(e))}finally{setBusy(false)}}
  function openEvent(id:string){setEventId(id);setCollectionId("");setInvitation(null);setNotice("");setError("");}
  async function upload(items:QueueItem[]){
    if(!collection)return;
    await perform(async()=>{
      for(const item of items){
        setQueue(previous=>previous.map(q=>q.id===item.id?{...q,status:"uploading",error:undefined}:q));
        try{const preview=await makePreview(item.file);const form=new FormData();
          form.set("collectionId",collection.id);form.set("assetId",item.id);form.set("photo",item.file);form.set("preview",preview,"preview.jpg");
          await request(form);setUploadVerified(true);setQueue(previous=>previous.map(q=>q.id===item.id?{...q,status:"done"}:q));
        }catch(e){setQueue(previous=>previous.map(q=>q.id===item.id?{...q,status:"failed",error:errorText(e)}:q));}
      }
      await refreshAssets(collection.id);await refresh();
    });
  }
  async function selectFiles(files:File[]){
    if(!collection||!files.length)return;
    await perform(async()=>{
      const current=await request<{assets:Asset[]}>(undefined,collection.id);
      setAssets(current.assets);
      if(files.length>200||files.some(f=>!f.size||f.size>10*1024*1024||!["image/jpeg","image/png","image/webp"].includes(f.type)))throw Error("Select up to 200 JPEG, PNG or WebP files, each at most 10 MB.");
      const hashes:string[]=[];
      for(const file of files){
        const bytes=await crypto.subtle.digest("SHA-256",await file.arrayBuffer());
        hashes.push(Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,"0")).join(""));
      }
      const plan=planRecovery(hashes,current.assets);
      if(current.assets.length+plan.filter(p=>!p.skip&&!p.existing).length>200)throw Error("Pilot collection limit: 200 distinct photos.");
      const items:QueueItem[]=files.flatMap((file,i)=>plan[i].skip?[]:[{id:plan[i].id,file,status:"waiting"}]);
      setQueue(items);
      setNotice((files.length-items.length)+" already archived or duplicate files skipped. "+items.length+" ready to upload or resume.");
    });
  }
  const ready=assets.filter(a=>a.status==="ready").length;
  const expired=Boolean(collection?.expiresAt&&Date.parse(collection.expiresAt)<=Date.now());
  const field="w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm";
  const copy=async(value:string)=>{try{await navigator.clipboard.writeText(value);setNotice("Copied.")}catch{setError("Clipboard unavailable. Select and copy the displayed text.")}};
  return <div className="max-w-6xl space-y-5">
    <header className="flex flex-wrap items-start justify-between gap-3"><div><p className="eyebrow text-gold">Private delivery · Existing pilot</p><h2 className="font-display text-4xl">Existing event archive</h2><p className="mt-2 text-sm text-muted-foreground">Archive originals on Google Drive. Share only approved collections with clients and attendees.</p></div><button className="studio-secondary" disabled={busy||checking} onClick={()=>void perform(async()=>{await refresh()})}><RefreshCw className="size-4"/>Refresh</button></header>
    {error&&<p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">{error}</p>}
    {notice&&<p role="status" className="rounded-lg bg-green-50 p-3 text-sm text-green-800">{notice}</p>}
    {checking?<p role="status">Checking event storage…</p>:<section className="studio-panel space-y-3">
      <div className="flex flex-wrap items-center gap-3"><Cloud className="size-7 text-[#344b3d]"/><div className="flex-1"><h2 className="font-display text-xl">Google Drive archive</h2><p className="text-sm text-muted-foreground">{overview?.connection?overview.connection.name:overview?.configured?"Connect your studio Google account":"Storage configuration required"}</p></div>
      <button className="studio-primary" aria-describedby="event-storage-setup" disabled={busy||!overview?.configured} onClick={()=>void perform(async()=>{const r=await request<{url:string}>({action:"connect"});window.location.assign(r.url)})}>{overview?.connection?"Connect another account":"Connect Google Drive"}</button>
      {overview?.connection&&<button className="studio-secondary" disabled={busy||!overview.configured} onClick={()=>void perform(async()=>{const r=await request<{url:string}>({action:"reconnect"});window.location.assign(r.url)})}>Reconnect same account</button>}
      {overview?.connection&&<button className="studio-secondary" disabled={busy||!overview.configured} onClick={()=>void perform(async()=>{setHealth(null);const result=await request<ConnectionHealth>({action:"test"});setHealth(result);setNotice("Drive token refresh, archive access and private R2 verified: "+result.name)})}>Test connection</button>}</div>
      <p id="event-storage-setup" className="text-sm text-amber-900">{!overview?"Storage status could not load. Use Refresh to retry.":!overview.configured?"Owner setup required: "+(overview.configuration?.missing.join(", ")||"Google Drive OAuth, private R2 and gallery secret")+". Add the missing components in Cloudflare Pages → Settings → Production, then redeploy. Keep R2 private and secrets server-only.":!overview.connection?"Configuration is ready. Connect your studio Google account, then run Test connection.":"Run Test connection to verify offline authorisation, archive access and private R2 read/write permissions."}</p>
      {overview?.configuration&&<dl className="grid gap-2 text-sm sm:grid-cols-2" aria-label="Integration status">{[
        ["Google OAuth",overview.configuration.oauthConfigured?"Configured":"Missing "+[!overview.configuration.oauthClientIdConfigured&&"EVENT_DRIVE_CLIENT_ID",!overview.configuration.oauthClientSecretConfigured&&"EVENT_DRIVE_CLIENT_SECRET"].filter(Boolean).join(" and ")],
        ["Private R2",health?.health.privateR2Verified?"Read/write verified":overview.configuration.privateR2Bound?"Bound · run Test connection":"Missing STUDIO_PRIVATE_FILES binding"],
        ["Gallery secret",overview.configuration.gallerySecretConfigured?"Configured":"Set EVENT_GALLERY_SECRET to at least 32 random characters"],
        ["Google Drive",overview.connection?"Connection saved for "+overview.connection.name:"Connect the studio account"],
        ["Account authorised",health?.health.accountAuthorized?"Token refresh verified":"Run Test connection after connecting"],
        ["Storage quota",health?.quota?.usage!==undefined?(Number(health.quota.usage)/1e9).toFixed(2)+" GB used"+(health.quota.limit?" of "+(Number(health.quota.limit)/1e9).toFixed(2)+" GB":" (no account limit reported)"):"Not yet retrieved · run Test connection"],
        ["Upload service",uploadVerified?"Verified by a completed upload in this session":health?"Ready for a test upload":overview.configured&&overview.connection?"Run Test connection, then upload a test photo":"Complete setup and connect Drive"],
        ["AI Studio",overview.configuration.deliveryReady?"Available for stored event collections":"Requires private R2 and a valid gallery secret"],
      ].map(([label,status])=><div key={label} className="rounded-lg border border-stone-200 p-3"><dt className="font-medium">{label}</dt><dd className="break-words text-muted-foreground">{status}</dd></div>)}</dl>}
      {health&&<p className="text-xs text-muted-foreground">Connection checked {new Date(health.health.checkedAt).toLocaleString()}. Quota and authorisation can change; repeat the check before a new upload batch.</p>}
      <p className="text-xs text-muted-foreground">Uses the dedicated Rajmoti-Memories-Testing folder and reuses it for the same account. No unrelated Drive files are requested. Private R2 copies serve customer downloads; archive originals are retained.</p>
    </section>}
    <div className="grid gap-4 lg:grid-cols-[280px_minmax(0,1fr)]">
      <aside className="studio-panel space-y-4">
        <h2 className="font-display text-xl">Your events</h2>
        <form className="space-y-2" onSubmit={e=>{e.preventDefault();void perform(async()=>{const result=await request<{id:string}>({action:"create",name,date});await refresh();openEvent(result.id);setName("");setDate("")})}}>
          <label className="block text-sm">Event name<input className={field} required maxLength={100} value={name} onChange={e=>setName(e.target.value)} placeholder="Patel wedding"/></label>
          <label className="block text-sm">Event date<input type="date" className={field} value={date} onChange={e=>setDate(e.target.value)}/></label>
          <button className="studio-primary w-full" aria-describedby="event-create-help" disabled={busy||!overview?.configured||!overview?.connection||!name.trim()}><Plus className="size-4"/>Create event</button>
          <p id="event-create-help" className="text-xs text-muted-foreground">{!overview?.configured?"Complete the storage setup above to create events.":!overview.connection?"Connect Google Drive to create an event.":!name.trim()?"Enter an event name to continue.":"The event will have its own folder in the dedicated Drive archive."}</p>
        </form>
        <div className="space-y-1">{[...(overview?.events||[])].sort((a,b)=>b.createdAt.localeCompare(a.createdAt)).map(e=><button key={e.id} disabled={busy} aria-pressed={e.id===eventId} className={"w-full rounded-lg border p-3 text-left "+(e.id===eventId?"bg-[#e8eee5] border-[#344b3d]":"border-stone-200 bg-white")} onClick={()=>openEvent(e.id)}><strong className="block text-sm break-words">{e.name}</strong><small>{e.date||"Date not set"}</small></button>)}</div>
      </aside>
      <section className="studio-panel min-w-0 space-y-4">
        {!selected?<div className="py-14 text-center"><FolderOpen className="mx-auto size-10 text-[#344b3d]"/><h2 className="mt-3 font-display text-2xl">Choose or create an event</h2><p className="text-sm text-muted-foreground">Organise photos into customer-specific folders before sharing.</p></div>:<>
          <div><h2 className="font-display text-2xl break-words">{selected.name}</h2><p className="text-sm text-muted-foreground">Each collection has its own Drive folder, gallery link and access code.</p></div>
          <form className="flex flex-wrap items-end gap-2" onSubmit={e=>{e.preventDefault();void perform(async()=>{const result=await request<Collection>({action:"collection",eventId,name:collectionName});await refresh();setCollectionId(result.id);setCollectionName("")})}}><label className="flex-1 min-w-40 text-sm">Collection / client folder<input className={field} value={collectionName} required maxLength={100} onChange={e=>setCollectionName(e.target.value)} placeholder="Bride's family · approved photos"/></label><button className="studio-primary" disabled={busy||!collectionName.trim()}><Plus className="size-4"/>Add folder</button></form>
          <div className="flex flex-wrap gap-2">{collections.map(c=><button key={c.id} disabled={busy} aria-pressed={c.id===collectionId} className={"rounded-lg border px-3 py-2 text-sm "+(c.id===collectionId?"bg-[#e8eee5] border-[#344b3d]":"border-stone-200")} onClick={()=>setCollectionId(c.id)}>{c.name} · {c.published&&Date.parse(c.expiresAt||"")>Date.now()?"Shared":"Private"}</button>)}</div>
          {collection&&<>
            <div className="grid gap-3 sm:grid-cols-2"><div className="rounded-xl border border-stone-200 bg-white p-4"><Images className="size-5"/><p className="mt-2 text-sm">Archived and delivery-ready</p><strong className="text-3xl">{ready}</strong><p className="text-xs text-muted-foreground">Pilot maximum 200 photos per folder</p></div><div className="rounded-xl border border-stone-200 bg-white p-4"><ShieldCheck className="size-5"/><p className="mt-2 text-sm">Access</p><strong>{collection.published&&!expired?"Published · code required":"Private draft / expired"}</strong>{collection.expiresAt&&<p className="text-xs">{new Date(collection.expiresAt).toLocaleString()}</p>}</div></div>
            <div className="rounded-xl border border-dashed border-stone-300 p-4 space-y-2"><h3 className="font-medium">Upload approved photographs</h3><p className="text-xs text-muted-foreground">JPEG, PNG or WebP, up to 10 MB each. Original bytes go to Drive; a private delivery copy and preview go to R2. Revoke a published link before adding photos.</p>
              <input ref={fileInput} type="file" accept="image/jpeg,image/png,image/webp" multiple disabled={busy||collection.published} className="block max-w-full text-sm" onChange={e=>{const files=Array.from(e.target.files||[]);e.currentTarget.value="";void selectFiles(files)}}/>
              <p className="text-xs text-muted-foreground">After a browser restart, select the same files again. Verified uploads are skipped; pending uploads reuse their saved identifiers. Recovery is at file boundaries, not partial-byte transfers.</p>
              <button className="studio-primary" disabled={busy||collection.published||!queue.some(q=>q.status==="waiting"||q.status==="failed")} onClick={()=>void upload(queue.filter(q=>q.status==="waiting"||q.status==="failed"))}><Upload className="size-4"/>Upload / retry pending</button>
              {queue.length>0&&<div aria-live="polite" className="max-h-40 overflow-auto space-y-1 text-xs">{queue.map(q=><p key={q.id} className="break-all">{q.file.name} · {q.status}{q.error?" — "+q.error:""}</p>)}</div>}
            </div>
            {assets.length>0&&<details className="rounded-lg border border-stone-200 p-3"><summary className="cursor-pointer text-sm font-medium">Uploaded files ({assets.length})</summary><div className="max-h-44 overflow-auto text-xs space-y-1 mt-2">{assets.map(a=><p key={a.id} className="break-all">{a.name} · {a.status} · {(a.bytes/1e6).toFixed(2)} MB{a.checksumVerified?" · SHA-256 verified":""}</p>)}</div></details>}
            <div className="rounded-lg border border-stone-200 p-3 space-y-2"><h3 className="font-medium text-sm">Storage review</h3><button className="studio-secondary" disabled={busy} onClick={()=>void perform(async()=>{setStorageReview(await request({action:"storage_review",collectionId}))})}>Check delivery storage</button>{storageReview&&<p className="text-xs">Ready originals: {(storageReview.originalDeliveryBytes/1e6).toFixed(1)} MB (catalogue estimate). Drive checksum verified: {storageReview.archiveVerifiedCount}/{storageReview.readyCount}. Expired, verified bytes for manual review: {(storageReview.reviewBytes/1e6).toFixed(1)} MB. Nothing is deleted.</p>}</div>
            <EventVision key={collection.id} collectionId={collection.id} assets={assets} disabled={busy}/>
            <div className="rounded-xl border border-stone-200 bg-white p-4 space-y-3"><h3 className="font-display text-xl flex gap-2 items-center"><QrCode className="size-5"/>Private invitation</h3><p className="text-sm text-muted-foreground">Share a collection only with the intended recipients. The QR opens a code entry screen; it does not identify people automatically.</p>
              <label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={approved} disabled={busy} onChange={e=>setApproved(e.target.checked)}/><span>I have approved every photograph in this collection for the intended customer or group.</span></label>
              <label className="block text-sm">Access duration (days)<input type="number" min={1} max={90} step={1} className={field} value={days} disabled={busy} onChange={e=>setDays(Number(e.target.value))}/></label>
              <div className="flex flex-wrap gap-2"><button className="studio-primary" disabled={busy||!Number.isInteger(days)||days<1||days>90||!approved||!ready||assets.some(a=>a.status!=="ready")} onClick={()=>void perform(async()=>{const result=await request<Invitation>({action:"publish",collectionId,approved:true,days});setInvitation(result);await refresh();setNotice("New private link created. Copy the access code now.")})}>{collection.published?"Rotate access code":"Publish private link"}</button>{collection.published&&<button className="studio-secondary" disabled={busy} onClick={()=>{if(!window.confirm("Revoke access immediately? Originals remain in Drive."))return;void perform(async()=>{await request({action:"revoke",collectionId});setInvitation(null);setQr("");await refresh();setNotice("Gallery access revoked.")})}}>Revoke access</button>}</div>
              {invitation&&<div className="rounded-lg bg-[#f2f5ef] p-3 space-y-3"><p className="text-xs">Expires {new Date(invitation.expiresAt).toLocaleString()}. The code is shown only at creation; rotate it if lost.</p><label className="text-sm block">Private link<input readOnly className={field} value={invitation.url}/></label><label className="text-sm block">Access code<input readOnly className={field+" font-mono"} value={invitation.code}/></label><div className="flex flex-wrap gap-2"><button className="studio-secondary" onClick={()=>void copy(invitation.url)}><Copy className="size-4"/>Copy link</button><button className="studio-secondary" onClick={()=>void copy(invitation.code)}><Copy className="size-4"/>Copy code</button><button className="studio-secondary" onClick={()=>void copy("Rajmoti Studio private photographs\n"+invitation.url+"\nAccess code: "+invitation.code)}><Copy className="size-4"/>Copy client message</button><a className="studio-secondary" href={invitation.url} target="_blank" rel="noreferrer"><ExternalLink className="size-4"/>Open gallery</a></div>{qr&&<div className="text-center"><img className="mx-auto w-44 rounded-lg bg-white" alt="Private event invitation QR" src={qr}/><a className="inline-block mt-2 text-sm underline" href={qr} download="rajmoti-event-qr.png">Download printable QR</a><p className="text-xs text-muted-foreground">Send the access code separately to authorised attendees.</p></div>}</div>}
            </div>
          </>}
        </>}
      </section>
    </div>
  </div>;
}
