// Where the helper comes in: a named pipe on Windows, a socket file on a Mac. No network port. One JSON text per line.
//   helper → { id, hello | tool, args, name, key }      Pandora → { id, ok, data | text, pictures, key }, and { event: 'level', level }
const net = require('net');
const fs = require('fs');
const { TOOLS, check, allows, ToolError } = require('./schema');
const { keyOf, nameOf } = require('./apps');

const LINE_MAX = 20 * 1024 * 1024;
const PER_MINUTE = 60;
const OFF = 'AI access is off. The user can turn it on in Pandora’s settings.';
const AGAIN = 10 * 60000; // how long a "Don't allow" holds

/** deps: { on(), apps, actions, tools, askToConnect(name), did(what), no(key, set?) } — no: apps the user turned away */
class Bridge {
  constructor(deps) { this.deps = deps; this.lines = new Set(); this.asking = new Map(); this.refused = new Map(); this.changes = new Map(); this.defs = new Map(TOOLS.map((t) => [t.name, t])); }

  listen(pipe) {
    if (!pipe.startsWith('\\\\')) try { fs.unlinkSync(pipe); } catch {}
    this.server = net.createServer((s) => this._come(s));
    this.server.on('error', (e) => console.error('AI apps can’t connect', e.message));
    return new Promise((ok) => this.server.listen(pipe, () => { if (!pipe.startsWith('\\\\')) try { fs.chmodSync(pipe, 0o600); } catch {} ok(); }));
  }
  close() { for (const l of this.lines) l.socket.destroy(); if (this.server) this.server.close(); }

  _come(socket) {
    const line = { socket, key: null, gone: new AbortController() }; let parts = [], size = 0;
    this.lines.add(line);
    socket.on('error', () => {});
    socket.on('close', () => { this.lines.delete(line); line.gone.abort(); });
    socket.on('data', (d) => {
      for (let at; (at = d.indexOf(10)) >= 0; d = d.subarray(at + 1)) { parts.push(d.subarray(0, at)); const whole = Buffer.concat(parts).toString('utf8'); parts = []; size = 0; this._line(line, whole); }
      parts.push(d); size += d.length; if (size > LINE_MAX) socket.destroy();
    });
  }
  async _line(line, text) {
    let m; try { m = JSON.parse(text); } catch { line.socket.destroy(); return; }
    if (!m || typeof m !== 'object') { line.socket.destroy(); return; }
    let r; try { r = await this.answer(line, m); } catch (e) { if (!(e instanceof ToolError) && !e.edit) console.error('AI tool failed', m.tool, e); r = { ok: false, text: e instanceof ToolError || e.edit ? e.message : 'Something went wrong in Pandora. Nothing changed.' }; }
    if (!line.socket.destroyed) line.socket.write(`${JSON.stringify({ id: m.id, ...r })}\n`);
  }

  async answer(line, m) {
    const { apps, tools, actions } = this.deps, name = typeof m.name === 'string' ? m.name : '';
    if (!this.deps.on()) return { ok: false, off: true, text: OFF };
    let app = apps.find(name, m.key), key;
    if (!app) { const r = await this._connect(name, !!m.hello); if (!r) return { ok: false, text: `The user hasn’t allowed ${nameOf(name)} to connect to Pandora. They can allow it when Pandora asks.` }; ({ app, key } = r); }
    line.key = app.key;
    const give = (x) => ({ ...x, ...(key ? { key } : {}), level: app.level });
    if (m.hello) return give({ ok: true });
    const def = this.defs.get(m.tool); if (!def || !Object.hasOwn(tools, m.tool)) return give({ ok: false, text: 'Pandora doesn’t know that tool.' });
    if (!allows(app.level, def.level)) return give({ ok: false, text: app.level === 'look' ? 'This app can only look. The user can change that in Pandora’s settings.' : 'This app can’t do that. The user can change it in Pandora’s settings.' });
    if (!def.read) {
      const now = Date.now(), past = (this.changes.get(app.key) || []).filter((t) => now - t < 60000);
      if (past.length >= PER_MINUTE) return give({ ok: false, text: 'That’s more than 60 changes in a minute. Wait, then continue.' });
      this.changes.set(app.key, [...past, now]);
    }
    apps.used(app.key);
    try {
      const { data, pictures, did } = await tools[m.tool]({ ...app, gone: line.gone.signal }, check(def.input, m.args || {}));
      if (did && did.id) this.deps.did({ app: app.key, name: app.name, ...did });
      return give({ ok: true, data, pictures });
    } catch (e) { if (!(e instanceof ToolError) && !e.edit) throw e; actions.log(app, m.tool, `Tried “${def.title}”: ${e.message.split('. ')[0].slice(0, 90)}`); return give({ ok: false, text: e.message }); }
  }

  /** One question for one app, however many requests it sends meanwhile. hello: it only
   *  started, which Claude does every time it opens, so after a "Don't allow" that alone never asks again. */
  async _connect(name, hello) {
    const key = keyOf(name); if (!name) return null;
    if (Date.now() - (this.refused.get(key) || -Infinity) < AGAIN || (hello && this.deps.no(key))) return null;
    if (!this.asking.has(key)) this.asking.set(key, (async () => {
      try { const a = await this.deps.askToConnect(nameOf(name)); if (a === 'declined') { this.refused.set(key, Date.now()); this.deps.no(key, true); } if (a === 'done') this.deps.no(key, false); return a === 'done' && this.deps.on() ? (({ app, secret }) => ({ app, key: secret }))(this.deps.apps.add(name)) : null; } finally { this.asking.delete(key); }
    })());
    return this.asking.get(key);
  }

  /** Its level changed, or it was disconnected (null): the helper shows other tools. */
  tell(key, level) { for (const l of this.lines) if (l.key === key) { l.socket.write(`${JSON.stringify({ event: 'level', level })}\n`); if (!level) l.key = null; } }
  connected(key) { return [...this.lines].some((l) => l.key === key); }
  forgive() { this.refused.clear(); }
}
module.exports = { Bridge };
