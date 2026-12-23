// Videos and sounds kept as saves of their own.
//
// The file itself goes into the library's images folder and is named in the save's
// `video` field, for a sound too: that is the field 1.3 already plays from, backs up and
// deletes with the save, so a library with these in it still opens there and loses nothing.
// The save stays kind 'image' for the same reason; `media` says what it really is.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { Readable } = require('stream');

const MB = 1024 * 1024;
// Big enough for a screen recording or a long voice memo, small enough for a library that syncs with OneDrive.
const LIMIT = { video: 200 * MB, sound: 100 * MB };
const TYPES = {
  mp4: ['video', 'video/mp4'], m4v: ['video', 'video/mp4'], mov: ['video', 'video/mp4'], webm: ['video', 'video/webm'],
  mp3: ['sound', 'audio/mpeg'], wav: ['sound', 'audio/wav'], m4a: ['sound', 'audio/mp4'], aac: ['sound', 'audio/aac'],
  ogg: ['sound', 'audio/ogg'], oga: ['sound', 'audio/ogg'], opus: ['sound', 'audio/ogg'], flac: ['sound', 'audio/flac']
};
const extOf = (file) => path.extname(String(file || '')).slice(1).toLowerCase();
/** 'video', 'sound' or null, by the file's name. */
const mediaOf = (file) => (TYPES[extOf(file)] || [null])[0];
const mimeOf = (file) => (TYPES[extOf(file)] || [null, 'application/octet-stream'])[1];

/** What stops this file from being kept, in words for the person, or null. */
function refuse(name, bytes) {
  const kind = mediaOf(name);
  if (!kind) return 'Pandora keeps pictures, videos, sounds, links and text';
  if (!bytes) return 'That file is empty';
  if (bytes > LIMIT[kind]) return `That ${kind} is ${Math.ceil(bytes / MB)} MB. Pandora keeps ${kind}s up to ${LIMIT[kind] / MB} MB`;
  return null;
}

/** The file's sha1, read in pieces. */
function hashFile(file) {
  return new Promise((resolve, reject) => {
    const h = crypto.createHash('sha1');
    fs.createReadStream(file, { highWaterMark: MB }).on('data', (b) => h.update(b)).on('error', reject).on('end', () => resolve(h.digest('hex')));
  });
}

/** What was read from the file by the window that opened it, held to sensible values. */
function clean(d) {
  const num = (v, max) => (Number.isFinite(v) && v > 0 ? Math.min(v, max) : null);
  const out = { width: num(d.width, 20000), height: num(d.height, 20000), length: num(d.length, 360000) };
  if (Array.isArray(d.wave) && d.wave.length) out.wave = d.wave.slice(0, 200).map((v) => Math.max(0, Math.min(99, Math.round(Number(v) || 0))));
  if (d.cant) out.cant = true;
  return out;
}

/** "bytes=0-99" of a file `size` long as [first, last]; null: all of it; false: not in the file. */
function rangeOf(header, size) {
  const m = /^bytes=(\d*)-(\d*)$/.exec(String(header || '').trim());
  if (!m || (!m[1] && !m[2])) return null;
  const first = m[1] ? Number(m[1]) : Math.max(0, size - Number(m[2])), last = m[1] && m[2] ? Math.min(Number(m[2]), size - 1) : size - 1;
  return first > last || first >= size ? false : [first, last];
}

/** Answers for a video or sound a piece at a time, so moving through a long one never reads all of it. */
function serve(file, header) {
  let size; try { size = fs.statSync(file).size; } catch { return new Response(null, { status: 404 }); }
  const headers = { 'Content-Type': mimeOf(file), 'Accept-Ranges': 'bytes', 'Access-Control-Allow-Origin': '*' };
  const r = rangeOf(header, size);
  if (r === false) return new Response(null, { status: 416, headers: { ...headers, 'Content-Range': `bytes */${size}` } });
  const [start, end] = r || [0, size - 1];
  headers['Content-Length'] = String(end - start + 1);
  if (r) headers['Content-Range'] = `bytes ${start}-${end}/${size}`;
  return new Response(Readable.toWeb(fs.createReadStream(file, { start, end, highWaterMark: 256 * 1024 })), { status: r ? 206 : 200, headers });
}

module.exports = { LIMIT, mediaOf, mimeOf, extOf, refuse, hashFile, clean, rangeOf, serve };
