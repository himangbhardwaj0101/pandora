// The library's database. Every call to node:sqlite is behind this file. Where the files are: lib/box.js.
const crypto = require('crypto');
const { DatabaseSync } = quietly(() => require('node:sqlite'));
const { generateKeyBetween, generateNKeysBetween } = require('fractional-indexing');

// Plain Node (the tests) says once that SQLite is new. Electron doesn't.
function quietly(f) {
  const was = process.emitWarning;
  process.emitWarning = (w, ...rest) => { if (!/SQLite is an experimental/.test(String(w && w.message || w))) was.call(process, w, ...rest); };
  try { return f(); } finally { process.emitWarning = was; }
}

// Each step takes a library from the version before it to the next. Never change one that has shipped: add another.
const STEPS = [`
CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT) WITHOUT ROWID; -- JSON values: lastCollection, current, movedFrom … and box.js's own
CREATE TABLE gone (id TEXT PRIMARY KEY) WITHOUT ROWID;              -- saves and collections deleted for good: another computer's copy never brings them back

CREATE TABLE saves (
  seq        INTEGER PRIMARY KEY,           -- only for save_search and for order; everything else uses id
  id         TEXT NOT NULL UNIQUE,              -- saves from before 1.5 keep their old id: their files are named after it
  kind       TEXT NOT NULL,                 -- picture, video, sound, link, colour, text, note, board
  title      TEXT NOT NULL DEFAULT '',
  body       TEXT NOT NULL DEFAULT '',      -- a note's Markdown, a link's address, a colour's code
  image_text TEXT,                          -- words read from a picture; NULL = not read yet
  url        TEXT,                          -- where it came from
  file       TEXT,                          -- path inside the library folder: 'images/<name>'
  thumb      TEXT,                          -- its small picture, in images/thumbs/
  colours    TEXT,                          -- JSON list of hex codes
  masked     INTEGER NOT NULL DEFAULT 0,
  doubtful   INTEGER NOT NULL DEFAULT 0,    -- something private was recognised and nobody said yet whether to hide it. AI apps don't get it
  version    INTEGER NOT NULL DEFAULT 1,    -- goes up with every change of the title or the words
  added_by   TEXT NOT NULL DEFAULT 'user',
  owner      TEXT NOT NULL DEFAULT 'user',  -- becomes 'user' once they edit an AI note
  saved_at   TEXT NOT NULL,
  trashed_at TEXT,
  comments   TEXT,                          -- JSON list: text, at, box
  extra      TEXT NOT NULL DEFAULT '{}'     -- JSON: everything else the app keeps about a save (see library.js, rowOf)
);
CREATE INDEX saves_by_time ON saves(saved_at);

CREATE TABLE collections (
  id         TEXT PRIMARY KEY,
  parent_id  TEXT REFERENCES collections(id),
  name       TEXT NOT NULL,
  colour     TEXT,
  cover      TEXT,                          -- 'b3' one of ours, 'k<save id>' a save, 'u<file>' an upload; empty = the newest saves
  ai_access  TEXT CHECK (ai_access IN ('not_shared', 'shared', 'private')), -- empty follows the parent
  rule       TEXT,                          -- JSON, smart collections only
  made_by    TEXT NOT NULL DEFAULT 'user',
  opened     INTEGER NOT NULL DEFAULT 1,    -- 0 = made by an AI app and not opened by the user yet
  position   TEXT NOT NULL,                 -- its place among all collections
  trashed_at TEXT,
  extra      TEXT NOT NULL DEFAULT '{}'     -- JSON: labels, pinned, project (template id), hidden (not in Bubble)
);

CREATE TABLE collection_saves (             -- the pointers. A save's own list is in the order they were made (seq)
  seq           INTEGER PRIMARY KEY,
  collection_id TEXT NOT NULL REFERENCES collections(id) ON DELETE CASCADE,
  save_id       TEXT NOT NULL REFERENCES saves(id) ON DELETE CASCADE,
  position      TEXT NOT NULL,              -- its place in this collection, smallest first
  added_by      TEXT NOT NULL DEFAULT 'user',
  UNIQUE (collection_id, save_id)
);
CREATE INDEX pointers_by_save ON collection_saves(save_id);
CREATE INDEX pointers_in_order ON collection_saves(collection_id, position);

CREATE TABLE labels (id TEXT PRIMARY KEY, name TEXT NOT NULL UNIQUE COLLATE NOCASE);
CREATE TABLE save_labels (
  seq      INTEGER PRIMARY KEY,
  save_id  TEXT NOT NULL REFERENCES saves(id) ON DELETE CASCADE,
  label_id TEXT NOT NULL REFERENCES labels(id) ON DELETE CASCADE,
  UNIQUE (save_id, label_id)
);

CREATE TABLE boards (
  save_id       TEXT PRIMARY KEY REFERENCES saves(id) ON DELETE CASCADE,
  collection_id TEXT NOT NULL REFERENCES collections(id),
  view          TEXT                        -- JSON: position and zoom
);
CREATE INDEX boards_by_collection ON boards(collection_id);
CREATE TABLE placements (
  id       TEXT PRIMARY KEY,
  board_id TEXT NOT NULL REFERENCES boards(save_id) ON DELETE CASCADE,
  type     TEXT NOT NULL,                   -- save, text, arrow or frame
  save_id  TEXT REFERENCES saves(id) ON DELETE CASCADE,
  frame_id TEXT REFERENCES placements(id) ON DELETE SET NULL,
  x REAL NOT NULL DEFAULT 0, y REAL NOT NULL DEFAULT 0,
  w REAL NOT NULL DEFAULT 0, h REAL NOT NULL DEFAULT 0,
  layer    TEXT NOT NULL,
  extra    TEXT                             -- JSON: crop, fade, flip, loop, words, arrow ends
);
CREATE INDEX placements_by_board ON placements(board_id);
CREATE INDEX placements_by_save ON placements(save_id);
CREATE INDEX placements_by_frame ON placements(frame_id);

CREATE TABLE ai_apps (
  key TEXT PRIMARY KEY, name TEXT NOT NULL,
  level TEXT NOT NULL DEFAULT 'look' CHECK (level IN ('look', 'add', 'ask')),
  connected_at TEXT NOT NULL, last_used_at TEXT
);
CREATE TABLE ai_actions (
  id TEXT PRIMARY KEY, app_key TEXT NOT NULL, session TEXT NOT NULL,
  tool TEXT NOT NULL, at TEXT NOT NULL, summary TEXT NOT NULL,
  undo TEXT                                 -- JSON needed to reverse it; empty for reads
);
CREATE INDEX actions_by_time ON ai_actions(at);

CREATE VIRTUAL TABLE save_search USING fts5(
  save_id UNINDEXED, title, body, image_text,
  tokenize = 'unicode61 remove_diacritics 2', prefix = '2 3'
);
-- Kept up by the database itself, so no code can forget it. A masked save puts nothing but its title in here.
CREATE TRIGGER search_add AFTER INSERT ON saves BEGIN
  INSERT INTO save_search (rowid, save_id, title, body, image_text) VALUES (new.seq, new.id, new.title,
    CASE WHEN new.masked THEN '' ELSE new.body END, CASE WHEN new.masked THEN '' ELSE COALESCE(new.image_text, '') END);
END;
CREATE TRIGGER search_change AFTER UPDATE OF title, body, image_text, masked ON saves
WHEN old.title IS NOT new.title OR old.body IS NOT new.body OR old.image_text IS NOT new.image_text OR old.masked IS NOT new.masked BEGIN
  UPDATE save_search SET title = new.title, body = CASE WHEN new.masked THEN '' ELSE new.body END,
    image_text = CASE WHEN new.masked THEN '' ELSE COALESCE(new.image_text, '') END WHERE rowid = new.seq;
END;
CREATE TRIGGER search_drop AFTER DELETE ON saves BEGIN DELETE FROM save_search WHERE rowid = old.seq; END;
-- The same for a note's version: whoever changes the title or the words, it goes up.
CREATE TRIGGER version_up AFTER UPDATE OF title, body ON saves WHEN old.title IS NOT new.title OR old.body IS NOT new.body BEGIN
  UPDATE saves SET version = old.version + 1 WHERE seq = new.seq;
END;

-- Each live collection with its real AI access. Private above always wins.
CREATE VIEW live_collections AS
WITH RECURSIVE tree(id, access) AS (
  SELECT id, COALESCE(ai_access, 'not_shared') FROM collections WHERE parent_id IS NULL AND trashed_at IS NULL
  UNION ALL
  SELECT c.id, CASE WHEN tree.access = 'private' THEN 'private' ELSE COALESCE(c.ai_access, tree.access) END
  FROM collections c JOIN tree ON c.parent_id = tree.id WHERE c.trashed_at IS NULL
)
SELECT id, access FROM tree;

-- For each save: how many homes it has, and whether any is shared or private.
CREATE VIEW save_access AS
SELECT s.id AS save_id,
       COUNT(l.id)                            AS homes,
       COALESCE(MAX(l.access = 'shared'), 0)  AS shared,
       COALESCE(MAX(l.access = 'private'), 0) AS private
FROM saves s
LEFT JOIN collection_saves cs ON cs.save_id = s.id
LEFT JOIN live_collections l  ON l.id = cs.collection_id
GROUP BY s.id;
`];
const VERSION = STEPS.length;

const LETTERS = '0123456789abcdefghjkmnpqrstvwxyz'; // 32 characters, no i, l, o or u
/** prefix: sav, col, plc, lab or act */
const newId = (prefix) => `${prefix}_${Array.from(crypto.randomBytes(12), (b) => LETTERS[b % 32]).join('')}`;

// table, its key, the column that says which save, collection or board it is about, and for a pointer its collection
const WATCHED = [['saves', 'id', 'id'], ['collections', 'id', 'id'], ['collection_saves', 'seq', 'save_id', 'collection_id'], ['labels', 'id', 'id'], ['save_labels', 'seq', 'save_id'], ['boards', 'save_id', 'save_id'], ['placements', 'id', 'board_id'], ['meta', 'key', 'key']];
const QUIET = "new.key IN ('lastCollection', 'current')"; // the rest of meta is never undone

class Db {
  /** Opens the file, or makes it. Throws when it can't be read, is damaged, or is from a newer Pandora (err.newer). */
  constructor(file) {
    this.file = file;
    this.sql = new DatabaseSync(file, { timeout: 2000 }); // waits two seconds for a file another program holds
    this.kept = new Map();
    try {
      this.sql.exec('PRAGMA journal_mode = WAL; PRAGMA synchronous = FULL; PRAGMA foreign_keys = ON; PRAGMA temp_store = MEMORY;');
      const v = this.get('PRAGMA user_version').user_version;
      if (v > VERSION) throw Object.assign(new Error('This library was used by a newer version of Pandora. Update Pandora to open it.'), { newer: true });
      if (v && this.get('PRAGMA quick_check').quick_check !== 'ok') throw new Error('the library file is damaged');
      for (let n = v; n < VERSION; n++) this.tx(() => { this.sql.exec(STEPS[n]); this.sql.exec(`PRAGMA user_version = ${n + 1}`); });
      this.watch();
    } catch (e) { this.close(); throw e; }
  }

  /** A statement, prepared once. */
  q(text) { let s = this.kept.get(text); if (!s) this.kept.set(text, s = this.sql.prepare(text)); return s; }
  get(text, ...a) { return this.q(text).get(...a); }
  all(text, ...a) { return this.q(text).all(...a); }
  /** How many rows it changed. */
  run(text, ...a) { return Number(this.q(text).run(...a).changes); }

  /** All of it or none of it. One inside another joins the outer one. */
  tx(work) {
    if (this.sql.isTransaction) return work();
    this.sql.exec('BEGIN IMMEDIATE');
    try { const r = work(); this.sql.exec('COMMIT'); return r; } catch (e) { try { if (this.sql.isTransaction) this.sql.exec('ROLLBACK'); } catch {} throw e; }
  }

  // ---------- undo ----------
  // While an action is open, the database itself writes down how to put every changed row back: only the columns that
  // changed, so undoing an older step leaves a later change of something else alone. (sqlite.org/undoredo.html)
  watch() {
    const lit = (c) => `quote(old."${c}")`;
    this.sql.exec('CREATE TEMP TABLE undo_log (n INTEGER PRIMARY KEY, tbl TEXT, id TEXT, also TEXT, sql TEXT); CREATE TEMP TABLE undo_on (on_ INTEGER); INSERT INTO undo_on VALUES (0);');
    for (const [t, key, about, also] of WATCHED) {
      const cols = this.sql.prepare(`PRAGMA table_info(${t})`).all().map((c) => c.name), when = (x) => `WHEN (SELECT on_ FROM undo_on)${t === 'meta' ? ` AND ${QUIET.replace('new', x)}` : ''}`;
      const at = (r) => `' WHERE ${key}=' || quote(${r}.${key})`, log = (r, sql) => `INSERT INTO undo_log (tbl, id, also, sql) VALUES ('${t}', ${r}.${about}, ${also ? `${r}.${also}` : 'NULL'}, ${sql});`;
      this.sql.exec(`
        CREATE TEMP TRIGGER undo_i_${t} AFTER INSERT ON main.${t} ${when('new')} BEGIN ${log('new', `'DELETE FROM ${t}' || ${at('new')}`)} END;
        CREATE TEMP TRIGGER undo_d_${t} BEFORE DELETE ON main.${t} ${when('old')} BEGIN ${log('old', `'INSERT OR IGNORE INTO ${t} (${cols.join(',')}) VALUES (' || ${cols.map(lit).join(" || ',' || ")} || ')'`)} END;
        CREATE TEMP TRIGGER undo_u_${t} AFTER UPDATE ON main.${t} ${when('old')} BEGIN ${log('old', `'UPDATE ${t} SET ${key}=${key}' || ${cols.filter((c) => c !== key && c !== 'version').map((c) => `CASE WHEN old."${c}" IS NOT new."${c}" THEN ',"${c}"=' || ${lit(c)} ELSE '' END`).join(' || ')} || ${at('old')}`)} END;`);
    }
  }
  /** Does the work and gives back { result, back }: `back` is what undo() needs, or null when nothing changed. */
  record(work) {
    if (this.recording) return { result: work(), back: null };
    this.recording = true;
    try {
      let back = null;
      const result = this.tx(() => {
        this.sql.exec('DELETE FROM undo_log; UPDATE undo_on SET on_ = 1');
        const r = work();
        this.sql.exec('UPDATE undo_on SET on_ = 0');
        const rows = this.all('SELECT tbl, id, also, sql FROM undo_log ORDER BY n DESC').filter((r) => !/^UPDATE \w+ SET (\w+)=\1 WHERE/.test(r.sql)).map((r) => ({ ...r }));
        this.sql.exec('DELETE FROM undo_log');
        if (rows.length) back = rows;
        return r;
      });
      return { result, back };
    } finally { this.recording = false; }
  }
  /** Puts back what record() gave, inside another record(). */
  putBack(back) {
    for (const r of back) try { this.sql.exec(r.sql); } catch (e) { if ((e.errcode & 255) !== 19) throw e; } // 19: it pointed at something deleted for good since
  }

  meta(key) { const r = this.get('SELECT value FROM meta WHERE key = ?', key); return r ? JSON.parse(r.value) : null; }
  setMeta(key, value) { if (value == null) this.run('DELETE FROM meta WHERE key = ?', key); else this.run('INSERT INTO meta VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value', key, JSON.stringify(value)); }

  /** Everything into the one file, so that it can be copied. */
  whole() { const r = this.get('PRAGMA wal_checkpoint(TRUNCATE)'); if (r.busy) throw Object.assign(new Error('database is locked'), { errcode: 5 }); }
  close() { this.kept.clear(); try { this.sql.close(); } catch {} }
}

/** A place between two others in a list (either can be null), and n of them in order. */
const between = (a, b) => generateKeyBetween(a || null, b || null);
const places = (a, b, n) => generateNKeysBetween(a || null, b || null, n);

module.exports = { Db, VERSION, newId, between, places };
