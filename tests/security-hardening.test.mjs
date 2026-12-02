import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  assertOrigin,readLimitedJson,readLimitedFormData,requireOwner,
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
