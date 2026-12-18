import { availableSlots, bookingDb, sessionsReady } from "../_lib/session-booking.js";
import { failure, json } from "../_lib/security.js";

export async function onRequestGet({request,env}) {
  if (!sessionsReady(env)) return failure("Contact the studio to check available dates.",503);
  const date = new URL(request.url).searchParams.get("date");
  try {
    const slots = date ? await availableSlots(bookingDb(env),date) : [];
    return json({slots,siteKey:env.TURNSTILE_SITE_KEY});
  } catch (error) {
    return error?.status === 400 ? failure(error.message,400) : failure("Availability is unavailable. Contact the studio for a time.",503);
  }
}
