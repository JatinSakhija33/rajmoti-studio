import { assertOrigin, readLimitedJson, json } from "../../_lib/security.js";
import {
  ownerCatalogue,
  EventCatalogue,
  privateFailure,
  uuid,
  deliveryError,
} from "../../_lib/event-catalogue.js";
import registry from "../../../genesis/vision/face-model-registry.json";
export async function onRequestGet({ request, env }) {
  try {
    await ownerCatalogue(request, env);
    const configured = env.GENESIS_DIAGNOSTICS_ENABLED === "true";
    let tenants = [],
      models = [],
      jobs = [];
    if (configured) {
      const catalogue = new EventCatalogue(env);
      [tenants, models, jobs] = await Promise.all([
        catalogue.request(
          "photographer_tenants?select=id,name,quota_bytes,committed_bytes,reserved_bytes,search_enabled,daily_search_limit,processing_mode,monthly_spend_limit_inr,cloud_fallback_requested&limit=100",
        ),
        catalogue.request(
          "genesis_models?select=id,model_name,revision,dimension,model_bytes,commercial_approved,recognition_calibrated&limit=50",
        ),
        catalogue.request(
          "event_processing_jobs?state=eq.failed&select=id,event_id,kind,state,attempts&limit=20",
        ),
      ]);
    }
    return json({
      configured,
      tenants,
      models,
      failedJobs: jobs,
      gates: {
        quotas: env.GENESIS_QUOTAS_ENABLED === "true",
        faceSearch: env.EVENT_FACE_SEARCH_ENABLED === "true",
        commercialModel: env.FACE_MODEL_COMMERCIAL_APPROVED === "true",
      },
      candidates: Object.entries(registry.models).map(([kind, model]) => ({
        kind,
        name: model.model,
        revision: model.revision,
        bytes: model.bytes,
        license: model.license,
        productionApproved: registry.production_approved,
      })),
      localAgent: { status: "unconfigured" },
      mobile: {
        status: "experimental",
        baseline: "wasm",
        defaultModelBudgetBytes: 32 * 1024 * 1024,
      },
      cloudFallback: { status: "unconfigured" },
      billing: { status: "unconnected" },
      browserModels: null,
    });
  } catch (error) {
    return privateFailure(error);
  }
}

export async function onRequestPost({ request, env }) {
  try {
    const owner = await ownerCatalogue(request, env);
    assertOrigin(request);
    if (env.GENESIS_DIAGNOSTICS_ENABLED !== "true")
      throw deliveryError("Infrastructure changes await schema validation.", 503);
    const body = await readLimitedJson(request, 2048),
      tenant = uuid(body.tenantId);
    if (!["create", "limits"].includes(body.action) || !Number.isSafeInteger(body.quotaBytes))
      throw deliveryError("Choose a photographer and valid quota.");
    const saved = await owner.rpc("genesis_admin_configure_v3", {
      p_action: body.action,
      p_tenant: tenant,
      p_name: body.name || null,
      p_quota: body.quotaBytes,
      p_daily: body.dailySearchLimit ?? null,
      p_mode: body.processingMode ?? null,
      p_spend: body.monthlySpendLimitINR ?? null,
      p_cloud: body.cloudFallbackRequested ?? null,
    });
    return json({ saved });
  } catch (error) {
    return privateFailure(error);
  }
}
