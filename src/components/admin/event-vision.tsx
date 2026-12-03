import {useEffect,useState} from "react";
import {supabase} from "@/integrations/supabase/client";
type Asset={id:string;name:string;bytes:number;status:string;sha256?:string};
type Result={id:string;sha256:string;metrics:{laplacian:number;regional:number;tenengrad:number;texture:number;shadow:number;highlight:number;median:number;contrast:number;dhash:string};flags:string[];exactDuplicates:string[];similarCandidates:string[]};
const VERSION="genesis-quality-v1";
function saveJson(data:unknown,name:string){const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:"application/json"}));const a=document.createElement("a");a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
async function call(collectionId:string,body?:unknown){
 const {data}=await supabase.auth.getSession();if(!data.session)throw Error("Sign in as studio owner.");
 const r=await fetch("/api/owner/event-vision?collection="+encodeURIComponent(collectionId),{method:body?"POST":"GET",headers:{Authorization:"Bearer "+data.session.access_token,...(body?{"Content-Type":"application/json"}:{})},body:body?JSON.stringify(body):undefined,cache:"no-store"});
 const j=await r.json();if(!r.ok)throw Error(j.error||"Media intelligence unavailable");return j;
}
export function EventVision({collectionId,assets,disabled}:{collectionId:string;assets:Asset[];disabled:boolean}){
 const [rows,setRows]=useState<Result[]>([]),[notice,setNotice]=useState(""),[busy,setBusy]=useState(false),[loaded,setLoaded]=useState(false);
 const ready=assets.filter(a=>a.status==="ready"&&a.sha256);
 const current=rows.filter(r=>ready.some(a=>a.id===r.id&&a.sha256===r.sha256));
 async function refresh(){const j=await call(collectionId);if(!Array.isArray(j.results))throw Error("Invalid analysis response");setRows(j.results);setLoaded(true);}
 useEffect(()=>{let active=true;call(collectionId).then(j=>{if(active){if(Array.isArray(j.results)){setRows(j.results);setLoaded(true);}else setNotice("Invalid analysis response");}}).catch(e=>{if(active)setNotice(e.message||"Unable to read analysis");});return()=>{active=false};},[collectionId]);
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
  <label className="block text-sm">Import local analysis report<input className="block max-w-full text-xs mt-1" type="file" accept=".json,application/json" disabled={disabled||busy||!ready.length} onChange={e=>{const f=e.target.files?.[0];e.target.value="";if(f)void importReport(f)}}/></label>
  <p role="status" className="text-xs">{notice||"No processing is started automatically."}</p>
  {loaded&&<p className="text-sm font-medium">{current.length} / {ready.length} archived photographs analyzed · {current.filter(r=>r.flags.length).length} technical review candidates</p>}
  {current.length>0&&<div className="max-h-80 overflow-auto space-y-2">{current.map(r=><div key={r.id} className="rounded border p-2 text-sm"><strong className="break-all">{assets.find(a=>a.id===r.id)?.name}</strong><p>Regional detail: {r.metrics.regional.toFixed(1)} · shadows {(r.metrics.shadow*100).toFixed(1)}% · highlights {(r.metrics.highlight*100).toFixed(1)}%</p><p className="text-xs">{r.flags.length?r.flags.join(" · "):"No heuristic warnings"} · {r.exactDuplicates.length} exact matches · {r.similarCandidates.length} possible similar shots (review manually)</p></div>)}</div>}
  {current.length>0&&<button className="studio-secondary" onClick={()=>saveJson({version:VERSION,collectionId,results:current},"genesis-review-"+collectionId+".json")}>Export quality review</button>}
  <p className="text-xs text-muted-foreground">Pilot: 200 assets per collection. No automatic rejection, deletion, publishing, facial identification or semantic search.</p>
 </section>;
}
