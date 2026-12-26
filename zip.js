'use strict';

// Zero-dependency PKZIP STORE builder (method 0) for already-compressed JPEG/WebP files.
// Includes CRC-32, UTF-8 filenames (general purpose bit 11), Local File Headers,
// Central Directory Headers, and End of Central Directory record.

const ZipBuilder = (() => {
  const CRC_TABLE = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let j = 0; j < 8; j++) {
      c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    }
    CRC_TABLE[i] = c >>> 0;
  }

  function crc32Bytes(bytes) {
    let c = 0xffffffff;
    for (let i = 0; i < bytes.length; i++) {
      c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
    }
    return (c ^ 0xffffffff) >>> 0;
  }

  function dosDateTime(date = new Date()) {
    const year = Math.min(2107, Math.max(1980, date.getFullYear()));
    const month = date.getMonth() + 1;
    const day = date.getDate();
    const hours = date.getHours();
    const minutes = date.getMinutes();
    const seconds = Math.floor(date.getSeconds() / 2);
    const dosTime = (hours << 11) | (minutes << 5) | seconds;
    const dosDate = ((year - 1980) << 9) | (month << 5) | day;
    return { dosTime, dosDate };
  }

  function toUint8(data) {
    if (data instanceof Uint8Array) return data;
    if (data instanceof ArrayBuffer) return new Uint8Array(data);
    return new Uint8Array(0);
  }

  // entries: Array<{ name: string, data: Uint8Array, date?: Date }>
  function buildZipBytes(entries) {
    const enc = new TextEncoder();
    const localParts = [];
    const centralParts = [];
    let offset = 0;

    for (const entry of entries) {
      const nameBytes = enc.encode(String(entry.name || 'file'));
      const data = toUint8(entry.data);
      const crc = crc32Bytes(data);
      const { dosTime, dosDate } = dosDateTime(entry.date instanceof Date ? entry.date : new Date());
      const flags = 0x0800; // UTF-8 filename flag

      // Local File Header (30 bytes + filename)
      const localHeader = new Uint8Array(30 + nameBytes.length);
      const lv = new DataView(localHeader.buffer);
      lv.setUint32(0, 0x04034b50, true);
      lv.setUint16(4, 20, true);          // version needed to extract (2.0)
      lv.setUint16(6, flags, true);
      lv.setUint16(8, 0, true);           // method 0 = STORE
      lv.setUint16(10, dosTime, true);
      lv.setUint16(12, dosDate, true);
      lv.setUint32(14, crc, true);
      lv.setUint32(18, data.length, true);
      lv.setUint32(22, data.length, true);
      lv.setUint16(26, nameBytes.length, true);
      lv.setUint16(28, 0, true);          // extra field length
      localHeader.set(nameBytes, 30);

      localParts.push(localHeader, data);

      // Central Directory Header (46 bytes + filename)
      const centralHeader = new Uint8Array(46 + nameBytes.length);
      const cv = new DataView(centralHeader.buffer);
      cv.setUint32(0, 0x02014b50, true);
      cv.setUint16(4, 20, true);          // version made by
      cv.setUint16(6, 20, true);          // version needed
      cv.setUint16(8, flags, true);
      cv.setUint16(10, 0, true);          // method 0 = STORE
      cv.setUint16(12, dosTime, true);
      cv.setUint16(14, dosDate, true);
      cv.setUint32(16, crc, true);
      cv.setUint32(20, data.length, true);
      cv.setUint32(24, data.length, true);
      cv.setUint16(28, nameBytes.length, true);
      cv.setUint16(30, 0, true);          // extra length
      cv.setUint16(32, 0, true);          // comment length
      cv.setUint16(34, 0, true);          // disk number start
      cv.setUint16(36, 0, true);          // internal attrs
      cv.setUint32(38, 0, true);          // external attrs
      cv.setUint32(42, offset, true);     // local header offset
      centralHeader.set(nameBytes, 46);

      centralParts.push(centralHeader);
      offset += localHeader.length + data.length;
    }

    const centralOffset = offset;
    let centralSize = 0;
    for (const part of centralParts) centralSize += part.length;

    // End of Central Directory record (22 bytes)
    const eocd = new Uint8Array(22);
    const ev = new DataView(eocd.buffer);
    ev.setUint32(0, 0x06054b50, true);
    ev.setUint16(4, 0, true);
    ev.setUint16(6, 0, true);
    ev.setUint16(8, entries.length, true);
    ev.setUint16(10, entries.length, true);
    ev.setUint32(12, centralSize, true);
    ev.setUint32(16, centralOffset, true);
    ev.setUint16(20, 0, true);

    const totalLen = centralOffset + centralSize + eocd.length;
    const output = new Uint8Array(totalLen);
    let pos = 0;
    for (const part of localParts) { output.set(part, pos); pos += part.length; }
    for (const part of centralParts) { output.set(part, pos); pos += part.length; }
    output.set(eocd, pos);
    return output;
  }

  async function buildZipBlob(items) {
    const entries = [];
    for (const item of items) {
      const buf = await item.blob.arrayBuffer();
      entries.push({ name: item.name, data: new Uint8Array(buf), date: item.date });
    }
    return new Blob([buildZipBytes(entries)], { type: 'application/zip' });
  }

  return { crc32Bytes, buildZipBytes, buildZipBlob };
})();

if (typeof module !== 'undefined' && module.exports) {
  module.exports = ZipBuilder;
}
