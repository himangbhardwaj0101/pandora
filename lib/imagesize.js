// A picture's width and height from the first bytes of its file, without
// decoding it. Decoding a 4000 px screenshot just to learn its size takes tens
// of milliseconds and a lot of memory; this reads at most 256 KB.
// Knows PNG, JPEG, GIF, WebP and BMP; returns null for anything else (the
// caller can then fall back to decoding).
const fs = require('fs');

function sizeOf(buf) {
  if (!buf || buf.length < 24) return null;
  // PNG: IHDR right after the signature
  if (buf.readUInt32BE(0) === 0x89504e47 && buf.toString('ascii', 12, 16) === 'IHDR') return ok(buf.readUInt32BE(16), buf.readUInt32BE(20));
  // GIF
  if (buf.toString('ascii', 0, 3) === 'GIF') return ok(buf.readUInt16LE(6), buf.readUInt16LE(8));
  // BMP
  if (buf[0] === 0x42 && buf[1] === 0x4d && buf.length >= 26) return ok(buf.readInt32LE(18), Math.abs(buf.readInt32LE(22)));
  // WebP: lossy VP8, lossless VP8L, extended VP8X
  if (buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP' && buf.length >= 30) {
    const kind = buf.toString('ascii', 12, 16);
    if (kind === 'VP8 ') return ok(buf.readUInt16LE(26) & 0x3fff, buf.readUInt16LE(28) & 0x3fff);
    if (kind === 'VP8L') { const b = buf.readUInt32LE(21); return ok((b & 0x3fff) + 1, ((b >> 14) & 0x3fff) + 1); }
    if (kind === 'VP8X') return ok(1 + buf.readUIntLE(24, 3), 1 + buf.readUIntLE(27, 3));
    return null;
  }
  // JPEG: walk the markers to the first frame header (SOFn), honouring EXIF rotation
  if (buf[0] === 0xff && buf[1] === 0xd8) {
    let p = 2, turned = false;
    while (p + 9 < buf.length) {
      if (buf[p] !== 0xff) { p++; continue; }
      const m = buf[p + 1];
      if (m === 0xff) { p++; continue; }
      if (m === 0xd8 || m === 0x01 || (m >= 0xd0 && m <= 0xd7)) { p += 2; continue; }
      const len = buf.readUInt16BE(p + 2);
      if (m === 0xe1 && buf.toString('ascii', p + 4, p + 8) === 'Exif') turned = exifTurned(buf, p + 10, len - 8);
      if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) {
        const h = buf.readUInt16BE(p + 5), w = buf.readUInt16BE(p + 7);
        return turned ? ok(h, w) : ok(w, h);
      }
      p += 2 + len;
    }
  }
  return null;
}

// EXIF orientation 5–8 means the picture is shown turned a quarter.
function exifTurned(buf, start, len) {
  try {
    const end = Math.min(buf.length, start + len);
    if (start + 8 > end) return false;
    const le = buf.toString('ascii', start, start + 2) === 'II';
    const u16 = (o) => (le ? buf.readUInt16LE(o) : buf.readUInt16BE(o));
    const u32 = (o) => (le ? buf.readUInt32LE(o) : buf.readUInt32BE(o));
    const ifd = start + u32(start + 4);
    const n = u16(ifd);
    for (let k = 0; k < n; k++) {
      const e = ifd + 2 + k * 12;
      if (e + 12 > end) break;
      if (u16(e) === 0x0112) { const o = u16(e + 8); return o >= 5 && o <= 8; }
    }
  } catch {}
  return false;
}

const ok = (w, h) => (w > 0 && h > 0 && w < 1e6 && h < 1e6 ? { width: w, height: h } : null);

let shared = null;
function sizeOfFile(file) {
  let fd;
  try {
    fd = fs.openSync(file, 'r');
    const buf = shared || (shared = Buffer.alloc(256 * 1024));
    const n = fs.readSync(fd, buf, 0, buf.length, 0);
    return sizeOf(buf.subarray(0, n));
  } catch { return null; } finally { if (fd !== undefined) try { fs.closeSync(fd); } catch {} }
}

module.exports = { sizeOf, sizeOfFile };
