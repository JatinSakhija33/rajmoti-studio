import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { validate, guests } from "../scripts/event-intelligence/acceptance.mjs";
import { privateGalleryServer } from "./helpers/private-gallery-server.mjs";
import { OWNER, role } from "./helpers/private-delivery-fixture.mjs";
import { sealTokens } from "../functions/_lib/storage-connections.js";

test("acceptance proof requires a complete cloud run and 50 different guest sessions", async () => {
  const fixture = await privateGalleryServer();
  const { f, provider, base } = fixture;
  try {
    const event = await f.event("GENESIS TEST loopback");
    const { assets, connection } = await f.approvedAssets(event.id, 50, 36);
    await role(f.db, "postgres");
    const tokens = await sealTokens(f.env, "drive:" + connection, { access_token: "synthetic-provider-token" });
    await f.db.query(
      "update public.storage_connections set encrypted_tokens=$1,token_expires_at=now()+interval '1 hour' where id=$2",
      [JSON.stringify(tokens), connection],
    );
    for (const id of assets)
      for (const variant of ["preview", "original"]) {
        const name = variant + "-" + id;
        // The private fixture hashes UUID bytes. Actual JPEG decoding is covered by the HTTP worker test.
        provider.files.set(name, {
          id: name,
          name: "fixture.jpg",
          size: 36,
          content: Buffer.from(id),
          version: "1",
          mimeType: "image/jpeg",
        });
      }
    const worker = crypto.randomUUID();
    await f.db.query(
      "insert into public.event_worker_sessions (id,event_id,owner_id,token_hash,is_cloud,expires_at) values ($1,$2,$3,repeat('d',64),true,now()+interval '1 hour')",
      [worker, event.id, OWNER],
    );
    await f.db.query(
      "insert into public.event_delivery_audit(event_id,action) values($1,'shared_processed_asset')",
      [event.id],
    );
    await f.publish(event.id, assets, true);
    await role(f.db, "postgres");
    const sql = await readFile(
      new URL("../scripts/event-intelligence/acceptance.sql", import.meta.url),
      "utf8",
    );
    const proof = async () => (await f.db.query(sql, [event.id])).rows[0].json_build_object;
    assert.equal((await proof()).complete, 0);
    await f.db.query(
      "update public.event_processing_jobs set state='done',worker_session_id=$1,finished_at=now() where event_id=$2",
      [worker, event.id],
    );
    await f.db.query(
      "insert into public.event_analysis_results(event_id,asset_id,kind,recipe_version,source_sha256,metrics,metadata,preview,model_versions,worker_session_id) select event_id,id,'quality','genesis-media-v1',sha256,'{}','{}','{}','{}',$1 from public.event_media_assets where event_id=$2",
      [worker, event.id],
    );
    const data = await proof(),
      manifest = Object.values(data.photos).sort();
    validate(data, manifest, data.created);
    assert.throws(() => validate(data, manifest, "2099-01-01"));
    assert.throws(() => validate({ ...data, analysed: "2099-01-01" }, manifest));
    const result = await guests(base, data, "qa-admin", 50);
    assert.equal(result.listed, 50);
    assert.equal(result.sessions, 50);
    console.log("Loopback mocked Drive", result);
  } finally {
    await fixture.close();
  }
});
