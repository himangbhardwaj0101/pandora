// Boards the way an AI app works with them: in groups with a title instead of places and sizes. Methods of Library.
// Each is one change, so it has one undo step. What an app may see or do is decided before these are called (lib/access.js).
const { Boards } = require('./boards');
const { around, cardOf, firstSize, readingOrder, tidyGroup, FRAME_PAD, FRAME_GAP } = require('./tidy');

const same = (a, b) => String(a || '').trim().toLowerCase() === String(b || '').trim().toLowerCase();
const nameOf = (f) => (f.extra && f.extra.name) || 'Frame';
const uniq = (l) => [...new Set(l || [])];
/** As wide as looks right for what is in it. */
const wideFor = (l) => Math.round(Math.min(1600, Math.max(480, Math.sqrt(l.reduce((n, b) => n + b.w * b.h, 0) * 1.9))));

/** In a row in the order given, so that Tidy reads them in that order. */
function laid(lib, saveIds) {
  return uniq(saveIds).map((id) => lib._find(id)).filter(Boolean).map((it, k) => ({ id: it.id, type: 'save', save_id: it.id, card: cardOf(it), hex: it.color || (it.palette || [])[0], x: k * 2000, y: 0, ...firstSize(it) }));
}
/** Into the frame with this title, under what is there; a new frame under everything when there is none. What was there stays where it is. */
function into(b, id, boxes, group, by, how) {
  if (!boxes.length) return;
  const rows = b._on(id), all = rows.filter((r) => r.type !== 'arrow'), low = all.length ? around(all) : null, patch = (p, x, y, frame_id) => ({ ...(p.was ? { id: p.was } : { type: 'save', save_id: p.save_id }), x: p.x + x, y: p.y + y, w: p.w, h: p.h, frame_id });
  const x = low ? low.x : 0, y = low ? low.y + low.h + FRAME_GAP : 0;
  if (!group) { b.place(id, tidyGroup(boxes, { by: how }).map((p) => patch(p, x, y, null)), by); return; }
  const f = rows.find((r) => r.type === 'frame' && same(nameOf(r), group)), moving = new Set(boxes.map((p) => p.was)), kids = f ? rows.filter((r) => r.frame_id === f.id && !moving.has(r.id)) : [];
  const wide = f ? f.w - FRAME_PAD * 2 : wideFor(boxes), put = tidyGroup(boxes, { width: wide, by: how }), high = around(put).h;
  if (!f) { b.place(id, [{ type: 'frame', ref: 'new', x, y, w: wide + FRAME_PAD * 2, h: high + FRAME_PAD * 2, extra: { name: String(group).trim().slice(0, 60) } }, ...put.map((p) => patch(p, x + FRAME_PAD, y + FRAME_PAD, 'new'))], by); return; }
  const from = kids.length ? Math.max(...kids.map((r) => r.y + r.h)) + 16 : f.y + FRAME_PAD;
  b.place(id, [{ id: f.id, h: Math.max(f.h, from + high + FRAME_PAD - f.y) }, ...put.map((p) => patch(p, f.x + FRAME_PAD, from, f.id))], by);
}

module.exports = {
  /** What is on a board, in reading order. Null when there is no such board. */
  readBoard(id) {
    const d = new Boards(() => this).get(id); if (!d) return null;
    const rows = readingOrder(d.placements.filter((r) => r.type !== 'arrow')), by = new Map(d.placements.map((r) => [r.id, r])), saves = (l) => uniq(l.filter((r) => r.type === 'save').map((r) => r.save_id));
    const end = (x) => { const r = by.get(x); return r.type === 'save' ? { saveId: r.save_id } : r.type === 'frame' ? { frame: nameOf(r) } : { text: (r.extra && r.extra.words) || '' }; };
    return {
      id, title: d.board.name, collectionId: d.board.collection, trashed: d.board.trashed, unplaced: d.unplaced,
      frames: rows.filter((r) => r.type === 'frame').map((f) => ({ id: f.id, title: nameOf(f), saveIds: saves(rows.filter((r) => r.frame_id === f.id)) })),
      loose: saves(rows.filter((r) => !r.frame_id)), texts: rows.filter((r) => r.type === 'text').map((r) => (r.extra && r.extra.words) || ''),
      arrows: d.placements.filter((r) => r.type === 'arrow').map((r) => ({ from: end(r.extra.from), to: end(r.extra.to), words: r.extra.words || '' }))
    };
  },
  /** groups: [{ title, saveIds }], each one a tidied frame; without groups the newest 300 of the collection. */
  createBoard({ name, collectionId, groups = null, layout = 'grid', by = 'user' }) {
    const b = new Boards(() => this), time = (s) => [...s].sort((x, y) => x.at.localeCompare(y.at)).map((x) => x.id);
    return this.change(`New board ${String(name || '').trim() || 'Untitled board'}`, () => {
      const { id } = b.create(collectionId, { name, fill: !groups }, by);
      if (!groups) { if (layout === 'by_colour') b.tidy(id, { by: 'colour' }, by); return { id }; }
      for (const g of groups) {
        const ids = layout === 'timeline' ? time(uniq(g.saveIds).map((x) => this._find(x)).filter(Boolean).map((i) => ({ id: i.id, at: i.createdAt }))) : g.saveIds;
        into(b, id, laid(this, ids), g.title, by, layout === 'by_colour' ? 'colour' : 'order');
      }
      b.tidy(id, { by: layout === 'by_colour' ? 'colour' : 'order' }, by); // the frames side by side
      return { id };
    }, { by }).result;
  },
  /** add: [{ saveIds, group? }], takeOff: [saveId], regroup: [{ saveIds, group }] (no group: out of its frame). A group is a frame's title. */
  editBoard(id, { add = [], takeOff = [], regroup = [], tidy = false } = {}, by = 'user') {
    const b = new Boards(() => this), { title } = b._board(id);
    return this.change(`Change ${title}`, () => {
      const on = () => b._on(id).filter((r) => r.type === 'save'), off = new Set(takeOff), gone = on().filter((r) => off.has(r.save_id)), added = [];
      if (gone.length) b.takeOff(id, gone.map((r) => r.id), by);
      for (const g of add) { const l = laid(this, g.saveIds); into(b, id, l, g.group, by); added.push(...l.map((x) => x.id)); }
      for (const g of regroup) { const want = new Set(g.saveIds); into(b, id, readingOrder(on().filter((r) => want.has(r.save_id))).map((r, k) => ({ ...b._box(r), was: r.id, x: k * 2000, y: 0 })), g.group, by); }
      if (tidy) b.tidy(id, {}, by);
      return { added: uniq(added), takenOff: uniq(gone.map((r) => r.save_id)) };
    }, { by }).result;
  }
};
