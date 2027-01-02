// A save, as the app has it (item) and as the database has it (row), and the way between the two.
const crypto = require('crypto');
const path = require('path');
const { isSure, kindsIn, partsOf, sureIn } = require('./sensitive');
const { cleanTags, COLL_TAGS } = require('./tags');
const { parseColour } = require('./notes');
const { newId, between } = require('./db');

const UNSORTED = 'Unsorted';
const NAME_MAX = 60;
const COVER = /^(b\d{1,2}|k[\w-]{1,40}|u[\w-]{1,40}\.[a-z0-9]{1,5})$/; // one of ours, a save, or an upload
const PROJECT = /^[a-z][a-z0-9-]{0,39}$/; // the template a project was made from, or "own"
const cleanName = (name) => String(name || '').trim().slice(0, NAME_MAX).trim();
// A pin is the moment it was made: true means now, a date keeps an old one (Undo), anything else is no pin.
const pinAt = (v) => (v === true ? new Date().toISOString() : typeof v === 'string' && !Number.isNaN(Date.parse(v)) ? v : null);

const kindsOf = (item) => { const t = [item.title, item.url, item.text, ...(item.comments || []).map((c) => c.text)]; return item.kind === 'note' ? kindsIn(...t) : sureIn(...t); };
const asksIn = (item) => partsOf(item).filter((p) => !isSure(p.kind)).map((p) => p.id);
/** Only a masked note keeps these two, and only when they say something. */
function tidyMask(item) {
  if (item.kind !== 'note' || item.masked !== true || !item.whole) delete item.whole;
  if (item.kind !== 'note' || item.masked !== true || !item.bare?.length || item.whole) delete item.bare;
}
/** A save's video or sound, with only what can be used. `media` without its file is no media at all. */
function mediaIn(i) {
  const on = typeof i.video === 'string' && ['video', 'sound'].includes(i.media), num = (v) => (Number.isFinite(v) && v > 0 ? v : null);
  return { media: on ? i.media : undefined, length: on ? num(i.length) : undefined, bytes: on ? num(i.bytes) : undefined, wave: on && Array.isArray(i.wave) ? i.wave.filter(Number.isFinite).slice(0, 200) : undefined, cant: on && i.cant === true ? true : undefined };
}

/** Any save, from any file, with only fields of the right type: one bad entry can't stop the library opening or break the
 *  gallery. `collections` is taken as it is. */
function normItem(i, id) {
  const str = (v) => (typeof v === 'string' ? v.toWellFormed().replaceAll('\0', '') : null), num = (v) => (Number.isFinite(v) && v > 0 ? v : null), base = (v) => (str(v) ? path.basename(str(v)) : null); // well formed: half an emoji (left by cutting a title off) and the character 0 can't be stored
  let comments = Array.isArray(i.comments) ? i.comments.filter((c) => c && typeof c.text === 'string') : [];
  if (!comments.length && i.note) comments = [{ text: String(i.note), at: i.createdAt || new Date().toISOString() }];
  const { collection, note, ...rest } = i; // eslint-disable-line no-unused-vars
  const out = {
    ...rest, id,
    kind: ['image', 'note', 'board'].includes(i.kind) ? i.kind : 'link',
    title: typeof i.title === 'string' ? str(i.title) : (i.title == null ? '' : String(i.title)),
    url: str(i.url) || null, site: str(i.site), image: base(i.image), thumb: base(i.thumb), video: base(i.video),
    text: i.kind === 'note' ? str(i.text) || '' : str(i.text), width: num(i.width), height: num(i.height), ...mediaIn(i),
    palette: Array.isArray(i.palette) ? i.palette.filter((c) => typeof c === 'string') : [],
    createdAt: typeof i.createdAt === 'string' && !isNaN(Date.parse(i.createdAt)) ? i.createdAt : new Date(0).toISOString(),
    comments
  };
  if (typeof out.masked !== 'boolean') delete out.masked;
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
  const tags = cleanTags(Array.isArray(i.tags) ? i.tags.map((t) => (typeof t === 'string' ? str(t) : t)) : []);
  if (tags.length) out.tags = tags; else delete out.tags;
  return out;
}

/** What it is, in the words of the docs (and of AI apps). */
function kindOf(item) {
  if (item.kind === 'image') return item.media || 'picture';
  if (item.kind === 'note' && item.noteKind !== 'plain' && item.noteKind !== 'list' && (item.text || '').length < 60 && parseColour((item.text || '').trim())) return 'colour';
  return item.kind;
}

const COLS = ['kind', 'title', 'body', 'image_text', 'url', 'file', 'thumb', 'colours', 'masked', 'doubtful', 'added_by', 'owner', 'saved_at', 'trashed_at', 'comments', 'extra'];
function rowOf(item) {
  const { id, kind, title, url, text, thumb, palette, masked, createdAt, deletedAt, comments, collections, tags, version, addedBy, owner, ...extra } = item; // eslint-disable-line no-unused-vars
  const note = kind === 'note', file = item.video || item.image;
  if (kind !== 'board') extra.form = kind;
  if (masked === false) extra.kept = true; // they said: keep it visible
  return {
    kind: kindOf(item), title: title || '', body: note ? text || '' : kind === 'link' ? url || '' : '', image_text: note ? null : text, url, file: file ? `images/${file}` : null, thumb: thumb || null,
    colours: palette && palette.length ? JSON.stringify(palette) : null, masked: masked === true ? 1 : 0, doubtful: masked === undefined && (item.sensitive || []).length ? 1 : 0,
    added_by: addedBy || 'user', owner: owner || 'user', saved_at: createdAt, trashed_at: deletedAt || null, comments: comments && comments.length ? JSON.stringify(comments) : null, extra: JSON.stringify(extra)
  };
}
function itemOf(row, collections, tags) {
  const { form, kept, ...extra } = JSON.parse(row.extra), kind = form || (row.kind === 'picture' ? 'image' : ['colour', 'text'].includes(row.kind) ? 'note' : row.kind);
  const item = normItem({
    ...extra, kind, title: row.title, url: row.url || (kind === 'link' ? row.body || null : null), text: kind === 'note' ? row.body : row.image_text, thumb: row.thumb, palette: row.colours ? JSON.parse(row.colours) : [],
    ...(row.masked ? { masked: true } : kept ? { masked: false } : {}), createdAt: row.saved_at, comments: row.comments ? JSON.parse(row.comments) : [], tags,
    ...(row.trashed_at ? { deletedAt: row.trashed_at } : {})
  }, row.id);
  item.collections = collections || [];
  item.version = row.version;
  if (row.added_by !== 'user') item.addedBy = row.added_by;
  if (row.owner !== 'user') item.owner = row.owner;
  return item;
}

/** Puts pointers at the front of a collection (the newest first, like everywhere), in the order given. Gives the new ones. */
function addPointers(db, collectionId, saveIds, by = 'user') {
  const fresh = saveIds.filter((id) => !db.get('SELECT 1 FROM collection_saves WHERE collection_id = ? AND save_id = ?', collectionId, id));
  let next = db.get('SELECT MIN(position) AS p FROM collection_saves WHERE collection_id = ?', collectionId).p;
  for (const id of [...fresh].reverse()) { next = between(null, next); db.run('INSERT INTO collection_saves (collection_id, save_id, position, added_by) VALUES (?, ?, ?, ?)', collectionId, id, next, by); }
  return fresh;
}

const INSERT = `INSERT INTO saves (id, ${COLS.join(', ')}) VALUES ($id, ${COLS.map((c) => `$${c}`).join(', ')})`;
const UPDATE = `UPDATE saves SET ${COLS.map((c) => `${c} = $${c}`).join(', ')} WHERE id = $id`;
/** Writes a save with its collections and labels. `by`: who put it in the collections. */
function writeItem(db, item, by = 'user') {
  const row = rowOf(item), bind = { $id: item.id };
  for (const c of COLS) bind[`$${c}`] = row[c];
  const old = db.get('SELECT version FROM saves WHERE id = ?', item.id);
  db.run(old ? UPDATE : INSERT, bind);
  // A collection in the trash keeps its pointers, for when it comes back.
  const board = item.kind === 'board', had = old && !board ? db.all('SELECT p.collection_id AS c FROM collection_saves p JOIN collections c ON c.id = p.collection_id WHERE p.save_id = ? AND c.trashed_at IS NULL ORDER BY p.seq', item.id).map((r) => r.c) : [];
  const want = board ? [] : item.collections || [];
  for (const c of had) if (!want.includes(c)) dropPointers(db, c, [item.id]);
  for (const c of want) if (!had.includes(c)) addPointers(db, c, [item.id], by);
  const tags = item.tags || [], marked = old ? db.all('SELECT l.name FROM save_labels s JOIN labels l ON l.id = s.label_id WHERE s.save_id = ? ORDER BY s.seq', item.id).map((r) => r.name) : [];
  if (tags.join('\n') !== marked.join('\n')) {
    db.run('DELETE FROM save_labels WHERE save_id = ?', item.id);
    for (const t of tags) { db.run('INSERT OR IGNORE INTO labels (id, name) VALUES (?, ?)', newId('lab'), t); db.run('INSERT INTO save_labels (save_id, label_id) SELECT ?, id FROM labels WHERE name = ?', item.id, t); }
  }
  item.version = db.get('SELECT version FROM saves WHERE id = ?', item.id).version;
}

const INSIDE = 'WITH RECURSIVE inside(id) AS (SELECT ? UNION SELECT c.id FROM collections c JOIN inside i ON c.parent_id = i.id)';
const ABOVE = 'WITH RECURSIVE above(id) AS (SELECT ? UNION SELECT c.parent_id FROM collections c JOIN above a ON c.id = a.id WHERE c.parent_id IS NOT NULL)';
/** The boards that show a save because it is in this collection, and would lose it with the pointer: B3, B7. */
const boardsWith = (db, collectionId, saveId) => db.all(`${ABOVE} SELECT DISTINCT b.save_id AS id, b.collection_id AS c FROM placements p JOIN boards b ON b.save_id = p.board_id JOIN saves s ON s.id = b.save_id
  WHERE p.save_id = ? AND s.trashed_at IS NULL AND b.collection_id IN (SELECT id FROM above)`, collectionId, saveId)
  .filter((b) => !db.get(`${INSIDE} SELECT 1 FROM collection_saves WHERE save_id = ? AND collection_id <> ? AND collection_id IN (SELECT id FROM inside)`, b.c, saveId, collectionId)).map((b) => b.id);
/** Takes saves out of a collection, and off the boards that had them from there. */
function dropPointers(db, collectionId, saveIds) {
  for (const id of saveIds) {
    for (const b of boardsWith(db, collectionId, id)) db.run('DELETE FROM placements WHERE board_id = ? AND save_id = ?', b, id);
    db.run('DELETE FROM collection_saves WHERE collection_id = ? AND save_id = ?', collectionId, id);
  }
}

// ---------- collections ----------
/** A collection's row as the windows know it: { name, parent, tags, cover, color, pinned, project, … }. */
function infoOfRow(r) {
  const x = JSON.parse(r.extra), out = { name: r.name };
  if (r.parent_id) out.parent = r.parent_id;
  if (r.colour) out.color = r.colour;
  if (r.cover) out.cover = r.cover;
  for (const k of ['tags', 'pinned', 'project']) if (x[k]) out[k] = x[k];
  if (r.ai_access) out.access = r.ai_access;
  if (r.rule) out.rule = JSON.parse(r.rule);
  if (r.made_by !== 'user') { out.madeBy = r.made_by; if (!r.opened) out.fresh = true; }
  return out;
}
/** What a window or an old file says about a collection, with only what can be used. Empty ones are null. */
function cleanInfo(i) {
  const tags = cleanTags(i.tags, COLL_TAGS);
  return {
    colour: /^#[0-9a-f]{6}$/i.test(i.color || '') ? i.color : null, cover: typeof i.cover === 'string' && COVER.test(i.cover) ? i.cover : null,
    tags: tags.length ? tags : undefined, pinned: pinAt(i.pinned) || undefined, project: typeof i.project === 'string' && PROJECT.test(i.project) ? i.project : undefined
  };
}
function addRow(db, { id = newId('col'), parent = null, name, info = {}, hidden = false, rule = null, by = 'user', access = null }) {
  const { colour, cover, ...extra } = cleanInfo(info), last = db.get('SELECT MAX(position) AS p FROM collections').p;
  db.run('INSERT INTO collections (id, parent_id, name, colour, cover, ai_access, rule, made_by, opened, position, extra) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
    id, parent, name, colour, cover, access, rule ? JSON.stringify(rule) : null, by, by === 'user' ? 1 : 0, between(last, null), JSON.stringify({ ...extra, ...(hidden ? { hidden: true } : {}) }));
  return id;
}

module.exports = { UNSORTED, NAME_MAX, COVER, PROJECT, cleanName, pinAt, kindsOf, asksIn, tidyMask, normItem, kindOf, rowOf, itemOf, writeItem, addPointers, dropPointers, boardsWith, infoOfRow, cleanInfo, addRow, INSIDE, ABOVE };
