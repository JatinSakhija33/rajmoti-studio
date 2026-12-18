import test from "node:test";
import assert from "node:assert/strict";
import { downloadPrivatePhoto } from "../public/guest/photo-download.js";
const url = "https://test.invalid/api/guest/assets/10000000-0000-4000-8000-000000000001/download";
function provider(size, inspect = () => {}) {
  return async (input, init) => {
    const range = /^bytes=(\d+)-(\d+)$/.exec(init.headers.Range),
      start = Number(range[1]),
      end = Math.min(Number(range[2]), size - 1);
    inspect({ start, end, headers: init.headers });
    return new Response(new Uint8Array(end - start + 1).fill(7), {
      status: 206,
      headers: {
        "Content-Type": "image/jpeg",
        "Content-Length": String(end - start + 1),
        "Content-Range": `bytes ${start}-${end}/${size}`,
        "X-Photo-Bytes": String(size),
        ETag: '"synthetic-stable"',
      },
    });
  };
}
test("10 MiB at virtual 128 kbit/s uses bounded stable ranges inside guard budgets", async () => {
  const size = 10 * 1024 * 1024;
  let calls = 0,
    maxSeconds = 0;
  const result = await downloadPrivatePhoto(url, {
    expectedBytes: size,
    fetcher: provider(size, ({ start, end, headers }) => {
      calls++;
      if (start) assert.equal(headers["If-Match"], '"synthetic-stable"');
      maxSeconds = Math.max(maxSeconds, ((end - start + 1) * 8) / 131072);
    }),
  });
  assert.equal(result.blob.size, size);
  assert.equal(calls, 20);
  assert.equal(maxSeconds, 32);
  const evidence = {
    classification: "VIRTUAL_BANDWIDTH_MODEL",
    bytes: size,
    bitsPerSecond: 131072,
    virtualSeconds: (size * 8) / 131072,
    segmentRequests: calls,
    maxSegmentSeconds: maxSeconds,
    maxFiveSecondRechecks: Math.floor(maxSeconds / 5),
  };
  assert.equal(evidence.maxFiveSecondRechecks, 6);
  console.log(JSON.stringify(evidence));
});
test("interrupted transfers reduce range size and retain immutable identity", async () => {
  let interruptions = 0;
  const source = provider(1024 * 1024);
  const result = await downloadPrivatePhoto(url, {
    expectedBytes: 1024 * 1024,
    fetcher: async (input, init) => {
      const [, a, b] = /^bytes=(\d+)-(\d+)$/.exec(init.headers.Range);
      if (Number(b) - Number(a) + 1 > 128 * 1024) {
        interruptions++;
        throw TypeError("synthetic slow connection");
      }
      return source(input, init);
    },
  });
  assert.equal(result.bytes, 1024 * 1024);
  assert.equal(result.retries, 2);
  assert.equal(interruptions, 2);
});
test("revocation, changed identity and manipulated ranges fail without partial photos", async () => {
  for (const status of [403, 412]) {
    let count = 0;
    const source = provider(1024 * 1024);
    await assert.rejects(
      downloadPrivatePhoto(url, {
        fetcher: async (input, init) =>
          ++count === 1 ? source(input, init) : new Response("", { status }),
      }),
      (error) => error.status === status,
    );
    assert.equal(count, 2);
  }
  await assert.rejects(
    downloadPrivatePhoto(url, {
      fetcher: async () =>
        new Response(new Uint8Array(3), {
          status: 206,
          headers: {
            "Content-Type": "image/jpeg",
            ETag: '"stable"',
            "Content-Range": "bytes 1-3/3",
          },
        }),
    }),
    /range/i,
  );
});
test("older complete responses remain bounded without merging versions", async () => {
  const result = await downloadPrivatePhoto(url, {
    expectedBytes: 8,
    fetcher: async () =>
      new Response(new Uint8Array(8), {
        headers: { "Content-Type": "image/jpeg", "Content-Length": "8" },
      }),
  });
  assert.equal(result.blob.size, 8);
  assert.equal(result.requests, 1);
  await assert.rejects(
    downloadPrivatePhoto(url, {
      expectedBytes: 4,
      fetcher: async () =>
        new Response(new Uint8Array(8), {
          headers: { "Content-Type": "image/jpeg", "Content-Length": "8" },
        }),
    }),
    /size/i,
  );
});

test("25 MiB private originals stay within bounded ranges and reject excess size", async () => {
  const size = 25 * 1024 * 1024;
  const result = await downloadPrivatePhoto(url, { expectedBytes: size, fetcher: provider(size) });
  assert.equal(result.blob.size, size);
  assert.equal(result.requests, 50);
  await assert.rejects(
    downloadPrivatePhoto(url, { expectedBytes: size + 1, fetcher: provider(size + 1) }),
    (error) => error.status === 413,
  );
});
