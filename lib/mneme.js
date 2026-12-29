// The Shelf's own list (called Mneme in the code): which saves it still keeps close, and since when. The
// saves themselves are in the library; leaving the Shelf never deletes anything. Kept with the app's
// settings, not in the library folder.
//
// clips: { id, at }, or { id: 'set-…', at, parts: [ids] } for several copies kept together as one card.
// fav:   ids with a star. They stay for good, as do the clips behind them.
// cats:  the collections shown as buttons on the Shelf.
// sets:  { id, parts } of every card of several, newest first. A clip leaves after its time; what belongs together is still
//        known, so the Shelf's page in Pandora can show it as one.
const fs = require('fs');
const path = require('path');

const KEEPS = [0, 24, 168, 720]; // hours; 0 = forever
const MANY = 24; // how many of a collection's saves the Shelf shows
const SETS = 500; // how many of them are remembered
const strings = (l) => (Array.isArray(l) ? [...new Set(l.filter((x) => typeof x === 'string' && x))] : []);

class Mneme {
  constructor(file) {
    this.file = file; this.clips = []; this.fav = []; this.cats = []; this.sets = [];
    try {
      const d = JSON.parse(fs.readFileSync(file, 'utf8'));
      this.clips = (Array.isArray(d.clips) ? d.clips : []).filter((c) => c && typeof c.id === 'string' && Number.isFinite(c.at))
        .map(({ id, at, parts }) => { const p = strings(parts); return p.length ? { id, at, parts: p } : { id, at }; });
      this.fav = strings(d.fav); this.cats = strings(d.cats);
      this.sets = [...(Array.isArray(d.sets) ? d.sets : []), ...this.clips].filter((s, k, l) => s && typeof s.id === 'string' && strings(s.parts).length > 1 && l.findIndex((o) => o && o.id === s.id) === k).map(({ id, parts }) => ({ id, parts: strings(parts) }));
    } catch { /* none yet */ }
  }
  write() {
    try { fs.mkdirSync(path.dirname(this.file), { recursive: true }); fs.writeFileSync(this.file, JSON.stringify({ version: 1, clips: this.clips, fav: this.fav, cats: this.cats, sets: this.sets })); } catch { /* the list is a convenience: the saves are safe */ }
  }
  add(id, now = Date.now()) {
    const was = this.clips.find((c) => c.id === id);
    this.clips = [{ ...was, id, at: now }, ...this.clips.filter((c) => c.id !== id)]; this.write();
  }
  /** Several saves as one card. They leave the list by themselves; the card stands in for them. */
  join(ids, now = Date.now()) {
    const parts = strings(ids);
    if (parts.length < 2) { if (parts[0]) this.add(parts[0], now); return parts[0] || null; }
    const id = `set-${now.toString(36)}`;
    this.clips = [{ id, at: now, parts }, ...this.clips.filter((c) => !parts.includes(c.id))];
    this.sets = [{ id, parts }, ...this.apart(parts)].slice(0, SETS); this.write(); // a save is in one of them at most
    return id;
  }
  /** The remembered sets without these saves. One save alone is no set. */
  apart(ids) { return this.sets.map((s) => ({ id: s.id, parts: s.parts.filter((p) => !ids.includes(p)) })).filter((s) => s.parts.length > 1); }
  drop(id) {
    this.sets = this.apart([id]).filter((s) => s.id !== id);
    this.clips = this.clips.flatMap((c) => { if (c.id === id) return []; if (!c.parts || !c.parts.includes(id)) return [c]; const p = c.parts.filter((x) => x !== id); if (p.length > 1) return [{ ...c, parts: p }]; this.fav = this.fav.map((f) => (f === c.id ? p[0] : f)); return [{ id: p[0], at: c.at }]; });
    this.fav = this.fav.filter((f) => f !== id); this.write();
  }
  /** Off the Shelf together, except what has a star. The saves stay in the library. `unclear` puts the last lot back. */
  clear(ids) {
    const off = new Set(strings(ids));
    this.cleared = this.clips.filter((c) => off.has(c.id) && !this.fav.includes(c.id));
    this.clips = this.clips.filter((c) => !this.cleared.includes(c)); this.write();
    return this.cleared;
  }
  unclear() {
    const back = (this.cleared || []).filter((c) => !this.clips.some((x) => x.id === c.id)); this.cleared = [];
    this.clips = [...this.clips, ...back].sort((a, b) => b.at - a.at); this.write();
    return back;
  }
  star(id, on) { this.fav = on ? [id, ...this.fav.filter((f) => f !== id)] : this.fav.filter((f) => f !== id); this.write(); }
  setCats(list) { this.cats = strings(list); this.write(); }
  renamed(from, to) { if (this.cats.includes(from)) this.setCats(this.cats.flatMap((c) => (c !== from ? [c] : to ? [to] : []))); }
  /** What's still there, newest first. Clips past their time leave for good, so a longer setting later doesn't bring them back. */
  list(keep, now = Date.now()) {
    if (keep) {
      const left = this.clips.filter((c) => now - c.at < keep * 3600e3 || this.fav.includes(c.id));
      if (left.length !== this.clips.length) { this.clips = left; this.write(); }
    }
    return this.clips;
  }
  /** The saves its window needs, out of the whole library, and how many each collection button stands for. */
  near(items, keep) {
    const ids = new Set([...this.list(keep).flatMap((c) => c.parts || [c.id]), ...this.fav]), n = {};
    for (const c of this.cats) n[c] = 0;
    const out = items.filter((i) => {
      let show = ids.has(i.id);
      for (const c of i.collections) if (c in n && n[c]++ < MANY) show = true;
      return show;
    });
    return { items: out, shelf: { fav: this.fav, cats: this.cats, n } };
  }
}

module.exports = { Mneme, KEEPS };
