// Synthetic trusted-compute microbenchmark. Provider and database capacity are excluded.
import { createServer } from "node:http";
import { writeFile, mkdir } from "node:fs/promises";
import { performance } from "node:perf_hooks";
import { syntheticFaceIndex } from "../../tests/helpers/private-face-index.mjs";
import { inspectPrivateIndex } from "../../functions/_lib/private-face-index.js";
const counts = (process.env.GENESIS_BENCH_ROWS || "100,1000,5000,10000").split(",").map(Number),
  levels = (process.env.GENESIS_BENCH_CONCURRENCY || "1,10,30,100,300").split(",").map(Number);
if (
  counts.some((n) => !Number.isInteger(n) || n < 1 || n > 10000) ||
  levels.some((n) => !Number.isInteger(n) || n < 1 || n > 300)
)
  throw Error("Use bounded synthetic workloads");
const report = {
  classification: "REAL_LOCAL_COMPUTE_SYNTHETIC_VECTORS",
  scope:
    "Loopback HTTP and actual trusted index parser/ranker, immutable shared index data, excludes provider and database calls",
  recognitionAccuracy: null,
  providerCapacityConclusion: null,
  results: [],
};
const binding = {
  format: "genesis-index-v1",
  tenant_id: crypto.randomUUID(),
  event_id: crypto.randomUUID(),
  model_sha256: "a".repeat(64),
  preprocessing: "synthetic-test-v1",
  dimension: 512,
  precision: "float32",
};
let indexes = [],
  allowed = [];
const query = new Array(512).fill(0);
query[0] = 1;
const server = createServer((request, response) => {
  try {
    let count = 0;
    for (const index of indexes) count += index.rank(query, allowed, 0.8).length;
    response.setHeader("Content-Type", "application/json");
    response.end(JSON.stringify({ count }));
  } catch {
    response.writeHead(500);
    response.end();
  }
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const url = "http://127.0.0.1:" + server.address().port;
const percentile = (values, f) =>
  [...values].sort((a, b) => a - b)[Math.ceil(values.length * f) - 1];
try {
  for (const count of counts) {
    indexes = [];
    allowed = [];
    for (let start = 0; start < count; start += 4096) {
      const rows = Array.from({ length: Math.min(4096, count - start) }, (_, offset) => {
        const vector = new Array(512).fill(0);
        vector[(start + offset) % 512] = 1;
        const id = crypto.randomUUID();
        allowed.push(id);
        return { id, vector };
      });
      const fixture = syntheticFaceIndex(binding, rows);
      indexes.push(inspectPrivateIndex(fixture.bytes, fixture.sha256, binding));
    }
    for (const concurrency of levels) {
      if (process.memoryUsage().rss > 512 * 1024 * 1024) {
        report.stoppedReason = "512 MiB benchmark RSS guard reached before escalation";
        break;
      }
      const samples = Math.max(10, concurrency),
        latencies = [];
      let next = 0;
      const start = performance.now();
      await Promise.all(
        Array.from({ length: concurrency }, async () => {
          while (next < samples) {
            next++;
            const began = performance.now(),
              response = await fetch(url);
            if (!response.ok) throw Error("Synthetic matcher failed");
            await response.json();
            latencies.push(performance.now() - began);
          }
        }),
      );
      report.results.push({
        rows: count,
        concurrency,
        samples,
        p50Ms: percentile(latencies, 0.5),
        p95Ms: percentile(latencies, 0.95),
        elapsedMs: performance.now() - start,
        rssBytes: process.memoryUsage().rss,
      });
    }
    console.log("Completed synthetic matcher rows", count);
  }
  await mkdir("security-results", { recursive: true });
  await writeFile(
    "security-results/genesis-matcher-benchmark.json",
    JSON.stringify(report, null, 2),
  );
  console.log(JSON.stringify(report, null, 2));
} finally {
  await new Promise((resolve) => server.close(resolve));
}
