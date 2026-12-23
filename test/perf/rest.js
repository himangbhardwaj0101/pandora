// What Pandora costs while nobody uses it: node test/perf/rest.js [the app]   (Mac or Windows)
// For Bubble, the Shelf, and each with the Gallery open: memory, and the processor over 30 quiet seconds after a rest.
// Memory is what each system itself calls an app's own: "Memory" in Activity Monitor, private bytes on Windows.
const { spawn, execFileSync } = require('child_process');
const fs = require('fs'), os = require('os'), path = require('path');
const { buildMessyLibrary } = require('../fixtures/messy-library');
const REPO = path.resolve(__dirname, '..', '..'), MAC = process.platform === 'darwin', APP = process.argv[2];
const exe = !APP ? require('electron') : APP.endsWith('.app') ? path.join(APP, 'Contents/MacOS/Pandora') : APP;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ps = (cmd) => execFileSync('powershell', ['-NoProfile', '-Command', cmd], { encoding: 'utf8' });
/** Every process of this start: [{ pid, mb, cpu }], cpu in seconds so far. */
function look(pid) {
  if (MAC) {
    const all = execFileSync('ps', ['-axo', 'pid=,ppid=,time='], { encoding: 'utf8' }).trim().split('\n').map((l) => l.trim().split(/\s+/)), mine = new Set([String(pid)]);
    for (let i = 0; i < 4; i++) for (const [p, up] of all) if (mine.has(up)) mine.add(p);
    return all.filter(([p]) => mine.has(p)).map(([p, , t]) => {
      const f = /phys_footprint:\s*([\d.]+)\s*(KB|MB|GB|B)/.exec(execFileSync('footprint', ['-p', p], { encoding: 'utf8' })) || /Footprint:\s*([\d.]+)\s*(KB|MB|GB|B)/.exec(execFileSync('footprint', ['-p', p], { encoding: 'utf8' })) || [0, 0, 'MB'];
      return { pid: p, mb: +f[1] * { B: 1e-6, KB: 1 / 1024, MB: 1, GB: 1024 }[f[2]], cpu: t.split(/[-:]/).reduce((a, x) => a * 60 + +x, 0) };
    });
  }
  return JSON.parse(ps(`$a=Get-CimInstance Win32_Process|select ProcessId,ParentProcessId;$m=@(${pid});1..4|%{$a|%{if($m -contains $_.ParentProcessId -and $m -notcontains $_.ProcessId){$m+=$_.ProcessId}}};ConvertTo-Json @(Get-Process -Id $m -EA 0|%{@{pid=$_.Id;mb=$_.PrivateMemorySize64/1MB;cpu=$_.TotalProcessorTime.TotalSeconds}})`));
}
const sum = (l, k) => l.reduce((a, x) => a + x[k], 0);
(async () => {
  const out = {};
  for (const [name, helper, gallery] of [['Bubble', 'pyxis'], ['Shelf', 'mneme'], ['Shelf and Gallery', 'mneme', true]]) {
    const home = fs.mkdtempSync(path.join(os.tmpdir(), 'pd-rest-')); buildMessyLibrary(home, { helper });
    const p = spawn(exe, [...(APP ? [] : [REPO]), ...(gallery ? ['--gallery'] : [])], { env: { ...process.env, PANDORA_TEST_HOME: home }, stdio: 'ignore' });
    await sleep(40000);
    const a = look(p.pid), t = Date.now(); await sleep(30000); const b = look(p.pid), s = (Date.now() - t) / 1000;
    out[name] = { memoryMB: Math.round(sum(b, 'mb')), processor: `${((sum(b, 'cpu') - sum(a, 'cpu')) / s * 100).toFixed(1)}% of one core`, processes: b.length };
    console.log(name, JSON.stringify(out[name]), b.map((x) => Math.round(x.mb)).join('+'));
    if (MAC) p.kill('SIGKILL'); else ps(`taskkill /T /F /PID ${p.pid}`); await sleep(1500);
  }
  if (process.env.PD_OUT) { fs.mkdirSync(process.env.PD_OUT, { recursive: true }); fs.writeFileSync(path.join(process.env.PD_OUT, `rest-${process.platform}-${process.arch}.json`), JSON.stringify(out, null, 1)); }
})();
