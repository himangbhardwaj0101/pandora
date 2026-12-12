// A messy library that looks like a real one after months of use, for the
// visual and layout tests (test/visual) and anyone else who needs one.
//
//   const { buildMessyLibrary } = require('./test/fixtures/messy-library');
//   const home = buildMessyLibrary(dir, { theme: 'magma' });
//   // -> dir/Documents/Pandora/pandora.json + images, dir/userData/settings.json
//
// What's in it: 36 saves (very wide snips, very tall full-page grabs, link
// cards with no picture, saves still "Analysing…", long and unbroken titles,
// non-Latin titles, a 16 px icon, a save in 8 collections), 15 collections
// (some empty, one at the 40-character cap), and a Trash with 18 saves at
// every age. Everything is deterministic: same files, same order, every run.
// Dates are relative to now, so "2 days ago" stays "2 days ago".
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

// ---- a tiny PNG writer (RGB, no dependencies) ----
const CRC = (() => { const t = new Int32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c; } return t; })();
function crc32(buf) { let c = -1; for (const b of buf) c = CRC[(c ^ b) & 255] ^ (c >>> 8); return (c ^ -1) >>> 0; }
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]); const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
const hex = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
// A flat "screenshot": background, a panel, a bar and a dot, so pictures read as UI at a glance.
function png(w, h, bg, fg, ac, stripes = 0) {
  const [B, F, A] = [hex(bg), hex(fg), hex(ac)];
  const raw = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) {
    raw[y * (w * 3 + 1)] = 0;
    for (let x = 0; x < w; x++) {
      let c = B;
      if (x > w * 0.08 && x < w * 0.92 && y > h * 0.1 && y < h * 0.9) c = F;
      if (x > w * 0.14 && x < w * 0.46 && y > h * 0.18 && y < h * 0.26) c = A;
      if ((x - w * 0.7) ** 2 + (y - h * 0.6) ** 2 < (Math.min(w, h) * 0.14) ** 2) c = A;
      if (stripes && Math.floor(y / (h / stripes)) % 2 && x > w * 0.14 && x < w * 0.86 && y % Math.max(2, Math.round(h / stripes)) < 3) c = A;
      const o = y * (w * 3 + 1) + 1 + x * 3; raw[o] = c[0]; raw[o + 1] = c[1]; raw[o + 2] = c[2];
    }
  }
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 2;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}
// Stored pictures are small (fast tests), but keep the real aspect ratio; width/height in the JSON are the real sizes.
function fileSize(w, h, max = 480) { const k = Math.min(1, max / Math.max(w, h)); return [Math.max(4, Math.round(w * k)), Math.max(4, Math.round(h * k))]; }

const LONG_COLL = 'Interfaces I want to steal for the redes'; // 40 characters, the cap in lib/library.js
const COLLECTIONS = ['Dashboards I love', 'Pricing pages', 'Type crushes', 'Onboarding flows', 'Grocery app refs', 'Landing pages', 'Mobile', 'Navigation',
  LONG_COLL, 'Colour', 'Motion refs', 'Icons', 'Empty states', 'Someday', 'Client: Acme'];
const EMPTY = ['Empty states', 'Someday', 'Client: Acme'];

const H = 36e5, D = 864e5;
// [title, kind, url, collections, w, h, bg, fg, ac, colour, tone, extra]
const SAVES = [
  ['Fintech dashboard — dark mode', 'link', 'https://www.pinterest.com/pin/1001/', ['Dashboards I love'], 720, 512, '#1C2433', '#2A3447', '#335CFF', 'Blue', 'dark', { comments: [{ text: 'Use this card spacing for the metrics row.', at: -2 * D }] }],
  ['Prompt for hero illustrations', 'note', null, ['Dashboards I love'], 0, 0, null, null, null, null, null, { text: 'Prompt for hero illustrations\nSoft clay 3D, warm studio light, one object per scene, lots of empty space on the left for the headline. Avoid gradients that band. Keep the palette to three colours plus white.\n\nTry: a jar with its lid floating just above it.' }],
  ['Navbar snip', 'image', null, ['Navigation'], 3200, 180, '#FFFFFF', '#F4F4F5', '#18181B', 'White', 'light'],
  ['Full landing page, scrolled to the very bottom', 'image', null, ['Landing pages'], 1440, 12800, '#0B0B0F', '#16161D', '#7735FF', 'Black', 'dark', { stripes: 60 }],
  ['Studio wifi', 'note', null, [], 0, 0, null, null, null, null, null, { text: 'Studio wifi\nNetwork: Forge-5G\nwifi password: hephaestus-1984\nAsk Sam for the guest one.', masked: true }],
  ['Pricing table snippet', 'image', null, ['Pricing pages'], 640, 420, '#232323', '#FFFFFF', '#335CFF', 'White', 'light', { text: 'Start free trial\nPro plan\nper month' }],
  ['https://www.figma.com/community/file/1234567890123456789/the-very-long-community-file-name-that-nobody-trimmed', 'link', 'https://www.figma.com/community/file/1234567890123456789/the-very-long-community-file-name-that-nobody-trimmed', [], 0, 0],
  ['Dashboard with an API key showing', 'image', null, ['Dashboards I love'], 1280, 800, '#0B1220', '#172033', '#22C55E', 'Black', 'dark', { text: 'Settings\nAPI keys\napi_key: sk-live-4f9a8b7c6d5e4f3a2b1c0d9e8f7a\nRevoke' }],
  ['Grotesk specimen poster', 'image', null, ['Type crushes'], 540, 675, '#F2E14C', '#171717', '#F2E14C', 'Yellow', 'light'],
  ['Mobile checkout, whole scroll', 'image', null, ['Mobile', 'Grocery app refs'], 390, 8400, '#F7F7F2', '#FFFFFF', '#1FC16B', 'White', 'light', { stripes: 40 }],
  ['Analysing a fresh grab', 'image', null, ['Dashboards I love'], 1600, 1000, '#101828', '#1D2939', '#F79009', 'Blue', 'dark', { text: null }],
  ['Coffee roaster identity', 'link', 'https://www.behance.net/gallery/2001/coffee', [], 800, 600, '#E8C9A0', '#F7F1E8', '#335CFF', 'Brown', 'light'],
  ['Supercalifragilisticexpialidocious-design-system-tokens-v2-final-FINAL-reallyfinal.png', 'image', null, ['Colour'], 1200, 800, '#FDF2FA', '#FFFFFF', '#DD2590', 'Pink', 'light'],
  ['Risograph shapes study', 'link', 'https://www.pinterest.com/pin/1002/', [], 600, 750, '#D8D2F0', '#D8D2F0', '#FF6B2C', 'Purple', 'light'],
  ['A whole sentence of a title, the kind you get when a page has no proper title and Pandora keeps the first line of text it found on the page instead', 'link', 'https://medium.com/@someone/a-whole-sentence-of-a-title-9f8e7d6c5b4a', ['Landing pages'], 1200, 630, '#FFFFFF', '#F2F4F7', '#101828', 'White', 'light'],
  ['Footer links strip', 'image', null, ['Navigation', 'Landing pages'], 2400, 140, '#0A0A0A', '#141414', '#A3A3A3', 'Black', 'dark'],
  ['Grocery checkout flow', 'link', 'https://dribbble.com/shots/3003-grocery', ['Grocery app refs'], 600, 800, '#C9D6C2', '#FFFFFF', '#1FC16B', 'Green', 'light'],
  ['Analysing… still', 'image', null, [], 900, 1600, '#0C111D', '#161B26', '#2E90FA', 'Black', 'dark', { text: null }],
  ['日本語のタイトル — 和文タイポグラフィの見本', 'link', 'https://note.com/abc/n/n123', ['Type crushes'], 800, 800, '#FFFBF0', '#FFFFFF', '#B42318', 'White', 'light'],
  ['Favicon', 'image', null, ['Icons'], 16, 16, '#7735FF', '#D44DFF', '#F1CBFF', 'Purple', 'dark'],
  ['Fitness app onboarding', 'link', 'https://www.pinterest.com/pin/1003/', ['Onboarding flows', 'Mobile'], 600, 820, '#FF6B2C', '#FFFFFF', '#171717', 'Orange', 'light'],
  ['Saved everywhere', 'image', null, ['Dashboards I love', 'Pricing pages', 'Type crushes', 'Onboarding flows', 'Landing pages', 'Mobile', 'Navigation', LONG_COLL], 1000, 700, '#ECFDF3', '#FFFFFF', '#079455', 'Green', 'light'],
  ['Studio landing page', 'image', null, ['Dashboards I love', 'Pricing pages'], 900, 600, '#EDEDED', '#FFFFFF', '#171717', 'White', 'light'],
  ['x.com/i/status/4004', 'link', 'https://x.com/i/status/4004', [], 0, 0],
  ['Neon gig poster', 'link', 'https://x.com/i/status/4005', [], 600, 800, '#120B1F', '#120B1F', '#FF4FA3', 'Pink', 'dark'],
  ['Wide hero banner', 'image', null, [LONG_COLL], 2560, 720, '#1E1B4B', '#312E81', '#A5B4FC', 'Purple', 'dark'],
  ['Ceramic bottle render', 'link', 'https://www.pinterest.com/pin/1004/', [], 900, 600, '#1E2B45', '#1E2B45', '#97BAFF', 'Blue', 'dark'],
  ['Untitled', 'image', null, [], 1280, 720, '#F5F5F4', '#FFFFFF', '#78716C', 'White', 'light'],
  ['Settings page — every toggle', 'image', null, ['Dashboards I love'], 1440, 5200, '#FFFFFF', '#FAFAFA', '#2563EB', 'White', 'light', { stripes: 30 }],
  ['Icon grid', 'image', null, ['Icons'], 1024, 1024, '#18181B', '#27272A', '#FACC15', 'Black', 'dark'],
  ['Article on spacing (no preview)', 'link', 'https://spacing.example.org/blog/2026/11/why-8px-grids-still-win', ['Landing pages'], 0, 0],
  ['Onboarding step 3 of 7', 'image', null, ['Onboarding flows'], 1170, 2532, '#FEF3F2', '#FFFFFF', '#D92D20', 'Red', 'light'],
  ['Motion study — springs', 'link', 'https://www.youtube.com/watch?v=dQw4w9WgXcQ', ['Motion refs'], 1280, 720, '#000000', '#111111', '#FF0000', 'Black', 'dark'],
  ['Analysing the third one', 'image', null, ['Mobile'], 1179, 2556, '#F0F9FF', '#FFFFFF', '#0BA5EC', 'White', 'light', { text: null }],
  ['Colour palette, warm', 'image', null, ['Colour'], 1600, 400, '#FFF6ED', '#FFEAD5', '#EC4A0A', 'Orange', 'light'],
  ['Tab bar', 'image', null, ['Mobile', 'Navigation'], 1170, 250, '#FFFFFF', '#FFFFFF', '#6941C6', 'White', 'light'],
  ['Brutalist portfolio', 'link', 'https://www.awwwards.com/sites/brutalist-portfolio', [], 1440, 900, '#E4E4E7', '#FAFAFA', '#09090B', 'Gray', 'light'],
  ['قائمة الأسعار — Arabic pricing page', 'image', null, ['Pricing pages'], 1200, 900, '#F8FAFC', '#FFFFFF', '#0F766E', 'White', 'light'],
  ['Empty state illustration', 'image', null, [], 800, 600, '#FAFAF9', '#F5F5F4', '#A8A29E', 'White', 'light'],
];

function buildMessyLibrary(dir, { theme = 'default', setupDone = true, tourDone = true, libraryMissing = false, empty = false, now = Date.now() } = {}) {
  const docs = path.join(dir, 'Documents'), userData = path.join(dir, 'userData');
  const root = path.join(docs, 'Pandora'), images = path.join(root, 'images');
  fs.mkdirSync(path.join(images, 'thumbs'), { recursive: true });
  fs.mkdirSync(userData, { recursive: true });
  const iso = (ms) => new Date(now + ms).toISOString();
  const item = (s, k, id) => {
    const [title, kind, url, collections, w, h, bg, fg, ac, color = null, tone = null, extra = {}] = s;
    let image = null;
    if (w && h) { const [fw, fh] = fileSize(w, h); image = id + '.png'; fs.writeFileSync(path.join(images, image), png(fw, fh, bg, fg, ac, extra.stripes ? Math.round(extra.stripes * fh / 600) : 0)); }
    const host = url ? new URL(url).hostname.replace(/^www\./, '') : null;
    return {
      id, kind, url, site: host, title, collections,
      comments: (extra.comments || []).map((c) => ({ text: c.text, at: iso(c.at) })),
      image, thumb: null, width: w || null, height: h || null,
      palette: bg ? [bg, fg, ac] : [], tone, color,
      text: 'text' in extra ? extra.text : '',
      ...('masked' in extra ? { masked: extra.masked } : {}),
      createdAt: iso(-k * 7 * H - 5 * 60 * 1000),
    };
  };
  const items = empty ? [] : SAVES.map((s, k) => item(s, k, 'save' + String(k).padStart(2, '0')));
  // Trash: 18 saves, deleted from minutes ago to the last day before they go for good.
  const ages = [0.01, 0.2, 1, 2, 3, 5, 7, 9, 12, 14, 17, 20, 22, 25, 27, 28, 29, 29.9];
  const trash = empty ? [] : ages.map((a, k) => ({ ...item(SAVES[(k * 7 + 3) % SAVES.length], k, 'gone' + String(k).padStart(2, '0')), deletedAt: iso(-a * D) }));
  const data = { version: 2, collections: COLLECTIONS, widgetHidden: ['Someday'], items, trash, lastCollection: 'Pricing pages' };
  if (!libraryMissing) fs.writeFileSync(path.join(root, 'pandora.json'), JSON.stringify(data, null, 2));
  else fs.rmSync(root, { recursive: true, force: true });
  const settings = { welcomed: setupDone, setupDone, tourDone, hadLibrary: true, theme, trashDays: 30, autoUpdate: true, galleryBounds: null, galleryMaximized: false };
  if (libraryMissing) settings.libraryPath = root;
  if (!setupDone) { settings.hadLibrary = false; }
  fs.writeFileSync(path.join(userData, 'settings.json'), JSON.stringify(settings, null, 2));
  return { home: dir, docs, userData, root, data };
}

module.exports = { buildMessyLibrary, png, COLLECTIONS, EMPTY, SAVES, LONG_COLL };

if (require.main === module) {
  const out = path.resolve(process.argv[2] || 'messy-home');
  const r = buildMessyLibrary(out, { theme: process.argv[3] || 'default' });
  console.log(`${r.data.items.length} saves, ${r.data.trash.length} in Trash, ${r.data.collections.length} collections -> ${r.root}`);
}
