import { json } from "../../_lib/security.js";

// No credentials, customer data, database queries or Render wake-ups on this public path.
export function onRequestGet({ env }) {
  const version = env.EVENT_STORAGE_KEY_VERSION || "v1";
  const storageKey =
    env["EVENT_STORAGE_KEY_" + version.toUpperCase()] ||
    (version === "v1" ? env.EVENT_GALLERY_SECRET : "");
  const ready = Boolean(
    env.EVENT_ENGINE_V2_ENABLED === "true" &&
    (env.SUPABASE_URL || env.VITE_SUPABASE_URL) &&
    env.SUPABASE_SERVICE_ROLE_KEY &&
    /^v[1-9][0-9]{0,2}$/.test(version) &&
    storageKey.length >= 32 &&
    env.CLOUD_PROCESSOR_URL &&
    env.CLOUD_PROCESSOR_SECRET?.length >= 32 &&
    env.CLOUD_RECONCILE_SECRET?.length >= 32 &&
    env.CLOUD_RECONCILE_SECRET !== env.CLOUD_PROCESSOR_SECRET &&
    env.CLOUD_RECONCILE_SECRET !== env.SUPABASE_SERVICE_ROLE_KEY
  );
  return json({ genesis: ready ? "configured" : "unavailable" }, ready ? 200 : 503);
}
