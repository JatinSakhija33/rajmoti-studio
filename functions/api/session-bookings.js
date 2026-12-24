import { assertOrigin, buildUpiUri, clean, failure, json, readLimitedJson, signTracking, UPI_CONFIG, validTracking, verifyTurnstile } from "../_lib/security.js";
import { uuid } from "../_lib/event-catalogue.js";
import { availableSlots, bookingDb, bookingGrant, loadSessionCatalogue, sessionPrice, sessionsReady } from "../_lib/session-booking.js";

export async function onRequestPost({request,env}) {
  if (!sessionsReady(env)) return failure("Online requests are unavailable. Please contact the studio.",503);
  try {
    assertOrigin(request);
    const raw = await readLimitedJson(request,4096);
    const id = uuid(raw.requestId);
    const gown = raw.gown === true;
    const {item,total} = sessionPrice(raw.packageId,gown,await loadSessionCatalogue(env));
    // shownTotal is only compared, never charged.
    if (raw.shownTotal !== undefined && raw.shownTotal !== total)
      return failure("The price for this package has changed. Refresh the page and try again.",409);
    const name = clean(raw.name,120);
    const phone = clean(raw.phone,25).replace(/[\s()+-]/g,"");
    const themes = clean(raw.themes,300);
    const date = clean(raw.date,10);
    const payment = raw.payment;
    if (name.length < 2 || !/^(?:91)?[6-9]\d{9}$/.test(phone) || !["upi","studio"].includes(payment))
      return failure("Enter your name, a valid Indian mobile number and a payment preference.");
    try { await verifyTurnstile(request,env,raw.token); }
    catch { return failure("Complete the verification check and try again.",403); }
    const db = bookingDb(env);
    const wanted = {packageId:item.id,gown,payment,slotId:raw.slot,themes};
    const receipt = async (status) => json({
      status:"requested",id,token:await signTracking(bookingGrant(id),env.ORDER_UPLOAD_SECRET),
    },status);
    const retry = async () => {
      const [saved] = await db.request("inquiries?" + new URLSearchParams({
        id:"eq."+id,select:"name,phone,session_date,answers",limit:"1",
      }));
      if (!saved) return null;
      if (saved.name !== name || saved.phone !== phone || saved.session_date !== date ||
          Object.entries(wanted).some(([key,value]) => saved.answers?.[key] !== value))
        return failure("This booking reference is already in use.",409);
      return receipt(200);
    };
    const existing = await retry();
    if (existing) return existing;
    const slot = (await availableSlots(db,date)).find((candidate) => candidate.id === raw.slot);
    if (!slot) return failure("This time is unavailable. Choose another slot.",409);
    const message = [item.name, gown && "Designer gown rental", themes && "Themes: "+themes,
      "Preferred slot: "+slot.label, payment === "upi" ? "Payment preference: Direct UPI after confirmation" : "Payment preference: At the studio"].filter(Boolean).join("\n");
    const rows = await db.request("inquiries?on_conflict=id","POST",{
      id, name, phone, session_date:date, session_slot:slot.label, event_date:date, service_type:item.category,
      category_label:item.name, status:"new", message, total_price:total,
      answers:{...wanted,slotStart:slot.start_time,slotEnd:slot.end_time},
    },"resolution=ignore-duplicates,return=representation");
    return rows?.length ? receipt(201) : (await retry()) || failure("Please retry the booking request.",503);
  } catch (error) {
    return error?.status && error.status < 500 ? failure(error.message,error.status) :
      failure("Could not send the request. Please try again or contact the studio.",503);
  }
}

export async function onRequestGet({request,env}) {
  if (!sessionsReady(env)) return failure("Booking status is unavailable.",503);
  try {
    const params = new URL(request.url).searchParams;
    const id = uuid(params.get("id"));
    if (!await validTracking(params.get("token"),bookingGrant(id),env.ORDER_UPLOAD_SECRET))
      return failure("This private booking link is invalid or expired.",403);
    const db = bookingDb(env);
    const query = (table, filters) => db.request(table + "?" + new URLSearchParams(filters));
    const [inquiry] = await query("inquiries",{select:"status,answers",id:"eq."+id,limit:"1"});
    if (!inquiry) return failure("Request not found.",404);
    const [booking] = await query("bookings",{select:"status,session_date,start_time,total_amount,paid_amount",
      inquiry_id:"eq."+id,deleted_at:"is.null",order:"created_at.desc",limit:"1"});
    if (["cancelled","closed"].includes(inquiry.status) || booking?.status === "cancelled") return json({status:"closed"});
    if (booking?.status !== "confirmed") return json({status:booking?.status === "completed" ? "completed" : "requested"});
    const totalPaise = Math.round(Number(booking.total_amount)*100);
    const paidPaise = Math.round(Number(booking.paid_amount)*100);
    const amount = totalPaise - paidPaise;
    const reference = "SESSION-" + id.slice(0,8).toUpperCase();
    const payment = inquiry.answers?.payment === "upi" && Number.isSafeInteger(amount) && paidPaise >= 0 && amount>0
      ? {amountPaise:amount,payeeVpa:UPI_CONFIG.payeeVpa,beneficiaryName:UPI_CONFIG.payeeName,
        upiUri:buildUpiUri({amountPaise:amount,publicRef:reference,note:"Rajmoti Studio session "+reference})} : null;
    return json({status:"confirmed",reference,date:booking.session_date,time:booking.start_time,payment});
  } catch (error) {
    return error?.status === 400 ? failure("Invalid booking request.",400) : failure("Booking status is temporarily unavailable.",503);
  }
}
