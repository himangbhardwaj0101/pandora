// Everything AI apps did: for Activity, and to take it back.
const { newId } = require('../db');

const QUIET = 30 * 60000; // after this long without a word from an app, its next request starts a new session
const KEEP = 90; // days
// What counts as "the user changed it since". Not what Pandora does by itself: a small picture, words read, colours, hiding something private.
const LOOKS = { saves: 'title, body, comments, trashed_at', collections: 'name, parent_id, colour, cover, ai_access, rule, trashed_at', placements: 'x, y, w, h, frame_id, save_id, extra' };
const KEYED = / WHERE (?:id|save_id|seq|key)=(?:'((?:[^']|'')*)'|\d+)$/;
const rowId = (sql) => (KEYED.exec(sql) || [])[1];
const look = (db, tbl, id) => { const r = LOOKS[tbl] && id && db.get(`SELECT ${LOOKS[tbl]} FROM ${tbl} WHERE id = ?`, id); return r ? JSON.stringify(Object.values(r)) : null; };

class Actions {
  constructor(lib) { this.lib = lib; }

  /** One change by an app. work() may return anything; `tell` turns that into { summary, items, open }. */
  change(app, tool, work, tell) {
    const lib = this.lib(), lastUsed = lib.data.lastCollection, r = lib.change(null, work, { by: app.key }), told = tell(r.result), back = (r.back || []).filter((b) => b.tbl !== 'meta');
    lib.data.lastCollection = lib.data.collections.includes(lastUsed) ? lastUsed : ''; // the user's own, not the app's
    const after = {};
    for (const b of back) { const id = rowId(b.sql); if (LOOKS[b.tbl] && id) after[`${b.tbl} ${id}`] = look(lib.db, b.tbl, id); }
    const id = back.length ? this.log(app, tool, told.summary, { back, after, items: told.items || [] }) : null;
    return { result: r.result, id, ...told };
  }

  /** Reads are written down too (M8). */
  log(app, tool, summary, undo) {
    const db = this.lib().db, now = new Date(), last = db.get('SELECT session, at FROM ai_actions WHERE app_key = ? ORDER BY at DESC, rowid DESC LIMIT 1', app.key), id = newId('act');
    const session = last && now - Date.parse(last.at) < QUIET ? last.session : id;
    db.run('INSERT INTO ai_actions (id, app_key, session, tool, at, summary, undo) VALUES (?, ?, ?, ?, ?, ?, ?)', id, app.key, session, tool, now.toISOString(), summary, undo ? JSON.stringify(undo) : null);
    return id;
  }

  list({ app, before, limit = 100 } = {}) {
    const rows = this.lib().db.all(`SELECT a.rowid AS n, a.id, a.app_key, a.session, a.tool, a.at, a.summary, json_extract(a.undo, '$.items') AS items, json_extract(a.undo, '$.back') IS NOT NULL AS can, json_extract(a.undo, '$.undone') AS undone, p.name
      FROM ai_actions a LEFT JOIN ai_apps p ON p.key = a.app_key WHERE ($app IS NULL OR a.app_key = $app) AND ($before IS NULL OR a.rowid < $before) ORDER BY a.rowid DESC LIMIT $limit`, { $app: app || null, $before: before || null, $limit: Math.min(300, limit) });
    return rows.map((r) => ({ n: r.n, id: r.id, app: r.app_key, name: r.name || r.app_key.replace(/^app_/, ''), session: r.session, tool: r.tool, at: r.at, summary: r.summary, items: r.items ? JSON.parse(r.items) : [], canUndo: !!r.can && !r.undone, undone: r.undone || null }));
  }

  undo(id) { return this._undo(this.lib().db.all('SELECT id, undo FROM ai_actions WHERE id = ?', id)); }
  /** Everything one app did since it was last quiet for a while, the newest first. */
  undoSession(session) { return this._undo(this.lib().db.all("SELECT id, undo FROM ai_actions WHERE session = ? AND json_extract(undo, '$.back') IS NOT NULL ORDER BY rowid DESC", session)); }

  /** Gives { done, kept: [{ id, title }] }: what the user changed since stays as it is, and is named. */
  _undo(rows) {
    const lib = this.lib(), db = lib.db, kept = new Map(), todo = rows.map((r) => ({ id: r.id, ...JSON.parse(r.undo || '{}') })).filter((r) => r.back && !r.undone);
    if (!todo.length) return { done: 0, kept: [] };
    const keep = (tbl, id) => { const r = db.get(tbl === 'collections' ? 'SELECT name AS t FROM collections WHERE id = ?' : 'SELECT title AS t FROM saves WHERE id = ?', id); if (r) kept.set(id, { id, title: r.t || 'Untitled' }); };
    const r = lib.change(todo.length > 1 ? 'Undo what an AI app did' : 'Undo an AI app’s change', () => {
      for (const a of todo) {
        // A save it made goes to the trash, with its labels and places, and not for good (M6).
        const made = new Set(a.back.filter((b) => b.tbl === 'saves' && b.sql.startsWith('DELETE')).map((b) => b.id)), now = [], stays = new Set();
        for (const b of a.back) { // first who stays: nothing that hangs on one of those is taken away either
          const id = rowId(b.sql), was = a.after[`${b.tbl} ${id}`]; if (!LOOKS[b.tbl] || !id) continue;
          const is = look(db, b.tbl, id); if (is === null) continue;
          const used = b.tbl === 'collections' && b.sql.startsWith('DELETE') && db.get("SELECT EXISTS (SELECT 1 FROM collection_saves WHERE collection_id = $id AND added_by = 'user') OR EXISTS (SELECT 1 FROM collections WHERE parent_id = $id AND made_by = 'user') OR EXISTS (SELECT 1 FROM boards b JOIN saves s ON s.id = b.save_id WHERE b.collection_id = $id AND s.added_by = 'user') AS u", { $id: id }).u
            || b.tbl === 'saves' && made.has(b.id) && db.get("SELECT EXISTS (SELECT 1 FROM collection_saves WHERE save_id = ? AND added_by = 'user') AS u", b.id).u; // they filed it themselves
          if (is !== was || used) { stays.add(`${b.tbl} ${id}`); if (b.tbl !== 'placements') keep(b.tbl, id); }
        }
        for (const b of a.back) {
          const id = rowId(b.sql);
          if (stays.has(`${b.tbl} ${id}`) || (b.tbl !== 'saves' && made.has(b.id))) continue;
          if (b.tbl === 'saves' && made.has(b.id)) now.push({ ...b, sql: `UPDATE saves SET trashed_at = '${new Date().toISOString()}' WHERE id = '${b.id.replaceAll("'", "''")}'` });
          else if (b.tbl === 'labels' && b.sql.startsWith('DELETE')) now.push({ ...b, sql: `${b.sql} AND NOT EXISTS (SELECT 1 FROM save_labels l WHERE l.label_id = labels.id)` });
          else now.push(b);
        }
        // Takes saves out of a new collection first; if something is still in there, the collection stays.
        db.putBack(now.sort((x, y) => (x.tbl === 'collections' && x.sql.startsWith('DELETE')) - (y.tbl === 'collections' && y.sql.startsWith('DELETE'))));
      }
      const at = new Date().toISOString();
      for (const a of todo) db.run("UPDATE ai_actions SET undo = json_set(undo, '$.undone', ?) WHERE id = ?", at, a.id);
    });
    return { done: todo.length, kept: [...kept.values()], did: r.id };
  }

  sweep(now = Date.now()) { this.lib().db.run('DELETE FROM ai_actions WHERE at < ?', new Date(now - KEEP * 86400000).toISOString()); }
}

module.exports = { Actions, QUIET };
