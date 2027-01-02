// Pandora library — everything lives in one folder:
//   <root>/library.db          collections, saves, boards … (a copy; the live one is in the app's settings folder: lib/box.js)
//   <root>/images/<id>.<ext>   the saved image files
//   <root>/images/covers/      pictures uploaded as covers
//   <root>/images/notes/       pictures inside notes, with small ones for the cards in thumbs/
//   <root>/pandora.json        the library as it was before 1.5, if there was one (lib/move.js)
//
// The saves are kept in memory as the app has them (this.data), and every change is written to the database at once.
// A collection is known by its id everywhere; what people read is labelOf(id).
//
// A save can sit in any number of collections. A save with no collection is
// "Unsorted" (a virtual collection, never stored in the list).
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { partsOf, isSure } = require('./sensitive');
const { cleanTags } = require('./tags');
const { picturesIn, noteTitle } = require('./notes');
const { toMarkdown, modern } = require('./oldnotes');
const { Db } = require('./db');
const { Box, COPY, drop } = require('./box');
const { swap } = require('./files');
const { hasOld, move, catchUp, markOf, DEFAULTS: DEFAULT_COLLECTIONS } = require('./move');
const { UNSORTED, pinAt, kindsOf, tidyMask, itemOf, writeItem, infoOfRow, addRow } = require('./rows');

const NOTE_MAX = 200000; // characters in one note
const NOTE_PICTURE = /^(png|jpe?g|gif|webp|bmp|avif)$/;
const UNUSED_DAYS = 30; // how long a picture taken out of a note is kept

function cleanBox(b) {
  if (!Array.isArray(b) || b.length !== 4 || !b.every((n) => Number.isFinite(n))) return null;
  const r = (n) => Math.round(n * 1e4) / 1e4, in1 = (n) => Math.min(1, Math.max(0, n));
  const x = in1(b[0]), y = in1(b[1]), w = Math.min(1 - x, b[2]), h = Math.min(1 - y, b[3]);
  return w > 0 && h > 0 ? [r(x), r(y), r(w), r(h)] : null;
}
const newId = () => Date.now().toString(36) + crypto.randomBytes(3).toString('hex');

const JUST_SAVED = 15 * 60 * 1000;
const STEPS = 100; // how far back Ctrl Z goes
const HELD = new Set([5, 6, 10, 14]); // busy, locked, disk error, can't open: another program has the file for a moment

/** What Ctrl Z calls a change to a save. A note's words have an undo of their own, on its page. */
function labelFor(patch, item) {
  if ('text' in patch) return null;
  return 'title' in patch ? 'Rename' : 'collections' in patch ? 'Collections' : 'pinned' in patch ? (item.pinned ? 'Pin' : 'Unpin') : 'masked' in patch || 'bare' in patch ? (item.masked ? 'Hide' : 'Show') : 'Change';
}

class Library {
  /** home: the app's settings folder, for the live database. */
  constructor(root, home = path.join(root, '.pandora')) {
    this.root = root;
    this.imgDir = path.join(root, 'images');
    this.thumbDir = path.join(this.imgDir, 'thumbs');
    this.file = path.join(root, COPY);
    this.coverDir = path.join(this.imgDir, 'covers');
    this.noteDir = path.join(this.imgDir, 'notes');
    fs.mkdirSync(this.thumbDir, { recursive: true });
    this.onWriteError = () => {};
    this.onChange = () => {}; // (change) => …, see the type Change in renderer/src/api.ts
    // Which saves changed since the app last sent the library to the gallery,
    // so it can send just those (see takeChanges); touchAll = send everything.
    this.touched = new Set();
    this.touchAll = false;
    this.unsaved = new Set(); // changed in memory, not in the database yet
    this.later = new Set(); // the same, by something in the background: nothing for Ctrl Z
    this.did = []; this.undid = []; this.steps = 0;
    this.box = new Box(root, home);
    this.db = this._open();
    this._read();
  }

  /** How many saves a library file from a backup holds. Throws when it can't be read. */
  static look(buffer, name, temp) {
    if (name === 'pandora.json') { let d; try { d = JSON.parse(buffer.toString('utf8')); } catch {} if (!d || !Array.isArray(d.items)) throw new Error('The library in the backup is damaged'); return d.items.length; }
    const file = path.join(temp, `pandora-look-${process.pid}.db`); drop(file);
    try { fs.writeFileSync(file, buffer); const db = new Db(file); try { return db.get("SELECT COUNT(*) AS n FROM saves WHERE trashed_at IS NULL AND kind <> 'board'").n; } finally { db.close(); } } catch (e) { throw new Error(e.newer ? e.message : 'The library in the backup is damaged'); } finally { drop(file); }
  }

  /** Is there a library in this folder? */
  static isIn(root) { return fs.existsSync(path.join(root, COPY)) || fs.existsSync(path.join(root, 'pandora.json')); }

  // A new library is only in memory until something is saved, so looking at an empty folder never leaves a file there.
  _open() {
    let db = null;
    try {
      db = this.box.open(hasOld(this.root) ? markOf(this.root) : null); this.recovered = this.box.recovered;
      if (!db && hasOld(this.root)) {
        const was = this.recovered;
        const { recovered } = move(this.root, this.box.live);
        this.recovered = recovered || (was && { ...was, from: 'backup' }); this.moved = true;
        db = new Db(this.box.live);
      } else if (db && db.meta('movedFrom')) this.caughtUp = catchUp(db, this.root);
      if (db) { this.ahead = !!db.meta('ahead') || !fs.existsSync(this.file); if (this.ahead) this._sendSoon(); return db; }
    } catch (e) {
      // Nothing is thrown away and nothing is written: what can be shown is shown, and every change says why it can't be kept.
      if (db) db.close();
      this.stuck = e;
    }
    this.fresh = true;
    if (this.stuck && hasOld(this.root) && !fs.existsSync(this.file)) { const look = `${this.box.live}.look`; try { drop(look); move(this.root, look, { check: false }); return new Db(look); } catch { /* then it opens empty */ } }
    db = new Db(':memory:');
    db.tx(() => DEFAULT_COLLECTIONS.forEach((name) => addRow(db, { name })));
    return db;
  }

  // ---------- from the database into memory ----------
  _read() {
    this._modernNotes();
    this._readCollections();
    const pointers = new Map(), labels = new Map(), put = (m, k, v) => (m.has(k) ? m.get(k).push(v) : m.set(k, [v]));
    for (const p of this.db.all('SELECT p.save_id, p.collection_id FROM collection_saves p JOIN collections c ON c.id = p.collection_id WHERE c.trashed_at IS NULL ORDER BY p.seq')) put(pointers, p.save_id, p.collection_id);
    for (const l of this.db.all('SELECT s.save_id, l.name FROM save_labels s JOIN labels l ON l.id = s.label_id ORDER BY s.seq')) put(labels, l.save_id, l.name);
    const d = this.data, home = new Map(this.db.all('SELECT b.save_id, b.collection_id, c.trashed_at FROM boards b JOIN collections c ON c.id = b.collection_id').map((b) => [b.save_id, b]));
    d.items = []; d.trash = []; d.boards = []; this.seq = new Map();
    for (const r of this.db.all('SELECT * FROM saves ORDER BY saved_at DESC, seq DESC')) { this.seq.set(r.id, r.seq); this._sort(modern(itemOf(r, pointers.get(r.id), labels.get(r.id))), home); }
    d.trash.sort((a, b) => b.deletedAt.localeCompare(a.deletedAt));
  }
  // Notes from 1.4 (and from another computer that still has them so) become Markdown, once (lib/oldnotes.js). If it can't
  // be written now, they are still read that way, and written another time.
  _modernNotes() {
    const old = () => this.db.all("SELECT * FROM saves WHERE kind IN ('note', 'colour', 'text') AND json_extract(extra, '$.md') IS NULL");
    try {
      if (!old().length) return;
      this.db.tx(() => {
        for (const r of old()) {
          const was = itemOf(r), { text, title } = modern(was), { noteKind, ...extra } = JSON.parse(r.extra); // eslint-disable-line no-unused-vars
          this.db.run('UPDATE saves SET body = ?, title = ?, extra = ? WHERE id = ?', text, title, JSON.stringify({ ...extra, md: true }), r.id);
        }
        if (!this.stuck && !this.fresh) this.db.setMeta('ahead', true);
      });
      if (!this.stuck && !this.fresh) { this.ahead = true; this._sendSoon(); }
    } catch {}
  }
  _sort(item, home) {
    const d = this.data;
    if (item.kind !== 'board') { (item.deletedAt ? d.trash : d.items).push(item); return; }
    const b = home.get(item.id); item.collections = b ? [b.collection_id] : [];
    if (!item.deletedAt) d.boards.push(item); else if (!b || !b.trashed_at) d.trash.push(item); // one that went with its collection comes back with it
  }

  _readCollections() {
    const info = {}, collections = [], widgetHidden = [], gone = [];
    for (const r of this.db.all('SELECT * FROM collections ORDER BY position, id')) {
      if (r.trashed_at) { gone.push(r); continue; }
      collections.push(r.id); info[r.id] = infoOfRow(r);
      if (JSON.parse(r.extra).hidden) widgetHidden.push(r.id);
    }
    const last = this.db.meta('lastCollection') || '';
    this.info = info;
    // In the trash: the ones that were deleted themselves. What went with them is inside.
    const at = new Map(gone.map((r) => [r.id, r.trashed_at]));
    const inside = (id, when) => [id, ...gone.filter((r) => r.parent_id === id && r.trashed_at === when).flatMap((r) => inside(r.id, when))];
    const goneCollections = gone.filter((r) => at.get(r.parent_id) !== r.trashed_at).map((r) => {
      const ids = inside(r.id, r.trashed_at), n = (sql) => ids.reduce((s, id) => s + this.db.get(sql, id).n, 0);
      return { id: r.id, name: r.name, ids, at: r.trashed_at, color: r.colour || undefined, saves: n('SELECT COUNT(*) AS n FROM collection_saves WHERE collection_id = ?'), boards: n('SELECT COUNT(*) AS n FROM boards WHERE collection_id = ?') };
    }).sort((a, b) => b.at.localeCompare(a.at));
    this.data = { ...this.data, version: 3, collections, widgetHidden, lastCollection: collections.includes(last) ? last : '', goneCollections };
  }

  /** Reads these saves again, after something other than this file changed them. */
  _reread(ids) {
    const want = new Set(ids), d = this.data, out = (l) => l.filter((i) => !want.has(i.id)), home = new Map(), got = [];
    d.items = out(d.items); d.trash = out(d.trash); d.boards = out(d.boards);
    for (const id of want) {
      const r = this.db.get('SELECT * FROM saves WHERE id = ?', id); if (!r) { this.seq.delete(id); continue; }
      this.seq.set(id, r.seq);
      if (r.kind === 'board') { const b = this.db.get('SELECT b.save_id, b.collection_id, c.trashed_at FROM boards b JOIN collections c ON c.id = b.collection_id WHERE b.save_id = ?', id); if (b) home.set(id, b); }
      got.push(modern(itemOf(r, this.db.all('SELECT p.collection_id AS c FROM collection_saves p JOIN collections c ON c.id = p.collection_id WHERE p.save_id = ? AND c.trashed_at IS NULL ORDER BY p.seq', id).map((x) => x.c),
        this.db.all('SELECT l.name FROM save_labels s JOIN labels l ON l.id = s.label_id WHERE s.save_id = ? ORDER BY s.seq', id).map((x) => x.name))));
    }
    for (const i of got) { this._sort(i, home); this.touched.add(i.id); }
    const newest = (a, b) => (a.createdAt < b.createdAt ? 1 : a.createdAt > b.createdAt ? -1 : this.seq.get(b.id) - this.seq.get(a.id));
    d.items.sort(newest); d.boards.sort(newest); d.trash.sort((a, b) => b.deletedAt.localeCompare(a.deletedAt));
  }

  // ---------- changing something ----------
  /** One change, by the user or (`by`) an AI app. Write any SQL in `work`; docs/library.md says what this does around it.
   *  list: false keeps it out of Ctrl Z's list. Gives { result, back, id }. */
  change(label, work, { by = 'user', list = by === 'user' } = {}) {
    if (this.db.recording) return { result: work(), back: null, id: null };
    this._writable(); this._writeLater();
    const r = this._record(work);
    if (r.back) this._after(r.back, by, true);
    return { ...r, id: r.back && list && label ? this._step(label, r.back) : null };
  }

  /** Reverses what a change gave as `back`, also one kept as JSON. Gives a new `back`, to do it again. */
  undoBack(back, by = 'user') {
    this._writable(); this._writeLater();
    const r = this._record(() => this.db.putBack(back));
    if (r.back) this._after(r.back, by, true);
    return r.back;
  }

  _step(label, back) { const id = ++this.steps; this.did.push({ id, label, back }); if (this.did.length > STEPS) this.did.shift(); this.undid = []; return id; }
  lastDid() { const d = this.did[this.did.length - 1]; return d ? { id: d.id, label: d.label } : null; }
  /** Ctrl Z, or the Undo of one certain change. Null when there is nothing (any more). */
  undo(id) {
    const at = id == null ? this.did.length - 1 : this.did.findIndex((d) => d.id === id), d = this.did[at]; if (!d) return null;
    const back = this.undoBack(d.back);
    this.did.splice(at, 1); if (back) this.undid.push({ ...d, back });
    return { id: d.id, label: d.label };
  }
  redo() {
    const d = this.undid[this.undid.length - 1]; if (!d) return null;
    const back = this.undoBack(d.back);
    this.undid.pop(); if (back) this.did.push({ ...d, back });
    return { id: d.id, label: d.label };
  }

  /** Is there something on the disk? (A new library isn't until its first change.) */
  get kept() { return !this.fresh; }
  _writable() {
    if (this.stuck) throw new Error(this.stuck.newer ? this.stuck.message : `Pandora couldn't open your library safely, so it changes nothing. Close Pandora and open it again. (${this.stuck.message})`);
    if (this.fresh) this._try(() => { this.db = this.box.settleIn(this.db); this.fresh = false; this.ahead = false; this.first = true; });
  }
  _record(work, held) {
    const r = this._try(() => this.db.record(() => {
      const out = work();
      if (!this.ahead) this.db.setMeta('ahead', true); // the folder's copy is older now (box.js)
      return out;
    }), held);
    this.ahead = true;
    if (this.first) { this.first = false; try { this.send(); } catch { this._sendSoon(); } } else this._sendSoon();
    return r;
  }
  // A full disk or a file that can't be written is said in words, and once more when it works again. held: another program
  // has the file, and the caller tries again by itself.
  _try(work, held = () => false) {
    try { const r = work(); if (this.writeError) { this.writeError = null; this.onWriteError(null); } return r; } catch (e) {
      const code = (e.errcode || 0) & 255;
      if (!code || code === 1 || code === 19 || (HELD.has(code) && held())) throw e; // 1 and 19 are mistakes in the change, not in the disk
      e.code = code === 13 ? 'ENOSPC' : e.code;
      this.writeError = e; this.onWriteError(e);
      throw Object.assign(new Error(code === 13 ? 'Your disk is full, so Pandora couldn\'t save this. Free up some space and it will save again.' : `Pandora couldn't write to your library (${e.message})`), { code: e.code });
    }
  }

  // What changed, from the rows themselves: memory follows (reread), and every window hears of it.
  _after(back, by, reread) {
    const ids = (...t) => [...new Set(back.filter((b) => t.includes(b.tbl)).map((b) => b.id))];
    const colls = ids('collections'), saves = ids('saves', 'save_labels'), boards = ids('boards', 'placements'), pointers = new Map();
    for (const b of back) if (b.tbl === 'collection_saves') { if (!pointers.has(b.also)) pointers.set(b.also, new Set()); pointers.get(b.also).add(b.id); }
    if (colls.length || ids('boards').length || back.some((b) => b.tbl === 'meta')) this._readCollections();
    if (reread) {
      // A collection that went to the trash, came back or went for good: everything in it says so.
      if (back.some((b) => b.tbl === 'collections' && (/"trashed_at"=/.test(b.sql) || !/^UPDATE/.test(b.sql)))) { this._read(); this.touchAll = true; }
      else { const some = new Set([...saves, ...ids('boards'), ...[...pointers.values()].flatMap((s) => [...s])]); if (some.size) this._reread(some); }
    }
    if (colls.length) this.onChange({ type: 'collections', ids: colls, by });
    for (const [collectionId, s] of pointers) this.onChange({ type: 'pointers', collectionId, saveIds: [...s], by });
    if (saves.length) this.onChange({ type: 'saves', ids: saves, by });
    for (const id of new Set(back.filter((b) => b.tbl === 'saves' && /^UPDATE saves SET id=id,(?:"kind"='[a-z]*',)?"(title|body)"=/.test(b.sql)).map((b) => b.id))) { const r = this.db.get("SELECT version FROM saves WHERE id = ? AND kind IN ('note', 'colour', 'text')", id); if (r) this.onChange({ type: 'note', id, version: r.version, by }); }
    for (const id of boards) this.onChange({ type: 'board', id, by });
    if (back.some((b) => b.tbl === 'meta' && b.id === 'current')) this.onChange({ type: 'current', id: (this.current() || {}).id || null });
  }

  /** About to change this save in memory. Call it first. */
  _touch(id) { if (this.later.has(id)) { try { this._writeLater(); } catch {} } this.touched.add(id); this.unsaved.add(id); }

  // Writes the saves that changed in memory. If the disk is full (or the file can't be written), the change stays in
  // memory and the next write tries again; onWriteError tells the app so it can say so.
  // label: what Ctrl Z calls it; without one it isn't on that list. back: another way to undo it.
  _save(label, back) {
    clearTimeout(this._soon); this._soon = null;
    const ids = [...new Set([...this.unsaved, ...this.later])];
    if (this.db.recording) { this._write(ids); this.unsaved.clear(); this.later.clear(); return null; }
    this._writable();
    const last = this.data.lastCollection || null; let waits = false;
    try {
      const r = this._record(() => { this._write(ids); if (last !== this.db.meta('lastCollection')) this.db.setMeta('lastCollection', last); }, () => (waits = (this.held = (this.held || 0) + 1) <= 8));
      this.held = 0; this.unsaved.clear(); this.later.clear();
      if (!r.back) return null;
      this._after(r.back, 'user', false);
      return label ? this._step(label, back || r.back) : null;
    } catch (e) {
      if (!waits) throw e;
      this._saveSoon(600); return null; // another program has the file for a moment: the change is safe in memory. Only a file that stays locked is an error
    }
  }
  _write(ids) {
    if (!ids.length) return;
    const all = ids.length > 20 ? new Map([...this.data.items, ...this.data.trash].map((i) => [i.id, i])) : null, is = (id) => (i) => i.id === id;
    for (const id of ids) {
      const item = all ? all.get(id) : this.data.items.find(is(id)) || this.data.trash.find(is(id)); if (!item) continue;
      writeItem(this.db, item);
      if (!this.seq.has(id)) this.seq.set(id, this.db.get('SELECT seq FROM saves WHERE id = ?', id).seq);
    }
  }
  _writeLater() { if (this.unsaved.size || this.later.size) this._save(); }
  _saveLater(id) { this.touched.add(id); this.later.add(id); this._saveSoon(); }

  // Background results (thumbnails, text, sizes, colours) arrive one save at a
  // time, thousands of them for a big library. They're grouped into one write
  // every couple of seconds.
  _saveSoon(ms = 2000) {
    if (this._soon) return;
    this._soon = setTimeout(() => { this._soon = null; try { this._save(); } catch {} }, ms);
    if (this._soon.unref) this._soon.unref();
  }

  // The copy in the library folder: a few seconds after a change, at most every half minute while there are more.
  _sendSoon() {
    if (this._send) return;
    this._send = setTimeout(() => { this._send = null; try { this.send(); } catch { this._sendSoon(); } }, Date.now() - (this.sentAt || 0) < 30000 ? 30000 : 4000);
    if (this._send.unref) this._send.unref();
  }
  send() {
    clearTimeout(this._send); this._send = null; this.sentAt = Date.now();
    if (this.fresh || this.stuck || (!this.ahead && fs.existsSync(this.file))) return;
    if (this.box.send(this.db)) { this._read(); this.touchAll = true; this.onChange({ type: 'collections', ids: [], by: 'user' }); } // another computer's saves came along
    this.ahead = false;
  }

  // Anything waiting is written now (on quit, before a backup, before a switch), the folder's copy too.
  flush() {
    if (this.stuck) return;
    for (let n = 0; (this.unsaved.size || this.later.size) && n < 9; n++) this._save();
    this.send();
  }
  /** Before the folder is moved or another library opens. */
  close() { if (this.closed) return; this.closed = true; clearTimeout(this._soon); clearTimeout(this._send); try { this.flush(); } finally { clearTimeout(this._send); this.db.close(); if (this.stuck) drop(`${this.box.live}.look`); } }

  // What changed since the last call: { all: true } or { ids: Set }.
  takeChanges() {
    const r = this.touchAll ? { all: true } : { ids: this.touched };
    this.touched = new Set(); this.touchAll = false;
    return r;
  }

  // Everything but the saves: the collections in the order every list shows them, and what each one has.
  outline() {
    const info = this.info;
    let collections = this.data.collections;
    // Pinned ones first (the newest pin on top), then projects. What sits in one follows it, so every list shows them together.
    const pin = (c) => (info[c] && info[c].pinned) || '', first = (c) => (info[c] && info[c].project ? 0 : 1);
    collections = [...collections.filter(pin).sort((a, b) => (pin(a) < pin(b) ? 1 : -1)), ...collections.filter((c) => !pin(c))];
    const kids = new Map();
    for (const c of collections) { const up = (info[c] && info[c].parent) || ''; if (!kids.has(up)) kids.set(up, []); kids.get(up).push(c); }
    const walk = (c) => [c, ...(kids.get(c) || []).flatMap(walk)];
    const mains = kids.get('') || [];
    collections = [...mains.filter(pin), ...mains.filter((c) => !pin(c)).sort((a, b) => first(a) - first(b))].flatMap(walk);
    const { version, widgetHidden, lastCollection, boards, goneCollections } = this.data;
    return { version, collections, widgetHidden, lastCollection, info, boards, goneCollections, current: this.current() };
  }

  snapshot() { return JSON.parse(JSON.stringify({ ...this.data, ...this.outline() })); }

  /** The name people see. */
  labelOf(id) { return (this.info[id] || {}).name || id; }

  // An uploaded cover, as a small picture. Returns what to store as the collection's cover.
  addCover(buffer, ext) {
    fs.mkdirSync(this.coverDir, { recursive: true });
    const file = `${Date.now().toString(36)}${crypto.randomBytes(3).toString('hex')}.${String(ext || 'jpg').replace(/[^a-z0-9]/gi, '').toLowerCase().slice(0, 5) || 'jpg'}`;
    fs.writeFileSync(path.join(this.coverDir, file), buffer);
    return 'u' + file;
  }
  coverPath(file) { return path.join(this.coverDir, path.basename(String(file || ''))); }

  // Covers nobody uses go after a month, like pictures taken out of a note: until then Undo and the trash can want them.
  sweepCovers(now = Date.now()) {
    if (this.fresh || this.stuck || this.recovered) return;
    let files; try { files = fs.readdirSync(this.coverDir); } catch { return; }
    const used = new Set(this.db.all("SELECT cover FROM collections WHERE cover LIKE 'u%'").map((c) => c.cover.slice(1)));
    for (const f of files) try { if (!used.has(f) && now - fs.statSync(this.coverPath(f)).mtimeMs > UNUSED_DAYS * 86400000) fs.unlinkSync(this.coverPath(f)); } catch {}
  }

  // ---------- pictures inside notes ----------
  // Named after what is in it, so the same picture in two notes is one file. small: a little one for the cards.
  addNotePicture(buffer, ext, small) {
    ext = String(ext || '').toLowerCase();
    if (!buffer || !buffer.length || !NOTE_PICTURE.test(ext)) throw new Error('That file isn’t a picture Pandora can read');
    const name = `${crypto.createHash('sha1').update(buffer).digest('hex').slice(0, 24)}.${ext}`, file = this.notePath(name);
    fs.mkdirSync(path.join(this.noteDir, 'thumbs'), { recursive: true });
    if (fs.existsSync(file)) this._touchPicture(name);
    else { const part = `${file}.part`; fs.writeFileSync(part, buffer); swap(part, file); }
    if (small && small.length) fs.writeFileSync(this.notePath(name, true), small);
    return name;
  }

  notePath(name, small = false) { const f = path.basename(String(name || '')); return small ? path.join(this.noteDir, 'thumbs', `${f}.webp`) : path.join(this.noteDir, f); }

  _touchPicture(name) { try { const now = new Date(); fs.utimesSync(this.notePath(name), now, now); } catch {} }

  /** Every picture a note uses, Trash included. */
  _notePictures() { return new Set([...this.data.items, ...this.data.trash].flatMap((i) => (i.kind === 'note' ? picturesIn(i.text) : []))); }

  _dropPictures(names) {
    for (const n of names) for (const small of [false, true]) { try { fs.unlinkSync(this.notePath(n, small)); } catch {} }
  }

  // Pictures taken out of their note (or put in one that was never saved) go after a month, counted from when they were
  // taken out. Never when the library didn't open cleanly: its notes may be missing, and their pictures are still wanted.
  sweepNotePictures(now = Date.now()) {
    if (this.recovered || this.fresh || this.stuck) return 0;
    let files; try { files = fs.readdirSync(this.noteDir, { withFileTypes: true }).filter((f) => f.isFile()).map((f) => f.name); } catch { return 0; }
    const used = files.length ? this._notePictures() : null;
    const gone = files.filter((f) => { try { return !used.has(f) && now - fs.statSync(this.notePath(f)).mtimeMs > UNUSED_DAYS * 86400000; } catch { return false; } });
    this._dropPictures(gone);
    return gone.length;
  }

  _find(id) { return this.data.items.find((i) => i.id === id) || null; }

  // What looks private in a save (passwords, keys, card numbers) across its
  // title, link, text and notes. `masked` is the person's choice: true = hidden
  // behind dots until shown, false = they said keep it visible, absent = not asked yet.
  // `bare` holds what they left readable in a masked note, `whole` means that all of its words are hidden.
  _scan(item) {
    const kinds = kindsOf(item); tidyMask(item);
    if (kinds.length) item.sensitive = kinds; else delete item.sensitive;
    return kinds;
  }

  // Something new in a save. Passwords, cards, IDs and the like are masked at once; a phone number or an address stays
  // readable until the person says so. What was in it before (`had`) keeps what they chose for it, also when they
  // correct it: a new number in the place of an old one is as hidden, or as readable, as the old one was.
  _judge(item, had) {
    if (item.whole) return;
    const now = partsOf(item);
    if (item.kind !== 'note') { if (item.masked === undefined && now.some((p) => !had.some((h) => h.id === p.id))) item.masked = true; return; }
    const open = item.masked === true ? had.filter((p) => (item.bare || []).includes(p.id)) : had;
    const gone = had.filter((h) => !now.some((p) => p.id === h.id));
    const reads = (p) => {
      if (had.some((h) => h.id === p.id)) return open.some((h) => h.id === p.id);
      const at = gone.findIndex((h) => h.kind === p.kind);
      return at < 0 ? !isSure(p.kind) : open.includes(gone.splice(at, 1)[0]);
    };
    const bare = now.filter(reads).map((p) => p.id);
    if (bare.length < now.length) { item.masked = true; item.bare = bare; }
    else if (item.masked === true && had.length) delete item.masked; // the private part was taken out: nothing left to hide
  }

  // ---------- items ----------
  // buffer: image bytes (optional).
  // meta: {kind, url, site, title, collection | collections, ext, width, height, palette, tone, color}
  // videoFile: {buffer, ext}, or {id, name} for one that keepFile already put in the folder.
  addItem(meta, buffer, videoFile) {
    const id = (videoFile && videoFile.name && videoFile.id) || newId();
    let video = (videoFile && videoFile.name) || null;
    if (videoFile && videoFile.buffer && videoFile.buffer.length) {
      video = `${id}.${String(videoFile.ext || 'mp4').replace(/[^a-z0-9]/gi, '').toLowerCase() || 'mp4'}`;
      fs.writeFileSync(path.join(this.imgDir, video), videoFile.buffer);
    }
    let image = null;
    if (buffer && buffer.length) {
      const ext = (meta.ext || 'png').replace(/[^a-z0-9]/gi, '').toLowerCase() || 'png';
      image = `${id}.${ext}`;
      fs.writeFileSync(path.join(this.imgDir, image), buffer);
    }
    const wanted = Array.isArray(meta.collections) ? meta.collections : (meta.collection ? [meta.collection] : []);
    const collections = [...new Set(wanted.filter((c) => c && c !== UNSORTED).map((c) => this.idOf(c) || this.addCollection(c)))];
    const item = {
      id,
      kind: meta.kind === 'image' ? 'image' : meta.kind === 'note' ? 'note' : 'link',
      url: meta.url || null,
      site: meta.site || null,
      title: (meta.title || '').slice(0, 200),
      comments: [],
      collections,
      image,
      width: meta.width || null,
      height: meta.height || null,
      thumb: null,
      text: meta.kind === 'note' ? (meta.md ? String(meta.text || '') : toMarkdown(meta.text)).slice(0, NOTE_MAX) : null, // a note's words, or words read from the image (null = not read yet)
      palette: Array.isArray(meta.palette) ? meta.palette.slice(0, 5) : [],
      tone: meta.tone || null,
      color: meta.color || null,
      isVideo: !!(meta.isVideo || video),
      video, // the clip itself, when the site offered a file we could keep
      createdAt: new Date().toISOString()
    };
    if (item.kind === 'note') { item.md = true; if (!item.title) item.title = noteTitle(item.text); } // N1, N2
    if (video && (meta.media === 'video' || meta.media === 'sound')) {
      item.media = meta.media; item.length = meta.length || null; item.bytes = meta.bytes || null;
      if (meta.wave) item.wave = meta.wave;
      if (meta.cant) item.cant = true;
      if (!image) item.text = ''; // no picture to read words from
    }
    const tags = cleanTags(meta.tags);
    if (tags.length) item.tags = tags;
    if (typeof meta.masked === 'boolean') { item.masked = meta.masked; item.whole = !partsOf(item).length; } else this._judge(item, []);
    this._scan(item);
    if (meta.addedBy) item.addedBy = item.owner = meta.addedBy;
    this.data.items.unshift(item);
    this._touch(id);
    this.data.lastCollection = collections[0] || '';
    // Undone, it waits in the trash: its files are there already.
    this._save('Save', [{ tbl: 'saves', id, also: null, sql: `UPDATE saves SET trashed_at = '${item.createdAt}' WHERE id = '${id}'` }]);
    this._collected(collections);
    return item;
  }

  /** Copies a video or sound into the folder, for addItem. It only gets its name once all of it is there. */
  async keepFile(from, ext) {
    const id = newId(), name = `${id}.${ext}`, to = path.join(this.imgDir, name), part = `${to}.part`;
    try { await fs.promises.copyFile(from, part); await fs.promises.rename(part, to); }
    catch (e) { await fs.promises.unlink(part).catch(() => {}); throw e; }
    return { id, name };
  }

  updateItem(id, patch) {
    const item = this._find(id);
    if (!item) return null;
    this._touch(id);
    const said = `${item.title}\n${item.text}`;
    if (typeof patch.title === 'string') item.title = patch.title.slice(0, 200);
    if (typeof patch.url === 'string' && item.kind !== 'link') item.url = patch.url.trim().slice(0, 2000) || null;
    if (Array.isArray(patch.collections)) item.collections = [...new Set(patch.collections.filter((c) => this.data.collections.includes(c)))];
    if (patch.analysis) Object.assign(item, { palette: patch.analysis.palette || [], tone: patch.analysis.tone || null, color: patch.analysis.color || null });
    if (typeof patch.text === 'string' && item.kind === 'note') {
      const had = picturesIn(item.text), known = partsOf(item);
      item.text = patch.text.slice(0, NOTE_MAX);
      this._judge(item, known);
      if (had.length) { const has = picturesIn(item.text); had.filter((p) => !has.includes(p)).forEach((p) => this._touchPicture(p)); }
    }
    if (typeof patch.masked === 'boolean') {
      if (patch.masked && item.masked !== true) { item.bare = []; item.whole = item.kind === 'note' && !partsOf(item).length; }
      item.masked = patch.masked;
    }
    if (Array.isArray(patch.bare)) item.bare = [...new Set(patch.bare.filter((x) => typeof x === 'string'))];
    if ('pinned' in patch) { const at = pinAt(patch.pinned); if (at) item.pinned = at; else delete item.pinned; }
    if (item.kind === 'note' && said !== `${item.title}\n${item.text}`) { item.editedAt = new Date().toISOString(); delete item.owner; } // N7: an AI app's note they change is theirs
    this._scan(item);
    if (Object.keys(patch).every((k) => k === 'analysis')) { this.unsaved.delete(id); this._saveLater(id); } else this._save(labelFor(patch, item));
    return item;
  }

  /** Tags on several saves at once, in one write. Returns the saves it changed, each with the tags it had, for Undo. */
  tagItems(ids, { add = [], remove = [], set } = {}) {
    const on = cleanTags(add), off = new Set(cleanTags(remove)), want = new Set(ids || []), was = {};
    for (const item of this.data.items) {
      if (!want.has(item.id)) continue;
      const had = item.tags || [], next = cleanTags(set ? set[item.id] : [...had.filter((t) => !off.has(t)), ...on]);
      if (next.join() === had.join()) continue;
      was[item.id] = had; this._touch(item.id);
      if (next.length) item.tags = next; else delete item.tags;
    }
    if (Object.keys(was).length) this._save('Labels');
    return was;
  }

  /** Every tag there is, a collection's too, the most used first. For Bubble, whose window doesn't get the saves. */
  allTags() {
    const n = new Map(), of = {};
    for (const c of this.data.collections) { of[c] = this.info[c].tags || []; for (const t of of[c]) n.set(t, 0); }
    for (const i of this.data.items) for (const t of new Set([...(i.tags || []), ...i.collections.flatMap((c) => of[c] || [])])) n.set(t, (n.get(t) || 0) + 1);
    return [...n.keys()].sort((a, b) => n.get(b) - n.get(a) || a.localeCompare(b));
  }

  /** It came in through the Shelf or Bubble, just now or at `at`. null: it was taken off that list. */
  came(ids, how, at = Date.now()) {
    let changed = false;
    for (const id of ids) {
      const item = this._find(id);
      if (!item || (at === null && !(item.via && item.via[how]))) continue;
      const { [how]: _, ...via } = item.via || {}; // eslint-disable-line no-unused-vars
      if (at !== null) via[how] = at;
      if (Object.keys(via).length) item.via = via; else delete item.via;
      this._saveLater(id); changed = true;
    }
    return changed;
  }

  // Background results (thumbnail file, text read from the image).
  setMeta(id, patch) {
    const item = this._find(id);
    if (!item) return null;
    if (typeof patch.thumb === 'string') item.thumb = path.basename(patch.thumb);
    if (typeof patch.text === 'string' && item.kind !== 'note') {
      const first = item.text === null, had = partsOf(item);
      item.text = patch.text.slice(0, 4000);
      // read right after it was saved: masked like anything else. An older picture is only asked about, in Details.
      if (first && Date.now() - Date.parse(item.createdAt) < JUST_SAVED) this._judge(item, had);
    }
    this._scan(item);
    this._saveLater(id);
    return item;
  }

  // Saves from older versions can lack their picture's size. The gallery lays
  // cards out from the stored size, so fill it in once.
  // measure(file) returns {width, height} or null. Returns how many changed.
  // measure(file) returns {width, height} or null; before() runs once, just
  // before the first change (the caller backs the library up there).
  // Returns how many saves got a size.
  backfillSizes(measure, before = () => {}) {
    const found = [];
    for (const it of this.missingSizes()) {
      const s = measure(this.imagePath(it.image));
      if (s && s.width > 0 && s.height > 0) found.push([it, s]);
    }
    if (!found.length) return 0;
    before();
    return this.applySizes(found);
  }

  // The saves (and Trash) with a picture but no stored size.
  missingSizes() { return [...this.data.items, ...(this.data.trash || [])].filter((it) => it.image && !(it.width > 0 && it.height > 0)); }

  // found: [[item, {width, height}]] from missingSizes. One write for all of them.
  applySizes(found) {
    for (const [it, s] of found) { it.width = s.width; it.height = s.height; this._touch(it.id); }
    this._save();
    return found.length;
  }

  setInCollection(id, name, on) {
    const item = this._find(id);
    if (!item || !this.data.collections.includes(name)) return null;
    this._touch(id);
    item.collections = item.collections.filter((c) => c !== name);
    if (on) item.collections.push(name);
    this._save(on ? `Add to ${this.labelOf(name)}` : `Remove from ${this.labelOf(name)}`);
    return item;
  }

  // box: the part of the picture a comment is about, as [left, top, width, height] out of 1.
  // A comment is known by the time it was made, which no two on one save share.
  addComment(id, text, box, at) {
    const item = this._find(id);
    text = String(text || '').trim().slice(0, 2000);
    if (!item || !text) return null;
    this._touch(id);
    let when = at && !Number.isNaN(Date.parse(at)) ? new Date(at) : new Date();
    while (item.comments.some((c) => c.at === when.toISOString())) when = new Date(when.getTime() + 1);
    const part = cleanBox(box), had = partsOf(item);
    item.comments.push({ text, at: when.toISOString(), ...(part ? { box: part } : {}) });
    item.comments.sort((a, b) => String(a.at).localeCompare(String(b.at)));
    this._judge(item, had); // something private in a comment is hidden like anywhere else in a save
    this._scan(item);
    this._save('Comment');
    return item;
  }

  updateComment(id, at, patch) {
    const item = this._find(id);
    const c = item && item.comments.find((x) => x.at === at);
    if (!c || !patch) return null;
    this._touch(id);
    const text = typeof patch.text === 'string' ? patch.text.trim().slice(0, 2000) : '';
    const had = partsOf(item);
    if (text) { c.text = text; this._judge(item, had); }
    const part = cleanBox(patch.box);
    if (part) c.box = part;
    this._scan(item);
    this._save('Edit a comment');
    return item;
  }

  deleteComment(id, at) {
    const item = this._find(id);
    if (!item) return null;
    this._touch(id);
    item.comments = item.comments.filter((c) => c.at !== at);
    this._scan(item);
    this._save('Delete a comment');
    return item;
  }

  /** A link's picture and title from its page again. The old picture's files stay for Ctrl Z, until the save goes for good
   *  (`looks`). A title that somebody wrote stays too. */
  newLook(id, { title, buffer, ext, width, height, small, palette, tone, color }) {
    const item = this._find(id); if (!item) return null;
    const name = `${id}-${Date.now().toString(36)}`, file = `${name}.${String(ext || 'png').replace(/[^a-z0-9]/gi, '').toLowerCase() || 'png'}`;
    fs.writeFileSync(path.join(this.imgDir, file), buffer); fs.writeFileSync(this.thumbPath(`${name}.jpg`), small);
    this._touch(id); item.looks = [...(item.looks || []), item.image, file].filter(Boolean);
    Object.assign(item, { image: file, thumb: `${name}.jpg`, width, height, palette: palette || [], tone: tone || null, color: color || null, text: null }, title && (!item.title || item.title === item.site) ? { title: title.slice(0, 200) } : {});
    this._save('Refresh the preview');
    return item;
  }

  // Delete moves a save to Trash. Its files stay until it's deleted for good.
  deleteItem(id) { this.deleteItems([id]); }
  deleteItems(ids) {
    const at = new Date().toISOString(), its = ids.filter((id) => this._find(id) || this.data.boards.some((b) => b.id === id));
    return its.length ? this.change(its.length > 1 ? `Delete ${its.length} saves` : 'Delete', () => its.forEach((id) => this.db.run('UPDATE saves SET trashed_at = ? WHERE id = ?', at, id))).id : null;
  }

  restoreItems(ids) {
    const want = new Set(ids || []), back = this.data.trash.filter((i) => want.has(i.id));
    if (back.length) this.change('Restore', () => back.forEach((i) => this.db.run('UPDATE saves SET trashed_at = NULL WHERE id = ?', i.id)));
    return back.length;
  }

  // Gone for good: out of Trash, and its image and thumbnail are removed.
  purgeItems(ids) {
    const want = new Set(ids || []);
    const gone = this.data.trash.filter((i) => want.has(i.id));
    if (!gone.length) return 0;
    this.change(null, () => gone.forEach((i) => this._forget('saves', i.id)));
    for (const item of gone) {
      for (const f of item.looks || []) for (const at of [this.imagePath(f), this.thumbPath(f.replace(/\.\w+$/, '.jpg'))]) { try { fs.unlinkSync(at); } catch {} }
      if (item.image) { try { fs.unlinkSync(path.join(this.imgDir, item.image)); } catch {} }
      if (item.thumb) { try { fs.unlinkSync(path.join(this.thumbDir, item.thumb)); } catch {} }
      if (item.video) { try { fs.unlinkSync(path.join(this.imgDir, item.video)); } catch {} }
    }
    const pics = gone.flatMap((i) => (i.kind === 'note' ? picturesIn(i.text) : []));
    if (pics.length) { const used = this._notePictures(); this._dropPictures(pics.filter((p) => !used.has(p))); }
    return gone.length;
  }
  // Another computer's copy of the library never brings it back.
  _forget(table, id) { this.db.run(`DELETE FROM ${table} WHERE id = ?`, id); this.db.run('INSERT OR IGNORE INTO gone VALUES (?)', id); }

  // Trash older than `days` is deleted for good.
  purgeExpired(days, now = Date.now()) {
    const ms = Math.max(1, Number(days) || 30) * 86400000;
    const old = this.data.goneCollections.filter((c) => now - Date.parse(c.at) >= ms);
    if (old.length) this.purgeCollections(old.map((c) => c.id));
    return this.purgeItems(this.data.trash.filter((i) => now - Date.parse(i.deletedAt) >= ms).map((i) => i.id)) + old.length;
  }

  findByUrl(url) {
    if (!url) return null;
    const key = (u) => String(u || '').replace(/^https?:\/\/(www\.)?/i, '').replace(/[?#].*$/, '').replace(/\/+$/, '').toLowerCase();
    const k = key(url);
    return this.data.items.find((i) => i.url && key(i.url) === k) || null;
  }

  imagePath(file) {
    const safe = path.basename(String(file || ''));
    return path.join(this.imgDir, safe);
  }

  thumbPath(file) {
    return path.join(this.thumbDir, path.basename(String(file || '')));
  }
}

Object.assign(Library.prototype, require('./collections'), require('./boardtools'), require('./notedesk').methods);

Library.prototype.suggest = function (text) {
  const now = this.current(); if (now) return now.id; // Collect here comes before a guess
  // Not the ones deep in a project: a template brings dozens of short names ("Tech", "Menus") nobody chose yet.
  const names = this.outline().collections.filter((c) => !this.info[c].project && !this.info[c].rule && !this._up(this._up(c)));
  const shown = names.map((c) => this.labelOf(c)), hit = suggestCollection(text, shown);
  return hit ? names[shown.indexOf(hit)] : null;
};

// Guess a collection from a title / site so the widget can pre-pick one.
// First a collection whose name appears in the text, then a few keyword rules
// matched against whatever the user's collections are called.
function suggestCollection(text, collections) {
  const t = String(text || '').toLowerCase();
  if (!t.trim()) return null;
  const words = (s) => s.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 2);
  for (const c of collections) {
    const ws = words(c).map((w) => w.replace(/s$/, ''));
    if (ws.length && ws.some((w) => new RegExp(`\\b${w}`).test(t))) return c;
  }
  const rules = [
    [/\b(ui|ux|interface|screen|app|dashboard)\b/, /\b(ui|ux|app|dashboard|website|web design|landing|interface|mobile|saas|screen|figma|dribbble|component|onboarding|checkout|pricing)\b/],
    [/\b(brand|branding|identity|logo|packaging)\b/, /\b(brand|branding|logo|identity|packaging|logotype|mark|label design|stationery)\b/],
    [/\b(type|typography|font|lettering)\b/, /\b(type|typography|font|typeface|lettering|specimen|serif|grotesk|calligraphy)\b/],
    [/\b(illustration|drawing|sketch)\b/, /\b(illustration|illustrator|drawing|sketch|character|vector art|doodle)\b/],
    [/\b(art|artwork|poster|print|3d)\b/, /\b(art|artwork|painting|poster|collage|risograph|print|abstract|photography|3d|render)\b/]
  ];
  for (const [nameRe, textRe] of rules) {
    if (!textRe.test(t)) continue;
    const hit = collections.find((c) => nameRe.test(c.toLowerCase()));
    if (hit) return hit;
  }
  return null;
}

module.exports = { Library, suggestCollection, DEFAULT_COLLECTIONS, UNSORTED };
