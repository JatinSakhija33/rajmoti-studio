import {readFileSync} from "node:fs";
import test from "node:test";
import assert from "node:assert/strict";
import { randomCode, signature, checkCode, session, checkSession, encrypt, decrypt, validImage, deliveryKey, escapeHtml, available } from "../functions/_lib/event-galleries.js";
const env={EVENT_GALLERY_SECRET:"test-only-"+ "x".repeat(48)};
const id=crypto.randomUUID();
test("random collection code and session are scoped, expire and revoke",async()=>{
 const code=randomCode();assert.match(code,/^[A-Za-z0-9_-]{22}$/);
 assert.notEqual(code,randomCode());
 const c={id,published:true,expiresAt:new Date(Date.now()+600000).toISOString(),codeHash:await signature(env,"gallery-code",id+"."+code)};
 assert.equal(await checkCode(env,c,code),true);
 assert.equal(await checkCode(env,c,randomCode()),false);
 const ticket=await session(env,c);
 assert.equal(await checkSession(env,c,ticket),true);
 assert.equal(await checkSession(env,{...c,id:crypto.randomUUID()},ticket),false);
 assert.equal(await checkSession(env,{...c,published:false},ticket),false);
 assert.equal(await checkSession(env,{...c,codeHash:await signature(env,"gallery-code",id+"."+randomCode())},ticket),false);
 assert.equal(await checkSession(env,c,ticket,Date.now()+700000),false);
 assert.equal(available({...c,expiresAt:new Date(0).toISOString()}),false);
});
test("encrypted tokens round trip and tamper fails",async()=>{
 const value=await encrypt(env,"dummy-refresh-token");
 assert.equal(await decrypt(env,value),"dummy-refresh-token");
 await assert.rejects(()=>decrypt({...env,EVENT_GALLERY_SECRET:"different".repeat(8)},value));
});
test("delivery keys constrained, basic media checks and escaping",()=>{
 const asset=crypto.randomUUID();
 assert.match(deliveryKey(id,asset,"preview"),/\/preview$/);
 assert.throws(()=>deliveryKey("../other",asset,"original"));
 assert.equal(validImage(new Uint8Array(readFileSync(new URL("./helpers/synthetic-photo.jpg",import.meta.url))).buffer,"image/jpeg"),true);
 assert.equal(validImage(new Uint8Array([60,115,99]).buffer,"image/jpeg"),false);
 assert.equal(escapeHtml('<script>"&'),"&lt;script&gt;&quot;&amp;");
});
