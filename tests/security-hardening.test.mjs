import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  assertOrigin,readLimitedJson,readLimitedFormData,requireOwner,validTracking,signTracking,json,
} from "../functions/_lib/security.js";
import { fixture,giftBody,request,stubExternalServices } from "./helpers/gift-fixture.mjs";
import { onRequestPost as createOrder } from "../functions/api/orders.js";
import { onRequestPost as verifyPayment } from "../functions/api/owner/orders/[id]/payments.js";

test("CSRF: missing or foreign Origin fails closed; exact same origin passes", () => {
  for(const headers of [{},{"Origin":"https://evil.example"},{"Origin":"null"}]) {
    assert.throws(()=>assertOrigin(new Request("https://rajmotistudio.in/api/orders",{headers})),/origin/i);
  }
  assert.doesNotThrow(()=>assertOrigin(new Request("https://rajmotistudio.in/api/orders",{headers:{Origin:"https://rajmotistudio.in"}})));
});

test("JSON parser blocks oversized, non-JSON and non-object requests",async()=>{
  const base="http://localhost/api/owner/orders";
  await assert.rejects(()=>readLimitedJson(new Request(base,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({data:"x".repeat(512)})}),128),e=>e.status===413);
  await assert.rejects(()=>readLimitedJson(new Request(base,{method:"POST",headers:{"Content-Type":"text/plain"},body:"{}"}),128),e=>e.status===415);
  await assert.rejects(()=>readLimitedJson(new Request(base,{method:"POST",headers:{"Content-Type":"application/json"},body:"[]"}),128),e=>e.status===400);
});
test("multipart cannot bypass limits by omitting Content-Length",async()=>{
  const form=new FormData();form.set("photo",new File([new Uint8Array(2000)],"test.jpg",{type:"image/jpeg"}));
  const req=new Request("http://localhost/api/orders/id/photos",{method:"POST",body:form});
  await assert.rejects(()=>readLimitedFormData(req,1024),e=>e.status===413);
});
test("anonymous users cannot access owner operations",async()=>{
  const f=fixture();try{
    await assert.rejects(()=>requireOwner(new Request("http://localhost/api/owner/orders"),f.env));
    const denied=await verifyPayment({request:request("/api/owner/orders/"+crypto.randomUUID()+"/payments",{action:"verify_upi"},false),env:f.env,params:{id:crypto.randomUUID()}});
    assert.notEqual(denied.status,200);
  }finally{f.close()}
});
test("negative and forged price/quantities remain rejected by server",async()=>{
  const f=fixture();const restore=stubExternalServices();try{
    const base=giftBody();for(const qty of [-2,0,1.5,100000]){
      const r=await createOrder({request:request("/api/orders",{...base,quote:[{...base.quote[0],quantity:qty}]}),env:f.env});
      assert.notEqual(r.status,201);
    }
    assert.equal(f.sqlite.prepare("SELECT COUNT(*) n FROM orders").get().n,0);
  }finally{restore();f.close()}
});
test("owner payment verification rejects amounts larger than the outstanding balance",async()=>{
 const f=fixture();const restore=stubExternalServices();try{
  const create=await createOrder({request:request("/api/orders",giftBody()),env:f.env});
  assert.equal(create.status,201);
  const result=await create.json();
  const paymentId=f.sqlite.prepare("SELECT id FROM order_payments").get().id;
  const response=await verifyPayment({
    request:request("/api/owner/orders/"+result.id+"/payments",
      {action:"verify_upi",bankChecked:true,paymentId,amountPaise:55001,utr:"QA987654321098"},true),
    env:f.env,params:{id:result.id},
  });
  assert.equal(response.status,409);
  assert.equal(f.sqlite.prepare("SELECT verified_paid_paise n FROM orders WHERE id=?").get(result.id).n,0);
  assert.equal(f.sqlite.prepare("SELECT status FROM order_payments WHERE id=?").get(paymentId).status,"pending_verification");
 }finally{restore();f.close()}
});
test("OAuth callback refuses state-controlled redirect and uses atomic consumption",()=>{
 const src=readFileSync(new URL("../src/routes/api/public/google-contacts/callback.ts",import.meta.url),"utf8");
 assert.match(src,/const back = url\.origin;/);
 assert.match(src,/\.delete\(\)[\s\S]*?\.eq\("state", state\)[\s\S]*?\.select\("state"\)/);
 assert.doesNotMatch(src,/const back = \(origin \|\|/);
});

test("SQLite trigger prevents overpayment even from a competing/direct database writer",()=>{
 const f=fixture();try{
  const id=crypto.randomUUID();
  f.sqlite.prepare("INSERT INTO orders(id,request_key,customer_name,phone,service_type,total_amount_paise) VALUES(?,?,?,?,?,?)")
    .run(id,crypto.randomUUID(),"QA test","9876543210","Photo gifting",10000);
  f.sqlite.prepare("INSERT INTO order_payments(id,order_id,attempt_ref,amount_paise,status) VALUES(?,?,?,?,'verified')")
    .run(crypto.randomUUID(),id,"first",8000);
  assert.throws(()=>f.sqlite.prepare("INSERT INTO order_payments(id,order_id,attempt_ref,amount_paise,status) VALUES(?,?,?,?,'verified')")
    .run(crypto.randomUUID(),id,"second",2001),/exceed order total/);
  f.sqlite.prepare("INSERT INTO order_payments(id,order_id,attempt_ref,amount_paise,status) VALUES(?,?,?,?,'pending_verification')")
    .run(crypto.randomUUID(),id,"pending",3000);
  assert.throws(()=>f.sqlite.prepare("UPDATE order_payments SET status='verified' WHERE attempt_ref='pending'").run(),/exceed order total/);
  assert.equal(f.sqlite.prepare("SELECT COALESCE(SUM(amount_paise),0) n FROM order_payments WHERE status='verified'").get().n,8000);
 }finally{f.close()}
});

test("order grant expires and never authorizes another order",async()=>{
 const key=Array.from({length:48},(_,i)=>String.fromCharCode(65+(i%26))).join("");
 const id=crypto.randomUUID(),other=crypto.randomUUID();
 const issued=await signTracking(id,key);
 assert.equal(await validTracking(issued,id,key),true);
 assert.equal(await validTracking(issued,other,key),false);
 const now=Date.now;
 try{Date.now=()=>now()+31*24*60*60*1000;assert.equal(await validTracking(issued,id,key),false);}
 finally{Date.now=now;}
});
test("JSON APIs disable caching, indexing, framing and referer disclosure",()=>{
 const response=json({ok:true});
 assert.match(response.headers.get("Cache-Control")||"",/no-store/);
 assert.equal(response.headers.get("Referrer-Policy"),"no-referrer");
 assert.match(response.headers.get("X-Robots-Tag")||"",/noindex/);
 assert.match(response.headers.get("Content-Security-Policy")||"",/frame-ancestors 'none'/);
});
