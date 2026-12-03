import {ID,fail} from "./event-galleries.js";
export const VISION_VERSION="genesis-quality-v1";
const hex=/^[a-f0-9]{64}$/;
const metricLimits={laplacian:1040400,regional:1040400,tenengrad:130050,texture:255,shadow:1,highlight:1,median:255,contrast:255};
export function validateAnalysis(row,asset){
 if(!row||!asset||asset.status!=="ready"||!ID.test(row.id||"")||row.id!==asset.id||typeof row.sha256!=="string"||!hex.test(row.sha256)||row.sha256!==asset.sha256)throw fail("Analysis does not match an archived asset",409);
 const m=row.metrics;
 if(!m||typeof m!=="object"||Array.isArray(m)||typeof m.dhash!=="string"||!/^[a-f0-9]{16}$/.test(m.dhash))throw fail("Invalid quality metrics");
 const metrics={dhash:m.dhash};
 for(const [key,max] of Object.entries(metricLimits)){const n=m[key];if(typeof n!=="number"||!Number.isFinite(n)||n<0||n>max)throw fail("Invalid metric: "+key);metrics[key]=n;}
 if(metrics.shadow+metrics.highlight>1.000001)throw fail("Invalid histogram fractions");
 return {id:row.id,sha256:row.sha256,metrics};
}
export function reviewFlags(m){
 const flags=[];
 if(m.texture<8)flags.push("Low texture — sharpness uncertain");
 else if(m.regional<30)flags.push("Possible blur — review");
 if(m.shadow>.25)flags.push("Strong shadows — review style");
 if(m.highlight>.25)flags.push("Strong highlights — review style");
 return flags;
}
export function hamming(a,b){let v=BigInt("0x"+a)^BigInt("0x"+b),n=0;while(v){v&=v-1n;n++;}return n;}
// Ranking only within a candidate group. Scores are heuristic, not calibrated aesthetic scores.
export function qualityScore(m){
 const detail=Math.min(1,Math.log1p(m.regional)/Math.log1p(1000));
 const clipping=Math.min(1,m.shadow+m.highlight);
 return Math.round(100*(.7*detail+.3*(1-clipping)));
}
export function suggestions(rows){
 const ordered=[...rows].sort((a,b)=>qualityScore(b.metrics)-qualityScore(a.metrics)||a.id.localeCompare(b.id));
 const used=new Set(),groupInfo=new Map();
 for(const leader of ordered){
  if(used.has(leader.id))continue;
  // Anchor-based groups prevent transitive chain-merging. Low texture is ambiguous.
  const group=ordered.filter(x=>!used.has(x.id)&&(x.id===leader.id||x.sha256===leader.sha256||(x.metrics.texture>=8&&leader.metrics.texture>=8&&hamming(x.metrics.dhash,leader.metrics.dhash)<=5)));
  for(const member of group){used.add(member.id);groupInfo.set(member.id,{groupSize:group.length,groupLeader:leader.id,recommended:group.length>1&&member.id===leader.id});}
 }
 return rows.map(r=>({...r,flags:reviewFlags(r.metrics),qualityScore:qualityScore(r.metrics),...groupInfo.get(r.id),exactDuplicates:rows.filter(x=>x.id!==r.id&&x.sha256===r.sha256).map(x=>x.id),similarCandidates:rows.filter(x=>x.id!==r.id&&x.sha256!==r.sha256&&x.metrics.texture>=8&&r.metrics.texture>=8&&hamming(x.metrics.dhash,r.metrics.dhash)<=5).map(x=>x.id)}));
}

export function validateDecision(value){
 if(!["pick","review","reject","unreviewed"].includes(value))throw fail("Invalid review decision");
 return value;
}

export function highlightIds(rows,limit=20){
 // First include photographer picks, then one technically ranked candidate per similarity group.
 const sorted=[...rows].filter(r=>r.decision!=="reject").sort((a,b)=>(b.decision==="pick")-(a.decision==="pick")||b.qualityScore-a.qualityScore||a.id.localeCompare(b.id));
 const groups=new Set(),ids=[];
 for(const row of sorted){const key=row.groupLeader||row.id;if(groups.has(key))continue;groups.add(key);ids.push(row.id);if(ids.length>=limit)break;}
 return ids;
}
