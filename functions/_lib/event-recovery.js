// Per-file recovery uses content hashes, not names, and never saves customer images to browser storage.
export function recoveryId(hash){
 if(typeof hash!=="string"||!/^[a-f0-9]{64}$/.test(hash))throw Error("Invalid SHA-256");
 const h=hash.slice(0,32);
 return h.slice(0,8)+"-"+h.slice(8,12)+"-4"+h.slice(13,16)+"-"+((parseInt(h[16],16)&3)|8).toString(16)+h.slice(17,20)+"-"+h.slice(20,32);
}
export function planRecovery(hashes,assets){
 const existing=new Map();
 for(const a of assets){
  if(!a.sha256)continue;
  const old=existing.get(a.sha256);
  if(!old||a.status==="ready")existing.set(a.sha256,a);
 }
 const seen=new Set();
 return hashes.map(hash=>{
  const a=existing.get(hash),duplicate=seen.has(hash);
  seen.add(hash);
  return {id:a?.id??recoveryId(hash),skip:duplicate||a?.status==="ready",duplicate,existing:Boolean(a)};
 });
}
export function sameDriveAccount(connection,user){
 if(!user?.permissionId||typeof user.permissionId!=="string")return false;
 if(connection.permissionId)return connection.permissionId===user.permissionId;
 // Legacy records only saved display name/email. Never match on display name.
 return typeof connection.name==="string"&&connection.name.includes("@")&&typeof user.emailAddress==="string"&&connection.name.toLowerCase()===user.emailAddress.toLowerCase();
}
export function expiration(days,now=Date.now()){
 if(!Number.isInteger(days)||days<1||days>90)throw Error("Choose 1–90 days");
 return new Date(now+days*86400000).toISOString();
}
export function retentionReport(c,assets,now=Date.now()){
 const expired=c.published===true&&Number.isFinite(Date.parse(c.expiresAt))&&Date.parse(c.expiresAt)<=now;
 const ready=assets.filter(a=>a.status==="ready"),verified=ready.filter(a=>a.checksumVerified===true);
 // Report only. Never infer deletability from expiry alone or mutate storage.
 return {assetCount:assets.length,readyCount:ready.length,archiveVerifiedCount:verified.length,originalDeliveryBytes:ready.reduce((n,a)=>n+a.bytes,0),expired,reviewBytes:expired?verified.reduce((n,a)=>n+a.bytes,0):0,automaticDeletion:false};
}
