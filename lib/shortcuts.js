// Pandora's shortcuts and its taskbar button wear the theme's logo. Windows draws the button, pinned or not, from the
// shortcut that carries the same app id and not from the window, so win.setIcon() alone never shows there. So:
//   pinned:      the pin's own icon is changed, and Windows is told to draw its icons again
//   not pinned:  the window gets an id that no shortcut has (WINDOW_ID), and then its own icon shows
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

const APP_ID = 'com.himang.pandora', WINDOW_ID = 'com.himang.pandora.window';

const linksIn = (dir) => { try { return fs.readdirSync(dir).filter((n) => /\.lnk$/i.test(n)).map((n) => path.join(dir, n)); } catch { return []; } };
const read = (shell, at) => { try { return shell.readShortcutLink(at); } catch { return null; } }; // null: not a shortcut to a file

/** Is Pandora pinned to the taskbar? */
const isPinned = ({ app, shell, exe }) => linksIn(places(app)[0]).some((at) => { const l = read(shell, at); return l && same(l.target, exe); });

let notify = null;
// Windows keeps the old pictures until it hears that icons changed: this one first, then everything (the taskbar only listens to that).
function redraw(files) {
  if (!notify) notify = require('koffi').load('shell32.dll').func('void __stdcall SHChangeNotify(int32_t what, uint32_t how, str16 a, void *b)');
  for (const f of files) notify(0x2000, 0x1005, f, null); // SHCNE_UPDATEITEM; SHCNF_PATHW | SHCNF_FLUSH
  notify(0x08000000, 0x1000, null, null); // SHCNE_ASSOCCHANGED
}

/** Gives every shortcut to `exe` the icon `file` (in `icons`), or the exe's own purple one when `file` is null. Returns those it changed. */
function paint({ app, shell, exe, icons, file }) {
  const icon = file || exe, pins = places(app)[0], done = [];
  for (const dir of places(app)) for (const at of linksIn(dir)) {
    const link = read(shell, at); if (!link || !ours(link, exe, icons)) continue;
    // Pinned from an open window it carries WINDOW_ID; the pin and the window must share one id, or Windows shows two buttons.
    const id = dir === pins && link.appUserModelId !== APP_ID;
    if (same(link.icon || exe, icon) && !id) continue;
    try { if (shell.writeShortcutLink(at, 'update', { target: link.target, icon, iconIndex: 0, ...(id ? { appUserModelId: APP_ID } : {}) })) done.push(at); } catch {} // not ours to write
  }
  if (done.length) redraw(done);
  return done;
}

module.exports = { paint, ours, places, isPinned, APP_ID, WINDOW_ID };
