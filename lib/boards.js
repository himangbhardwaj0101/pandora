// Boards: what is on each one and where, with undo. Every window asks main, so a board that is open twice stays in step.
// They are in the library's database (`boards` and `placements`, lib/db.js). Numbers like B3 are the rules in Himang's Board doc.
const { newId, between } = require('./db');
const { addPointers, normItem, writeItem } = require('./rows');
const { cardOf, firstSize, tidyBoard } = require('./tidy');

const STEPS = 100, FILL = 300;
const num = (v, or) => (Number.isFinite(v) ? Math.round(v * 100) / 100 : or);
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const nameIn = (v) => String(v || '').trim().slice(0, 80);
const COLS = ['type', 'save_id', 'frame_id', 'x', 'y', 'w', 'h', 'layer', 'extra'], bind = (r) => COLS.map((c) => (c === 'extra' ? r.extra && JSON.stringify(r.extra) : r[c]));

class Boards {
  /** lib(): the library that is open now (it can change). `by` in the calls is 'user' or an AI app's key. */
  constructor(lib) { this.now = lib; this.past = new Map(); }
  get lib() { return this.now(); }

  _board(id) {
    const b = this.lib.db.get('SELECT b.save_id, b.collection_id, b.view, s.title, s.saved_at, s.trashed_at, s.extra, c.trashed_at AS away FROM boards b JOIN saves s ON s.id = b.save_id JOIN collections c ON c.id = b.collection_id WHERE b.save_id = ?', id);
    if (!b) throw new Error('This board is gone'); return b;
  }
  /** Everything on it, in the order it came. An arrow whose end was deleted for good isn't there. */
  _on(id) {
    const rows = this.lib.db.all('SELECT * FROM placements WHERE board_id = ? ORDER BY layer, id', id).map((r) => ({ ...r, extra: r.extra ? JSON.parse(r.extra) : null })), has = new Set(rows.map((r) => r.id));
    return rows.filter((r) => r.type !== 'arrow' || (r.extra && has.has(r.extra.from) && has.has(r.extra.to)));
  }
  _save(id) { return this.lib._find(id) || this.lib.data.trash.find((i) => i.id === id) || null; }
  /** What may be on a collection's boards without joining it: its saves and those in the ones inside it, newest first. */
  _members(coll) { const tree = new Set(this.lib._treeOf(coll)); return this.lib.data.items.filter((i) => i.collections.some((c) => tree.has(c))); }
  _sum(b, on) { return { id: b.save_id, name: b.title, collection: b.collection_id, createdAt: b.saved_at, changedAt: JSON.parse(b.extra).changedAt || b.saved_at, count: on.filter((r) => r.type === 'save').length }; }

  /** The boards of a collection, the last changed first, with enough to draw a small picture of each. */
  list(coll) {
    return this.lib.data.boards.filter((i) => !coll || i.collections[0] === coll).map((i) => {
      const on = this._on(i.id);
      return { ...this._sum(this._board(i.id), on), peek: on.filter((r) => r.type !== 'arrow').sort((x, y) => (x.layer < y.layer ? -1 : 1)).slice(0, 80).map((r) => { const it = r.save_id && this._save(r.save_id); return { type: r.type, x: r.x, y: r.y, w: r.w, h: r.h, card: it ? cardOf(it) : null, thumb: it && !it.masked && !it.deletedAt ? (it.thumb ? `thumb/${encodeURIComponent(it.thumb)}` : it.image ? `img/${encodeURIComponent(it.image)}` : null) : null }; }) };
    }).sort((a, b) => b.changedAt.localeCompare(a.changedAt));
  }
  get(id) {
    let b; try { b = this._board(id); } catch { return null; }
    const placements = this._on(id), want = new Set(placements.map((r) => r.save_id).filter(Boolean)), saves = Object.fromEntries([...want].map((x) => [x, null])), d = this.lib.data;
    for (const l of [d.items, d.trash]) for (const i of l) if (want.has(i.id)) saves[i.id] = i;
    const p = this.past.get(id);
    return { board: { ...this._sum(b, placements), view: b.view ? JSON.parse(b.view) : null, trashed: !!(b.trashed_at || b.away) }, placements, saves, unplaced: b.away ? 0 : this.unplaced(id, placements).length, undo: p ? p.at : 0, redo: p ? p.steps.length - p.at : 0 };
  }

  /** fill: "Open as board", the newest 300 tidied. */
  create(coll, { name, fill = false } = {}, by = 'user') {
    const { lib } = this; lib._plain(coll); const at = new Date().toISOString(), id = newId('sav'), title = nameIn(name) || 'Untitled board';
    let layer = null;
    const rows = !fill ? [] : this._members(coll).slice(0, FILL).map((it, k) => { layer = between(layer, null); return { id: newId('plc'), board_id: id, type: 'save', save_id: it.id, frame_id: null, x: k * 1000, y: 0, ...firstSize(it), layer, extra: null }; }); // in a line, newest first, so that is the order they are read in
    const to = new Map(tidyBoard(rows.map((r) => this._box(r))).map((b) => [b.id, b]));
    for (const r of rows) { const b = to.get(r.id); if (b) Object.assign(r, { x: num(b.x, 0), y: num(b.y, 0), w: num(b.w, r.w), h: num(b.h, r.h) }); }
    lib.change(`New board ${title}`, () => {
      writeItem(lib.db, { ...normItem({ kind: 'board', title, createdAt: at, changedAt: at }, id), collections: [], ...(by === 'user' ? {} : { addedBy: by, owner: by }) });
      lib.db.run('INSERT INTO boards (save_id, collection_id) VALUES (?, ?)', id, coll);
      for (const r of rows) this._insert(r);
    }, { by });
    return this.list(coll).find((b) => b.id === id) || this._sum(this._board(id), rows);
  }
  rename(id, name, by = 'user') {
    const b = this._board(id), t = nameIn(name);
    if (t && t !== b.title) this.lib.change(`Rename ${b.title}`, () => this.lib.db.run('UPDATE saves SET title = ? WHERE id = ?', t, id), { by });
    return this._sum(this._board(id), this._on(id));
  }
  /** To the trash and back. What is on it stays as it is, and no save is touched. */
  trash(id, on = true, by = 'user') { const b = this._board(id); this.lib.change(on ? `Delete ${b.title}` : `Restore ${b.title}`, () => this.lib.db.run('UPDATE saves SET trashed_at = ? WHERE id = ?', on ? new Date().toISOString() : null, id), { by }); }
  /** Where the window looked. Not a change: nobody undoes it and no window has to hear of it. */
  view(id, v) { if (v && [v.x, v.y, v.zoom].every(Number.isFinite) && this.lib.kept && !this.lib.stuck) this.lib.db.run('UPDATE boards SET view = ? WHERE save_id = ?', JSON.stringify({ x: v.x, y: v.y, zoom: v.zoom }), id); }

  // ---------- changes, one undo step each ----------
  _insert(r) { this.lib.db.run(`INSERT INTO placements (id, board_id, ${COLS.join(', ')}) VALUES (?, ?, ${COLS.map(() => '?').join(', ')})`, r.id, r.board_id, ...bind(r)); }
  /** change: id -> its new row, or null. Frames are there before what is in them, and go after it. */
  _step(id, label, change, { joined = [], by = 'user', rows }) {
    const { lib } = this, b = this._board(id), added = [], other = [], gone = [], frame = (r) => (r.type === 'frame' ? 0 : 1);
    for (const [k, row] of change) { const was = rows.get(k); if (same(was || null, row)) continue; if (!row) gone.push(was); else if (was) other.push(row); else added.push(row); }
    if (!added.length && !other.length && !gone.length && !joined.length) return false;
    const { back } = lib.change(label, () => {
      if (joined.length) addPointers(lib.db, b.collection_id, joined, by); // B3
      for (const r of added.sort((x, y) => frame(x) - frame(y))) this._insert(r);
      for (const r of other) lib.db.run(`UPDATE placements SET ${COLS.map((c) => `${c} = ?`).join(', ')} WHERE id = ?`, ...bind(r), r.id);
      for (const r of gone.sort((x, y) => frame(y) - frame(x))) lib.db.run('DELETE FROM placements WHERE id = ?', r.id);
      lib.db.run("UPDATE saves SET extra = json_set(extra, '$.changedAt', ?) WHERE id = ?", new Date().toISOString(), id);
    }, { by, list: false });
    // An AI app's change is undone from its own list, not with the user's Ctrl Z.
    if (back && by === 'user') { const p = this.past.get(id) || { steps: [], at: 0 }; p.steps.length = p.at; p.steps.push(back); if (p.steps.length > STEPS) p.steps.shift(); p.at = p.steps.length; this.past.set(id, p); }
    return true;
  }
  _rows(id) { return new Map(this._on(id).map((r) => [r.id, r])); }
  _turn(id, k) { const p = this.past.get(id), at = p ? p.at + (k < 0 ? -1 : 0) : -1; if (!p || at < 0 || at >= p.steps.length) return false; const back = this.lib.undoBack(p.steps[at]); if (back) p.steps[at] = back; p.at += k; return true; }
  undo(id) { return this._turn(id, -1); }
  redo(id) { return this._turn(id, 1); }

  _clean(id, p, was, edge, here, rows) {
    const r = was ? { ...was } : { id: newId('plc'), board_id: id, type: ['save', 'text', 'arrow', 'frame'].includes(p.type) ? p.type : 'save', save_id: p.type === 'save' || !p.type ? String(p.save_id || '') : null, frame_id: null, x: 0, y: 0, w: 0, h: 0, layer: '', extra: null };
    for (const k of ['x', 'y']) r[k] = num(p[k], r[k]);
    for (const k of ['w', 'h']) r[k] = Math.max(0, num(p[k], r[k]));
    if ('frame_id' in p) { const f = p.frame_id && (here.get(p.frame_id) || rows.get(p.frame_id)); r.frame_id = f && f.board_id === id && f.type === 'frame' && r.type !== 'frame' ? f.id : null; }
    // Given keys are changed, null takes one away, the others stay.
    if (p.extra) { const e = { ...(r.extra || {}), ...p.extra }; for (const k of Object.keys(e)) if (e[k] === null || e[k] === undefined) delete e[k]; r.extra = Object.keys(e).length ? e : null; }
    if (!was || p.layer === 'front') r.layer = edge.top = between(edge.top, null);
    else if (p.layer === 'back') r.layer = edge.low = between(null, edge.low);
    return r;
  }
  /** Changes what is there (an id it knows) and adds what isn't. One call is one undo step. Gives back the ids, in the same order. */
  place(id, list, by = 'user') {
    const b = this._board(id), rows = this._rows(id), layers = [...rows.values()].map((r) => r.layer).sort(), edge = { top: layers.at(-1) || null, low: layers[0] || null };
    const change = new Map(), ids = [], joined = [], names = new Map(); let have = null, fresh = 0;
    for (const p of list) {
      const was = p.id && rows.get(p.id); if (!was && p.id && !p.type) continue; // taken off meanwhile
      const q = { ...p }; if (q.frame_id && names.has(q.frame_id)) q.frame_id = names.get(q.frame_id);
      const r = this._clean(id, q, was, edge, change, rows);
      if (!was) {
        if (p.ref) names.set(p.ref, r.id); // what the caller calls it, so an arrow in the same call can join it
        if (r.type === 'save') {
          const it = this._save(r.save_id); if (!it) continue;
          if (!r.w || !r.h) Object.assign(r, firstSize(it));
          have ||= new Set(this._members(b.collection_id).map((i) => i.id));
          if (!have.has(r.save_id)) { have.add(r.save_id); joined.push(r.save_id); }
        }
      }
      if (r.type === 'arrow') {
        const end = (x) => names.get(x) || x, from = end(r.extra?.from), to = end(r.extra?.to), ok = (x) => { const t = change.get(x) || rows.get(x); return t && t.type !== 'arrow'; };
        if (from === to || !ok(from) || !ok(to)) continue;
        r.extra = { ...r.extra, from, to };
      }
      if (!was) fresh++;
      change.set(r.id, r); ids.push(r.id);
    }
    this._step(id, `${fresh ? 'Add to' : 'Change'} ${b.title}`, change, { joined, by, rows });
    return { ids, joined };
  }
  /** Back to Unplaced. Its arrows go with it; what was in a frame stays where it is. */
  takeOff(id, ids, by = 'user') {
    const gone = new Set(ids), change = new Map(), rows = this._rows(id);
    for (const r of rows.values()) {
      if (gone.has(r.id) || (r.type === 'arrow' && (gone.has(r.extra.from) || gone.has(r.extra.to)))) change.set(r.id, null);
      else if (r.frame_id && gone.has(r.frame_id)) change.set(r.id, { ...r, frame_id: null });
    }
    return this._step(id, `Take off ${this._board(id).title}`, change, { by, rows });
  }
  addText(id, p, by) { return this.place(id, [{ ...p, type: 'text', id: undefined }], by).ids[0]; }
  addFrame(id, p, by) { return this.place(id, [{ w: 960, h: 640, ...p, type: 'frame', id: undefined }], by).ids[0]; }
  addArrow(id, from, to, extra = {}, by = undefined) { return this.place(id, [{ type: 'arrow', extra: { ...extra, from, to } }], by).ids[0]; }

  _box(r) { const it = r.save_id && this._save(r.save_id); return { ...r, card: it ? cardOf(it) : r.type, hex: it ? it.color || (it.palette || [])[0] : null }; }
  /** opt: { by: 'order' | 'colour', ids, frame, sizes: { id: [w, h] } as the window shows them }. who: 'user' or an AI app. */
  tidy(id, { sizes = {}, ...opt } = {}, who = 'user') {
    const rows = this._rows(id), change = new Map();
    for (const b of tidyBoard([...rows.values()].map((r) => { const x = this._box(r), s = sizes[r.id]; return s ? { ...x, w: s[0], h: s[1] } : x; }), opt)) { const was = rows.get(b.id); change.set(b.id, { ...was, x: num(b.x, was.x), y: num(b.y, was.y), w: num(b.w, was.w), h: num(b.h, was.h) }); }
    return this._step(id, `Tidy ${this._board(id).title}`, change, { by: who, rows });
  }
  /** Worked out each time, never kept (B4). */
  unplaced(id, placed = this._on(id)) { const on = new Set(placed.map((r) => r.save_id)); return this._members(this._board(id).collection_id).filter((i) => !on.has(i.id)); }
}
module.exports = { Boards, STEPS };
