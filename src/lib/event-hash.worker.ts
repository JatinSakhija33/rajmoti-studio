import { sha256 } from "@noble/hashes/sha2.js";
const scope = self as unknown as {
  onmessage: ((event: MessageEvent<File>) => void) | null;
  postMessage: (value: { hash?: string; error?: string }) => void;
};
scope.onmessage = async (event: MessageEvent<File>) => {
  try {
    const file = event.data,
      hash = sha256.create();
    for (let offset = 0; offset < file.size; offset += 256 * 1024) {
      hash.update(new Uint8Array(await file.slice(offset, offset + 256 * 1024).arrayBuffer()));
    }
    scope.postMessage({
      hash: Array.from(hash.digest(), (byte) => byte.toString(16).padStart(2, "0")).join(""),
    });
  } catch {
    scope.postMessage({ error: "File hashing failed. Reselect the original." });
  }
};
