import packages from "../../src/lib/session-packages.json";
import { EventCatalogue, deliveryError } from "./event-catalogue.js";
import { mergeSessionCatalogue, SESSION_SETTING_KEY } from "../../shared/session-catalogue.js";

const indiaClock = new Intl.DateTimeFormat("sv-SE", {
  timeZone:"Asia/Kolkata", year:"numeric", month:"2-digit", day:"2-digit", hour:"2-digit", minute:"2-digit",
});
export const sessionsReady = (env) => Boolean(env.TURNSTILE_SITE_KEY && env.TURNSTILE_SECRET_KEY &&
  env.ORDER_UPLOAD_SECRET?.length >= 32 && (env.SUPABASE_URL || env.VITE_SUPABASE_URL) && env.SUPABASE_SERVICE_ROLE_KEY);
export const bookingDb = (env) => new EventCatalogue(env);
export const bookingGrant = (id) => "session-" + id;

// Read with the public key so the server charges exactly what visitors are shown.
export async function loadSessionCatalogue(env) {
  const url = (env.SUPABASE_URL || env.VITE_SUPABASE_URL || "").replace(/\/$/, "");
  const apikey = env.SUPABASE_PUBLISHABLE_KEY || env.VITE_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !apikey) return packages;
  const response = await fetch(url + "/rest/v1/settings?select=value&key=eq." + SESSION_SETTING_KEY, { headers: { apikey } });
  if (!response.ok) throw deliveryError("Package prices are unavailable. Please try again.", 503);
  return mergeSessionCatalogue(packages, (await response.json())[0]?.value);
}

export function sessionPrice(id, gown, catalogue = packages) {
  const item = catalogue.find((entry) => entry.id === id);
  if (!item || (gown && !item.gownPrice)) throw deliveryError("Choose a valid package and add-on.");
  return {item,total:item.price + (gown ? item.gownPrice : 0)};
}

export async function availableSlots(db, date, now = new Date()) {
  const [today,currentTime] = indiaClock.format(now).split(" ");
  const day = new Date(date + "T00:00:00Z");
  const limit = new Date(today + "T00:00:00Z");
  limit.setUTCDate(limit.getUTCDate()+365);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(day.getTime()) ||
      day.toISOString().slice(0,10) !== date || date < today || day > limit)
    throw deliveryError("Choose a date within the next year.");
  const query = (table, params) => db.request(table + "?" + new URLSearchParams(params));
  const [slots,blocked,hours,bookings] = await Promise.all([
    query("booking_slots",{select:"id,label,start_time,end_time",active:"eq.true",order:"sort_order"}),
    query("booking_blocked_dates",{select:"all_day,blocked_slots",date:"eq."+date}),
    query("booking_hours",{select:"open,blocks",day_of_week:"eq."+day.getUTCDay()}),
    query("bookings",{select:"start_time,end_time",session_date:"eq."+date,deleted_at:"is.null",status:"neq.cancelled"}),
  ]);
  if (blocked.some((row) => row.all_day) || hours[0]?.open === false) return [];
  const blocks=hours[0]?.blocks;
  return slots.filter(({id,label,start_time,end_time}) =>
    (date > today || start_time.slice(0,5) > currentTime) &&
    (!Array.isArray(blocks) || !blocks.length || blocks.some(({start,end}) =>
      typeof start === "string" && typeof end === "string" && start_time.slice(0,5)>=start.slice(0,5) && end_time.slice(0,5)<=end.slice(0,5))) &&
    !blocked.some((row) => row.blocked_slots?.includes(id) || row.blocked_slots?.includes(label) || row.blocked_slots?.includes(start_time.slice(0,5))) &&
    !bookings.some((row) => !row.start_time || !row.end_time || (start_time < row.end_time && end_time > row.start_time))
  ).map(({id,label,start_time,end_time}) => ({id,label,start_time,end_time}));
}
