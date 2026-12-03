import {useEffect,useState} from "react";
import {supabase} from "@/integrations/supabase/client";
type Asset={id:string;name:string;bytes:number;status:string;sha256?:string};
type Result={id:string;sha256:string;metrics:{laplacian:number;regional:number;tenengrad:number;texture:number;shadow:number;highlight:number;median:number;contrast:number;dhash:string};flags:string[];exactDuplicates:string[];similarCandidates:string[];decision?:"pick"|"review"|"reject"|"unreviewed";qualityScore?:number;groupSize?:number;groupLeader?:string;recommended?:boolean};
const VERSION="genesis-quality-v1";
function saveJson(data:unknown,name:string){const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:"application/json"}));const a=document.createElement("a");a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
async function call(collectionId:string,body?:unknown){
 const {data}=await supabase.auth.getSession();if(!data.session)throw Error("Sign in as studio owner.");
 const r=await fetch("/api/owner/event-vision?collection="+encodeURIComponent(collectionId),{method:body?"POST":"GET",headers:{Authorization:"Bearer "+data.session.access_token,...(body?{"Content-Type":"application/json"}:{})},body:body?JSON.stringify(body):undefined,cache:"no-store"});
 const j=await r.json();if(!r.ok)throw Error(j.error||"Media intelligence unavailable");return j;
}
export function EventVision({collectionId,assets,disabled}:{collectionId:string;assets:Asset[];disabled:boolean}){
 const [rows,setRows]=useState<Result[]>([]),[notice,setNotice]=useState(""),[busy,setBusy]=useState(false),[loaded,setLoaded]=useState(false);
 const [highlightIds,setHighlightIds]=useState<string[]>([]);
 const [worker,setWorker]=useState<{token:string;expiresAt:string}|null>(null);
 const [selected,setSelected]=useState(""),[preview,setPreview]=useState(""),[filter,setFilter]=useState("all");
 const [comparison,setComparison]=useState(""),[comparisonPreview,setComparisonPreview]=useState(""),[sort,setSort]=useState("score");
 const ready=assets.filter(a=>a.status==="ready"&&a.sha256);
 const current=rows.filter(r=>ready.some(a=>a.id===r.id&&a.sha256===r.sha256));
 async function refresh(){const j=await call(collectionId);if(!Array.isArray(j.results))throw Error("Invalid analysis response");setRows(j.results);setHighlightIds(Array.isArray(j.highlightIds)?j.highlightIds:[]);setLoaded(true);}
 useEffect(()=>{let active=true;call(collectionId).then(j=>{if(active){if(Array.isArray(j.results)){setRows(j.results);setHighlightIds(Array.isArray(j.highlightIds)?j.highlightIds:[]);setLoaded(true);}else setNotice("Invalid analysis response");}}).catch(e=>{if(active)setNotice(e.message||"Unable to read analysis");});return()=>{active=false};},[collectionId]);
 useEffect(()=>{
  let active=true,objectUrl="";
  setPreview("");
  if(selected)void (async()=>{
   const {data}=await supabase.auth.getSession();if(!data.session)throw Error("Sign in again");
   const r=await fetch("/api/owner/event-vision?collection="+encodeURIComponent(collectionId)+"&preview="+encodeURIComponent(selected),{headers:{Authorization:"Bearer "+data.session.access_token},cache:"no-store"});
   if(!r.ok||!r.headers.get("content-type")?.startsWith("image/jpeg"))throw Error("Private preview unavailable");
   const blob=await r.blob();if(active){objectUrl=URL.createObjectURL(blob);setPreview(objectUrl);}
  })().catch(e=>{if(active)setNotice(e.message)});
  return()=>{active=false;if(objectUrl)URL.revokeObjectURL(objectUrl);};
 },[selected,collectionId]);
 useEffect(()=>{
  let active=true,objectUrl="";setComparisonPreview("");
  if(comparison&&comparison!==selected)void (async()=>{
   const {data}=await supabase.auth.getSession();if(!data.session)throw Error("Sign in again");
   const r=await fetch("/api/owner/event-vision?collection="+encodeURIComponent(collectionId)+"&preview="+encodeURIComponent(comparison),{headers:{Authorization:"Bearer "+data.session.access_token},cache:"no-store"});
   if(!r.ok||!r.headers.get("content-type")?.startsWith("image/jpeg"))throw Error("Comparison preview unavailable");
   const blob=await r.blob();if(active){objectUrl=URL.createObjectURL(blob);setComparisonPreview(objectUrl);}
  })().catch(e=>{if(active)setNotice(e.message)});
  return()=>{active=false;if(objectUrl)URL.revokeObjectURL(objectUrl);};
 },[comparison,selected,collectionId]);
 async function decide(id:string,decision:string){
  setBusy(true);setNotice("");
  try{await call(collectionId,{action:"decision",collectionId,id,decision});await refresh();}
  catch(e){setNotice(e instanceof Error?e.message:"Decision failed");}
  finally{setBusy(false);}
 }
 const shown=current.filter(r=>filter==="all"||(filter==="flagged"?r.flags.length>0:filter==="recommended"?r.recommended===true:filter==="highlights"?highlightIds.includes(r.id):(r.decision||"unreviewed")===filter)).sort((a,b)=>sort==='score'?(b.qualityScore??0)-(a.qualityScore??0):String(assets.find(x=>x.id===a.id)?.name||'').localeCompare(String(assets.find(x=>x.id===b.id)?.name||'')));
 const picked=current.filter(r=>r.decision==="pick");
 async function importReport(file:File){
  setBusy(true);setNotice("");
  try{
   if(file.size>256000)throw Error("Report exceeds pilot size");
   const j=JSON.parse(await file.text());
   if(j.version!==VERSION||j.collectionId!==collectionId||!Array.isArray(j.results)||j.results.length<1||j.results.length>200)throw Error("Choose a report generated for this collection.");
   let saved=0;
   for(let i=0;i<j.results.length;i+=10){await call(collectionId,{version:VERSION,collectionId,results:j.results.slice(i,i+10)});saved=Math.min(i+10,j.results.length);setNotice(saved+" of "+j.results.length+" analysis records saved.");}
   await refresh();
  }catch(e){setNotice(e instanceof Error?e.message:"Import failed");try{await refresh()}catch{/* retain error */}}
  finally{setBusy(false);}
 }
 return <section className="rounded-xl border border-stone-200 bg-white p-4 space-y-3">
  <h3 className="font-display text-xl">Media intelligence · Local quality review</h3>
  <p className="text-sm text-muted-foreground">Export the asset manifest, run the Genesis Vision local analyzer on the original event folder, then import its report. No AI service or upload of local files is required for analysis. Scores are technical heuristics, not artistic judgments.</p>
  <div className="flex flex-wrap gap-2">
   <button className="studio-secondary" disabled={disabled||busy||!ready.length} onClick={()=>saveJson({version:VERSION,collectionId,assets:ready.map(a=>({id:a.id,sha256:a.sha256,bytes:a.bytes}))},"genesis-manifest-"+collectionId+".json")}>Export analysis manifest</button>
   <button className="studio-secondary" disabled={busy||disabled} onClick={()=>{setBusy(true);refresh().catch(e=>setNotice(e.message)).finally(()=>setBusy(false));}}>Refresh results</button>
  </div>
  <details className="rounded border p-3 space-y-2"><summary className="cursor-pointer font-medium text-sm">Connect local analyzer (optional)</summary><p className="text-xs">Issue a 12-hour credential scoped to this collection. The Windows worker fetches its manifest and submits analysis results directly; it cannot download photos, change selections or access other collections. Rotate or revoke when done.</p>
   <div className="flex flex-wrap gap-2"><button className="studio-secondary" disabled={busy||disabled||!ready.length} onClick={()=>{setBusy(true);call(collectionId,{action:"issue_worker",collectionId}).then(j=>setWorker(j)).catch(e=>setNotice(e.message)).finally(()=>setBusy(false));}}>Issue / rotate worker code</button><button className="studio-secondary" disabled={busy||disabled} onClick={()=>{setBusy(true);call(collectionId,{action:"revoke_worker",collectionId}).then(()=>{setWorker(null);setNotice("Worker credential revoked.")}).catch(e=>setNotice(e.message)).finally(()=>setBusy(false));}}>Revoke worker code</button></div>
   {worker&&<div className="space-y-1"><p className="text-xs">Collection ID: {collectionId}</p><label className="block text-xs">Worker code<input readOnly type="password" value={worker.token} className="block w-full border rounded p-1"/></label><button className="studio-secondary" onClick={()=>navigator.clipboard.writeText(worker.token).then(()=>setNotice("Copied worker code. Keep it private.")).catch(()=>setNotice("Clipboard unavailable."))}>Copy code</button><p className="text-xs">Expires {new Date(worker.expiresAt).toLocaleString()}.</p></div>}
   <a className="underline text-xs" href="https://github.com/JatinSakhija33/rajmoti-studio/blob/main/docs/GENESIS_VISION_WORKER.md" target="_blank" rel="noreferrer">Windows setup instructions</a>
  </details>
  <label className="block text-sm">Import local analysis report<input className="block max-w-full text-xs mt-1" type="file" accept=".json,application/json" disabled={disabled||busy||!ready.length} onChange={e=>{const f=e.target.files?.[0];e.target.value="";if(f)void importReport(f)}}/></label>
  <p role="status" className="text-xs">{notice||"No processing is started automatically."}</p>
  {loaded&&<p className="text-sm font-medium">{current.length} / {ready.length} archived photographs analyzed · {current.filter(r=>r.flags.length).length} technical review candidates</p>}
  {current.length>0&&<div className="space-y-3">
   <div className="flex flex-wrap items-center gap-2"><label className="text-sm">Review filter <select className="border rounded p-1" value={filter} onChange={e=>setFilter(e.target.value)}><option value="all">All</option><option value="flagged">Technical warnings</option><option value="recommended">Suggested group picks</option><option value="highlights">Top 20 technical highlights</option><option value="unreviewed">Unreviewed</option><option value="pick">Picked</option><option value="review">Review later</option><option value="reject">Not selected</option></select></label><label className="text-xs">Sort <select className="border rounded p-1" value={sort} onChange={e=>setSort(e.target.value)}><option value="score">Technical score</option><option value="filename">Filename</option></select></label><span className="text-xs">{picked.length} picked</span></div>
   {selected&&<div className="rounded-lg bg-stone-100 p-3 space-y-2" tabIndex={0} aria-label="Photo review keyboard controls" onKeyDown={e=>{
      if(busy||disabled||e.target!==e.currentTarget)return;
      const index=shown.findIndex(r=>r.id===selected);
      if(e.key==="ArrowRight"||e.key==="ArrowLeft"){e.preventDefault();const next=shown[index+(e.key==="ArrowRight"?1:-1)];if(next){setSelected(next.id);setComparison("");}}
      else if(e.key.toLowerCase()==="p"){e.preventDefault();void decide(selected,"pick")}
      else if(e.key.toLowerCase()==="r"){e.preventDefault();void decide(selected,"review")}
      else if(e.key.toLowerCase()==="x"){e.preventDefault();void decide(selected,"reject")}
   }}>
    <p className="text-xs">Focus this panel for keyboard shortcuts: ←/→ move · P pick · R review · X not selected</p>
    <label className="text-xs">Compare with <select className="border rounded p-1 max-w-full" value={comparison} onChange={e=>setComparison(e.target.value)}><option value="">No comparison</option>{current.filter(r=>r.id!==selected).map(r=><option key={r.id} value={r.id}>{assets.find(a=>a.id===r.id)?.name}{current.find(x=>x.id===selected)?.similarCandidates.includes(r.id)?" (similar candidate)":""}</option>)}</select></label>
    <div className={"grid gap-2 "+(comparison&&comparison!==selected?"sm:grid-cols-2":"")}><div><p className="text-xs break-all">{assets.find(a=>a.id===selected)?.name}</p>{preview?<img src={preview} alt="Selected private photograph" className="mx-auto max-h-80 max-w-full object-contain"/>:<p className="text-sm">Private preview loading or unavailable</p>}</div>
     {comparison&&comparison!==selected&&<div><p className="text-xs break-all">{assets.find(a=>a.id===comparison)?.name}</p>{comparisonPreview?<img src={comparisonPreview} alt="Comparison photograph" className="mx-auto max-h-80 max-w-full object-contain"/>:<p className="text-sm">Comparison loading or unavailable</p>}</div>}
    </div>
   </div>}
   <div className="max-h-96 overflow-auto space-y-2">{shown.map(r=><div key={r.id} className="rounded border p-2 text-sm">
    <button className="font-semibold break-all text-left underline" onClick={()=>{setSelected(r.id);setComparison("")}}>{assets.find(a=>a.id===r.id)?.name}</button>
    {r.recommended&&<p className="font-medium text-xs text-[#344b3d]">Suggested best technical shot in group of {r.groupSize} · verify manually</p>}
    <p>Technical score: {r.qualityScore??"—"} / 100 · Regional detail: {r.metrics.regional.toFixed(1)} · shadows {(r.metrics.shadow*100).toFixed(1)}% · highlights {(r.metrics.highlight*100).toFixed(1)}%</p>
    <p className="text-xs">{r.flags.length?r.flags.join(" · "):"No heuristic warnings"} · {r.exactDuplicates.length} exact matches · {r.similarCandidates.length} possible similar shots (review manually)</p>
    <div className="flex flex-wrap gap-1 mt-1">{(["pick","review","reject","unreviewed"] as const).map(d=><button key={d} disabled={busy||disabled} className={"border rounded px-2 py-1 text-xs "+((r.decision||"unreviewed")===d?"bg-[#e8eee5] border-[#344b3d]":"")} aria-pressed={(r.decision||"unreviewed")===d} onClick={()=>void decide(r.id,d)}>{d==="pick"?"Pick":d==="review"?"Review later":d==="reject"?"Not selected":"Reset"}</button>)}</div>
   </div>)}</div>
   {highlightIds.length>0&&<button className="studio-secondary" onClick={()=>saveJson({collectionId,assets:highlightIds.filter(id=>current.some(r=>r.id===id)).map(id=>({id,name:assets.find(a=>a.id===id)?.name})),method:"technical-diversity-v1",requiresReview:true},"genesis-highlight-candidates-"+collectionId+".json")}>Export highlight candidates</button>}
   {picked.length>0&&<button className="studio-secondary" onClick={()=>saveJson({collectionId,assets:picked.map(r=>({id:r.id,sha256:r.sha256,name:assets.find(a=>a.id===r.id)?.name}))},"genesis-picked-"+collectionId+".json")}>Export picked asset list</button>}
  </div>}
  {current.length>0&&<button className="studio-secondary" onClick={()=>saveJson({version:VERSION,collectionId,results:current},"genesis-review-"+collectionId+".json")}>Export quality review</button>}
  <p className="text-xs text-muted-foreground">Pilot: 200 assets per collection. Decisions only mark review status; they never delete or publish photographs. No facial identification or semantic search.</p>
 </section>;
}
