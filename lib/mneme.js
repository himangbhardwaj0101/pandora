// Mneme's own list: which saves it still keeps close, and since when. The saves themselves are in the
// library; leaving Mneme never deletes anything. Kept with the app's settings, not in the library folder.
const fs = require('fs');
const path = require('path');

const KEEPS = [0, 24, 168, 720]; // hours; 0 = forever

class Mneme {
  constructor(file) {
    this.file = file; this.clips = [];
    try {
      const d = JSON.parse(fs.readFileSync(file, 'utf8'));
      this.clips = (Array.isArray(d.clips) ? d.clips : []).filter((c) => c && typeof c.id === 'string' && Number.isFinite(c.at));
    } catch { /* none yet */ }
  }
  write() {
    try { fs.mkdirSync(path.dirname(this.file), { recursive: true }); fs.writeFileSync(this.file, JSON.stringify({ version: 1, clips: this.clips })); } catch { /* the list is a convenience: the saves are safe */ }
  }
  add(id, now = Date.now()) { this.clips = [{ id, at: now }, ...this.clips.filter((c) => c.id !== id)]; this.write(); }
  drop(id) { this.clips = this.clips.filter((c) => c.id !== id); this.write(); }
  /** What's still there, newest first. Clips past their time leave for good, so a longer setting later doesn't bring them back. */
  list(keep, now = Date.now()) {
    if (keep) {
      const left = this.clips.filter((c) => now - c.at < keep * 3600e3);
      if (left.length !== this.clips.length) { this.clips = left; this.write(); }
    }
    return this.clips;
  }
}

module.exports = { Mneme, KEEPS };
