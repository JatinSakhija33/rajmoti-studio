import { createHash } from "node:crypto";
import test from "node:test";
import assert from "node:assert/strict";
import { DriveStorage } from "../functions/_lib/providers/drive.js";
import { OneDriveStorage } from "../functions/_lib/providers/onedrive.js";
import { privateTransferUrl, retrySeconds } from "../functions/_lib/providers/common.js";
import { putAndVerify, verifyReadback } from "../functions/_lib/provider-ingest.js";
import {
  sealTokens,
  openTokens,
  storageForLocation,
} from "../functions/_lib/storage-connections.js";

test("OneDrive capability URLs stay server-side and never receive OAuth bearer credentials", async () => {
  const calls = [];
  const storage = new OneDriveStorage({
    driveId: "synthetic-drive",
    token: async () => "synthetic-provider-secret",
    fetcher: async (url, options) => {
      calls.push({ url, headers: options.headers });
      if (url.includes("/permissions")) return Response.json({ value: [] });
      if (url.startsWith("https://graph.microsoft.com/"))
        return Response.json({
          id: "photo",
          name: "sample.jpg",
          size: 3,
          file: { mimeType: "image/jpeg" },
          eTag: "version-1",
          "@microsoft.graph.downloadUrl": "https://files.1drv.com/private-capability",
        });
      if (url === "https://files.1drv.com/private-capability")
        return new Response(null, {
          status: 302,
          headers: { Location: "https://tenant.sharepoint.com/private-bytes" },
        });
      return new Response(new Uint8Array([1, 2]), {
        status: 206,
        headers: { "Content-Range": "bytes 0-1/3" },
      });
    },
  });
  const result = await storage.openRead(
    { file_id: "photo", bytes: 3, provider_version: "version-1" },
    { range: "bytes=0-1" },
  );
  assert.equal(result.status, 206);
  assert.equal(calls.length, 4);
  assert.equal(calls[0].headers.get("Authorization"), "Bearer synthetic-provider-secret");
  assert.equal(calls[1].headers.get("Authorization"), "Bearer synthetic-provider-secret");
  for (const call of calls.slice(2)) {
    assert.equal(call.headers.has("Authorization"), false);
    assert.equal(call.headers.get("Range"), "bytes=0-1");
  }
  await result.body.cancel();
});
test("provider transfer addresses block arbitrary origins, credentials and redirect SSRF", async () => {
  for (const value of [
    "http://files.1drv.com/x",
    "https://files.1drv.com.attacker.test/x",
    "https://user:pass@files.1drv.com/x",
    "https://127.0.0.1/x",
    "https://tenant.sharepoint.com:8443/x",
  ])
    assert.throws(() => privateTransferUrl(value, "onedrive"));
  const storage = new OneDriveStorage({
    driveId: "test",
    token: async () => "secret",
    fetcher: async (url) =>
      url.includes("/permissions")
        ? Response.json({ value: [] })
        : url.startsWith("https://graph.microsoft.com/")
          ? Response.json({
              id: "photo",
              size: 3,
              eTag: "1",
              file: {},
              "@microsoft.graph.downloadUrl": "https://attacker.test/capture",
            })
          : assert.fail("External capability request must be rejected"),
  });
  await assert.rejects(storage.openRead({ file_id: "photo", bytes: 3 }), /not permitted/);
});
test("throttling is persisted once and each adapter stops without retry storms", async () => {
  for (const provider of ["drive", "onedrive"]) {
    let calls = 0,
      delay;
    const options = {
      driveId: "test",
      token: async () => "secret",
      onThrottle: async (value) => (delay = value),
      fetcher: async () => {
        calls++;
        return new Response("{}", { status: 429, headers: { "Retry-After": "45" } });
      },
    };
    const storage = provider === "drive" ? new DriveStorage(options) : new OneDriveStorage(options);
    await assert.rejects(
      storage.getMetadata("photo"),
      (e) => e.status === 429 && e.retryAfter === 45,
    );
    assert.equal(calls, 1);
    assert.equal(delay, 45);
  }
  let delay;
  const drive = new DriveStorage({
    token: async () => "secret",
    onThrottle: async (value) => (delay = value),
    fetcher: async () =>
      Response.json({ error: { errors: [{ reason: "downloadQuotaExceeded" }] } }, { status: 403 }),
  });
  await assert.rejects(drive.getMetadata("photo"), (e) => e.status === 429);
  assert.equal(delay, 30);
  assert.equal(retrySeconds("Thu, 01 Jan 1970 00:01:00 GMT", 30000), 30);
  assert.equal(retrySeconds("7200"), 7200);
});
test("Drive and OneDrive enforce their individual non-final chunk alignment", async () => {
  let requests = 0;
  const fetcher = async () => {
    requests++;
    return Response.json({ id: "photo", size: 3, version: 1, file: {} });
  };
  const drive = new DriveStorage({ token: async () => "secret", fetcher }),
    one = new OneDriveStorage({ driveId: "drive", token: async () => "secret", fetcher });
  await assert.rejects(
    drive.uploadChunk(
      { url: "https://www.googleapis.com/upload/x", bytes: 600000 },
      new Uint8Array(320 * 1024),
      0,
      320 * 1024,
    ),
    /256 KiB/,
  );
  await assert.rejects(
    one.uploadChunk(
      { url: "https://up.1drv.com/x", bytes: 600000 },
      new Uint8Array(256 * 1024),
      0,
      256 * 1024,
    ),
    /320 KiB/,
  );
  assert.equal(requests, 0);
});
test("readback hashing is incremental, bounded and cancels oversized provider content", async () => {
  const input = new Uint8Array([1, 2, 3]);
  const result = await verifyReadback(new Response(input).body, 3, { captureLimit: 2 });
  assert.equal(result.head.length, 2);
  assert.equal(result.bytes, 3);
  assert.equal(result.sha256.length, 64);
  await assert.rejects(verifyReadback(new Response(input).body, 2), /exceed/);
  await assert.rejects(verifyReadback(new Response(input).body, 4), /incomplete/);
});
test("resumable ingestion recovers provider-confirmed offsets after lost upload responses", async () => {
  const input = new Uint8Array([1, 2, 3, 4]);
  let offset;
  const storage = {
    findFile: async () => null,
    getCapabilities: () => ({ chunkMultiple: 1 }),
    inspectUpload: async () => ({ received: "bytes=0-1" }),
    uploadChunk: async (session, body, start) => {
      offset = start;
      assert.deepEqual([...body], [3, 4]);
      return { complete: true, file: { id: "photo", bytes: 4, version: "1" } };
    },
    openRead: async () => new Response(input),
  };
  const result = await putAndVerify(storage, {
    parentId: "root",
    name: "test",
    mime: "image/jpeg",
    bytes: input,
    operationId: "operation",
    savedSession: { bytes: 4 },
    saveSession: async () => assert.fail("Existing transfer should be reused"),
  });
  assert.equal(offset, 2);
  assert.equal(result.file_id, "photo");
});
test("encrypted provider tokens are bound to their connection and R2 never silently activates", async () => {
  const env = { EVENT_GALLERY_SECRET: "synthetic-encryption-key-".repeat(3) };
  const envelope = await sealTokens(env, "drive:one", { access_token: "synthetic-secret" });
  assert.equal(JSON.stringify(envelope).includes("synthetic-secret"), false);
  assert.equal((await openTokens(env, "drive:one", envelope)).access_token, "synthetic-secret");
  await assert.rejects(openTokens(env, "drive:other", envelope), (e) => e.status === 503);
  await assert.rejects(
    storageForLocation(
      { ...env, STUDIO_PRIVATE_FILES: {} },
      { connection: () => assert.fail("No fallback connection") },
      { provider: "r2" },
    ),
    (e) => e.status === 503,
  );
});

test("Workers SHA-256 stream matches portable readback and aborts incomplete data", async () => {
  const chunks = [new Uint8Array(65536).fill(2), new Uint8Array(7).fill(1)];
  const stream = () =>
    new ReadableStream({
      start(controller) {
        for (const bytes of chunks) controller.enqueue(bytes);
        controller.close();
      },
    });
  const length = chunks[0].length + chunks[1].length;
  const portable = await verifyReadback(stream(), length, { captureLimit: 3 });
  let writes = 0,
    aborts = 0;
  crypto.DigestStream = class extends WritableStream {
    constructor(algorithm) {
      assert.equal(algorithm, "SHA-256");
      const hash = createHash("sha256");
      const digest = Promise.withResolvers();
      super({
        write(bytes) {
          writes++;
          hash.update(bytes);
        },
        close() {
          digest.resolve(hash.digest());
        },
        abort() {
          aborts++;
          digest.reject(Error("Aborted"));
        },
      });
      this.digest = digest.promise;
    }
  };
  try {
    assert.deepEqual(await verifyReadback(stream(), length, { captureLimit: 3 }), portable);
    assert.equal(writes, 2);
    await assert.rejects(verifyReadback(stream(), length + 1), /incomplete/);
    await assert.rejects(verifyReadback(stream(), length - 1), /exceed/);
    assert.equal(aborts, 2);
  } finally {
    delete crypto.DigestStream;
  }
});
