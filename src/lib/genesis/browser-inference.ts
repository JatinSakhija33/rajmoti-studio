type Weight = { url: string; sha256: string; bytes: number };
export type SelfieModels = { detector: Weight; embedding: Weight };
export type InferenceResult = {
  embedding: number[];
  modelSha256: string;
  preprocessing: string;
  dimension: number;
  metrics: { provider: string; totalMs: number; embeddingMs: number; detectorMs: number };
};
export class BrowserFaceInference {
  private worker: Worker;
  private active = false;
  private disposed = false;
  private cancelPending?: () => void;
  constructor() {
    this.worker = new Worker(new URL("./inference.worker.ts", import.meta.url), { type: "module" });
  }
  async infer(
    rgb: Uint8Array,
    width: number,
    height: number,
    models: SelfieModels,
    consent: boolean,
    localSyntheticBenchmark = false,
  ): Promise<InferenceResult> {
    if (this.disposed) throw Error("Create a new inference session after disposal.");
    if (this.active) throw Error("A photograph is already processing");
    this.active = true;
    try {
      return await new Promise((resolve, reject) => {
        const id = crypto.randomUUID();
        const timer = setTimeout(() => {
          this.disposed = true;
          this.worker.terminate();
          this.cancelPending = undefined;
          reject(Error("Inference timed out. Use a validated fallback."));
        }, 120000);
        this.cancelPending = () => {
          clearTimeout(timer);
          reject(Error("Inference session closed."));
        };
        this.worker.onmessage = (event) => {
          if (event.data.id !== id) return;
          clearTimeout(timer);
          if (event.data.error) reject(Error(event.data.error));
          else resolve(event.data);
        };
        this.worker.onerror = () => {
          clearTimeout(timer);
          this.disposed = true;
          this.worker.terminate();
          reject(Error("Browser inference failed."));
        };
        this.worker.postMessage(
          {
            id,
            mode: localSyntheticBenchmark ? "synthetic-aligned-benchmark" : "selfie",
            rgb,
            width,
            height,
            ...models,
            consent,
            allowLargeLocalBenchmark: localSyntheticBenchmark,
          },
          [rgb.buffer],
        );
      });
    } finally {
      this.active = false;
      this.cancelPending = undefined;
      this.worker.onmessage = null;
      this.worker.onerror = null;
    }
  }
  dispose() {
    this.disposed = true;
    this.cancelPending?.();
    this.cancelPending = undefined;
    this.worker.terminate();
  }
}
