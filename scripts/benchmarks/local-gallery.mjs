// Local application timings with synthetic PostgreSQL data and mocked provider HTTP.
// These numbers cannot establish Drive/OneDrive latency, throttling or supported capacity.
import { writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { privateGalleryServer } from "../../tests/helpers/private-gallery-server.mjs";
import { role } from "../../tests/helpers/private-delivery-fixture.mjs";
import { sealTokens } from "../../functions/_lib/storage-connections.js";
import { syntheticJpeg } from "../../tests/helpers/synthetic-photo.mjs";
const fixture = await privateGalleryServer(),
  { f, base } = fixture;
const report = {
  classification: "MOCKED_EXTERNAL_SERVICES",
  scope:
    "Loopback HTTP, actual application authorization RPCs in disposable PostgreSQL, synthetic JPEG, mocked Drive HTTP",
  providerCapacityConclusion: null,
  results: [],
};
const p95 = (values) => [...values].sort((a, b) => a - b)[Math.ceil(values.length * 0.95) - 1];
try {
  const event = await f.event(),
    { assets, connection } = await f.approvedAssets(event.id, 24);
  await role(f.db, "postgres");
  const encrypted = await sealTokens(f.env, "drive:" + connection, {
    access_token: "synthetic-provider-token",
    refresh_token: "synthetic-refresh",
  });
  await f.db.query(
    "update public.storage_connections set encrypted_tokens=$1,token_expires_at=now()+interval '1 hour' where id=$2",
    [JSON.stringify(encrypted), connection],
  );
  await f.db.query("update public.event_media_assets set bytes=$1 where event_id=$2", [
    syntheticJpeg.length,
    event.id,
  ]);
  await f.db.query("update public.event_media_derivatives set bytes=$1 where event_id=$2", [
    syntheticJpeg.length,
    event.id,
  ]);
  for (const id of assets)
    for (const variant of ["original", "preview"])
      fixture.provider.files.set(variant + "-" + id, {
        id: variant + "-" + id,
        name: "synthetic.jpg",
        size: syntheticJpeg.length,
        mimeType: "image/jpeg",
        version: "1",
        content: syntheticJpeg,
      });
  await f.publish(event.id, assets, true);
  const guest = await f.guest(event, assets),
    headers = { Cookie: guest.cookie };
  for (const concurrency of [1, 2, 4, 8])
    for (const workload of ["matches", "preview", "download"]) {
      const samples = workload === "matches" ? 8 : 24,
        latencies = [];
      let next = 0,
        totalBytes = 0;
      const before = fixture.provider.calls.length,
        start = performance.now();
      await Promise.all(
        Array.from({ length: concurrency }, async () => {
          while (next < samples) {
            const index = next++;
            const path =
              workload === "matches"
                ? "/api/guest/matches"
                : "/api/guest/assets/" + assets[index % assets.length] + "/" + workload;
            const began = performance.now();
            const response = await fetch(base + path, { headers });
            if (!response.ok) throw Error("Synthetic gateway request failed");
            const headerMs = performance.now() - began;
            const bytes = await response.arrayBuffer();
            totalBytes += bytes.byteLength;
            latencies.push({ headerMs, totalMs: performance.now() - began });
          }
        }),
      );
      report.results.push({
        concurrency,
        workload,
        samples,
        headerP95Ms: p95(latencies.map((row) => row.headerMs)),
        totalP95Ms: p95(latencies.map((row) => row.totalMs)),
        elapsedMs: performance.now() - start,
        bytes: totalBytes,
        mockedProviderApiCalls: fixture.provider.calls.length - before,
      });
    }
  await writeFile(
    resolve(fixture.out, "../local-gallery-benchmark.json"),
    JSON.stringify(report, null, 2),
  );
  console.log(JSON.stringify(report, null, 2));
} finally {
  await fixture.close();
}
