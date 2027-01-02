// The saves of a Pandora that is running on a throwaway library, read from its database (Node 22.13 or newer).
const fs = require('fs');
const path = require('path');

module.exports = function savesIn(home) {
  const dir = path.join(home, 'userData', 'libraries');
  const file = fs.existsSync(dir) && fs.readdirSync(dir).find((f) => /^[0-9a-f]+\.db$/.test(f)); if (!file) return [];
  const { DatabaseSync } = require('node:sqlite'), { itemOf } = require('../lib/rows');
  const db = new DatabaseSync(path.join(dir, file));
  try {
    db.exec('PRAGMA busy_timeout = 2000');
    const labels = db.prepare('SELECT l.name FROM save_labels s JOIN labels l ON l.id = s.label_id WHERE s.save_id = ? ORDER BY s.seq'), names = db.prepare('SELECT c.name FROM collection_saves p JOIN collections c ON c.id = p.collection_id WHERE p.save_id = ? AND c.trashed_at IS NULL ORDER BY p.seq');
    return db.prepare("SELECT * FROM saves WHERE trashed_at IS NULL AND kind <> 'board' ORDER BY saved_at DESC, seq DESC").all().map((r) => itemOf(r, names.all(r.id).map((c) => c.name), labels.all(r.id).map((l) => l.name)));
  } finally { db.close(); }
};
