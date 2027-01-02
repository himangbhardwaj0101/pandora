// Collections: everything that can be done to them. These are methods of Library (lib/library.js).
// Numbers like C6 are the rules in Himang's collections doc.
const { addPointers, dropPointers, boardsWith, cleanInfo, cleanName, addRow, UNSORTED, INSIDE } = require('./rows');
const { newId, between } = require('./db');
const { cleanRule, ruleTest } = require('./rules');
const { shareCount } = require('./access');
const { DEFAULTS } = require('./move');

const DEEP = 5; // C6
const HOUR = 3600000;
const same = (a, b) => a.toLowerCase() === b.toLowerCase();

module.exports = {
  // ---------- looking ----------
  /** An id, or the name of a main one (suggestions and older callers). */
  idOf(x) { return this.info[x] ? x : this.data.collections.find((c) => !this._up(c) && same(this.labelOf(c), String(x))) || null; },
  _up(id) { const p = (this.info[id] || {}).parent; return p && this.info[p] ? p : null; },
  _kidsOf(id) { return this.data.collections.filter((c) => this._up(c) === id); },
  /** It and everything inside it. */
  _treeOf(id) { return [id, ...this._kidsOf(id).flatMap((k) => this._treeOf(k))]; },
  _chainOf(id) { const out = [id]; for (let up = this._up(id); up; up = this._up(up)) out.unshift(up); return out; },
  _heightOf(id) { return 1 + Math.max(0, ...this._kidsOf(id).map((k) => this._heightOf(k))); },
  pathOf(id) { return this._chainOf(id).map((c) => this.labelOf(c)).join(' - '); },
  _isIn(id, top) { return this._chainOf(id).includes(top); },
  /** What an AI app may do with it: its own choice, or the one above it. Private above always wins (C12, C13). */
  accessOf(id) { let a = 'not_shared'; for (const c of this._chainOf(id)) { if (a === 'private') break; a = this.info[c].access || a; } return a; },
  /** The saves in a smart collection. */
  smartItems(rule) { return this.data.items.filter(ruleTest(rule, { isIn: (c, top) => this._isIn(c, top), tagsOf: (i) => [...(i.tags || []), ...i.collections.flatMap((c) => this._chainOf(c).flatMap((x) => this.info[x].tags || []))] })); },

  listCollections() {
    const n = new Map(), all = new Map(), boards = new Map(), up = (m, k) => m.set(k, (m.get(k) || 0) + 1);
    for (const i of this.data.items) { i.collections.forEach((c) => up(n, c)); new Set(i.collections.flatMap((c) => this._chainOf(c))).forEach((c) => up(all, c)); }
    for (const b of this.data.boards) this._chainOf(b.collections[0]).forEach((c) => up(boards, c));
    return this.outline().collections.map((id) => {
      const i = this.info[id], k = i.rule ? this.smartItems(i.rule).length : n.get(id) || 0;
      return { id, parentId: this._up(id), name: i.name, colour: i.color || null, cover: i.cover || null, access: this.accessOf(id), ownAccess: i.access || null, rule: i.rule || null, madeBy: i.madeBy || 'user', count: k, all: i.rule ? k : all.get(id) || 0, boards: boards.get(id) || 0 };
    });
  },
  homesOf(saveId) { const i = this._find(saveId); return i ? i.collections.map((id) => ({ id, path: this.pathOf(id) })) : []; },
  /** The saves of one collection in its own order (C8). */
  orderOf(id) { return this.db.all('SELECT p.save_id AS id FROM collection_saves p JOIN saves s ON s.id = p.save_id WHERE p.collection_id = ? AND s.trashed_at IS NULL ORDER BY p.position', id).map((r) => r.id); },

  // ---------- making and changing ----------
  _must(id) { if (!this.info[id]) throw new Error('That collection isn’t there any more'); return this.info[id]; },
  _plain(id) { if (this._must(id).rule) throw new Error(`“${this.labelOf(id)}” fills itself, so nothing can be put in by hand`); }, // C16
  _nameFor(name, parent, but) {
    name = cleanName(name);
    if (!name) throw new Error('The collection needs a name');
    if (same(name, UNSORTED)) throw new Error(`“${UNSORTED}” is reserved`);
    const taken = (x) => this.data.collections.some((c) => c !== but && this._up(c) === (parent || null) && same(this.labelOf(c), x));
    if (!taken(name)) return name; // C7
    for (let n = 2; ; n++) { const x = `${name.slice(0, 59 - String(n).length).trim()} ${n}`; if (!taken(x)) return x; }
  },
  _fits(parent, height = 1) {
    if (!parent) return;
    if (this._must(parent).rule) throw new Error(`“${this.labelOf(parent)}” fills itself, so nothing can be made inside it`);
    if (this._chainOf(parent).length + height > DEEP) throw new Error('Collections can be five deep, and that would be deeper');
  },

  /** Gives its id. access: for one an AI app makes (C15). */
  createCollection(name, { parent = null, rule = null, by = 'user', access = null, hidden = false, info } = {}) {
    parent = parent || null; this._fits(parent); name = this._nameFor(name, parent);
    if (rule && !(rule = cleanRule(rule))) throw new Error('A smart collection needs at least one rule');
    const id = newId('col');
    this.change(`New collection ${name}`, () => addRow(this.db, { id, name, parent, rule, by, access: access || (by !== 'user' ? 'shared' : null), hidden, info }), { by });
    return id;
  },
  /** The same for the older calls: one with that name in the same place is given back instead of a second one. */
  addCollection(name, { inWidget = true, parent = null } = {}) {
    if (parent && !this.info[parent]) parent = null;
    return this.data.collections.find((c) => this._up(c) === (parent || null) && same(this.labelOf(c), cleanName(name))) || this.createCollection(name, { parent, hidden: !inWidget });
  },

  /** patch: { name, parent, color, cover, tags, pinned, rule, hidden }; null clears one. */
  setCollectionInfo(id, patch, by = 'user') {
    if (!this.info[id]) return null;
    const now = this.info[id], p = patch || {}, next = cleanInfo({ ...now, ...p });
    const parent = p.parent === undefined ? this._up(id) : p.parent || null;
    if (parent !== this._up(id)) {
      if (now.project && parent) throw new Error('A project can’t sit in a collection');
      if (parent && this._isIn(parent, id)) throw new Error('A collection can’t go inside itself'); // C6
      this._fits(parent, this._heightOf(id));
    }
    const name = (p.name && cleanName(p.name) !== now.name) || parent !== this._up(id) ? this._nameFor(p.name || now.name, parent, id) : now.name;
    const rule = p.rule && now.rule ? cleanRule(p.rule) || now.rule : now.rule || null;
    const hidden = p.hidden === undefined ? this.data.widgetHidden.includes(id) : !!p.hidden;
    const { colour, cover, ...extra } = next;
    const what = name !== now.name ? 'Rename' : parent !== this._up(id) ? 'Move' : 'pinned' in p ? (p.pinned ? 'Pin' : 'Unpin') : 'Edit';
    this.change(`${what} ${now.name}`, () => this.db.run('UPDATE collections SET name = ?, parent_id = ?, colour = ?, cover = ?, rule = ?, extra = ? WHERE id = ?', name, parent, colour, cover, rule ? JSON.stringify(rule) : null, JSON.stringify({ ...extra, ...(hidden ? { hidden: true } : {}) }), id), { by });
    return this.info[id];
  },
  renameCollection(id, name) { this._must(id); if (!cleanName(name)) throw new Error('The collection needs a name'); this.setCollectionInfo(id, { name }); return id; },
  setCollectionInWidget(id, show) { this.setCollectionInfo(id, { hidden: !show }); },
  /** An AI app's collection carries its mark until the user opens it. */
  openedCollection(id) { if ((this.info[id] || {}).fresh) this.change(null, () => this.db.run('UPDATE collections SET opened = 1 WHERE id = ?', id)); },

  setAccess(id, access) {
    const name = this._must(id).name; if (![null, 'not_shared', 'shared', 'private'].includes(access)) throw new Error('Unknown choice');
    this.change(access === 'shared' ? `Share ${name}` : access === 'private' ? `Make ${name} private` : `Stop sharing ${name}`, () => this.db.run('UPDATE collections SET ai_access = ? WHERE id = ?', access, id));
  },
  shareCount(id) { this._must(id); return { ...shareCount(this.db, id) }; },

  /** A project with its collections, made in one go. spec: {name, project (the template's id), color, inside: [{name, color, inside: [name]}]}. */
  addProject(spec) {
    const label = cleanName(spec && spec.name);
    if (!label) throw new Error('The project needs a name');
    if (same(label, UNSORTED) || same(label, 'other')) throw new Error(`“${label}” is reserved`);
    if (this.data.collections.some((c) => this.info[c].project && same(this.labelOf(c), label))) throw new Error(`You already have a project called “${label}”`);
    const made = [];
    const untouched = (c) => { const { name, ...rest } = this.info[c]; return DEFAULTS.includes(name) && !Object.keys(rest).length && !this._kidsOf(c).length; };
    const r = this.change(`Add ${label}`, () => {
      // In the first setup: whoever says what they collect doesn't need the five Pandora starts with. Only ever untouched ones.
      if (spec.fresh && !this.data.items.length && !this.data.trash.length && this.data.collections.every((c) => untouched(c) || this.info[this._chainOf(c)[0]].project)) for (const c of this.data.collections) if (untouched(c)) this.db.run('DELETE FROM collections WHERE id = ?', c);
      const used = new Set(), put = (name, parent, info, hidden) => {
        name = cleanName(name); const key = `${parent} ${name.toLowerCase()}`; if (!name || used.has(key)) return null;
        used.add(key); const id = addRow(this.db, { name, parent, info, hidden }); made.push(id); return id;
      };
      // Bubble's short list gets only the project's own collections, not what is inside them.
      const root = put(label, null, { project: spec.project || 'own', color: spec.color }, true);
      if (!cleanInfo({ project: spec.project }).project) this.db.run("UPDATE collections SET extra = json_set(extra, '$.project', 'own') WHERE id = ?", root);
      for (const c of (Array.isArray(spec.inside) ? spec.inside : []).slice(0, 40)) {
        const id = put(c.name, root, { color: c.color }, false);
        if (id) for (const k of (Array.isArray(c.inside) ? c.inside : []).slice(0, 40)) put(k, id, {}, true);
      }
    });
    return { name: made[0], made, did: r.id };
  },

  // ---------- pointers ----------
  /** Gives the ones that weren't in it yet (C2). */
  addToCollection(id, saveIds, by = 'user') {
    this._plain(id);
    const its = saveIds.filter((s) => this._find(s));
    return this.change(`Add to ${this.labelOf(id)}`, () => addPointers(this.db, id, its, by), { by }).result;
  },
  /** inside: out of the smaller ones in it as well, for a window that shows those too. */
  moveSaves(from, to, saveIds, { by = 'user', inside = false } = {}) {
    this._plain(to); if (from === to) return;
    const its = saveIds.filter((s) => this._find(s)), out = this._from(from, inside).filter((c) => c !== to);
    this.change(`Move to ${this.labelOf(to)}`, () => { addPointers(this.db, to, its, by); for (const c of out) dropPointers(this.db, c, its); }, { by });
  },
  removeFromCollection(id, saveIds, { by = 'user', inside = false } = {}) { this._plain(id); this.change(`Remove from ${this.labelOf(id)}`, () => { for (const c of this._from(id, inside)) dropPointers(this.db, c, saveIds); }, { by }); },
  _from(id, inside) { return !this.info[id] ? [] : inside || this.info[id].project ? this._treeOf(id) : [id]; },
  /** Out of every collection, so they are in Unsorted. */
  unsort(saveIds) {
    const its = saveIds.map((s) => this._find(s)).filter(Boolean);
    this.change(`Move to ${UNSORTED}`, () => { for (const i of its) for (const c of [...i.collections]) dropPointers(this.db, c, [i.id]); });
  },
  /** How many boards would lose them (B7). */
  onBoards(id, saveIds, { inside = false } = {}) { return new Set(this._from(id, inside).flatMap((c) => saveIds.flatMap((s) => boardsWith(this.db, c, s)))).size; },
  /** Puts one save before another in the collection's own order; before null = at the end. */
  reorderSave(id, saveId, beforeId = null) {
    this._plain(id);
    const place = (s) => (this.db.get('SELECT position AS p FROM collection_saves WHERE collection_id = ? AND save_id = ?', id, s) || {}).p;
    const its = [].concat(saveId).filter((s) => place(s)); // several go together, in the order given
    if (!its.length || its.includes(beforeId)) return;
    const next = beforeId ? place(beforeId) : null, out = new Set(its);
    let prev = null;
    for (const r of this.db.all(`SELECT save_id AS id, position AS p FROM collection_saves WHERE collection_id = ?${next ? ' AND position < ?' : ''} ORDER BY position DESC LIMIT ?`, id, ...(next ? [next] : []), its.length + 1)) if (!out.has(r.id)) { prev = r.p; break; }
    this.change('Reorder', () => { for (const s of its) { prev = between(prev, next); this.db.run('UPDATE collection_saves SET position = ? WHERE collection_id = ? AND save_id = ?', prev, id, s); } });
  },

  // ---------- trash ----------
  /** C4: it goes to the trash with the smaller ones inside it and their boards. The saves stay. */
  deleteCollection(id, by = 'user') {
    const name = this._must(id).name, ids = this._treeOf(id), out = new Set(ids), saves = this.data.items.filter((i) => i.collections.some((c) => out.has(c)));
    const at = this._trashTime(), boards = this.data.boards.filter((b) => out.has(b.collections[0])).length, cur = this.current();
    const moved = saves.filter((i) => i.collections.every((c) => out.has(c))).length;
    const r = this.change(`Delete ${name}`, () => {
      for (const c of ids) { this.db.run('UPDATE collections SET trashed_at = ? WHERE id = ? AND trashed_at IS NULL', at, c); this.db.run('UPDATE saves SET trashed_at = ? WHERE trashed_at IS NULL AND id IN (SELECT save_id FROM boards WHERE collection_id = ?)', at, c); }
      if (out.has(this.db.meta('lastCollection'))) this.db.setMeta('lastCollection', null);
    }, { by });
    if (cur && out.has(cur.id)) this._stopCollecting('deleted', this.db.get('SELECT name FROM collections WHERE id = ?', cur.id).name);
    return { ids, at, saves: saves.length, moved, boards, did: r.id };
  },
  /** C5: with its pointers, order, boards and the smaller ones. One whose parent isn't back comes to the top level. */
  // What went to the trash together has one time, and nothing else has the same one.
  _trashTime() { this._trashed = Math.max(Date.now(), (this._trashed || 0) + 1); return new Date(this._trashed).toISOString(); },
  restoreCollections(ids, at) {
    const rows = ids.map((id) => this.db.get('SELECT * FROM collections WHERE id = ? AND trashed_at IS NOT NULL', id)).filter((r) => r && (!at || r.trashed_at === at));
    if (!rows.length) return;
    this.change(`Restore ${rows[0].name}`, () => {
      for (const r of rows) { this.db.run('UPDATE collections SET trashed_at = NULL WHERE id = ?', r.id); this.db.run('UPDATE saves SET trashed_at = NULL WHERE trashed_at = ? AND id IN (SELECT save_id FROM boards WHERE collection_id = ?)', r.trashed_at, r.id); }
      for (const r of rows) {
        const up = r.parent_id && this.db.get('SELECT 1 FROM collections WHERE id = ? AND trashed_at IS NULL', r.parent_id) ? r.parent_id : null;
        this.db.run('UPDATE collections SET parent_id = ?, name = ? WHERE id = ?', up, this._nameFor(r.name, up, r.id), r.id);
      }
    });
  },
  /** Gone for good, with their boards. What was inside and isn't in this list comes back at the top level when it is restored. */
  purgeCollections(ids) {
    const all = [...new Set(ids.flatMap((id) => { const g = this.data.goneCollections.find((c) => c.id === id); return g ? g.ids : []; }))];
    if (!all.length) return 0;
    this.change(null, () => {
      for (const id of all) {
        for (const b of this.db.all('SELECT save_id AS id FROM boards WHERE collection_id = ?', id)) this._forget('saves', b.id);
        this.db.run('UPDATE collections SET parent_id = NULL WHERE parent_id = ?', id); this._forget('collections', id);
      }
    });
    return all.length;
  },

  // ---------- Collect here ----------
  // this.collectHours: how long it stays on without a save (a setting; 0 = until it is switched off).
  current(now = Date.now()) {
    const c = this.db.meta('current'); if (!c || !this.info[c.id]) return null;
    const ms = (this.collectHours === undefined ? 8 : this.collectHours) * HOUR;
    return ms && now - c.at >= ms ? null : { id: c.id, until: ms ? new Date(c.at + ms).toISOString() : null };
  },
  setCurrent(id) {
    if (id) this._plain(id); const was = this.db.meta('current'); if (!id && !was) return null;
    this.change(id ? `Collect into ${this.labelOf(id)}` : 'Stop collecting', () => this.db.setMeta('current', id ? { id, at: Date.now() } : null));
    return this.current();
  },
  _stopCollecting(why, name) { this.change(null, () => this.db.setMeta('current', null)); this.onChange({ type: 'current', id: null, why, name }); },
  /** A save went into it: the quiet hours start again. */
  _collected(ids) { const c = this.db.meta('current'); if (c && ids.includes(c.id)) this.db.setMeta('current', { ...c, at: Date.now() }); },
  /** Called now and then: switches it off after the quiet hours, and says so. */
  checkCurrent(now = Date.now()) { const c = this.db.meta('current'); if (c && this.info[c.id] && !this.current(now)) this._stopCollecting('quiet', this.labelOf(c.id)); }
};
