import { oauthConfiguration, driveCallbackPath } from "../../_lib/storage-connections.js";
import { failure, json, requireOwner } from "../../_lib/security.js";

const REQUIRED_SCHEMA_TABLES = [
  "event_projects",
  "event_media_assets",
  "event_collections",
  "event_collection_assets",
  "storage_connections",
  "event_processing_jobs",
];

async function probeDatabaseSchema(backendUrl, serviceRoleKey) {
  if (!backendUrl || !serviceRoleKey) {
    return {
      ready: false,
      status: "not_checked",
      checked: false,
      missingTables: [...REQUIRED_SCHEMA_TABLES],
      activeWorkers: 0,
      error: "Server catalogue credentials missing",
    };
  }

  const headers = {
    apikey: serviceRoleKey,
    Authorization: "Bearer " + serviceRoleKey,
    Accept: "application/json",
  };

  const missingTables = [];
  let probeError = null;
  let unavailable = false;

  await Promise.all(
    REQUIRED_SCHEMA_TABLES.map(async (table) => {
      try {
        const column = table === "event_collection_assets" ? "collection_id" : "id";
        const res = await fetch(`${backendUrl}/rest/v1/${table}?select=${column}&limit=1`, {
          method: "GET",
          headers,
        });
        if (!res.ok) {
          if (res.status === 404) {
            missingTables.push(table);
          } else {
            unavailable = true;
            probeError =
              res.status === 401 || res.status === 403
                ? "Supabase service role authentication failed"
                : "Database schema probe returned HTTP " + res.status;
          }
        }
      } catch {
        unavailable = true;
        probeError = "Database schema probe unreachable";
      }
    }),
  );

  let activeWorkers = 0;
  let workerTableReady = false;
  try {
    const workerRes = await fetch(
      `${backendUrl}/rest/v1/event_worker_sessions?select=id,last_seen_at&order=last_seen_at.desc&limit=10`,
      { method: "GET", headers },
    );
    if (workerRes.ok) {
      workerTableReady = true;
      const rows = await workerRes.json();
      if (Array.isArray(rows)) {
        const cutoff = Date.now() - 5 * 60 * 1000;
        activeWorkers = rows.filter(
          (r) => r.last_seen_at && Date.parse(r.last_seen_at) >= cutoff,
        ).length;
      }
    } else if (workerRes.status === 404) {
      missingTables.push("event_worker_sessions");
    } else {
      unavailable = true;
      probeError = probeError || "Worker session table probe failed";
    }
  } catch {
    unavailable = true;
    probeError = probeError || "Database schema probe unreachable";
  }

  const ready = missingTables.length === 0 && workerTableReady && !unavailable && !probeError;
  const status = ready
    ? "ready"
    : unavailable
      ? "unavailable"
      : "outdated_schema";

  return {
    ready,
    status,
    checked: true,
    missingTables,
    activeWorkers,
    error: probeError,
  };
}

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

  const missingCatalogueEnv = [];
  if (!backendUrl) missingCatalogueEnv.push("SUPABASE_URL");
  if (!env.SUPABASE_SERVICE_ROLE_KEY) missingCatalogueEnv.push("SUPABASE_SERVICE_ROLE_KEY");
  if (!(env.SUPABASE_PUBLISHABLE_KEY || env.VITE_SUPABASE_PUBLISHABLE_KEY)) {
    missingCatalogueEnv.push("SUPABASE_PUBLISHABLE_KEY");
  }
  const catalogueReady = missingCatalogueEnv.length === 0;

  const schemaProbe = await probeDatabaseSchema(backendUrl, env.SUPABASE_SERVICE_ROLE_KEY);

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
    if (catalogueReady && !schemaProbe.ready)
      missing.push("Database schema migrations pending");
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
    privateDelivery: {
      enabled: privateGalleryEnabled && catalogueReady && schemaProbe.ready,
      providers,
      r2Optional: true,
      checks: {
        databaseSchema: {
          ready: schemaProbe.ready,
          status: schemaProbe.status,
          checked: schemaProbe.checked,
          missingTables: schemaProbe.missingTables,
          error: schemaProbe.error,
        },
        serverCatalogue: {
          ready: catalogueReady,
          missingEnv: missingCatalogueEnv,
        },
        featureFlag: {
          ready: privateGalleryEnabled,
          envVar: "EVENT_ENGINE_V2_ENABLED",
        },
        encryption: {
          ready: encryptionReady,
          version,
          envVar: version === "v1" ? "EVENT_GALLERY_SECRET" : "EVENT_STORAGE_KEY_" + version.toUpperCase(),
        },
        googleOAuth: {
          ready: providers.drive.canConnect || !providers.drive.missing.includes("Provider OAuth application configuration"),
          callbackPath: providers.drive.callbackPath,
        },
        microsoftOAuth: {
          ready: providers.onedrive.canConnect || !providers.onedrive.missing.includes("Provider OAuth application configuration"),
          callbackPath: providers.onedrive.callbackPath,
        },
        workerConnectivity: {
          ready: schemaProbe.activeWorkers > 0,
          activeWorkers: schemaProbe.activeWorkers,
        },
      },
    },
    giftPhotoStorage: Boolean(env.ORDER_PHOTOS),
    studioPhotoStorage: Boolean(env.STUDIO_PRIVATE_FILES),
  });
}
