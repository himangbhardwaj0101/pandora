// Boards: what is on each one and where, with undo. Every window asks main, so a board that is open twice stays in step.
//
// STAND-IN STORAGE. Rows look like the `boards` and `placements` tables of Pandora 1.5's library (docs 0.4), but are kept
// in boards.json until that library is joined in. Only load() and _write() know that; everything else stays.
const fs = require('fs');
const { randomBytes } = require('crypto');
const { generateKeyBetween } = require('fractional-indexing');
const { cardOf, firstSize, tidyBoard } = require('./tidy');

const STEPS = 100, WAIT = 300, FILL = 300;
const LETTERS = '0123456789abcdefghjkmnpqrstvwxyz';
const newId = (p) => `${p}_${Array.from(randomBytes(12), (b) => LETTERS[b % 32]).join('')}`;
const num = (v, or) => (Number.isFinite(v) ? Math.round(v * 100) / 100 : or);
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

class Boards {
  /**
   * lib: what it needs from the library.
   *   save(id)        the save, also one in the trash; null once it is gone
   *   members(coll)   the saves in a collection and in the ones inside it, newest first
   *   join(id, coll), leave(id, coll)
   * tell(change): called after every change, for the windows.
   */
  constructor(file, lib, tell = () => {}) { Object.assign(this, { file, lib, tell }); this.past = new Map(); this.load(); }

  load() {
    const read = (f) => { const d = JSON.parse(fs.readFileSync(f, 'utf8')); if (!Array.isArray(d.boards) || !Array.isArray(d.placements)) throw new Error('not boards'); return d; };
    let d = { boards: [], placements: [] };
    if (fs.existsSync(this.file)) try { d = read(this.file); } catch { try { fs.copyFileSync(this.file, `${this.file}.damaged`); } catch {} try { d = read(`${this.file}.bak`); this.restored = true; } catch {} }
    else try { d = read(`${this.file}.bak`); } catch {}
    this.boards = new Map(d.boards.map((b) => [b.save_id, b])); this.rows = new Map(d.placements.map((p) => [p.id, p]));
  }
  _write() {
    clearTimeout(this.timer); this.timer = null;
    const next = `${this.file}.new`;
    fs.writeFileSync(next, JSON.stringify({ boards: [...this.boards.values()], placements: [...this.rows.values()] }));
    if (fs.existsSync(this.file) && !this.restored) fs.copyFileSync(this.file, `${this.file}.bak`);
    this.restored = false; fs.renameSync(next, this.file);
  }
  _soon() { if (!this.timer) this.timer = setTimeout(() => { try { this._write(); } catch { this._soon(); } }, WAIT); }
  flush() { if (this.timer) this._write(); }

  _board(id) { const b = this.boards.get(id); if (!b) throw new Error('This board is gone'); return b; }
  _on(id) { return [...this.rows.values()].filter((r) => r.board_id === id); }
  _sum(b) { const on = this._on(b.save_id); return { id: b.save_id, name: b.title, collection: b.collection_id, createdAt: b.saved_at, changedAt: b.changed_at || b.saved_at, count: on.filter((r) => r.type === 'save').length }; }

  /** The boards of a collection, the last changed first, with enough to draw a small picture of each. */
  list(coll) {
    return [...this.boards.values()].filter((b) => !b.trashed_at && (!coll || b.collection_id === coll)).sort((a, b) => (b.changed_at || b.saved_at).localeCompare(a.changed_at || a.saved_at))
      .map((b) => ({ ...this._sum(b), peek: this._on(b.save_id).filter((r) => r.type !== 'arrow').sort((x, y) => (x.layer < y.layer ? -1 : 1)).slice(0, 80).map((r) => { const it = r.save_id && this.lib.save(r.save_id); return { type: r.type, x: r.x, y: r.y, w: r.w, h: r.h, card: it ? cardOf(it) : null, thumb: it && !it.masked && !it.deletedAt ? (it.thumb ? `thumb/${encodeURIComponent(it.thumb)}` : it.image ? `img/${encodeURIComponent(it.image)}` : null) : null }; }) }));
  }
  get(id) {
    const b = this.boards.get(id); if (!b) return null;
    const placements = this._on(id), saves = {};
    for (const r of placements) if (r.save_id && !(r.save_id in saves)) saves[r.save_id] = this.lib.save(r.save_id) || null;
    const p = this.past.get(id);
    return { board: { ...this._sum(b), view: b.view || null, trashed: !!b.trashed_at }, placements, saves, unplaced: this.unplaced(id).length, undo: p ? p.at : 0, redo: p ? p.steps.length - p.at : 0 };
  }

  /** fill: "Open as board", the newest 300 tidied. */
  create(coll, { name, fill = false } = {}) {
    const at = new Date().toISOString(), id = newId('sav');
    this.boards.set(id, { save_id: id, collection_id: coll, title: String(name || '').trim().slice(0, 80) || 'Untitled board', view: null, saved_at: at, changed_at: at });
    if (fill) {
      let layer = null; const rows = this.lib.members(coll).slice(0, FILL).map((it) => { layer = generateKeyBetween(layer, null); return { id: newId('plc'), board_id: id, type: 'save', save_id: it.id, frame_id: null, x: 0, y: 0, ...firstSize(it), layer, extra: null }; });
      // They all start in one spot, so reading order would be by chance: laid out in a line first, newest in front.
      rows.forEach((r, k) => { r.x = k * 1000; });
      for (const b of tidyBoard(rows.map((r) => this._box(r)))) { const r = rows.find((x) => x.id === b.id); Object.assign(r, { x: num(b.x, 0), y: num(b.y, 0), w: num(b.w, r.w), h: num(b.h, r.h) }); }
      for (const r of rows) this.rows.set(r.id, r);
    }
    this._soon(); this.tell({ type: 'board', id }); return this._sum(this.boards.get(id));
  }
  rename(id, name) { const b = this._board(id), t = String(name || '').trim().slice(0, 80); if (t) { b.title = t; this._did(b); } return this._sum(b); }
  /** To the trash and back. What is on it stays as it is, and no save is touched. */
  trash(id, on = true) { const b = this._board(id); if (on) b.trashed_at = new Date().toISOString(); else delete b.trashed_at; this._did(b); }
  /** Where the window looked. Not a change anybody undoes. */
  view(id, v) { const b = this.boards.get(id); if (b && v && [v.x, v.y, v.zoom].every(Number.isFinite)) { b.view = { x: v.x, y: v.y, zoom: v.zoom }; this._soon(); } }
  _did(b) { b.changed_at = new Date().toISOString(); this._soon(); this.tell({ type: 'board', id: b.save_id }); }

  // ---------- changes, one undo step each ----------
  _step(id, change, joined = []) {
    const b = this._board(id), before = {}, after = {};
    for (const [k, row] of change) { const was = this.rows.get(k) || null; if (same(was, row)) continue; before[k] = was; after[k] = row; }
    if (!Object.keys(after).length && !joined.length) return false;
    this._put(after);
    const p = this.past.get(id) || { steps: [], at: 0 }; p.steps.length = p.at; p.steps.push({ before, after, joined }); if (p.steps.length > STEPS) p.steps.shift(); p.at = p.steps.length; this.past.set(id, p);
    this._did(b); return true;
  }
  _put(rows) { for (const [k, r] of Object.entries(rows)) if (r) this.rows.set(k, r); else this.rows.delete(k); }
  undo(id) { const p = this.past.get(id); if (!p || !p.at) return false; const s = p.steps[--p.at]; this._put(s.before); for (const x of s.joined) this.lib.leave(x, this._board(id).collection_id); this._did(this._board(id)); return true; }
  redo(id) { const p = this.past.get(id); if (!p || p.at >= p.steps.length) return false; const s = p.steps[p.at++]; this._put(s.after); for (const x of s.joined) this.lib.join(x, this._board(id).collection_id); this._did(this._board(id)); return true; }

  _clean(id, p, was, edge, here) {
    const r = was ? { ...was } : { id: newId('plc'), board_id: id, type: ['save', 'text', 'arrow', 'frame'].includes(p.type) ? p.type : 'save', save_id: p.type === 'save' || !p.type ? String(p.save_id || '') : null, frame_id: null, x: 0, y: 0, w: 0, h: 0, layer: '', extra: null };
    for (const k of ['x', 'y']) r[k] = num(p[k], r[k]);
    for (const k of ['w', 'h']) r[k] = Math.max(0, num(p[k], r[k]));
    if ('frame_id' in p) { const f = p.frame_id && (here.get(p.frame_id) || this.rows.get(p.frame_id)); r.frame_id = f && f.board_id === id && f.type === 'frame' && r.type !== 'frame' ? f.id : null; }
    // Given keys are changed, null takes one away, the others stay.
    if (p.extra) { const e = { ...(r.extra || {}), ...p.extra }; for (const k of Object.keys(e)) if (e[k] === null || e[k] === undefined) delete e[k]; r.extra = Object.keys(e).length ? e : null; }
    if (!was || p.layer === 'front') r.layer = edge.top = generateKeyBetween(edge.top, null);
    else if (p.layer === 'back') r.layer = edge.low = generateKeyBetween(null, edge.low);
    return r;
  }
  /** Changes what is there (an id it knows) and adds what isn't. One call is one undo step. Gives back the ids, in the same order. */
  place(id, list) {
    const b = this._board(id), on = this._on(id), layers = on.map((r) => r.layer).sort(), edge = { top: layers.at(-1) || null, low: layers[0] || null };
    const change = new Map(), ids = [], joined = [], names = new Map(); let have = null;
    for (const p of list) {
      const was = p.id && this.rows.get(p.id); if (was && was.board_id !== id) continue;
      if (!was && p.id && !p.type) continue; // taken off meanwhile
      const q = { ...p }; if (q.frame_id && names.has(q.frame_id)) q.frame_id = names.get(q.frame_id);
      const r = this._clean(id, q, was, edge, change);
      if (!was) {
        if (p.ref) names.set(p.ref, r.id); // what the caller calls it, so an arrow in the same call can join it
        if (r.type === 'save') {
          const it = this.lib.save(r.save_id); if (!it) continue;
          if (!r.w || !r.h) Object.assign(r, firstSize(it));
          have ||= new Set(this.lib.members(b.collection_id).map((i) => i.id));
          if (!have.has(r.save_id)) { have.add(r.save_id); this.lib.join(r.save_id, b.collection_id); joined.push(r.save_id); }
        }
      }
      if (r.type === 'arrow') {
        const end = (x) => names.get(x) || x, from = end(r.extra?.from), to = end(r.extra?.to), ok = (x) => { const t = change.get(x) || this.rows.get(x); return t && t.board_id === id && t.type !== 'arrow'; };
        if (from === to || !ok(from) || !ok(to)) continue;
        r.extra = { ...r.extra, from, to };
      }
      change.set(r.id, r); ids.push(r.id);
    }
    this._step(id, change, joined);
    return { ids, joined };
  }
  /** Back to Unplaced. Its arrows go with it; what was in a frame stays where it is. */
  takeOff(id, ids) {
    const gone = new Set(ids), change = new Map();
    for (const r of this._on(id)) {
      if (gone.has(r.id) || (r.type === 'arrow' && (gone.has(r.extra.from) || gone.has(r.extra.to)))) change.set(r.id, null);
      else if (r.frame_id && gone.has(r.frame_id)) change.set(r.id, { ...r, frame_id: null });
    }
    return this._step(id, change);
  }
  addText(id, p) { return this.place(id, [{ ...p, type: 'text', id: undefined }]).ids[0]; }
  addFrame(id, p) { return this.place(id, [{ w: 960, h: 640, ...p, type: 'frame', id: undefined }]).ids[0]; }
  addArrow(id, from, to, extra = {}) { return this.place(id, [{ type: 'arrow', extra: { ...extra, from, to } }]).ids[0]; }

  _box(r) { const it = r.save_id && this.lib.save(r.save_id); return { ...r, card: it ? cardOf(it) : r.type, hex: it ? it.color || (it.palette || [])[0] : null }; }
  /** opt: { by: 'order' | 'colour', ids, frame, sizes: { id: [w, h] } as the window shows them } */
  tidy(id, { sizes = {}, ...opt } = {}) {
    const rows = this._on(id).map((r) => { const b = this._box(r), s = sizes[r.id]; return s ? { ...b, w: s[0], h: s[1] } : b; }), change = new Map();
    for (const b of tidyBoard(rows, opt)) { const was = this.rows.get(b.id); change.set(b.id, { ...was, x: num(b.x, was.x), y: num(b.y, was.y), w: num(b.w, was.w), h: num(b.h, was.h) }); }
    return this._step(id, change);
  }
  /** Worked out each time, never kept. */
  unplaced(id) { const b = this._board(id), on = new Set(this._on(id).map((r) => r.save_id)); return this.lib.members(b.collection_id).filter((i) => !on.has(i.id)); }

  // ---------- what the collections need ----------
  /** The boards these saves are on in a collection: asked before they leave it ("It's on 2 boards here"). */
  where(ids, coll) { const on = new Set([...this.rows.values()].filter((r) => ids.includes(r.save_id)).map((r) => r.board_id)); return [...on].map((x) => this.boards.get(x)).filter((b) => b && !b.trashed_at && b.collection_id === coll).map((b) => ({ id: b.save_id, name: b.title })); }
  /** They left the collection, so they leave its boards. */
  left(ids, coll) { for (const b of this.where(ids, coll)) this.takeOff(b.id, this._on(b.id).filter((r) => ids.includes(r.save_id)).map((r) => r.id)); }
  /** Only for the stand-in: in 1.4 a collection's key follows its name. */
  renamed(from, to) { for (const b of this.boards.values()) if (b.collection_id === from) { b.collection_id = to; this._soon(); } }
}
module.exports = { Boards, STEPS };
