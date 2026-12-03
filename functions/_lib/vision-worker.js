import * as g from "./event-galleries.js";
const key=id=>g.PREFIX+"vision-worker/"+g.validId(id)+".json";
export async function issueWorker(env,id,now=Date.now()){
 const token=g.b64(crypto.getRandomValues(new Uint8Array(32))),expiresAt=new Date(now+12*3600000).toISOString();
 const old=await g.read(env,key(id));
 await g.write(env,key(id),{hash:await g.signature(env,"vision-worker",id+"."+token),expiresAt,revoked:false},old?.etag??null);
 return {token,expiresAt,collectionId:id};
}
export async function revokeWorker(env,id){
 const old=await g.read(env,key(id));
 if(old)await g.write(env,key(id),{...old.data,revoked:true},old.etag);
}
export async function workerAccess(env,id,token,now=Date.now()){
 if(typeof token!=="string"||!/^[A-Za-z0-9_-]{43}$/.test(token))throw g.fail("Invalid worker credential",401);
 const r=await g.read(env,key(id));
 if(!r||r.data.revoked||!(Date.parse(r.data.expiresAt)>now)||!await g.verify(env,"vision-worker",id+"."+token,r.data.hash))throw g.fail("Worker credential expired or revoked",401);
}
