import * as ort from "onnxruntime-web/wasm";
import wasmUrl from "onnxruntime-web/ort-wasm-simd-threaded.wasm?url";
import mjsUrl from "onnxruntime-web/ort-wasm-simd-threaded.mjs?url";
import { alignedTensor, decodeYuNet, PREPROCESSING } from "./preprocess.js";
type Model = { url: string; sha256: string; bytes: number };
type Input = {
  id: string;
  mode: "selfie" | "synthetic-aligned-benchmark";
  consent: boolean;
  rgb: Uint8Array;
  width: number;
  height: number;
  detector: Model;
  embedding: Model;
  allowLargeLocalBenchmark?: boolean;
};
const scope = self as unknown as {
  onmessage: ((event: MessageEvent<Input>) => void) | null;
  postMessage: (data: unknown) => void;
  location: Location;
  navigator: { gpu?: unknown };
};
ort.env.wasm.numThreads = 1;
ort.env.wasm.wasmPaths = {
  wasm: new URL(wasmUrl, self.location.origin).href,
  mjs: new URL(mjsUrl, self.location.origin).href,
};
const sessions = new Map<string, ort.InferenceSession>();
let busy = false;
async function load(model: Model, allowLarge: boolean) {
  const url = new URL(model.url, self.location.origin),
    local =
      ["localhost", "127.0.0.1"].includes(url.hostname) && url.origin === self.location.origin;
  if (
    url.origin !== self.location.origin ||
    (!url.pathname.startsWith("/api/guest/models/") &&
      !(local && url.pathname.startsWith("/__lab/models/"))) ||
    !/^[a-f0-9]{64}$/.test(model.sha256)
  )
    throw Error("Unapproved model source");
  const maximum = local && allowLarge ? 280 * 1024 * 1024 : 32 * 1024 * 1024;
  if (model.bytes < 1 || model.bytes > maximum)
    throw Error(
      "This model exceeds the mobile download budget. Use a validated smaller model or an authorized fallback.",
    );
  const current = sessions.get(model.sha256);
  if (current) return current;
  const cacheName = "genesis-model-weights-v1",
    cacheUrl = new URL("/__model-cache/" + model.sha256, self.location.origin).href;
  let cache: Cache | null = null;
  let response: Response | undefined;
  try {
    if ("caches" in self) {
      cache = await caches.open(cacheName);
      response = await cache.match(cacheUrl);
    }
  } catch {
    cache = null;
  }
  if (!response)
    response = await fetch(url.href, {
      credentials: "same-origin",
      redirect: "error",
      cache: "no-store",
    });
  if (!response.ok || !response.body) throw Error("Model download is unavailable");
  const bytes = new Uint8Array(model.bytes),
    reader = response.body.getReader();
  let offset = 0;
  try {
    for (;;) {
      const next = await reader.read();
      if (next.done) break;
      if (offset + next.value.length > bytes.length)
        throw Error("Model download exceeds its approved size");
      bytes.set(next.value, offset);
      offset += next.value.length;
    }
  } catch (error) {
    await reader.cancel().catch(() => {});
    throw error;
  } finally {
    reader.releaseLock();
  }
  const digest = Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");
  if (offset !== model.bytes || digest !== model.sha256) {
    await cache?.delete(cacheUrl);
    throw Error("Model weight integrity check failed");
  }
  // Only verified public model weights are cached. Selfies and query embeddings stay ephemeral.
  if (cache && model.bytes <= 32 * 1024 * 1024)
    await cache.put(cacheUrl, new Response(bytes)).catch(() => {});
  const session = await ort.InferenceSession.create(bytes, {
    executionProviders: ["wasm"],
    graphOptimizationLevel: "all",
  });
  sessions.set(model.sha256, session);
  return session;
}
scope.onmessage = async (event) => {
  const input = event.data;
  if (busy) {
    scope.postMessage({ id: input.id, error: "A selfie is already processing" });
    return;
  }
  busy = true;
  const started = performance.now();
  try {
    if (!input.consent) throw Error("Face-search consent is required");
    if (
      input.rgb.length !== input.width * input.height * 3 ||
      input.width * input.height > 4_000_000
    )
      throw Error("Selfie dimensions are unsupported");
    let tensor: Float32Array,
      detectorMs = 0;
    if (input.mode === "synthetic-aligned-benchmark") {
      if (
        !["127.0.0.1", "localhost"].includes(self.location.hostname) ||
        !input.allowLargeLocalBenchmark ||
        input.width !== 112 ||
        input.height !== 112
      )
        throw Error("Synthetic benchmark requires the local laboratory");
      tensor = new Float32Array(3 * 112 * 112);
      for (let i = 0; i < 112 * 112; i++)
        for (let c = 0; c < 3; c++)
          tensor[c * 112 * 112 + i] = (input.rgb[i * 3 + c] - 127.5) / 127.5;
    } else {
      const detector = await load(input.detector, false),
        begin = performance.now(),
        scale = Math.min(1, 640 / Math.max(input.width, input.height)),
        width = Math.max(1, Math.round(input.width * scale)),
        height = Math.max(1, Math.round(input.height * scale)),
        paddedWidth = Math.ceil(width / 32) * 32,
        paddedHeight = Math.ceil(height / 32) * 32;
      const pixels = new Float32Array(3 * paddedWidth * paddedHeight);
      for (let y = 0; y < height; y++)
        for (let x = 0; x < width; x++)
          for (let c = 0; c < 3; c++)
            pixels[c * paddedWidth * paddedHeight + y * paddedWidth + x] =
              input.rgb[
                (Math.min(input.height - 1, Math.floor(y / scale)) * input.width +
                  Math.min(input.width - 1, Math.floor(x / scale))) *
                  3 +
                  2 -
                  c
              ];
      const predicted = await detector.run({
        [detector.inputNames[0]]: new ort.Tensor("float32", pixels, [
          1,
          3,
          paddedHeight,
          paddedWidth,
        ]),
      });
      const outputs = Object.fromEntries(
        Object.entries(predicted).map(([key, value]) => [key, value.data as Float32Array]),
      );
      const faces = decodeYuNet(outputs, paddedWidth, paddedHeight);
      detectorMs = performance.now() - begin;
      if (faces.length !== 1)
        throw Error(
          faces.length
            ? "Use a selfie with one clearly visible face."
            : "No usable face found. Try another photograph.",
        );
      tensor = alignedTensor(
        input.rgb,
        input.width,
        input.height,
        faces[0].landmarks.map((point) => point.map((value) => value / scale)),
      );
    }
    const encoder = await load(input.embedding, !!input.allowLargeLocalBenchmark),
      begin = performance.now();
    const outputs = await encoder.run({
      [encoder.inputNames[0]]: new ort.Tensor("float32", tensor, [1, 3, 112, 112]),
    });
    const raw = outputs[encoder.outputNames[0]].data as Float32Array;
    if (raw.length !== 512 || Array.from(raw).some((value) => !Number.isFinite(value)))
      throw Error("Embedding output contract changed");
    const norm = Math.hypot(...raw);
    if (norm < 1e-8) throw Error("Selfie embedding is unusable");
    scope.postMessage({
      id: input.id,
      embedding: Array.from(raw, (value) => value / norm),
      preprocessing: PREPROCESSING,
      modelSha256: input.embedding.sha256,
      dimension: 512,
      metrics: {
        runtime: "onnxruntime-web-1.31.1",
        provider: "wasm",
        detectorMs,
        embeddingMs: performance.now() - begin,
        totalMs: performance.now() - started,
        webgpuDetected: "gpu" in self.navigator,
      },
    });
  } catch (error) {
    scope.postMessage({
      id: input.id,
      error: error instanceof Error ? error.message : "Selfie inference unavailable",
    });
  } finally {
    input.rgb.fill(0);
    busy = false;
  }
};
