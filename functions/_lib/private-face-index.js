import { sha256 } from "@noble/hashes/sha2.js";
import { deliveryError } from "./event-catalogue.js";
export const INDEX_LIMIT = 9 * 1024 * 1024;
const fingerprint = (bytes) =>
  Array.from(sha256(bytes), (b) => b.toString(16).padStart(2, "0")).join("");
function half(value) {
  const sign = value & 32768 ? -1 : 1,
    exponent = (value >>> 10) & 31,
    mantissa = value & 1023;
  if (exponent === 31) return mantissa ? NaN : sign * Infinity;
  return (
    sign *
    (exponent ? 1 + mantissa / 1024 : mantissa / 1024) *
    2 ** (exponent ? exponent - 15 : -14)
  );
}
export function unitEmbedding(values, dimension) {
  if (!Array.isArray(values) && !(values instanceof Float32Array))
    throw deliveryError("Invalid face query");
  if (values.length !== dimension || dimension < 1 || dimension > 1024)
    throw deliveryError("Face query dimension mismatch");
  let squared = 0;
  for (const value of values) {
    if (!Number.isFinite(value) || Math.abs(value) > 1000)
      throw deliveryError("Invalid face query");
    squared += value * value;
  }
  if (squared < 1e-16 || !Number.isFinite(squared))
    throw deliveryError("The selfie has no usable embedding");
  const length = Math.sqrt(squared);
  return Float32Array.from(values, (value) => value / length);
}
export function inspectPrivateIndex(bytes, expectedHash, binding) {
  if (
    bytes.byteLength > INDEX_LIMIT ||
    bytes.byteLength < 12 ||
    fingerprint(bytes) !== expectedHash
  )
    throw deliveryError("Private face index integrity check failed.", 503);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (new TextDecoder().decode(bytes.subarray(0, 8)) !== "GNSIDX1\n")
    throw deliveryError("Unsupported private index", 503);
  const headerBytes = view.getUint32(8, true);
  if (headerBytes < 1 || headerBytes > 4096 || 12 + headerBytes > bytes.length)
    throw deliveryError("Invalid private index header", 503);
  let header;
  try {
    header = JSON.parse(
      new TextDecoder("utf-8", { fatal: true }).decode(bytes.subarray(12, 12 + headerBytes)),
    );
  } catch {
    throw deliveryError("Invalid private index header", 503);
  }
  for (const [key, value] of Object.entries(binding))
    if (header[key] !== value)
      throw deliveryError("Index event, tenant or model binding changed.", 503);
  if (
    header.format !== "genesis-index-v1" ||
    !Number.isInteger(header.rows) ||
    header.rows < 1 ||
    header.rows > 4096 ||
    !Number.isInteger(header.dimension) ||
    header.dimension < 1 ||
    header.dimension > 1024
  )
    throw deliveryError("Unsupported index dimensions", 503);
  const width = { float32: 4, float16: 2, int8: 1 }[header.precision];
  if (!width) throw deliveryError("Unsupported index precision", 503);
  const rowBytes = 20 + header.dimension * width,
    start = 12 + headerBytes;
  if (start + header.rows * rowBytes !== bytes.length)
    throw deliveryError("Private index length mismatch", 503);
  function assetId(row) {
    const hex = Array.from(
      bytes.subarray(start + row * rowBytes, start + row * rowBytes + 16),
      (b) => b.toString(16).padStart(2, "0"),
    ).join("");
    return (
      hex.slice(0, 8) +
      "-" +
      hex.slice(8, 12) +
      "-" +
      hex.slice(12, 16) +
      "-" +
      hex.slice(16, 20) +
      "-" +
      hex.slice(20)
    );
  }
  const assets = Array.from({ length: header.rows }, (_, row) => assetId(row));
  return {
    header,
    assets,
    rank(query, allowed, threshold) {
      const q = unitEmbedding(query, header.dimension),
        accepted = new Set(allowed),
        scores = new Map();
      for (let row = 0; row < header.rows; row++) {
        const offset = start + row * rowBytes,
          confidence = view.getFloat32(offset + 16, true);
        if (!Number.isFinite(confidence) || confidence < 0 || confidence > 1)
          throw deliveryError("Invalid index confidence", 503);
        let dot = 0,
          squared = 0;
        for (let column = 0; column < header.dimension; column++) {
          const at = offset + 20 + column * width;
          const value =
            header.precision === "float32"
              ? view.getFloat32(at, true)
              : header.precision === "float16"
                ? half(view.getUint16(at, true))
                : view.getInt8(at);
          if (!Number.isFinite(value)) throw deliveryError("Invalid stored embedding", 503);
          squared += value * value;
          dot += value * q[column];
        }
        if (!Number.isFinite(squared) || squared < 1e-16)
          throw deliveryError("Invalid stored embedding", 503);
        const score = dot / Math.sqrt(squared),
          id = assets[row];
        if (accepted.has(id) && score >= threshold)
          scores.set(id, Math.max(scores.get(id) || -1, score));
      }
      return [...scores].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
    },
  };
}
export async function readPrivateIndex(body, expectedBytes) {
  if (!Number.isSafeInteger(expectedBytes) || expectedBytes < 12 || expectedBytes > INDEX_LIMIT)
    throw deliveryError("Index shard exceeds the trusted compute budget.", 503);
  const result = new Uint8Array(expectedBytes),
    reader = body.getReader();
  let offset = 0;
  try {
    for (;;) {
      const next = await reader.read();
      if (next.done) break;
      if (offset + next.value.length > expectedBytes)
        throw deliveryError("Private index exceeds its recorded size.", 503);
      result.set(next.value, offset);
      offset += next.value.length;
    }
    if (offset !== expectedBytes) throw deliveryError("Private index transfer is incomplete.", 503);
    return result;
  } catch (error) {
    await reader.cancel().catch(() => {});
    throw error;
  } finally {
    reader.releaseLock();
  }
}
