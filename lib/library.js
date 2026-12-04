// Pandora library — everything lives in one folder:
//   <root>/pandora.json   collections + items
//   <root>/images/<id>.<ext>   the saved image files
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const DEFAULT_COLLECTIONS = ['UI', 'Artwork', 'Branding', 'Typography', 'Illustration', 'Other'];

class Library {
  constructor(root) {
    this.root = root;
    this.imgDir = path.join(root, 'images');
    this.file = path.join(root, 'pandora.json');
    fs.mkdirSync(this.imgDir, { recursive: true });
    this.data = this._load();
  }

  _load() {
    try {
      const d = JSON.parse(fs.readFileSync(this.file, 'utf8'));
      return {
        collections: Array.isArray(d.collections) && d.collections.length ? d.collections : [...DEFAULT_COLLECTIONS],
        items: Array.isArray(d.items) ? d.items : [],
        lastCollection: d.lastCollection || 'UI'
      };
    } catch {
      return { collections: [...DEFAULT_COLLECTIONS], items: [], lastCollection: 'UI' };
    }
  }

  _save() {
    const tmp = this.file + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(this.data, null, 2));
    fs.renameSync(tmp, this.file); // atomic-ish: never leaves a half-written library
  }

  snapshot() {
    return JSON.parse(JSON.stringify(this.data));
  }

  addCollection(name) {
    name = String(name || '').trim().slice(0, 40);
    if (!name) throw new Error('Collection needs a name');
    const exists = this.data.collections.find((c) => c.toLowerCase() === name.toLowerCase());
    if (exists) return exists;
    this.data.collections.push(name);
    this._save();
    return name;
  }

  renameCollection(from, to) {
    to = String(to || '').trim().slice(0, 40);
    if (!to || !this.data.collections.includes(from)) return;
    if (this.data.collections.some((c) => c.toLowerCase() === to.toLowerCase() && c !== from)) throw new Error('A collection with that name already exists');
    this.data.collections = this.data.collections.map((c) => (c === from ? to : c));
    this.data.items.forEach((i) => { if (i.collection === from) i.collection = to; });
    if (this.data.lastCollection === from) this.data.lastCollection = to;
    this._save();
  }

  deleteCollection(name) {
    if (!this.data.collections.includes(name)) return;
    this.data.collections = this.data.collections.filter((c) => c !== name);
    if (!this.data.collections.includes('Other')) this.data.collections.push('Other');
    this.data.items.forEach((i) => { if (i.collection === name) i.collection = 'Other'; }); // never lose saves
    if (this.data.lastCollection === name) this.data.lastCollection = this.data.collections[0];
    this._save();
  }

  // buffer: image bytes (optional). meta: {kind, url, site, title, collection, ext, width, height}
  addItem(meta, buffer) {
    const id = Date.now().toString(36) + crypto.randomBytes(3).toString('hex');
    let image = null;
    if (buffer && buffer.length) {
      const ext = (meta.ext || 'png').replace(/[^a-z0-9]/gi, '').toLowerCase() || 'png';
      image = `${id}.${ext}`;
      fs.writeFileSync(path.join(this.imgDir, image), buffer);
    }
    const collection = this.data.collections.includes(meta.collection) ? meta.collection : this.addCollection(meta.collection || 'Other');
    const item = {
      id,
      kind: meta.kind === 'image' ? 'image' : 'link',
      url: meta.url || null,
      site: meta.site || null,
      title: (meta.title || '').slice(0, 200),
      note: '',
      collection,
      image,
      width: meta.width || null,
      height: meta.height || null,
      createdAt: new Date().toISOString()
    };
    this.data.items.unshift(item);
    this.data.lastCollection = collection;
    this._save();
    return item;
  }

  updateItem(id, patch) {
    const item = this.data.items.find((i) => i.id === id);
    if (!item) return null;
    if (typeof patch.title === 'string') item.title = patch.title.slice(0, 200);
    if (typeof patch.note === 'string') item.note = patch.note.slice(0, 2000);
    if (typeof patch.collection === 'string' && this.data.collections.includes(patch.collection)) item.collection = patch.collection;
    this._save();
    return item;
  }

  deleteItem(id) {
    const item = this.data.items.find((i) => i.id === id);
    if (!item) return;
    this.data.items = this.data.items.filter((i) => i.id !== id);
    if (item.image) { try { fs.unlinkSync(path.join(this.imgDir, item.image)); } catch {} }
    this._save();
  }

  imagePath(file) {
    const safe = path.basename(String(file || ''));
    return path.join(this.imgDir, safe);
  }
}

// Guess a collection from a title / site so the dropdown is pre-filled sensibly.
function suggestCollection(text, collections) {
  const t = String(text || '').toLowerCase();
  const rules = [
    ['UI', /\b(ui|ux|app|dashboard|website|web design|landing|interface|mobile|saas|screen|figma|dribbble|component|onboarding|checkout)\b/],
    ['Branding', /\b(brand|branding|logo|identity|packaging|logotype|mark|label design|stationery)\b/],
    ['Typography', /\b(type|typography|font|typeface|lettering|specimen|serif|grotesk|calligraphy)\b/],
    ['Illustration', /\b(illustration|illustrator|drawing|sketch|character|vector art|doodle)\b/],
    ['Artwork', /\b(art|artwork|painting|poster|collage|risograph|print|abstract|photography|3d|render)\b/]
  ];
  for (const [name, re] of rules) if (re.test(t) && collections.includes(name)) return name;
  return null;
}

module.exports = { Library, suggestCollection, DEFAULT_COLLECTIONS };
