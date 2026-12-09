import {imageInfo} from "./image-validation.js";
const invalid = () => Object.assign(Error("Invalid photograph preview"), {status:415});

/** Remove metadata in bounded JPEG previews without a worker-side pixel decoder.
 * Full decode/re-encode belongs in the existing local sanitization tool. This
 * parser validates marker boundaries, including metadata between scan segments.
 */
export function prepareJpegPreview(buffer) {
  imageInfo(buffer,'image/jpeg',4_000_000);
  const bytes=new Uint8Array(buffer), view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  const chunks=[];
  let offset=2, keptStart=0, inScan=false;
  while (offset < bytes.length) {
    if (bytes[offset] !== 255) {
      if (!inScan) throw invalid();
      offset=bytes.indexOf(255,offset);
      if (offset < 0) throw invalid();
      continue;
    }
    const start=offset;
    while (bytes[offset] === 255) offset++;
    const marker=bytes[offset++];
    if (marker === 0 || (marker >= 208 && marker <= 215)) {
      if (!inScan) throw invalid();
      continue;
    }
    if (marker === 217) {
      if (offset !== bytes.length) throw invalid();
      break;
    }
    if (marker === 216 || offset+2 > bytes.length) throw invalid();
    const length=view.getUint16(offset), end=offset+length;
    if (length < 2 || end > bytes.length) throw invalid();
    // Preserve the standard JFIF/Adobe rendering markers. Drop EXIF/XMP,
    // ICC/IPTC and comment markers, including those between progressive scans.
    const metadata=(marker >= 225 && marker <= 239 && marker !== 238) || marker === 254;
    if (metadata) { chunks.push(bytes.subarray(keptStart,start)); keptStart=end; }
    if (marker === 218) inScan=true;
    offset=end;
  }
  chunks.push(bytes.subarray(keptStart));
  const output=new Uint8Array(chunks.reduce((sum,chunk)=>sum+chunk.length,0));
  offset=0;
  for (const chunk of chunks) { output.set(chunk,offset); offset+=chunk.length; }
  return output;
}
