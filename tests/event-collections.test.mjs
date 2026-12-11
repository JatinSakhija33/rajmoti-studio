import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { privateDeliveryFixture, role, OWNER, CUSTOMER } from "./helpers/private-delivery-fixture.mjs";
import { hashSecret } from "../functions/_lib/event-catalogue.js";
import { collectionPage, associationBatch } from "../functions/_lib/event-collections.js";
import { onRequestGet as listCollections, onRequestPost as createCollection } from "../functions/api/owner/events/[eventId]/collections.js";
import { onRequestGet as listAssets } from "../functions/api/owner/events/[eventId]/collections/[collectionId]/assets.js";
import { onRequestGet as reverseCollections } from "../functions/api/owner/events/[eventId]/assets/[assetId]/collections.js";
import { onRequestPost as publishCollection } from "../functions/api/owner/events/[eventId]/collections/[collectionId]/publication.js";
import { onRequestPost as inviteCollection } from "../functions/api/owner/events/[eventId]/collections/[collectionId]/invitations.js";
const extension = await readFile(new URL("../docs/event-intelligence/schema-extension.sql", import.meta.url), "utf8");
const expiry = () => new Date(Date.now() + 3600000).toISOString();
const request = (path, body, token = "qa-admin") => new Request("https://gallery.test" + path, { method: body ? "POST" : "GET", headers: { Authorization: "Bearer " + token, Origin: "https://gallery.test", ...(body ? { "Content-Type": "application/json" } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) });
async function fixture() {
  const f = await privateDeliveryFixture();
  await role(f.db, "postgres");
  await f.db.exec(extension);
  return f;
}
async function collection(f, event, name = "Synthetic approved person") {
  return f.ownerRpc("event_create_collection_v3", { p_event: event, p_name: name, p_customer: null, p_request: crypto.randomUUID() });
}
const link = (f, event, c, assets, version = c.version, action = "add") => f.ownerRpc("event_set_collection_assets_v3", { p_event: event, p_collection: c.id, p_assets: assets, p_action: action, p_approved: action === "add", p_version: version });
const guestAsset = (f, hash, asset) => f.catalogue.rpc("event_guest_asset_v2", { p_hash: hash, p_asset: asset, p_variant: "original" });
async function sourceGuest(f, event, c) {
  const invitation = crypto.randomUUID();
  const token = crypto.randomUUID().replaceAll("-", "").repeat(2);
  const sessionId = await f.ownerRpc("event_issue_collection_invitation_v3", { p_event: event.id, p_collection: c.id, p_invite_hash: await hashSecret(invitation), p_expires: expiry() });
  await f.catalogue.rpc("event_redeem_invitation_v2", { p_code: event.public_code, p_invite_hash: await hashSecret(invitation), p_session_hash: await hashSecret(token) });
  return { sessionId, hash: await hashSecret(token) };
}

test("normalized membership has bounded indexed-direction APIs, immutable identities and event isolation", async () => {
  const f = await fixture();
  try {
    await role(f.db, "postgres");
    await f.db.exec(extension);
    const event = await f.event();
    const other = await f.event("Other event");
    const { assets } = await f.approvedAssets(event.id, 28);
    const foreign = (await f.approvedAssets(other.id)).assets[0];
    const path = "/api/owner/events/" + event.id + "/collections";
    const params = { eventId: event.id };
    const body = { name: "Approved collection", requestId: crypto.randomUUID() };
    const response = await createCollection({ env: f.env, params, request: request(path, body) });
    assert.equal(response.status, 201);
    const c = await response.json();
    assert.match(c.public_id, /^[a-f0-9]{32}$/);
    assert.equal((await (await createCollection({ env: f.env, params, request: request(path, body) })).json()).id, c.id);
    const second = await collection(f, event.id, "Other collection");
    assert.equal((await link(f, event.id, c, assets)).version, 2);
    await link(f, event.id, second, [assets[0]]);
    const args = { env: f.env, params: { eventId: event.id, collectionId: c.id } };
    const first = await (await listAssets({ ...args, request: request(path + "/" + c.id + "/assets?limit=24") })).json();
    const last = await (await listAssets({ ...args, request: request(path + "/" + c.id + "/assets?limit=24&cursor=" + first.cursor) })).json();
    assert.equal(first.items.length, 24);
    assert.equal(last.items.length, 4);
    assert.equal(last.cursor, null);
    assert.equal(new Set([...first.items, ...last.items].map(a => a.id)).size, 28);
    const reverse = await (await reverseCollections({ env: f.env, params: { eventId: event.id, assetId: assets[0] }, request: request(path) })).json();
    assert.equal(reverse.items.length, 2);
    assert.equal((await (await listCollections({ env: f.env, params, request: request(path) })).json()).items.length, 2);
    await role(f.db, "postgres");
    assert.equal((await f.db.query("select count(*)::int n from public.event_media_assets where event_id=$1", [event.id])).rows[0].n, 28);
    const provenance = (await f.db.query("select approval_source,approved_by,approved_at from public.event_collection_assets where collection_id=$1 limit 1", [c.id])).rows[0];
    assert.equal(provenance.approval_source, "manual");
    assert.equal(provenance.approved_by, OWNER);
    assert.ok(provenance.approved_at);
    await role(f.db, "authenticated", OWNER);
    await assert.rejects(f.db.query("update public.event_media_assets set event_id=$1 where id=$2", [other.id, assets[0]]), /immutable/i);
    await assert.rejects(f.db.query("update public.event_projects set public_code=$1 where id=$2", ["e".repeat(32), event.id]), /immutable/i);
    await assert.rejects(f.db.query("insert into public.event_collection_assets(event_id,collection_id,asset_id) values($1,$2,$3)", [other.id, c.id, foreign]), /permission denied/i);
    await assert.rejects(link(f, event.id, c, [foreign], 2), /foreign|missing/i);
    await assert.rejects(link(f, event.id, c, [assets[0], assets[0]], 2), /repeated/i);
    await assert.rejects(link(f, event.id, c, [assets[0]], 1), /changed/i);
    await assert.rejects(f.ownerRpc("event_set_collection_assets_v3", { p_event: event.id, p_collection: c.id, p_assets: [assets[0]], p_action: "add", p_approved: false, p_version: 2 }), /approval/i);
    await role(f.db, "authenticated", CUSTOMER);
    await assert.rejects(f.db.query("select public.event_collections_page_v3($1)", [event.id]), /Administrator/i);
    assert.equal((await f.db.query("select * from public.event_collection_assets")).rows.length, 0);
  } finally { await f.close(); }
});

test("legacy NULL-source grant correction and archive preserve QR and originals", async () => {
  const f = await fixture();
  try {
    const event = await f.event();
    const { assets } = await f.approvedAssets(event.id, 2);
    await f.publish(event.id, assets);
    const guest = await f.guest(event, assets);
    assert.ok(await guestAsset(f, guest.hash, assets[0]));
    await role(f.db, "postgres");
    const c = (await f.db.query("select c.id,c.version from public.event_collections c join public.event_projects e on e.published_collection_id=c.id where e.id=$1", [event.id])).rows[0];
    assert.equal((await link(f, event.id, c, [assets[0]], c.version, "remove")).revokedGrants, 1);
    assert.equal(await guestAsset(f, guest.hash, assets[0]), null);
    assert.ok(await guestAsset(f, guest.hash, assets[1]));
    await role(f.db, "authenticated", OWNER);
    const before = (await f.db.query("select public_code,access_version from public.event_projects where id=$1", [event.id])).rows[0];
    await f.db.query("update public.event_projects set lifecycle='archived',previous_lifecycle='draft' where id=$1", [event.id]);
    const after = (await f.db.query("select public_code,access_version,publication_state,archived_at from public.event_projects where id=$1", [event.id])).rows[0];
    assert.equal(after.public_code, before.public_code);
    assert.equal(after.publication_state, "paused");
    assert.ok(after.access_version > before.access_version);
    assert.ok(after.archived_at);
    assert.equal(await guestAsset(f, guest.hash, assets[1]), null);
    await assert.rejects(link(f, event.id, c, [assets[0]], c.version + 1), /unavailable/i);
    await role(f.db, "authenticated", OWNER);
    await f.db.query("update public.event_projects set lifecycle='draft',previous_lifecycle=null where id=$1", [event.id]);
    assert.equal((await f.db.query("select publication_state from public.event_projects where id=$1", [event.id])).rows[0].publication_state, "paused");
    await role(f.db, "postgres");
    assert.equal((await f.db.query("select count(*)::int n from public.event_asset_locations where asset_id=$1", [assets[0]])).rows[0].n, 2);
  } finally { await f.close(); }
});

test("collection API validation bounds user input", () => {
  assert.deepEqual(collectionPage(new URLSearchParams()), { limit: 24, after: null });
  for (const query of ["limit=0", "limit=49", "limit=1.5", "cursor=bad"]) assert.throws(() => collectionPage(new URLSearchParams(query)));
  const id = crypto.randomUUID();
  assert.throws(() => associationBatch([]));
  assert.throws(() => associationBatch([id, id]));
  assert.throws(() => associationBatch(Array.from({ length: 501 }, () => crypto.randomUUID())));
  assert.throws(() => associationBatch(["bad"]));
});

test("source invitation corrections and privileged deletion revoke grants without authorizing later additions", async () => {
  const f = await fixture();
  try {
    const event = await f.event();
    const { assets } = await f.approvedAssets(event.id, 2);
    const current = await collection(f, event.id, "Publication");
    const a = await collection(f, event.id, "Person A");
    const b = await collection(f, event.id, "Person B");
    await link(f, event.id, current, assets);
    await link(f, event.id, a, assets);
    await link(f, event.id, b, [assets[1]]);
    const params = { eventId: event.id, collectionId: current.id };
    assert.equal((await publishCollection({ env: f.env, params, request: request("/api/owner/events", { expiresAt: expiry(), approved: true, downloadsEnabled: true }) })).status, 200);
    const invitationResponse = await inviteCollection({ env: f.env, params, request: request("/api/owner/events", { expiresAt: expiry() }) });
    assert.equal(invitationResponse.status, 201);
    assert.ok((await invitationResponse.json()).invitation);
    const guestA = await sourceGuest(f, event, a);
    const guestB = await sourceGuest(f, event, b);
    assert.ok(await guestAsset(f, guestA.hash, assets[1]));
    assert.equal((await link(f, event.id, a, [assets[1]], 2, "remove")).revokedGrants, 1);
    assert.equal(await guestAsset(f, guestA.hash, assets[1]), null);
    assert.ok(await guestAsset(f, guestB.hash, assets[1]));
    await link(f, event.id, a, [assets[1]], 3);
    assert.equal(await guestAsset(f, guestA.hash, assets[1]), null);
    await role(f.db, "service_role");
    await f.db.query("delete from public.event_collection_assets where event_id=$1 and collection_id=$2 and asset_id=$3", [event.id, b.id, assets[1]]);
    assert.equal(await guestAsset(f, guestB.hash, assets[1]), null);
    await role(f.db, "postgres");
    assert.equal((await f.db.query("select count(*)::int n from public.event_asset_locations where asset_id=$1", [assets[1]])).rows[0].n, 2);
    assert.equal((await f.db.query("select source_collection_id from public.guest_sessions where id=$1", [guestA.sessionId])).rows[0].source_collection_id, a.id);
    assert.ok((await f.db.query("select id from public.event_delivery_audit where action='privileged_association_remove'")).rows.length);
  } finally { await f.close(); }
});

test("create v3 persists customer metadata and preserves v2 caller compatibility", async () => {
  const { onRequestPost: createEvent } = await import("../functions/api/owner/events.js");
  const f = await fixture();
  try {
    await role(f.db, "postgres");
    const customer = (await f.db.query("insert into public.customers(customer_name,phone) values('Synthetic customer','9876543210') returning id")).rows[0].id;
    const body = { name: "Customer event", event_date: "2026-12-11", customer_id: customer, notes: "Synthetic note", clientRequestId: crypto.randomUUID() };
    const response = await createEvent({ env: f.env, request: request("/api/owner/events", body) });
    assert.equal(response.status, 201);
    const event = await response.json();
    assert.equal(event.customer_id, customer);
    assert.equal((await (await createEvent({ env: f.env, request: request("/api/owner/events", body) })).json()).public_code, event.public_code);
    assert.equal((await createEvent({ env: f.env, request: request("/api/owner/events", { ...body, customer_id: null }) })).status, 409);
    assert.ok((await f.event("Legacy v2 event")).id);
  } finally { await f.close(); }
});
