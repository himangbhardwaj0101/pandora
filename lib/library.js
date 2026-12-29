// Pandora library — everything lives in one folder:
//   <root>/pandora.json        collections + items
//   <root>/images/<id>.<ext>   the saved image files
//   <root>/images/collections.json   what a collection sits in, its tags, cover and colour, and whether it is a project
//   <root>/images/covers/      pictures uploaded as covers
//   <root>/images/notes/       pictures inside notes, with small ones for the cards in thumbs/
//
// Those last three are kept beside pandora.json, not in it: version 1.3.0 rewrites pandora.json with only
// what it knows, but leaves other files alone (and backs up everything in images/), so nothing is lost
// by going back to it and forward again.
//
// A collection's name in pandora.json is its key: there is never a second one like it, so version 1.3.0 (which knows
// only that name) can always tell them apart. The same name may be used in two places, though: the second one is
// kept as "Buttons (Components)" there, and the name people see, "Buttons", is in collections.json (labelOf).
//
// A project is a collection with other collections in it: project, collection, sub-collection. Outside a project a
// collection has sub-collections and nothing deeper.
//
// A save can sit in any number of collections. A save with no collection is
// "Unsorted" (a virtual collection, never stored in the list).
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { isSure, kindsIn, partsOf, sureIn } = require('./sensitive');
const { cleanTags, COLL_TAGS } = require('./tags');
const { picturesIn } = require('./notes');

const DEFAULT_COLLECTIONS = ['UI', 'Branding', 'Typography', 'Illustration', 'Artwork'];
const UNSORTED = 'Unsorted';
const NOTE_MAX = 200000; // characters in one note
const NOTE_PICTURE = /^(png|jpe?g|gif|webp|bmp|avif)$/;
const UNUSED_DAYS = 30; // how long a picture taken out of a note is kept

const COVER = /^(b\d{1,2}|k[\w-]{1,40}|u[\w-]{1,40}\.[a-z0-9]{1,5})$/; // one of ours, a save, or an upload
function cleanBox(b) {
  if (!Array.isArray(b) || b.length !== 4 || !b.every((n) => Number.isFinite(n))) return null;
  const r = (n) => Math.round(n * 1e4) / 1e4, in1 = (n) => Math.min(1, Math.max(0, n));
  const x = in1(b[0]), y = in1(b[1]), w = Math.min(1 - x, b[2]), h = Math.min(1 - y, b[3]);
  return w > 0 && h > 0 ? [r(x), r(y), r(w), r(h)] : null;
}
const PROJECT = /^[a-z][a-z0-9-]{0,39}$/; // the template a project was made from, or "own"
const newId = () => Date.now().toString(36) + crypto.randomBytes(3).toString('hex');
/** A save's video or sound, with only what can be used. `media` without its file is no media at all. */
function mediaIn(i) {
  const on = typeof i.video === 'string' && ['video', 'sound'].includes(i.media), num = (v) => (Number.isFinite(v) && v > 0 ? v : null);
  return { media: on ? i.media : undefined, length: on ? num(i.length) : undefined, bytes: on ? num(i.bytes) : undefined, wave: on && Array.isArray(i.wave) ? i.wave.filter(Number.isFinite).slice(0, 200) : undefined, cant: on && i.cant === true ? true : undefined };
}
function cleanName(name) { return String(name || '').trim().slice(0, 40); }

// A pin is the moment it was made: true means now, a date keeps an old one (Undo), anything else is no pin.
const pinAt = (v) => (v === true ? new Date().toISOString() : typeof v === 'string' && !Number.isNaN(Date.parse(v)) ? v : null);

// Written and pushed all the way to the disk, so swapping it in can't leave an empty file after a power cut.
// Windows won't replace a file while another program has it open. OneDrive, a virus scanner or a backup does that for a
// blink, just after each write, so it is tried again for a quarter of a second.
const LOCKED = new Set(['EPERM', 'EACCES', 'EBUSY']);
function swap(from, to) {
  for (let i = 0; ; i++) {
    try { fs.renameSync(from, to); return; } catch (e) {
      if (!LOCKED.has(e.code) || i >= 10) throw e;
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 25);
    }
  }
}
function writeSafe(file, text) {
  fs.writeFileSync(file, text);
  const fd = fs.openSync(file, 'r+');
  try { fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
}

const JUST_SAVED = 15 * 60 * 1000;
const kindsOf = (item) => { const t = [item.title, item.url, item.text, ...(item.comments || []).map((c) => c.text)]; return item.kind === 'note' ? kindsIn(...t) : sureIn(...t); };
const asksIn = (item) => partsOf(item).filter((p) => !isSure(p.kind)).map((p) => p.id);
/** Only a masked note keeps these two, and only when they say something. */
function tidyMask(item) {
  if (item.kind !== 'note' || item.masked !== true || !item.whole) delete item.whole;
  if (item.kind !== 'note' || item.masked !== true || !item.bare?.length || item.whole) delete item.bare;
}

class Library {
  constructor(root) {
    this.root = root;
    this.imgDir = path.join(root, 'images');
    this.thumbDir = path.join(this.imgDir, 'thumbs');
    this.file = path.join(root, 'pandora.json');
    this.infoFile = path.join(this.imgDir, 'collections.json');
    this.coverDir = path.join(this.imgDir, 'covers');
    this.noteDir = path.join(this.imgDir, 'notes');
    fs.mkdirSync(this.thumbDir, { recursive: true });
    this.onWriteError = () => {};
    // Which saves changed since the app last sent the library to the gallery,
    // so it can send just those (see takeChanges); touchAll = send everything.
    this.touched = new Set();
    this.touchAll = false;
    this.data = this._load();
    this.info = this._loadInfo();
  }

  // Reads pandora.json. A file that is there but can't be read (cut short by
  // a crash, edited by hand) is never thrown away: Pandora falls back to the
  // copy from the write before (pandora.json.bak), and keeps the damaged file
  // as pandora.damaged-<time>.json so nothing is lost either way.
  _read() {
    const parse = (f) => { const d = JSON.parse(fs.readFileSync(f, 'utf8')); if (!d || typeof d !== 'object' || Array.isArray(d)) throw new Error('not a library'); return d; };
    if (!fs.existsSync(this.file)) {
      try { return parse(this.file + '.bak'); } catch { return null; }
    }
    try { return parse(this.file); } catch (e) {
      try { fs.copyFileSync(this.file, path.join(this.root, `pandora.damaged-${new Date().toISOString().replace(/[:.]/g, '-')}.json`)); } catch {}
      this.recovered = { reason: String(e && e.message || e) };
      try { const d = parse(this.file + '.bak'); this.recovered.from = 'backup'; return d; } catch {}
      this.recovered.from = 'nothing';
      return null;
    }
  }

  _load() {
    const d = this._read();
    if (!d) return { version: 2, collections: [...DEFAULT_COLLECTIONS], widgetHidden: [], items: [], trash: [], lastCollection: '' };
    let collections = Array.isArray(d.collections) ? d.collections.filter((c) => typeof c === 'string' && c && c !== UNSORTED) : [...DEFAULT_COLLECTIONS];
    // v1 used "Other" as the catch-all; it is now the virtual "Unsorted".
    collections = collections.filter((c) => c !== 'Other');
    collections = [...new Set(collections.map(cleanName).filter((c) => c && c !== UNSORTED))];
    // Every save gets a unique id, a string title and only fields of the right
    // type, so one bad entry can't stop the library opening or break the gallery.
    const seen = new Set();
    const str = (v) => (typeof v === 'string' ? v : null);
    const norm = (i, inTrash) => {
      let id = typeof i.id === 'string' && i.id ? i.id : (typeof i.id === 'number' ? String(i.id) : '');
      if (!id || seen.has(id)) id = (id || 'x') + '-' + crypto.randomBytes(3).toString('hex');
      seen.add(id);
      let cols = Array.isArray(i.collections) ? i.collections : (typeof i.collection === 'string' && i.collection ? [i.collection] : []);
      cols = cols.filter((c) => typeof c === 'string').map(cleanName).filter((c) => c && c !== 'Other' && c !== UNSORTED);
      if (inTrash !== true) cols.forEach((c) => { if (!collections.includes(c)) collections.push(c); }); // something in Trash never brings back a collection that was renamed or deleted
      let comments = Array.isArray(i.comments) ? i.comments.filter((c) => c && typeof c.text === 'string') : [];
      if (!comments.length && i.note) comments = [{ text: String(i.note), at: i.createdAt || new Date().toISOString() }];
      const { collection, note, ...rest } = i; // eslint-disable-line no-unused-vars
      const num = (v) => (Number.isFinite(v) && v > 0 ? v : null);
      const out = {
        thumb: null, text: null, ...rest, id,
        kind: ['image', 'note'].includes(i.kind) ? i.kind : 'link',
        title: typeof i.title === 'string' ? i.title : (i.title == null ? '' : String(i.title)),
        url: str(i.url), site: str(i.site), image: str(i.image) && path.basename(i.image), thumb: str(i.thumb) && path.basename(i.thumb), video: str(i.video) && path.basename(i.video),
        text: str(i.text),
        width: num(i.width), height: num(i.height),
        ...mediaIn(i),
        palette: Array.isArray(i.palette) ? i.palette.filter((c) => typeof c === 'string') : [],
        createdAt: typeof i.createdAt === 'string' && !isNaN(Date.parse(i.createdAt)) ? i.createdAt : new Date(0).toISOString(),
        collections: [...new Set(cols)], comments
      };
      const kinds = kindsOf(out), had = Array.isArray(i.sensitive) ? i.sensitive : [];
      out.bare = Array.isArray(i.bare) ? i.bare.filter((x) => typeof x === 'string') : [];
      // A note recognised now and not before (the rules got better): hidden, like a new one. Show and "Keep visible" still
      // work. A picture isn't: Pandora asks before it hides an older one.
      if (out.kind === 'note' && kinds.some(isSure) && !had.some(isSure) && typeof i.masked !== 'boolean') { out.masked = true; out.bare = asksIn(out); }
      else if (out.kind === 'note' && out.masked === true) {
        // Hidden whole until now: it stays whole, even if a part of it is recognised today. And a phone number that could
        // be read in a masked note yesterday can still be read.
        if (!had.length && kinds.length && i.whole === undefined && !out.bare.length) out.whole = true;
        else if (!out.whole) out.bare = [...new Set([...out.bare, ...partsOf(out).filter((p) => !isSure(p.kind) && !had.includes(p.kind)).map((p) => p.id)])];
      }
      tidyMask(out);
      if (kinds.length) out.sensitive = kinds; else delete out.sensitive;
      const via = Object.entries(i.via && typeof i.via === 'object' ? i.via : {}).filter(([k, at]) => ['shelf', 'bubble'].includes(k) && Number.isFinite(at));
      if (via.length) out.via = Object.fromEntries(via); else delete out.via;
      const tags = cleanTags(i.tags);
      if (tags.length) out.tags = tags; else delete out.tags;
      return out;
    };
    const entries = (list) => (Array.isArray(list) ? list : []).filter((i) => i && typeof i === 'object' && !Array.isArray(i));
    const items = entries(d.items).map(norm);
    // Deleted saves wait here (with deletedAt) until they're restored or expire.
    const trash = entries(d.trash).map((i) => norm(i, true)).map((i) => ({ ...i, deletedAt: typeof i.deletedAt === 'string' && !isNaN(Date.parse(i.deletedAt)) ? i.deletedAt : new Date().toISOString() }));
    let last = typeof d.lastCollection === 'string' ? d.lastCollection : '';
    if (last === 'Other' || (last && !collections.includes(last))) last = '';
    return {
      version: 2,
      collections,
      widgetHidden: Array.isArray(d.widgetHidden) ? d.widgetHidden.filter((c) => collections.includes(c)) : [],
      items,
      trash,
      lastCollection: last
    };
  }

  // Writes the library now. Written to a .tmp file first and swapped in, so a
  // crash or power cut never leaves a half-written library; the copy before
  // stays as pandora.json.bak. If the disk is full (or the folder is
  // read-only), nothing on disk changes, the change stays in memory, and the
  // next write tries again; onWriteError tells the app so it can say so.
  _save() {
    clearTimeout(this._soon); this._soon = null; this.dirty = false;
    const tmp = this.file + '.tmp';
    try {
      writeSafe(tmp, JSON.stringify(this.data));
      // (a file that couldn't be read never replaces the good copy)
      if (this.recovered && !this.healed) this.healed = true;
      else if (fs.existsSync(this.file)) { try { fs.copyFileSync(this.file, this.file + '.bak'); } catch {} }
      swap(tmp, this.file); this.locked = 0;
      if (this.writeError) { this.writeError = null; this.onWriteError(null); }
    } catch (e) {
      try { fs.unlinkSync(tmp); } catch {}
      this.dirty = true;
      // Still held by another program: the change is safe in memory and is written in a moment. Only a file that stays locked is an error.
      if (LOCKED.has(e && e.code) && (this.locked = (this.locked || 0) + 1) <= 8) { this._saveSoon(600); return; }
      this.writeError = e;
      this.onWriteError(e);
      throw Object.assign(new Error(e && e.code === 'ENOSPC' ? 'Your disk is full, so Pandora couldn\'t save this. Free up some space and it will save again.' : `Pandora couldn't write to your library folder (${e && (e.code || e.message)})`), { code: e && e.code });
    }
  }

  // Background results (thumbnails, text, sizes, colours) arrive one save at a
  // time, thousands of them for a big library. They're grouped into one write
  // every couple of seconds instead of rewriting the whole file each time.
  _saveSoon(ms = 2000) {
    this.dirty = true;
    if (this._soon) return;
    this._soon = setTimeout(() => { this._soon = null; try { this._save(); } catch {} }, ms);
    if (this._soon.unref) this._soon.unref();
  }

  // Anything waiting is written now (on quit, before a backup, before a switch).
  flush() { if (this.dirty || this._soon) { this._save(); while (this.dirty && this.locked) this._save(); } } // a held file is waited for, up to two seconds

  // What changed since the last call: { all: true } or { ids: Set }.
  takeChanges() {
    const r = this.touchAll ? { all: true } : { ids: this.touched };
    this.touched = new Set(); this.touchAll = false;
    return r;
  }

  // Everything but the saves: the collections in the order every list shows them, and what each one has.
  outline() {
    const info = {};
    let collections = this.data.collections;
    for (const c of collections) { const i = this._infoOf(c); if (Object.keys(i).length) info[c] = i; }
    // Pinned ones first (the newest pin on top), then projects. What sits in one follows it, so every list shows them together.
    const pin = (c) => (info[c] && info[c].pinned) || '', first = (c) => (info[c] && info[c].project ? 0 : 1);
    collections = [...collections.filter(pin).sort((a, b) => (pin(a) < pin(b) ? 1 : -1)), ...collections.filter((c) => !pin(c))];
    const kids = new Map();
    for (const c of collections) { const up = (info[c] && info[c].parent) || ''; if (!kids.has(up)) kids.set(up, []); kids.get(up).push(c); }
    const walk = (c) => [c, ...(kids.get(c) || []).flatMap(walk)];
    const mains = kids.get('') || [];
    collections = [...mains.filter(pin), ...mains.filter((c) => !pin(c)).sort((a, b) => first(a) - first(b))].flatMap(walk);
    return { version: this.data.version, collections, widgetHidden: this.data.widgetHidden, lastCollection: this.data.lastCollection, info };
  }

  snapshot() { return JSON.parse(JSON.stringify({ ...this.data, ...this.outline() })); }

  // ---------- what a collection sits in, its tags, cover and colour ----------
  _loadInfo() {
    let d = null;
    try { d = JSON.parse(fs.readFileSync(this.infoFile, 'utf8')); } catch (e) {
      // A damaged file is set aside, never written over.
      if (e.code !== 'ENOENT') { try { fs.renameSync(this.infoFile, this.infoFile + '.damaged'); } catch {} }
      return {};
    }
    const out = {};
    if (d && d.info && typeof d.info === 'object') for (const [name, i] of Object.entries(d.info)) if (i && typeof i === 'object') out[name] = this._cleanInfo(i);
    return out;
  }

  _saveInfo() {
    const tmp = this.infoFile + '.tmp';
    writeSafe(tmp, JSON.stringify({ version: 1, info: this.info }, null, 2));
    swap(tmp, this.infoFile);
  }

  _cleanInfo(i) {
    const out = {};
    if (typeof i.parent === 'string' && i.parent) out.parent = i.parent;
    const tags = cleanTags(i.tags, COLL_TAGS); if (tags.length) out.tags = tags;
    if (typeof i.cover === 'string' && COVER.test(i.cover)) out.cover = i.cover;
    if (/^#[0-9a-f]{6}$/i.test(i.color || '')) out.color = i.color;
    if (pinAt(i.pinned)) out.pinned = pinAt(i.pinned);
    if (typeof i.name === 'string' && cleanName(i.name)) out.name = cleanName(i.name);
    if (typeof i.project === 'string' && PROJECT.test(i.project)) { out.project = i.project; delete out.parent; }
    return out;
  }

  // Names that no longer exist (renamed in an older version, say) are left in the file but not used.
  _infoOf(name) {
    const { parent, ...rest } = this.info[name] || {}; // eslint-disable-line no-unused-vars
    const up = this._up(name);
    if (rest.name === name) delete rest.name;
    return up ? { parent: up, ...rest } : rest;
  }

  // What it sits in, or null. Three levels in a project, two outside one; anything else in the file is not followed.
  _up(name) {
    const raw = (c) => { const p = (this.info[c] || {}).parent; return p && p !== c && !(this.info[c] || {}).project && this.data.collections.includes(p) ? p : null; };
    const up = raw(name); if (!up) return null;
    const over = raw(up);
    return !over || (this.info[over] || {}).project ? up : null;
  }

  _kidsOf(name) { return this.data.collections.filter((c) => this._up(c) === name); }
  /** It and everything inside it. */
  _treeOf(name) { return [name, ...this._kidsOf(name).flatMap((k) => this._treeOf(k))]; }

  /** The name people see. */
  labelOf(name) { return (this.info[name] || {}).name || name; }

  // Another one with this name in the same place (parent, or null for the main ones).
  _twin(label, parent, but) { return this.data.collections.find((c) => c !== but && this._up(c) === parent && this.labelOf(c).toLowerCase() === label.toLowerCase()); }

  // A key nobody has: the name itself when it's free, else with what it sits in, else with a number.
  _keyFor(label, parent, but) {
    const has = new Set(this.data.collections.filter((c) => c !== but).map((c) => c.toLowerCase()));
    const ok = (k) => !has.has(k.toLowerCase()) && !/^(other|unsorted)$/i.test(k);
    const add = (tail) => `${label.slice(0, 40 - tail.length).trim()}${tail}`;
    if (ok(label)) return label;
    const home = parent && add(` (${this.labelOf(parent).slice(0, 18).trim()})`);
    if (home && ok(home)) return home;
    for (let n = 2; ; n++) if (ok(add(` ${n}`))) return add(` ${n}`);
  }

  _setLabel(key, label) { const { name, ...rest } = this.info[key] || {}; this.info[key] = label === key ? rest : { ...rest, name: label }; } // eslint-disable-line no-unused-vars

  // patch: {parent, tags, cover, color}; null clears one. See _up for how deep they nest.
  setCollectionInfo(name, patch) {
    if (!this.data.collections.includes(name)) return null;
    const { name: label, project, ...rest } = patch || {}; // eslint-disable-line no-unused-vars
    const next = { ...this.info[name], ...rest };
    if (rest.parent !== undefined && (rest.parent || null) !== this._up(name)) {
      const up = rest.parent || null, own = this.info[name] || {}, kids = this._kidsOf(name);
      if (own.project) throw new Error('A project can’t sit in a collection');
      if (up) {
        const deep = this._up(up), root = (this.info[up] || {}).project;
        if (up === name || !this.data.collections.includes(up) || (deep && !(this.info[deep] || {}).project)) throw new Error('A sub-collection can only sit in a main collection');
        if (kids.length && !root) throw new Error(`“${this.labelOf(name)}” has sub-collections of its own`);
      }
      if (this._twin(this.labelOf(name), up, name)) throw new Error(`There is already a “${this.labelOf(name)}” ${up ? `in ${this.labelOf(up)}` : 'there'}`);
    }
    const old = (this.info[name] || {}).cover;
    this.info[name] = this._cleanInfo(next);
    if (!Object.keys(this.info[name]).length) delete this.info[name];
    this._saveInfo();
    if (old && old !== (this.info[name] || {}).cover) this._dropCover(old);
    return this._infoOf(name);
  }

  // An uploaded cover, as a small picture. Returns what to store as the collection's cover.
  addCover(buffer, ext) {
    fs.mkdirSync(this.coverDir, { recursive: true });
    const file = `${Date.now().toString(36)}${crypto.randomBytes(3).toString('hex')}.${String(ext || 'jpg').replace(/[^a-z0-9]/gi, '').toLowerCase().slice(0, 5) || 'jpg'}`;
    fs.writeFileSync(path.join(this.coverDir, file), buffer);
    return 'u' + file;
  }

  _dropCover(cover) {
    if (!cover || cover[0] !== 'u' || Object.values(this.info).some((i) => i.cover === cover)) return;
    try { fs.unlinkSync(this.coverPath(cover.slice(1))); } catch {}
  }

  coverPath(file) { return path.join(this.coverDir, path.basename(String(file || ''))); }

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
    if (this.recovered || !fs.existsSync(this.file)) return 0;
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

  // ---------- collections ----------
  // parent: what it goes in. One with that name in the same place is given back instead of a second one.
  addCollection(name, { inWidget = true, parent = null } = {}) {
    name = cleanName(name);
    if (!name) throw new Error('Collection needs a name');
    if (name.toLowerCase() === UNSORTED.toLowerCase()) throw new Error('“Unsorted” is reserved');
    if (parent && !this.data.collections.includes(parent)) parent = null;
    if (parent) { const up = this._up(parent); if (up && !(this.info[up] || {}).project) throw new Error('A sub-collection can only sit in a main collection'); }
    const exists = this._twin(name, parent);
    if (exists) return exists;
    const key = this._keyFor(name, parent);
    // (what an older version left behind for a collection of this name isn't this one's)
    if (this.info[key] || key !== name || parent) { this.info[key] = { ...(key !== name ? { name } : {}), ...(parent ? { parent } : {}) }; this._tidy(key); this._saveInfo(); }
    this.data.collections.push(key);
    if (!inWidget) this.data.widgetHidden.push(key);
    this._save();
    return key;
  }

  _treeRoot(name) { for (let up = this._up(name), n = 0; up && n < 4; up = this._up(up), n++) name = up; return name; }
  _tidy(key) { if (!Object.keys(this.info[key] || {}).length) delete this.info[key]; }

  /** A project with its collections, made in one go. spec: {name, project (the template's id), color, inside: [{name, color, inside: [name]}]}. */
  addProject(spec) {
    const label = cleanName(spec && spec.name);
    if (!label) throw new Error('The project needs a name');
    if (/^(unsorted|other)$/i.test(label)) throw new Error(`“${label}” is reserved`);
    if (this.data.collections.some((c) => (this.info[c] || {}).project && this.labelOf(c).toLowerCase() === label.toLowerCase())) throw new Error(`You already have a project called “${label}”`);
    // In the first setup: whoever says what they collect doesn't need the five Pandora starts with. Only ever untouched ones.
    if (spec.fresh && !this.data.items.length && !(this.data.trash || []).length && this.data.collections.every((c) => (DEFAULT_COLLECTIONS.includes(c) && !this.info[c]) || (this.info[this._treeRoot(c)] || {}).project)) {
      this.data.collections = this.data.collections.filter((c) => !DEFAULT_COLLECTIONS.includes(c) || this.info[c]);
      this.data.widgetHidden = this.data.widgetHidden.filter((c) => this.data.collections.includes(c));
    }
    const made = [];
    const put = (name, parent, info) => {
      name = cleanName(name); if (!name || (parent && this._twin(name, parent))) return null;
      const key = this._keyFor(name, parent);
      this.info[key] = this._cleanInfo({ ...info, ...(key !== name ? { name } : {}), ...(parent ? { parent } : {}) }); this._tidy(key);
      this.data.collections.push(key); made.push(key);
      return key;
    };
    const root = put(label, null, { project: PROJECT.test(spec.project || '') ? spec.project : 'own', color: spec.color });
    for (const c of (Array.isArray(spec.inside) ? spec.inside : []).slice(0, 40)) {
      const key = put(c.name, root, { color: c.color });
      if (key) for (const k of (Array.isArray(c.inside) ? c.inside : []).slice(0, 40)) put(k, key, {});
    }
    // Bubble's short list gets only the project's own collections, not what is inside them.
    for (const k of made) if (k === root || this._up(k) !== root) this.data.widgetHidden.push(k);
    this._saveInfo(); // first: what it says about a collection that isn't there yet is not used
    this._save();
    return { name: root, made };
  }

  /** Undo for addProject: takes out what it made, unless something was saved there since. */
  dropProject(root) {
    if (!(this.info[root] || {}).project) return { moved: 0 };
    return this.deleteTree(root);
  }

  /** A collection and everything inside it. The saves stay in the library. Returns what restoreTree needs. */
  deleteTree(name) {
    if (!this.data.collections.includes(name)) return { moved: 0 };
    const gone = this._treeOf(name), out = new Set(gone); let moved = 0;
    const undo = { order: [...this.data.collections], info: {}, hidden: this.data.widgetHidden.filter((c) => out.has(c)), saves: {} };
    for (const c of gone) if (this.info[c]) undo.info[c] = { ...this.info[c] };
    for (const i of this.data.items) {
      const had = i.collections.filter((c) => out.has(c)); if (!had.length) continue;
      undo.saves[i.id] = had; i.collections = i.collections.filter((c) => !out.has(c)); if (!i.collections.length) moved++;
    }
    this.data.collections = this.data.collections.filter((c) => !out.has(c));
    this.data.widgetHidden = this.data.widgetHidden.filter((c) => !out.has(c));
    if (out.has(this.data.lastCollection)) this.data.lastCollection = '';
    for (const c of gone) delete this.info[c];
    this.touchAll = true;
    this._save(); this._saveInfo();
    return { moved, gone, undo };
  }

  restoreTree(undo) {
    if (!undo || !Array.isArray(undo.order)) return;
    const now = new Set(this.data.collections), back = undo.order.filter((c) => !now.has(c) && typeof c === 'string');
    for (const c of back) if (undo.info && undo.info[c]) { this.info[c] = this._cleanInfo(undo.info[c]); this._tidy(c); }
    const all = new Set([...now, ...back]), order = undo.order.filter((c) => all.has(c));
    this.data.collections = [...order, ...this.data.collections.filter((c) => !order.includes(c))];
    for (const c of undo.hidden || []) if (all.has(c) && !this.data.widgetHidden.includes(c)) this.data.widgetHidden.push(c);
    for (const [id, cols] of Object.entries(undo.saves || {})) { const i = this._find(id); if (i) i.collections = [...new Set([...i.collections, ...cols.filter((c) => all.has(c))])]; }
    this.touchAll = true;
    this._saveInfo(); this._save();
  }

  /** Gives it another name. Returns its key, which follows the name. */
  renameCollection(from, to) {
    to = cleanName(to);
    if (!to || !this.data.collections.includes(from)) return from;
    if (to.toLowerCase() === UNSORTED.toLowerCase()) throw new Error('“Unsorted” is reserved');
    const parent = this._up(from), root = (this.info[from] || {}).project;
    if (this._twin(to, parent, from)) throw new Error(root ? 'You already have one with that name' : 'A collection with that name already exists');
    const key = this._keyFor(to, parent, from);
    const swap = (c) => (c === from ? key : c);
    if (key !== from) {
      this.data.collections = this.data.collections.map(swap);
      this.data.widgetHidden = this.data.widgetHidden.map(swap);
      [...this.data.items, ...this.data.trash].forEach((i) => { i.collections = i.collections.map(swap); });
      if (this.data.lastCollection === from) this.data.lastCollection = key;
      this.touchAll = true;
      this._save();
    }
    const had = JSON.stringify(this.info);
    if (key !== from) {
      const { [from]: own, ...rest } = this.info;
      if (own) rest[key] = own; else delete rest[key];
      for (const i of Object.values(rest)) if (i.parent === from) i.parent = key;
      this.info = rest;
    }
    this._setLabel(key, to); this._tidy(key);
    if (JSON.stringify(this.info) !== had) this._saveInfo();
    return key;
  }

  setCollectionInWidget(name, show) {
    if (!this.data.collections.includes(name)) return;
    this.data.widgetHidden = this.data.widgetHidden.filter((c) => c !== name);
    if (!show) this.data.widgetHidden.push(name);
    this._save();
  }

  // Saves stay in the library; any that end up in no collection show under Unsorted.
  deleteCollection(name) {
    if (!this.data.collections.includes(name)) return { moved: 0 };
    let moved = 0;
    const up = this._up(name);
    const undo = { index: this.data.collections.indexOf(name), info: { ...this.info[name] }, kids: this._kidsOf(name) };
    this.data.items.forEach((i) => {
      if (i.collections.includes(name)) {
        i.collections = i.collections.filter((c) => c !== name);
        if (!i.collections.length) moved++;
      }
    });
    this.data.collections = this.data.collections.filter((c) => c !== name);
    this.data.widgetHidden = this.data.widgetHidden.filter((c) => c !== name);
    if (this.data.lastCollection === name) this.data.lastCollection = '';
    this.touchAll = true;
    this._save();
    // Its sub-collections stay: in its project, or as main ones. An uploaded cover's file stays too, for Undo.
    if (this.info[name] || undo.kids.length) {
      delete this.info[name];
      undo.kids.forEach((k) => { if (up) this.info[k].parent = up; else delete this.info[k].parent; });
      this._saveInfo();
    }
    return { moved, undo };
  }

  // Undo for deleteCollection: put the collection back with the saves it had.
  restoreCollection(name, ids, index, inWidget = true, undo = null) {
    name = cleanName(name);
    if (!name) return;
    if (!this.data.collections.includes(name)) {
      const at = Math.max(0, Math.min(this.data.collections.length, Number.isInteger(index) ? index : this.data.collections.length));
      this.data.collections.splice(at, 0, name);
    }
    if (!inWidget && !this.data.widgetHidden.includes(name)) this.data.widgetHidden.push(name);
    (ids || []).forEach((id) => { const i = this._find(id); if (i && !i.collections.includes(name)) i.collections.push(name); });
    this.touchAll = true;
    this._save();
    if (undo && ((undo.info && Object.keys(undo.info).length) || (undo.kids || []).length)) {
      this.info[name] = this._cleanInfo(undo.info || {});
      (undo.kids || []).forEach((k) => { if (this.data.collections.includes(k)) this.info[k] = { ...this.info[k], parent: name }; });
      this._saveInfo();
    }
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
    const collections = [...new Set(wanted.map(cleanName).filter((c) => c && c !== UNSORTED && c !== 'Other'))]
      .map((c) => (this.data.collections.includes(c) ? c : this.addCollection(c)));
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
      text: meta.kind === 'note' ? String(meta.text || '').slice(0, NOTE_MAX) : null, // a note's words, or words read from the image (null = not read yet)
      palette: Array.isArray(meta.palette) ? meta.palette.slice(0, 5) : [],
      tone: meta.tone || null,
      color: meta.color || null,
      isVideo: !!(meta.isVideo || video),
      video, // the clip itself, when the site offered a file we could keep
      createdAt: new Date().toISOString()
    };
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
    this.data.items.unshift(item);
    this.touched.add(id);
    this.data.lastCollection = collections[0] || '';
    this._save();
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
    if (item) this.touched.add(id);
    if (!item) return null;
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
    // how a note is shown: plain text, link, colour or list (absent = Pandora picks from the words)
    if (item.kind === 'note' && 'noteKind' in patch) { if (['plain', 'link', 'colour', 'list'].includes(patch.noteKind)) item.noteKind = patch.noteKind; else delete item.noteKind; }
    this._scan(item);
    if (Object.keys(patch).every((k) => k === 'analysis')) this._saveSoon(); else this._save();
    return item;
  }

  /** Tags on several saves at once, in one write. Returns the saves it changed, each with the tags it had, for Undo. */
  tagItems(ids, { add = [], remove = [], set } = {}) {
    const on = cleanTags(add), off = new Set(cleanTags(remove)), want = new Set(ids || []), was = {};
    for (const item of this.data.items) {
      if (!want.has(item.id)) continue;
      const had = item.tags || [], next = cleanTags(set ? set[item.id] : [...had.filter((t) => !off.has(t)), ...on]);
      if (next.join() === had.join()) continue;
      was[item.id] = had;
      if (next.length) item.tags = next; else delete item.tags;
      this.touched.add(item.id);
    }
    if (Object.keys(was).length) this._save();
    return was;
  }

  /** Every tag there is, a collection's too, the most used first. For Bubble, whose window doesn't get the saves. */
  allTags() {
    const n = new Map(), of = {};
    for (const c of this.data.collections) { of[c] = this._infoOf(c).tags || []; for (const t of of[c]) n.set(t, 0); }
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
      this.touched.add(id); changed = true;
    }
    if (changed) this._saveSoon();
    return changed;
  }

  // Background results (thumbnail file, text read from the image).
  setMeta(id, patch) {
    const item = this._find(id);
    if (item) this.touched.add(id);
    if (!item) return null;
    if (typeof patch.thumb === 'string') item.thumb = path.basename(patch.thumb);
    if (typeof patch.text === 'string' && item.kind !== 'note') {
      const first = item.text === null, had = partsOf(item);
      item.text = patch.text.slice(0, 4000);
      // read right after it was saved: masked like anything else. An older picture is only asked about, in Details.
      if (first && Date.now() - Date.parse(item.createdAt) < JUST_SAVED) this._judge(item, had);
    }
    this._scan(item);
    this._saveSoon();
    return item;
  }

  // Saves from older versions can lack their picture's size. The gallery lays
  // cards out from the stored size (like Pinterest), so fill it in once.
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
    for (const [it, s] of found) { it.width = s.width; it.height = s.height; this.touched.add(it.id); }
    this._save();
    return found.length;
  }

  setInCollection(id, name, on) {
    const item = this._find(id);
    if (item) this.touched.add(id);
    if (!item || !this.data.collections.includes(name)) return null;
    item.collections = item.collections.filter((c) => c !== name);
    if (on) item.collections.push(name);
    this._save();
    return item;
  }

  // box: the part of the picture a comment is about, as [left, top, width, height] out of 1.
  // A comment is known by the time it was made, which no two on one save share.
  addComment(id, text, box, at) {
    const item = this._find(id);
    text = String(text || '').trim().slice(0, 2000);
    if (item) this.touched.add(id);
    if (!item || !text) return null;
    let when = at && !Number.isNaN(Date.parse(at)) ? new Date(at) : new Date();
    while (item.comments.some((c) => c.at === when.toISOString())) when = new Date(when.getTime() + 1);
    const part = cleanBox(box), had = partsOf(item);
    item.comments.push({ text, at: when.toISOString(), ...(part ? { box: part } : {}) });
    item.comments.sort((a, b) => String(a.at).localeCompare(String(b.at)));
    this._judge(item, had); // something private in a comment is hidden like anywhere else in a save
    this._scan(item);
    this._save();
    return item;
  }

  updateComment(id, at, patch) {
    const item = this._find(id);
    const c = item && item.comments.find((x) => x.at === at);
    if (!c || !patch) return null;
    this.touched.add(id);
    const text = typeof patch.text === 'string' ? patch.text.trim().slice(0, 2000) : '';
    const had = partsOf(item);
    if (text) { c.text = text; this._judge(item, had); }
    const part = cleanBox(patch.box);
    if (part) c.box = part;
    this._scan(item);
    this._save();
    return item;
  }

  deleteComment(id, at) {
    const item = this._find(id);
    if (!item) return null;
    item.comments = item.comments.filter((c) => c.at !== at);
    this.touched.add(id);
    this._scan(item);
    this._save();
    return item;
  }

  // Delete moves a save to Trash. Its files stay until it's deleted for good.
  deleteItem(id) {
    const item = this._find(id);
    if (!item) return;
    this.data.items = this.data.items.filter((i) => i.id !== id);
    this.touched.add(id);
    this.data.trash.unshift({ ...item, deletedAt: new Date().toISOString() });
    this._save();
  }

  restoreItems(ids) {
    const want = new Set(ids || []);
    const back = this.data.trash.filter((i) => want.has(i.id));
    if (!back.length) return 0;
    this.data.trash = this.data.trash.filter((i) => !want.has(i.id));
    for (const t of back) {
      const { deletedAt, ...item } = t; // eslint-disable-line no-unused-vars
      item.collections = item.collections.filter((c) => this.data.collections.includes(c));
      this.data.items.push(item);
      this.touched.add(item.id);
    }
    this.data.items.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
    this._save();
    return back.length;
  }

  // Gone for good: out of Trash, and its image and thumbnail are removed.
  purgeItems(ids) {
    const want = new Set(ids || []);
    const gone = this.data.trash.filter((i) => want.has(i.id));
    if (!gone.length) return 0;
    this.data.trash = this.data.trash.filter((i) => !want.has(i.id));
    for (const item of gone) {
      if (item.image) { try { fs.unlinkSync(path.join(this.imgDir, item.image)); } catch {} }
      if (item.thumb) { try { fs.unlinkSync(path.join(this.thumbDir, item.thumb)); } catch {} }
      if (item.video) { try { fs.unlinkSync(path.join(this.imgDir, item.video)); } catch {} }
    }
    const pics = gone.flatMap((i) => (i.kind === 'note' ? picturesIn(i.text) : []));
    if (pics.length) { const used = this._notePictures(); this._dropPictures(pics.filter((p) => !used.has(p))); }
    this._save();
    return gone.length;
  }

  // Trash older than `days` is deleted for good.
  purgeExpired(days, now = Date.now()) {
    const ms = Math.max(1, Number(days) || 30) * 86400000;
    return this.purgeItems(this.data.trash.filter((i) => now - Date.parse(i.deletedAt) >= ms).map((i) => i.id));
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

Library.prototype.suggest = function (text) {
  // Not the ones deep in a project: a template brings dozens of short names ("Tech", "Menus") nobody chose yet.
  const names = this.outline().collections.filter((c) => !(this.info[c] || {}).project && !this._up(this._up(c)));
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
