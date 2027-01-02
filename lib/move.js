// Moves a library from 1.4 or before (pandora.json + images/collections.json) into the database. Once.
//
// The old files are only read. They stay where they are, so an older Pandora still opens the library as it was on the day
// of the move; a second copy of both (….before-collections) is there in case that older one changes them.
// Everything is written to a file on the side, read back and compared, and only then put in place.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { isDeepStrictEqual } = require('util');
const { Db, newId, places } = require('./db');
const { UNSORTED, normItem, writeItem, itemOf, infoOfRow, addRow } = require('./rows');
const { stamp } = require('./box');

const OLD = 'pandora.json', DEFAULTS = ['UI', 'Branding', 'Typography', 'Illustration', 'Artwork'];
const oldName = (name) => String(name || '').trim().slice(0, 40).toWellFormed().replaceAll('\0', '');
const parse = (f) => { const d = JSON.parse(fs.readFileSync(f, 'utf8')); if (!d || typeof d !== 'object' || Array.isArray(d)) throw new Error('not a library'); return d; };
const hasOld = (root) => fs.existsSync(path.join(root, OLD)) || fs.existsSync(path.join(root, `${OLD}.bak`));
const markOf = (root) => { try { return crypto.createHash('sha1').update(fs.readFileSync(path.join(root, OLD))).digest('hex'); } catch { return null; } };
// The same collection gets the same id on two computers that both move the same library.
const idFor = (key) => { const L = '0123456789abcdefghjkmnpqrstvwxyz'; return `col_${Array.from(crypto.createHash('sha1').update(`1.4:${key}`).digest().subarray(0, 12), (b) => L[b % 32]).join('')}`; };

/** The old library as 1.4 would show it: { collections: [{ key, name, parent, info, hidden }], items, trash, last, recovered }.
 *  A file that can't be read (cut short by a crash, edited by hand) is kept aside and the copy before it is used. */
function readOld(root) {
  const file = path.join(root, OLD); let d = null, recovered = null;
  if (!fs.existsSync(file)) { try { d = parse(`${file}.bak`); } catch {} } else try { d = parse(file); } catch (e) {
    try { fs.copyFileSync(file, path.join(root, `pandora.damaged-${stamp()}.json`)); } catch {}
    recovered = { reason: String((e && e.message) || e), from: 'nothing' };
    try { d = parse(`${file}.bak`); recovered.from = 'backup'; } catch {}
  }
  if (!d) return { collections: DEFAULTS.map((key) => ({ key, name: key, parent: null, info: {}, hidden: false })), items: [], trash: [], last: '', recovered };
  // v1 used "Other" as the catch-all; it is now "Unsorted", which is never stored.
  const ok = (c) => c && c !== UNSORTED && c !== 'Other';
  const keys = [...new Set((Array.isArray(d.collections) ? d.collections : DEFAULTS).filter((c) => typeof c === 'string').map(oldName).filter(ok))];
  const seen = new Set();
  const norm = (i, inTrash) => {
    let id = typeof i.id === 'string' && i.id ? i.id : (typeof i.id === 'number' ? String(i.id) : '');
    if (!id || seen.has(id)) id = `${id || 'x'}-${crypto.randomBytes(3).toString('hex')}`;
    seen.add(id);
    const cols = [...new Set((Array.isArray(i.collections) ? i.collections : typeof i.collection === 'string' ? [i.collection] : []).filter((c) => typeof c === 'string').map(oldName).filter(ok))];
    if (!inTrash) for (const c of cols) if (!keys.includes(c)) keys.push(c); // something in Trash never brings back a collection that was renamed or deleted
    const { version, addedBy, owner, form, kept, ...out } = normItem({ ...i, kind: i.kind === 'board' ? 'link' : i.kind }, id); // eslint-disable-line no-unused-vars
    return { ...out, collections: cols };
  };
  const entries = (list) => (Array.isArray(list) ? list : []).filter((i) => i && typeof i === 'object' && !Array.isArray(i));
  const items = entries(d.items).map((i) => { const { deletedAt, ...it } = norm(i); return it; }); // eslint-disable-line no-unused-vars
  const trash = entries(d.trash).map((i) => norm(i, true)).map((i) => ({ ...i, collections: i.collections.filter((c) => keys.includes(c)), deletedAt: typeof i.deletedAt === 'string' && !isNaN(Date.parse(i.deletedAt)) ? i.deletedAt : new Date().toISOString() }));

  const infoFile = path.join(root, 'images', 'collections.json'); let all = {};
  try { const x = parse(infoFile); if (x.info && typeof x.info === 'object') all = x.info; } catch (e) { if (e.code !== 'ENOENT') { try { fs.copyFileSync(infoFile, `${infoFile}.damaged`); } catch {} } }
  const own = (k) => (Object.hasOwn(all, k) && all[k] && typeof all[k] === 'object' ? all[k] : {});
  // Three levels in a project, two outside one; anything else in the file was not followed.
  const raw = (c) => { const p = own(c).parent; return typeof p === 'string' && p && p !== c && !own(c).project && keys.includes(p) ? p : null; };
  const up = (c) => { const p = raw(c), over = p && raw(p); return !p ? null : !over || own(over).project ? p : null; };
  const hidden = new Set(Array.isArray(d.widgetHidden) ? d.widgetHidden : []), last = typeof d.lastCollection === 'string' && keys.includes(d.lastCollection) ? d.lastCollection : '';
  return { collections: keys.map((key) => ({ key, name: (typeof own(key).name === 'string' && oldName(own(key).name)) || key, parent: up(key), info: own(key), hidden: hidden.has(key) })), items, trash, last, recovered };
}

/** Everything in it, into an empty database. */
function fill(db, old) {
  const ids = new Map(old.collections.map((c) => [c.key, idFor(c.key)]));
  for (const c of old.collections) addRow(db, { id: ids.get(c.key), name: c.name, info: c.info, hidden: c.hidden });
  for (const c of old.collections) if (c.parent) db.run('UPDATE collections SET parent_id = ? WHERE id = ?', ids.get(c.parent), ids.get(c.key));
  const all = [...old.trash, ...old.items]; // newest first in both
  const inside = new Map();
  for (const i of all) for (const c of i.collections) { const id = ids.get(c); if (!inside.has(id)) inside.set(id, []); inside.get(id).push(i.id); }
  const place = new Map(); // every collection keeps the order its saves have now
  for (const [c, l] of inside) places(null, null, l.length).forEach((p, n) => place.set(`${c} ${l[n]}`, p));
  for (const i of [...all].reverse()) {
    writeItem(db, { ...i, collections: [] });
    for (const c of i.collections) { const id = ids.get(c); db.run('INSERT INTO collection_saves (collection_id, save_id, position) VALUES (?, ?, ?)', id, i.id, place.get(`${id} ${i.id}`)); }
  }
  db.setMeta('lastCollection', ids.get(old.last) || null);
  return ids;
}

/** Reads it all back and compares. Throws at the first thing that isn't the same. */
function verify(db, old, ids) {
  const plain = (o) => JSON.parse(JSON.stringify(o)), same = (a, b, what) => { if (!isDeepStrictEqual(plain(a), plain(b))) throw new Error(`The move changed ${what}`); };
  const cols = db.all('SELECT * FROM collections ORDER BY position'), info = new Map(cols.map((r) => [r.id, infoOfRow(r)]));
  same(cols.map((r) => r.id), old.collections.map((c) => ids.get(c.key)), 'the collections');
  for (const c of old.collections) { const n = info.get(ids.get(c.key)); same([n.name, n.parent || null], [c.name, c.parent ? ids.get(c.parent) : null], `the collection ${c.name}`); }
  const pointers = new Map(), labels = new Map(), put = (m, k, v) => (m.has(k) ? m.get(k).push(v) : m.set(k, [v]));
  for (const p of db.all('SELECT save_id, collection_id FROM collection_saves ORDER BY seq')) put(pointers, p.save_id, p.collection_id);
  for (const l of db.all('SELECT s.save_id, l.name FROM save_labels s JOIN labels l ON l.id = s.label_id ORDER BY s.seq')) put(labels, l.save_id, l.name);
  const rows = new Map(db.all('SELECT * FROM saves').map((r) => [r.id, r])), all = [...old.items, ...old.trash];
  if (rows.size !== all.length) throw new Error(`The move kept ${rows.size} of ${all.length} saves`);
  for (const i of all) {
    const r = rows.get(i.id); if (!r) throw new Error('The move lost a save');
    const { version, ...now } = itemOf(r, pointers.get(i.id), labels.get(i.id)); // eslint-disable-line no-unused-vars
    same(now, { ...i, collections: i.collections.map((c) => ids.get(c)) }, `the save ${i.id}`);
  }
  const found = db.get('SELECT COUNT(*) AS n FROM save_search').n;
  if (found !== all.length) throw new Error(`The search has ${found} of ${all.length} saves`);
}

function keepCopies(root) {
  for (const f of [OLD, path.join('images', 'collections.json')]) {
    const from = path.join(root, f), to = `${from}.before-collections`;
    if (fs.existsSync(from) && !fs.existsSync(to)) fs.copyFileSync(from, to);
  }
}

/** Makes the database file `to` out of the old library in `root`. Gives { recovered }. When anything goes wrong it throws,
 *  `to` isn't there, and the old files are as they were. */
function move(root, to, { check = true } = {}) {
  const tmp = `${to}.part`, clean = () => { for (const f of [tmp, `${tmp}-wal`, `${tmp}-shm`]) fs.rmSync(f, { force: true }); };
  clean();
  const old = readOld(root);
  keepCopies(root);
  let db;
  try {
    db = new Db(tmp);
    const ids = db.tx(() => { const m = fill(db, old); db.setMeta('movedFrom', markOf(root)); db.setMeta('movedAt', new Date().toISOString()); db.setMeta('movedNames', Object.fromEntries(m)); db.setMeta('ahead', true); return m; });
    if (check) verify(db, old, ids);
    db.whole(); db.close();
    fs.renameSync(tmp, to);
  } catch (e) { if (db) db.close(); clean(); throw e; }
  return { recovered: old.recovered };
}

/** Somebody went back to 1.4 for a while: the saves made there since the move come along. Gives how many. */
function catchUp(db, root) {
  const mark = markOf(root);
  if (!mark || mark === db.meta('movedFrom')) return 0;
  const old = readOld(root); if (old.recovered) return 0;
  const since = db.meta('movedAt') || '', names = db.meta('movedNames') || {};
  const fresh = old.items.filter((i) => i.createdAt > since && !db.get('SELECT 1 FROM saves WHERE id = ? UNION SELECT 1 FROM gone WHERE id = ?', i.id, i.id));
  db.tx(() => {
    for (const i of fresh.reverse()) {
      const collections = i.collections.map((key) => {
        const c = old.collections.find((x) => x.key === key), id = names[key];
        if (id && db.get('SELECT 1 FROM collections WHERE id = ? AND trashed_at IS NULL', id)) return id;
        return (names[key] = addRow(db, { id: newId('col'), name: c.name, info: c.info, hidden: c.hidden }));
      });
      writeItem(db, { ...i, collections });
    }
    db.setMeta('movedFrom', mark); db.setMeta('movedNames', names); db.setMeta('ahead', true);
  });
  return fresh.length;
}

module.exports = { hasOld, markOf, readOld, move, catchUp, DEFAULTS };
