// AI apps and Pandora: the switch, the connection, what they may do, and what the windows need to show of it. Main
// gives the parts that need Electron (deps) and calls start(); nothing else in the app knows how this works.
const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { writeZip } = require('../zip');
const { TOOLS, PROMPTS } = require('./schema');
const { Apps } = require('./apps');
const { Actions } = require('./actions');
const { Bridge } = require('./bridge');
const { makeTools } = require('./tools');

/** deps: { dir, helper, version, icon, exe, args, asNode, portable, lib(), settings, save(), tell(event), ask(request, signal) → { answer, ids? }, and the ones of tools.js } */
function createAi(deps) {
  const { dir, settings } = deps, lib = () => deps.lib();
  const ai = () => ({ on: false, unsorted: false, ...(settings().ai || {}) });
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  const apps = new Apps(dir, lib), actions = new Actions(lib);
  const tools = makeTools({ ...deps, lib, actions, unsorted: () => ai().unsorted, ask: (app, r) => deps.ask({ ...r, app: app.name }, app.gone) });
  const no = (key, set) => { const l = (settings().ai || {}).no || []; if (set === undefined) return l.includes(key); settings().ai = { ...ai(), no: [...l.filter((k) => k !== key), ...(set ? [key] : [])] }; deps.save(); };
  const bridge = new Bridge({ no, on: () => ai().on, apps, actions, tools, did: (d) => deps.tell({ type: 'did', ...d, result: undefined }), askToConnect: async (name) => { const r = await deps.ask({ kind: 'connect', app: name, title: 'wants to connect to Pandora', sub: 'It can look through the collections you share, and nothing else. You can let it do more, or switch it off, in Settings.', button: 'Allow', keep: 'Don’t allow' }); if (r.answer === 'done') setImmediate(() => deps.tell({ type: 'apps' })); return r.answer; } });
  const script = path.join(dir, 'pandora-mcp.mjs'), about = path.join(dir, 'pandora.json');
  // A new name for every start, in a file only this user can read: another program can't wait under it for the keys.
  const pipe = process.platform === 'win32' ? `\\\\.\\pipe\\pandora-${crypto.randomBytes(12).toString('hex')}` : path.join(dir.length < 80 ? dir : os.tmpdir(), `p${crypto.randomBytes(4).toString('hex')}.sock`);

  /** What the helper reads before it knocks. */
  function write() {
    const offered = TOOLS.filter((t) => Object.hasOwn(tools, t.name)).map(({ name, level, title, description, input, read, destructive }) => ({ name, level, title, description, input, read: !!read, destructive: !!destructive }));
    const part = `${about}.part`;
    fs.writeFileSync(part, JSON.stringify({ pipe, on: ai().on, version: deps.version, exe: deps.exe, args: deps.args, tools: offered, prompts: PROMPTS.filter((p) => p.name !== 'make-board' || Object.hasOwn(tools, 'create_board')) }), { mode: 0o600 }); fs.renameSync(part, about);
  }

  async function start() {
    for (const f of fs.readdirSync(dir)) if (/^p[0-9a-f]{8}\.sock$/.test(f)) try { fs.unlinkSync(path.join(dir, f)); } catch {}
    try { fs.copyFileSync(deps.helper, script); } catch (e) { console.error('the AI helper isn’t there', e.message); }
    await bridge.listen(pipe); write();
    try { actions.sweep(); } catch {}
  }
  function stop() { bridge.close(); if (!pipe.startsWith('\\\\')) try { fs.unlinkSync(pipe); } catch {} }

  const server = () => (deps.portable ? { command: 'node', args: [script, '--home', dir] } : { command: deps.asNode, args: [script, '--home', dir], env: { ELECTRON_RUN_AS_NODE: '1' } });
  const quote = (s) => (/^[\w./:@=-]+$/.test(s) ? s : `"${s}"`);

  /** What the windows can call: window.pandora.ai.* */
  const calls = {
    state: () => ({ on: ai().on, unsorted: ai().unsorted, apps: apps.list().map((a) => ({ ...a, here: bridge.connected(a.key) })) }),
    set(patch) {
      const now = ai(), next = { on: typeof patch.on === 'boolean' ? patch.on : now.on, unsorted: typeof patch.unsorted === 'boolean' ? patch.unsorted : now.unsorted };
      settings().ai = { ...next, no: next.on && !now.on ? [] : now.no }; deps.save(); if (next.on && !now.on) bridge.forgive(); write(); deps.tell({ type: 'apps' }); return calls.state();
    },
    level(key, level) { apps.setLevel(key, level); bridge.tell(key, level); deps.tell({ type: 'apps' }); return calls.state(); },
    disconnect(key) { apps.remove(key); no(key, true); bridge.tell(key, null); deps.tell({ type: 'apps' }); return calls.state(); },
    activity: (o) => actions.list(o || {}),
    undo: (id) => actions.undo(id), undoSession: (s) => actions.undoSession(s),
    /** The save was opened: its mark goes. */
    seen(id) { const i = lib()._find(id); if (i && i.unseen) { delete i.unseen; lib()._touch(id); lib()._saveLater(id); deps.tell({ type: 'seen', id }); } },
    /** Words to paste into another app's settings, and for Claude Code's command line. */
    setup: () => { const s = server(); return { json: JSON.stringify({ mcpServers: { pandora: s } }, null, 2), command: `claude mcp add pandora --scope user${s.env ? ' -e ELECTRON_RUN_AS_NODE=1' : ''} -- ${[s.command, ...s.args].map(quote).join(' ')}` }; },
    /** Makes the file that Claude's desktop app installs when it is opened, and opens it. */
    async claude() { const file = path.join(deps.downloads(), 'Pandora for Claude.mcpb'); bundle(file); return { file, opened: await deps.open2(file) }; }
  };

  function bundle(file) {
    const manifest = {
      manifest_version: '0.3', name: 'pandora', display_name: 'Pandora', version: deps.version, description: 'Search, file and add to your Pandora library.',
      long_description: 'Claude can look through the collections you share in Pandora. What it may do beyond that is up to you, in Pandora’s settings. Everything stays on this computer until you ask Claude something; what it reads then goes to Claude like anything else in a chat.',
      author: { name: 'Pandora' }, homepage: 'https://openpandora.pages.dev', icon: 'icon.png',
      server: { type: 'node', entry_point: 'server/pandora-mcp.mjs', mcp_config: { command: 'node', args: ['${__dirname}/server/pandora-mcp.mjs', '--home', dir] } }, // eslint-disable-line no-template-curly-in-string
      tools: TOOLS.filter((t) => Object.hasOwn(tools, t.name)).map((t) => ({ name: `pandora_${t.name}`, description: t.title })), tools_generated: true, prompts_generated: true,
      compatibility: { platforms: ['darwin', 'win32'] }
    };
    writeZip(file, [{ name: 'manifest.json', data: Buffer.from(JSON.stringify(manifest, null, 2)) }, { name: 'server/pandora-mcp.mjs', data: fs.readFileSync(script) }, { name: 'icon.png', data: fs.readFileSync(deps.icon) }]);
  }

  return { start, stop, calls, bundle, tools, apps, actions, bridge, write };
}
module.exports = { createAi };
