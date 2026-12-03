// Keep this algorithm in sync with the server recovery contract; tests exercise the server helper.
type RecoveryAsset={id:string;sha256?:string;status:string};
export function planRecovery(hashes:string[],assets:RecoveryAsset[]){
 const existing=new Map<string,RecoveryAsset>();
 for(const a of assets){if(!a.sha256)continue;const old=existing.get(a.sha256);if(!old||a.status==="ready")existing.set(a.sha256,a);}
 const seen=new Set<string>();
 return hashes.map(hash=>{
  const a=existing.get(hash),duplicate=seen.has(hash);seen.add(hash);
  if(!/^[a-f0-9]{64}$/.test(hash))throw Error("Invalid SHA-256");
  const h=hash.slice(0,32),id=h.slice(0,8)+"-"+h.slice(8,12)+"-4"+h.slice(13,16)+"-"+((parseInt(h[16],16)&3)|8).toString(16)+h.slice(17,20)+"-"+h.slice(20,32);
  return {id:a?.id??id,skip:duplicate||a?.status==="ready",existing:Boolean(a)};
 });
}
