import test from "node:test";
import assert from "node:assert/strict";
import { sha256 } from "@noble/hashes/sha2.js";
import { privateDeliveryFixture, role, CUSTOMER } from "./helpers/private-delivery-fixture.mjs";
import { privateDriveHttp } from "./helpers/private-drive-http.mjs";
import { syntheticJpeg } from "./helpers/synthetic-photo.mjs";
import { prepareJpegPreview } from "../functions/_lib/image-preview.js";
import { sealTokens } from "../functions/_lib/storage-connections.js";
import { onRequestPost as prepare } from "../functions/api/owner/events/[eventId]/assets.js";
import { onRequestPost as testConnection } from "../functions/api/owner/storage-connections.js";
import {
  onRequestPut as chunk,
  onRequestPost as complete,
} from "../functions/api/owner/events/[eventId]/uploads/[uploadId].js";
const hash = (value) =>
  Array.from(sha256(value), (byte) => byte.toString(16).padStart(2, "0")).join("");
const original = syntheticJpeg,
  preview = prepareJpegPreview(original);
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
async function setup(f, event, connection) {
  await role(f.db, "postgres");
  await f.db.query(
    "insert into public.event_storage_roots(event_id,connection_id,provider_folder_id,setup_state) values($1,$2,$3,'ready')",
    [event.id, connection, "private-" + event.id],
  );
  await f.db.query(
    "update public.event_projects set original_connection_id=$1,archive_folder_state='ready' where id=$2",
    [connection, event.id],
  );
}
async function connect(f) {
  const id = crypto.randomUUID();
  await role(f.db, "postgres");
  const tokens = await sealTokens(f.env, "drive:" + id, {
    access_token: "synthetic-provider-token",
  });
  await f.db.query(
    "insert into public.storage_connections(id,provider,account_id,display_name,root_id,encrypted_tokens,token_expires_at) values($1,'drive','test','Private Drive','root',$2,now()+interval '1 hour')",
    [id, JSON.stringify(tokens)],
  );
  return id;
}
async function start(f, event) {
  const id = crypto.randomUUID(),
    params = { eventId: event.id, uploadId: id },
    url = "/api/owner/events/" + event.id + "/uploads/" + id;
  const response = await prepare({
    request: request("/api/owner/events/" + event.id + "/assets", "POST", {
      requestId: id,
      filename: "authorized-synthetic.jpg",
      mime: "image/jpeg",
      bytes: original.length,
      sha256: hash(original),
      previewBytes: preview.length,
      previewMime: "image/jpeg",
      previewSha256: hash(preview),
    }),
    env: f.env,
    params,
  });
  assert.equal(response.status, 201, await response.clone().text());
  return { id, params, url, result: await response.json() };
}
async function transfer(f, upload) {
  for (const [variant, bytes] of [
    ["original", original],
    ["preview", preview],
  ]) {
    const response = await chunk({
      request: request(upload.url + "?variant=" + variant + "&offset=0", "PUT", bytes),
      env: f.env,
      params: upload.params,
    });
    assert.equal(response.status, 200, await response.clone().text());
    assert.equal((await response.json()).complete, true);
  }
}
async function finish(f, upload) {
  const response = await complete({
    request: request(upload.url, "POST", {}),
    env: f.env,
    params: upload.params,
  });
  assert.equal(
    response.status,
    201,
    (await response.clone().text()) + JSON.stringify(f.diagnostics),
  );
  return response.json();
}

test("two event records share immutable verified physical objects without copying registered bytes", async () => {
  const f = await privateDeliveryFixture(),
    previous = globalThis.fetch,
    provider = privateDriveHttp(previous);
  globalThis.fetch = provider.fetcher;
  try {
    const connection = await connect(f),
      firstEvent = await f.event("First event"),
      secondEvent = await f.event("Second event");
    await setup(f, firstEvent, connection);
    await setup(f, secondEvent, connection);
    provider.files.set("root", {
      id: "root",
      mimeType: "application/vnd.google-apps.folder",
      size: 0,
      permissions: [{ type: "user" }],
      capabilities: { canAddChildren: true },
    });
    const healthResponse = await testConnection({
      request: request("/api/owner/storage-connections", "POST", {
        action: "test",
        connectionId: connection,
      }),
      env: f.env,
    });
    assert.equal(healthResponse.status, 200, await healthResponse.clone().text());
    const health = await healthResponse.json();
    assert.deepEqual(health.health, { privateRoot: true, writable: true });
    assert.equal(health.quota.totalBytes, 5000000000000, "Synthetic quota response only");
    assert.equal(health.r2Optional, true);
    provider.files.delete("root");
    const first = await start(f, firstEvent);
    assert.ok(first.result.assetId);
    await role(f.db, "postgres");
    assert.equal(
      (
        await f.db.query("select ingestion_state from public.event_media_assets where id=$1", [
          first.result.assetId,
        ])
      ).rows[0].ingestion_state,
      "pending",
    );
    const second = await start(f, secondEvent);
    assert.notEqual(first.result.assetId, second.result.assetId);
    await role(f.db, "postgres");
    assert.equal(
      (await f.db.query("select count(*)::int as count from public.event_storage_objects")).rows[0]
        .count,
      2,
    );
    await transfer(f, first);
    await finish(f, first);
    const creates = provider.calls.filter((c) => c.method === "POST").length;
    await finish(f, second);
    assert.equal(provider.files.size, 2);
    assert.equal(provider.calls.filter((c) => c.method === "POST").length, creates);
    await role(f.db, "postgres");
    const refs = (
      await f.db.query(
        "select storage_object_id,count(*)::int as references from public.event_asset_locations group by storage_object_id",
      )
    ).rows;
    assert.equal(refs.length, 2);
    assert.ok(refs.every((row) => row.references === 2));
    assert.equal(
      (
        await f.db.query(
          "select count(*)::int as count from public.event_media_assets where ingestion_state='ready'",
        )
      ).rows[0].count,
      2,
    );
    await role(f.db, "authenticated", CUSTOMER);
    await assert.rejects(f.db.query("select * from public.event_storage_objects"));
    await assert.rejects(
      f.db.query("select public.event_claim_storage_object_v1($1,$2)", [
        refs[0].storage_object_id,
        first.id,
      ]),
    );
    await role(f.db, "service_role");
    await assert.rejects(f.db.query("delete from public.event_storage_objects"));
    await assert.rejects(
      f.db.query(
        "update public.event_storage_objects set provider_file_id='replacement' where id=$1",
        [refs[0].storage_object_id],
      ),
    );
  } finally {
    globalThis.fetch = previous;
    await f.close();
  }
});

test("archive pauses provider transfer while copied pre-archive bytes can finalize privately", async () => {
  const f = await privateDeliveryFixture(),
    previous = globalThis.fetch,
    provider = privateDriveHttp(previous);
  globalThis.fetch = provider.fetcher;
  try {
    const connection = await connect(f),
      event = await f.event();
    await setup(f, event, connection);
    const upload = await start(f, event);
    await transfer(f, upload);
    await role(f.db, "postgres");
    await f.db.query(
      "update public.event_projects set lifecycle='archived',previous_lifecycle=lifecycle,publication_state='paused',archived_at=clock_timestamp() where id=$1",
      [event.id],
    );
    const calls = provider.calls.length;
    const denied = await chunk({
      request: request(upload.url + "?variant=original&offset=0", "PUT", original),
      env: f.env,
      params: upload.params,
    });
    assert.equal(denied.status, 409);
    assert.equal(provider.calls.length, calls);
    const committed = await finish(f, upload);
    assert.equal(committed.assetId, upload.result.assetId);
    assert.equal(
      provider.calls.slice(calls).some((call) => call.method === "POST" || call.method === "PUT"),
      false,
    );
    await role(f.db, "postgres");
    const result = (
      await f.db.query(
        "select p.publication_state,a.ingestion_state,a.review_state from public.event_projects p join public.event_media_assets a on a.event_id=p.id where p.id=$1",
        [event.id],
      )
    ).rows[0];
    assert.deepEqual(result, {
      publication_state: "paused",
      ingestion_state: "ready",
      review_state: "unreviewed",
    });
    assert.equal(
      await f.catalogue.rpc("event_guest_asset_v2", {
        p_hash: "a".repeat(64),
        p_asset: committed.assetId,
        p_variant: "original",
      }),
      null,
    );
  } finally {
    globalThis.fetch = previous;
    await f.close();
  }
});

test("storage object leases fence concurrent uploads and recover interrupted claims", async () => {
  const f = await privateDeliveryFixture();
  try {
    const connection = await connect(f),
      one = await f.event(),
      two = await f.event();
    await setup(f, one, connection);
    await setup(f, two, connection);
    const first = await start(f, one),
      second = await start(f, two);
    await role(f.db, "postgres");
    const object = (
      await f.db.query(
        "select original_storage_object_id as id from public.upload_sessions where id=$1",
        [first.id],
      )
    ).rows[0].id;
    const held = await f.catalogue.rpc("event_claim_storage_object_v1", {
      p_id: object,
      p_request: first.id,
    });
    assert.equal(
      await f.catalogue.rpc("event_claim_storage_object_v1", {
        p_id: object,
        p_request: second.id,
      }),
      null,
    );
    await role(f.db, "postgres");
    await f.db.query(
      "update public.event_storage_objects set lease_until=now()-interval '1 second' where id=$1",
      [object],
    );
    const recovered = await f.catalogue.rpc("event_claim_storage_object_v1", {
      p_id: object,
      p_request: second.id,
    });
    assert.notEqual(held.lease_token, recovered.lease_token);
    assert.equal(
      await f.catalogue.rpc("event_checkpoint_storage_object_v1", {
        p_id: object,
        p_request: first.id,
        p_lease: held.lease_token,
        p_file: "stale",
        p_transfer: null,
      }),
      false,
    );
    assert.equal(
      await f.catalogue.rpc("event_checkpoint_storage_object_v1", {
        p_id: object,
        p_request: second.id,
        p_lease: recovered.lease_token,
        p_file: "reserved",
        p_transfer: null,
      }),
      true,
    );
  } finally {
    await f.close();
  }
});

test("verified legacy originals require manifest adoption before another physical copy", async () => {
  const f = await privateDeliveryFixture();
  try {
    const connection = await connect(f),
      event = await f.event(),
      asset = crypto.randomUUID();
    await setup(f, event, connection);
    await role(f.db, "postgres");
    await f.db.query(
      "insert into public.event_media_assets(id,event_id,sha256,bytes,filename,mime,review_state) values($1,$2,$3,$4,'legacy.jpg','image/jpeg','approved')",
      [asset, event.id, hash(original), original.length],
    );
    await f.db.query(
      "insert into public.event_asset_locations(event_id,asset_id,provider,object_id,connection_id,provider_version,verified_at,verification_method,availability) values($1,$2,'drive','legacy-original',$3,'1',now(),'readback_sha256','verified')",
      [event.id, asset, connection],
    );
    const response = await prepare({
      request: request("/api/owner/events/" + event.id + "/assets", "POST", {
        requestId: crypto.randomUUID(),
        filename: "legacy-original.jpg",
        mime: "image/jpeg",
        bytes: original.length,
        sha256: hash(original),
        previewBytes: preview.length,
        previewMime: "image/jpeg",
        previewSha256: hash(preview),
      }),
      env: f.env,
      params: { eventId: event.id },
    });
    assert.equal(response.status, 409);
    assert.ok(f.diagnostics.some((item) => item.message.includes("Adopt its manifest")));
    await role(f.db, "postgres");
    assert.equal(
      (await f.db.query("select count(*)::int as count from public.event_storage_objects")).rows[0]
        .count,
      0,
    );
    assert.equal(
      (
        await f.db.query(
          "select count(*)::int as count from public.event_media_assets where event_id=$1",
          [event.id],
        )
      ).rows[0].count,
      1,
    );
  } finally {
    await f.close();
  }
});
