// On-device text recognition for saved images (Tesseract, English, LSTM).
// Nothing leaves the PC: the language data ships with the app.
const path = require('path');

// Inside a packaged app the OCR worker has to run from app.asar.unpacked.
const unpacked = (p) => p.replace(/app\.asar(?=[\\/])/, 'app.asar.unpacked');

let workerP = null;
let cacheDir = require('os').tmpdir();
// Where the language file is unpacked to (a normal folder, outside app.asar).
function setCacheDir(dir) { cacheDir = dir; }

function getWorker() {
  if (!workerP) {
    const fs = require('fs');
    const { createWorker, OEM } = require('tesseract.js');
    const tjs = path.dirname(require.resolve('tesseract.js/package.json'));
    const src = path.join(path.dirname(require.resolve('@tesseract.js-data/eng/package.json')), '4.0.0_best_int', 'eng.traineddata.gz');
    // Copy the bundled data into a plain folder once; the worker reads it from
    // there (it can't read inside app.asar, and must not go online for it).
    fs.mkdirSync(cacheDir, { recursive: true });
    const dest = path.join(cacheDir, 'eng.traineddata');
    if (!fs.existsSync(dest) || fs.statSync(dest).size !== fs.statSync(src).size) fs.writeFileSync(dest, fs.readFileSync(src));
    workerP = createWorker('eng', OEM.LSTM_ONLY, {
      cachePath: cacheDir,
      cacheMethod: 'readOnly',
      workerPath: unpacked(path.join(tjs, 'src', 'worker-script', 'node', 'index.js')),
      errorHandler: () => {}
    }).catch((e) => { workerP = null; throw e; });
  }
  return workerP;
}

// Keep lines that look like real words; drop OCR noise from icons and photos.
function looksReal(l) {
  const toks = l.split(' ');
  const letters = (l.match(/[A-Za-z]/g) || []).length;
  const words = toks.filter((w) => /^[A-Za-z][A-Za-z'’.-]*[A-Za-z]$|^[A-Za-z]$|^\$?\d[\d,.]*%?$/.test(w.replace(/[.,:;!?)(]+$/g, '').replace(/^[("]+/, '')));
  const longest = Math.max(...toks.map((w) => (w.match(/[A-Za-z]/g) || []).length));
  // tokens like "(@D" or "(Q(B)": letters tangled up with symbols are icon edges, not words
  const tangled = toks.filter((w) => /[A-Za-z]/.test(w) && /[@#(){}[\]<>|\\=~^*]/.test(w.replace(/^\(|\)$/g, ''))).length;
  return letters >= 3 && longest >= 3 && words.length / toks.length >= 0.5 && letters / l.length >= 0.45 && tangled === 0;
}
function cleanText(raw) {
  const lines = String(raw || '').split(/\r?\n/).map((l) => l.replace(/\s+/g, ' ').trim()).filter(Boolean);
  return lines.filter(looksReal).join('\n').slice(0, 4000);
}

// How alike two lines are, 0 to 1, ignoring case, spaces and punctuation.
const keyOf = (l) => l.toLowerCase().replace(/[^a-z0-9]/g, '');
function similar(a, b) {
  if (!a || !b) return 0;
  if (a === b) return 1;
  if (Math.min(a.length, b.length) >= 6 && (a.includes(b) || b.includes(a))) return 0.95;
  const m = a.length, n = b.length; let prev = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    const cur = [i];
    for (let j = 1; j <= n; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return 1 - prev[n] / Math.max(m, n);
}

// Merges what each pass read: a line read twice, even slightly differently
// ("The star is your" / "Theistarisiyour"), is kept once, in its clearest reading.
function mergeLines(passes) {
  const out = []; // { text, conf, key }
  for (const lines of passes) {
    for (const { text, conf } of lines) {
      const line = String(text || '').replace(/\s+/g, ' ').trim();
      if (!line || !looksReal(line) || conf < 50) continue;
      const key = keyOf(line);
      const twin = out.find((o) => similar(o.key, key) >= 0.72);
      if (!twin) out.push({ text: line, conf, key });
      else if (conf > twin.conf + 4) Object.assign(twin, { text: line, conf, key });
    }
  }
  return out.map((o) => o.text).join('\n').slice(0, 4000);
}

// buffers: the image, plus (optionally) a colour-inverted copy so light text
// on dark buttons and banners is read too.
let reading = 0, rest = null;
const REST_MS = 60000; // the reader holds about 50 MB, so it leaves a minute after the last picture
async function readText(...buffers) {
  clearTimeout(rest); reading++;
  try { return await read(buffers); } finally {
    if (!--reading) { clearTimeout(rest); rest = setTimeout(stop, REST_MS); if (rest.unref) rest.unref(); }
  }
}
async function read(buffers) {
  const w = await getWorker();
  const passes = [];
  for (const b of buffers.filter(Boolean)) {
    const { data } = await w.recognize(b);
    const lines = data && Array.isArray(data.lines) && data.lines.length
      ? data.lines.map((l) => ({ text: l.text, conf: l.confidence }))
      : String((data && data.text) || '').split(/\r?\n/).map((text) => ({ text, conf: 70 }));
    passes.push(lines);
  }
  return mergeLines(passes);
}

async function stop() {
  clearTimeout(rest);
  const was = workerP; workerP = null; // a picture that arrives now starts a new one
  if (was) try { await (await was).terminate(); } catch {}
}

// Makes text readable whatever its colour: each pixel becomes "how different it
// is from its surroundings", so white text on a blue button turns into dark text
// on white, like everything else. Input and output are raw BGRA bitmaps.
function normalizeForText(bgra, width, height) {
  const n = width * height;
  const g = new Float32Array(n);
  for (let p = 0; p < n; p++) { const o = p * 4; g[p] = 0.0722 * bgra[o] + 0.7152 * bgra[o + 1] + 0.2126 * bgra[o + 2]; }
  // integral image for fast box means
  const W = width + 1;
  const I = new Float64Array(W * (height + 1));
  for (let y = 0; y < height; y++) {
    let row = 0;
    for (let x = 0; x < width; x++) { row += g[y * width + x]; I[(y + 1) * W + x + 1] = I[y * W + x + 1] + row; }
  }
  const r = Math.max(8, Math.round(width / 36));
  const out = Buffer.alloc(n * 4);
  for (let y = 0; y < height; y++) {
    const y0 = Math.max(0, y - r), y1 = Math.min(height, y + r + 1);
    for (let x = 0; x < width; x++) {
      const x0 = Math.max(0, x - r), x1 = Math.min(width, x + r + 1);
      const sum = I[y1 * W + x1] - I[y0 * W + x1] - I[y1 * W + x0] + I[y0 * W + x0];
      const mean = sum / ((x1 - x0) * (y1 - y0));
      const v = 255 - Math.min(255, Math.abs(g[y * width + x] - mean) * 2.2);
      const o = (y * width + x) * 4;
      out[o] = out[o + 1] = out[o + 2] = v; out[o + 3] = 255;
    }
  }
  return out;
}

module.exports = { readText, cleanText, mergeLines, normalizeForText, setCacheDir, stop };
