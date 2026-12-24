import { photoExtension } from "./image-validation.js";

// Public website media in R2 (binding MEDIA). Keys are server-generated, unguessable and never overwritten.
export const MEDIA_KEY = /^(photos\/[0-9a-f-]{36}\.webp|videos\/[0-9a-f-]{36}\.(mp4|webm))$/;
export const MAX_PHOTO_BYTES = 8 * 1024 * 1024;
export const MAX_VIDEO_BYTES = 50 * 1024 * 1024;

const fail = (message, status) => Object.assign(Error(message), { status });

export function mediaLimit(type) {
  if (type === "image/webp") return MAX_PHOTO_BYTES;
  if (type === "video/mp4" || type === "video/webm") return MAX_VIDEO_BYTES;
  throw fail("Only WebP photos and MP4 or WebM videos can be stored", 415);
}

/** Returns a new object key, or throws when the bytes do not match the declared type and size. */
export function newMediaKey(buffer, type) {
  const limit = mediaLimit(type);
  if (!buffer.byteLength || buffer.byteLength > limit) throw fail("File is empty or too large", 413);
  const head = new Uint8Array(buffer, 0, Math.min(12, buffer.byteLength));
  const valid =
    type === "image/webp" ? photoExtension(buffer, type) === ".webp"
    : type === "video/mp4" ? String.fromCharCode(...head.subarray(4, 8)) === "ftyp"
    : [0x1a, 0x45, 0xdf, 0xa3].every((byte, i) => head[i] === byte);
  if (!valid) throw fail("The file contents do not match its type", 415);
  return type === "image/webp"
    ? `photos/${crypto.randomUUID()}.webp`
    : `videos/${crypto.randomUUID()}.${type.slice(6)}`;
}

/** One `bytes=` range -> {offset,length}; null = serve whole file; false = unsatisfiable. */
export function parseRange(header, size) {
  const match = /^bytes=(\d*)-(\d*)$/.exec(header || "");
  if (!match || (!match[1] && !match[2])) return null;
  if (!match[1]) {
    const length = Math.min(Number(match[2]), size);
    return length ? { offset: size - length, length } : false;
  }
  const offset = Number(match[1]);
  const end = match[2] ? Math.min(Number(match[2]), size - 1) : size - 1;
  if (match[2] && Number(match[2]) < offset) return null;
  return offset < size ? { offset, length: end - offset + 1 } : false;
}
