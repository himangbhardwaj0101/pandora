// Where things go on a board: the size something starts at, the order it is read in, and Tidy.
// Shared by main (Tidy, Open as board), the windows (dropping something in) and later the MCP, so they all agree.
const N = require('./notes');

const LONG = 480, GAP = 16, FRAME_GAP = 80, FRAME_PAD = 32;
/** A screenshot this much taller than wide starts folded to one screen's height. */
const TALL = 3, FOLDED = { w: 320, h: 640 };

/** What a save is on a board: picture, video, sound, link, colour or note. */
function cardOf(it) {
  if (it.media === 'video' || it.media === 'sound') return it.media;
  if (it.kind === 'image') return 'picture';
  if (it.kind === 'link') return 'link';
  if (it.masked) return 'note';
  const blocks = N.toBlocks(it.text || '', { kind: it.noteKind });
  return blocks.filter(N.isFull).length === 1 && N.kindsOf(blocks).label === 'colour' ? 'colour' : 'note';
}
const coloursIn = (it) => N.toBlocks(it.text || '', { kind: it.noteKind }).flatMap((b) => (b.kind === 'colour' ? b.cols : []));
const isTall = (it) => !!(it.width && it.height && it.height / it.width > TALL);

/** How big it is when it lands. A note's height is a guess here; the window knows the real one. */
function firstSize(it) {
  const card = cardOf(it);
  if (card === 'sound') return { w: 280, h: 64 };
  if (card === 'link') return { w: 320, h: 96 };
  if (card === 'colour') return { w: Math.min(4, Math.max(1, coloursIn(it).length)) * 120, h: 120 };
  if (card === 'note') return { w: 320, h: Math.max(96, Math.min(420, 76 + 20 * Math.ceil((it.text || '').length / 42))) };
  const w = it.width || 480, h = it.height || 320;
  if (card === 'picture' && isTall(it)) return { ...FOLDED };
  const k = Math.min(1, LONG / Math.max(w, h));
  return { w: Math.max(40, Math.round(w * k)), h: Math.max(40, Math.round(h * k)) };
}

/** Rows from the top, each from the left. Things that stand about as high as each other are in one row. */
function readingOrder(boxes) {
  const left = [...boxes].sort((a, b) => a.y - b.y || a.x - b.x), out = [];
  while (left.length) {
    const first = left[0], line = first.y + first.h / 2, row = left.filter((b) => b.y <= line);
    out.push(...row.sort((a, b) => a.x - b.x || a.y - b.y));
    for (const b of row) left.splice(left.indexOf(b), 1);
  }
  return out;
}

/** Even rows, as wide as `width`, every shape kept. The last row is not stretched. */
function tidy(items, width, rowHeight = 240, gap = GAP) {
  const out = []; let row = [], y = 0;
  const shape = (l) => l.reduce((n, b) => n + b.w / b.h, 0);
  const place = (last) => {
    const fit = (width - gap * (row.length - 1)) / shape(row), h = last ? Math.min(rowHeight, fit) : fit;
    let x = 0;
    for (const b of row) { const w = h * (b.w / b.h); out.push({ ...b, x, y, w, h }); x += w + gap; }
    y += h + gap; row = [];
  };
  for (const b of items) { row.push(b); if (shape(row) * rowHeight + gap * (row.length - 1) >= width) place(false); }
  if (row.length) place(true);
  return out;
}
/** The same rows for things that keep their size. */
function flow(items, width, gap = GAP) {
  const out = []; let x = 0, y = 0, high = 0;
  for (const b of items) {
    if (x && x + b.w > width) { x = 0; y += high + gap; high = 0; }
    out.push({ ...b, x, y }); x += b.w + gap; high = Math.max(high, b.h);
  }
  return out;
}
const around = (l) => { const x = Math.min(...l.map((b) => b.x)), y = Math.min(...l.map((b) => b.y)); return { x, y, w: Math.max(...l.map((b) => b.x + b.w)) - x, h: Math.max(...l.map((b) => b.y + b.h)) - y }; };

/** hue and lightness of "#rrggbb"; greys come last, from dark to light */
function hueKey(hex) {
  const m = /^#?([0-9a-f]{6})/i.exec(hex || ''); if (!m) return [361, 2];
  const n = parseInt(m[1], 16), r = (n >> 16) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255, top = Math.max(r, g, b), low = Math.min(r, g, b), d = top - low, l = (top + low) / 2;
  if (d < 0.08) return [360, l];
  const h = top === r ? ((g - b) / d + 6) % 6 : top === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [Math.floor(h * 2), l]; // in steps of 30 degrees, so lightness counts inside one
}
const byHue = (a, b) => { const x = hueKey(a.hex), y = hueKey(b.hex); return x[0] - y[0] || x[1] - y[1]; };

/** One group: pictures and videos in rows, the rest underneath at the size it has. Boxes carry `card` and `hex`. */
function tidyGroup(boxes, { width, by = 'order' } = {}) {
  const order = by === 'colour' ? [...boxes].sort(byHue) : readingOrder(boxes), seen = (b) => b.card === 'picture' || b.card === 'video';
  const area = boxes.reduce((n, b) => n + (seen(b) ? 240 * 240 * (b.w / b.h) : b.w * b.h), 0), wide = width || Math.max(960, Math.round(Math.sqrt(area * 1.9)));
  const rows = tidy(order.filter((b) => seen(b) && b.h > 0), wide), rest = flow(order.filter((b) => !seen(b) || !(b.h > 0)), wide);
  const down = rows.length ? around(rows).h + GAP * 2 : 0;
  return [...rows, ...rest.map((b) => ({ ...b, y: b.y + down }))];
}

/**
 * A whole board, or a part of it. rows: everything on it; ids: only these. Gives back the boxes that change.
 * Frames are tidied inside and stand beside each other; what is in no frame goes underneath.
 */
function tidyBoard(rows, { ids = null, frame = null, by = 'order' } = {}) {
  const real = rows.filter((r) => r.type !== 'arrow'), at = (b, x, y) => ({ ...b, x: b.x + x, y: b.y + y });
  const inside = (f) => {
    const kids = real.filter((r) => r.frame_id === f.id); if (!kids.length) return { f, kids };
    const done = tidyGroup(kids, { width: f.w - FRAME_PAD * 2, by });
    return { f: { ...f, h: Math.max(200, around(done).h + FRAME_PAD * 2) }, kids: done.map((b) => at(b, f.x + FRAME_PAD, f.y + FRAME_PAD)) };
  };
  if (frame) { const f = real.find((r) => r.id === frame); if (!f) return []; const r = inside(f); return [r.f, ...r.kids]; }
  if (ids) { const some = real.filter((r) => ids.includes(r.id) && r.type !== 'frame'); if (!some.length) return []; const o = around(some); return tidyGroup(some, { width: some.length > 2 ? Math.max(o.w, 480) : undefined, by }).map((b) => at(b, o.x, o.y)); }
  const frames = readingOrder(real.filter((r) => r.type === 'frame')), loose = real.filter((r) => r.type !== 'frame' && !r.frame_id), out = [];
  const start = real.length ? around(real) : { x: 0, y: 0 }; let down = 0;
  if (frames.length) {
    const made = frames.map(inside), put = flow(made.map((m) => ({ ...m.f })), Math.max(2400, ...made.map((m) => m.f.w)), FRAME_GAP);
    put.forEach((f, k) => { const m = made[k], x = start.x + f.x, y = start.y + f.y; out.push({ ...f, x, y }, ...m.kids.map((b) => at(b, x - m.f.x, y - m.f.y))); });
    down = around(out).h + FRAME_GAP;
  }
  if (loose.length) out.push(...tidyGroup(loose, { by }).map((b) => at(b, start.x, start.y + down)));
  return out;
}

module.exports = { cardOf, coloursIn, isTall, firstSize, readingOrder, tidy, tidyGroup, tidyBoard, around, TALL, GAP, FRAME_PAD, FRAME_GAP };
