import { sha256 } from "@noble/hashes/sha2.js";
export function syntheticFaceIndex(binding, rows) {
  const header = new TextEncoder().encode(JSON.stringify({ ...binding, rows: rows.length })),
    width = { float32: 4, float16: 2, int8: 1 }[binding.precision],
    stride = 20 + binding.dimension * width;
  const bytes = new Uint8Array(12 + header.length + rows.length * stride),
    view = new DataView(bytes.buffer);
  bytes.set(new TextEncoder().encode("GNSIDX1\n"));
  view.setUint32(8, header.length, true);
  bytes.set(header, 12);
  rows.forEach((row, index) => {
    const at = 12 + header.length + index * stride;
    bytes.set(
      Uint8Array.from(row.id.replaceAll("-", "").match(/../g), (h) => parseInt(h, 16)),
      at,
    );
    view.setFloat32(at + 16, 0.99, true);
    row.vector.forEach((value, column) => view.setFloat32(at + 20 + column * 4, value, true));
  });
  return {
    bytes,
    sha256: Array.from(sha256(bytes), (b) => b.toString(16).padStart(2, "0")).join(""),
  };
}
