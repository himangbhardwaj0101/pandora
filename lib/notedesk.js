// Notes that people and AI apps write together. These are methods of Library (lib/library.js).
// Numbers like N7 are the rules in Himang's notes doc. Who may see a note is decided before any of this (lib/access.js):
// a masked, private or unshared one never gets here.
const { newId } = require('./db');
const { writeItem } = require('./rows');
const { partsOf } = require('./sensitive');
const { cleanTags } = require('./tags');
const { noteTitle, cutTitle, isAutoTitle, eachLine, embedOf, picturesIn, savesIn } = require('./notes');
const { isSave } = require('./marks');
const { EditError, EDIT_SCHEMA, checkEdits, applyEdits, replaces, sayEdits } = require('./noteedits');

const LONG = 20000, MOST = 200000; // characters written in one go, and in one note
const TYPING = 5000; // how long after the last key somebody is still typing
const KEEP = 7 * 86400000; // how long a suggestion waits
const HOUR = 3600000;

// An AI app gets no path inside the library folder (M4): a note's picture is "picture:<file>" there, and back again here.
const toApp = (md) => eachLine(md, (l) => l.replace(/\]\(images\/notes\/([\w-]+\.\w+)\)/g, '](picture:$1)'));
const WEB_PICTURE = /!\[([^\]\n]*)\]\((<?)([^\s()<>]+(?:\([^\s()]*\)[^\s()<>]*)*)\2(?:\s+"[^"\n]*")?\)/g, CHIP = /(^|[^\\])\[\[([\w-]{1,64})\]\]/g;
/**
 * Markdown from an AI app, made safe: pictures from the web are plain links (N11), pictures of the library only those the
 * note had (`pics`), and saves the app can't see are left out. Gives { md, left }.
 */
function fromApp(md, { pics = [], sees, had = [] }) {
  const gone = new Set(), ok = (id) => had.includes(id) || !isSave(id) || !sees || sees(id) || (gone.add(id), false);
  const out = eachLine(String(md).replace(/\r\n/g, '\n').toWellFormed().replaceAll('\0', ''), (l) => {
    const e = embedOf(l); if (e && !ok(e.id)) return null;
    return l.replace(WEB_PICTURE, (all, alt, _, to) => {
      const own = /^(?:picture:|images\/notes\/)([\w-]+\.\w+)$/.exec(to); if (own) return pics.includes(own[1]) ? `![${alt}](images/notes/${own[1]})` : '';
      return /^https?:\/\//i.test(to) ? `[${alt.trim() || 'Picture'}](${to})` : alt;
    }).replace(CHIP, (all, before, id) => (ok(id) ? all : before));
  });
  return { md: out, left: gone.size };
}
const leftOut = (n) => (n ? [`${n} ${n === 1 ? 'item' : 'items'} left out because ${n === 1 ? 'it isn’t' : 'they aren’t'} shared`] : []);

const methods = {
  /** What an AI app reads. */
  noteForAi(id) { const it = this._find(id); return it && it.kind === 'note' ? toApp(it.text || '') : null; },

  /** A new note by an AI app. sees(saveId): can it see that save? No collectionId = Unsorted. */
  writeNote({ title, markdown, collectionId, labels, by, appName, sees }) {
    const said = String(markdown || ''); if (said.length > LONG) throw new EditError('That is too long. A note takes up to 20,000 characters at a time.');
    const { md, left } = fromApp(said, { sees }), text = md.replace(/^(?:[ \t]*\n)+|\s+$/g, ''), warnings = leftOut(left);
    if (!text) throw new EditError('A note can’t be empty.');
    const name = cutTitle(String(title || '').toWellFormed().replace(/[\s\0]+/g, ' ').trim()) || noteTitle(text); // N1
    const twice = this.data.items.find((i) => i.kind === 'note' && i.addedBy === by && i.title === name && Date.now() - Date.parse(i.createdAt) < HOUR);
    if (twice) return { id: twice.id, version: twice.version, warnings, again: true };
    if (collectionId && (!this.info[collectionId] || this.info[collectionId].rule)) throw new EditError('Not found.');
    const now = new Date().toISOString(), id = newId('sav');
    const item = { id, kind: 'note', url: null, site: 'Note', title: name, comments: [], collections: collectionId ? [collectionId] : [], image: null, width: null, height: null, thumb: null, text, md: true, palette: [], tone: null, color: null, isVideo: false, video: null, createdAt: now, editedAt: now, addedBy: by, owner: by, ...(appName && { writer: String(appName).slice(0, 60) }) };
    const tags = cleanTags(labels); if (tags.length) item.tags = tags;
    this._judge(item, []); this._scan(item);
    const { back } = this.change(null, () => { writeItem(this.db, item, by); if (item.collections.length) this._collected(item.collections); }, { by });
    return { id, version: item.version, warnings, back };
  },

  /**
   * An AI app changes a note (4.7). Gives { status }: 'applied', 'suggested' (somebody is typing in it), 'ask' (it takes the
   * user's own words away: show before and after, then call again with yes: true), 'changed' (read it again), 'not_found'.
   */
  editNote(id, { version, edits, by, appName, sees, yes = false }) {
    const it = this._find(id); if (!it || it.kind !== 'note' || it.masked === true) return { status: 'not_found', warnings: [] };
    if (it.version !== version) return { status: 'changed', version: it.version, markdown: this.noteForAi(id), warnings: [] };
    const pics = picturesIn(it.text), had = savesIn(it.text); let left = 0;
    const clean = checkEdits(edits).map((e) => { if (!('markdown' in e)) return e; const r = fromApp(e.markdown, { pics, had, sees }); left += r.left; return { ...e, markdown: r.md }; });
    const warnings = leftOut(left), next = applyEdits({ title: it.title, markdown: it.text }, clean);
    if (!next.markdown.trim()) throw new EditError('A note can’t be empty.');
    if (next.markdown.length > MOST) throw new EditError('That would make the note too long.');
    if (next.title === it.title && next.markdown === it.text) return { status: 'applied', version: it.version, warnings };
    if (this.isTyping(id)) { this._suggest(id, { by, appName, edits: clean }); return { status: 'suggested', version: it.version, warnings }; } // N10
    if (replaces(clean) && it.owner !== by && !yes) return { status: 'ask', version: it.version, before: it.text, after: next.markdown, ...(next.title !== it.title && { title: { before: it.title, after: next.title } }), warnings }; // N9
    const { back } = this._putNote(it, next, { by });
    const now = this._find(id); this._aiDid(id, { from: version, to: now.version, by, appName, edits: clean });
    return { status: 'applied', version: now.version, warnings, back };
  },

  /** Writes a note's new words as one step (N12). */
  _putNote(it, { title, markdown }, { by, label = null, list = false }) {
    const item = { ...it, title: title !== it.title ? title : isAutoTitle(it.title, it.text) ? noteTitle(markdown) : it.title, text: markdown, editedAt: new Date().toISOString() }, known = partsOf(it);
    this._judge(item, known); this._scan(item);
    return this.change(label, () => writeItem(this.db, item, by), { by, list });
  },
  /** The last things AI apps did to a note, for a window that was still writing on the version before. */
  _aiDid(id, what) { this._ai = this._ai || new Map(); this._ai.set(id, [...(this._ai.get(id) || []).slice(-9), what]); },

  /** The user's own words, from a note's page. `version` is the one the page started from: what an AI app added since is
   *  kept as a suggestion, so nobody's words are lost. Another window's are replaced: the one being typed in wins. */
  saveNote(id, { text, title, version }) {
    const it = this._find(id); if (!it || it.kind !== 'note') return null;
    const missed = Number.isInteger(version) && version < it.version ? ((this._ai || new Map()).get(id) || []).filter((a) => a.from >= version) : [];
    const out = this.updateItem(id, { ...(typeof text === 'string' && { text }), ...(typeof title === 'string' && { title }) });
    for (const a of missed) if (this._stillNew(out, a.edits)) this._suggest(id, a);
    if (missed.length) this._ai.delete(id);
    return out;
  },
  _stillNew(it, edits) {
    try {
      const has = `\n${it.text}\n`; if (edits.every((e) => e.op === 'append' && has.includes(`\n${e.markdown.trim()}\n`))) return false;
      const n = applyEdits({ title: it.title, markdown: it.text }, edits); return n.markdown !== it.text || n.title !== it.title;
    } catch { return false; }
  },

  // ---------- typing ----------
  setTyping(id, on) { this._typing = this._typing || new Map(); if (on) this._typing.set(id, Date.now()); else this._typing.delete(id); },
  isTyping(id, now = Date.now()) { const at = (this._typing || new Map()).get(id); return at !== undefined && now - at < TYPING; },

  // ---------- suggestions ----------
  _suggestions(now = Date.now()) { return (this.db.meta('suggestions') || []).filter((s) => now - s.at < KEEP && this._find(s.note)); },
  _keepSuggestions(list, note) { this.change(null, () => this.db.setMeta('suggestions', list.length ? list : null), { list: false }); this.onChange({ type: 'suggestions', id: note }); },
  _suggest(note, { by, appName, edits }) {
    const all = this._suggestions(), same = all.find((s) => s.note === note && s.by === by && JSON.stringify(s.edits) === JSON.stringify(edits)); if (same) return same.id;
    const id = newId('act'); this._keepSuggestions([...all, { id, note, by, name: appName || null, at: Date.now(), edits }], note); return id;
  },
  /** What waits for a note: who, what it does in words, and the note before and after. fits: false = what it was about is gone. */
  suggestionsFor(note) {
    const it = this._find(note); if (!it) return [];
    return this._suggestions().filter((s) => s.note === note).map(({ id, by, name, at, edits }) => {
      const out = { id, by, name: this._appName(by, name), at, says: sayEdits(edits), before: it.text, after: it.text, fits: false };
      try { const n = applyEdits({ title: it.title, markdown: it.text }, edits); return { ...out, after: n.markdown, ...(n.title !== it.title && { title: n.title }), fits: true }; } catch { return out; }
    });
  },
  /** One step for Ctrl Z, because the user did it. Gives the note's new version. */
  acceptSuggestion(id) {
    const s = this._suggestions().find((x) => x.id === id), it = s && this._find(s.note); if (!it) return null;
    const next = applyEdits({ title: it.title, markdown: it.text }, s.edits);
    this._putNote(it, next, { by: s.by, label: 'Suggestion', list: true });
    this.skipSuggestion(id);
    return this._find(s.note).version;
  },
  skipSuggestion(id) { const all = this._suggestions(), s = all.find((x) => x.id === id); if (s) this._keepSuggestions(all.filter((x) => x !== s), s.note); },

  // ---------- for the windows ----------
  _appName(key, was) { const a = this.db.get('SELECT name FROM ai_apps WHERE key = ?', key); return (a && a.name) || was || 'An AI app'; },
  noteInfo(id) {
    const it = this._find(id); if (!it || it.kind !== 'note') return null;
    return { id, markdown: it.text, title: it.title, version: it.version, writer: it.addedBy ? this._appName(it.addedBy, it.writer) : null, edited: it.editedAt || null, suggestions: this.suggestionsFor(id) };
  }
};

module.exports = { methods, EditError, EDIT_SCHEMA, fromApp };
