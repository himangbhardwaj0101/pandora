// Everything about Pandora that is the Mac's own way: window buttons, Dock, menus, permissions, opening at login.
// main.js asks for it only on a Mac. What it needs from macOS itself, below Electron, is in lib/mackeys.js.
const { app, Menu, nativeImage, shell, dialog, systemPreferences } = require('electron');
const path = require('path');
const fs = require('fs');
const mackeys = require('./mackeys');

const art = (name) => { const own = path.join(process.resourcesPath, 'mac', name); return fs.existsSync(own) ? own : path.join(__dirname, '..', 'assets', 'mac', name); };

// The small windows are panels: they come to the front and take the keyboard without bringing Pandora's other windows
// with them, and the app you were in stays the one in front, as on Windows.
const PANEL = { type: 'panel' };
// The Gallery keeps the Mac's own three buttons, at the top of the strip (renderer/src/shell.tsx).
const WINDOW = { titleBarStyle: 'hidden', trafficLightPosition: { x: 10, y: 14 }, acceptFirstMouse: false };

// A window that folds keeps the keyboard on a Mac, and nothing shows it: what you type next would go nowhere. So the app
// you were in is remembered as the Shelf or Bubble opens, and gets the keyboard back as it closes.
let before = null;
function takesKeys() { const pid = mackeys.inFront(); if (pid) before = pid; else if (app.isActive?.()) before = null; }
function givesKeys(win, gallery) {
  if (!win.isFocused()) return;
  const pid = before; before = null;
  win.blur(); win.showInactive(); // blur puts it away behind everything, so it is shown again at once
  if (pid) { if (app.isActive?.() !== false) mackeys.bring(pid); } else if (gallery && !gallery.isDestroyed() && gallery.isVisible() && !gallery.isMinimized()) gallery.focus();
}

/** On every desktop, and over apps that fill the screen: Bubble and the Shelf are there wherever you are. */
function everywhere(win) { win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true, skipTransformProcessType: true }); }

// Pandora is in the Dock while its Gallery is open, the way it has a taskbar button on Windows. The rest of the time only
// the menu bar icon is there. (The app starts without a Dock icon: LSUIElement in package.json.)
function dressDock(theme) {
  if (!app.dock) return;
  const own = art(`dock-${theme}.png`), img = nativeImage.createFromPath(theme && theme !== 'default' && fs.existsSync(own) ? own : art('dock.png'));
  if (!img.isEmpty()) app.dock.setIcon(img);
}
async function inDock(on, theme) {
  if (!app.dock) return;
  if (!on) { app.dock.hide(); return; }
  await app.dock.show(); dressDock(theme);
}

// The menu at the top of the screen. The keys for copy, paste and undo come from it on a Mac. Pandora's own shortcuts
// are not in it, because they can be changed: the page hears those first.
function menu({ openGallery, updates }) {
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    { label: 'Pandora', submenu: [
      { role: 'about' }, { label: 'Check for Updates…', click: updates }, { type: 'separator' },
      { label: 'Settings…', click: () => openGallery('settings:widget') }, { type: 'separator' },
      { role: 'hide' }, { role: 'hideOthers' }, { role: 'unhide' }, { type: 'separator' }, { role: 'quit', label: 'Quit Pandora' },
    ] },
    { label: 'File', submenu: [{ label: 'Open Gallery', click: () => openGallery() }, { role: 'close' }] },
    { label: 'Edit', submenu: [{ role: 'undo' }, { role: 'redo' }, { type: 'separator' }, { role: 'cut' }, { role: 'copy' }, { role: 'paste' }, { role: 'selectAll' }] },
    { label: 'Window', role: 'window', submenu: [{ role: 'minimize' }, { role: 'zoom' }, { role: 'togglefullscreen' }, { type: 'separator' }, { role: 'front' }] },
  ]));
}

// Opening at login, in macOS's own list (System Settings, General, Login Items).
const startup = { get: () => app.getLoginItemSettings().openAtLogin, set: (on) => { app.setLoginItemSettings({ openAtLogin: !!on }); return startup.get(); } };

// ---- permissions. macOS asks the first time, in its own window; after a no it never asks again, so then Pandora says where
// the switch is. Pandora is not signed by Apple, so after an update macOS can take it for another app: the switch is on
// and does nothing until it is turned off and on again.
const PANES = { copy: ['Accessibility', 'Privacy_Accessibility', 'copy what you selected'], screen: ['Screen & System Audio Recording', 'Privacy_ScreenCapture', 'read words and colours from your screen'] };
const asked = new Set();
async function pointTo(what) {
  const [name, pane, why] = PANES[what];
  const { response } = await dialog.showMessageBox({ type: 'info', message: `Pandora needs your permission to ${why}`,
    detail: `Turn Pandora on in System Settings, Privacy & Security, ${name}.\n\nAlready on? After an update macOS can forget it: turn it off and on again${what === 'screen' ? ', then quit Pandora and open it again' : ''}.`,
    buttons: ['Open System Settings', 'Not now'], defaultId: 0, cancelId: 1 });
  if (response === 0) shell.openExternal(`x-apple.systempreferences:com.apple.preference.security?${pane}`);
}
/** May Pandora press ⌘ C in another app? If not, it asks, and this time nothing is copied. */
function mayCopy() {
  if (mackeys.allowed()) return true;
  if (!asked.has('copy')) { asked.add('copy'); systemPreferences.isTrustedAccessibilityClient(true); } else void pointTo('copy');
  return false;
}
/** May Pandora see the screen? The first look makes macOS ask. */
function maySee() {
  const is = systemPreferences.getMediaAccessStatus('screen');
  if (is === 'granted') return true;
  if (!asked.has('screen')) { asked.add('screen'); return true; } // go ahead: the attempt is what brings macOS's question up
  void pointTo('screen');
  return false;
}

// In one colour, black or white as the menu bar needs it: macOS paints it. In the theme's colours it can't be read on a light bar.
function menuBarIcon() { const i = nativeImage.createFromPath(art('trayTemplate.png')); i.setTemplateImage(true); return i; }

module.exports = { PANEL, menuBarIcon, WINDOW, everywhere, takesKeys, givesKeys, inDock, dressDock, menu, startup, mayCopy, maySee };
