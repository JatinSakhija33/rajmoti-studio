import test from "node:test";
import assert from "node:assert/strict";
import { fixture, request, stubExternalServices } from "./helpers/gift-fixture.mjs";
import { onRequestGet } from "../functions/api/owner/connections.js";

test("connection diagnostics only expose readiness to the studio owner", async () => {
  const restore = stubExternalServices();
  const database = fixture();
  try {
    const path = "/api/owner/connections";
    const denied = await onRequestGet({
      request: request(path, null, false, "GET"),
      env: database.env,
    });
    assert.equal(denied.status, 403);
    const ownerRequest = request(path, null, true, "GET");
    const ready = await onRequestGet({ request: ownerRequest, env: database.env });
    const status = await ready.json();
    assert.deepEqual(
      {
        orders: status.orders,
        giftPhotoStorage: status.giftPhotoStorage,
        studioPhotoStorage: status.studioPhotoStorage,
      },
      { orders: "ready", giftPhotoStorage: true, studioPhotoStorage: false },
    );
    assert.equal(status.backendUrl, "https://qa-auth.invalid");
    assert.equal(status.privateDelivery.enabled, false);
    assert.equal(status.privateDelivery.r2Optional, true);
    assert.equal(status.privateDelivery.providers.drive.canConnect, false);
    assert.equal(ready.headers.get("cache-control"), "no-store");
    const missing = await onRequestGet({
      request: ownerRequest,
      env: { ...database.env, ORDER_DB: undefined },
    });
    assert.equal((await missing.json()).orders, "binding-missing");
    database.db.failPattern = /FROM order_payments/;
    const failed = await onRequestGet({ request: ownerRequest, env: database.env });
    assert.equal((await failed.json()).orders, "unavailable");
  } finally {
    restore();
    database.close();
  }
});

test("provider setup reports configuration without exposing credentials or requiring R2", async () => {
  const restore = stubExternalServices(),
    database = fixture();
  try {
    const env = {
      ...database.env,
      EVENT_ENGINE_V2_ENABLED: "true",
      SUPABASE_SERVICE_ROLE_KEY: "synthetic-service-secret",
      EVENT_GALLERY_SECRET: "synthetic-encryption-material-".repeat(3),
      EVENT_DRIVE_CLIENT_ID: "synthetic-client-id",
      EVENT_DRIVE_CLIENT_SECRET: "synthetic-drive-client-secret",
      EVENT_ONEDRIVE_CLIENT_ID: "synthetic-ms-id",
      EVENT_ONEDRIVE_CLIENT_SECRET: "synthetic-ms-secret",
    };
    const response = await onRequestGet({
      request: request("/api/owner/connections", null, true, "GET"),
      env,
    });
    const status = await response.json();
    assert.equal(response.status, 200);
    assert.equal(status.privateDelivery.providers.drive.canConnect, true);
    assert.equal(status.privateDelivery.providers.onedrive.canConnect, true);
    assert.equal(status.privateDelivery.checks.databaseSchema.ready, true);
    assert.equal(status.privateDelivery.checks.serverCatalogue.ready, true);
    assert.equal(status.privateDelivery.checks.featureFlag.ready, true);
    assert.equal(status.privateDelivery.checks.encryption.ready, true);
    assert.equal(status.privateDelivery.checks.googleOAuth.ready, true);
    assert.equal(status.privateDelivery.checks.microsoftOAuth.ready, true);
    for (const secret of [
      env.SUPABASE_SERVICE_ROLE_KEY,
      env.EVENT_GALLERY_SECRET,
      env.EVENT_DRIVE_CLIENT_SECRET,
      env.EVENT_ONEDRIVE_CLIENT_SECRET,
    ])
      assert.equal(JSON.stringify(status).includes(secret), false);
    const missing = await onRequestGet({
      request: request("/api/owner/connections", null, true, "GET"),
      env: { ...env, EVENT_ONEDRIVE_TENANT: "invalid-tenant" },
    });
    assert.equal((await missing.json()).privateDelivery.providers.onedrive.canConnect, false);
  } finally {
    restore();
    database.close();
  }
});

test("database schema readiness probe fails closed when required event tables are missing", async () => {
  const restore = stubExternalServices(),
    database = fixture();
  const baseFetch = globalThis.fetch;
  globalThis.fetch = async (input, init) => {
    const url = String(input instanceof Request ? input.url : input);
    if (url.includes("/rest/v1/event_collections")) {
      return new Response(JSON.stringify({ code: "PGRST205", message: "Could not find the table" }), {
        status: 404,
        headers: { "Content-Type": "application/json" },
      });
    }
    return baseFetch(input, init);
  };
  try {
    const env = {
      ...database.env,
      EVENT_ENGINE_V2_ENABLED: "true",
      SUPABASE_SERVICE_ROLE_KEY: "synthetic-service-secret",
      EVENT_GALLERY_SECRET: "synthetic-encryption-material-".repeat(3),
      EVENT_DRIVE_CLIENT_ID: "synthetic-client-id",
      EVENT_DRIVE_CLIENT_SECRET: "synthetic-drive-client-secret",
    };
    const response = await onRequestGet({
      request: request("/api/owner/connections", null, true, "GET"),
      env,
    });
    const status = await response.json();
    assert.equal(response.status, 200);
    assert.equal(status.privateDelivery.enabled, false);
    assert.equal(status.privateDelivery.checks.databaseSchema.ready, false);
    assert.equal(status.privateDelivery.checks.databaseSchema.status, "outdated_schema");
    assert.equal(status.privateDelivery.checks.databaseSchema.missingTables.includes("event_collections"), true);
    assert.equal(status.privateDelivery.providers.drive.canConnect, false);

    // Also verify unavailable DB (503) is distinguished from outdated_schema (404)
    globalThis.fetch = async (input, init) => {
      const url = String(input instanceof Request ? input.url : input);
      if (url.includes("/rest/v1/event_") || url.includes("/rest/v1/storage_connections")) {
        return new Response("Service Unavailable", { status: 503 });
      }
      return baseFetch(input, init);
    };
    const unavailableRes = await onRequestGet({
      request: request("/api/owner/connections", null, true, "GET"),
      env,
    });
    const unavailableStatus = await unavailableRes.json();
    assert.equal(unavailableStatus.privateDelivery.checks.databaseSchema.ready, false);
    assert.equal(unavailableStatus.privateDelivery.checks.databaseSchema.status, "unavailable");
  } finally {
    restore();
    database.close();
  }
});
