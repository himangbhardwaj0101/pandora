// The way to Pandora: finds it, opens it when it is closed, and remembers this AI app's key.
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';

const arg = process.argv.indexOf('--home');
const HOME = arg > 0 && process.argv[arg + 1] ? process.argv[arg + 1] : path.join(process.platform === 'win32' ? process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming') : path.join(os.homedir(), 'Library', 'Application Support'), 'Pandora', 'ai');
const OFF = 'AI access is off. The user can turn it on in Pandora’s settings.';
const CLOSED = 'Pandora isn’t running. Ask the user to open it, then try again.';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const read = (f) => { try { return JSON.parse(fs.readFileSync(path.join(HOME, f), 'utf8')); } catch { return {}; } };

let who = '', mine = {}, socket = null, opening = null, next = 1, startedAt = 0;
const waiting = new Map();
const keyFile = () => `of-${who.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 60) || 'unknown'}.json`;
const remember = (r) => {
  if (!r.key && (!r.level || r.level === mine.level)) return;
  mine = { ...mine, ...(r.key ? { key: r.key } : {}), ...(r.level ? { level: r.level } : {}) };
  try { fs.writeFileSync(path.join(HOME, keyFile()), JSON.stringify(mine), { mode: 0o600 }); } catch (e) { console.error(e.message); }
  link.onLevel();
};

function open({ exe, args }) { // not before this, or Electron would start as plain Node
  if (!exe || Date.now() - startedAt < 15000) return; startedAt = Date.now();
  const env = { ...process.env }; delete env.ELECTRON_RUN_AS_NODE;
  try { const p = spawn(exe, [...(args || []), '--hidden'], { detached: true, stdio: 'ignore', env }); p.on('error', (e) => console.error(e.message)); p.unref(); } catch (e) { console.error(e.message); }
}
function knock(pipe) {
  return new Promise((ok, no) => {
    const s = net.connect(pipe); let rest = '';
    s.setEncoding('utf8'); s.once('error', no);
    s.once('connect', () => {
      s.on('error', () => {});
      s.on('data', (d) => { const lines = (rest + d).split('\n'); rest = lines.pop(); for (const l of lines) { let m; try { m = JSON.parse(l); } catch { continue; } if (m.event === 'level') { if (m.level) remember(m); else { mine = {}; try { fs.unlinkSync(path.join(HOME, keyFile())); } catch {} link.onLevel(); } continue; } const w = waiting.get(m.id); waiting.delete(m.id); if (w) { remember(m); w(m); } } });
      s.once('close', () => { if (socket === s) socket = null; for (const w of waiting.values()) w({ ok: false, text: 'Pandora closed before it could answer.' }); waiting.clear(); });
      s.unref(); ok(s);
    });
  });
}
/** wake: open Pandora when it isn't running, and wait up to ten seconds. */
async function connect(wake) {
  if (socket && !socket.destroyed) return socket;
  for (let n = 0; n < (wake ? 21 : 1); n++) {
    const about = read('pandora.json'); // read each time: a new start has a new name
    if (about.on === false) throw new Error(OFF);
    try { return (socket = await knock(about.pipe || '')); } catch { if (!wake) break; if (n === 0) open(about); await wait(500); }
  }
  throw new Error(CLOSED);
}
async function send(m, wake) {
  try {
    await (opening || (opening = connect(wake).finally(() => { opening = null; })));
    const id = next++, reply = new Promise((done) => waiting.set(id, done));
    socket.ref(); socket.write(`${JSON.stringify({ id, name: who, key: mine.key, ...m })}\n`);
    return await reply;
  } catch (e) { return { ok: false, text: e.message === OFF ? OFF : CLOSED }; }
}

export const link = {
  onLevel() {},
  about: () => read('pandora.json'),
  level: () => mine.level,
  /** The AI app's name. When Pandora is open, it can ask the user right away whether that app may come in. */
  meet(name) { if (who) return; who = name; mine = read(keyFile()); send({ hello: true }, false); },
  call: (tool, args) => send({ tool, args }, true)
};
