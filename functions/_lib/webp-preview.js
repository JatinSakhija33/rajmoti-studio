import { imageInfo } from "./image-validation.js";
export function assertPrivateWebPPreview(buffer) {
  const bytes = new Uint8Array(buffer);
  imageInfo(bytes, "image/webp", 4_000_000);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength),
    decoder = new TextDecoder();
  let offset = 12,
    pixels = false;
  while (offset + 8 <= bytes.length) {
    const type = decoder.decode(bytes.subarray(offset, offset + 4)),
      size = view.getUint32(offset + 4, true),
      end = offset + 8 + size;
    if (end > bytes.length || !["VP8 ", "VP8L", "VP8X", "ALPH"].includes(type))
      throw Object.assign(Error("Regenerate this preview without metadata or animation"), {
        status: 415,
      });
    if (type === "VP8X" && (size < 10 || bytes[offset + 8] & 0x2e))
      throw Object.assign(Error("Preview contains metadata or animation"), { status: 415 });
    if (type === "VP8 " || type === "VP8L") pixels = true;
    offset = end + (size % 2);
  }
  if (offset !== bytes.length || !pixels)
    throw Object.assign(Error("Invalid WebP preview"), { status: 415 });
}
