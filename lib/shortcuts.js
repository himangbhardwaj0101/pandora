// Pandora's shortcuts wear the theme's logo. Windows draws a pinned taskbar button, the Start menu and the desktop from
// the shortcut's own icon and not from the window's, so win.setIcon() alone never reaches them.
// Only shortcuts that are already there and start this very Pandora are touched, and one with an icon somebody picked
// themselves is left alone. An all-users install keeps its Start menu and desktop shortcuts where only an administrator
// may write: those stay purple, while the taskbar's pins always belong to the person.
const path = require('path'), fs = require('fs');

const same = (a, b) => !!a && !!b && path.win32.normalize(a).toLowerCase() === path.win32.normalize(b).toLowerCase();

/** Is this shortcut ours to repaint? `link` is what Electron's readShortcutLink gives; `icons` is the folder of our .ico files. */
function ours(link, exe, icons) {
  if (!same(link.target, exe)) return false;
  return !link.icon || same(link.icon, exe) || same(path.win32.dirname(link.icon), icons);
}

/** The folders a shortcut to Pandora can be in: taskbar pins, Start menu and desktop, one's own and everyone's. */
function places(app, env = process.env) {
  const data = app.getPath('appData'), menu = ['Microsoft', 'Windows', 'Start Menu', 'Programs'];
  return [
    path.join(data, 'Microsoft', 'Internet Explorer', 'Quick Launch', 'User Pinned', 'TaskBar'),
    path.join(data, ...menu), app.getPath('desktop'),
    env.ProgramData && path.join(env.ProgramData, ...menu), env.PUBLIC && path.join(env.PUBLIC, 'Desktop'),
  ].filter(Boolean);
}

let notify = null;
// Tells Windows that this shortcut looks different now, so it's redrawn at once.
function redraw(file) {
  if (!notify) notify = require('koffi').load('shell32.dll').func('void __stdcall SHChangeNotify(int32_t what, uint32_t how, str16 a, void *b)');
  notify(0x2000, 0x1005, file, null); // SHCNE_UPDATEITEM; SHCNF_PATHW | SHCNF_FLUSH
}

/** Gives every shortcut to `exe` the icon `file` (in `icons`), or the exe's own purple one when `file` is null. Returns those it changed. */
function paint({ app, shell, exe, icons, file }) {
  const icon = file || exe, done = [];
  for (const dir of places(app)) {
    let names = [];
    try { names = fs.readdirSync(dir).filter((n) => /\.lnk$/i.test(n)); } catch { continue; }
    for (const n of names) {
      const at = path.join(dir, n);
      try {
        const link = shell.readShortcutLink(at);
        if (!ours(link, exe, icons) || same(link.icon || exe, icon)) continue;
        if (shell.writeShortcutLink(at, 'update', { target: link.target, icon, iconIndex: 0 })) { done.push(at); redraw(at); }
      } catch {} // not a shortcut to a file, or not ours to write
    }
  }
  return done;
}

module.exports = { paint, ours, places };
