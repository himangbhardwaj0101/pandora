// Minimal zip writer and reader (stored, no compression — images are already
// compressed). Enough for backups and "Export collection as .zip" without
// pulling in a dependency.
//
// Built for big libraries: files are read one at a time, long ones in
// pieces, the checksum uses Node's native crc32
// when there is one, the async writer lets the app keep drawing between files,
// and past 4 GB or 65,535 files it switches to ZIP64, which Windows Explorer,
// 7-Zip and macOS all open.
const fs = require('fs');
const zlib = require('zlib');

const TABLE = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
function crc32js(buf, prev = 0) { let c = (prev ^ 0xFFFFFFFF) >>> 0; for (let i = 0; i < buf.length; i++) c = TABLE[(c ^ buf[i]) & 0xFF] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
const crc32 = typeof zlib.crc32 === 'function' ? (buf, prev = 0) => zlib.crc32(buf, prev) >>> 0 : crc32js;

const U32 = 0xFFFFFFFF, U16 = 0xFFFF;
const PIECE = 4 * 1024 * 1024; // bigger files are read this much at a time

function dosTime(d) {
  return { time: (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1), date: ((Math.max(1980, d.getFullYear()) - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate() };
}

// The writer, one entry per step, so the sync and async versions share it.
// entries: [{ name, data: Buffer }] or [{ name, file: path }].
function* writing(file, entries) {
  const fd = fs.openSync(file, 'w');
  let offset = 0, skipped = 0; const central = [];
  const { time, date } = dosTime(new Date());
  const write = (b) => { let o = 0; while (o < b.length) o += fs.writeSync(fd, b, o, b.length - o); offset += b.length; };
  try {
    for (const e of entries) {
      let data = e.data, big = 0;
      if (!data) { try { big = fs.statSync(e.file).size; } catch { /* said below */ } if (big <= PIECE) big = 0; }
      // a picture deleted while a long backup runs is just left out
      if (!data && !big) { try { data = fs.readFileSync(e.file); } catch (err) { if (err && err.code === 'ENOENT') { skipped++; continue; } throw err; } }
      const len = big || data.length;
      if (len >= U32) throw new Error(`${e.name} is over 4 GB, too big to put in a zip`);
      const name = Buffer.from(e.name, 'utf8'); let crc = big ? 0 : crc32(data); const start = offset;
      const h = Buffer.alloc(30);
      h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(start >= U32 ? 45 : 20, 4); h.writeUInt16LE(0x0800, 6); h.writeUInt16LE(0, 8);
      h.writeUInt16LE(time, 10); h.writeUInt16LE(date, 12); h.writeUInt32LE(crc, 14);
      h.writeUInt32LE(len, 18); h.writeUInt32LE(len, 22); h.writeUInt16LE(name.length, 26); h.writeUInt16LE(0, 28);
      write(h); write(name);
      if (big) { // a long video goes through in pieces; its checksum is filled in after
        const src = fs.openSync(e.file, 'r');
        try {
          const b = Buffer.allocUnsafe(PIECE); let got = 0, n;
          while (got < big && (n = fs.readSync(src, b, 0, Math.min(PIECE, big - got), got))) { const part = b.subarray(0, n); crc = crc32(part, crc); write(part); got += n; yield false; }
          if (got !== big) throw new Error(`${e.name} changed while it was being copied. Try again`);
        } finally { fs.closeSync(src); }
        const c4 = Buffer.alloc(4); c4.writeUInt32LE(crc, 0); fs.writeSync(fd, c4, 0, 4, start + 14);
      } else write(data);
      // past 4 GB the entry's position goes in a ZIP64 extra field
      const far = start >= U32;
      const extra = far ? Buffer.alloc(12) : Buffer.alloc(0);
      if (far) { extra.writeUInt16LE(0x0001, 0); extra.writeUInt16LE(8, 2); extra.writeBigUInt64LE(BigInt(start), 4); }
      const c = Buffer.alloc(46);
      c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(far ? 45 : 20, 4); c.writeUInt16LE(far ? 45 : 20, 6); c.writeUInt16LE(0x0800, 8); c.writeUInt16LE(0, 10);
      c.writeUInt16LE(time, 12); c.writeUInt16LE(date, 14); c.writeUInt32LE(crc, 16); c.writeUInt32LE(len, 20); c.writeUInt32LE(len, 24);
      c.writeUInt16LE(name.length, 28); c.writeUInt16LE(extra.length, 30); c.writeUInt32LE(far ? U32 : start, 42);
      central.push(Buffer.concat([c, name, extra]));
      yield true;
    }
    const cdStart = offset; central.forEach(write);
    const cdSize = offset - cdStart;
    const count = central.length;
    const far64 = count >= U16 || cdStart >= U32 || cdSize >= U32;
    if (far64) {
      const z = Buffer.alloc(56); const at = offset;
      z.writeUInt32LE(0x06064b50, 0); z.writeBigUInt64LE(44n, 4); z.writeUInt16LE(45, 12); z.writeUInt16LE(45, 14);
      z.writeBigUInt64LE(BigInt(count), 24); z.writeBigUInt64LE(BigInt(count), 32);
      z.writeBigUInt64LE(BigInt(cdSize), 40); z.writeBigUInt64LE(BigInt(cdStart), 48);
      write(z);
      const loc = Buffer.alloc(20);
      loc.writeUInt32LE(0x07064b50, 0); loc.writeBigUInt64LE(BigInt(at), 8); loc.writeUInt32LE(1, 16);
      write(loc);
    }
    const end = Buffer.alloc(22);
    end.writeUInt32LE(0x06054b50, 0);
    end.writeUInt16LE(far64 ? U16 : count, 8); end.writeUInt16LE(far64 ? U16 : count, 10);
    end.writeUInt32LE(far64 ? U32 : cdSize, 12); end.writeUInt32LE(far64 ? U32 : cdStart, 16);
    write(end);
  } finally { fs.closeSync(fd); }
}

function writeZip(file, entries) { for (const _ of writing(file, entries)); } // eslint-disable-line no-unused-vars

// Same, but hands the main process back between files (every ~30 ms), so the
// app stays responsive while a big backup is written. onProgress(done, total).
async function writeZipAsync(file, entries, onProgress = () => {}) {
  let n = 0, last = Date.now();
  for (const whole of writing(file, entries)) {
    if (whole) n++;
    if (Date.now() - last > 30) { onProgress(n, entries.length); await new Promise((r) => setImmediate(r)); last = Date.now(); }
  }
  onProgress(entries.length, entries.length);
}

// ---------- reading ----------
const readAt = (fd, pos, len) => { const b = Buffer.alloc(len); let o = 0; while (o < len) { const n = fs.readSync(fd, b, o, len - o, pos + o); if (!n) break; o += n; } return b.subarray(0, o); };

// The table of contents: [{ name, size, crc, method, start }], where start is
// where the entry's bytes begin. Throws on anything it can't trust.
function listOpen(fd) {
  const size = fs.fstatSync(fd).size;
  const tail = readAt(fd, Math.max(0, size - 22 - 65535), Math.min(size, 22 + 65535));
  let e = -1;
  for (let i = tail.length - 22; i >= 0; i--) if (tail.readUInt32LE(i) === 0x06054b50) { e = i; break; }
  if (e < 0) throw new Error('That file isn\'t a zip, or it\'s damaged');
  const eocdAt = size - tail.length + e;
  let count = tail.readUInt16LE(e + 10), cdSize = tail.readUInt32LE(e + 12), cdStart = tail.readUInt32LE(e + 16);
  if (count === U16 || cdSize === U32 || cdStart === U32) {
    const loc = readAt(fd, eocdAt - 20, 20);
    if (loc.length < 20 || loc.readUInt32LE(0) !== 0x07064b50) throw new Error('The backup is damaged');
    const z = readAt(fd, Number(loc.readBigUInt64LE(8)), 56);
    if (z.readUInt32LE(0) !== 0x06064b50) throw new Error('The backup is damaged');
    count = Number(z.readBigUInt64LE(32)); cdSize = Number(z.readBigUInt64LE(40)); cdStart = Number(z.readBigUInt64LE(48));
  }
  const cd = readAt(fd, cdStart, cdSize);
  if (cd.length !== cdSize) throw new Error('The backup is damaged (it was cut short)');
  const out = []; let p = 0;
  for (let n = 0; n < count; n++) {
    if (p + 46 > cd.length || cd.readUInt32LE(p) !== 0x02014b50) throw new Error('The backup is damaged');
    const method = cd.readUInt16LE(p + 10), crc = cd.readUInt32LE(p + 16);
    let csize = cd.readUInt32LE(p + 20), usize = cd.readUInt32LE(p + 24);
    const nameLen = cd.readUInt16LE(p + 28), extraLen = cd.readUInt16LE(p + 30), commentLen = cd.readUInt16LE(p + 32);
    let local = cd.readUInt32LE(p + 42);
    const name = cd.toString('utf8', p + 46, p + 46 + nameLen);
    // ZIP64 extra: the 64-bit values for whichever fields are maxed out, in order
    for (let x = p + 46 + nameLen, xe = x + extraLen; x + 4 <= xe;) {
      const id = cd.readUInt16LE(x), len = cd.readUInt16LE(x + 2); let q = x + 4;
      if (id === 0x0001) {
        if (usize === U32) { usize = Number(cd.readBigUInt64LE(q)); q += 8; }
        if (csize === U32) { csize = Number(cd.readBigUInt64LE(q)); q += 8; }
        if (local === U32) { local = Number(cd.readBigUInt64LE(q)); q += 8; }
      }
      x += 4 + len;
    }
    p += 46 + nameLen + extraLen + commentLen;
    if (name.endsWith('/')) continue;
    const lh = readAt(fd, local, 30);
    if (lh.length < 30 || lh.readUInt32LE(0) !== 0x04034b50) throw new Error('The backup is damaged (' + name + ')');
    const start = local + 30 + lh.readUInt16LE(26) + lh.readUInt16LE(28);
    if (start + csize > size) throw new Error('The backup is damaged (it was cut short)');
    out.push({ name, size: usize, csize, crc, method, start });
  }
  return out;
}

function withFd(file, fn) { const fd = fs.openSync(file, 'r'); try { return fn(fd); } finally { fs.closeSync(fd); } }
const listZip = (file) => withFd(file, listOpen);

function checkMethod(e) { if (e.method !== 0) throw new Error('This zip is compressed. Pick a backup that Pandora made'); }

// One entry's bytes, checked.
function readEntry(fd, e) {
  checkMethod(e);
  const data = readAt(fd, e.start, e.size);
  if (data.length !== e.size || crc32(data) !== e.crc) throw new Error('The backup is damaged (' + e.name + ')');
  return data;
}

// Streams one entry through fn(chunk) in 4 MB pieces, checking it as it goes.
function eachChunk(fd, e, fn) {
  checkMethod(e);
  const CH = 4 * 1024 * 1024; let crc = 0;
  for (let at = 0; at < e.size; at += CH) {
    const b = readAt(fd, e.start + at, Math.min(CH, e.size - at));
    if (!b.length) throw new Error('The backup is damaged (' + e.name + ')');
    crc = crc32(b, crc); fn(b);
  }
  if (crc !== e.crc) throw new Error('The backup is damaged (' + e.name + ')');
}

// Checks every entry without keeping any of it (a 5 GB backup can be checked
// before anything on disk is touched). Hands back between entries.
async function verifyZip(file, entries, onProgress = () => {}) {
  const fd = fs.openSync(file, 'r');
  try {
    let last = Date.now();
    for (let k = 0; k < entries.length; k++) {
      eachChunk(fd, entries[k], () => {});
      if (Date.now() - last > 30) { onProgress(k, entries.length); await new Promise((r) => setImmediate(r)); last = Date.now(); }
    }
  } finally { fs.closeSync(fd); }
}

// Copies one entry out to dest, checked.
function extractEntry(fd, e, dest) {
  const out = fs.openSync(dest, 'w');
  try { eachChunk(fd, e, (b) => { let o = 0; while (o < b.length) o += fs.writeSync(out, b, o, b.length - o); }); } finally { fs.closeSync(out); }
}

// Everything in memory: for small zips and tests. Returns [{ name, data }].
function readZip(file) {
  return withFd(file, (fd) => listOpen(fd).map((e) => ({ name: e.name, data: readEntry(fd, e) })));
}

module.exports = { writeZip, writeZipAsync, readZip, listZip, readEntry, verifyZip, extractEntry, crc32, crc32js };
