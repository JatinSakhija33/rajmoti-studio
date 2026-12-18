import test from "node:test";
import assert from "node:assert/strict";
import { genesisFixture } from "./helpers/genesis-fixture.mjs";
import { role } from "./helpers/private-delivery-fixture.mjs";
import { onRequestDelete } from "../functions/api/guest/face-data.js";
import { onRequestPost } from "../functions/api/owner/events/[eventId]/worker.js";

test("optional event consent, withdrawal and immutable model TTL leave the photo gallery intact", async () => {
  const f = await genesisFixture();
  try {
    const event = await f.event();
    const { assets, connection } = await f.approvedAssets(event.id);
    await f.publish(event.id, assets);
    const guest = await f.guest(event, assets);
    const other = await f.guest(event, assets);
    const policy = (enabled, token = "qa-admin") =>
      onRequestPost({
        env: f.env,
        params: { eventId: event.id },
        request: new Request("https://gallery.test/api/owner/events/" + event.id + "/worker", {
          method: "POST",
          headers: {
            Authorization: "Bearer " + token,
            Origin: "https://gallery.test",
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ action: "face_policy", enabled }),
        }),
      });
    const erase = (code, cookie = guest.cookie) =>
      onRequestDelete({
        env: f.env,
        request: new Request("https://gallery.test/api/guest/face-data?event=" + code, {
          method: "DELETE",
          headers: { Cookie: cookie, Origin: "https://gallery.test" },
        }),
      });
    const claim = (user) => f.catalogue.rpc("event_claim_face_search_v3", { p_hash: user.hash });
    await assert.rejects(claim(guest));
    assert.equal((await policy(true, "customer")).status, 403);
    assert.equal((await policy(true)).status, 200);
    await claim(guest);
    await claim(other);
    await f.catalogue.rpc("event_save_face_search_v3", {
      p_hash: guest.hash,
      p_token: "d".repeat(64),
      p_assets: assets,
    });
    assert.equal((await erase("0".repeat(32))).status, 403);
    assert.equal((await erase(event.public_code, "")).status, 401);
    assert.deepEqual(await (await erase(event.public_code)).json(), {
      sessionResultsCleared: true,
      indexErasure: "awaiting_studio_review",
    });
    assert.equal((await erase(event.public_code)).status, 200);
    await assert.rejects(claim(guest));
    await assert.rejects(
      f.catalogue.rpc("event_save_face_search_v3", {
        p_hash: guest.hash,
        p_token: "e".repeat(64),
        p_assets: assets,
      }),
    );
    assert.ok(await claim(other));
    await role(f.db, "postgres");
    assert.equal(
      (await f.db.query("select count(*)::int n from public.guest_face_search_results")).rows[0].n,
      0,
    );
    assert.equal(
      (await f.db.query("select count(*)::int n from public.guest_face_search_budget")).rows[0].n,
      1,
    );
    assert.equal(
      (await f.db.query("select count(*)::int n from public.event_media_assets")).rows[0].n,
      1,
    );
    const tenant = crypto.randomUUID(),
      model = crypto.randomUUID();
    await f.db.query("insert into public.photographer_tenants(id,name) values($1,'Synthetic')", [
      tenant,
    ]);
    await f.db.query("update public.event_projects set tenant_id=$1 where id=$2", [
      tenant,
      event.id,
    ]);
    await f.db.query(
      "insert into public.genesis_models(id,model_name,revision,weight_sha256,preprocessing,dimension,license_spdx,license_source,commercial_approved,model_bytes) values($1,'Synthetic','test-r1',repeat('c',64),'v1',4,'test','test',true,1)",
      [model],
    );
    const shard = (
      await f.db.query(
        "insert into public.event_face_index_shards(tenant_id,event_id,model_id,connection_id,provider,provider_file_id,provider_version,sha256,bytes,face_count,publication_version,verified_at,expires_at) values($1,$2,$3,$4,'drive','index','1',repeat('c',64),128,1,1,now(),now()+interval '1 year') returning model_version,expires_at<=now()+interval '30 days' as capped",
        [tenant, event.id, model, connection],
      )
    ).rows[0];
    assert.deepEqual(shard, { model_version: "test-r1", capped: true });
    await f.db.exec(
      "update public.event_face_index_shards set expires_at=now()-interval '1 minute'; select public.event_face_retire_v1()",
    );
    await assert.rejects(f.db.exec("update public.event_face_index_shards set retired_at=null"));
    assert.deepEqual(await (await policy(false)).json(), { enabled: false, requests: 1 });
    await assert.rejects(claim(other));
  } finally {
    await f.close();
  }
});
