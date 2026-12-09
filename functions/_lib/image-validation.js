const extensions = {"image/jpeg":".jpg", "image/png":".png", "image/webp":".webp", "image/tiff":".tiff"};
const invalid = () => Object.assign(Error("Invalid or oversized photograph"), {status:415});
const ascii = (bytes, start, length) => String.fromCharCode(...bytes.subarray(start, start + length));

/** Inspect encoded dimensions before decoding. Originals remain immutable/private.
 * This rejects oversized headers and truncation. Derivatives additionally pass
 * through a real decoder below. Header inspection alone cannot validate pixels.
 */
export function imageInfo(buffer, mime, maxPixels = 60_000_000) {
  const b = new Uint8Array(buffer);
  const view = new DataView(b.buffer, b.byteOffset, b.byteLength);
  let width = 0, height = 0;
  if (mime === 'image/jpeg' && b[0] === 255 && b[1] === 216) {
    if (b.length < 12 || b[b.length - 2] !== 255 || b[b.length - 1] !== 217) throw invalid();
    let offset = 2;
    while (offset + 4 <= b.length) {
      if (b[offset++] !== 255) throw invalid();
      while (b[offset] === 255) offset++;
      const marker = b[offset++];
      if (marker === 218 || marker === 217) break;
      const length = view.getUint16(offset);
      if (length < 2 || offset + length > b.length) throw invalid();
      if ([192,193,194,195,197,198,199,201,202,203,205,206,207].includes(marker)) {
        if (length < 8) throw invalid();
        height = view.getUint16(offset + 3);
        width = view.getUint16(offset + 5);
        break;
      }
      offset += length;
    }
  } else if (mime === 'image/png' && [137,80,78,71,13,10,26,10].every((v,i) => b[i] === v)) {
    if (b.length < 45 || view.getUint32(8) !== 13 || ascii(b,12,4) !== 'IHDR' || ascii(b,b.length-8,4) !== 'IEND') throw invalid();
    width = view.getUint32(16); height = view.getUint32(20);
  } else if (mime === 'image/webp' && ascii(b,0,4) === 'RIFF' && ascii(b,8,4) === 'WEBP') {
    if (b.length < 30 || view.getUint32(4,true) + 8 !== b.length) throw invalid();
    const chunk = ascii(b,12,4);
    if (chunk === 'VP8X') {
      width = 1 + b[24] + (b[25]<<8) + (b[26]<<16);
      height = 1 + b[27] + (b[28]<<8) + (b[29]<<16);
    } else if (chunk === 'VP8L' && b[20] === 47) {
      const bits = view.getUint32(21,true);
      width = (bits & 16383) + 1; height = ((bits >>> 14) & 16383) + 1;
    } else if (chunk === 'VP8 ' && b[23] === 157 && b[24] === 1 && b[25] === 42) {
      width = view.getUint16(26,true) & 16383; height = view.getUint16(28,true) & 16383;
    }
  } else if (mime === 'image/tiff' && b.length >= 8) {
    const le = ascii(b,0,2) === 'II';
    if ((!le && ascii(b,0,2) !== 'MM') || view.getUint16(2,le) !== 42) throw invalid();
    const offset = view.getUint32(4,le);
    if (offset + 2 > b.length) throw invalid();
    const count = view.getUint16(offset,le);
    if (count > 4096 || offset + 2 + count * 12 + 4 > b.length) throw invalid();
    for (let i = 0; i < count; i++) {
      const pos = offset + 2 + i * 12, tag = view.getUint16(pos,le);
      if (![256,257].includes(tag)) continue;
      const type = view.getUint16(pos+2,le);
      if (view.getUint32(pos+4,le) !== 1 || ![3,4].includes(type)) throw invalid();
      const value = type === 3 ? view.getUint16(pos+8,le) : view.getUint32(pos+8,le);
      if (tag === 256) width = value;
      else height = value;
    }
  }
  if (!extensions[mime] || width < 1 || height < 1 || width > 30000 || height > 30000 || width * height > maxPixels) throw invalid();
  return {width, height, extension:extensions[mime]};
}

export function photoExtension(buffer, mime) {
  try { return imageInfo(buffer,mime).extension; } catch { return null; }
}

/** Re-encode only bounded derivatives. Never copy EXIF, GPS or trailing payloads. */
export async function safePreview(buffer, mime) {
  const info = imageInfo(buffer,mime,4_000_000);
  const {PhotonImage} = await import('@cf-wasm/photon');
  let image;
  try {
    image = PhotonImage.new_from_byteslice(new Uint8Array(buffer));
    if (image.get_width() !== info.width || image.get_height() !== info.height) throw invalid();
    return image.get_bytes_jpeg(85);
  } catch { throw invalid(); }
  finally { image?.free(); }
}
