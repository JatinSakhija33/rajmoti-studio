import { oauthConfiguration, driveCallbackPath } from "../../_lib/storage-connections.js";
import { failure, json, requireOwner } from "../../_lib/security.js";

export async function onRequestGet({ request, env }) {
  try {
    await requireOwner(request, env);
  } catch (error) {
    return failure(error.message, error.status || 500);
  }

  let orders = "binding-missing";
  if (env.ORDER_DB) {
    try {
      await env.ORDER_DB.prepare(
        "SELECT (SELECT verified_paid_paise FROM orders LIMIT 1), (SELECT slot_index FROM order_photos LIMIT 1), (SELECT verified_at FROM order_payments LIMIT 1)",
      ).first();
      orders = "ready";
    } catch {
      orders = "unavailable";
    }
  }
  let backendUrl = null;
  try {
    const configured = new URL(env.SUPABASE_URL || env.VITE_SUPABASE_URL);
    if (configured.protocol === "https:" && !configured.username && !configured.password)
      backendUrl = configured.origin;
  } catch {
    /* Report an unavailable server configuration. */
  }
  const privateGalleryEnabled = env.EVENT_ENGINE_V2_ENABLED === "true";
  const version = env.EVENT_STORAGE_KEY_VERSION || "v1";
  const encryptionSecret =
    env["EVENT_STORAGE_KEY_" + version.toUpperCase()] ||
    (version === "v1" ? env.EVENT_GALLERY_SECRET : "");
  const encryptionReady =
    /^v[1-9][0-9]{0,2}$/.test(version) &&
    typeof encryptionSecret === "string" &&
    encryptionSecret.length >= 32;
  const catalogueReady = Boolean(
    backendUrl &&
    env.SUPABASE_SERVICE_ROLE_KEY &&
    (env.SUPABASE_PUBLISHABLE_KEY || env.VITE_SUPABASE_PUBLISHABLE_KEY),
  );
  const providers = {};
  for (const provider of ["drive", "onedrive"]) {
    let oauthReady = false;
    try {
      oauthConfiguration(env, provider, new URL(request.url).origin);
      oauthReady = true;
    } catch {
      /* OAuth setup is incomplete. */
    }
    const missing = [];
    if (!privateGalleryEnabled)
      missing.push("Validated private gallery schema and deployment flag");
    if (!catalogueReady) missing.push("Server event catalogue configuration");
    if (!encryptionReady) missing.push("Server-only storage encryption key");
    if (!oauthReady) missing.push("Provider OAuth application configuration");
    let callbackPath = null;
    try {
      callbackPath = provider === "drive" ? driveCallbackPath(env) : "/api/storage/callback/onedrive";
    } catch {
      // An invalid server override must be corrected before showing a setup URL.
    }
    providers[provider] = { canConnect: missing.length === 0, missing, callbackPath };
  }
  return json({
    orders,
    backendUrl,
    privateDelivery: { enabled: privateGalleryEnabled, providers, r2Optional: true },
    giftPhotoStorage: Boolean(env.ORDER_PHOTOS),
    studioPhotoStorage: Boolean(env.STUDIO_PRIVATE_FILES),
  });
}
