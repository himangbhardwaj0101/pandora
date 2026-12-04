// Local colour analysis — no network, no AI. Works on a small raw BGRA bitmap
// (Electron's nativeImage.toBitmap()) and returns:
//   palette: up to 5 dominant hex colours, most common first
//   tone:    'light' | 'dark' (average brightness)
//   color:   one of COLOR_NAMES, the dominant colour family
const COLOR_NAMES = ['Black', 'White', 'Grey', 'Sand', 'Brown', 'Red', 'Orange', 'Yellow', 'Green', 'Teal', 'Blue', 'Navy', 'Purple', 'Pink'];

function hex(r, g, b) { return '#' + [r, g, b].map((v) => Math.round(v).toString(16).padStart(2, '0')).join('').toUpperCase(); }

function hsl(r, g, b) {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h;
  if (max === r) h = ((g - b) / d + (g < b ? 6 : 0));
  else if (max === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  return [h * 60, s, l];
}

function nameOf(r, g, b) {
  const [h, s, l] = hsl(r, g, b);
  if (l < 0.12) return 'Black';
  if (l > 0.93 && s < 0.5) return 'White';
  if (s < 0.14) return l < 0.25 ? 'Black' : l > 0.85 ? 'White' : 'Grey';
  if (h >= 20 && h < 50 && s < 0.7 && l > 0.6) return 'Sand';
  if (h >= 10 && h < 45 && l < 0.42) return 'Brown';
  if (h < 12 || h >= 345) return l > 0.7 ? 'Pink' : 'Red';
  if (h < 40) return 'Orange';
  if (h < 66) return 'Yellow';
  if (h < 160) return 'Green';
  if (h < 195) return 'Teal';
  if (h < 250) return l < 0.3 ? 'Navy' : 'Blue';
  if (h < 290) return 'Purple';
  return 'Pink';
}

function analyzeBitmap(buf, width, height) {
  const n = width * height;
  if (!buf || !n || buf.length < n * 4) return { palette: [], tone: null, color: null };
  const bins = new Map();
  let lum = 0, counted = 0;
  for (let p = 0; p < n; p++) {
    const o = p * 4;
    const b = buf[o], g = buf[o + 1], r = buf[o + 2], a = buf[o + 3];
    if (a < 128) continue;
    counted++;
    lum += 0.2126 * r + 0.7152 * g + 0.0722 * b;
    const key = ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4); // 4 bits per channel
    const e = bins.get(key);
    if (e) { e.n++; e.r += r; e.g += g; e.b += b; } else bins.set(key, { n: 1, r, g, b });
  }
  if (!counted) return { palette: [], tone: null, color: null };
  const sorted = [...bins.values()].map((e) => ({ n: e.n, r: e.r / e.n, g: e.g / e.n, b: e.b / e.n })).sort((a, b) => b.n - a.n);
  const picked = [];
  for (const c of sorted) {
    if (picked.length >= 5) break;
    if (picked.every((p) => Math.abs(p.r - c.r) + Math.abs(p.g - c.g) + Math.abs(p.b - c.b) > 90)) picked.push(c);
  }
  // Dominant family: weight every bin by its pixel count.
  const fam = new Map();
  for (const c of sorted) { const k = nameOf(c.r, c.g, c.b); fam.set(k, (fam.get(k) || 0) + c.n); }
  // Prefer a real colour over a neutral background when it covers a fair share.
  const ranked = [...fam.entries()].sort((a, b) => b[1] - a[1]);
  const neutral = new Set(['Black', 'White', 'Grey']);
  const colourful = ranked.find(([k, v]) => !neutral.has(k) && v >= counted * 0.18);
  return {
    palette: picked.map((c) => hex(c.r, c.g, c.b)),
    tone: lum / counted >= 140 ? 'light' : 'dark',
    color: (colourful || ranked[0])[0]
  };
}

module.exports = { analyzeBitmap, nameOf, COLOR_NAMES };
