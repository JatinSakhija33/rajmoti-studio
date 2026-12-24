import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { once } from "node:events";
import { createServer } from "node:http";
import { privateDeliveryFixture, role, OWNER } from "./helpers/private-delivery-fixture.mjs";
import { privateDriveHttp } from "./helpers/private-drive-http.mjs";
import { syntheticJpeg } from "./helpers/synthetic-photo.mjs";
import { deliverGuestAsset } from "../functions/_lib/guest-delivery.js";
import { driveFolderId } from "../functions/_lib/drive-event-import.js";
import { sealTokens } from "../functions/_lib/storage-connections.js";
import { dispatchCloudProcessor } from "../functions/_lib/cloud-dispatch.js";
import { onRequestPost as reconcile } from "../functions/api/studio/reconcile.js";
import { onRequestPost as linkStorage } from "../functions/api/owner/events/[eventId]/storage.js";
import { onRequestPost as syncDrive } from "../functions/api/admin/events/[id]/sync-drive.js";
import * as ownerEvents from "../functions/api/owner/events.js";
import * as cloudWorker from "../functions/api/studio/cloud-worker.js";

const secret = "cloud-drainage-secret-".padEnd(32, "a");
const workerUrl = "https://cloud-worker.invalid";
const headers = { "Content-Type": "application/json", Authorization: "Bearer " + secret };

// Bind an ephemeral loopback port and use the exact production Python handler.
async function startWorker(endpoint) {
  const child = spawn(
    process.env.PYTHON || "python",
    [
      "-c",
      `
import os
from cloud_worker import ThreadingHTTPServer, make_handler
handler = make_handler(os.environ["CLOUD_PROCESSOR_SECRET"], os.environ["CLOUD_WORKER_ENDPOINT"], allow_local=True)
with ThreadingHTTPServer(("127.0.0.1", 0), handler) as server:
    print(server.server_port, flush=True)
    server.serve_forever()
`,
    ],
    {
      detached: true,
      cwd: new URL("../genesis/vision/", import.meta.url),
      env: {
        ...process.env,
        CLOUD_PROCESSOR_SECRET: secret,
        CLOUD_WORKER_ENDPOINT: endpoint,
        CLOUD_WORKER_CONCURRENCY: "1",
      },
      stdio: ["ignore", "pipe", "inherit"],
    },
  );
  const exited = once(child, "exit");
  const [port] = await Promise.race([
    once(child.stdout, "data"),
    exited.then(() => {
      throw Error("Python worker failed to start");
    }),
  ]);
  return {
    url: "http://127.0.0.1:" + Number(port) + "/process-event",
    async stop() {
      if (child.exitCode === null && child.signalCode === null) process.kill(-child.pid, "SIGKILL");
      await exited;
    },
  };
}

test("Drive folder IDs only accept Drive's folder paths and safe raw IDs", () => {
  assert.equal(driveFolderId("  example_id-1  "), "example_id-1");
  assert.equal(driveFolderId("https://drive.google.com/folders/example_id-1"), "example_id-1");
  assert.equal(driveFolderId("https://drive.google.com/drive/u/0/folders/example_id-1?usp=sharing"), "example_id-1");
  for (const raw of ["https://drive.google.com.example/drive/folders/id", "https://localhost/drive/folders/id",
    "https://drive.google.com/drive/folders/a%2fb", "https://drive.google.com/file/d/id", "http://drive.google.com/drive/folders/id"])
    assert.throws(() => driveFolderId(raw), /folder URL or folder ID/);
});

test("autonomous real Python HTTP worker drainage", { timeout: 180000 }, async () => {
  const f = await privateDeliveryFixture();
  const drive = privateDriveHttp(globalThis.fetch);
  const env = {
    ...f.env,
    CLOUD_PROCESSOR_SECRET: secret,
    CLOUD_PROCESSOR_URL: workerUrl,
    CLOUD_RECONCILE_SECRET: crypto.randomUUID(),
  };
  const connection = crypto.randomUUID();
  let worker, workerId;
  async function verifiedImported(id) {
    await role(f.db, "postgres");
    return (await f.db.query(
      `select count(*)::int as total from (
        select asset_id from public.event_asset_locations where event_id=$1
          and availability='verified' and verification_method='readback_sha256'
        group by asset_id having count(*) filter(where derivative_id is null)=1
                       and count(*) filter(where derivative_id is not null)=1
      ) verified`,
      [id],
    )).rows[0].total;
  }
  let serial = 0;
  async function seed(eventId, count, previews = false) {
    await role(f.db, "postgres");
    for (let i = 0; i < count; i++) {
      const id = crypto.randomUUID();
      // Unique JPEG comment segments preserve the actual compressed image.
      const content = Buffer.concat([
        syntheticJpeg.slice(0, 2),
        Buffer.from([255, 254, 0, 4, serial >> 8, serial++ & 255]),
        syntheticJpeg.slice(2),
      ]);
      const digest = createHash("sha256").update(content).digest("hex");
      drive.files.set(id, {
        id,
        name: id + ".jpg",
        size: content.length,
        content,
        version: "1",
        mimeType: "image/jpeg",
      });
      await f.db.query(
        "insert into public.event_media_assets(id,event_id,filename,mime,bytes,sha256,ingestion_state) values($1,$2,'drain.jpg','image/jpeg',$3,$4,'ready')",
        [id, eventId, content.length, digest],
      );
      await f.db.query(
        "insert into public.event_asset_locations(event_id,asset_id,provider,object_id,connection_id,provider_version,verified_at,verification_method,availability) values($1,$2,'drive',$3,$4,'1',now(),'readback_sha256','verified')",
        [eventId, id, id, connection],
      );
      if (!previews) continue;
      const derivative = crypto.randomUUID();
      drive.files.set(derivative, {
        id: derivative,
        name: "preview.jpg",
        size: content.length,
        content,
        version: "1",
        mimeType: "image/jpeg",
      });
      await f.db.query(
        "insert into public.event_media_derivatives(id,event_id,asset_id,kind,recipe_version,private_object_key,bytes) values($1,$2,$3,'thumbnail',$4,$5,$6)",
        [
          derivative,
          eventId,
          id,
          "guest-preview-v1:image/jpeg:" + digest,
          "private:" + id,
          content.length,
        ],
      );
      await f.db.query(
        "insert into public.event_asset_locations(event_id,asset_id,derivative_id,provider,object_id,connection_id,provider_version,verified_at,verification_method,availability) values($1,$2,$3,'drive',$4,$5,'1',now(),'readback_sha256','verified')",
        [eventId, id, derivative, derivative, connection],
      );
      await f.db.query(
        `insert into public.event_analysis_results(event_id,asset_id,kind,recipe_version,source_sha256,metrics,metadata,preview,model_versions,worker_session_id) values($1,$2,'quality','genesis-media-v1',$3,'{}','{"format":"JPEG","width":8,"height":6,"orientation":1}','{}','{}',$4)`,
        [eventId, id, digest, workerId],
      );
    }
  }
  async function counts(eventId) {
    await role(f.db, "postgres");
    const { rows } = await f.db.query(
      "select state,count(*)::int as n from public.event_processing_jobs where event_id=$1 group by state",
      [eventId],
    );
    return Object.fromEntries(rows.map((r) => [r.state, r.n]));
  }
  function processEvent(eventId) {
    return fetch(worker.url, {
      method: "POST",
      headers,
      body: JSON.stringify({ eventId, maxJobs: 25 }),
    });
  }
  function api(body) {
    return cloudWorker.onRequestPost({
      request: new Request("https://gallery.test/api/studio/cloud-worker", {
        method: "POST",
        headers,
        body: JSON.stringify(body),
      }),
      env,
    });
  }
  async function createEvent() {
    const created = await ownerEvents.onRequestPost({
      env,
      request: new Request("https://gallery.test/api/owner/events", {
        method: "POST",
        headers: { ...headers, Origin: "https://gallery.test", Authorization: "Bearer qa-admin" },
        body: JSON.stringify({ name: "Autonomous drain", clientRequestId: crypto.randomUUID() }),
      }),
    });
    assert.equal(created.status, 201);
    return created.json();
  }
  async function eligible() {
    await role(f.db, "postgres");
    return (await f.db.query("select public.event_reconcile_quality_v1() as event_id")).rows[0]
      .event_id;
  }
  function wake(eventId, key = env.CLOUD_RECONCILE_SECRET) {
    return reconcile({
      env,
      request: new Request("https://gallery.test/api/studio/reconcile", {
        method: "POST",
        headers: { ...headers, Authorization: "Bearer " + key },
        body: JSON.stringify({ eventId }),
      }),
    });
  }
  async function recover(eventId) {
    assert.equal(await eligible(), eventId);
    const response = await wake(eventId);
    assert.equal(response.status, 200);
    assert.equal((await response.json()).dispatchState, "dispatched");
  }
  let ageSession = null;
  let agedJobs = 0;
  let stopAtFinish = false;
  let lateEvent = null;
  let importError;
  const interrupted = Promise.withResolvers();
  const onShutdown = Promise.withResolvers();
  let nestedCalls = 0;
  const server = createServer(async (req, res) => {
    try {
      let raw = "";
      for await (const chunk of req) raw += chunk;
      const body = JSON.parse(raw);
      if (body.action === "continue") nestedCalls++;
      if (body.action === "finish" && stopAtFinish) {
        interrupted.resolve(body);
        return; // Lost before commit. The test terminates the entire worker process group.
      }
      const response = await cloudWorker.onRequestPost({
        request: new Request("https://gallery.test" + req.url, {
          method: req.method,
          headers: req.headers,
          body: raw,
        }),
        env,
      });
      if (body.drivePreview && !response.ok && !importError) importError = await response.clone().text();
      if (body.eventId === ageSession && body.action === "finish" && response.ok) {
        // Advance session age, not the DB clock or the worker's lease. 100 * 150s = 4h10m.
        await role(f.db, "postgres");
        const aged = await f.db.query(
          "update public.event_worker_sessions set expires_at=expires_at-interval '150 seconds' where event_id=$1 and is_cloud returning id",
          [body.eventId],
        );
        assert.equal(aged.rows.length, 1);
        agedJobs++;
      }
      if (
        body.action === "claim" &&
        body.eventId === lateEvent &&
        !(await response.clone().json()).job
      ) {
        lateEvent = null;
        // Insert after the last empty claim, before the process-event response.
        await seed(body.eventId, 1);
        onShutdown.resolve(await processEvent(body.eventId));
      }
      res.writeHead(response.status, Object.fromEntries(response.headers));
      res.end(Buffer.from(await response.arrayBuffer()));
    } catch (error) {
      interrupted.reject(error);
      onShutdown.reject(error);
      res.destroy();
    }
  });
  let coldStart = false;
  let wakeCount = 0;
  globalThis.fetch = async (input, init) => {
    if (String(input) === workerUrl + "/process-event") {
      wakeCount++;
      if (coldStart) {
        // Model Render's cold-start latency exceeding the caller's deadline.
        await once(init.signal, "abort");
        throw init.signal.reason;
      }
      return drive.fetcher(worker.url, init);
    }
    return drive.fetcher(input, init);
  };
  try {
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    const endpoint = "http://127.0.0.1:" + server.address().port + "/api/studio/cloud-worker";
    worker = await startWorker(endpoint);
    const tokens = await sealTokens(f.env, "drive:" + connection, {
      access_token: "synthetic-provider-token",
    });
    await role(f.db, "postgres");
    await f.db.query(
      "insert into public.storage_connections(id,provider,account_id,display_name,root_id,encrypted_tokens,token_expires_at,created_by) values($1,'drive','test','Synthetic Drive','root',$2,now()+interval '1 hour',$3)",
      [connection, JSON.stringify(tokens), OWNER],
    );
    const { id: eventId } = await createEvent();
    await role(f.db, "postgres");
    workerId = crypto.randomUUID();
    await f.db.query(
      "insert into public.event_worker_sessions(id,event_id,owner_id,token_hash,expires_at) values($1,$2,$3,repeat('a',64),now()+interval '1 hour')",
      [workerId, eventId, OWNER],
    );
    const { id: originals } = await createEvent();
    for (const [id, count, previews] of [
      [eventId, 60, true],
      [originals, 100, false],
    ]) {
      if (id === originals) ageSession = id;
      await seed(id, count, previews);
      const result = await processEvent(id);
      const summary = await result.json();
      assert.equal(result.status, 200);
      assert.deepEqual(await counts(id), { done: count }, "Worker summary: " + JSON.stringify(summary));
      assert.equal(summary.processed, count);
      assert.equal(summary.failed, 0);
      assert.equal(summary.biometrics, false);
      assert.equal(summary.previewReused, previews ? count : 0);
      assert.equal(summary.originalDecoded, previews ? 0 : count);
      assert.equal(summary.batches, Math.ceil(count / 25));
      assert.equal(summary.continuationDispatched, false);
      assert.equal(nestedCalls, 0);
      assert.equal(wakeCount, 0);
      console.log(count, "processed in", summary.batches, "batches", summary.seconds, "seconds");
    }
    ageSession = null;
    assert.equal(agedJobs, 100);
    const sessions = await f.db.query(
      "select distinct worker_session_id from public.event_processing_jobs where event_id=$1",
      [originals],
    );
    assert.equal(sessions.rows.length, 1);
    assert.ok(sessions.rows[0].worker_session_id);
    await f.db.query(
      "update public.event_worker_sessions set expires_at=now()-interval '1 hour' where id=$1",
      [sessions.rows[0].worker_session_id],
    );
    assert.equal(await eligible(), null);

    assert.equal((await wake(eventId, secret)).status, 401);
    assert.deepEqual(await (await wake(eventId)).json(), { dispatched: false });
    assert.equal(wakeCount, 0);
    await seed(originals, 1);
    stopAtFinish = true;
    const running = processEvent(originals);
    const finish = await Promise.race([
      interrupted.promise,
      running.then(async (response) => {
        throw Error("Worker stopped before finish: " + (await response.text()));
      }),
    ]);
    const { jobId, leaseToken } = finish;
    assert.equal(
      (await api({ eventId: originals, action: "heartbeat", jobId, leaseToken })).status,
      200,
    );
    for (const id of [eventId, originals]) {
      const busy = await processEvent(id);
      assert.equal(busy.status, 429);
      assert.ok(Number(busy.headers.get("Retry-After")) > 0);
      assert.equal((await busy.json()).coalesced, id === originals);
    }
    const lost = assert.rejects(running);
    await worker.stop();
    await lost;
    stopAtFinish = false;
    worker = await startWorker(endpoint);
    assert.equal(await eligible(), null, "Live lease must not dispatch");
    await f.db.query(
      "update public.event_processing_jobs set lease_until=now()-interval '1 second' where id=$1",
      [jobId],
    );
    assert.equal((await api(finish)).status, 409);
    assert.equal(
      (
        await api({
          eventId: originals,
          action: "fetch_media",
          jobId,
          leaseToken,
          assetId: finish.result.assetId,
        })
      ).status,
      403,
    );
    await recover(originals);
    assert.deepEqual(await counts(originals), { done: 101 });
    assert.equal((await api(finish)).status, 409);

    // Damage a synthetic provider response without changing byte length.
    await seed(originals, 1);
    const file = [...drive.files.values()].at(-1);
    file.content[6] ^= 1;
    const retry = await (await processEvent(originals)).json();
    assert.equal(retry.failed, 1);
    assert.deepEqual(await counts(originals), { done: 101, queued: 1 });
    assert.equal(await eligible(), null, "Retry not due");
    file.content[6] ^= 1;
    await f.db.query(
      "update public.event_processing_jobs set available_at=now()-interval '1 second' where state='queued'",
    );
    await recover(originals);
    assert.deepEqual(await counts(originals), { done: 102 });

    lateEvent = originals;
    const draining = await processEvent(originals);
    assert.equal(draining.status, 200);
    assert.equal((await onShutdown.promise).status, 429);
    assert.deepEqual(await counts(originals), { done: 102, queued: 1 });
    await recover(originals);
    assert.deepEqual(await counts(originals), { done: 103 });

    await seed(originals, 1);
    coldStart = true;
    assert.equal(
      await dispatchCloudProcessor(f.catalogue, env, originals, { timeoutMs: 25 }),
      "queued_dispatch_pending",
    );
    coldStart = false;
    assert.deepEqual(await counts(originals), { done: 103, queued: 1 });
    await f.db.exec("delete from public.event_processing_jobs where state='queued'");
    await recover(originals);
    assert.deepEqual(await counts(originals), { done: 104 });
    assert.equal(await eligible(), null);
    assert.equal(nestedCalls, 0);
    assert.equal(wakeCount, 5);

    const imported = await createEvent();
    const folder = {
      id: "existing-restricted-folder",
      mimeType: "application/vnd.google-apps.folder",
      trashed: false,
      capabilities: { canListChildren: true },
      permissions: [{ type: "anyone", role: "reader" }],
    };
    drive.files.set(folder.id, folder);
    const adminRequest = (path, body, bearer = "qa-admin") =>
      new Request("https://gallery.test" + path, {
        method: "POST",
        headers: { ...headers, Origin: "https://gallery.test", Authorization: "Bearer " + bearer },
        body: JSON.stringify(body),
      });
    const link = () => linkStorage({
      env,
      params: { eventId: imported.id },
      request: adminRequest("/api/owner/events/" + imported.id + "/storage", {
        connectionId: connection,
        driveFolder: "https://drive.google.com/drive/u/0/folders/" + folder.id,
      }),
    });
    const refused = await link();
    assert.equal(refused.status, 409);
    assert.match((await refused.json()).error, /publicly shared/);
    folder.permissions = [{ type: "user", role: "owner" }];
    assert.equal((await link()).status, 202);
    await role(f.db, "postgres");
    assert.deepEqual((await f.db.query(
      "select public_code, drive_folder_id, archive_folder_state from public.event_projects where id=$1",
      [imported.id],
    )).rows[0], {
      public_code: imported.public_code, drive_folder_id: folder.id, archive_folder_state: "ready",
    });

    const cameraSizeJpeg = execFileSync(process.env.PYTHON || "python", [
      "-c",
      "import sys; from PIL import Image; Image.new('RGB', (6000, 4000), (96, 75, 50)).save(sys.stdout.buffer, 'JPEG')",
    ]);
    for (let i = 0; i < 50; i++) {
      const content = i === 49 ? cameraSizeJpeg : Buffer.concat([
        syntheticJpeg.slice(0, 2),
        Buffer.from([255, 254, 0, 4, 255, i]),
        syntheticJpeg.slice(2),
      ]);
      const id = "existing-photo-" + i;
      drive.files.set(id, {
        id, name: id + ".jpg", size: content.length, content, version: "1",
        mimeType: "image/jpeg", parents: [folder.id],
        sha256Checksum: createHash("sha256").update(content).digest("hex"),
      });
    }
    const sync = (bearer, body = {}) => syncDrive({
      env, params: { id: imported.id },
      request: adminRequest("/api/admin/events/" + imported.id + "/sync-drive", body, bearer),
    });
    assert.equal((await sync("qa-customer")).status, 403);
    assert.equal((await sync("qa-admin", { pageToken: "forged-token" })).status, 400);
    folder.testPageLength = 30;
    const before = await sync();
    assert.equal(before.status, 200, JSON.stringify(f.diagnostics));
    const { nextPageToken, ...firstPage } = await before.json();
    assert.ok(nextPageToken);
    assert.deepEqual(firstPage, { added: 30, unchanged: 0, conflicts: 0, unsupported: 0 });
    assert.deepEqual(await (await sync("qa-admin", { pageToken: nextPageToken })).json(),
      { added: 20, unchanged: 0, conflicts: 0, unsupported: 0, nextPageToken: null });
    delete folder.testPageLength;
    assert.deepEqual(await (await sync()).json(),
      { added: 0, unchanged: 50, conflicts: 0, unsupported: 0, nextPageToken: null });
    assert.deepEqual(await counts(imported.id), { queued: 50 });
    await role(f.db, "postgres");
    assert.equal(await verifiedImported(imported.id), 0);
    const started = performance.now();
    await recover(imported.id);
    const processingMs = Math.round(performance.now() - started);
    assert.deepEqual(await counts(imported.id), { done: 50 }, JSON.stringify({ importError, diagnostics: f.diagnostics }));
    assert.equal(await verifiedImported(imported.id), 50);
    await role(f.db, "postgres");
    const asset = (await f.db.query(
      "select asset_id from public.event_asset_locations where event_id=$1 and object_id='existing-photo-0'",
      [imported.id],
    )).rows[0].asset_id;
    await f.ownerRpc("event_review_assets_v2", { p_event: imported.id, p_assets: [asset], p_state: "approved" });
    await f.publish(imported.id, [asset]);
    const guest = await f.guest(imported, [asset]);
    const galleryRequest = new Request("https://gallery.test/e/" + imported.public_code, { headers: { Cookie: guest.cookie } });
    const thumbnail = await deliverGuestAsset(galleryRequest, env, asset, "preview");
    assert.equal(thumbnail.status, 200);
    assert.ok((await thumbnail.arrayBuffer()).byteLength > 0);
    const download = await deliverGuestAsset(galleryRequest, env, asset, "original");
    assert.equal(download.status, 200);
    assert.equal(createHash("sha256").update(Buffer.from(await download.arrayBuffer())).digest("hex"),
      drive.files.get("existing-photo-0").sha256Checksum);
    console.log("50 mock-Drive imports processed and verified in", processingMs, "ms");
    drive.files.get("existing-photo-0").sha256Checksum = "a".repeat(64);
    assert.equal((await (await sync()).json()).conflicts, 1);
    folder.permissions = [{ type: "anyone", role: "reader" }];
    assert.equal((await sync()).status, 409);
  } finally {
    await worker?.stop();
    server.closeAllConnections();
    server.close();
    await f.close();
  }
});
