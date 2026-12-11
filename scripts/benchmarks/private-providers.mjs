// Live read benchmarks use only explicitly authorized private test folders.
import { parseArgs } from "node:util";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { dirname } from "node:path";
import { DriveStorage } from "../../functions/_lib/providers/drive.js";
import { OneDriveStorage } from "../../functions/_lib/providers/onedrive.js";
import { probePrivateFolder } from "../../functions/_lib/providers/health-probe.js";
import { putAndVerify } from "../../functions/_lib/provider-ingest.js";
const { values } = parseArgs({
  options: {
    provider: { type: "string" },
    "test-root": { type: "string" },
    preview: { type: "string" },
    original: { type: "string" },
    out: { type: "string", default: "security-results/private-provider-benchmark.json" },
    concurrency: { type: "string", default: "1,2,4" },
    samples: { type: "string", default: "12" },
    "confirm-test-folder": { type: "boolean", default: false },
    "check-config": { type: "boolean", default: false },
  },
});
const provider = values.provider;
if (values["check-config"]) {
  const available =
    provider === "drive"
      ? !!process.env.BENCH_DRIVE_ACCESS_TOKEN
      : provider === "onedrive"
        ? !!process.env.BENCH_ONEDRIVE_ACCESS_TOKEN && !!process.env.BENCH_ONEDRIVE_DRIVE_ID
        : false;
  console.log(
    JSON.stringify({
      provider,
      classification: available ? "CONFIGURED_UNTESTED" : "BLOCKED",
      reason: available
        ? "Authorized private test folder and explicit run still required"
        : "Provider test authorization is unavailable",
      requests: 0,
    }),
  );
  process.exit(available ? 0 : 2);
}
if (
  !["drive", "onedrive"].includes(provider) ||
  !values["test-root"] ||
  !values.preview ||
  !values.original ||
  !values["confirm-test-folder"]
)
  throw Error(
    "Choose one provider, a private test root, synthetic fixture paths and --confirm-test-folder.",
  );
const token =
  provider === "drive"
    ? process.env.BENCH_DRIVE_ACCESS_TOKEN
    : process.env.BENCH_ONEDRIVE_ACCESS_TOKEN;
if (!token) {
  console.error(
    "BLOCKED: the selected provider needs an authorized test-account access token in its benchmark environment variable.",
  );
  process.exit(2);
}
const levels = values.concurrency.split(",").map(Number),
  samples = Number(values.samples);
if (
  levels[0] !== 1 ||
  levels.some((v, i) => !Number.isInteger(v) || v < 1 || v > 8 || (i > 0 && v <= levels[i - 1])) ||
  !Number.isInteger(samples) ||
  samples < 2 ||
  samples > 30
)
  throw Error(
    "Start at one concurrent read and increase gradually, up to eight. Use 2–30 samples per workload.",
  );
const calls = [];
const storage =
  provider === "drive"
    ? new DriveStorage({ token: async () => token, onRequest: (v) => calls.push(v) })
    : new OneDriveStorage({
        token: async () => token,
        driveId: process.env.BENCH_ONEDRIVE_DRIVE_ID,
        onRequest: (v) => calls.push(v),
      });
const state = {
  provider,
  classification: "REAL",
  scope:
    "Direct official-provider API, synthetic private test files; excludes website and database latency",
  startedAt: new Date().toISOString(),
  results: [],
  createdFiles: [],
  cleanupPending: false,
};
await mkdir(dirname(values.out), { recursive: true });
async function save() {
  await writeFile(
    values.out,
    JSON.stringify(
      { ...state, apiCalls: calls.length, operations: countOperations(calls) },
      null,
      2,
    ),
  );
}
function countOperations(rows) {
  const result = {};
  for (const item of rows) result[item.operation] = (result[item.operation] || 0) + 1;
  return result;
}
function percentile(rows, fraction) {
  const sorted = [...rows].sort((a, b) => a - b);
  return sorted[Math.max(0, Math.ceil(sorted.length * fraction) - 1)] || 0;
}
async function uploadFixture(path, variant) {
  const bytes = new Uint8Array(await readFile(path));
  if (!bytes.length || bytes.length > 10 * 1024 * 1024)
    throw Error("Fixtures must be synthetic, nonempty and no larger than 10 MB.");
  const id = crypto.randomUUID(),
    name = id + "." + variant + ".jpg";
  const record = { name, id: null, bytes: bytes.length };
  state.createdFiles.push(record);
  await save();
  const uploaded = await putAndVerify(storage, {
    parentId: values["test-root"],
    name,
    mime: "image/jpeg",
    bytes,
    operationId: id,
    saveSession: async (session) => {
      record.id = session.fileId || null;
      await save();
    },
  });
  record.id = uploaded.file_id;
  record.version = uploaded.version;
  await save();
  return uploaded;
}
try {
  state.health = await probePrivateFolder(storage, values["test-root"]);
  const preview = await uploadFixture(values.preview, "preview"),
    original = await uploadFixture(values.original, "original");
  for (const concurrency of levels)
    for (const [workload, location] of [
      ["preview", preview],
      ["download", original],
    ]) {
      const count = workload === "preview" ? samples : Math.min(samples, 4),
        measurements = [];
      let next = 0,
        stopping = false;
      const before = calls.length,
        start = performance.now();
      const worker = async () => {
        try {
          while (!stopping && next < count) {
            next++;
            const began = performance.now();
            let ttfb;
            const response = await storage.openRead({
              file_id: location.file_id,
              bytes: location.bytes,
              provider_version: location.version,
            });
            const reader = response.body.getReader();
            let received = 0;
            for (;;) {
              const chunk = await reader.read();
              if (chunk.done) break;
              if (ttfb === undefined) ttfb = performance.now() - began;
              received += chunk.value.byteLength;
            }
            if (received !== location.bytes) throw Error("Read size mismatch");
            measurements.push({
              ttfbMs: ttfb || 0,
              totalMs: performance.now() - began,
              bytes: received,
            });
          }
        } catch (error) {
          stopping = true;
          throw error;
        }
      };
      const outcomes = await Promise.allSettled(Array.from({ length: concurrency }, worker));
      const error = outcomes.find((v) => v.status === "rejected");
      state.results.push({
        workload,
        concurrency,
        samples: measurements.length,
        fixtureBytes: location.bytes,
        ttfbP50Ms: percentile(
          measurements.map((v) => v.ttfbMs),
          0.5,
        ),
        ttfbP95Ms: percentile(
          measurements.map((v) => v.ttfbMs),
          0.95,
        ),
        totalP95Ms: percentile(
          measurements.map((v) => v.totalMs),
          0.95,
        ),
        elapsedMs: performance.now() - start,
        apiCalls: calls.length - before,
      });
      await save();
      if (error) throw error.reason;
    }
} catch (error) {
  if (error.probeCleanup) state.createdFiles.push(error.probeCleanup);
  state.stoppedReason =
    error.status === 429
      ? "Provider throttled; concurrency escalation stopped."
      : "Benchmark stopped on an error. Check account access and test-folder configuration.";
  state.retryAfter = error.retryAfter;
  process.exitCode = 1;
} finally {
  if (state.retryAfter && state.retryAfter > 30) state.cleanupPending = true;
  else {
    if (state.retryAfter)
      await new Promise((resolve) => setTimeout(resolve, state.retryAfter * 1000));
    for (const file of state.createdFiles)
      try {
        const id = file.id || (await storage.findFile(values["test-root"], file.name))?.id;
        if (id) await storage.deleteFile(id);
      } catch {
        state.cleanupPending = true;
      }
  }
  state.finishedAt = new Date().toISOString();
  await save();
  console.log(
    JSON.stringify({
      provider,
      classification: state.classification,
      workloads: state.results.length,
      apiCalls: calls.length,
      cleanupPending: state.cleanupPending,
      stoppedReason: state.stoppedReason || null,
    }),
  );
}
