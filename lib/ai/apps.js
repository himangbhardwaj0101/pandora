// The AI apps that may come in. What an app is called and may do is in the library (ai_apps), so another library, or
// this one on another computer, asks again. Its key is a secret: only its fingerprint is kept, in the app's own settings
// folder, never in the library, its copies or its backups.
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { LEVELS } = require('./schema');

const NAMES = [[/^claude-ai$|^claude[- ]?desktop/i, 'Claude'], [/^claude-code/i, 'Claude Code'], [/^cursor/i, 'Cursor'], [/^codex/i, 'Codex'], [/^(visual studio code|vscode)/i, 'VS Code'], [/^windsurf/i, 'Windsurf'], [/^chatgpt|^openai/i, 'ChatGPT']];
const clean = (s) => String(s || '').replace(/[\p{C}\p{Zl}\p{Zp}]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 40);
/** What an app that says it is `name` is known by: the same on every computer, so its saves stay its own. */
const keyOf = (name) => `app_${clean(name).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-+|-+$/g, '') || 'unknown'}`;
const nameOf = (name) => (NAMES.find(([re]) => re.test(name)) || [])[1] || clean(name) || 'An AI app';
const print = (secret) => crypto.createHash('sha256').update(String(secret)).digest();

class Apps {
  /** dir: a folder of Pandora's own. lib: gives the library that is open now. */
  constructor(dir, lib) { this.file = path.join(dir, 'keys.json'); this.lib = lib; }
  _keys() { try { const k = JSON.parse(fs.readFileSync(this.file, 'utf8')); return k && typeof k === 'object' ? k : {}; } catch { return {}; } }
  _write(k) { const part = `${this.file}.part`; fs.writeFileSync(part, JSON.stringify(k), { mode: 0o600 }); fs.renameSync(part, this.file); }
  get(key) { const r = this.lib().db.get('SELECT * FROM ai_apps WHERE key = ?', key); return r ? { key: r.key, name: r.name, level: r.level, connectedAt: r.connected_at, lastUsedAt: r.last_used_at } : null; }
  list() { return this.lib().db.all('SELECT key FROM ai_apps ORDER BY COALESCE(last_used_at, connected_at) DESC').map((r) => this.get(r.key)); }
  /** The app, when it has the right secret for the name it gives. */
  find(name, secret) {
    const key = keyOf(name), had = this._keys()[key]; if (!had || !secret) return null;
    const a = Buffer.from(had, 'hex'), b = print(secret);
    return a.length === b.length && crypto.timingSafeEqual(a, b) ? this.get(key) : null;
  }
  /** After the user's yes. Gives the secret, once. An older one for the same app stops working. */
  add(name) {
    const key = keyOf(name), secret = crypto.randomBytes(32).toString('base64url');
    const level = (this.get(key) || {}).level || 'look';
    this.lib().change(null, () => this.lib().db.run('INSERT INTO ai_apps (key, name, level, connected_at) VALUES (?, ?, ?, ?) ON CONFLICT (key) DO UPDATE SET name = excluded.name, connected_at = excluded.connected_at', key, nameOf(name), level, new Date().toISOString()));
    this._write({ ...this._keys(), [key]: print(secret).toString('hex') });
    return { app: this.get(key), secret };
  }
  setLevel(key, level) { if (!LEVELS.includes(level)) throw new Error('Unknown choice'); this.lib().change(null, () => this.lib().db.run('UPDATE ai_apps SET level = ? WHERE key = ?', level, key)); return this.get(key); }
  remove(key) { const { [key]: _, ...rest } = this._keys(); this._write(rest); this.lib().change(null, () => this.lib().db.run('DELETE FROM ai_apps WHERE key = ?', key)); } // eslint-disable-line no-unused-vars
  used(key) { this.lib().db.run('UPDATE ai_apps SET last_used_at = ? WHERE key = ?', new Date().toISOString(), key); }
}

module.exports = { Apps, keyOf, nameOf };
