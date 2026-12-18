import test from "node:test";
import assert from "node:assert/strict";
import {
  privateDeliveryFixture,
  role,
  OWNER,
  CUSTOMER,
} from "./helpers/private-delivery-fixture.mjs";
import { onRequestPost as createEvent } from "../functions/api/owner/events.js";
import { onRequestGet as publicEvent } from "../functions/e/[publicCode].js";
import {
  listGuestMatches,
  deliverGuestAsset,
  byteRange,
  downloadName,
} from "../functions/_lib/guest-delivery.js";
import { hashSecret } from "../functions/_lib/event-catalogue.js";
const ownerRequest = (body) =>
  new Request("https://gallery.test/api/owner/events", {
    method: "POST",
    headers: {
      Origin: "https://gallery.test",
      "Content-Type": "application/json",
      Authorization: "Bearer qa-admin",
    },
    body: JSON.stringify(body),
  });
const guestRequest = (cookie, path = "/api/guest/matches", headers = {}) =>
  new Request("https://gallery.test" + path, { headers: { Cookie: cookie, ...headers } });

test("empty event creation and holding page work without any storage or worker; request retries retain the QR", async () => {
  const f = await privateDeliveryFixture();
  try {
    const body = { name: "Empty QR event", clientRequestId: crypto.randomUUID() };
    const first = await createEvent({ request: ownerRequest(body), env: f.env });
    assert.equal(first.status, 201);
    const event = await first.json();
    assert.match(event.public_code, /^[a-f0-9]{32}$/);
    const retried = await (await createEvent({ request: ownerRequest(body), env: f.env })).json();
    assert.equal(retried.public_code, event.public_code);
    const holding = await publicEvent({ env: f.env, params: { publicCode: event.public_code } });
    assert.equal(holding.status, 200);
    assert.match(await holding.text(), /on their way/);
    await role(f.db, "authenticated", OWNER);
    await assert.rejects(
      f.db.query("update public.event_projects set public_code=$1 where id=$2", [
        "a".repeat(32),
        event.id,
      ]),
      /immutable/,
    );
    assert.equal(f.env.STUDIO_PRIVATE_FILES, undefined);
  } finally {
    await f.close();
  }
});
test("guest permissions, invitations, publication membership and private connection columns are independently enforced", async () => {
  const f = await privateDeliveryFixture();
  try {
    const event = await f.event(),
      other = await f.event("Other event");
    const { assets } = await f.approvedAssets(event.id, 3),
      foreign = await f.approvedAssets(other.id);
    await f.publish(event.id, assets);
    const guest = await f.guest(event, assets.slice(0, 2));
    const result = await listGuestMatches(guestRequest(guest.cookie), f.env, f.catalogue);
    assert.equal(result.items.length, 2);
    assert.equal(JSON.stringify(result).includes("private-root"), false);
    assert.equal(JSON.stringify(result).includes("original-"), false);
    await assert.rejects(
      listGuestMatches(guestRequest(""), f.env, f.catalogue),
      (e) => e.status === 401,
    );
    await assert.rejects(
      listGuestMatches(
        guestRequest(guest.cookie, "/api/guest/matches?event=" + other.public_code),
        f.env,
        f.catalogue,
      ),
      (e) => e.status === 403,
    );
    const absent = await f.catalogue.rpc("event_guest_asset_v2", {
      p_hash: guest.hash,
      p_asset: assets[2],
      p_variant: "preview",
    });
    assert.equal(absent, null);
    assert.equal(
      await f.catalogue.rpc("event_guest_asset_v2", {
        p_hash: guest.hash,
        p_asset: foreign.assets[0],
        p_variant: "original",
      }),
      null,
    );
    await role(f.db, "postgres");
    await f.db.query("update public.event_media_assets set review_state='excluded' where id=$1", [
      assets[0],
    ]);
    assert.equal(
      await f.catalogue.rpc("event_guest_asset_v2", {
        p_hash: guest.hash,
        p_asset: assets[0],
        p_variant: "preview",
      }),
      null,
    );
    await role(f.db, "authenticated", OWNER);
    await assert.rejects(
      f.db.query("select encrypted_tokens from public.storage_connections"),
      /permission denied/,
    );
    await role(f.db, "authenticated", CUSTOMER);
    await assert.rejects(f.db.query("select * from public.guest_sessions"), /permission denied/);
    await role(f.db, "anon");
    await assert.rejects(
      f.db.query("select public.event_guest_context_v2($1)", [guest.hash]),
      /permission denied/,
    );
    await role(f.db, "postgres");
    await assert.rejects(
      f.db.query(
        "insert into public.guest_asset_grants(event_id,session_id,asset_id) values($1,$2,$3)",
        [other.id, guest.id, foreign.assets[0]],
      ),
      /foreign key/,
    );
  } finally {
    await f.close();
  }
});
test("pagination is session-bound and provider changes retain asset and event identities", async () => {
  const f = await privateDeliveryFixture();
  try {
    const event = await f.event(),
      { assets } = await f.approvedAssets(event.id, 27);
    await f.publish(event.id, assets);
    const guest = await f.guest(event, assets),
      secondGuest = await f.guest(event, assets);
    const first = await listGuestMatches(guestRequest(guest.cookie), f.env, f.catalogue);
    assert.equal(first.items.length, 24);
    assert.ok(first.cursor);
    const second = await listGuestMatches(
      guestRequest(guest.cookie, "/api/guest/matches?cursor=" + encodeURIComponent(first.cursor)),
      f.env,
      f.catalogue,
    );
    assert.equal(second.items.length, 3);
    assert.equal(new Set([...first.items, ...second.items].map((x) => x.assetId)).size, 27);
    await assert.rejects(
      listGuestMatches(
        guestRequest(
          secondGuest.cookie,
          "/api/guest/matches?cursor=" + encodeURIComponent(first.cursor),
        ),
        f.env,
        f.catalogue,
      ),
      (e) => e.status === 409,
    );
    await role(f.db, "postgres");
    const connection = crypto.randomUUID();
    await f.db.query(
      "insert into public.storage_connections(id,provider,account_id,display_name,drive_id,root_id,encrypted_tokens) values($1::uuid,'onedrive',$1::text,'Synthetic OneDrive','drive-id','private-root','{}')",
      [connection],
    );
    await f.db.query(
      "update public.event_asset_locations set provider='onedrive',connection_id=$1,object_id='new-private-id' where asset_id=$2 and derivative_id is null",
      [connection, assets[0]],
    );
    const asset = await f.catalogue.rpc("event_guest_asset_v2", {
      p_hash: guest.hash,
      p_asset: assets[0],
      p_variant: "original",
    });
    assert.equal(asset.asset.id, assets[0]);
    assert.equal(asset.context.public_code, event.public_code);
    assert.equal(asset.location.provider, "onedrive");
    await role(f.db, "authenticated", OWNER);
    await f.db.query("update public.event_projects set publication_state='paused' where id=$1", [
      event.id,
    ]);
    await assert.rejects(
      listGuestMatches(guestRequest(guest.cookie), f.env, f.catalogue),
      (e) => e.status === 403,
    );
  } finally {
    await f.close();
  }
});
test("authorized downloads stream without buffering, validate ranges and stop after revocation", async () => {
  const f = await privateDeliveryFixture();
  try {
    const event = await f.event(),
      { assets } = await f.approvedAssets(event.id);
    await f.publish(event.id, assets);
    const guest = await f.guest(event, assets);
    let opens = 0;
    const openStorage = async () => ({
      openRead: async (location, options) => {
        opens++;
        assert.equal(options.range, "bytes=1-2");
        const response = new Response(new Uint8Array([2, 3]), {
          status: 206,
          headers: { "Content-Range": "bytes 1-2/3", "Content-Length": "2" },
        });
        response.arrayBuffer = () => {
          throw Error("Whole-file buffering is forbidden");
        };
        return response;
      },
    });
    const response = await deliverGuestAsset(
      guestRequest(guest.cookie, "/api/guest/assets/" + assets[0] + "/download", {
        Range: "bytes=1-2",
      }),
      f.env,
      assets[0],
      "original",
      { catalogue: f.catalogue, openStorage },
    );
    assert.equal(response.status, 206);
    assert.match(response.headers.get("Content-Disposition"), /^attachment/);
    assert.match(response.headers.get("Cache-Control"), /no-store/);
    assert.deepEqual([...new Uint8Array(await response.arrayBuffer())], [2, 3]);
    await assert.rejects(
      deliverGuestAsset(guestRequest(guest.cookie), f.env, crypto.randomUUID(), "original", {
        catalogue: f.catalogue,
        openStorage,
      }),
      (e) => e.status === 404,
    );
    assert.equal(opens, 1);
    await f.ownerRpc("event_revoke_guest_v2", { p_session: guest.id });
    await assert.rejects(
      deliverGuestAsset(guestRequest(guest.cookie), f.env, assets[0], "preview", {
        catalogue: f.catalogue,
        openStorage,
      }),
      (e) => e.status === 404,
    );
  } finally {
    await f.close();
  }
});
test("safe filenames and strict single ranges reject injection and impossible intervals", () => {
  assert.equal(byteRange("bytes=-2", 10).header, "bytes=8-9");
  assert.equal(byteRange("bytes=0-999", 10).header, "bytes=0-9");
  for (const value of ["bytes=0-1,3-4", "bytes=-0", "bytes=11-", "bytes=3-2", "items=0-1"])
    assert.throws(() => byteRange(value, 10));
  const name = downloadName("../secret\r\nInjected: value.jpg");
  assert.equal(/[\r\n]/.test(name), false);
  assert.match(name, /filename\*=UTF-8/);
});

test("one-use invitations, expiry and download-disabled publications are enforced by database RPCs", async () => {
  const f = await privateDeliveryFixture();
  try {
    const event = await f.event(),
      { assets } = await f.approvedAssets(event.id);
    await f.publish(event.id, assets, false);
    const invite = "b".repeat(64),
      inviteHash = await hashSecret(invite),
      sessionHash = await hashSecret("first synthetic session");
    await f.ownerRpc("event_issue_invitation_v2", {
      p_event: event.id,
      p_assets: assets,
      p_invite_hash: inviteHash,
      p_expires: new Date(Date.now() + 3600000).toISOString(),
    });
    const args = {
      p_code: event.public_code,
      p_invite_hash: inviteHash,
      p_session_hash: sessionHash,
    };
    assert.equal(await f.catalogue.rpc("event_redeem_invitation_v2", args), true);
    assert.equal(
      await f.catalogue.rpc("event_redeem_invitation_v2", {
        ...args,
        p_session_hash: await hashSecret("replay session"),
      }),
      false,
    );
    assert.ok(
      await f.catalogue.rpc("event_guest_asset_v2", {
        p_hash: sessionHash,
        p_asset: assets[0],
        p_variant: "preview",
      }),
    );
    assert.equal(
      await f.catalogue.rpc("event_guest_asset_v2", {
        p_hash: sessionHash,
        p_asset: assets[0],
        p_variant: "original",
      }),
      null,
    );
    await role(f.db, "postgres");
    await f.db.query(
      "update public.guest_sessions set expires_at=now()-interval '1 second' where session_hash=$1",
      [sessionHash],
    );
    assert.equal(await f.catalogue.rpc("event_guest_context_v2", { p_hash: sessionHash }), null);
  } finally {
    await f.close();
  }
});
test("in-flight streams reauthorize at bounded byte intervals and cancel upstream on revocation", async () => {
  const assetId = crypto.randomUUID();
  let checks = 0,
    canceled = false;
  const catalogue = {
    rpc: async () =>
      ++checks <= 2
        ? {
            context: { expires_at: new Date(Date.now() + 60000).toISOString() },
            asset: { filename: "synthetic.jpg", mime: "image/jpeg" },
            location: { bytes: 3 * 1024 * 1024, mime: "image/jpeg" },
          }
        : null,
  };
  let chunks = 0;
  const openStorage = async () => ({
    openRead: async () =>
      new Response(
        new ReadableStream(
          {
            pull(controller) {
              if (chunks++ < 3) controller.enqueue(new Uint8Array(1024 * 1024));
              else controller.close();
            },
            cancel() {
              canceled = true;
            },
          },
          { highWaterMark: 0 },
        ),
      ),
  });
  const env = { EVENT_ENGINE_V2_ENABLED: "true" },
    request = guestRequest("__Host-rajmoti_guest=" + "a".repeat(64));
  const result = await deliverGuestAsset(request, env, assetId, "original", {
    catalogue,
    openStorage,
  });
  const reader = result.body.getReader();
  assert.equal((await reader.read()).value.length, 1024 * 1024);
  await assert.rejects(reader.read(), /ended during transfer/);
  assert.equal(canceled, true);
  assert.equal(chunks, 1);
});

test("permanent event paths retain private headers through production middleware", async () => {
  const { onRequest } = await import("../functions/_middleware.js");
  const response = await onRequest({
    request: new Request("https://rajmotistudio.in/e/" + "a".repeat(32)),
    next: async () =>
      new Response("holding", {
        headers: { "Content-Type": "text/html", "CDN-Cache-Control": "public,max-age=3600" },
      }),
  });
  assert.equal(response.headers.get("Referrer-Policy"), "no-referrer");
  assert.match(response.headers.get("Cache-Control"), /private, no-store/);
  assert.equal(response.headers.has("CDN-Cache-Control"), false);
});

test("owner connection listing uses granted metadata columns and withholds encrypted tokens", async () => {
  const { onRequestGet } = await import("../functions/api/owner/storage-connections.js");
  const f = await privateDeliveryFixture();
  try {
    await role(f.db, "postgres");
    await f.db.query(
      "insert into public.storage_connections(provider,account_id,display_name,root_id,encrypted_tokens,created_by) values('drive','synthetic-account','Studio Drive','private-root',$1,$2)",
      [JSON.stringify({ cipher: "synthetic-private-cipher" }), OWNER],
    );
    const request = (token) =>
      new Request("https://gallery.test/api/owner/storage-connections", {
        headers: token ? { Authorization: "Bearer " + token } : {},
      });
    for (const token of [null, "qa-customer"]) {
      const denied = await onRequestGet({ request: request(token), env: f.env });
      assert.equal(denied.status, 403);
    }
    const response = await onRequestGet({ request: request("qa-admin"), env: f.env });
    assert.equal(response.status, 200);
    const data = await response.json();
    assert.equal(data.connections.length, 1);
    assert.equal(data.connections[0].display_name, "Studio Drive");
    assert.equal("encrypted_tokens" in data.connections[0], false);
    assert.equal(JSON.stringify(data).includes("synthetic-private-cipher"), false);
    assert.equal(response.headers.get("Cache-Control"), "no-store");
    assert.deepEqual(f.diagnostics, []);
  } finally {
    await f.close();
  }
});

test("a 24-hour invitation yields at most one hour of private media access, including ZIP", async (t) => {
  const { onRequestPost: redeem } = await import("../functions/api/guest/session.js");
  const { guestArchive, prepareArchivePermit, verifyArchivePermit } =
    await import("../functions/_lib/guest-archive.js");
  const f = await privateDeliveryFixture();
  try {
    const event = await f.event();
    const { assets } = await f.approvedAssets(event.id);
    await f.publish(event.id, assets);
    const invitation = "f".repeat(64);
    const session = await f.ownerRpc("event_issue_invitation_v2", {
      p_event: event.id,
      p_assets: assets,
      p_invite_hash: await hashSecret(invitation),
      p_expires: new Date(Date.now() + 86400000).toISOString(),
    });
    const response = await redeem({
      request: new Request("https://gallery.test/api/guest/session", {
        method: "POST",
        headers: { Origin: "https://gallery.test", "Content-Type": "application/json" },
        body: JSON.stringify({ event: event.public_code, invitation }),
      }),
      env: f.env,
    });
    assert.equal(response.status, 200);
    const cookie = response.headers.get("Set-Cookie");
    assert.match(
      cookie,
      /^__Host-rajmoti_guest=[a-f0-9]{64}; Path=\/; HttpOnly; Secure; SameSite=Lax; Max-Age=3600$/,
    );
    const request = guestRequest(cookie.split(";")[0]);
    await role(f.db, "postgres");
    const duration = await f.db.query(
      "select extract(epoch from expires_at-redeemed_at)::int as seconds from public.guest_sessions where id=$1",
      [session],
    );
    assert.equal(duration.rows[0].seconds, 3600);
    const permit = await prepareArchivePermit(request, f.env, assets, f.catalogue);
    const clock = t.mock.method(Date, "now", () => Number(permit.split(".")[0]) * 1000);
    await assert.rejects(verifyArchivePermit(request, f.env, assets, permit, f.catalogue), {
      status: 403,
    });
    clock.mock.restore();
    await role(f.db, "postgres");
    await f.db.query("update public.guest_sessions set expires_at=now() where id=$1", [session]);
    const options = {
      catalogue: f.catalogue,
      openStorage: () => assert.fail("Expired session reached provider"),
    };
    for (const variant of ["preview", "original"]) {
      await assert.rejects(deliverGuestAsset(request, f.env, assets[0], variant, options), {
        status: 404,
      });
    }
    await assert.rejects(guestArchive(request, f.env, assets, options), { status: 403 });
    await assert.rejects(prepareArchivePermit(request, f.env, assets, f.catalogue), {
      status: 403,
    });
    await assert.rejects(verifyArchivePermit(request, f.env, assets, permit, f.catalogue), {
      status: 403,
    });
  } finally {
    await f.close();
  }
});

test("a stalled provider cannot release guest bytes after expiry or the revocation interval", async (t) => {
  const start = Date.now();
  let now = start;
  t.mock.method(Date, "now", () => now);
  for (const delay of [1000, 5000]) {
    now = start;
    let calls = 0;
    let canceled = false;
    const record = {
      context: { expires_at: new Date(start + (delay === 1000 ? 1000 : 60000)).toISOString() },
      asset: { filename: "synthetic.jpg", mime: "image/jpeg" },
      location: { bytes: 1, mime: "image/jpeg" },
    };
    const catalogue = { rpc: async () => (++calls <= 2 ? record : null) };
    const openStorage = async () => ({
      openRead: async () =>
        new Response(
          new ReadableStream(
            {
              pull(controller) {
                now += delay;
                controller.enqueue(Uint8Array.of(42));
              },
              cancel() {
                canceled = true;
              },
            },
            { highWaterMark: 0 },
          ),
        ),
    });
    const response = await deliverGuestAsset(
      guestRequest("__Host-rajmoti_guest=" + "a".repeat(64)),
      { EVENT_ENGINE_V2_ENABLED: "true" },
      crypto.randomUUID(),
      "original",
      { catalogue, openStorage },
    );
    await assert.rejects(response.body.getReader().read(), { status: 403 });
    assert.equal(canceled, true);
  }
});
