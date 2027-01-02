// The only place that decides what an AI app can see. app: { key, name, level: 'look' | 'add' | 'ask' }.
// Masked, in the trash, in a Private collection or anywhere not shared: for an AI app it isn't there.
// A board has no pointers: it follows the one collection it is in. What waits in the trash with its collection doesn't
// count as Unsorted, or deleting a Private collection would share what was in it.
const REACH = `
  s.trashed_at IS NULL AND a.private = 0 AND (
    s.added_by = $app OR (s.kind <> 'board' AND (a.shared = 1 OR (a.homes = 0 AND $unsorted = 1 AND NOT EXISTS (SELECT 1 FROM collection_saves t WHERE t.save_id = s.id))))
    OR (s.kind = 'board' AND EXISTS (SELECT 1 FROM boards b JOIN live_collections l ON l.id = b.collection_id WHERE b.save_id = s.id AND l.access = 'shared'))
  ) AND NOT (s.kind = 'board' AND NOT EXISTS (SELECT 1 FROM boards b JOIN live_collections l ON l.id = b.collection_id WHERE b.save_id = s.id AND l.access <> 'private'))`;
const VISIBLE = `s.masked = 0 AND s.doubtful = 0 AND ${REACH}`;
const who = (app, opts) => ({ $app: app.key, $unsorted: opts && opts.unsorted ? 1 : 0 });
/** Words as people type them, for save_search: each one is a beginning. '' when there are none. */
const matchOf = (words) => String(words || '').split(/\s+/).filter(Boolean).map((w) => `"${w.replaceAll('"', '""')}"*`).join(' ');

/** The save's row, or undefined. opts.unsorted: the user shares saves that are in no collection. */
function visibleSave(db, app, id, opts) {
  return db.get(`SELECT s.* FROM saves s JOIN save_access a ON a.save_id = s.id WHERE s.id = $id AND ${VISIBLE}`, { $id: id, ...who(app, opts) });
}

/** The best matches first; without words the newest first. */
function searchVisible(db, app, words, { limit = 20, ...opts } = {}) {
  const match = matchOf(words), rest = { $limit: limit, ...who(app, opts) };
  if (!match) return db.all(`SELECT s.id, s.kind, s.title, s.saved_at, '' AS snippet FROM saves s JOIN save_access a ON a.save_id = s.id WHERE ${VISIBLE} ORDER BY s.saved_at DESC LIMIT $limit`, rest);
  return db.all(`SELECT s.id, s.kind, s.title, s.saved_at, snippet(save_search, -1, '', '', '…', 12) AS snippet
    FROM save_search JOIN saves s ON s.id = save_search.save_id JOIN save_access a ON a.save_id = s.id
    WHERE save_search MATCH $match AND ${VISIBLE} ORDER BY bm25(save_search) LIMIT $limit`, { $match: match, ...rest });
}

/** Every save the app may see, the best matches first, or the newest without words: [{ id, seq }]. */
function allVisible(db, app, words, opts) {
  const match = matchOf(words);
  if (!match) return db.all(`SELECT s.id, s.seq FROM saves s JOIN save_access a ON a.save_id = s.id WHERE ${VISIBLE} ORDER BY s.saved_at DESC, s.seq DESC`, who(app, opts));
  return db.all(`SELECT s.id, s.seq FROM save_search JOIN saves s ON s.id = save_search.save_id JOIN save_access a ON a.save_id = s.id WHERE save_search MATCH $match AND ${VISIBLE} ORDER BY bm25(save_search), s.seq DESC`, { $match: match, ...who(app, opts) });
}
/** The words around what was found, for one save that allVisible gave. */
const snippetOf = (db, seq, words) => { const m = matchOf(words); return m ? (db.get("SELECT snippet(save_search, -1, '', '', '…', 16) AS t FROM save_search WHERE rowid = $seq AND save_search MATCH $m", { $seq: seq, $m: m }) || {}).t || '' : ''; };
/** Hidden ones among what the app could otherwise see. Never by words: a count that follows the words would say what is in them. */
const hiddenOnes = (db, app, opts) => db.all(`SELECT s.id FROM saves s JOIN save_access a ON a.save_id = s.id WHERE (s.masked = 1 OR s.doubtful = 1) AND ${REACH}`, who(app, opts)).map((r) => r.id);
/** The collections it may see: shared ones, and its own unless they are Private. */
const visibleCollections = (db, app) => new Set(db.all("SELECT l.id FROM live_collections l JOIN collections c ON c.id = l.id WHERE l.access = 'shared' OR (c.made_by = $app AND l.access <> 'private')", { $app: app.key }).map((r) => r.id));

/** What sharing a collection (and what is inside it) means, for the words next to the switch: how many saves, how many stay
 *  hidden, and how many of them are in other collections too. */
function shareCount(db, id) {
  return db.get(`WITH RECURSIVE inside(id) AS (SELECT $id UNION ALL SELECT c.id FROM collections c JOIN inside i ON c.parent_id = i.id WHERE c.trashed_at IS NULL AND COALESCE(c.ai_access, 'shared') = 'shared'),
    here AS (SELECT DISTINCT s.id, s.masked OR s.doubtful AS hidden, a.private FROM collection_saves cs JOIN saves s ON s.id = cs.save_id JOIN save_access a ON a.save_id = s.id WHERE cs.collection_id IN (SELECT id FROM inside) AND s.trashed_at IS NULL)
    SELECT COUNT(*) FILTER (WHERE NOT hidden AND NOT private) AS seen, COUNT(*) FILTER (WHERE hidden) AS hidden, COUNT(*) FILTER (WHERE private AND NOT hidden) AS private,
      COUNT(*) FILTER (WHERE EXISTS (SELECT 1 FROM collection_saves o JOIN live_collections l ON l.id = o.collection_id WHERE o.save_id = here.id AND o.collection_id NOT IN (SELECT id FROM inside))) AS elsewhere FROM here`, { $id: id });
}

module.exports = { VISIBLE, matchOf, visibleSave, searchVisible, allVisible, snippetOf, hiddenOnes, visibleCollections, shareCount };
