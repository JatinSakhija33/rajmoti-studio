import {createFileRoute,Link} from "@tanstack/react-router";
import {useEffect,useState} from "react";
import {supabase} from "@/integrations/supabase/client";
import {EventVision} from "@/components/admin/event-vision";

export const Route=createFileRoute("/admin/ai-studio")({
 head:()=>({meta:[{title:"AI Studio — Rajmoti Studio"},{name:"robots",content:"noindex,nofollow"}]}),
 component:AIStudio,
});
type Event={id:string;name:string};
type Collection={id:string;eventId:string;name:string};
type Asset={id:string;name:string;bytes:number;status:string;sha256?:string};
type Overview={configured:boolean;configuration?:{deliveryReady:boolean;missing:string[]};events:Event[];collections:Collection[]};
async function load(collection?:string){
 const {data}=await supabase.auth.getSession();
 if(!data.session)throw Error("Sign in again as studio owner.");
 const r=await fetch("/api/owner/event-galleries"+(collection?"?collection="+encodeURIComponent(collection):""),{headers:{Authorization:"Bearer "+data.session.access_token},cache:"no-store"});
 if(!r.headers.get("content-type")?.includes("application/json"))throw Error("Event service unavailable");
 const j=await r.json();if(!r.ok)throw Error(j.error||"Could not load events");return j;
}
function AIStudio(){
 const [overview,setOverview]=useState<Overview|null>(null),[collectionId,setCollectionId]=useState(""),[assets,setAssets]=useState<Asset[]>([]),[error,setError]=useState(""),[busy,setBusy]=useState(true);
 useEffect(()=>{let active=true;load().then(j=>{if(active){if(!Array.isArray(j.events)||!Array.isArray(j.collections))throw Error("Invalid event service response");setOverview(j);}}).catch(e=>{if(active)setError(e.message)}).finally(()=>{if(active)setBusy(false)});return()=>{active=false};},[]);
 useEffect(()=>{let active=true;setAssets([]);if(collectionId){setBusy(true);setError("");load(collectionId).then(j=>{if(active){if(!Array.isArray(j.assets))throw Error("Invalid asset list");setAssets(j.assets);}}).catch(e=>{if(active)setError(e.message)}).finally(()=>{if(active)setBusy(false)});}return()=>{active=false};},[collectionId]);
 return <div className="max-w-6xl space-y-5">
  <header className="flex flex-wrap justify-between gap-3"><div><p className="eyebrow text-gold">Genesis Vision · Studio pilot</p><h1 className="font-display text-4xl">AI Studio</h1><p className="mt-2 text-sm text-muted-foreground">Review quality, similar photographs and your own selections using the existing event catalogue.</p></div><Link to="/admin/events" className="studio-secondary">Manage events and uploads</Link></header>
  {error&&<p role="alert" className="text-sm text-red-800">{error}</p>}
  {!overview&&busy&&<p role="status">Loading event catalogue…</p>}
  {overview&&!(overview.configuration?.deliveryReady??overview.configured)&&<section className="studio-panel">AI Studio needs private storage. <Link to="/admin/events" className="underline">Open Event galleries for component status and setup actions.</Link></section>}
  {(overview?.configuration?.deliveryReady??overview?.configured)&&overview&&<section className="studio-panel space-y-2"><label className="block text-sm">Event collection<select className="block w-full rounded border p-2 mt-1" value={collectionId} onChange={e=>setCollectionId(e.target.value)}><option value="">Choose a collection</option>{overview.collections.map(c=><option key={c.id} value={c.id}>{overview.events.find(e=>e.id===c.eventId)?.name||"Event"} — {c.name}</option>)}</select></label><p className="text-xs text-muted-foreground">The same stored analysis and review decisions appear in both AI Studio and Events.{!overview.collections.length&&" Create an event collection and upload approved photos from Event galleries to begin."}</p></section>}
  {collectionId&&!busy&&!error&&<EventVision key={collectionId} collectionId={collectionId} assets={assets} disabled={false}/>}
  <section className="studio-panel"><h2 className="font-display text-xl">Capability status</h2><p className="text-sm mt-2">Available in this pilot: local image quality analysis, exact-hash and perceptual similarity candidates, photographer review and export. Automatic background processing, semantic search, ceremony classification, learned editing and video analysis are not enabled.</p></section>
 </div>;
}
