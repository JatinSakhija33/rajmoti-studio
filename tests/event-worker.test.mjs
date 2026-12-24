import test from "node:test";
import assert from "node:assert/strict";
import { eventWorkerFixture } from "./helpers/event-worker-fixture.mjs";
import { privateDeliveryFixture, role } from "./helpers/private-delivery-fixture.mjs";
import {
  onRequestGet as status,
  onRequestPost as owner,
} from "../functions/api/owner/events/[eventId]/worker.js";
import { onRequestGet as analysis } from "../functions/api/owner/events/[eventId]/analysis.js";
import { onRequestPost as worker } from "../functions/api/studio/worker.js";
import { ensureCloudWorkerSession, safeMediaResult } from "../functions/_lib/event-worker.js";
const metrics = {
  dhash: "0".repeat(16),
  laplacian: 10,
  regional: 15,
  tenengrad: 20,
  texture: 30,
  shadow: 0.1,
  highlight: 0.2,
  median: 120,
  contrast: 80,
};
function result(job) {
  return {
    schemaVersion: "genesis-media-v1",
    recipe: "genesis-media-v1",
    metricsSchema: "genesis-quality-v1",
    eventId: job.eventId,
    assetId: job.assetId,
    sha256: job.sha256,
    metrics,
    metadata: { format: "JPEG", width: 64, height: 48, orientation: 1 },
    preview: {
      recipe: "genesis-preview-jpeg-480-v1",
      sha256: "b".repeat(64),
      bytes: 100,
      width: 64,
      height: 48,
      mime: "image/jpeg",
    },
    modelVersions: {
      quality: "genesis-quality-v1",
      decoder: "Pillow-13.0.0",
      pretrainedModels: [],
    },
  };
}
function ownerRequest(action, token = "qa-admin", query = "") {
  return new Request("https://gallery.test/api/owner/events/worker" + query, {
    method: action ? "POST" : "GET",
    headers: {
      Authorization: "Bearer " + token,
      Origin: "https://gallery.test",
      "Content-Type": "application/json",
    },
    ...(action ? { body: JSON.stringify({ action }) } : {}),
  });
}
function sender(f, config) {
  return (action, extra = {}, eventId = config.eventId, token = config.token) =>
    worker({
      env: f.env,
      request: new Request(config.endpoint, {
        method: "POST",
        headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
        body: JSON.stringify({ eventId, action, ...extra }),
      }),
    });
}
test("normalized worker pairs without R2 and persists hash-bound analysis without photo authorization", async () => {
  const f = await eventWorkerFixture();
  try {
    const event = await f.event(),
      params = { eventId: event.id };
    await f.approvedAssets(event.id, 2);
    assert.equal(
      (await owner({ env: f.env, params, request: ownerRequest("pair", "qa-customer") })).status,
      403,
    );
    const pairing = await owner({ env: f.env, params, request: ownerRequest("pair") });
    assert.equal(pairing.status, 201);
    const config = await pairing.json(),
      send = sender(f, config);
    assert.equal(config.biometrics, false);
    assert.equal(f.env.STUDIO_PRIVATE_FILES, undefined);
    assert.equal((await send("claim", {}, event.id, "f".repeat(64))).status, 403);
    assert.equal((await send("claim", {}, crypto.randomUUID())).status, 403);
    const { job } = await (await send("claim")).json();
    const good = { jobId: job.id, leaseToken: job.leaseToken, result: result(job) };
    assert.equal(
      (await send("finish", { ...good, result: { ...good.result, sha256: "f".repeat(64) } }))
        .status,
      409,
    );
    assert.equal((await send("finish", good)).status, 200);
    assert.equal((await send("finish", good)).status, 200);
    const view = await (await status({ env: f.env, params, request: ownerRequest() })).json();
    assert.equal(view.processing.done, 1);
    assert.equal(view.processing.queued, 1);
    const list = await (await analysis({ env: f.env, params, request: ownerRequest() })).json();
    assert.equal(list.items.length, 1);
    assert.equal(list.items[0].asset_id, job.assetId);
    assert.equal(
      (await analysis({ env: f.env, params, request: ownerRequest(undefined, "qa-customer") }))
        .status,
      403,
    );
    const after = await (
      await analysis({
        env: f.env,
        params,
        request: ownerRequest(undefined, "qa-admin", "?after=" + job.assetId),
      })
    ).json();
    assert.equal(after.items.length, 0);
    await role(f.db, "postgres");
    assert.equal(
      (
        await f.db.query("select publication_state from public.event_projects where id=$1", [
          event.id,
        ])
      ).rows[0].publication_state,
      "coming_soon",
    );
    assert.equal(
      (await f.db.query("select count(*)::int n from public.guest_asset_grants")).rows[0].n,
      0,
    );
    assert.equal(
      (
        await f.db.query(
          "select count(*)::int n from public.event_worker_sessions where token_hash=$1",
          [config.token],
        )
      ).rows[0].n,
      0,
    );
    await f.db.query(
      "update public.event_processing_jobs set state='failed',attempts=max_attempts where event_id=$1 and state='queued'",
      [event.id],
    );
    const retry = await owner({ env: f.env, params, request: ownerRequest("retry") });
    assert.equal((await retry.json()).queued, 1);
    assert.equal(
      (await owner({ env: f.env, params, request: ownerRequest("revoke") })).status,
      200,
    );
    assert.equal((await send("ping")).status, 403);
  } finally {
    await f.close();
  }
});

test("expired leases stale reports archived events and removed administrator role fail closed", async () => {
  const f = await eventWorkerFixture();
  try {
    const event = await f.event(),
      params = { eventId: event.id };
    await f.approvedAssets(event.id);
    const config = await (
        await owner({ env: f.env, params, request: ownerRequest("pair") })
      ).json(),
      send = sender(f, config);
    const first = (await (await send("claim")).json()).job;
    await role(f.db, "postgres");
    await f.db.query(
      "update public.event_processing_jobs set lease_until=now()-interval '1 second' where id=$1",
      [first.id],
    );
    const second = (await (await send("claim")).json()).job;
    assert.equal(second.id, first.id);
    assert.notEqual(second.leaseToken, first.leaseToken);
    assert.equal(
      (await send("heartbeat", { jobId: first.id, leaseToken: first.leaseToken })).status,
      409,
    );
    assert.equal(
      (
        await send("finish", {
          jobId: first.id,
          leaseToken: first.leaseToken,
          result: result(first),
        })
      ).status,
      409,
    );
    await role(f.db, "postgres");
    await f.db.query("update public.event_projects set previous_lifecycle=lifecycle,lifecycle='archived' where id=$1", [
      event.id,
    ]);
    assert.notEqual((await send("claim")).status, 200);
    assert.equal(
      (
        await send("finish", {
          jobId: second.id,
          leaseToken: second.leaseToken,
          result: result(second),
        })
      ).status,
      409,
    );
    await role(f.db, "postgres");
    await f.db.exec("delete from public.user_roles where role='admin'");
    assert.equal((await send("ping")).status, 403);
  } finally {
    await f.close();
  }
});

test("worker result preserves the approved Pillow security-fix version and rejects other prereleases", () => {
  const job = {
    eventId: crypto.randomUUID(),
    assetId: crypto.randomUUID(),
    sha256: "a".repeat(64),
  };
  const payload = result(job);
  for (const decoder of ["Pillow-13.0.0", "Pillow-13.1.0.dev0"]) {
    assert.equal(safeMediaResult({
      ...payload, modelVersions: { ...payload.modelVersions, decoder },
    }).modelVersions.decoder, decoder);
  }
  for (const decoder of ["Pillow-13.1.0.dev1", "Pillow-13.1.0.dev0-extra", ["Pillow-13.0.0"], "unknown"]) {
    assert.throws(() => safeMediaResult({
      ...payload, modelVersions: { ...payload.modelVersions, decoder },
    }), /Only the permitted quality recipe/);
  }
});

test("result schema rejects nested biometric GPS model and local path fields", () => {
  const job = {
    eventId: crypto.randomUUID(),
    assetId: crypto.randomUUID(),
    sha256: "a".repeat(64),
  };
  assert.equal(safeMediaResult(result(job)).modelVersions.pretrainedModels.length, 0);
  for (const field of ["faces", "embeddings", "identities", "sourcePath"])
    assert.throws(() => safeMediaResult({ ...result(job), [field]: [] }));
  assert.throws(() =>
    safeMediaResult({ ...result(job), metadata: { ...result(job).metadata, gps: [10, 20] } }),
  );
  assert.throws(() =>
    safeMediaResult({ ...result(job), metrics: { ...metrics, embeddings: [1, 2] } }),
  );
  assert.throws(() =>
    safeMediaResult({
      ...result(job),
      modelVersions: { ...result(job).modelVersions, pretrainedModels: ["unapproved"] },
    }),
  );
});

test("cloud sessions renew in place and survive local pairing, never explicit revocation", async () => {
  const f = await privateDeliveryFixture();
  try {
    const { id: eventId } = await f.ownerRpc("event_create_project_v3", {
      p_name: "Synthetic cloud session",
      p_date: null,
      p_request: crypto.randomUUID(),
    });
    const secret = crypto.randomUUID();
    const connect = (id) => ensureCloudWorkerSession(f.catalogue, id, secret);
    const session = await connect(eventId);
    await role(f.db, "postgres");
    await f.db.query(
      "update public.event_worker_sessions set expires_at=now()-interval '1 hour',is_cloud=false where id=$1",
      [session.id],
    );
    assert.deepEqual(await connect(eventId.toUpperCase()), session);
    const ownerAction = (action) =>
      owner({ env: f.env, params: { eventId }, request: ownerRequest(action) });
    assert.equal((await ownerAction("pair")).status, 201);
    assert.deepEqual(await connect(eventId), session);
    assert.equal((await ownerAction("revoke")).status, 200);
    await assert.rejects(connect(eventId), { status: 403 });
    await assert.rejects(connect(eventId.toUpperCase()), { status: 403 });
    const legacy = await f.event();
    await assert.rejects(connect(legacy.id), { status: 403 });
    await assert.rejects(
      f.ownerRpc("event_cloud_session_v1", { p_event: eventId, p_hash: "f".repeat(64) }),
      /permission denied/,
    );
  } finally {
    await f.close();
  }
});
