// Pandora library — everything lives in one folder:
//   <root>/pandora.json        collections + items
//   <root>/images/<id>.<ext>   the saved image files
//
// A save can sit in any number of collections. A save with no collection is
// "Unsorted" (a virtual collection, never stored in the list).
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const DEFAULT_COLLECTIONS = ['UI', 'Branding', 'Typography', 'Illustration', 'Artwork'];
const UNSORTED = 'Unsorted';

function cleanName(name) { return String(name || '').trim().slice(0, 40); }

class Library {
  constructor(root) {
    this.root = root;
    this.imgDir = path.join(root, 'images');
    this.thumbDir = path.join(this.imgDir, 'thumbs');
    this.file = path.join(root, 'pandora.json');
    fs.mkdirSync(this.thumbDir, { recursive: true });
    this.onWriteError = () => {};
    // Which saves changed since the app last sent the library to the gallery,
    // so it can send just those (see takeChanges); touchAll = send everything.
    this.touched = new Set();
    this.touchAll = false;
    this.data = this._load();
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
    const norm = (i) => {
      let id = typeof i.id === 'string' && i.id ? i.id : (typeof i.id === 'number' ? String(i.id) : '');
      if (!id || seen.has(id)) id = (id || 'x') + '-' + crypto.randomBytes(3).toString('hex');
      seen.add(id);
      let cols = Array.isArray(i.collections) ? i.collections : (typeof i.collection === 'string' && i.collection ? [i.collection] : []);
      cols = cols.filter((c) => typeof c === 'string').map(cleanName).filter((c) => c && c !== 'Other' && c !== UNSORTED);
      cols.forEach((c) => { if (!collections.includes(c)) collections.push(c); });
      let comments = Array.isArray(i.comments) ? i.comments.filter((c) => c && typeof c.text === 'string') : [];
      if (!comments.length && i.note) comments = [{ text: String(i.note), at: i.createdAt || new Date().toISOString() }];
      const { collection, note, ...rest } = i; // eslint-disable-line no-unused-vars
      const num = (v) => (Number.isFinite(v) && v > 0 ? v : null);
      return {
        thumb: null, text: null, ...rest, id,
        kind: i.kind === 'image' ? 'image' : 'link',
        title: typeof i.title === 'string' ? i.title : (i.title == null ? '' : String(i.title)),
        url: str(i.url), site: str(i.site), image: str(i.image) && path.basename(i.image), thumb: str(i.thumb) && path.basename(i.thumb), video: str(i.video) && path.basename(i.video),
        text: typeof i.text === 'string' ? i.text : null,
        width: num(i.width), height: num(i.height),
        palette: Array.isArray(i.palette) ? i.palette.filter((c) => typeof c === 'string') : [],
        createdAt: typeof i.createdAt === 'string' && !isNaN(Date.parse(i.createdAt)) ? i.createdAt : new Date(0).toISOString(),
        collections: [...new Set(cols)], comments
      };
    };
    const entries = (list) => (Array.isArray(list) ? list : []).filter((i) => i && typeof i === 'object' && !Array.isArray(i));
    const items = entries(d.items).map(norm);
    // Deleted saves wait here (with deletedAt) until they're restored or expire.
    const trash = entries(d.trash).map(norm).map((i) => ({ ...i, deletedAt: typeof i.deletedAt === 'string' && !isNaN(Date.parse(i.deletedAt)) ? i.deletedAt : new Date().toISOString() }));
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
      fs.writeFileSync(tmp, JSON.stringify(this.data));
      if (fs.existsSync(this.file)) { try { fs.copyFileSync(this.file, this.file + '.bak'); } catch {} }
      fs.renameSync(tmp, this.file);
      if (this.writeError) { this.writeError = null; this.onWriteError(null); }
    } catch (e) {
      try { fs.unlinkSync(tmp); } catch {}
      this.dirty = true;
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
  flush() { if (this.dirty || this._soon) this._save(); }

  // What changed since the last call: { all: true } or { ids: Set }.
  takeChanges() {
    const r = this.touchAll ? { all: true } : { ids: this.touched };
    this.touched = new Set(); this.touchAll = false;
    return r;
  }

  snapshot() {
    return JSON.parse(JSON.stringify(this.data));
  }

  _find(id) { return this.data.items.find((i) => i.id === id) || null; }

  // ---------- collections ----------
  addCollection(name, { inWidget = true } = {}) {
    name = cleanName(name);
    if (!name) throw new Error('Collection needs a name');
    if (name.toLowerCase() === UNSORTED.toLowerCase()) throw new Error('“Unsorted” is reserved');
    const exists = this.data.collections.find((c) => c.toLowerCase() === name.toLowerCase());
    if (exists) return exists;
    this.data.collections.push(name);
    if (!inWidget) this.data.widgetHidden.push(name);
    this._save();
    return name;
  }

  renameCollection(from, to) {
    to = cleanName(to);
    if (!to || !this.data.collections.includes(from)) return;
    if (to.toLowerCase() === UNSORTED.toLowerCase()) throw new Error('“Unsorted” is reserved');
    if (this.data.collections.some((c) => c.toLowerCase() === to.toLowerCase() && c !== from)) throw new Error('A collection with that name already exists');
    const swap = (c) => (c === from ? to : c);
    this.data.collections = this.data.collections.map(swap);
    this.data.widgetHidden = this.data.widgetHidden.map(swap);
    this.data.items.forEach((i) => { i.collections = i.collections.map(swap); });
    if (this.data.lastCollection === from) this.data.lastCollection = to;
    this.touchAll = true;
    this._save();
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
    return { moved };
  }

  // Undo for deleteCollection: put the collection back with the saves it had.
  restoreCollection(name, ids, index, inWidget = true) {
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
  }

  // ---------- items ----------
  // buffer: image bytes (optional).
  // meta: {kind, url, site, title, collection | collections, ext, width, height, palette, tone, color}
  addItem(meta, buffer, videoFile) {
    const id = Date.now().toString(36) + crypto.randomBytes(3).toString('hex');
    let video = null;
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
      kind: meta.kind === 'image' ? 'image' : 'link',
      url: meta.url || null,
      site: meta.site || null,
      title: (meta.title || '').slice(0, 200),
      comments: [],
      collections,
      image,
      width: meta.width || null,
      height: meta.height || null,
      thumb: null,
      text: null, // words read from the image; null = not read yet
      palette: Array.isArray(meta.palette) ? meta.palette.slice(0, 5) : [],
      tone: meta.tone || null,
      color: meta.color || null,
      isVideo: !!(meta.isVideo || video),
      video, // the clip itself, when the site offered a file we could keep
      createdAt: new Date().toISOString()
    };
    this.data.items.unshift(item);
    this.touched.add(id);
    this.data.lastCollection = collections[0] || '';
    this._save();
    return item;
  }

  updateItem(id, patch) {
    const item = this._find(id);
    if (item) this.touched.add(id);
    if (!item) return null;
    if (typeof patch.title === 'string') item.title = patch.title.slice(0, 200);
    if (typeof patch.url === 'string' && item.kind === 'image') item.url = patch.url.trim().slice(0, 2000) || null;
    if (Array.isArray(patch.collections)) item.collections = [...new Set(patch.collections.filter((c) => this.data.collections.includes(c)))];
    if (patch.analysis) Object.assign(item, { palette: patch.analysis.palette || [], tone: patch.analysis.tone || null, color: patch.analysis.color || null });
    if (Object.keys(patch).every((k) => k === 'analysis')) this._saveSoon(); else this._save();
    return item;
  }

  // Background results (thumbnail file, text read from the image).
  setMeta(id, patch) {
    const item = this._find(id);
    if (item) this.touched.add(id);
    if (!item) return null;
    if (typeof patch.thumb === 'string') item.thumb = path.basename(patch.thumb);
    if (typeof patch.text === 'string') item.text = patch.text.slice(0, 4000);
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

  addComment(id, text) {
    const item = this._find(id);
    text = String(text || '').trim().slice(0, 2000);
    if (item) this.touched.add(id);
    if (!item || !text) return null;
    item.comments.push({ text, at: new Date().toISOString() });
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
