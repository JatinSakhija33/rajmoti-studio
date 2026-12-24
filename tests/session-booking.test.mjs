import { test } from "node:test";
import assert from "node:assert/strict";
import { availableSlots, sessionPrice } from "../functions/_lib/session-booking.js";
import { onRequestGet as availability } from "../functions/api/session-availability.js";
import { onRequestGet as getBooking, onRequestPost as submitBooking } from "../functions/api/session-bookings.js";

test("studio rates are authoritative and Jetpur availability excludes closed and occupied times", async () => {
  assert.equal(sessionPrice("baby-one-theme", false).total, 800);
  assert.equal(sessionPrice("baby-three-themes", false).total, 2500);
  assert.equal(sessionPrice("baby-outdoor", false).total, 6500);
  assert.equal(sessionPrice("newborn-first-year", false).total, 10500);
  assert.equal(sessionPrice("maternity-studio", false).total, 4000);
  assert.equal(sessionPrice("maternity-studio", true).total, 4500);
  assert.equal(sessionPrice("maternity-outdoor", true).total, 7000);
  assert.throws(() => sessionPrice("baby-one-theme", true));
  const simulate = (tables) => ({ request: async (path) => tables[path.split("?")[0]] ?? [] });
  const now = new Date("2026-12-18T07:00:00Z"); // 12:30 pm in Jetpur
  const open = { id:"kept",label:"3 PM",start_time:"15:00:00",end_time:"16:00:00" };
  const tables = {
    booking_slots: [open,{...open,id:"old",start_time:"10:00:00",end_time:"11:00:00"},
      {...open,id:"overlap",start_time:"16:00:00",end_time:"17:00:00"}],
    bookings:[{start_time:"16:30:00",end_time:"17:30:00"}],
    booking_hours:[{open:true,blocks:[{start:"10:00",end:"18:00"}]}],
  };
  assert.deepEqual(await availableSlots(simulate(tables),"2026-12-18",now),[open]);
  assert.deepEqual(await availableSlots(simulate({...tables,booking_blocked_dates:[{all_day:true}]}),"2026-12-18",now),[]);
  await assert.rejects(() => availableSlots(simulate(tables),"2026-02-31",now));
});

test("requests remain pending and only a confirmed studio booking exposes verified server-priced UPI instructions", async (t) => {
  const env = { SUPABASE_URL:"https://synthetic.invalid", SUPABASE_SERVICE_ROLE_KEY:"fixture", TURNSTILE_SITE_KEY:"fixture",
    TURNSTILE_SECRET_KEY:"fixture", ORDER_UPLOAD_SECRET:"synthetic-only-booking-secret-00000" };
  const saved = new Map();
  let booking;
  const original = globalThis.fetch;
  t.after(() => { globalThis.fetch = original; });
  globalThis.fetch = async (input, init = {}) => {
    const url = new URL(input);
    if (url.hostname === "challenges.cloudflare.com") return Response.json({success:true,hostname:"localhost"});
    if (url.pathname.endsWith("/booking_slots")) return Response.json([{id:"testslot",label:"3 PM",start_time:"15:00:00",end_time:"16:00:00"}]);
    if (url.pathname.endsWith("/inquiries")) {
      if (init.method === "POST") {
        const row = JSON.parse(init.body);
        saved.set(row.id,row);
        return Response.json([row],{status:201});
      }
      const row = saved.get(url.searchParams.get("id").slice(3));
      return Response.json(row ? [row] : []);
    }
    if (url.pathname.endsWith("/bookings")) return Response.json(booking ? [booking] : []);
    return Response.json([]);
  };
  const next = new Date(Date.now()+86400000*2).toISOString().slice(0,10);
  const requestId = crypto.randomUUID();
  const input = {requestId,packageId:"maternity-studio",gown:true,date:next,slot:"testslot",name:"Synthetic Customer",
    phone:"9876543210",payment:"upi",token:"fixture",total:1,status:"confirmed"};
  const newRequest = (body) => submitBooking({env,request:new Request("http://localhost/api/session-bookings",{
    method:"POST",headers:{Origin:"http://localhost","Content-Type":"application/json"},body:JSON.stringify(body),
  })});
  const available = await availability({env,request:new Request("http://localhost/api/session-availability?date="+next)});
  assert.equal((await available.json()).slots[0].id,"testslot");
  const submitted = await newRequest(input);
  assert.equal(submitted.status,201);
  assert.equal(saved.get(requestId).total_price,4500);
  assert.equal(saved.get(requestId).status,"new");
  const receipt = await submitted.json();
  assert.equal((await newRequest(input)).status,200);
  assert.equal((await newRequest({...input,name:"Different Customer"})).status,409);
  const read = (link) => getBooking({env,request:new Request("http://localhost/api/session-bookings?"+new URLSearchParams(link))});
  assert.deepEqual(await (await read(receipt)).json(),{status:"requested"});
  assert.equal((await read({...receipt,id:crypto.randomUUID()})).status,403);
  booking = {status:"confirmed",session_date:next,total_amount:4500,paid_amount:1000};
  const confirmed = await (await read(receipt)).json();
  assert.equal(confirmed.payment.amountPaise,350000);
  assert.equal(new URL(confirmed.payment.upiUri).searchParams.get("am"),"3500.00");
  booking.paid_amount=4500;
  assert.equal((await (await read(receipt)).json()).payment,null);
  booking.status="cancelled";
  assert.deepEqual(await (await read(receipt)).json(),{status:"closed"});
});
