/** Actual Python client -> local HTTP handlers -> migrated PostgreSQL fixture.
 * Provider OAuth/Drive HTTP are synthetic, and photographs contain no people.
 */
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtemp, mkdir, writeFile, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { privateGalleryServer } from "./helpers/private-gallery-server.mjs";
import { role } from "./helpers/private-delivery-fixture.mjs";
import { syntheticJpeg } from "./helpers/synthetic-photo.mjs";
import { sealTokens } from "../functions/_lib/storage-connections.js";

const root = fileURLToPath(new URL("../", import.meta.url));
const directory = await mkdtemp(join(tmpdir(), "rajmoti-worker-bridge-"));
let fixture;
function runPython(args) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.env.PYTHON || "python", args, {
      cwd: root,
      stdio: ["ignore", "pipe", "pipe"],
    });
    let stdout = "",
      stderr = "",
      settled = false;
    const timer = setTimeout(() => {
      child.kill("SIGKILL");
      if (!settled) {
        settled = true;
        reject(Error("Python worker exceeded its 30-second synthetic test budget"));
      }
    }, 30000);
    child.stdout.on("data", (chunk) => {
      stdout += chunk;
      if (stdout.length > 65536) child.kill("SIGKILL");
    });
    child.stderr.on("data", (chunk) => {
      stderr += chunk;
      if (stderr.length > 65536) child.kill("SIGKILL");
    });
    child.on("error", (error) => {
      clearTimeout(timer);
      if (!settled) {
        settled = true;
        reject(error);
      }
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      if (settled) return;
      settled = true;
      if (code !== 0) return reject(Error("Python worker exited " + code + "\n" + stderr));
      try {
        resolve(JSON.parse(stdout));
      } catch (error) {
        reject(error);
      }
    });
  });
}
try {
  fixture = await privateGalleryServer();
  const { f, base } = fixture;
  assert.equal(f.env.STUDIO_PRIVATE_FILES, undefined);
  const ownerHeaders = {
    Authorization: "Bearer qa-admin",
    Origin: base,
    "Content-Type": "application/json",
  };
  async function request(path, method = "GET", body) {
    const response = await fetch(base + path, {
      method,
      headers: ownerHeaders,
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    const data = await response.json();
    assert.ok(
      response.ok,
      method + " " + path + " -> " + response.status + " " + JSON.stringify(data),
    );
    return data;
  }
  const created = await request("/api/owner/events", "POST", {
    action: "create",
    name: "Synthetic Python worker bridge",
    clientRequestId: crypto.randomUUID(),
  });
  const eventId = created.id;
  assert.ok(eventId);
  const eventPath = "/api/owner/events/" + eventId;
  const originalUrl = created.publicUrl;
  assert.match(originalUrl, /\/e\/[a-f0-9]{32}$/);
  const connection = crypto.randomUUID();
  const tokens = await sealTokens(f.env, "drive:" + connection, {
    access_token: "synthetic-provider-token",
    refresh_token: "synthetic-refresh",
  });
  await role(f.db, "postgres");
  await f.db.query(
    "insert into public.storage_connections(id,provider,account_id,display_name,root_id,encrypted_tokens,token_expires_at) values($1,'drive',$3,'Synthetic private Drive','private-root',$2,now()+interval '1 hour')",
    [connection, JSON.stringify(tokens), connection],
  );
  await request(eventPath + "/storage", "POST", { connectionId: connection });
  const digest = createHash("sha256").update(syntheticJpeg).digest("hex");
  const upload = await request(eventPath + "/assets", "POST", {
    requestId: crypto.randomUUID(),
    filename: "authorized-synthetic.jpg",
    mime: "image/jpeg",
    bytes: syntheticJpeg.length,
    sha256: digest,
    previewBytes: syntheticJpeg.length,
    previewSha256: digest,
    previewMime: "image/jpeg",
  });
  assert.ok(upload.assetId);
  const originals = join(directory, "originals"),
    state = join(directory, "state");
  await mkdir(originals);
  const originalPath = join(originals, "authorized-synthetic.jpg");
  await writeFile(originalPath, syntheticJpeg);
  const pairing = await request(eventPath + "/worker", "POST", { action: "pair" });
  assert.equal(pairing.eventId, eventId);
  assert.equal(pairing.biometrics, false);
  assert.equal(pairing.mode, "quality-only");
  assert.equal(pairing.endpoint, base + "/api/studio/worker");
  const connectionFile = join(directory, "private-connection.json");
  await writeFile(connectionFile, JSON.stringify(pairing), { mode: 0o600 });
  const worker = await runPython([
    "genesis/vision/studio_worker.py",
    "--connection",
    connectionFile,
    "--folder",
    originals,
    "--state",
    state,
    "--allow-local-test",
  ]);
  assert.equal(worker.processed, 1);
  assert.equal(worker.failed, 0);
  assert.equal(worker.biometrics, false);
  assert.deepEqual(worker.localQueue, { done: 1 });
  const analysis = await request(eventPath + "/analysis");
  assert.equal(analysis.items.length, 1);
  assert.equal(analysis.items[0].asset_id, upload.assetId);
  assert.equal(analysis.items[0].source_sha256, digest);
  assert.deepEqual(analysis.items[0].model_versions.pretrainedModels, []);
  const status = await request(eventPath + "/worker");
  assert.equal(status.processing.done, 1);
  assert.equal(status.worker.state, "completed");
  await role(f.db, "postgres");
  const pending = (
    await f.db.query("select ingestion_state from public.event_media_assets where id=$1", [
      upload.assetId,
    ])
  ).rows[0];
  assert.equal(
    pending.ingestion_state,
    "pending",
    "Analysis completes independently of original transfer",
  );
  const uploadPath = eventPath + "/uploads/" + upload.uploadId;
  await request(uploadPath);
  for (const variant of ["original", "preview"]) {
    const response = await fetch(base + uploadPath + "?variant=" + variant + "&offset=0", {
      method: "PUT",
      headers: {
        Authorization: "Bearer qa-admin",
        Origin: base,
        "Content-Type": "application/octet-stream",
      },
      body: syntheticJpeg,
    });
    assert.ok(
      response.ok,
      "Authenticated " +
        variant +
        " transfer -> " +
        response.status +
        " " +
        (await response.text()),
    );
  }
  const committed = await request(uploadPath, "POST");
  assert.equal(committed.assetId, upload.assetId);
  assert.equal(committed.state, "verified");
  await role(f.db, "postgres");
  const event = (
    await f.db.query(
      "select public_code,publication_state from public.event_projects where id=$1",
      [eventId],
    )
  ).rows[0];
  assert.equal(event.publication_state, "coming_soon");
  assert.ok(originalUrl.endsWith("/e/" + event.public_code));
  const asset = (
    await f.db.query("select sha256,ingestion_state from public.event_media_assets where id=$1", [
      upload.assetId,
    ])
  ).rows[0];
  assert.equal(asset.sha256, digest);
  assert.equal(asset.ingestion_state, "ready");
  const locations = (
    await f.db.query(
      "select object_id,derivative_id from public.event_asset_locations where event_id=$1 and asset_id=$2",
      [eventId, upload.assetId],
    )
  ).rows;
  assert.equal(locations.length, 2);
  const originalLocation = locations.find((row) => row.derivative_id === null);
  assert.ok(originalLocation);
  assert.equal(
    createHash("sha256")
      .update(fixture.provider.files.get(originalLocation.object_id).content)
      .digest("hex"),
    digest,
  );
  assert.equal(
    (await f.db.query("select count(*)::int n from public.guest_asset_grants")).rows[0].n,
    0,
  );
  assert.deepEqual(await readFile(originalPath), Buffer.from(syntheticJpeg));
  const report = {
    synthetic: true,
    realPythonClient: true,
    realHttpHandlers: true,
    realMigratedSql: true,
    providerHttpSynthetic: true,
    originalsUnchanged: true,
    analysisWhileArchivePending: true,
    canonicalHashAndProviderIdVerified: true,
    publicationUnchanged: true,
    r2Configured: false,
    biometrics: false,
    worker,
    workerHttpRequests: fixture.requests.filter((row) => row.path === "/api/studio/worker").length,
  };
  await writeFile(join(fixture.out, "python-worker-bridge.json"), JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
} finally {
  await fixture?.close();
  await rm(directory, { recursive: true, force: true });
}
