// A big library for the speed tests (test/perf): thousands of saves that look
// like a heavy real one after years of use.
//
//   const { buildBigLibrary } = require('./test/fixtures/big-library');
//   buildBigLibrary(dir, { count: 10000 });
//   // -> dir/Documents/Pandora/pandora.json + images (+ thumbs), dir/userData/settings.json
//
// What's in it: every picture shape (wide snips, tall full pages, squares,
// tiny icons), link cards with no picture, long and non-Latin titles, words
// read from most pictures (a few hundred characters each, like real OCR),
// comments, 60 collections (saves in 0 to 4 of them), a Trash a tenth the
// size of the library at every age, and `big` real-size pictures (4000 px+)
// so thumbnails and full views have real work to do. Deterministic: same
// seed, same library.
//
// Picture files are copied from a small pool so a 10,000-save library builds
// in seconds; every save still has its own file, like the real thing.
const fs = require('fs');
const path = require('path');
const { png } = require('./messy-library');

function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// [w, h] real sizes. The stored file keeps the ratio but is small (fast tests),
// except for the `big` ones, which are full size.
const SHAPES = [[1440, 900], [1920, 1080], [3200, 180], [2400, 240], [1440, 12800], [1080, 5400], [1080, 1350], [1000, 1000], [736, 1104], [640, 420], [16, 16], [128, 128], [2560, 1600], [390, 844], [1200, 630], [800, 2000]];
const COLOURS = ['Black', 'White', 'Blue', 'Purple', 'Pink', 'Red', 'Orange', 'Yellow', 'Green', 'Grey'];
const PALETTES = [['#1C2433', '#2A3447', '#335CFF'], ['#FFFFFF', '#F4F4F5', '#18181B'], ['#0B0B0F', '#16161D', '#7735FF'], ['#FFF4E8', '#FFFFFF', '#FF6A00'], ['#F1CBFF', '#FFFFFF', '#D44DFF'], ['#0E2A1F', '#123829', '#3DDC97']];
const SITES = ['pinterest.com', 'dribbble.com', 'behance.net', 'mobbin.com', 'figma.com', 'x.com', 'awwwards.com', null];
const WORDS = 'dashboard pricing onboarding checkout navigation card modal toast table chart grid hero footer sidebar empty state settings profile login signup search filter sort upload gallery typography serif grotesk display poster brand logo packaging label mark wordmark gradient glass motion spring easing icon illustration character landing page mobile app tablet desktop dark light'.split(' ');
const INTL = ['ダッシュボードのデザイン', 'Тёмная тема приложения', 'تصميم واجهة المستخدم', '设计灵感 — 移动应用', 'Ünïcödé çafé ménu', '🚀 launch page 🎉 confetti', 'עיצוב מוצר', 'हिंदी टाइपोग्राफी'];

function buildBigLibrary(dir, { count = 1000, trash = Math.round(count / 10), collections = 60, big = 20, thumbs = true, now = Date.now(), seed = 7 } = {}) {
  const r = rng(seed);
  const pick = (a) => a[Math.floor(r() * a.length)];
  const docs = path.join(dir, 'Documents'), userData = path.join(dir, 'userData');
  const root = path.join(docs, 'Pandora'), images = path.join(root, 'images'), thumbDir = path.join(images, 'thumbs');
  fs.mkdirSync(thumbDir, { recursive: true });
  fs.mkdirSync(userData, { recursive: true });

  // the picture pool: one small file per shape × palette, and its thumbnail
  const pool = [];
  SHAPES.forEach(([w, h], s) => PALETTES.forEach((p, k) => {
    const sc = Math.min(1, 240 / Math.max(w, h));
    const fw = Math.max(4, Math.round(w * sc)), fh = Math.max(4, Math.round(h * sc));
    const file = path.join(dir, `.pool-${s}-${k}.png`);
    fs.writeFileSync(file, png(fw, fh, ...p, h > w * 3 ? 20 : 0));
    pool.push({ w, h, file, palette: p, tone: k === 1 || k === 3 || k === 4 ? 'light' : 'dark' });
  }));
  const bigFile = path.join(dir, '.pool-big.png');
  if (big) fs.writeFileSync(bigFile, png(4000, 3000, '#0B0B0F', '#16161D', '#7735FF', 40));

  const colls = Array.from({ length: collections }, (_, k) => (k % 9 === 4 ? `${pick(WORDS)} ${pick(WORDS)} refs for the big redesign`.slice(0, 40) : k % 11 === 7 ? pick(INTL).slice(0, 24) + ' ' + k : `${pick(WORDS)[0].toUpperCase()}${pick(WORDS).slice(1)} ${k}`));
  const uniq = [...new Set(colls)];
  const sentence = (n) => Array.from({ length: n }, () => pick(WORDS)).join(' ');
  const iso = (ms) => new Date(now + ms).toISOString();

  const make = (k, prefix) => {
    const id = prefix + String(k).padStart(6, '0');
    const link = r() < 0.08; // link card with no picture
    const isBig = !link && k < big;
    const p = pick(pool);
    const site = pick(SITES);
    const roll = r();
    const title = roll < 0.05 ? pick(INTL) : roll < 0.1 ? sentence(40).slice(0, 200) : roll < 0.12 ? 'x'.repeat(200) : `${sentence(2 + Math.floor(r() * 5))}`;
    let image = null, thumb = null;
    if (!link) {
      image = id + '.png';
      fs.copyFileSync(isBig ? bigFile : p.file, path.join(images, image));
      if (thumbs) { thumb = id + '.jpg'; fs.copyFileSync(isBig ? p.file : p.file, path.join(thumbDir, thumb)); }
    }
    const nc = r() < 0.15 ? 0 : 1 + Math.floor(r() * r() * 4);
    const cs = [...new Set(Array.from({ length: nc }, () => pick(uniq)))];
    return {
      id, kind: link ? 'link' : site ? 'link' : 'image', url: site ? `https://${site}/pin/${id}/` : null, site, title,
      comments: r() < 0.1 ? [{ text: sentence(12), at: iso(-k * 3e5) }] : [],
      collections: cs, image, thumb,
      width: link ? null : isBig ? 4000 : p.w, height: link ? null : isBig ? 3000 : p.h,
      palette: link ? [] : p.palette, tone: link ? null : p.tone, color: link ? null : pick(COLOURS),
      text: link ? null : r() < 0.85 ? sentence(20 + Math.floor(r() * 180)) : '',
      isVideo: false, video: null,
      createdAt: iso(-k * 3e5 - 60000)
    };
  };
  const items = Array.from({ length: count }, (_, k) => make(k, 's'));
  const gone = Array.from({ length: trash }, (_, k) => ({ ...make(k, 't'), deletedAt: iso(-(k % 30) * 864e5 - 3600e3) }));
  const data = { version: 2, collections: uniq, widgetHidden: [], items, trash: gone, lastCollection: uniq[0] };
  fs.writeFileSync(path.join(root, 'pandora.json'), JSON.stringify(data, null, 2));
  fs.writeFileSync(path.join(userData, 'settings.json'), JSON.stringify({ welcomed: true, setupDone: true, tourDone: true, hadLibrary: true, theme: 'default', trashDays: 30, autoUpdate: true, textVersion: 2, galleryBounds: null, galleryMaximized: false }, null, 2));
  for (const f of fs.readdirSync(dir)) if (f.startsWith('.pool-')) fs.unlinkSync(path.join(dir, f));
  return { home: dir, docs, userData, root, data };
}

module.exports = { buildBigLibrary };

if (require.main === module) {
  const out = path.resolve(process.argv[2] || 'big-home');
  const t = Date.now();
  const r = buildBigLibrary(out, { count: Number(process.argv[3]) || 1000 });
  console.log(`${r.data.items.length} saves, ${r.data.trash.length} in Trash, ${r.data.collections.length} collections -> ${r.root} (${Date.now() - t} ms)`);
}
