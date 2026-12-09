// Local WASM laboratory. Model weights are private local files and inputs are synthetic.
import { createServer } from "vite";
import { createReadStream } from "node:fs";
import { readFile, writeFile, mkdir, stat } from "node:fs/promises";
import { resolve } from "node:path";
import { chromium } from "playwright";
import assert from "node:assert/strict";
const root = process.cwd(),
  models = JSON.parse(await readFile("genesis/vision/face-model-registry.json", "utf8"));
const server = await createServer({
  server: { host: "127.0.0.1", port: 0 },
  plugins: [
    {
      name: "private-local-inference-lab",
      configureServer(vite) {
        vite.middlewares.use(async (req, res, next) => {
          const pathname = new URL(req.url, "http://localhost").pathname;
          if (pathname === "/__lab/") {
            res.setHeader("Content-Type", "text/html");
            res.end(
              "<!doctype html><title>Local synthetic inference laboratory</title><main>Local synthetic inference laboratory</main>",
            );
            return;
          }
          if (pathname.startsWith("/__lab/models/")) {
            const name = pathname.slice("/__lab/models/".length);
            if (!["yunet.onnx", "auraface.onnx"].includes(name)) {
              res.statusCode = 404;
              res.end();
              return;
            }
            const path = resolve(root, "security-results/models", name);
            try {
              const info = await stat(path);
              res.setHeader("Content-Length", info.size);
              res.setHeader("Content-Type", "application/octet-stream");
              createReadStream(path).pipe(res);
            } catch {
              res.statusCode = 404;
              res.end();
            }
            return;
          }
          next();
        });
      },
    },
  ],
});
await server.listen();
const base = "http://127.0.0.1:" + server.httpServer.address().port;
const browser = await chromium.launch({
  ...(process.env.EDGE_PATH ? { executablePath: process.env.EDGE_PATH } : {}),
  headless: true,
});
const report = {
  classification: "REAL_BROWSER_WASM_SYNTHETIC_INPUT",
  device: "Headless Chromium on execution host",
  physical_mobile_device: false,
  recognition_accuracy: null,
  externalRequests: [],
  results: [],
};
try {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await context.route("**/*", (route) => {
    if (new URL(route.request().url()).origin !== base) {
      report.externalRequests.push(route.request().url());
      return route.abort("blockedbyclient");
    }
    return route.continue();
  });
  const page = await context.newPage();
  page.setDefaultTimeout(180000);
  await page.goto(base + "/__lab/");
  const urls = Object.fromEntries(
    Object.entries(models.models).map(([kind, model]) => [
      kind,
      { url: base + "/__lab/models/" + model.filename, bytes: model.bytes, sha256: model.sha256 },
    ]),
  );
  const result = await page.evaluate(async (config) => {
    const { BrowserFaceInference } = await import("/src/lib/genesis/browser-inference.ts");
    const results = [];
    let engine = new BrowserFaceInference();
    try {
      await engine.infer(new Uint8Array(112 * 112 * 3), 112, 112, config, false, true);
      throw Error("Consent unexpectedly accepted");
    } catch (error) {
      results.push({ check: "consent", message: error.message });
    } finally {
      engine.dispose();
    }
    engine = new BrowserFaceInference();
    try {
      await engine.infer(
        new Uint8Array(112 * 112 * 3),
        112,
        112,
        { detector: { ...config.detector, bytes: 64 * 1024 * 1024 }, embedding: config.embedding },
        true,
        false,
      );
      throw Error("Budget unexpectedly accepted");
    } catch (error) {
      results.push({ check: "default-model-budget", message: error.message });
    } finally {
      engine.dispose();
    }
    engine = new BrowserFaceInference();
    try {
      for (let run = 0; run < 2; run++) {
        const result = await engine.infer(
          new Uint8Array(112 * 112 * 3),
          112,
          112,
          config,
          true,
          true,
        );
        results.push({
          check: run ? "warm-inference" : "cold-inference",
          metrics: result.metrics,
          dimension: result.dimension,
          embedding: result.embedding,
        });
      }
    } finally {
      engine.dispose();
    }
    return results;
  }, urls);
  report.results = result;
  assert.match(result[0].message, /consent/);
  assert.match(result[1].message, /budget/);
  assert.equal(result[2].dimension, 512);
  assert.equal(result[3].dimension, 512);
  assert.deepEqual(report.externalRequests, []);
  await mkdir("security-results/genesis-browser", { recursive: true });
  await writeFile("security-results/genesis-browser/report.json", JSON.stringify(report, null, 2));
  console.log(
    JSON.stringify(
      { ...report, results: report.results.map(({ embedding, ...entry }) => entry) },
      null,
      2,
    ),
  );
} catch (error) {
  report.failure = error.message;
  await mkdir("security-results/genesis-browser", { recursive: true });
  await writeFile("security-results/genesis-browser/report.json", JSON.stringify(report, null, 2));
  throw error;
} finally {
  await browser.close();
  await server.close();
}
