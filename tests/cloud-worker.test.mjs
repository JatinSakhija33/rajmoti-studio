import test from "node:test";
import assert from "node:assert/strict";
import { sha256 } from "@noble/hashes/sha2.js";
import { privateDeliveryFixture, role } from "./helpers/private-delivery-fixture.mjs";
import { privateDriveHttp } from "./helpers/private-drive-http.mjs";
import { syntheticJpeg } from "./helpers/synthetic-photo.mjs";
import { prepareJpegPreview } from "../functions/_lib/image-preview.js";
import { sealTokens } from "../functions/_lib/storage-connections.js";
import * as cloudWorker from "../functions/api/studio/cloud-worker.js";
import * as uploads from "../functions/api/owner/events/[eventId]/uploads/[uploadId].js";
import * as ownerAssets from "../functions/api/owner/events/[eventId]/assets.js";
import * as collections from "../functions/api/owner/events/[eventId]/collections.js";
import * as collectionAssets from "../functions/api/owner/events/[eventId]/collections/[collectionId]/assets.js";
import * as ownerEvents from "../functions/api/owner/events.js";

const hash = (value) =>
  Array.from(sha256(value), (byte) => byte.toString(16).padStart(2, "0")).join("");

function request(path, method = "GET", body) {
  return new Request("https://gallery.test" + path, {
    method,
    headers: {
      Origin: "https://gallery.test",
      Authorization: "Bearer qa-admin",
      ...(method === "POST" ? { "Content-Type": "application/json" } : {}),
      ...(body instanceof Uint8Array ? { "Content-Length": String(body.length) } : {}),
    },
    ...(body !== undefined
      ? { body: body instanceof Uint8Array ? body : JSON.stringify(body) }
      : {}),
  });
}

test("cloud worker authenticates, reuses validated preview, handles concurrent workers & scale benchmarks", async () => {
  const f = await privateDeliveryFixture();
  const prevFetch = globalThis.fetch;
  const drive = privateDriveHttp(prevFetch);
  const cloudSecret = "cloud-worker-secret-".padEnd(32, "z");
  const env = {
    ...f.env,
    CLOUD_PROCESSOR_SECRET: cloudSecret,
    CLOUD_PROCESSOR_URL: "https://cloud-worker.invalid",
  };

  let webhookCalls = 0;
  let webhookShouldFail = false;

  globalThis.fetch = async (input, init) => {
    const url = String(input instanceof Request ? input.url : input);
    if (url.startsWith("https://cloud-worker.invalid/process-event")) {
      webhookCalls++;
      if (webhookShouldFail) return new Response("Bad Gateway", { status: 502 });
      return new Response(JSON.stringify({ accepted: true }), {
        status: 202,
        headers: { "Content-Type": "application/json" },
      });
    }
    return drive.fetcher(input, init);
  };

  try {
    await role(f.db, "postgres");
    const connId = crypto.randomUUID();
    const tokens = await sealTokens(f.env, "drive:" + connId, {
      access_token: "synthetic-provider-token",
    });
    await f.db.query(
      "insert into public.storage_connections(id,provider,account_id,display_name,root_id,encrypted_tokens,token_expires_at) values($1,'drive','test','Studio Drive','root',$2,now()+interval '1 hour')",
      [connId, JSON.stringify(tokens)],
    );
    const conn = { id: connId };

    const createdRes = await ownerEvents.onRequestPost({
      request: request("/api/owner/events", "POST", {
        name: "Cloud Processing Benchmark",
        clientRequestId: crypto.randomUUID(),
      }),
      env,
    });
    assert.equal(createdRes.status, 201);
    const created = await createdRes.json();
    const eventId = created.id;
    assert.ok(eventId);

    await role(f.db, "postgres");
    await f.db.query(
      `insert into public.event_storage_roots(event_id,connection_id,provider_folder_id,setup_state) values($1,$2,$3,'ready')`,
      [eventId, conn.id, "private-" + eventId],
    );
    await f.db.query(
      `update public.event_projects set original_connection_id=$1,archive_folder_state='ready' where id=$2`,
      [conn.id, eventId],
    );

    // 2. Upload 10 real synthetic JPEG photos and verify honest dispatch with no recent-session suppression
    const preview = prepareJpegPreview(syntheticJpeg);
    const prevHash = hash(preview);
    const assetIds = [];
    for (let i = 0; i < 10; i++) {
      const bytes = new Uint8Array(syntheticJpeg);
      bytes[bytes.length - 10] = (bytes[bytes.length - 10] + i) % 256;
      const origHash = hash(bytes);

      const prepRes = await ownerAssets.onRequestPost({
        request: request(`/api/owner/events/${eventId}/assets`, "POST", {
          requestId: crypto.randomUUID(),
          filename: `cloud-${i}.jpg`,
          mime: "image/jpeg",
          bytes: bytes.length,
          sha256: origHash,
          previewBytes: preview.length,
          previewMime: "image/jpeg",
          previewSha256: prevHash,
        }),
        env,
        params: { eventId },
      });
      assert.equal(prepRes.status, 201);
      const { statusUrl } = await prepRes.json();
      const uploadId = statusUrl.split("/").pop();

      for (const [variant, data] of [
        ["original", bytes],
        ["preview", preview],
      ]) {
        const putRes = await uploads.onRequestPut({
          request: request(`${statusUrl}?variant=${variant}&offset=0`, "PUT", data),
          env,
          params: { eventId, uploadId },
        });
        assert.equal(putRes.status, 200);
      }

      webhookShouldFail = i === 0;

      const finRes = await uploads.onRequestPost({
        request: request(statusUrl, "POST", {}),
        env,
        params: { eventId, uploadId },
      });
      assert.equal(finRes.status, 201);
      const finBody = await finRes.json();
      assetIds.push(finBody.assetId);

      if (i === 0) {
        assert.equal(finBody.processing, "queued_dispatch_failed");
      } else {
        assert.equal(finBody.processing, "queued_dispatch_pending");
      }
    }
    assert.equal(webhookCalls, 10);

    // 3. Unauthorized cloud-worker request must fail closed
    const denied = await cloudWorker.onRequestPost({
      request: new Request("https://gallery.test/api/studio/cloud-worker", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: "Bearer wrong-secret" },
        body: JSON.stringify({ eventId, action: "claim" }),
      }),
      env,
    });
    assert.equal(denied.status, 401);

    // 4. Two concurrent cloud workers claim distinct jobs (zero double-claims)
    const [c1, c2] = await Promise.all([
      cloudWorker.onRequestPost({
        request: new Request("https://gallery.test/api/studio/cloud-worker", {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: "Bearer " + cloudSecret },
          body: JSON.stringify({ eventId, action: "claim" }),
        }),
        env,
      }),
      cloudWorker.onRequestPost({
        request: new Request("https://gallery.test/api/studio/cloud-worker", {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: "Bearer " + cloudSecret },
          body: JSON.stringify({ eventId, action: "claim" }),
        }),
        env,
      }),
    ]);
    const j1 = (await c1.json()).job;
    const j2 = (await c2.json()).job;
    assert.ok(j1 && j2);
    assert.notEqual(j1.id, j2.id);

    // 5. Fetch media supports preferPreview=true (thumbnail) and preferPreview=false (original)
    const mediaRes = await cloudWorker.onRequestPost({
      request: new Request("https://gallery.test/api/studio/cloud-worker", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: "Bearer " + cloudSecret },
        body: JSON.stringify({
          eventId,
          action: "fetch_media",
          assetId: j1.assetId,
          jobId: j1.id,
          leaseToken: j1.leaseToken,
          preferPreview: true,
        }),
      }),
      env,
    });
    assert.equal(mediaRes.status, 200);
    assert.equal(mediaRes.headers.get("X-Rajmoti-Media-Variant"), "preview");

    assert.equal(mediaRes.headers.get("X-Rajmoti-Media-Sha256"), prevHash);
    assert.equal(hash(new Uint8Array(await mediaRes.arrayBuffer())), prevHash);
    const fetchMedia = (override) =>
      cloudWorker.onRequestPost({
        request: new Request("https://gallery.test/api/studio/cloud-worker", {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: "Bearer " + cloudSecret },
          body: JSON.stringify({
            eventId,
            action: "fetch_media",
            assetId: j1.assetId,
            jobId: j1.id,
            leaseToken: j1.leaseToken,
            ...override,
          }),
        }),
        env,
      });
    const original = await fetchMedia({});
    assert.equal(original.status, 200);
    assert.equal(hash(new Uint8Array(await original.arrayBuffer())), j1.sha256);
    assert.equal((await fetchMedia({ jobId: undefined })).status, 400);
    assert.equal((await fetchMedia({ leaseToken: undefined })).status, 400);
    for (const override of [
      { jobId: j2.id },
      { assetId: j2.assetId },
      { leaseToken: j2.leaseToken },
      { eventId: crypto.randomUUID() },
    ])
      assert.equal((await fetchMedia(override)).status, 403);
    await role(f.db, "postgres");
    await f.db.query(
      "update public.event_processing_jobs set lease_until=now()-interval '1 second' where id=$1",
      [j1.id],
    );
    assert.equal((await fetchMedia({})).status, 403);

    // Old containers can request status without triggering another worker.
    const contRes = await cloudWorker.onRequestPost({
      request: new Request("https://gallery.test/api/studio/cloud-worker", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: "Bearer " + cloudSecret },
        body: JSON.stringify({ eventId, action: "continue" }),
      }),
      env,
    });
    assert.equal(contRes.status, 200);
    const contBody = await contRes.json();
    assert.equal(contBody.continued, false);
    assert.equal(webhookCalls, 10);
    assert.ok(contBody.queued >= 8);

    // 6. Scale benchmark: 100, 1,000, and 5,000 synthetic assets enqueued & retrieved via indexed collections
    const scaleStats = {};
    for (const count of [100, 1000, 5000]) {
      const start = performance.now();
      await role(f.db, "postgres");
      await f.db.query(
        `insert into public.event_media_assets(event_id,filename,mime,bytes,sha256,ingestion_state,review_state)
         select $1, 'scale-'||g||'.jpg', 'image/jpeg', 1024000, encode(sha256(('scale-'||$2||'-'||g)::bytea),'hex'), 'ready', 'approved'
         from generate_series(1, $2) as g`,
        [eventId, count],
      );
      const colRes = await collections.onRequestPost({
        request: request(`/api/owner/events/${eventId}/collections`, "POST", {
          name: `Scale Collection ${count}`,
          requestId: crypto.randomUUID(),
        }),
        env,
        params: { eventId },
      });
      assert.ok(colRes.status === 200 || colRes.status === 201);
      const colBody = await colRes.json();
      const collectionId = colBody.id || colBody.collection?.id;
      assert.ok(collectionId);
      await role(f.db, "postgres");
      await f.db.query(
        `insert into public.event_collection_assets(event_id,collection_id,asset_id)
         select $1, $2, id from public.event_media_assets where event_id=$1 limit $3
         on conflict do nothing`,
        [eventId, collectionId, count],
      );
      const readRes = await collectionAssets.onRequestGet({
        request: request(
          `/api/owner/events/${eventId}/collections/${collectionId}/assets?limit=24`,
          "GET",
        ),
        env,
        params: { eventId, collectionId },
      });
      assert.equal(readRes.status, 200);
      const readBody = await readRes.json();
      assert.equal(readBody.items.length, 24);
      scaleStats[count] = Math.round((performance.now() - start) * 100) / 100;
    }
    console.log(
      "Cloud Worker & Indexed Retrieval Scale Benchmarks (ms):",
      JSON.stringify(scaleStats),
    );
  } finally {
    globalThis.fetch = prevFetch;
    await f.close();
  }
});
