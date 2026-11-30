/**
 * Zero-Dependency Pure TypeScript ZIP Packager
 * Generates standard PKZip 2.0 compatible archives in browser and Node.js runtimes.
 * Supports "Download All as ZIP" and selected bundle downloads for mobile guests.
 */

// CRC-32 Lookup Table
const CRC32_TABLE = new Uint32Array(256);
for (let i = 0; i < 256; i++) {
  let c = i;
  for (let k = 0; k < 8; k++) {
    c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  CRC32_TABLE[i] = c >>> 0;
}

export function computeCrc32(data: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < data.length; i++) {
    crc = CRC32_TABLE[(crc ^ data[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

export interface ZipFileInput {
  name: string;
  data: Uint8Array | string;
  lastModified?: Date;
}

/**
 * Creates a valid binary ZIP buffer from an array of files without external dependencies.
 */
export function createZipArchive(files: ZipFileInput[]): Uint8Array {
  const encoder = new TextEncoder();
  const fileRecords: Array<{
    nameBytes: Uint8Array;
    dataBytes: Uint8Array;
    crc32: number;
    offset: number;
    time: number;
    date: number;
  }> = [];

  let currentOffset = 0;
  const parts: Uint8Array[] = [];

  for (const file of files) {
    const nameBytes = encoder.encode(file.name.replace(/\\/g, "/"));
    const dataBytes =
      typeof file.data === "string" ? encoder.encode(file.data) : file.data;
    const crc = computeCrc32(dataBytes);

    const modDate = file.lastModified ?? new Date();
    const dosTime =
      (modDate.getHours() << 11) |
      (modDate.getMinutes() << 5) |
      (modDate.getSeconds() >> 1);
    const dosDate =
      ((modDate.getFullYear() - 1980) << 9) |
      ((modDate.getMonth() + 1) << 5) |
      modDate.getDate();

    // Local file header: 30 bytes + name length + data length
    const localHeader = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(localHeader.buffer);

    lv.setUint32(0, 0x04034b50, true); // Local file header signature
    lv.setUint16(4, 20, true); // Version needed to extract (2.0)
    lv.setUint16(6, 0x0800, true); // Flags (UTF-8 filename)
    lv.setUint16(8, 0, true); // Compression method (0 = uncompressed store)
    lv.setUint16(10, dosTime, true);
    lv.setUint16(12, dosDate, true);
    lv.setUint32(14, crc, true); // CRC-32
    lv.setUint32(18, dataBytes.length, true); // Compressed size
    lv.setUint32(22, dataBytes.length, true); // Uncompressed size
    lv.setUint16(26, nameBytes.length, true); // Filename length
    lv.setUint16(28, 0, true); // Extra field length
    localHeader.set(nameBytes, 30);

    fileRecords.push({
      nameBytes,
      dataBytes,
      crc32: crc,
      offset: currentOffset,
      time: dosTime,
      date: dosDate,
    });

    parts.push(localHeader);
    parts.push(dataBytes);
    currentOffset += localHeader.length + dataBytes.length;
  }

  // Central directory records
  const centralDirOffset = currentOffset;
  let centralDirSize = 0;

  for (const rec of fileRecords) {
    const cdHeader = new Uint8Array(46 + rec.nameBytes.length);
    const cv = new DataView(cdHeader.buffer);

    cv.setUint32(0, 0x02014b50, true); // Central directory signature
    cv.setUint16(4, 20, true); // Version made by
    cv.setUint16(6, 20, true); // Version needed
    cv.setUint16(8, 0x0800, true); // Flags (UTF-8)
    cv.setUint16(10, 0, true); // Store
    cv.setUint16(12, rec.time, true);
    cv.setUint16(14, rec.date, true);
    cv.setUint32(16, rec.crc32, true);
    cv.setUint32(20, rec.dataBytes.length, true);
    cv.setUint32(24, rec.dataBytes.length, true);
    cv.setUint16(28, rec.nameBytes.length, true);
    cv.setUint16(30, 0, true); // Extra field len
    cv.setUint16(32, 0, true); // Comment len
    cv.setUint16(34, 0, true); // Disk number start
    cv.setUint16(36, 0, true); // Internal attributes
    cv.setUint32(38, 0, true); // External attributes
    cv.setUint32(42, rec.offset, true); // Local header offset
    cdHeader.set(rec.nameBytes, 46);

    parts.push(cdHeader);
    centralDirSize += cdHeader.length;
  }

  // End of central directory record (22 bytes)
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true); // EOCD signature
  ev.setUint16(4, 0, true); // Disk number
  ev.setUint16(6, 0, true); // Start disk
  ev.setUint16(8, fileRecords.length, true); // Entries on this disk
  ev.setUint16(10, fileRecords.length, true); // Total entries
  ev.setUint32(12, centralDirSize, true); // Size of central directory
  ev.setUint32(16, centralDirOffset, true); // Offset of start of central directory
  ev.setUint16(20, 0, true); // Comment length
  parts.push(eocd);

  // Combine into single Uint8Array
  const totalLength = parts.reduce((acc, p) => acc + p.length, 0);
  const result = new Uint8Array(totalLength);
  let pos = 0;
  for (const part of parts) {
    result.set(part, pos);
    pos += part.length;
  }

  return result;
}

/**
 * Generates short-lived signed download URL for event photos
 */
export function generateSignedDownloadToken(params: {
  photoId: string;
  eventId: string;
  sessionId: string;
  isWatermarked: boolean;
  ttlSeconds?: number;
}): { token: string; expiresAt: string; url: string } {
  const ttl = params.ttlSeconds ?? 900; // 15 minutes default
  const expiresTimestamp = Date.now() + ttl * 1000;
  const rawPayload = `${params.photoId}:${params.eventId}:${params.sessionId}:${params.isWatermarked}:${expiresTimestamp}`;

  let hash = 5381;
  for (let i = 0; i < rawPayload.length; i++) {
    hash = (hash * 33) ^ rawPayload.charCodeAt(i);
  }
  const signature = (hash >>> 0).toString(16).padStart(8, "0");
  const token = `sig_${signature}_exp${expiresTimestamp}`;

  return {
    token,
    expiresAt: new Date(expiresTimestamp).toISOString(),
    url: `/api/events/${params.eventId}/download/${params.photoId}?token=${token}&watermark=${params.isWatermarked}`,
  };
}

/**
 * Validates a signed download token
 */
export function verifySignedDownloadToken(params: {
  token: string;
  photoId: string;
  eventId: string;
  sessionId: string;
  isWatermarked: boolean;
}): { valid: boolean; reason?: string } {
  const match = params.token.match(/^sig_([a-f0-9]{8})_exp(\d+)$/);
  if (!match) {
    return { valid: false, reason: "Malformed download authorization token." };
  }

  const [_, sig, expStr] = match;
  const expiresTimestamp = parseInt(expStr, 10);

  if (Date.now() > expiresTimestamp) {
    return { valid: false, reason: "Download authorization token has expired. Please refresh your matches." };
  }

  const rawPayload = `${params.photoId}:${params.eventId}:${params.sessionId}:${params.isWatermarked}:${expiresTimestamp}`;
  let hash = 5381;
  for (let i = 0; i < rawPayload.length; i++) {
    hash = (hash * 33) ^ rawPayload.charCodeAt(i);
  }
  const expectedSig = (hash >>> 0).toString(16).padStart(8, "0");

  if (sig !== expectedSig) {
    return { valid: false, reason: "Invalid signature or tampering detected." };
  }

  return { valid: true };
}
