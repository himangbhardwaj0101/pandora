// Where a library's database is kept, and how it stays safe.
//
//   <app's settings folder>/libraries/<name>.db   the live one, which Pandora works on
//   <library folder>/library.db                   a finished copy of it, written a few seconds after a change and on quit
//
// Many library folders are in OneDrive, iCloud or on a network drive. A database that is open in such a folder can be locked,
// uploaded half-written, or swapped under the app, so the live one is never there. The copy is one finished file, swapped in
// whole: it is what moving the folder, backing it up, and opening it on another computer use.
//
// Two computers on one folder: each copy has a mark (`rev`). A mark this computer didn't write means somebody else did:
//   nothing changed here since our last copy   their copy becomes the live one
//   something did                              ours stays, what only they have is brought in, and their file is kept beside it
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { Db } = require('./db');
const { swap, settle } = require('./files');

const COPY = 'library.db';
const stamp = () => new Date().toISOString().replace(/[:.]/g, '-');
const drop = (file) => { for (const f of [file, `${file}-wal`, `${file}-shm`]) fs.rmSync(f, { force: true }); };
const look = (file) => { try { const s = fs.statSync(file); return `${s.size}:${s.mtimeMs}`; } catch { return null; } };
const damaged = (e) => [11, 26].includes(e.errcode & 255) || /damaged/.test(e.message);

class Box {
  constructor(root, home) {
    this.root = root; this.copy = path.join(root, COPY);
    const dir = path.join(home, 'libraries');
    fs.mkdirSync(dir, { recursive: true });
    const at = path.resolve(root), key = process.platform === 'win32' ? at.toLowerCase() : at;
    this.live = path.join(dir, `${crypto.createHash('sha1').update(key).digest('hex').slice(0, 16)}.db`);
    this.seen = null; // what the copy looked like when this computer last read or wrote it
  }

  /** The database, or null when there is none yet. older: the mark of a pandora.json in the folder (lib/move.js). this.recovered says when a damaged file had to be replaced. */
  open(older) {
    const has = fs.existsSync(this.copy);
    let db = null;
    if (fs.existsSync(this.live)) {
      try { db = new Db(this.live); } catch (e) {
        if (!damaged(e)) throw e;
        const kept = path.join(this.root, `library.damaged-${stamp()}.db`);
        try { fs.copyFileSync(this.live, kept); } catch {}
        drop(this.live); this.recovered = { reason: e.message, from: 'backup' };
      }
    }
    if (!has) {
      // The folder has no copy (yet), but the pandora.json this came from, or its pictures: the live one is all there is.
      // An empty folder is a new start, and another pandora.json means somebody put an older library here.
      const ours = db && older ? db.meta('movedFrom') === older : db && fs.existsSync(path.join(this.root, 'images')) && fs.readdirSync(path.join(this.root, 'images'), { withFileTypes: true }).some((f) => f.isFile());
      if (ours) return db;
      if (db) { db.close(); this.aside(); }
      return null;
    }
    const theirs = this.read();
    if (!theirs) { // the copy can't be read
      if (db) return db; // (the next copy replaces it)
      const kept = path.join(this.root, `library.damaged-${stamp()}.db`);
      fs.renameSync(this.copy, kept); this.recovered = { reason: 'library.db could not be read', from: 'nothing' };
      return null;
    }
    this.seen = look(this.copy);
    if (db && (theirs.rev === db.meta('rev') || theirs.rev === db.meta('landed'))) { drop(theirs.file); return db; }
    if (db && db.meta('ahead')) { this.bringIn(db, theirs); return db; }
    if (db) db.close();
    drop(this.live); swap(theirs.file, this.live);
    db = new Db(this.live);
    db.setMeta('ahead', null); db.setMeta('landed', theirs.rev);
    return db;
  }

  /** The folder's copy, copied out of it first: { file, rev }, or null when it can't be read. */
  read() {
    const file = `${this.live}.theirs`; drop(file);
    fs.copyFileSync(this.copy, file);
    try { const t = new Db(file), rev = t.meta('rev'); t.whole(); t.close(); return { file, rev }; } catch (e) { drop(file); if (e.newer) throw e; return null; }
  }

  /** A live one whose folder is gone or was emptied. Kept, in case. */
  aside() { fs.rmSync(`${this.live}-wal`, { force: true }); fs.rmSync(`${this.live}-shm`, { force: true }); swap(this.live, this.live.replace(/\.db$/, `.old-${stamp()}.db`)); }

  /** Before a backup is put in the folder. */
  forget() { if (fs.existsSync(this.live)) this.aside(); }

  /** A new library: what is in `db` (in memory) becomes the live one. */
  settleIn(db) {
    if (fs.existsSync(this.copy)) throw Object.assign(new Error('There is a library in this folder already'), { code: 'EEXIST' }); // the folder came back (a drive was plugged in) while Pandora ran without it
    if (fs.existsSync(this.live)) this.aside();
    db.sql.exec(`VACUUM INTO '${this.live.replaceAll("'", "''")}'`); db.close();
    return new Db(this.live);
  }

  /** Writes the folder's copy. Gives true when another computer's saves were brought in first. */
  send(db) {
    let news = false;
    fs.mkdirSync(this.root, { recursive: true });
    if (fs.existsSync(this.copy) && look(this.copy) !== this.seen) {
      const theirs = this.read();
      if (theirs && theirs.rev !== db.meta('rev') && theirs.rev !== db.meta('landed')) { this.bringIn(db, theirs); news = true; } else if (theirs) drop(theirs.file);
    }
    const rev = crypto.randomBytes(8).toString('hex'), tmp = `${this.copy}.tmp`;
    db.tx(() => { db.setMeta('rev', rev); db.setMeta('ahead', true); });
    db.whole();
    try { fs.copyFileSync(this.live, tmp); settle(tmp); swap(tmp, this.copy); } catch (e) { try { fs.unlinkSync(tmp); } catch {} throw e; }
    this.seen = look(this.copy);
    db.tx(() => { db.setMeta('landed', rev); db.setMeta('ahead', null); });
    return news;
  }

  /** Adds the saves, collections and boards that only the other file has. Nothing of ours is changed or taken out. */
  bringIn(db, theirs) {
    db.sql.exec(`ATTACH '${theirs.file.replaceAll("'", "''")}' AS o`);
    try {
      const cols = (t) => db.sql.prepare(`PRAGMA main.table_info(${t})`).all().map((c) => c.name).filter((c) => c !== 'seq').join(', ');
      const add = (t, where = '1') => db.sql.exec(`INSERT OR IGNORE INTO main.${t} (${cols(t)}) SELECT ${cols(t)} FROM o.${t} t WHERE ${where}`);
      db.tx(() => {
        db.sql.exec(`CREATE TEMP TABLE fresh AS
          SELECT id FROM o.saves WHERE id NOT IN (SELECT id FROM main.saves) AND id NOT IN (SELECT id FROM main.gone)
          UNION ALL SELECT id FROM o.collections WHERE id NOT IN (SELECT id FROM main.collections) AND id NOT IN (SELECT id FROM main.gone)`);
        const fresh = (c) => `t.${c} IN (SELECT id FROM temp.fresh)`, here = (c, t) => `t.${c} IN (SELECT id FROM main.${t})`;
        db.sql.exec('PRAGMA defer_foreign_keys = ON'); // a collection can come before the one it sits in
        add('saves', fresh('id')); add('collections', fresh('id'));
        db.sql.exec('UPDATE main.collections SET parent_id = NULL WHERE parent_id IS NOT NULL AND parent_id NOT IN (SELECT id FROM main.collections)');
        add('collection_saves', `(${fresh('save_id')} OR ${fresh('collection_id')}) AND ${here('save_id', 'saves')} AND ${here('collection_id', 'collections')}`);
        add('labels');
        db.sql.exec(`INSERT OR IGNORE INTO main.save_labels (save_id, label_id) SELECT t.save_id, m.id FROM o.save_labels t JOIN o.labels l ON l.id = t.label_id JOIN main.labels m ON m.name = l.name WHERE ${fresh('save_id')}`);
        add('boards', `${fresh('save_id')} AND ${here('collection_id', 'collections')}`);
        db.sql.exec(`DELETE FROM main.saves WHERE kind = 'board' AND id NOT IN (SELECT save_id FROM main.boards)`);
        add('placements', `${fresh('board_id')} AND ${here('board_id', 'boards')} AND (t.save_id IS NULL OR ${here('save_id', 'saves')}) AND (t.frame_id IS NULL OR t.frame_id IN (SELECT id FROM o.placements))`);
        db.sql.exec('DROP TABLE temp.fresh'); db.setMeta('ahead', true);
      });
    } finally { db.sql.exec('DETACH o'); }
    try { swap(theirs.file, path.join(this.root, `library from another computer ${stamp()}.db`)); } catch { /* in another drive */ try { fs.copyFileSync(theirs.file, path.join(this.root, `library from another computer ${stamp()}.db`)); } catch {} drop(theirs.file); }
  }
}

module.exports = { Box, COPY, stamp, drop, damaged };
