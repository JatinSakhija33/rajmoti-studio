import { test } from "node:test";
import assert from "node:assert/strict";
import { newMediaKey, parseRange, MEDIA_KEY, MAX_VIDEO_BYTES } from "../functions/_lib/media.js";
import { onRequestPost, onRequestDelete } from "../functions/api/media/index.js";
import { onRequest as serve } from "../functions/media/[[key]].js";

const mp4 = new TextEncoder().encode("\0\0\0\x18ftypisom0000").buffer;

test("only real WebP, MP4 and WebM within size limits get a key", () => {
  assert.match(newMediaKey(mp4, "video/mp4"), MEDIA_KEY);
  assert.throws(() => newMediaKey(mp4, "image/webp"), /upload|photograph|match/i);
  assert.throws(() => newMediaKey(mp4, "video/webm"), /do not match/);
  assert.throws(() => newMediaKey(mp4, "text/html"), /Only WebP/);
  assert.throws(() => newMediaKey(new ArrayBuffer(0), "video/mp4"), /empty or too large/);
  assert.throws(() => newMediaKey(new ArrayBuffer(MAX_VIDEO_BYTES + 1), "video/mp4"), /too large/);
});

test("byte ranges", () => {
  assert.deepEqual(parseRange("bytes=0-1", 10), { offset: 0, length: 2 });
  assert.deepEqual(parseRange("bytes=5-", 10), { offset: 5, length: 5 });
  assert.deepEqual(parseRange("bytes=-3", 10), { offset: 7, length: 3 });
  assert.equal(parseRange("bytes=10-", 10), false);
  assert.equal(parseRange("items=0-1", 10), null);
});

test("anonymous writes are rejected before storage is touched", async () => {
  const env = { MEDIA: new Proxy({}, { get: () => assert.fail("storage touched") }) };
  for (const handler of [onRequestPost, onRequestDelete]) {
    const response = await handler({ env, request: new Request("https://x.test/api/media", { method: "POST", body: "x" }) });
    assert.equal(response.status, 403);
  }
});

test("serving refuses other keys and answers a video range", async () => {
  const object = { size: 10, httpEtag: '"a"', httpMetadata: { contentType: "video/mp4" }, body: "01" };
  const env = { MEDIA: { head: async () => object, get: async () => object } };
  const key = newMediaKey(mp4, "video/mp4").split("/");
  const request = new Request("https://x.test/media/a", { headers: { Range: "bytes=0-1" } });
  const response = await serve({ request, env, params: { key } });
  assert.equal(response.status, 206);
  assert.equal(response.headers.get("Content-Range"), "bytes 0-1/10");
  assert.match(response.headers.get("Cache-Control"), /immutable/);
  assert.equal((await serve({ request, env, params: { key: ["studio-jobs", "x.jpg"] } })).status, 404);
});
