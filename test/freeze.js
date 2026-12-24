// Starts Pandora with the Shelf again and again on real Windows, uses it, and shuts it. Pandora has to answer the whole
// time. If it stops answering, Windows' own debugger says what every thread was waiting for.
//   node test/freeze.js [how many starts]
const { execFileSync } = require('child_process');
const fs = require('fs');
const { launch } = require('./visual/app');
const { GROUPS } = require('./visual/groups');

const LONG = 25000;
const within = (p, what) => { let t; return Promise.race([p, new Promise((_r, no) => { t = setTimeout(() => no(Object.assign(new Error(`stuck: ${what}`), { stuck: true })), LONG); })]).finally(() => clearTimeout(t)); };
const CDB = 'C:\\Program Files (x86)\\Windows Kits\\10\\Debuggers\\x64\\cdb.exe';
function threads(pid, all) {
  if (!fs.existsSync(CDB)) return 'no debugger here';
  try { return execFileSync(CDB, ['-p', String(pid), '-pv', '-y', 'srv*C:\\symbols*https://msdl.microsoft.com/download/symbols', '-c', `.lines -d; ${all ? '~*kn 40' : '~0kn 80'}; q`], { encoding: 'utf8', timeout: 240000, maxBuffer: 1 << 26 }).split(/Reading initial command.*/)[1].split('quit:')[0]; }
  catch (e) { return `${e.message}\n${e.stdout || ''}`; }
}

(async () => {
  const group = GROUPS.find((g) => g.name === 'shelf'), rounds = Number(process.argv[2]) || 30;
  let stuck = 0, slowest = 0;
  for (let i = 0; i < rounds; i++) {
    const st = group.states[i % group.states.length], from = Date.now();
    let c = null, pids = [];
    const answer = () => within(c.app.evaluate(() => 1), 'main');
    try {
      c = await launch({ fixture: group.fixture, name: 'freeze' });
      pids = await within(c.app.evaluate(({ app }) => app.getAppMetrics().map((p) => [p.type, p.pid])), 'main');
      const page = await within(group.on.start(c), 'start'); await answer();
      await within(group.on.ready(page, group, c), 'ready'); await answer();
      await within(st.go(page, c), st.name).catch((e) => { if (e.stuck) throw e; console.log(`   ${st.name}: ${String(e.message).split('\n')[0]}`); });
      await answer();
      await within(c.close(), 'closing');
      slowest = Math.max(slowest, Date.now() - from);
    } catch (e) {
      stuck++;
      console.log(`✗ start ${i + 1}, ${st.name}: ${e.message}`);
      for (const [type, pid] of pids) if (/Browser|GPU/.test(type)) console.log(`---- ${type}\n${threads(pid, type !== 'Browser')}`);
      for (const [, pid] of pids) try { process.kill(pid); } catch {}
      await new Promise((r) => setTimeout(r, 2000));
      if (stuck >= 3) break;
    }
  }
  console.log(`${stuck ? '✗' : '✓'} ${rounds} starts with the Shelf, stuck ${stuck} times, slowest round ${(slowest / 1000).toFixed(1)} s`);
  process.exit(stuck ? 1 : 0);
})();
