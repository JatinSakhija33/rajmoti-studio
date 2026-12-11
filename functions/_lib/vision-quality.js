import {ID,fail} from "./event-galleries.js";
export const VISION_VERSION="genesis-quality-v1";
const hex=/^[a-f0-9]{64}$/;
const metricLimits={laplacian:1040400,regional:1040400,tenengrad:130050,texture:255,shadow:1,highlight:1,median:255,contrast:255};
export function validateAnalysis(row,asset){
 if(!row||!asset||asset.status!=="ready"||!ID.test(row.id||"")||row.id!==asset.id||typeof row.sha256!=="string"||!hex.test(row.sha256)||row.sha256!==asset.sha256)throw fail("Analysis does not match an archived asset",409);
 return {id:row.id,sha256:row.sha256,metrics:validateMetrics(row.metrics)};
}
export function validateMetrics(m){
 if(!m||typeof m!=="object"||Array.isArray(m)||typeof m.dhash!=="string"||!/^[a-f0-9]{16}$/.test(m.dhash))throw fail("Invalid quality metrics");
 const metrics={dhash:m.dhash};
 for(const [key,max] of Object.entries(metricLimits)){const n=m[key];if(typeof n!=="number"||!Number.isFinite(n)||n<0||n>max)throw fail("Invalid metric: "+key);metrics[key]=n;}
 if(metrics.shadow+metrics.highlight>1.000001)throw fail("Invalid histogram fractions");
 return metrics;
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
export function suggestions(rows){
 return rows.map(r=>({...r,flags:reviewFlags(r.metrics),exactDuplicates:rows.filter(x=>x.id!==r.id&&x.sha256===r.sha256).map(x=>x.id),similarCandidates:rows.filter(x=>x.id!==r.id&&x.sha256!==r.sha256&&hamming(x.metrics.dhash,r.metrics.dhash)<=5).map(x=>x.id)}));
}

export function validateDecision(value){
 if(!["pick","review","reject","unreviewed"].includes(value))throw fail("Invalid review decision");
 return value;
}
