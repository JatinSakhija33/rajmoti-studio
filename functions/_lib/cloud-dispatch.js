import { ensureCloudWorkerSession } from "./event-worker.js";

const b64u = (bytes) =>
  btoa(String.fromCharCode(...new Uint8Array(bytes)))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replaceAll("=", "");

function pemToArrayBuffer(pem) {
  const clean = pem
    .replace(/-----BEGIN [^-]+-----/g, "")
    .replace(/-----END [^-]+-----/g, "")
    .replace(/\s+/g, "");
  const bin = atob(clean);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out.buffer;
}

export async function mintCloudRunOidcToken(env, audience) {
  const email = env.CLOUD_PROCESSOR_SA_EMAIL;
  const pem = env.CLOUD_PROCESSOR_SA_KEY;
  if (!email || !pem) return null;

  const now = Math.floor(Date.now() / 1000);
  const header = b64u(new TextEncoder().encode(JSON.stringify({ alg: "RS256", typ: "JWT" })));
  const claim = b64u(
    new TextEncoder().encode(
      JSON.stringify({
        iss: email,
        sub: email,
        aud: "https://oauth2.googleapis.com/token",
        iat: now,
        exp: now + 300,
        target_audience: audience,
      }),
    ),
  );
  const signingInput = `${header}.${claim}`;
  const key = await crypto.subtle.importKey(
    "pkcs8",
    pemToArrayBuffer(pem),
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign(
    "RSASSA-PKCS1-v1_5",
    key,
    new TextEncoder().encode(signingInput),
  );
  const assertion = `${signingInput}.${b64u(sig)}`;

  const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion,
    }),
    signal: AbortSignal.timeout(4000),
  });
  if (!tokenRes.ok) {
    throw new Error("Cloud Run OIDC token exchange failed (" + tokenRes.status + ")");
  }
  const data = await tokenRes.json();
  if (!data?.id_token) throw new Error("Missing id_token from OIDC exchange");
  return data.id_token;
}

export function trustedProcessorOrigin(env) {
  if (!env.CLOUD_PROCESSOR_URL || !env.CLOUD_PROCESSOR_SECRET) return null;
  const target = new URL(env.CLOUD_PROCESSOR_URL);
  if (target.protocol !== "https:" || target.username || target.password) {
    throw new Error("CLOUD_PROCESSOR_URL must be a clean HTTPS origin");
  }
  return target.origin;
}

export async function dispatchCloudProcessor(
  catalogue,
  env,
  eventId,
  { assetId = null, reason = "verified_upload", coalesce = true, timeoutMs = 2500 } = {},
) {
  let origin;
  try {
    origin = trustedProcessorOrigin(env);
  } catch {
    return "queued_dispatch_failed";
  }
  if (!origin) return "queued";

  if (coalesce) {
    const active = await catalogue
      .request(
        "event_worker_sessions?" +
          new URLSearchParams({
            event_id: "eq." + eventId,
            revoked_at: "is.null",
            last_seen_at: "gt." + new Date(Date.now() - 15_000).toISOString(),
            select: "id",
            limit: "1",
          }),
      )
      .catch(() => []);
    if (Array.isArray(active) && active.length > 0) {
      return "queued_coalesced";
    }
  }

  try {
    const oidcToken = await mintCloudRunOidcToken(env, origin).catch(() => null);
    const headers = {
      "Content-Type": "application/json",
      "X-Rajmoti-Worker-Secret": env.CLOUD_PROCESSOR_SECRET,
      Authorization: "Bearer " + (oidcToken || env.CLOUD_PROCESSOR_SECRET),
    };
    const res = await fetch(origin + "/process-event", {
      method: "POST",
      headers,
      body: JSON.stringify({
        eventId,
        ...(assetId ? { assetId } : {}),
        reason,
        biometrics: false,
      }),
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (res.ok) {
      await ensureCloudWorkerSession(
        catalogue,
        eventId,
        env.CLOUD_PROCESSOR_SECRET,
        true,
      ).catch(() => {});
      return "dispatched";
    }
    return "queued_dispatch_failed";
  } catch (error) {
    if (error && (error.name === "TimeoutError" || error.name === "AbortError")) {
      // Do not confuse a 2.5s cold-start timeout with confirmed processing failure.
      await ensureCloudWorkerSession(
        catalogue,
        eventId,
        env.CLOUD_PROCESSOR_SECRET,
        true,
      ).catch(() => {});
      return "queued_dispatch_pending";
    }
    return "queued_dispatch_failed";
  }
}
