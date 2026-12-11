import { requireOwner, failure } from "./security.js";
export const deliveryError = (message, status = 400, retryAfter) =>
  Object.assign(new Error(message), { status, retryAfter });
export const uuid = (value) => {
  if (
    typeof value !== "string" ||
    !/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(value)
  )
    throw deliveryError("Invalid identifier");
  return value;
};
export const publicCode = (value) => {
  if (typeof value !== "string" || !/^[a-f0-9]{32}$/.test(value))
    throw deliveryError("Invalid event code");
  return value;
};
export function requirePrivateGallery(env) {
  if (env.EVENT_ENGINE_V2_ENABLED !== "true")
    throw deliveryError(
      "Private provider delivery awaits schema verification and staging approval.",
      503,
    );
}
export function privateFailure(error) {
  const response = failure(
    error?.status && error.status < 500
      ? error.message
      : error?.status === 503
        ? error.message
        : "Private gallery request failed. Retry or contact the studio.",
    error?.status || 500,
  );
  if (error?.retryAfter) response.headers.set("Retry-After", String(error.retryAfter));
  return response;
}
export class EventCatalogue {
  constructor(env, bearer) {
    this.env = env;
    this.url = (env.SUPABASE_URL || env.VITE_SUPABASE_URL || "").replace(/\/$/, "");
    this.key = bearer
      ? env.SUPABASE_PUBLISHABLE_KEY || env.VITE_SUPABASE_PUBLISHABLE_KEY
      : env.SUPABASE_SERVICE_ROLE_KEY;
    if (!this.url || !this.key)
      throw deliveryError("Event database credentials are not configured.", 503);
    this.headers = {
      apikey: this.key,
      Authorization: bearer || "Bearer " + this.key,
      "Content-Type": "application/json",
    };
  }
  async request(path, method = "GET", body, prefer) {
    const response = await fetch(this.url + "/rest/v1/" + path, {
      method,
      headers: { ...this.headers, ...(prefer ? { Prefer: prefer } : {}) },
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    });
    if (!response.ok)
      throw deliveryError(
        response.status === 409
          ? "The record changed. Refresh and retry."
          : "Event database is unavailable or its schema is not ready.",
        response.status === 409 ? 409 : 503,
      );
    if (response.status === 204) return null;
    return response.json();
  }
  rpc(name, args) {
    return this.request("rpc/" + name, "POST", args);
  }
  async connection(id) {
    const rows = await this.request(
      "storage_connections?" +
        new URLSearchParams({ id: "eq." + uuid(id), select: "*", limit: "1" }),
    );
    if (!rows?.[0] || rows[0].status !== "connected")
      throw deliveryError("Reconnect the selected storage account.", 503);
    const delay = Math.ceil((Date.parse(rows[0].throttled_until) - Date.now()) / 1000);
    if (delay > 0)
      throw deliveryError("The storage provider is cooling down. Retry later.", 429, delay);
    return rows[0];
  }
  async throttle(id, seconds) {
    return this.rpc("event_throttle_connection_v2", { p_connection: uuid(id), p_seconds: seconds });
  }
}
export async function ownerCatalogue(request, env) {
  requirePrivateGallery(env);
  await requireOwner(request, env);
  const bearer = request.headers.get("Authorization");
  if (!bearer?.startsWith("Bearer ")) throw deliveryError("Sign in with the studio account.", 401);
  return new EventCatalogue(env, bearer);
}
export const randomSecret = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(32)), (v) =>
    v.toString(16).padStart(2, "0"),
  ).join("");
export const hashSecret = async (value) =>
  Array.from(
    new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value))),
    (v) => v.toString(16).padStart(2, "0"),
  ).join("");
