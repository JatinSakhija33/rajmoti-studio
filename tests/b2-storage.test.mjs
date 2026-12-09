import test from "node:test";
import assert from "node:assert/strict";
import { B2Storage } from "../functions/_lib/providers/b2.js";
const tenant = "00000000-0000-4000-8000-000000000011",
  event = "00000000-0000-4000-8000-000000000012",
  operation = "00000000-0000-4000-8000-000000000013";
const config = {
  endpoint: "https://s3.us-west-004.backblazeb2.com",
  bucket: "synthetic-private-bucket",
  tenantId: tenant,
  accessKeyId: "synthetic-access-id",
  secretAccessKey: "synthetic-secret-material",
};
test("Backblaze requests are signed server-side and tenant namespaces cannot be escaped", async () => {
  let received;
  const storage = new B2Storage({
    ...config,
    fetcher: async (request) => {
      received = request;
      return new Response(null, { headers: { "Content-Length": "3", ETag: '"synthetic-etag"' } });
    },
  });
  const key = storage.key(
    await storage.ensureEventRoot(event, tenant),
    operation + ".original.jpg",
  );
  await storage.getMetadata(key);
  assert.match(received.headers.get("Authorization"), /^AWS4-HMAC-SHA256 /);
  assert.equal(received.url.includes(config.secretAccessKey), false);
  assert.match(received.url, /originals/);
  assert.throws(
    () => storage.url(crypto.randomUUID() + "/events/" + event + "/originals/photo.jpg"),
    /namespace/,
  );
  assert.throws(() => new B2Storage({ ...config, endpoint: "https://attacker.test" }), /official/);
});
test("Backblaze multipart recovery uses recorded provider parts and verifies private ACLs", async () => {
  const calls = [],
    parts = [];
  const storage = new B2Storage({
    ...config,
    fetcher: async (request) => {
      calls.push(request);
      const url = new URL(request.url);
      if (url.searchParams.has("acl"))
        return new Response(
          "<AccessControlPolicy><Owner><ID>owner</ID></Owner></AccessControlPolicy>",
        );
      if (request.method === "HEAD")
        return new Response(null, {
          headers: { "Content-Length": "3", ETag: '"version-1"', "Content-Type": "image/jpeg" },
        });
      if (url.searchParams.has("uploads"))
        return new Response(
          "<InitiateMultipartUploadResult><UploadId>synthetic-upload</UploadId></InitiateMultipartUploadResult>",
        );
      if (request.method === "PUT") {
        parts.push({ number: 1, size: (await request.arrayBuffer()).byteLength });
        return new Response(null, { headers: { ETag: '"part-1"' } });
      }
      if (request.method === "GET")
        return new Response(
          "<ListPartsResult><IsTruncated>false</IsTruncated>" +
            parts
              .map(
                (p) =>
                  "<Part><PartNumber>" +
                  p.number +
                  "</PartNumber><Size>" +
                  p.size +
                  "</Size><ETag>&quot;part-1&quot;</ETag></Part>",
              )
              .join("") +
            "</ListPartsResult>",
        );
      return new Response(
        '<CompleteMultipartUploadResult><ETag>"version-1"</ETag></CompleteMultipartUploadResult>',
      );
    },
  });
  assert.equal((await storage.healthCheck(tenant)).privateRoot, true);
  const session = await storage.startUpload({
    parentId: tenant + "/events/" + event,
    name: operation + ".original.jpg",
    mime: "image/jpeg",
    bytes: 3,
  });
  const result = await storage.uploadChunk(session, new Uint8Array([1, 2, 3]), 0, 3);
  assert.equal(result.complete, true);
  assert.equal(result.file.bytes, 3);
  assert.equal(
    calls.some((r) => r.method === "POST" && r.url.includes("uploadId=")),
    true,
  );
  const publicStorage = new B2Storage({
    ...config,
    fetcher: async () => new Response("<URI>http://acs.amazonaws.com/groups/global/AllUsers</URI>"),
  });
  await assert.rejects(publicStorage.healthCheck(tenant), /private/);
});

test("Backblaze ACL XML rejects entity declarations, oversized responses and malformed permissions", async () => {
  for (const xml of [
    '<!DOCTYPE acl [<!ENTITY secret SYSTEM "file:///etc/passwd">]><AccessControlPolicy/>',
    '<!ENTITY arbitrary "value"><AccessControlPolicy/>',
    "<AccessControlPolicy>" + "x".repeat(1024 * 1024),
    "<Error>Permission data unavailable</Error>",
    "<AccessControlPolicy><Owner></Owner></AccessControlPolicy>",
  ]) {
    const storage = new B2Storage({ ...config, fetcher: async () => new Response(xml) });
    await assert.rejects(storage.healthCheck(tenant));
  }
});
