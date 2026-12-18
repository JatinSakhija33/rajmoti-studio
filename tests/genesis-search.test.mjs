import test from "node:test";
import assert from "node:assert/strict";
import { genesisFixture } from "./helpers/genesis-fixture.mjs";
import { role, CUSTOMER } from "./helpers/private-delivery-fixture.mjs";
import { syntheticFaceIndex } from "./helpers/private-face-index.mjs";
import { searchGuestFaces } from "../functions/_lib/face-search.js";
import { listGuestMatches, deliverGuestAsset } from "../functions/_lib/guest-delivery.js";
import { inspectPrivateIndex, unitEmbedding } from "../functions/_lib/private-face-index.js";
const request = (cookie, path = "/api/guest/search") =>
  new Request("https://gallery.test" + path, { headers: { Cookie: cookie } });

test("trusted matching returns only existing authorized grants and works with no local agent", async () => {
  const f = await genesisFixture();
  try {
    const event = await f.event(),
      { assets, connection } = await f.approvedAssets(event.id, 3);
    await f.publish(event.id, assets);
    const guest = await f.guest(event, assets.slice(0, 2)),
      second = await f.guest(event, assets);
    await role(f.db, "postgres");
    const tenant = crypto.randomUUID(),
      model = crypto.randomUUID();
    await f.db.query(
      "insert into public.photographer_tenants(id,name,search_enabled) values($1,'Synthetic studio',true)",
      [tenant],
    );
    await f.db.query("update public.event_projects set face_consent_enabled=true,tenant_id=$1 where id=$2", [
      tenant,
      event.id,
    ]);
    await f.db.query(
      "insert into public.genesis_models(id,model_name,revision,weight_sha256,preprocessing,dimension,license_spdx,license_source,commercial_approved,recognition_calibrated,threshold,model_bytes) values($1,'SYNTHETIC ONLY','test',$2,'test-v1',4,'test','https://example.invalid',true,true,.8,1)",
      [model, "a".repeat(64)],
    );
    const binding = {
      format: "genesis-index-v1",
      tenant_id: tenant,
      event_id: event.id,
      model_sha256: "a".repeat(64),
      preprocessing: "test-v1",
      dimension: 4,
      precision: "float32",
    };
    const index = syntheticFaceIndex(binding, [
      { id: assets[0], vector: [1, 0, 0, 0] },
      { id: assets[1], vector: [0, 1, 0, 0] },
      { id: assets[2], vector: [1, 0, 0, 0] },
    ]);
    const version = (
      await f.db.query("select access_version from public.event_projects where id=$1", [event.id])
    ).rows[0].access_version;
    await f.db.query(
      "insert into public.event_face_index_shards(tenant_id,event_id,model_id,connection_id,provider,provider_file_id,provider_version,sha256,bytes,face_count,publication_version,verified_at,expires_at) values($1,$2,$3,$4,'drive','private-index','1',$5,$6,3,$7,now(),now()+interval '1 day')",
      [tenant, event.id, model, connection, index.sha256, index.bytes.length, version],
    );
    const env = {
      ...f.env,
      EVENT_FACE_SEARCH_ENABLED: "true",
      FACE_MODEL_COMMERCIAL_APPROVED: "true",
    };
    const openStorage = async () => ({ openRead: async () => new Response(index.bytes) });
    const body = {
      consent: true,
      consentVersion: "face-search-v1",
      modelId: model,
      modelSha256: "a".repeat(64),
      preprocessing: "test-v1",
      embedding: [1, 0, 0, 0],
    };
    const found = await searchGuestFaces(request(guest.cookie), env, body, {
      catalogue: f.catalogue,
      openStorage,
    });
    assert.equal(found.count, 1);
    assert.equal(found.discoveryOnly, true);
    assert.equal(JSON.stringify(found).includes("private-index"), false);
    const page = await listGuestMatches(
      request(guest.cookie, "/api/guest/matches?search=" + found.search),
      env,
      f.catalogue,
    );
    assert.deepEqual(
      page.items.map((row) => row.assetId),
      [assets[0]],
    );
    await assert.rejects(
      listGuestMatches(
        request(second.cookie, "/api/guest/matches?search=" + found.search),
        env,
        f.catalogue,
      ),
      (e) => e.status === 403,
    );
    const privatePreview = await deliverGuestAsset(
      request(guest.cookie),
      env,
      assets[0],
      "preview",
      {
        catalogue: f.catalogue,
        openStorage: async () => ({
          openRead: async () => new Response(new Uint8Array([1, 2, 3])),
        }),
      },
    );
    assert.equal((await privatePreview.arrayBuffer()).byteLength, 3);
    const noMatch = await searchGuestFaces(
      request(guest.cookie),
      env,
      { ...body, embedding: [0, 0, 1, 0] },
      { catalogue: f.catalogue, openStorage },
    );
    assert.equal(noMatch.count, 0);
    await assert.rejects(
      searchGuestFaces(
        request(guest.cookie),
        env,
        { ...body, consent: false },
        { catalogue: f.catalogue, openStorage },
      ),
      /consent/,
    );
    await role(f.db, "postgres");
    await f.db.query("update public.event_media_assets set review_state='excluded' where id=$1", [
      assets[0],
    ]);
    assert.equal(
      (
        await listGuestMatches(
          request(guest.cookie, "/api/guest/matches?search=" + found.search),
          env,
          f.catalogue,
        )
      ).items.length,
      0,
    );
    for (let i = 0; i < 3; i++)
      await searchGuestFaces(request(guest.cookie), env, body, {
        catalogue: f.catalogue,
        openStorage,
      });
    await assert.rejects(
      searchGuestFaces(request(guest.cookie), env, body, { catalogue: f.catalogue, openStorage }),
      (e) => e.status === 429,
    );
    await role(f.db, "authenticated", CUSTOMER);
    await assert.rejects(
      f.db.query("select * from public.event_face_index_shards"),
      /permission denied/,
    );
  } finally {
    await f.close();
  }
});
test("index binding, integrity, dimensions and nonfinite queries fail closed", () => {
  const binding = {
    format: "genesis-index-v1",
    tenant_id: crypto.randomUUID(),
    event_id: crypto.randomUUID(),
    model_sha256: "a".repeat(64),
    preprocessing: "test",
    dimension: 4,
    precision: "float32",
  };
  const index = syntheticFaceIndex(binding, [{ id: crypto.randomUUID(), vector: [1, 0, 0, 0] }]);
  assert.throws(
    () =>
      inspectPrivateIndex(index.bytes, index.sha256, { ...binding, event_id: crypto.randomUUID() }),
    /binding/,
  );
  index.bytes[index.bytes.length - 1] ^= 1;
  assert.throws(() => inspectPrivateIndex(index.bytes, index.sha256, binding), /integrity/);
  for (const vector of [
    [NaN, 0, 0, 0],
    [0, 0, 0, 0],
    [1, 2],
  ])
    assert.throws(() => unitEmbedding(vector, 4));
});
test("tenant quota reservation is atomic, idempotent and isolated with safe expiry", async () => {
  const f = await genesisFixture();
  try {
    await role(f.db, "postgres");
    const tenant = crypto.randomUUID(),
      other = crypto.randomUUID();
    await f.db.query(
      "insert into public.photographer_tenants(id,name,quota_bytes) values($1,'First',100),($2,'Second',100)",
      [tenant, other],
    );
    const first = crypto.randomUUID(),
      second = crypto.randomUUID(),
      expiry = new Date(Date.now() + 3600000).toISOString();
    const reserve = (id, t = tenant) =>
      f.catalogue.rpc("tenant_reserve_bytes_v3", {
        p_tenant: t,
        p_request: id,
        p_bytes: 70,
        p_expires: expiry,
      });
    assert.equal(await reserve(first), true);
    assert.equal(await reserve(first), true);
    assert.equal(await reserve(second), false);
    assert.equal(await reserve(second, other), true);
    assert.equal(
      await f.catalogue.rpc("tenant_finish_reservation_v3", {
        p_tenant: other,
        p_request: first,
        p_commit: true,
      }),
      false,
    );
    assert.equal(
      await f.catalogue.rpc("tenant_finish_reservation_v3", {
        p_tenant: tenant,
        p_request: first,
        p_commit: true,
      }),
      true,
    );
    assert.equal(
      await f.catalogue.rpc("tenant_finish_reservation_v3", {
        p_tenant: tenant,
        p_request: first,
        p_commit: true,
      }),
      true,
    );
    await role(f.db, "postgres");
    const row = (
      await f.db.query(
        "select committed_bytes,reserved_bytes from public.photographer_tenants where id=$1",
        [tenant],
      )
    ).rows[0];
    assert.equal(Number(row.committed_bytes), 70);
    assert.equal(Number(row.reserved_bytes), 0);
    await role(f.db, "anon");
    await assert.rejects(
      f.db.query("select * from public.tenant_quota_reservations"),
      /permission denied/,
    );
  } finally {
    await f.close();
  }
});

test("private index registration uses actual owner auth, provider bytes, event roots and checksum verification", async () => {
  const { privateDriveHttp } = await import("./helpers/private-drive-http.mjs");
  const { sealTokens } = await import("../functions/_lib/storage-connections.js");
  const { onRequestPost } = await import("../functions/api/owner/events/[eventId]/indexes.js");
  const f = await genesisFixture(),
    previous = globalThis.fetch,
    provider = privateDriveHttp(previous);
  globalThis.fetch = provider.fetcher;
  try {
    const event = await f.event(),
      { assets, connection } = await f.approvedAssets(event.id);
    await role(f.db, "postgres");
    const tenant = crypto.randomUUID(),
      model = crypto.randomUUID();
    await f.db.query(
      "insert into public.photographer_tenants(id,name) values($1,'Synthetic owner')",
      [tenant],
    );
    await f.db.query(
      "update public.event_projects set face_consent_enabled=true,tenant_id=$1,original_connection_id=$2,archive_folder_state='ready' where id=$3",
      [tenant, connection, event.id],
    );
    await f.db.query(
      "insert into public.event_storage_roots(event_id,connection_id,provider_folder_id,setup_state) values($1,$2,'private-event-root','ready')",
      [event.id, connection],
    );
    await f.db.query(
      "insert into public.genesis_models(id,model_name,revision,weight_sha256,preprocessing,dimension,license_spdx,license_source,commercial_approved,model_bytes) values($1,'Synthetic model','test',$2,'test',4,'test','https://example.invalid',true,1)",
      [model, "b".repeat(64)],
    );
    await f.db.query(
      "update public.storage_connections set encrypted_tokens=$1,token_expires_at=now()+interval '1 hour' where id=$2",
      [
        JSON.stringify(
          await sealTokens(f.env, "drive:" + connection, {
            access_token: "synthetic-provider-token",
          }),
        ),
        connection,
      ],
    );
    const binding = {
        format: "genesis-index-v1",
        tenant_id: tenant,
        event_id: event.id,
        model_sha256: "b".repeat(64),
        preprocessing: "test",
        dimension: 4,
        precision: "float32",
      },
      index = syntheticFaceIndex(binding, [{ id: assets[0], vector: [1, 0, 0, 0] }]);
    provider.files.set("private-index", {
      id: "private-index",
      name: "index.bin",
      size: index.bytes.length,
      mimeType: "application/octet-stream",
      version: "1",
      parents: ["private-event-root"],
      content: index.bytes,
    });
    const invoke = (sha) =>
      onRequestPost({
        request: new Request("https://gallery.test/api/owner/events/" + event.id + "/indexes", {
          method: "POST",
          headers: {
            Authorization: "Bearer qa-admin",
            Origin: "https://gallery.test",
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            modelId: model,
            providerFileId: "private-index",
            bytes: index.bytes.length,
            sha256: sha,
          }),
        }),
        env: { ...f.env, EVENT_FACE_INDEXING_ENABLED: "true" },
        params: { eventId: event.id },
      });
    const accepted = await invoke(index.sha256);
    assert.equal(
      accepted.status,
      201,
      (await accepted.clone().text()) + JSON.stringify(f.diagnostics),
    );
    const id = (await accepted.json()).indexId;
    assert.equal((await (await invoke(index.sha256)).json()).indexId, id);
    assert.equal((await invoke("c".repeat(64))).status, 503);
    await role(f.db, "postgres");
    const row = (await f.db.query("select * from public.event_face_index_shards where id=$1", [id]))
      .rows[0];
    assert.equal(row.tenant_id, tenant);
    assert.equal(
      (
        await f.db.query(
          "select actor_id from public.event_delivery_audit where action='register_private_face_index' order by created_at desc limit 1",
        )
      ).rows[0].actor_id,
      "00000000-0000-4000-8000-000000000001",
    );
  } finally {
    globalThis.fetch = previous;
    await f.close();
  }
});

test("cost estimates apply one managed-account allowance and preserve unquoted costs", async () => {
  const { estimateCosts } = await import("../scripts/genesis/cost-model.mjs");
  const one = estimateCosts({ photographers: 1 }),
    ten = estimateCosts({ photographers: 10 });
  assert.ok(Math.abs(one.annualStorageUSD - 7.506) < 1e-9);
  assert.ok(Math.abs(ten.annualStorageUSD - 82.566) < 1e-9);
  assert.equal(one.operatingMarginPercent, null);
  assert.equal(one.annualInfrastructureTotalINR, null);
  assert.ok(
    estimateCosts({ photographers: 1, monthlyDownloadGBPerPhotographer: 600 }).annualEgressUSD > 0,
  );
  assert.throws(() => estimateCosts({ photographers: -1 }));
});

test("multi-photo ZIP validates the full selection before opening provider streams", async () => {
  const { guestArchive } = await import("../functions/_lib/guest-archive.js");
  const { unzipSync } = await import("fflate");
  const f = await genesisFixture();
  try {
    const event = await f.event(),
      { assets } = await f.approvedAssets(event.id, 3);
    await f.publish(event.id, assets);
    const guest = await f.guest(event, assets.slice(0, 2));
    let opens = 0;
    const options = {
      catalogue: f.catalogue,
      openStorage: async () => ({
        openRead: async () => {
          opens++;
          return new Response(new Uint8Array([1, 2, 3]));
        },
      }),
    };
    await assert.rejects(
      guestArchive(request(guest.cookie), f.env, [assets[0], assets[2]], options),
      (e) => e.status === 404,
    );
    assert.equal(opens, 0);
    const zip = await guestArchive(request(guest.cookie), f.env, assets.slice(0, 2), options);
    assert.equal(zip.headers.get("Content-Type"), "application/zip");
    const files = unzipSync(new Uint8Array(await zip.arrayBuffer()));
    assert.equal(Object.keys(files).length, 2);
    assert.equal(opens, 2);
  } finally {
    await f.close();
  }
});

test("processed WebP previews reject metadata and animation chunks", async () => {
  const { syntheticWebP } = await import("./helpers/synthetic-photo.mjs");
  const { assertPrivateWebPPreview } = await import("../functions/_lib/webp-preview.js");
  assertPrivateWebPPreview(syntheticWebP);
  for (const type of ["EXIF", "ANIM", "XMP "]) {
    const tainted = new Uint8Array(syntheticWebP.length + 8);
    tainted.set(syntheticWebP);
    tainted.set(new TextEncoder().encode(type), syntheticWebP.length);
    new DataView(tainted.buffer).setUint32(4, tainted.length - 8, true);
    assert.throws(() => assertPrivateWebPPreview(tainted));
  }
});

test("index shards upload through scoped resumable endpoints and commit quota with the index record", async () => {
  const { privateDriveHttp } = await import("./helpers/private-drive-http.mjs");
  const { sealTokens } = await import("../functions/_lib/storage-connections.js");
  const { onRequestPost: prepare } =
    await import("../functions/api/owner/events/[eventId]/index-uploads.js");
  const {
    onRequestGet: inspect,
    onRequestPut: part,
    onRequestPost: complete,
  } = await import("../functions/api/owner/events/[eventId]/uploads/[uploadId].js");
  const f = await genesisFixture(),
    previous = globalThis.fetch,
    provider = privateDriveHttp(previous);
  globalThis.fetch = provider.fetcher;
  try {
    const event = await f.event(),
      { assets, connection } = await f.approvedAssets(event.id);
    await role(f.db, "postgres");
    const tenant = crypto.randomUUID(),
      model = crypto.randomUUID(),
      uploadId = crypto.randomUUID();
    await f.db.query(
      "insert into public.photographer_tenants(id,name) values($1,'Synthetic quota owner')",
      [tenant],
    );
    await f.db.query(
      "update public.event_projects set face_consent_enabled=true,tenant_id=$1,original_connection_id=$2,archive_folder_state='ready' where id=$3",
      [tenant, connection, event.id],
    );
    await f.db.query(
      "insert into public.event_storage_roots(event_id,connection_id,provider_folder_id,setup_state) values($1,$2,'private-event-root','ready')",
      [event.id, connection],
    );
    await f.db.query(
      "insert into public.genesis_models(id,model_name,revision,weight_sha256,preprocessing,dimension,license_spdx,license_source,commercial_approved,model_bytes) values($1,'Synthetic upload model','test',$2,'test',4,'test','https://example.invalid',true,1)",
      [model, "b".repeat(64)],
    );
    await f.db.query(
      "update public.storage_connections set encrypted_tokens=$1,token_expires_at=now()+interval '1 hour' where id=$2",
      [
        JSON.stringify(
          await sealTokens(f.env, "drive:" + connection, {
            access_token: "synthetic-provider-token",
          }),
        ),
        connection,
      ],
    );
    const binding = {
        format: "genesis-index-v1",
        tenant_id: tenant,
        event_id: event.id,
        model_sha256: "b".repeat(64),
        preprocessing: "test",
        dimension: 4,
        precision: "float32",
      },
      index = syntheticFaceIndex(binding, [{ id: assets[0], vector: [1, 0, 0, 0] }]);
    const env = { ...f.env, EVENT_FACE_INDEXING_ENABLED: "true", GENESIS_QUOTAS_ENABLED: "true" },
      params = { eventId: event.id, uploadId };
    const req = (url, method = "GET", body, extra = {}) =>
      new Request("https://gallery.test" + url, {
        method,
        headers: {
          Authorization: "Bearer qa-admin",
          Origin: "https://gallery.test",
          "Content-Type": "application/json",
          ...extra,
        },
        ...(body ? { body: body instanceof Uint8Array ? body : JSON.stringify(body) } : {}),
      });
    const prepared = await prepare({
      request: req("/api/owner/events/" + event.id + "/index-uploads", "POST", {
        requestId: uploadId,
        modelId: model,
        sha256: index.sha256,
        bytes: index.bytes.length,
        filename: "synthetic-index.bin",
      }),
      env,
      params,
    });
    assert.equal(
      prepared.status,
      201,
      (await prepared.clone().text()) + JSON.stringify(f.diagnostics),
    );
    const path = (await prepared.json()).statusUrl;
    const progress = await inspect({ request: req(path), env, params });
    assert.equal((await progress.json()).indexOffset, 0);
    const send = () =>
      part({
        request: req(path + "?variant=index&offset=0", "PUT", index.bytes, {
          "Content-Type": "application/octet-stream",
          "Content-Length": String(index.bytes.length),
        }),
        env,
        params,
      });
    assert.equal((await send()).status, 200);
    assert.equal((await send()).status, 200);
    const committed = await complete({ request: req(path, "POST", {}), env, params });
    assert.equal(
      committed.status,
      201,
      (await committed.clone().text()) + JSON.stringify(f.diagnostics),
    );
    const id = (await committed.json()).indexId;
    assert.ok(id);
    assert.equal(
      (await (await complete({ request: req(path, "POST", {}), env, params })).json()).indexId,
      id,
    );
    await role(f.db, "postgres");
    const quota = (
      await f.db.query(
        "select committed_bytes,reserved_bytes from public.photographer_tenants where id=$1",
        [tenant],
      )
    ).rows[0];
    assert.equal(Number(quota.committed_bytes), index.bytes.length);
    assert.equal(Number(quota.reserved_bytes), 0);
    assert.equal(provider.files.size, 1);
  } finally {
    globalThis.fetch = previous;
    await f.close();
  }
});

test("infrastructure changes require admin, preserve quota invariants and audit settings", async () => {
  const f = await genesisFixture();
  try {
    const tenant = crypto.randomUUID();
    assert.equal(
      await f.ownerRpc("genesis_admin_configure_v3", {
        p_action: "create",
        p_tenant: tenant,
        p_name: "Synthetic configured photographer",
        p_quota: 100000000000,
      }),
      true,
    );
    assert.equal(
      await f.ownerRpc("genesis_admin_configure_v3", {
        p_action: "limits",
        p_tenant: tenant,
        p_quota: 100000000000,
        p_daily: 2,
        p_mode: "hybrid",
        p_spend: 0,
        p_cloud: false,
      }),
      true,
    );
    await role(f.db, "postgres");
    await f.db.query("update public.photographer_tenants set search_enabled=true where id=$1", [
      tenant,
    ]);
    assert.equal(await f.catalogue.rpc("event_claim_tenant_search_v3", { p_tenant: tenant }), true);
    assert.equal(await f.catalogue.rpc("event_claim_tenant_search_v3", { p_tenant: tenant }), true);
    assert.equal(
      await f.catalogue.rpc("event_claim_tenant_search_v3", { p_tenant: tenant }),
      false,
    );
    await role(f.db, "authenticated", CUSTOMER);
    await assert.rejects(
      f.db.query("select public.genesis_admin_configure_v3('create',$1,'No access',100000000000)", [
        crypto.randomUUID(),
      ]),
      /Administrator required/,
    );
    await role(f.db, "postgres");
    assert.ok(
      (
        await f.db.query(
          "select count(*)::int as n from public.event_delivery_audit where action='configure_photographer'",
        )
      ).rows[0].n >= 2,
    );
  } finally {
    await f.close();
  }
});

test("native ZIP form permits bind session, selection and expiry while null-origin requests fail closed", async () => {
  const { prepareArchivePermit, verifyArchivePermit } =
    await import("../functions/_lib/guest-archive.js");
  const { onRequestPost } = await import("../functions/api/guest/downloads.js");
  const f = await genesisFixture();
  try {
    const event = await f.event(),
      { assets } = await f.approvedAssets(event.id, 2);
    await f.publish(event.id, assets);
    const guest = await f.guest(event, assets),
      other = await f.guest(event, assets);
    const req = request(guest.cookie);
    const permit = await prepareArchivePermit(req, f.env, [assets[0]], f.catalogue);
    await verifyArchivePermit(req, f.env, [assets[0]], permit, f.catalogue);
    await assert.rejects(
      verifyArchivePermit(req, f.env, [assets[1]], permit, f.catalogue),
      (e) => e.status === 403,
    );
    await assert.rejects(
      verifyArchivePermit(request(other.cookie), f.env, [assets[0]], permit, f.catalogue),
      (e) => e.status === 403,
    );
    await assert.rejects(
      verifyArchivePermit(
        req,
        f.env,
        [assets[0]],
        "1000000000." + permit.split(".")[1],
        f.catalogue,
      ),
      (e) => e.status === 403,
    );
    for (const [origin, token] of [
      ["null", ""],
      ["https://evil.invalid", permit],
    ]) {
      const form = new FormData();
      form.set("assetIds", JSON.stringify([assets[0]]));
      form.set("permit", token);
      const result = await onRequestPost({
        request: new Request("https://gallery.test/api/guest/downloads", {
          method: "POST",
          headers: { Cookie: guest.cookie, Origin: origin },
          body: form,
        }),
        env: f.env,
      });
      assert.equal(result.status, 403);
    }
  } finally {
    await f.close();
  }
});
