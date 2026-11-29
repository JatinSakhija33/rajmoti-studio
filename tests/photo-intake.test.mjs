import test from "node:test";
import assert from "node:assert/strict";
import { onRequestGet as checkOwner, onRequestPost as manage } from "../functions/api/owner/photo-intake.js";
import { onRequestGet as checkCustomer, onRequestPost as upload } from "../functions/api/photo-intake.js";
import { onRequestGet as openOwnerPhoto } from "../functions/api/owner/studio-files.js";

const origin = "https://rajmoti.example";
const job = "d31af21e-0217-430c-a670-351e5df1ce43";
const otherJob = "d31af21e-0217-430c-a670-351e5df1ce44";
const photo = Uint8Array.from([255, 216, 255, 224, 0, 16, 74, 70, 73, 70, 0, 255, 217]);
const secondPhoto = Uint8Array.from([...photo, 9]);

function storage() {
  const objects = new Map();
  let version = 0;
  return {
    objects,
    async get(key) {
      const object = objects.get(key);
      if (!object) return null;
      return { ...object, json: async () => JSON.parse(object.body) };
    },
    async put(key, body, options) {
      const previous = objects.get(key);
      const expected = options?.onlyIf?.get("If-Match");
      if (expected && expected !== previous?.httpEtag) return null;
      if (options?.onlyIf?.get("If-None-Match") === "*" && previous) return null;
      const httpEtag = '"' + ++version + '"';
      objects.set(key, { httpEtag, body, size: body.byteLength, httpMetadata: options?.httpMetadata });
      return { httpEtag };
    },
    async delete(key) { objects.delete(key); },
  };
}

const manager = (id = job, action, owner = true) => new Request(origin + "/api/owner/photo-intake?job=" + id + (action ? "&action=" + action : ""), {
  method: action ? "POST" : "GET",
  headers: owner ? { Authorization: "Bearer fixture-owner" } : {},
});
const request = (token, id = job, body, mime = "image/jpeg", extra = {}) => new Request(origin + "/api/photo-intake?job=" + id, {
  method: body ? "POST" : "GET",
  headers: { Authorization: "Bearer " + token, "Content-Type": mime, ...extra },
  ...(body ? { body } : {}),
});

test("only a studio owner can issue or revoke a scoped photo upload, and customer bytes remain private", async (t) => {
  t.mock.method(globalThis, "fetch", async (url) => url.includes("/auth/v1/user")
    ? Response.json({ id: "fixture" }) : Response.json([{ role: "admin" }]));
  const bucket = storage();
  const env = { STUDIO_PRIVATE_FILES: bucket, SUPABASE_URL: "https://studio.example", SUPABASE_PUBLISHABLE_KEY: "fixture-key" };
  assert.equal((await manage({ env, request: manager(job, "create", false) })).status, 403);
  assert.equal((await checkOwner({ env, request: manager(job, undefined, false) })).status, 403);
  const issue = await manage({ env, request: manager(job, "create") });
  assert.equal(issue.status, 201);
  const { link } = await issue.json();
  const url = new URL(link);
  assert.equal(url.pathname, "/client-photo");
  assert.equal(url.search, "");
  const { token } = Object.fromEntries(new URLSearchParams(url.hash.slice(1)));
  assert.match(token, /^[a-f0-9]{64}$/);
  assert.ok(!JSON.stringify([...bucket.objects.values()]).includes(token));
  assert.equal((await checkCustomer({ env, request:request(token, otherJob) })).status, 404);
  assert.equal((await upload({ env, request:request(token, job, photo, "image/jpeg", {"Origin":"https://other.example"}) })).status, 403);
  assert.equal((await upload({ env, request:request(token,job,photo,"image/svg+xml") })).status, 415);
  assert.equal((await upload({ env, request:request(token,job,Uint8Array.from([1,2,3])) })).status, 415);
  assert.equal((await upload({ env, request:request(token,job,photo,"image/jpeg", {"Content-Length":"21000000"}) })).status, 413);

  const first = await upload({ env, request:request(token,job,photo) });
  assert.equal(first.status, 201);
  assert.deepEqual(await first.json(), { received: true });
  assert.equal((await upload({ env, request:request(token,job,photo) })).status, 200);
  assert.equal((await upload({ env, request:request(token,job,secondPhoto) })).status, 409);
  const status = await (await checkOwner({ env, request:manager() })).json();
  assert.equal(status.status,"received");
  assert.match(status.filePath, new RegExp("^r2://studio-jobs/" + job + "/original/"));
  assert.equal([...bucket.objects.keys()].filter(key => key.startsWith("studio-jobs/")).length, 1);
  const fileUrl=origin + "/api/owner/studio-files?key=" + encodeURIComponent(status.filePath.slice(5));
  assert.equal((await openOwnerPhoto({env,request:new Request(fileUrl)})).status,403);
  const stored=await openOwnerPhoto({env,request:new Request(fileUrl,{headers:{Authorization:"Bearer fixture-owner"}})});
  assert.equal(stored.headers.get("Cache-Control"),"private, no-store, max-age=0");
  assert.deepEqual(new Uint8Array(await stored.arrayBuffer()),photo);
  assert.equal((await manage({ env, request: manager(job, "revoke") })).status,200);
  assert.equal((await checkCustomer({ env, request:request(token) })).status,404);
  assert.equal((await checkOwner({ env, request:manager() })).status,200);
  assert.ok(bucket.objects.has(status.filePath.slice(5)));
});

test("replacing a waiting upload link invalidates the previous link and missing R2 fails closed", async (t) => {
  t.mock.method(globalThis, "fetch", async (url) => url.includes("/auth/v1/user")
    ? Response.json({ id: "fixture" }) : Response.json([{ role: "admin" }]));
  const env = { STUDIO_PRIVATE_FILES: storage(), SUPABASE_URL: "https://studio.example", SUPABASE_PUBLISHABLE_KEY: "fixture" };
  const issue = async () => new URL((await (await manage({env,request:manager(job,"create")})).json()).link).hash.slice(1);
  const token=(hash)=>new URLSearchParams(hash).get("token");
  const first=await issue(), next=await issue();
  assert.equal((await checkCustomer({env,request:request(token(first))})).status,404);
  assert.equal((await checkCustomer({env,request:request(token(next))})).status,200);
  assert.equal((await upload({env:{},request:request(token(next),job,photo)})).status,503);
});