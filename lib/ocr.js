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
function cleanText(raw) {
  const lines = String(raw || '').split(/\r?\n/).map((l) => l.replace(/\s+/g, ' ').trim()).filter(Boolean);
  const good = lines.filter((l) => {
    const letters = (l.match(/[A-Za-z]/g) || []).length;
    const words = l.split(' ').filter((w) => /^[A-Za-z][A-Za-z'’.-]*[A-Za-z]$|^[A-Za-z]$|^\$?\d[\d,.]*%?$/.test(w.replace(/[.,:;!?)(]+$/g, '').replace(/^[("]+/, '')));
    const longest = Math.max(...l.split(' ').map((w) => (w.match(/[A-Za-z]/g) || []).length));
    return letters >= 3 && longest >= 3 && words.length / l.split(' ').length >= 0.5 && letters / l.length >= 0.45;
  });
  return good.join('\n').slice(0, 4000);
}

// buffers: the image, plus (optionally) a colour-inverted copy so light text
// on dark buttons and banners is read too. Lines are merged without repeats.
async function readText(...buffers) {
  const w = await getWorker();
  const seen = new Set(); const out = [];
  for (const b of buffers.filter(Boolean)) {
    const { data } = await w.recognize(b);
    for (const line of cleanText(data && data.text).split('\n')) {
      const k = line.toLowerCase().replace(/[^a-z0-9]/g, '');
      if (line && k && !seen.has(k)) { seen.add(k); out.push(line); }
    }
  }
  return out.join('\n').slice(0, 4000);
}

async function stop() {
  if (!workerP) return;
  try { (await workerP).terminate(); } catch {}
  workerP = null;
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

module.exports = { readText, cleanText, normalizeForText, setCacheDir, stop };
