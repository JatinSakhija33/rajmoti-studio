export type QueuedEventUpload = {
  key: string;
  eventId: string;
  requestId: string;
  sha256: string;
  name: string;
  bytes: number;
  state: "waiting" | "verified" | "failed" | "expired";
  createdAt: number;
  previewMime?: "image/jpeg" | "image/webp";
  assetId?: string;
};
function openQueue(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (!window.indexedDB) {
      reject(
        Error("This browser cannot persist the upload queue. Use a supported studio browser."),
      );
      return;
    }
    const request = indexedDB.open("rajmoti-private-event-queue", 1);
    request.onupgradeneeded = () =>
      request.result
        .createObjectStore("uploads", { keyPath: "key" })
        .createIndex("eventId", "eventId");
    request.onsuccess = () => resolve(request.result);
    request.onerror = () =>
      reject(Error("The upload queue could not be opened. Check browser storage settings."));
  });
}
async function queueOperation<T>(
  mode: IDBTransactionMode,
  operation: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  const db = await openQueue();
  try {
    return await new Promise<T>((resolve, reject) => {
      const transaction = db.transaction("uploads", mode),
        request = operation(transaction.objectStore("uploads"));
      transaction.oncomplete = () => resolve(request.result);
      transaction.onerror = () => reject(Error("The upload queue could not be saved."));
      transaction.onabort = () => reject(Error("The upload queue transaction was interrupted."));
    });
  } finally {
    db.close();
  }
}
export function hashEventFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL("./event-hash.worker.ts", import.meta.url), {
      type: "module",
    });
    worker.onmessage = (event: MessageEvent<{ hash?: string; error?: string }>) => {
      worker.terminate();
      if (event.data.hash) resolve(event.data.hash);
      else reject(Error(event.data.error || "File hashing failed."));
    };
    worker.onerror = () => {
      worker.terminate();
      reject(Error("File hashing is unavailable. Reselect the original."));
    };
    worker.postMessage(file);
  });
}
export async function prepareQueuedUpload(eventId: string, file: File): Promise<QueuedEventUpload> {
  const sha256 = await hashEventFile(file),
    key = eventId + ":" + sha256;
  const previous = await queueOperation<QueuedEventUpload | undefined>("readonly", (store) =>
    store.get(key),
  );
  if (
    previous &&
    previous.state !== "expired" &&
    Date.now() - (previous.createdAt || 0) < 24 * 60 * 60 * 1000
  ) {
    if (previous.bytes !== file.size)
      throw Error("The reselected file does not match the upload queue.");
    return previous;
  }
  const entry: QueuedEventUpload = {
    key,
    eventId,
    requestId: crypto.randomUUID(),
    createdAt: Date.now(),
    previewMime: "image/webp",
    sha256,
    name: file.name,
    bytes: file.size,
    state: "waiting",
  };
  await queueOperation("readwrite", (store) => store.put(entry));
  return entry;
}
export async function updateQueuedUpload(
  entry: QueuedEventUpload,
  state: QueuedEventUpload["state"],
  assetId?: string,
) {
  await queueOperation("readwrite", (store) =>
    store.put({ ...entry, state, ...(assetId ? { assetId } : {}) }),
  );
}
export async function queuedEventUploads(eventId: string): Promise<QueuedEventUpload[]> {
  return queueOperation("readonly", (store) => store.index("eventId").getAll(eventId));
}
