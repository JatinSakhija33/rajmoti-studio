import { deliveryError, uuid } from "./event-catalogue.js";
import { B2Storage } from "./providers/b2.js";
import { DriveStorage } from "./providers/drive.js";
import { OneDriveStorage } from "./providers/onedrive.js";
import { providerError, retrySeconds } from "./providers/common.js";
const encoder = new TextEncoder();
const base64 = (bytes) => btoa(String.fromCharCode(...bytes));
const unbase64 = (value) => Uint8Array.from(atob(value), (c) => c.charCodeAt(0));
function providerName(provider) {
  if (!["drive", "onedrive"].includes(provider))
    throw deliveryError("Unsupported storage provider");
  return provider;
}
async function encryptionKey(env, version) {
  const secret =
    env["EVENT_STORAGE_KEY_" + version.toUpperCase()] ||
    (version === "v1" ? env.EVENT_GALLERY_SECRET : null);
  if (!secret || secret.length < 32)
    throw deliveryError("The storage encryption key is unavailable.", 503);
  const digest = await crypto.subtle.digest(
    "SHA-256",
    encoder.encode("private-storage:" + version + "\0" + secret),
  );
  return crypto.subtle.importKey("raw", digest, "AES-GCM", false, ["encrypt", "decrypt"]);
}
export async function sealTokens(env, binding, value) {
  const version = env.EVENT_STORAGE_KEY_VERSION || "v1";
  if (!/^v[1-9][0-9]{0,2}$/.test(version))
    throw deliveryError("Invalid encryption key version", 503);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const cipher = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv, additionalData: encoder.encode(binding) },
    await encryptionKey(env, version),
    encoder.encode(JSON.stringify(value)),
  );
  return { version, iv: base64(iv), cipher: base64(new Uint8Array(cipher)) };
}
export async function openTokens(env, binding, envelope) {
  try {
    const bytes = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv: unbase64(envelope.iv), additionalData: encoder.encode(binding) },
      await encryptionKey(env, envelope.version),
      unbase64(envelope.cipher),
    );
    return JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    throw deliveryError("Stored authorization cannot be opened. Reconnect the account.", 503);
  }
}
export function driveCallbackPath(env) {
  const path = env.EVENT_DRIVE_CALLBACK_PATH || "/api/event-drive-callback";
  if (!["/api/storage/callback/drive", "/api/event-drive-callback"].includes(path))
    throw deliveryError("Choose one of the registered studio Drive callbacks.", 503);
  return path;
}
export function oauthConfiguration(env, provider, origin) {
  providerName(provider);
  const microsoft = provider === "onedrive";
  const clientId = microsoft ? env.EVENT_ONEDRIVE_CLIENT_ID : env.EVENT_DRIVE_CLIENT_ID;
  const clientSecret = microsoft ? env.EVENT_ONEDRIVE_CLIENT_SECRET : env.EVENT_DRIVE_CLIENT_SECRET;
  if (!clientId || !clientSecret)
    throw deliveryError("Configure the selected provider OAuth client first.", 503);
  const tenant = env.EVENT_ONEDRIVE_TENANT || "common";
  if (!/^(common|consumers|organizations|[a-f0-9-]{36})$/.test(tenant))
    throw deliveryError("Invalid Microsoft tenant configuration", 503);
  const base = "https://login.microsoftonline.com/" + tenant + "/oauth2/v2.0/";
  return {
    clientId,
    clientSecret,
    redirectUri:
      origin + (provider === "drive" ? driveCallbackPath(env) : "/api/storage/callback/onedrive"),
    authorizeUrl: microsoft ? base + "authorize" : "https://accounts.google.com/o/oauth2/v2/auth",
    tokenUrl: microsoft ? base + "token" : "https://oauth2.googleapis.com/token",
    scope: microsoft
      ? "offline_access User.Read Files.ReadWrite.AppFolder"
      : "https://www.googleapis.com/auth/drive.file" +
        (env.EVENT_DRIVE_IMPORT_SCOPE_ENABLED === "true"
          ? " https://www.googleapis.com/auth/drive.readonly"
          : ""),
  };
}
export async function exchangeProviderTokens(
  env,
  provider,
  parameters,
  origin = "https://rajmotistudio.in",
) {
  const config = oauthConfiguration(env, provider, origin);
  const response = await fetch(config.tokenUrl, {
    method: "POST",
    redirect: "error",
    body: new URLSearchParams({
      client_id: config.clientId,
      client_secret: config.clientSecret,
      ...parameters,
    }),
  });
  if (response.status === 429 || response.status === 503)
    throw providerError(
      "Provider authorization is temporarily limited.",
      429,
      retrySeconds(response.headers.get("Retry-After")),
    );
  if (!response.ok) {
    const detail = await response.json().catch(() => ({}));
    throw Object.assign(
      deliveryError("Provider authorization failed. Reconnect the account.", 401),
      { reconnect: detail.error === "invalid_grant" || detail.error === "invalid_client" },
    );
  }
  const result = await response.json();
  if (!result.access_token)
    throw deliveryError("Provider did not return usable authorization.", 503);
  return result;
}
export async function connectionToken(env, catalogue, connection) {
  const binding = connection.provider + ":" + uuid(connection.id);
  const current = await openTokens(env, binding, connection.encrypted_tokens);
  if (current.access_token && Date.parse(connection.token_expires_at) > Date.now() + 60000)
    return current.access_token;
  const claimed = await catalogue.rpc("event_claim_refresh_v2", {
    p_connection: connection.id,
    p_revision: connection.token_revision,
  });
  if (!claimed) throw deliveryError("Storage authorization is refreshing. Retry shortly.", 503, 2);
  const tokens = await openTokens(env, binding, claimed.encrypted_tokens);
  let next;
  try {
    next = await exchangeProviderTokens(env, connection.provider, {
      grant_type: "refresh_token",
      refresh_token: tokens.refresh_token,
    });
  } catch (error) {
    await catalogue
      .request(
        "storage_connections?id=eq." +
          connection.id +
          "&refresh_lease=eq." +
          claimed.refresh_lease +
          "&token_revision=eq." +
          claimed.token_revision,
        "PATCH",
        {
          refresh_lease: null,
          refresh_lease_until: null,
          ...(error.reconnect ? { status: "reconnect_required" } : {}),
        },
      )
      .catch(() => {});
    throw error;
  }
  const expires = new Date(
    Date.now() + Math.min(86400, Math.max(60, Number(next.expires_in) || 3600)) * 1000,
  ).toISOString();
  const envelope = await sealTokens(env, binding, {
    access_token: next.access_token,
    refresh_token: next.refresh_token || tokens.refresh_token,
  });
  const saved = await catalogue.rpc("event_finish_refresh_v2", {
    p_connection: connection.id,
    p_lease: claimed.refresh_lease,
    p_revision: claimed.token_revision,
    p_tokens: envelope,
    p_expires: expires,
  });
  if (!saved)
    throw deliveryError("Storage authorization changed. Retry or reconnect the account.", 503, 2);
  return next.access_token;
}
export async function storageForLocation(env, catalogue, location) {
  // R2 never activates because a binding happens to be present, or as an error fallback.
  if (location.provider === "b2") {
    if (env.MANAGED_B2_ENABLED !== "true")
      throw deliveryError(
        "Managed Backblaze storage awaits account validation and cost approval.",
        503,
      );
    const connection = await catalogue.connection(location.connection_id);
    if (connection.provider !== "b2")
      throw deliveryError("Storage location does not match its account.", 503);
    const credentials = await openTokens(
      env,
      "b2:" + uuid(connection.id),
      connection.encrypted_tokens,
    );
    return new B2Storage({
      endpoint: connection.capabilities.endpoint,
      bucket: connection.drive_id,
      tenantId: connection.root_id,
      accessKeyId: credentials.accessKeyId,
      secretAccessKey: credentials.secretAccessKey,
      onThrottle: (seconds) => catalogue.throttle(connection.id, seconds),
    });
  }
  if (!["drive", "onedrive"].includes(location.provider))
    throw deliveryError("This delivery location needs an explicit measured storage decision.", 503);
  const connection = await catalogue.connection(location.connection_id);
  if (connection.provider !== location.provider)
    throw deliveryError("Storage location does not match its account.", 503);
  let tokenPromise;
  const options = {
    token: () =>
      tokenPromise ||
      (tokenPromise = connectionToken(env, catalogue, connection).catch((error) => {
        tokenPromise = null;
        throw error;
      })),
    driveId: connection.drive_id,
    onThrottle: (seconds) => catalogue.throttle(connection.id, seconds),
  };
  return location.provider === "drive" ? new DriveStorage(options) : new OneDriveStorage(options);
}
