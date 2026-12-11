import test from "node:test";
import assert from "node:assert/strict";
import { DriveStorage } from "../functions/_lib/providers/drive.js";
import { OneDriveStorage } from "../functions/_lib/providers/onedrive.js";
import { ProviderHttp } from "../functions/_lib/providers/common.js";
import {
  oauthConfiguration,
  connectionToken,
  sealTokens,
} from "../functions/_lib/storage-connections.js";
import { normalizedQuota } from "../functions/api/owner/storage-connections.js";
import { deliverOwnerAsset } from "../functions/_lib/owner-media.js";
import { guardedStream } from "../functions/_lib/guest-delivery.js";

test("safe reads honor short Retry-After with a bounded retry and never replay a mutation", async () => {
  for (const method of ["GET", "POST"]) {
    let calls = 0;
    const delays = [];
    const http = new ProviderHttp({
      provider: "drive",
      token: async () => "private",
      sleep: async (delay) => delays.push(delay),
      fetcher: async () =>
        ++calls === 1
          ? new Response(null, { status: 429, headers: { "Retry-After": "1" } })
          : Response.json({ ok: true }),
    });
    if (method === "GET")
      assert.equal((await http.request("https://www.googleapis.com/test", { method })).status, 200);
    else
      await assert.rejects(
        http.request("https://www.googleapis.com/test", { method }),
        (e) => e.status === 429,
      );
    assert.equal(calls, method === "GET" ? 2 : 1);
    assert.deepEqual(delays, method === "GET" ? [1000] : []);
  }
});
test("Drive storage exhaustion is separate from persisted daily throttling", async () => {
  for (const [reason, status] of [
    ["storageQuotaExceeded", 507],
    ["dailyLimitExceeded", 429],
  ]) {
    let persisted = 0,
      calls = 0;
    const storage = new DriveStorage({
      token: async () => "private",
      onThrottle: async () => persisted++,
      fetcher: async () => {
        calls++;
        return Response.json({ error: { errors: [{ reason }] } }, { status: 403 });
      },
    });
    await assert.rejects(storage.getMetadata("photo"), (e) => e.status === status);
    assert.equal(calls, 1);
    assert.equal(persisted, status === 429 ? 1 : 0);
  }
});
test("missing or unrestricted Drive ACLs and unrestricted OneDrive permission pages fail closed", async () => {
  for (const permissions of [undefined, [{ type: "anyone" }], [{ type: "domain" }]]) {
    const drive = new DriveStorage({
      token: async () => "private",
      fetcher: async () => Response.json({ id: "photo", size: 3, version: "1", permissions }),
    });
    await assert.rejects(drive.getMetadata("photo"), (e) => e.status === 409);
  }
  let pages = 0;
  const one = new OneDriveStorage({
    driveId: "test",
    token: async () => "private",
    fetcher: async (url) => {
      if (!url.includes("permissions"))
        return Response.json({ id: "photo", size: 3, eTag: "1", file: {} });
      pages++;
      return Response.json(
        pages === 1
          ? {
              value: [],
              "@odata.nextLink":
                "https://graph.microsoft.com/v1.0/drives/test/items/photo/permissions?$skiptoken=next",
            }
          : { value: [{ link: { scope: "anonymous" } }] },
      );
    },
  });
  await assert.rejects(one.getMetadata("photo"), (e) => e.status === 409);
  assert.equal(pages, 2);
});
test("Drive-only authorization preserves registered callback and rejects arbitrary redirects", () => {
  const env = { EVENT_DRIVE_CLIENT_ID: "test", EVENT_DRIVE_CLIENT_SECRET: "private" };
  const config = oauthConfiguration(env, "drive", "https://rajmotistudio.in");
  assert.equal(config.redirectUri, "https://rajmotistudio.in/api/event-drive-callback");
  assert.equal(config.scope, "https://www.googleapis.com/auth/drive.file");
  assert.throws(() =>
    oauthConfiguration(
      { ...env, EVENT_DRIVE_CALLBACK_PATH: "https://attacker.invalid" },
      "drive",
      "https://rajmotistudio.in",
    ),
  );
  assert.deepEqual(normalizedQuota("drive", { limit: "100", usage: "100" }), {
    totalBytes: 100,
    usedBytes: 100,
    remainingBytes: 0,
    state: "full",
  });
  assert.equal(normalizedQuota("onedrive", {}).state, "unknown");
});
test("owner retrieval binds event and canonical ready photo before any private provider request", async () => {
  const event = crypto.randomUUID(),
    id = crypto.randomUUID();
  let opens = 0;
  const base = {
    authorizeOwner: async () => ({
      request: async (path) => {
        assert.ok(path.includes("event_id=eq." + event));
        assert.ok(path.includes("id=eq." + id));
        return [];
      },
    }),
    catalogue: {
      request: async () => assert.fail("No private query before owner photo authorization"),
    },
    openStorage: async () => {
      opens++;
    },
  };
  await assert.rejects(
    deliverOwnerAsset(
      new Request("https://gallery.test/download"),
      {},
      event,
      id,
      "original",
      base,
    ),
    (e) => e.status === 404,
  );
  base.authorizeOwner = async () => ({
    request: async () => [{ id, event_id: event, ingestion_state: "pending" }],
  });
  await assert.rejects(
    deliverOwnerAsset(
      new Request("https://gallery.test/download"),
      {},
      event,
      id,
      "original",
      base,
    ),
    (e) => e.status === 404,
  );
  assert.equal(opens, 0);
});
test("owner delivery streams a version-bound private Range with safe attachment metadata", async () => {
  const event = crypto.randomUUID(),
    id = crypto.randomUUID(),
    asset = {
      id,
      event_id: event,
      filename: "../../private\nphoto.jpg",
      mime: "image/jpeg",
      bytes: 3,
      ingestion_state: "ready",
    };
  let opens = 0;
  const options = {
    authorizeOwner: async () => ({ request: async () => [asset] }),
    catalogue: {
      request: async () => [
        {
          provider: "drive",
          object_id: "private-photo",
          connection_id: crypto.randomUUID(),
          provider_version: "1",
          verified_at: new Date().toISOString(),
        },
      ],
    },
    openStorage: async () => ({
      openRead: async (location, { range }) => {
        opens++;
        assert.equal(range, "bytes=1-2");
        return new Response(new Uint8Array([2, 3]), {
          status: 206,
          headers: { "Content-Range": "bytes 1-2/3", "Content-Length": "2" },
        });
      },
    }),
  };
  const response = await deliverOwnerAsset(
    new Request("https://gallery.test/download", { headers: { Range: "bytes=1-2" } }),
    {},
    event,
    id,
    "original",
    options,
  );
  assert.equal(response.status, 206);
  assert.equal(response.headers.get("X-Photo-Bytes"), "3");
  assert.match(response.headers.get("ETag"), /^"[a-f0-9]{64}"$/);
  assert.equal(response.headers.get("Content-Disposition").includes("\n"), false);
  assert.deepEqual([...new Uint8Array(await response.arrayBuffer())], [2, 3]);
  await assert.rejects(
    deliverOwnerAsset(
      new Request("https://gallery.test/download", { headers: { "If-Match": '"changed"' } }),
      {},
      event,
      id,
      "original",
      options,
    ),
    (e) => e.status === 412,
  );
  assert.equal(opens, 1);
});
test("stream reauthorization budget cancels upstream before another chargeable check", async () => {
  let checks = 0,
    cancelled = false;
  const abort = new AbortController();
  const upstream = new ReadableStream({
    pull(controller) {
      controller.enqueue(new Uint8Array(1024 * 1024));
    },
    cancel() {
      cancelled = true;
    },
  });
  const stream = guardedStream(upstream, async () => checks++, abort, 10 * 1024 * 1024, {
    maxRechecks: 2,
  });
  await assert.rejects(new Response(stream).arrayBuffer(), (e) => e.status === 503);
  assert.equal(checks, 2);
  assert.equal(abort.signal.aborted, true);
  assert.equal(cancelled, true);
});
test("revoked refresh credentials clear only their fenced lease and require reconnect", async () => {
  const env = {
    EVENT_DRIVE_CLIENT_ID: "test",
    EVENT_DRIVE_CLIENT_SECRET: "private",
    EVENT_GALLERY_SECRET: "synthetic-private-encryption-key-".repeat(3),
  };
  const id = crypto.randomUUID(),
    lease = crypto.randomUUID();
  const connection = {
    id,
    provider: "drive",
    token_revision: 7,
    token_expires_at: new Date(0).toISOString(),
    encrypted_tokens: await sealTokens(env, "drive:" + id, {
      access_token: "expired",
      refresh_token: "revoked",
    }),
  };
  const previous = globalThis.fetch;
  let patched;
  globalThis.fetch = async (url, options) => {
    assert.equal(url, "https://oauth2.googleapis.com/token");
    assert.equal(options.body.get("grant_type"), "refresh_token");
    return Response.json({ error: "invalid_grant" }, { status: 400 });
  };
  try {
    const catalogue = {
      rpc: async (name) => {
        assert.equal(name, "event_claim_refresh_v2");
        return { ...connection, refresh_lease: lease };
      },
      request: async (path, method, fields) => {
        patched = { path, method, fields };
      },
    };
    await assert.rejects(
      connectionToken(env, catalogue, connection),
      (error) => error.status === 401 && error.reconnect === true,
    );
    assert.ok(patched.path.includes("refresh_lease=eq." + lease));
    assert.ok(patched.path.includes("token_revision=eq.7"));
    assert.deepEqual(patched.fields, {
      refresh_lease: null,
      refresh_lease_until: null,
      status: "reconnect_required",
    });
  } finally {
    globalThis.fetch = previous;
  }
});
