import test from "node:test";
import assert from "node:assert/strict";
import { sha256 } from "@noble/hashes/sha2.js";
import { privateDeliveryFixture, role } from "./helpers/private-delivery-fixture.mjs";
import * as selections from "../functions/api/guest/selections.js";
import * as xmp from "../functions/api/owner/events/[eventId]/xmp.js";
import * as ownerEvents from "../functions/api/owner/events.js";
import { hashSecret } from "../functions/_lib/event-catalogue.js";

const hash = (value) =>
  Array.from(sha256(value), (byte) => byte.toString(16).padStart(2, "0")).join("");

function ownerReq(path, method = "GET", body) {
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

test("guest album selections bind to exact granted originals and export valid Lightroom XMP sidecars", async () => {
  const f = await privateDeliveryFixture();
  try {
    const event = await f.event();
    const eventId = event.id;
    const { assets } = await f.approvedAssets(eventId);
    const [a1, a2] = assets;

    await role(f.db, "postgres");
    // Apply our new migration DDL in test fixture if not yet in bootstrap
    await f.db.exec(`
      create table if not exists public.guest_album_selections (
        event_id uuid not null,
        session_id uuid not null references public.guest_sessions(id) on delete cascade,
        asset_id uuid not null,
        rating smallint not null default 5 check (rating between 1 and 5),
        note text,
        created_at timestamptz not null default now(),
        primary key (session_id, asset_id),
        foreign key (event_id, asset_id) references public.event_media_assets(event_id, id) on delete cascade
      );
    `);

    const foreignAsset = crypto.randomUUID();
    const s3 = hash(new TextEncoder().encode("foreign-photo"));
    await f.db.query(
      `insert into public.event_media_assets(id,event_id,filename,mime,bytes,sha256,ingestion_state,review_state)
       values($1,$2,'DSC_0999.ARW','image/jpeg',24000000,$3,'ready','unreviewed')`,
      [foreignAsset, eventId, s3],
    );
    const assetRow = (
      await f.db.query(`select filename, sha256 from public.event_media_assets where id=$1`, [a1])
    ).rows[0];

    await f.publish(eventId, assets, true);
    const rawSession = "a".repeat(64);
    const sessionHash = await hashSecret(rawSession);
    const inviteHash = await hashSecret("b".repeat(64));
    await f.ownerRpc("event_issue_invitation_v2", {
      p_event: eventId,
      p_assets: assets,
      p_invite_hash: inviteHash,
      p_expires: new Date(Date.now() + 3600000).toISOString(),
    });
    assert.equal(
      await f.catalogue.rpc("event_redeem_invitation_v2", {
        p_code: event.public_code,
        p_invite_hash: inviteHash,
        p_session_hash: sessionHash,
      }),
      true,
    );

    const guestHeaders = {
      Origin: "https://gallery.test",
      Cookie: "__Host-rajmoti_guest=" + rawSession,
      "Content-Type": "application/json",
    };

    // 1. Authorized guest selects a1
    const selRes = await selections.onRequestPost({
      request: new Request("https://gallery.test/api/guest/selections", {
        method: "POST",
        headers: guestHeaders,
        body: JSON.stringify({ assetId: a1, rating: 5, note: "Full page print" }),
      }),
      env: f.env,
    });
    assert.equal(selRes.status, 200, await selRes.clone().text());
    assert.equal((await selRes.json()).selected, true);

    // 2. Guest CANNOT select ungranted foreignAsset
    const deniedRes = await selections.onRequestPost({
      request: new Request("https://gallery.test/api/guest/selections", {
        method: "POST",
        headers: guestHeaders,
        body: JSON.stringify({ assetId: foreignAsset, rating: 5 }),
      }),
      env: f.env,
    });
    assert.equal(deniedRes.status, 403);

    // 3. Owner exports Lightroom XMP sidecars
    const xmpRes = await xmp.onRequestGet({
      request: ownerReq(`/api/owner/events/${eventId}/xmp?source=selections`, "GET"),
      env: f.env,
      params: { eventId },
    });
    assert.equal(xmpRes.status, 200);
    const xmpBody = await xmpRes.json();
    assert.equal(xmpBody.count, 1);
    assert.equal(xmpBody.sidecars[0].originalFilename, assetRow.filename);
    assert.equal(
      xmpBody.sidecars[0].xmpFilename,
      assetRow.filename.replace(/\.[^/.]+$/, "") + ".xmp",
    );
    assert.equal(xmpBody.sidecars[0].xmp.includes('xmp:Rating="5"'), true);
    assert.equal(xmpBody.sidecars[0].xmp.includes('xmp:Label="Green"'), true);
    assert.equal(xmpBody.sidecars[0].xmp.includes(assetRow.sha256), true);
  } finally {
    await f.close();
  }
});
