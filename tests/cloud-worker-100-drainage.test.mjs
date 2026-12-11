import test from "node:test";
import assert from "node:assert/strict";
import { sha256 } from "@noble/hashes/sha2.js";
import { privateDeliveryFixture, role } from "./helpers/private-delivery-fixture.mjs";
import { privateDriveHttp } from "./helpers/private-drive-http.mjs";
import { syntheticJpeg } from "./helpers/synthetic-photo.mjs";
import { prepareJpegPreview } from "../functions/_lib/image-preview.js";
import * as cloudWorker from "../functions/api/studio/cloud-worker.js";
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
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
}

test("autonomous 100-photo cloud drainage across 25-job batches with crash/lease-expiry & retry recovery", async () => {
  const f = await privateDeliveryFixture();
  const prevFetch = globalThis.fetch;
  const drive = privateDriveHttp(prevFetch);
  const cloudSecret = "cloud-drainage-secret-".padEnd(32, "a");
  const env = {
    ...f.env,
    CLOUD_PROCESSOR_SECRET: cloudSecret,
    CLOUD_PROCESSOR_URL: "https://cloud-worker.invalid",
  };

  let batchInvocations = 0;
  let simulatedCrashDone = false;
  let simulatedRetryDone = false;

  async function runCloudBatch(eventId, maxJobs = 25) {
    batchInvocations++;
    let processed = 0;

    for (let i = 0; i < maxJobs; i++) {
      const claimRes = await cloudWorker.onRequestPost({
        request: new Request("https://gallery.test/api/studio/cloud-worker", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: "Bearer " + cloudSecret,
          },
          body: JSON.stringify({ eventId, action: "claim" }),
        }),
        env,
      });
      assert.equal(claimRes.status, 200);
      const { job } = await claimRes.json();
      if (!job) break;

      // Simulate worker crash + expired lease on first job of batch 1
      if (!simulatedCrashDone) {
        simulatedCrashDone = true;
        await role(f.db, "postgres");
        await f.db.query(
          `update public.event_processing_jobs set lease_until = now() - interval '10 seconds' where id = $1`,
          [job.id],
        );
        // Stale completion after lease expiry must be rejected (409)
        const staleRes = await cloudWorker.onRequestPost({
          request: new Request("https://gallery.test/api/studio/cloud-worker", {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: "Bearer " + cloudSecret,
            },
            body: JSON.stringify({
              eventId,
              action: "finish",
              jobId: job.id,
              leaseToken: job.leaseToken,
              result: {
                schemaVersion: "genesis-media-v1",
                recipe: "genesis-media-v1",
                metricsSchema: "genesis-quality-v1",
                eventId,
                assetId: job.assetId,
                sha256: job.sha256,
                metrics: {
                  dhash: "0123456789abcdef",
                  laplacian: 120.5,
                  regional: 95.2,
                  tenengrad: 88.4,
                  texture: 45.1,
                  shadow: 0.02,
                  highlight: 0.01,
                  median: 128.0,
                  contrast: 42.3,
                },
                metadata: { format: "JPEG", width: 4000, height: 3000, orientation: 1 },
                preview: {
                  recipe: "genesis-preview-jpeg-480-v1",
                  sha256: job.sha256,
                  bytes: 12000,
                  width: 480,
                  height: 360,
                  mime: "image/jpeg",
                },
                modelVersions: { quality: "genesis-quality-v1", decoder: "Pillow-13.0.0", pretrainedModels: [] },
              },
            }),
          }),
          env,
        });
        assert.equal(staleRes.status, 409);
        continue;
      }

      // Simulate transient failure + retry scheduling on second job
      if (!simulatedRetryDone) {
        simulatedRetryDone = true;
        const failRes = await cloudWorker.onRequestPost({
          request: new Request("https://gallery.test/api/studio/cloud-worker", {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: "Bearer " + cloudSecret,
            },
            body: JSON.stringify({
              eventId,
              action: "fail",
              jobId: job.id,
              leaseToken: job.leaseToken,
            }),
          }),
          env,
        });
        assert.equal(failRes.status, 200);
        // Make retry immediately available in test without waiting 15s backoff
        await role(f.db, "postgres");
        await f.db.query(
          `update public.event_processing_jobs set available_at = now() - interval '1 second' where id = $1`,
          [job.id],
        );
        continue;
      }

      // Active lease renewal heartbeat
      const hbRes = await cloudWorker.onRequestPost({
        request: new Request("https://gallery.test/api/studio/cloud-worker", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: "Bearer " + cloudSecret,
          },
          body: JSON.stringify({
            eventId,
            action: "heartbeat",
            jobId: job.id,
            leaseToken: job.leaseToken,
          }),
        }),
        env,
      });
      assert.equal(hbRes.status, 200);

      // Commit non-biometric result
      const finRes = await cloudWorker.onRequestPost({
        request: new Request("https://gallery.test/api/studio/cloud-worker", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: "Bearer " + cloudSecret,
          },
          body: JSON.stringify({
            eventId,
            action: "finish",
            jobId: job.id,
            leaseToken: job.leaseToken,
            result: {
              schemaVersion: "genesis-media-v1",
              recipe: "genesis-media-v1",
              metricsSchema: "genesis-quality-v1",
              eventId,
              assetId: job.assetId,
              sha256: job.sha256,
              metrics: {
                dhash: "0123456789abcdef",
                laplacian: 120.5,
                regional: 95.2,
                tenengrad: 88.4,
                texture: 45.1,
                shadow: 0.02,
                highlight: 0.01,
                median: 128.0,
                contrast: 42.3,
              },
              metadata: { format: "JPEG", width: 4000, height: 3000, orientation: 1 },
              preview: {
                recipe: "genesis-preview-jpeg-480-v1",
                sha256: job.sha256,
                bytes: 12000,
                width: 480,
                height: 360,
                mime: "image/jpeg",
              },
              modelVersions: { quality: "genesis-quality-v1", decoder: "Pillow-13.0.0", pretrainedModels: [] },
            },
          }),
        }),
        env,
      });
      assert.equal(finRes.status, 200);
      processed++;
    }

    // Trigger durable continuation check
    const contRes = await cloudWorker.onRequestPost({
      request: new Request("https://gallery.test/api/studio/cloud-worker", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer " + cloudSecret,
        },
        body: JSON.stringify({ eventId, action: "continue" }),
      }),
      env,
    });
    assert.equal(contRes.status, 200);
    return { processed, cont: await contRes.json() };
  }

  let pendingContinuation = false;
  globalThis.fetch = async (input, init) => {
    const url = String(input instanceof Request ? input.url : input);
    if (url.startsWith("https://cloud-worker.invalid/process-event")) {
      pendingContinuation = true;
      return new Response(JSON.stringify({ accepted: true }), {
        status: 202,
        headers: { "Content-Type": "application/json" },
      });
    }
    return drive.fetcher(input, init);
  };

  try {
    await role(f.db, "postgres");
    const createdRes = await ownerEvents.onRequestPost({
      request: request("/api/owner/events", "POST", {
        name: "100-Photo Autonomous Drainage",
        clientRequestId: crypto.randomUUID(),
      }),
      env,
    });
    assert.equal(createdRes.status, 201);
    const { id: eventId } = await createdRes.json();

    // Seed 100 verified assets (trigger automatically enqueues 100 persistent jobs)
    const start = performance.now();
    await role(f.db, "postgres");
    await f.db.query(
      `insert into public.event_media_assets(event_id,filename,mime,bytes,sha256,ingestion_state,review_state)
       select $1, 'drain-'||g||'.jpg', 'image/jpeg', 2048000, encode(sha256(('drain-'||g)::bytea),'hex'), 'ready', 'unreviewed'
       from generate_series(1, 100) as g`,
      [eventId],
    );

    // Run autonomous continuation loop starting with batch 1 (max 25 per invocation)
    pendingContinuation = true;
    while (pendingContinuation) {
      pendingContinuation = false;
      const { cont } = await runCloudBatch(eventId, 25);
      assert.equal(cont.biometrics, false);
    }

    const elapsedMs = Math.round((performance.now() - start) * 100) / 100;

    // Verify all 100 jobs drained completely across multiple bounded batches
    await role(f.db, "postgres");
    const counts = (
      await f.db.query(
        `select state, count(*)::int as c from public.event_processing_jobs where event_id=$1 group by state`,
        [eventId],
      )
    ).rows;
    const byState = Object.fromEntries(counts.map((r) => [r.state, r.c]));
    assert.equal(byState.done, 100);
    assert.equal(byState.queued || 0, 0);
    assert.equal(byState.failed || 0, 0);
    assert.ok(batchInvocations >= 4, `Expected >=4 bounded batches of 25, got ${batchInvocations}`);

    console.log(
      `100-Photo Autonomous Drainage: 100/100 done across ${batchInvocations} batches in ${elapsedMs}ms (crash+retry recovered)`,
    );
  } finally {
    globalThis.fetch = prevFetch;
    await f.close();
  }
});
