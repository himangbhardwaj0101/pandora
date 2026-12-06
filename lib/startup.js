// "Start with Windows": Pandora's own entry in HKCU\...\Run.
// Electron's login item helpers write the exe path without quotes, so a path with a
// space ("C:\Program Files\Pandora\Pandora.exe") reads back as "C:\Program" and the
// switch always showed off. Here the entry is written quoted and read by its name.
const { execFileSync } = require('child_process');

const RUN = 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Run';
// Task Manager's Startup tab keeps its on/off here; an odd first byte means switched off.
const APPROVED = 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\StartupApproved\\Run';
const ARG = '--hidden';

const command = (exe) => `"${exe}" ${ARG}`;

// The value of `name` under `key`, or null. `reg` prints: "    name    REG_SZ    value".
function parseQuery(out, name) {
  for (const line of String(out).split(/\r?\n/)) {
    const m = line.match(/^\s+(.+?)\s{4}(REG_[A-Z_]+)\s{4}(.*)$/);
    if (m && m[1].toLowerCase() === name.toLowerCase()) return { type: m[2], value: m[3].trim() };
  }
  return null;
}

// The exe the Run value starts, quoted or not.
function exeOf(value) {
  const v = String(value || '').trim();
  if (v.startsWith('"')) return v.slice(1, v.indexOf('"', 1));
  const i = v.toLowerCase().indexOf('.exe');
  return i < 0 ? v.split(' ')[0] : v.slice(0, i + 4);
}

function makeStartup({ name, exe, run = (args) => execFileSync('reg', args, { encoding: 'utf8', windowsHide: true }) }) {
  const query = (key) => { try { return parseQuery(run(['query', key, '/v', name]), name); } catch { return null; } };
  return {
    // On when our value points at this exe and Task Manager hasn't switched it off.
    get() {
      const r = query(RUN);
      if (!r || exeOf(r.value).toLowerCase() !== String(exe).toLowerCase()) return false;
      const a = query(APPROVED);
      if (a && a.type === 'REG_BINARY' && (parseInt(a.value.slice(0, 2), 16) & 1)) return false;
      return true;
    },
    set(on) {
      if (on) {
        run(['add', RUN, '/v', name, '/t', 'REG_SZ', '/d', command(exe), '/f']);
        // Turning it on here also undoes an earlier "Disabled" from Task Manager.
        try { run(['delete', APPROVED, '/v', name, '/f']); } catch { /* not there */ }
      } else {
        try { run(['delete', RUN, '/v', name, '/f']); } catch { /* already off */ }
      }
      return this.get();
    },
  };
}

module.exports = { makeStartup, parseQuery, exeOf, command };
