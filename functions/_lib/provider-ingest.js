import { sha256 } from "@noble/hashes/sha2.js";
const digest = (bytes) =>
  Array.from(sha256(bytes), (v) => v.toString(16).padStart(2, "0")).join("");
import { providerError as deliveryError } from "./providers/common.js";
/** Bounded pilot ingestion. Large/resumable browser queues remain a separate slice. */
export async function putAndVerify(
  storage,
  { parentId, name, mime, bytes, operationId, savedSession, saveSession },
) {
  let metadata = await storage.findFile(parentId, name);
  if (!metadata || metadata.bytes !== bytes.byteLength) {
    let session = savedSession;
    if (!session) {
      session = await storage.startUpload({
        parentId,
        name,
        mime,
        bytes: bytes.byteLength,
        operationId,
      });
      await saveSession(session);
    }
    const step =
      storage.getCapabilities().chunkMultiple *
      (storage.getCapabilities().chunkRequestMultiple || 5);
    let start = 0;
    // Retrying from zero is an idempotent range overwrite in a still-open upload session.
    let current = await storage.inspectUpload(session);
    if (current.status === 404) {
      session = await storage.startUpload({
        parentId,
        name,
        mime,
        bytes: bytes.byteLength,
        operationId,
        fileId: session.fileId,
      });
      await saveSession(session);
      current = {};
    }
    if (current.file) metadata = current.file;
    else if (current.received) {
      const range = /bytes=0-(\d+)/.exec(current.received);
      if (range) start = Number(range[1]) + 1;
    } else if (current.nextExpectedRanges?.[0])
      start = Number(current.nextExpectedRanges[0].split("-")[0]);
    if (!metadata || metadata.bytes !== bytes.byteLength) {
      while (start < bytes.byteLength) {
        const end = Math.min(bytes.byteLength, start + step);
        const result = await storage.uploadChunk(
          session,
          bytes.subarray(start, end),
          start,
          end - start,
        );
        if (result.complete) {
          metadata = result.file;
          start = end;
        } else {
          const acknowledged = result.received ? /bytes=0-(\d+)/.exec(result.received) : null;
          const next = acknowledged
            ? Number(acknowledged[1]) + 1
            : result.nextExpectedRanges?.[0]
              ? Number(result.nextExpectedRanges[0].split("-")[0])
              : NaN;
          if (!Number.isSafeInteger(next) || next <= start || next > end)
            throw deliveryError("Provider did not acknowledge this chunk. Retry the upload.", 409);
          start = next;
        }
      }
      if (!metadata) metadata = await storage.findFile(parentId, name);
    }
  }
  if (!metadata || metadata.bytes !== bytes.byteLength)
    throw deliveryError("The provider has not confirmed the full upload.", 409);
  const stream = await storage.openRead({
    file_id: metadata.id,
    bytes: metadata.bytes,
    provider_version: metadata.version,
  });
  if (!stream.ok || !stream.body)
    throw deliveryError("Provider read-back verification is unavailable.", 503);
  const result = await verifyReadback(stream.body, bytes.byteLength);
  if (result.sha256 !== digest(bytes))
    throw deliveryError("Provider checksum mismatch. The asset remains unpublished.", 409);
  return { file_id: metadata.id, bytes: metadata.bytes, version: metadata.version };
}

/** Hash provider bytes with a bounded header sample and footer. No whole original buffer. */
export async function verifyReadback(body, expectedBytes, { captureLimit = 256 * 1024 } = {}) {
  // Workers can hash natively. Feed one chunk at a time to preserve backpressure.
  const native =
      typeof crypto.DigestStream === "function" ? new crypto.DigestStream("SHA-256") : null,
    hash = native ? native.getWriter() : sha256.create(),
    reader = body.getReader(),
    head = new Uint8Array(Math.min(expectedBytes, captureLimit));
  let total = 0,
    copied = 0,
    tail = new Uint8Array();
  try {
    for (;;) {
      const next = await reader.read();
      if (next.done) break;
      total += next.value.byteLength;
      if (total > expectedBytes)
        throw deliveryError("Provider bytes exceed the expected size.", 409);
      const count = Math.min(head.length - copied, next.value.length);
      if (count) {
        head.set(next.value.subarray(0, count), copied);
        copied += count;
      }
      if (next.value.length >= 32) tail = next.value.slice(-32);
      else {
        const joined = new Uint8Array(tail.length + next.value.length);
        joined.set(tail);
        joined.set(next.value, tail.length);
        tail = joined.slice(-32);
      }
      if (native) await hash.write(next.value);
      else hash.update(next.value);
    }
    if (total !== expectedBytes) throw deliveryError("Provider read-back is incomplete.", 409);
    if (native) await hash.close();
    const checksum = native ? new Uint8Array(await native.digest) : hash.digest();
    return {
      sha256: Array.from(checksum, (v) => v.toString(16).padStart(2, "0")).join(""),
      head: head.subarray(0, copied),
      tail,
      bytes: total,
    };
  } catch (error) {
    if (native) await Promise.allSettled([hash.abort(), native.digest]);
    await reader.cancel().catch(() => {});
    throw error;
  } finally {
    reader.releaseLock();
  }
}
