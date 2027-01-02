// Pandora — main process
const { app, BrowserWindow, ipcMain, Tray, Menu, nativeImage, shell, screen, globalShortcut, protocol, net, dialog, Notification, desktopCapturer, nativeTheme } = require('electron');
const path = require('path');
const fs = require('fs');
const { pathToFileURL } = require('url');

// Visual/layout tests (test/visual) run Pandora on a throwaway library: PANDORA_TEST_HOME
// holds Documents and userData, and background work that would change the screen
// mid-test (reading old saves, backups, update checks) stays off. Unset in real use.
const TEST_HOME = process.env.PANDORA_TEST_HOME;
const NO_KEYS = TEST_HOME && !process.env.PANDORA_TEST_KEYS; // tests leave the computer's shortcuts alone
if (TEST_HOME) { app.setPath('documents', path.join(TEST_HOME, 'Documents')); app.setPath('userData', path.join(TEST_HOME, 'userData')); }
// Tests also fix the clock (PANDORA_TEST_NOW) so dates on screen don't change with the day the suite runs.
if (TEST_HOME && process.env.PANDORA_TEST_NOW) require('./lib/test-clock').freezeClock(Date.parse(process.env.PANDORA_TEST_NOW));
const { Library } = require('./lib/library');
const { KINDS: PRIVATE, maskText, sureIn } = require('./lib/sensitive');
const { names: noteNames, nameOf } = require('./lib/marks');
const { noteTitle, copyText, picturesIn, savesIn } = require('./lib/notes');
const { toMarkdown } = require('./lib/oldnotes');
const { tidyPrefs } = require('./lib/noteprefs');
const { Mneme, KEEPS } = require('./lib/mneme');
const keys = require('./lib/keys');
const mac = process.platform === 'darwin' ? require('./lib/mac') : null; // null on Windows: nothing below changes there
const winkeys = require(mac ? './lib/mackeys' : './lib/winkeys');
const { analyzeBitmap } = require('./lib/analyze');
const ocr = require('./lib/ocr');
const clip = require('./lib/clip');
const { resolveLink, normalizeUrl } = require('./lib/fetcher');
const { writeZipAsync, listZip, readEntry, verifyZip, extractEntry } = require('./lib/zip');
const { sizeOfFile } = require('./lib/imagesize');
const media = require('./lib/media');
const { makeStartup } = require('./lib/startup');
// Start with Windows. The portable exe unpacks to a temp folder, so its own path is the one to start.
const startup = mac && app.isPackaged && !TEST_HOME ? mac.startup : process.platform === 'win32' && app.isPackaged && !TEST_HOME
  ? makeStartup({ name: 'com.himang.pandora', exe: process.env.PORTABLE_EXECUTABLE_FILE || process.execPath })
  : { get: () => false, set: () => false };
const crypto = require('crypto');
const { createUpdater } = require('./lib/updater');

if (!app.requestSingleInstanceLock()) { app.quit(); process.exit(0); }
if (!mac) app.setAppUserModelId('com.himang.pandora');

protocol.registerSchemesAsPrivileged([{ scheme: 'pandora', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true, corsEnabled: true } }]);

let lib, tray, widget, gallery;
const pending = new Map(); // token -> { buffer, ext, meta } waiting for Save
const settingsFile = () => path.join(app.getPath('userData'), 'settings.json');
let settings = { widgetAnchor: null, alwaysOnTop: true, shortcut: 'CommandOrControl+Shift+P', galleryBounds: null, galleryMaximized: false, welcomed: false, libraryPath: null, hadLibrary: false, autoBackup: false, lastBackup: null, trashDays: 30, theme: 'default', mode: 'dark', highContrast: false, tourDone: undefined, widgetLocked: false, widgetMini: false, widgetCorner: true, autoUpdate: true, setupDone: undefined,
  helper: 'pyxis', copyShortcut: undefined, saveShortcut: undefined, saveKeyTold: undefined, mnemeShortcut: 'CommandOrControl+Alt+Down', mnemeKeep: 24 };
let mneme;
let libraryMissing = null; // the folder Pandora expected but couldn't find
let widgetSize = { w: 56, h: 56 };
let moveStart = null;
// Updates: one state, sent to every window and reflected in the tray.
const updates = createUpdater({ broadcast: (st) => { for (const w of [widget, gallery]) if (w && !w.isDestroyed()) w.webContents.send('update:state', st); refreshTray(); } });
// Opens Settings › Updates and looks for a newer box there.
function checkForUpdatesFromTray() { openGallery('settings:updates'); updates.check(); }

function loadSettings() {
  try { settings = { ...settings, ...JSON.parse(fs.readFileSync(settingsFile(), 'utf8')) }; } catch {}
  delete settings.mnemePal; // the Shelf's corner characters, gone since 27 Dec 2026
}
function saveSettings() {
  try { fs.writeFileSync(settingsFile(), JSON.stringify(settings, null, 2)); } catch {}
}

// Light or dark: `mode` is 'light', 'dark' or 'system' (follow Windows).
const lightNow = () => settings.mode === 'light' || (settings.mode === 'system' && !nativeTheme.shouldUseDarkColors);

// Window, taskbar and notification icons follow the theme: assets/icon-<theme>.ico/.png
// when there is one, else the default purple. (Pandora.exe and the installer keep the default.)
const iconFor = (theme) => { const ext = process.platform === 'win32' ? 'ico' : 'png'; const own = path.join(__dirname, 'assets', `icon-${theme}.${ext}`); return theme && theme !== 'default' && fs.existsSync(own) ? own : path.join(__dirname, 'assets', `icon.${ext}`); };
const appIcon = () => iconFor(settings.theme);
// The taskbar button and the shortcuts follow too (lib/shortcuts.js says how). The .ico files are unpacked beside the app,
// because Windows can't look inside app.asar.
const shortcutsNow = () => {
  if (process.platform !== 'win32' || !app.isPackaged || process.env.PORTABLE_EXECUTABLE_FILE) return null;
  const icons = path.join(process.resourcesPath, 'app.asar.unpacked', 'assets'), own = path.join(icons, `icon-${settings.theme}.ico`);
  return { app, shell, exe: process.execPath, icons, file: fs.existsSync(own) ? own : null };
};
function paintShortcuts() {
  const s = shortcutsNow(); if (!s) return;
  try { require('./lib/shortcuts').paint(s); } catch {}
  dressButton();
}
// The Gallery is the one window with a taskbar button. Looked at again whenever it comes to the front, in case it was pinned meanwhile.
function dressButton() {
  const s = shortcutsNow(); if (!s || !gallery || gallery.isDestroyed()) return;
  const { isPinned, APP_ID, WINDOW_ID } = require('./lib/shortcuts'), appId = isPinned(s) ? APP_ID : WINDOW_ID;
  if (gallery.appId !== appId) { gallery.appId = appId; gallery.setAppDetails({ appId }); } // only the id: with an icon of its own here, Windows keeps showing the first one
  gallery.setIcon(appIcon());
}
// The tray P follows the theme: assets/tray-<theme>.png (+ @2x) when there is one, else the purple tray.png.
const trayIcon = () => { if (mac) return mac.menuBarIcon(); const own = path.join(__dirname, 'assets', `tray-${settings.theme}.png`); return nativeImage.createFromPath(settings.theme !== 'default' && fs.existsSync(own) ? own : path.join(__dirname, 'assets', 'tray.png')); };

// The gallery gets the whole library; the widget only needs the collections,
// so it isn't sent megabytes of saves on every change. Sending copies the data
// anyway, so there's no extra copy made here first.
const forWidget = () => {
  const near = settings.helper === 'mneme' && mneme ? mneme.near(lib.data.items, settings.mnemeKeep, lib.info) : { items: [] }; // the Shelf shows its own saves
  const names = Object.fromEntries(near.items.flatMap((i) => (i.kind === 'note' ? savesIn(i.text) : [])).map((id) => [id, nameOf(id)])); // what the chips in those notes say
  return { ...lib.outline(), ...near, names, deep: deep(), trash: [], tags: lib.allTags() };
};
function broadcast() {
  clearTimeout(broadcastTimer); broadcastTimer = null;
  if (!settings.hadLibrary && lib.kept) { settings.hadLibrary = true; saveSettings(); }
  if (widget && !widget.isDestroyed()) widget.webContents.send('library:changed', forWidget());
  if (gallery && !gallery.isDestroyed()) gallery.webContents.send('library:changed', galleryUpdate());
}
// ---------- boards (lib/boards.js) ----------
let boards = null, boardWins = null;
const toBoards = (channel, data) => { for (const w of BrowserWindow.getAllWindows()) if (!w.isDestroyed()) w.webContents.send(channel, data); };
function startBoards() {
  boards = new (require('./lib/boards').Boards)(() => lib);
  boardWins = require('./lib/boardwin').createBoardWindows({
    handle, boards: () => boards, say: toBoards, keys: () => { bindKeys(); refreshTray(); },
    page: (win, query) => win.loadFile(path.join(__dirname, 'dist-renderer', 'board.html'), { query }),
    owner: () => (gallery && !gallery.isDestroyed() ? gallery : undefined),
    look: () => ({ backgroundColor: lightNow() ? '#FAFAFC' : '#0F0F0F', icon: appIcon() }),
  });
  // A link's picture and title again. The old picture only goes once there is a new one; a title someone wrote stays.
  handle('boards:refresh', async (id) => {
    const it = lib._find(id), l = lib; if (!it || it.kind !== 'link' || !it.url) throw new Error('This isn’t a link');
    const r = await resolveLink(it.url, net.fetch.bind(net)); if (l !== lib || !lib._find(id)) return;
    const s = r.image ? nativeImage.createFromBuffer(r.image.buffer) : null;
    if (!s || s.isEmpty()) throw new Error('That page has no picture to show');
    lib.newLook(id, { title: r.title, buffer: r.image.buffer, ext: r.image.ext, width: s.getSize().width, height: s.getSize().height, small: smallOf(s), ...analyzeImage(s) });
    queueText(id); broadcast();
  });
  // A copy of each picture, 1024 wide, made by the window that first needs it: a board of large pictures doesn't hold them all whole.
  handle('boards:mid', (file, bytes) => { const at = midPath(file); fs.mkdirSync(path.dirname(at), { recursive: true }); fs.writeFileSync(at, Buffer.from(bytes)); });
}
// ---------- AI apps (lib/ai) ----------
let ai = null, askWin = null;
function startAi() {
  askWin = require('./lib/ai/askwin').createAskWindow({ handle, page: (win) => win.loadFile(path.join(__dirname, 'dist-renderer', 'approve.html')), look: () => ({ backgroundColor: lightNow() ? '#FAFAFC' : '#0F0F0F', icon: appIcon() }) });
  const own = process.env.PORTABLE_EXECUTABLE_FILE;
  ai = require('./lib/ai').createAi({
    dir: path.join(app.getPath('userData'), 'ai'), helper: path.join(__dirname, 'dist-ai', 'pandora-mcp.mjs'), version: app.getVersion(), icon: path.join(__dirname, 'assets', 'icon.png'),
    exe: own || process.execPath, args: app.isPackaged ? [] : [__dirname], asNode: process.execPath, portable: !!own,
    lib: () => lib, settings: () => settings, save: saveSettings, trashDays: () => settings.trashDays, ask: (r, signal) => askWin.ask(r, signal),
    tell: (e) => { toBoards('ai:event', e); if (e.type === 'did') broadcastSoon(60); },
    picture: (it, side) => {
      const file = lib.imagePath(it.image); if (tooBig(file)) return null;
      const img = nativeImage.createFromPath(file); if (img.isEmpty()) return null;
      const { width, height } = img.getSize(), long = Math.max(width, height);
      return (long > side ? img.resize(width >= height ? { width: side, quality: 'good' } : { height: side, quality: 'good' }) : img).toJPEG(82).toString('base64');
    },
    open: (buffer) => { const img = nativeImage.createFromBuffer(buffer); return img.isEmpty() ? null : { ...img.getSize(), ...analyzeImage(img) }; },
    download: (url) => require('./lib/fetcher').downloadImage(net.fetch.bind(net), url), saved: afterSave,
    downloads: () => app.getPath('downloads'), open2: async (file) => !(TEST_HOME || await shell.openPath(file)),
  });
  for (const [name, fn] of Object.entries(ai.calls)) handle(`ai:${name}`, fn);
  ai.start().catch((e) => console.error('AI apps can’t connect', e && e.message));
}
const midPath = (file) => path.join(app.getPath('userData'), 'board-pictures', `${path.basename(file)}.webp`);
// The gallery is sent the whole library once (when it asks, or after a
// library switch), and after that only the saves that changed plus the order
// of ids: a comment on one save in 10,000 sends one save, not 13 MB.
let sentLib = null;
// Does a collection show what is in the smaller ones inside it? Always did before 1.5, so it stays on for who came from there.
const deep = () => settings.showSmaller ?? !!lib.db.meta('movedFrom');
function galleryUpdate() {
  const ch = lib.takeChanges();
  if (sentLib !== lib || ch.all || ch.ids.size > 2000) { sentLib = lib; return { ...lib.data, ...lib.outline(), deep: deep() }; }
  const changed = [];
  const pick = (list) => { for (const i of list) if (ch.ids.has(i.id)) changed.push(i); };
  pick(lib.data.items); pick(lib.data.trash);
  const d = lib.data;
  return { patch: { ...lib.outline(), deep: deep(), items: d.items.map((i) => i.id), trash: d.trash.map((i) => i.id), changed } };
}
let broadcastTimer = null;
function broadcastSoon(ms = 400) { if (!broadcastTimer) broadcastTimer = setTimeout(() => { broadcastTimer = null; broadcast(); }, ms); }

// The widget window is exactly as big as what it shows (a 56px icon, the 360px
// card, or the "Saved" pill) and stays pinned by its bottom-right corner.
function anchor() {
  const wa = screen.getPrimaryDisplay().workArea;
  const a = settings.widgetAnchor;
  const onScreen = a && screen.getAllDisplays().some((d) => a.right > d.workArea.x + 40 && a.bottom > d.workArea.y + 40 && a.right <= d.workArea.x + d.workArea.width + 20 && a.bottom <= d.workArea.y + d.workArea.height + 20);
  return onScreen ? a : { right: wa.x + wa.width - 24, bottom: wa.y + wa.height - 24 };
}
function boundsFor(w, h) {
  if (settings.helper === 'mneme') return mnemeBounds();
  const a = anchor();
  return { x: Math.round(a.right - w), y: Math.round(a.bottom - h), width: Math.round(w), height: Math.round(h) };
}

// Mneme (the Shelf) hangs from the middle of the screen's top edge. At rest its window is a thin bar and nothing
// more. For everything else it gets one window big enough for its largest shape, so the shape can grow and shrink
// inside it without the window ever changing size on the way. The empty part of that window lets clicks through:
// main looks where the pointer is (`watchPointer`) and only holds the mouse over the shapes the page named.
const SHELF = { rest: [184, 8], full: [1160, 832] };
let mnemeShape = 'rest';
function mnemeBounds() {
  const wa = screen.getPrimaryDisplay().workArea;
  const w = Math.min(SHELF[mnemeShape][0], wa.width), h = Math.min(SHELF[mnemeShape][1], wa.height);
  return { x: wa.x + Math.round((wa.width - w) / 2), y: wa.y, width: w, height: h };
}
let solid = []; // [x, y, width, height] in the window; null = all of it
let over = null, pointerTimer = null, told = 0;
function lookAtPointer() {
  if (!widget || widget.isDestroyed()) { watchPointer(false); return; }
  if (solid === undefined) return; // it has just grown, and the page hasn't said what is where yet
  const p = screen.getCursorScreenPoint(), b = widget.getBounds(), x = p.x - b.x, y = p.y - b.y;
  const inside = x >= 0 && y >= 0 && x < b.width && y < b.height;
  const now = (inside && (!solid || solid.some(([l, t, w, h]) => x >= l && x < l + w && y >= t && y < t + h)))
    || (!solid && over && winkeys.mouseHeld()); // held, and pulled past the window's edge: still in the hand
  // Said again twice a second: the page also has its own idea, from drags, and a missed "it left" would keep it out for good.
  if (now === over && ++told < 10) return;
  told = 0;
  if (now !== over) widget.setIgnoreMouseEvents(!now);
  over = now;
  widget.webContents.send('mneme:over', now);
}
// Only while the Shelf shows more than its bar, so at rest there is no timer at all.
function watchPointer(on) {
  clearInterval(pointerTimer); pointerTimer = null; over = null;
  if (on) { pointerTimer = setInterval(lookAtPointer, 50); return; }
  if (widget && !widget.isDestroyed()) widget.setIgnoreMouseEvents(false);
}
// The Shelf's window changes size only out of sight. Windows shows the old picture in the new place for a moment
// otherwise: the resting bar, but off to the left. The page says when it has drawn itself at the new size, and a pixel
// read back says when that is on the screen. After a long rest both can take a while (Himang, 2026-12-23: "flicker to
// wrong position then fixes itself"), so no clock decides; the timer is only there for a page that never answers.
let resizing = 0;
// While it is out of sight the mouse goes straight through it. Someone who came to the bar just then and lies still there
// would wait for nothing, so it looks once, and once more a moment later: passing by still brings nothing out.
const atShelf = () => { const p = screen.getCursorScreenPoint(), b = mnemeBounds(); return p.x >= b.x && p.x < b.x + b.width && p.y >= b.y && p.y < b.y + b.height && !snipping(); };
function cameEarly() {
  if (!atShelf()) return;
  setTimeout(() => { if (mnemeShape === 'rest' && !resizing && settings.helper === 'mneme' && widget && !widget.isDestroyed() && widget.isVisible() && atShelf()) widget.webContents.send('mneme:over', true); }, 350);
}
function shapeShelf(shape) {
  mnemeShape = shape; solid = undefined; watchPointer(shape === 'full');
  const n = ++resizing, w = widget, seen = () => { if (n !== resizing) return; resizing = 0; if (w === widget) { seeWidget(); if (shape === 'rest') cameEarly(); } };
  shelfDrawn = () => { if (n === resizing && !w.isDestroyed()) w.webContents.capturePage({ x: 0, y: 0, width: 1, height: 1 }).then(seen, seen); };
  seeWidget(); w.setBounds(mnemeBounds()); keepOnTop();
  fitToBar();
  setTimeout(seen, 3000);
}
// Should Windows still pad the small window, only the bar in it is there for the mouse.
let cut = false;
function fitToBar() {
  if (process.platform !== 'win32' || !widget || widget.isDestroyed() || settings.helper !== 'mneme') return;
  const b = mnemeBounds(), padded = widget.getBounds().height > b.height;
  if (padded || cut) widget.setShape(padded ? [{ x: 0, y: 0, width: b.width, height: b.height }] : []);
  cut = padded;
}
// The Shelf is never behind anything (Himang, 2026-12-22), the taskbar and other apps' "always on top" windows included.
// Windows keeps those among themselves in the order they came to the front, so the Shelf steps forward again as it opens
// and every few seconds. It takes no focus and draws nothing new.
// A screenshot being taken covers the screen, with its own buttons at the top: the Shelf stays under it, and still.
const snipping = () => !mac && /^(snippingtool|screenclippinghost|screensketch)\.exe$/i.test(winkeys.frontApp().exe);
const ON_TOP = 'pop-up-menu'; // the first level above the taskbar
let topTimer = null;
function keepOnTop() {
  if (settings.helper !== 'mneme' || grab || !widget || widget.isDestroyed() || !widget.isVisible() || snipping()) return;
  if (!widget.isAlwaysOnTop()) widget.setAlwaysOnTop(true, ON_TOP);
  if (mac) return; // its level is above the menu bar's, and nothing passes it
  if (!winkeys.available) { widget.moveTop(); return; }
  // At rest it looks first whether its bar is covered. As it opens it is out of sight anyway, so it just steps forward.
  const b = mnemeBounds(), at = mnemeShape === 'rest' && !resizing ? screen.dipToScreenPoint({ x: b.x + Math.round(b.width / 2), y: b.y + 2 }) : undefined;
  if (at || resizing) winkeys.raise(widget.getNativeWindowHandle().readBigInt64LE(), at);
}
let shelfDrawn = () => {};
// Another screen, size, scaling or taskbar: the Shelf goes where the top middle is now. Also looked at every few seconds.
// Windows may give it a height of its own at rest, so that isn't compared.
function placeShelf() {
  if (settings.helper !== 'mneme' || resizing || !widget || widget.isDestroyed()) return;
  const b = mnemeBounds(), is = widget.getBounds();
  if ([is.x - b.x, is.y - b.y, is.width - b.width].some((d) => Math.abs(d) > 2)) { widget.setBounds(b); fitToBar(); }
}
function seeWidget() { if (widget && !widget.isDestroyed()) widget.setOpacity(resizing || (grab && !grab.shot) ? 0 : 1); }
// Nothing rests on the screen with None (Settings, Quick save). Bubble's window still says what a shortcut saved, then goes.
const onScreen = () => settings.helper !== 'none' && settings.widgetCorner !== false;

// ---- launch splash ----
// A small square that draws the blueprint P while Pandora starts, every time
// (sign-in included), and stays until the drawing is done (~2 s). Before, a fast
// start never showed it at all. Skipped only on the very first run (the setup
// plays the P there;
// setupDone comes with the first-run setup, welcomed covers builds without it).
let splash = null;
function createSplash(then) {
  if (splash && !splash.isDestroyed()) return;
  if (!settings.welcomed || settings.setupDone === false || process.env.PANDORA_OCR_SELFTEST) return;
  const size = 168;
  const wa = screen.getDisplayNearestPoint(screen.getCursorScreenPoint()).workArea;
  const s = splash = new BrowserWindow({
    x: Math.round(wa.x + (wa.width - size) / 2), y: Math.round(wa.y + (wa.height - size) / 2), width: size, height: size,
    ...(mac && mac.PANEL), frame: false, transparent: true, resizable: false, movable: false, minimizable: false, maximizable: false, fullscreenable: false,
    skipTaskbar: true, alwaysOnTop: true, focusable: false, show: false, hasShadow: false,
    backgroundColor: '#00000000', icon: appIcon(), title: 'Pandora',
    webPreferences: { contextIsolation: true, sandbox: true, nodeIntegration: false }
  });
  s.loadFile(path.join(__dirname, 'dist-renderer', 'splash.html'), { query: { theme: settings.theme || 'default', mode: lightNow() ? 'light' : 'dark' } });
  let painted = false, due = false;
  const maybeShow = () => { if (painted && due && splash === s && !s.isDestroyed()) { s.showInactive(); s.shownAt = Date.now(); if (then) { finishSplash(); setTimeout(then, 2200); } } };
  s.once('ready-to-show', () => { painted = true; maybeShow(); });
  s.dueTimer = setTimeout(() => { due = true; maybeShow(); }, 0);
  s.safety = setTimeout(finishSplash, 15000); // never outstays a stuck start
}
function finishSplash() {
  const s = splash; splash = null;
  if (!s || s.isDestroyed()) return;
  clearTimeout(s.dueTimer); clearTimeout(s.safety);
  if (!s.isVisible()) { s.destroy(); return; }
  // once it's up, let the P (and the heat text) finish drawing, then fade
  const wait = Math.max(0, 2200 - (Date.now() - (s.shownAt || 0)));
  setTimeout(() => {
    if (s.isDestroyed()) return;
    const kill = () => { if (!s.isDestroyed()) s.destroy(); };
    s.webContents.executeJavaScript('window.finish && window.finish()').then(kill, kill);
    setTimeout(kill, 800);
  }, wait);
}

let lastCrash = 0;
function createWidget() {
  mnemeShape = 'rest'; resizing = 0; hideAfter = false; solid = []; watchPointer(false);
  widget = new BrowserWindow({
    ...boundsFor(widgetSize.w, widgetSize.h), ...(mac && mac.PANEL),
    frame: false, transparent: true, resizable: false, maximizable: false, minimizable: false, fullscreenable: false,
    thickFrame: false, // with one, Windows makes it at least 136 x 39, and the clear part around the bar takes clicks meant for what's behind
    skipTaskbar: true, alwaysOnTop: settings.alwaysOnTop || settings.helper === 'mneme', show: false, hasShadow: false,
    backgroundColor: '#00000000', icon: appIcon(), title: 'Pandora',
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, nodeIntegration: false }
  });
  clearInterval(topTimer); topTimer = null;
  if (settings.helper === 'mneme') { widget.setAlwaysOnTop(true, ON_TOP); if (!mac) topTimer = setInterval(() => { placeShelf(); keepOnTop(); }, 2500); /* a Mac says when a screen changes, and keeps the Shelf in front by itself */ widget.on('show', keepOnTop); widget.on('always-on-top-changed', (_e, on) => { if (!on) setImmediate(keepOnTop); }); }
  else if (settings.alwaysOnTop) widget.setAlwaysOnTop(true, 'floating');
  if (mac) mac.everywhere(widget);
  widget.loadFile(path.join(__dirname, 'dist-renderer', settings.helper === 'mneme' ? 'mneme.html' : 'widget.html'));
  // During first-run setup the P waits: it appears when setup finishes (or the shortcut is tried).
  const w = widget;
  w.once('ready-to-show', () => { if (!process.argv.includes('--gallery')) finishSplash(); if (w !== widget) return; if (onScreen() && settings.setupDone) w.showInactive(); /* at sign-in too, so Start with Windows visibly brings the P back */ refreshTray(); });
  cut = false; fitToBar();
  widget.on('blur', () => leftHelper());
  w.on('hide', () => { if (settings.helper === 'none') setTimeout(() => { if (settings.helper === 'none' && !w.isDestroyed() && !w.isVisible()) w.destroy(); }, 120 * 1000).unref(); }); // gives its memory back
  // Alt F4 on the open Shelf shuts it. Its bar stays, or there would be nothing left to point at.
  w.on('close', (e) => { if (app.isQuitting) return; e.preventDefault(); if (settings.helper === 'mneme' && onScreen()) w.webContents.send('widget:blur'); else w.hide(); });
  // Its page crashed: a fresh one takes its place, unless that keeps happening.
  w.webContents.on('render-process-gone', (_e, d) => {
    if (app.isQuitting || w !== widget || d.reason === 'clean-exit') return;
    if (Date.now() - lastCrash < 10000) return;
    lastCrash = Date.now(); w.destroy(); createWidget();
  });
}

// Clicking anywhere else closes the open Bubble or Shelf. The Shelf waits while the mouse button is still down, because
// that click may be the start of dragging something onto it (Windows can say so). Let go anywhere else and it closes.
// Let go over the Shelf and it stays for the drop, until the next click somewhere else.
let leaving = null;
function leftHelper() {
  const w = widget, left = () => { if (w && !w.isDestroyed()) w.webContents.send('widget:blur'); };
  const stop = () => { clearInterval(leaving); leaving = null; };
  stop();
  if (settings.helper !== 'mneme' || !winkeys.mouseHeld()) return left();
  let away = true; // the button went down outside the Shelf
  leaving = setInterval(() => {
    if (w.isDestroyed() || w !== widget || w.isFocused() || mnemeShape === 'rest') return stop();
    const held = winkeys.mouseHeld();
    lookAtPointer();
    if (away && !held) { if (over) away = false; else { stop(); left(); } } else if (!away && held && !over) away = true;
  }, 40);
}

function sizeWidget(w, h) {
  widgetSize = { w: Math.max(20, Math.min(480, w)), h: Math.max(20, Math.min(760, h)) };
  if (widget && !widget.isDestroyed()) widget.setBounds(boundsFor(widgetSize.w, widgetSize.h));
}

function openGallery(focusId) {
  if (gallery && !gallery.isDestroyed()) {
    if (mac) app.focus({ steal: true });
    if (gallery.isMinimized()) gallery.restore();
    gallery.show(); gallery.focus();
    if (focusId) gallery.webContents.send('gallery:focus', focusId);
    return;
  }
  const gb = settings.galleryBounds;
  const gbOk = gb && screen.getAllDisplays().some((d) => gb.x < d.workArea.x + d.workArea.width - 80 && gb.x + gb.width > d.workArea.x + 80 && gb.y >= d.workArea.y - 10 && gb.y < d.workArea.y + d.workArea.height - 80);
  gallery = new BrowserWindow({
    ...(gbOk ? { x: gb.x, y: gb.y, width: gb.width, height: gb.height } : { width: 1360, height: 880 }),
    // 640 x 480: half of a 1080p screen at 150% scaling, so Snap halves fit. Every screen
    // is checked down to this size by test/layout (docs/any-window-size.md).
    minWidth: 640, minHeight: 480, ...(mac ? mac.WINDOW : { frame: false }), // Pandora draws its own title bar (renderer/src/titlebar.tsx)
    backgroundColor: lightNow() ? '#FAFAFC' : '#0F0F0F', icon: appIcon(), title: 'Pandora', autoHideMenuBar: true, show: false,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, nodeIntegration: false }
  });
  dressButton(); gallery.on('focus', dressButton);
  gallery.loadFile(path.join(__dirname, 'dist-renderer', 'gallery.html'), { query: { helper: settings.helper } });
  gallery.once('ready-to-show', () => { finishSplash(); if (settings.galleryMaximized) gallery.maximize(); if (mac) { mac.inDock(true, settings.theme); app.focus({ steal: true }); } gallery.show(); if (focusId) gallery.webContents.send('gallery:focus', focusId); });
  const keep = () => {
    if (!gallery || gallery.isDestroyed()) return;
    settings.galleryMaximized = gallery.isMaximized();
    if (!gallery.isMaximized() && !gallery.isMinimized()) settings.galleryBounds = gallery.getBounds();
    saveSettings();
  };
  const sendMax = () => { if (gallery && !gallery.isDestroyed()) gallery.webContents.send('win:max', gallery.isMaximized()); };
  gallery.on('resized', keep); gallery.on('moved', keep); gallery.on('maximize', keep); gallery.on('unmaximize', keep);
  gallery.on('maximize', sendMax); gallery.on('unmaximize', sendMax);
  // Mouse back/forward buttons and touchpad swipes (Windows sends these as app commands)
  gallery.on('app-command', (_e, cmd) => { if (cmd === 'browser-backward' || cmd === 'browser-forward') gallery.webContents.send('nav', cmd === 'browser-backward' ? 'back' : 'forward'); });
  if (mac) gallery.on('swipe', (_e, dir) => { if (dir === 'left' || dir === 'right') gallery.webContents.send('nav', dir === 'left' ? 'back' : 'forward'); });
  gallery.on('close', keep);
  // Bubble steps aside while the gallery fills the screen (maximised and in front), and comes back after. The Shelf never does.
  const sync = () => syncPyxisWithGallery();
  for (const ev of ['maximize', 'unmaximize', 'minimize', 'restore', 'show', 'hide', 'focus', 'blur', 'enter-full-screen', 'leave-full-screen']) gallery.on(ev, sync);
  gallery.on('closed', () => { gallery = null; if (mac) mac.inDock(false); syncPyxisWithGallery(); });
  // Bigger or smaller text: Ctrl + / Ctrl − / Ctrl 0, and Ctrl + mouse wheel.
  // Remembered between starts. Every screen is checked at 200% (test/a11y).
  const zoomTo = (f) => { const z = Math.round(Math.min(3, Math.max(0.5, f)) * 100) / 100; gallery.webContents.setZoomFactor(z); settings.zoom = z; saveSettings(); };
  gallery.webContents.on('did-finish-load', () => { if (settings.zoom && settings.zoom !== 1) gallery.webContents.setZoomFactor(settings.zoom); });
  gallery.webContents.on('before-input-event', (e, input) => {
    if (input.type !== 'keyDown' || !(input.control || input.meta) || input.alt) return;
    const z = gallery.webContents.getZoomFactor();
    if (input.key === '=' || input.key === '+' || input.code === 'NumpadAdd') { e.preventDefault(); zoomTo(z + 0.1); }
    else if (input.key === '-' || input.code === 'NumpadSubtract') { e.preventDefault(); zoomTo(z - 0.1); }
    else if (input.key === '0' || input.code === 'Numpad0') { e.preventDefault(); zoomTo(1); }
  });
  // A right click on a word that is underlined as misspelled offers the right ones. Everywhere else Pandora has menus of its own.
  gallery.webContents.on('context-menu', (_e, p) => {
    if (!p.isEditable || !p.misspelledWord) return;
    const wc = gallery.webContents, words = p.dictionarySuggestions.slice(0, 5);
    Menu.buildFromTemplate([
      ...(words.length ? words.map((label) => ({ label, click: () => wc.replaceMisspelling(label) })) : [{ label: 'No suggestions', enabled: false }]),
      { type: 'separator' }, { label: `Add “${p.misspelledWord}” to the dictionary`, click: () => wc.session.addWordToSpellCheckerDictionary(p.misspelledWord) },
    ]).popup({ window: gallery });
  });
  gallery.webContents.on('zoom-changed', (_e, dir) => zoomTo(gallery.webContents.getZoomFactor() + (dir === 'in' ? 0.1 : -0.1)));
}

let pyxisAside = false; // true while we hid Pyxis because the gallery covers the screen
function syncPyxisWithGallery() {
  const covering = !!(gallery && !gallery.isDestroyed() && gallery.isVisible() && !gallery.isMinimized() && (gallery.isMaximized() || (mac && gallery.isFullScreen())));
  if (covering && settings.helper !== 'mneme' && widget && !widget.isDestroyed() && widget.isVisible() && !widget.isFocused()) { pyxisAside = true; widget.hide(); }
  else if (!covering && pyxisAside) { pyxisAside = false; if (widget && !widget.isDestroyed() && !widget.isVisible()) widget.showInactive(); }
}

function showWidget(open = true) {
  if (settings.helper === 'none') { openGallery(); return; }
  if (!widget || widget.isDestroyed()) createWidget();
  if (mac) mac.takesKeys();
  widget.show(); widget.focus();
  if (open) widget.webContents.send('widget:open');
  refreshTray();
}
// Runs something in the helper's window once it can listen.
function withWidget(fn) {
  if (!widget || widget.isDestroyed()) createWidget();
  const w = widget;
  if (w.webContents.isLoading()) w.webContents.once('did-finish-load', () => setTimeout(() => { if (!w.isDestroyed()) fn(w); }, 250)); else fn(w);
}
// Alt+V: what was copied goes straight in, from any app. No card opens, and the app you're in keeps the keyboard.
let hideAfter = false; // Pyxis was out of sight: it goes away again once it has said what it saved
let savedAt = 0;
let copying = null; // Alt C on its way: Alt V right behind it waits for what it brings
async function saveCopied() {
  winkeys.maskMenu(); // at once, while Alt is still down
  const held = Date.now() - savedAt < 700; savedAt = Date.now();
  if (held) return; // the keys are held down: Windows sends them again and again, and once is enough
  if (copying) await copying;
  if (Date.now() - tookAt < 1500) return; // Alt C has just saved it
  if (!settings.setupDone) { if (gallery && !gallery.isDestroyed()) gallery.webContents.send('shortcut:pressed', 'save'); return; }
  quickSave();
}
function quickSave() {
  if (gallery && !gallery.isDestroyed() && gallery.isFocused() && settings.helper !== 'mneme') { gallery.webContents.send('save:copied'); return; }
  withWidget((w) => {
    if (!w.isVisible()) { hideAfter = true; w.showInactive(); }
    w.webContents.send('widget:quick');
  });
}
// Alt+C: takes what is selected in whichever app is in front and saves it, in one press: onto the Shelf, into Bubble, or
// straight into Pandora with None (Himang, 2026-12-22). With nothing selected it saves nothing, never the last copy again.
let copiedAt = 0, tookAt = 0;
async function copySelected() {
  const held = Date.now() - copiedAt < 500; copiedAt = Date.now();
  if (held || copying) return;
  if (mac && !mac.mayCopy()) return; // macOS is asking, or Pandora says where the switch is
  copying = winkeys.copy().catch((e) => { console.error('copy', e && e.message); return false; });
  const ok = await copying; copying = null;
  if (!settings.setupDone) return;
  if (ok) { tookAt = Date.now(); quickSave(); return; }
  withWidget((w) => { // nothing was selected, and it says so
    if (!w.isVisible()) { hideAfter = true; w.showInactive(); }
    w.webContents.send('widget:copied', false);
  });
}
// Ctrl+Alt+Down: Mneme's drawer, open or shut.
function toggleMneme() { tryingIt(); withWidget((w) => { if (!w.isVisible()) hideAfter = settings.widgetCorner === false || pyxisAside; w.webContents.send('mneme:toggle'); }); }

// The screen as it is now, held still in a window of its own, to take something from: a colour under a magnifier, or the
// words in the part you drag over. The Shelf folds meanwhile and can't disturb it. The picture is never saved.
let grab = null;
async function takeFromScreen(kind) {
  if (grab) return null;
  if (mac && !mac.maySee()) return null;
  grab = { kind, shot: null, done: () => {} };
  try {
    const d = screen.getDisplayNearestPoint(screen.getCursorScreenPoint());
    seeWidget(); // not in its own picture
    await new Promise((r) => setTimeout(r, 120));
    const size = { width: Math.round(d.size.width * d.scaleFactor), height: Math.round(d.size.height * d.scaleFactor) };
    const all = await desktopCapturer.getSources({ types: ['screen'], thumbnailSize: size });
    const shot = (all.find((s) => s.display_id === String(d.id)) || all[0] || {}).thumbnail;
    if (!shot || shot.isEmpty()) throw new Error('Pandora can’t see the screen');
    grab.shot = shot;
    const win = new BrowserWindow({ ...d.bounds, ...(mac && mac.PANEL), frame: false, resizable: false, movable: false, minimizable: false, maximizable: false, skipTaskbar: true, show: false, hasShadow: false,
      enableLargerThanScreen: true, backgroundColor: '#000000', title: 'Pandora', webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, nodeIntegration: false } });
    win.setAlwaysOnTop(true, 'screen-saver');
    const got = await new Promise((done) => {
      grab.done = done;
      grab.ready = () => { if (win.isDestroyed()) return; win.setBounds(d.bounds); win.show(); win.focus(); win.once('blur', () => done(null)); }; // once the picture is painted, so nothing flashes
      win.on('closed', () => done(null));
      win.loadFile(path.join(__dirname, 'dist-renderer', 'grab.html'));
      setTimeout(() => grab && grab.ready && !win.isDestroyed() && !win.isVisible() && grab.ready(), 2500);
    });
    if (!win.isDestroyed()) win.destroy();
    return got === null || got === undefined ? null : { got, shot, d };
  } finally { grab = null; seeWidget(); }
}
async function pickColour() {
  const t = await takeFromScreen('colour');
  return t && /^#[0-9A-F]{6}$/.test(t.got) ? t.got : null;
}
// Read on this PC (lib/ocr.js). Resolves to the text, '' for none, null if cancelled.
async function grabText() {
  const t = await takeFromScreen('text');
  if (!t || !Array.isArray(t.got) || t.got.length !== 4 || !t.got.every(Number.isFinite)) return null;
  const { shot } = t, s = shot.getSize(), k = s.width / t.d.bounds.width, [x, y, w, h] = t.got.map((v) => Math.round(v * k));
  const left = Math.max(0, x), top = Math.max(0, y), width = Math.min(s.width - left, w), height = Math.min(s.height - top, h);
  if (width < 4 || height < 4) return null;
  let img = shot.crop({ x: left, y: top, width, height });
  if (width < 900) img = img.resize({ width: Math.min(width * 2, 1600), quality: 'best' }); // small words read better bigger
  const z = img.getSize();
  return (await ocr.readText(img.toPNG(), nativeImage.createFromBitmap(ocr.normalizeForText(img.toBitmap(), z.width, z.height), z).toPNG())).trim();
}

// The shortcuts that work from any app. Only the chosen helper's own one is held, so the other stays free.
const RUN = {
  saveShortcut: () => saveCopied(), copyShortcut: () => copySelected(), mnemeShortcut: () => toggleMneme(), shortcut: () => toggleWidget(),
  galleryShortcut: () => openGallery(), noteShortcut: () => openGallery('note:new'), grabShortcut: () => takeByKey('grab'), pickShortcut: () => takeByKey('colour'),
};
const winKeys = () => keys.active(settings.helper).filter((a) => a.in === 'win' && (a.id !== 'copyShortcut' || winkeys.available));
const taken = {}; // held by another app
let keysOff = false; // Settings is listening for new ones, so they must reach the page
function bindKeys() {
  globalShortcut.unregisterAll();
  // While a board lets clicks through, these keys always get you out of it.
  if (boardWins && boardWins.locked().length) { try { globalShortcut.register('CommandOrControl+Alt+U', () => boardWins.unlock()); } catch {} }
  if (keysOff) return;
  const map = keys.keymap(settings);
  for (const k of Object.keys(RUN)) taken[k] = false;
  for (const { id } of winKeys()) if (map[id]) { try { taken[id] = !globalShortcut.register(keys.electron(map[id]), RUN[id]); } catch { taken[id] = true; } }
}
const sayKeys = keys.plain;
/** Changes keys, all or none: { id: 'Ctrl+K' }. Another app holding one of them puts everything back. */
function setKeys(changes) {
  const next = keys.check(keys.keymap(settings), changes, settings.helper), was = {}, wasIn = { ...settings.keys };
  settings.keys = { ...settings.keys };
  for (const id of Object.keys(changes)) {
    if (RUN[id]) { was[id] = settings[id]; settings[id] = keys.electron(next[id]); }
    else if (next[id] === keys.ACTIONS.find((a) => a.id === id).keys) delete settings.keys[id]; else settings.keys[id] = next[id];
  }
  const off = keysOff; keysOff = false; bindKeys();
  const lost = Object.keys(was).find((id) => taken[id] && next[id]);
  if (lost) { Object.assign(settings, was); settings.keys = wasIn; }
  keysOff = off; bindKeys();
  if (lost) throw new Error('Another app already uses those keys');
  if ('saveShortcut' in was) settings.saveKeyTold = true;
  saveSettings(); refreshTray();
  for (const w of [widget, gallery]) if (w && !w.isDestroyed()) w.webContents.send('keys', keys.keymap(settings));
}
/** Words or a colour off the screen, by their own keys. The Shelf does it its own way; without it, a notice says it's copied. */
async function takeByKey(what) {
  if (settings.helper === 'mneme') { withWidget((w) => w.webContents.send('mneme:do', what)); return; }
  const say = (title, body) => { if (Notification.isSupported()) new Notification({ title, body, icon: appIcon(), silent: true }).show(); };
  try {
    const got = await (what === 'grab' ? grabText() : pickColour());
    if (got) { clip.writeText(got); say(what === 'grab' ? 'Words copied' : `${got} copied`, 'Paste it anywhere.'); } else if (got === '') say('No words there', 'Try a little more around them.');
  } catch (e) { say('Couldn’t read the screen', e.message); }
}

// Ctrl+Shift+P: opens the card if the widget is hidden or resting as the star;
// pressed again while the card has focus, it hides the widget.
// First-run setup's "try it now" listens for the real shortcut.
function tryingIt() {
  if (settings.setupDone || !gallery || gallery.isDestroyed()) return false;
  gallery.webContents.send('shortcut:pressed', 'show'); return true;
}
function toggleWidget() {
  if (settings.helper === 'mneme') { toggleMneme(); return; }
  if (tryingIt() || settings.helper === 'none') { if (settings.helper === 'none') openGallery(); else showWidget(true); return; }
  if (widget && !widget.isDestroyed() && widget.isVisible() && widget.isFocused()) { widget.hide(); refreshTray(); return; }
  showWidget(true);
}

let trayMenu = null;
function refreshTray() {
  if (!tray) return;
  const login = startup.get();
  const menu = Menu.buildFromTemplate([
    { label: 'Open gallery', click: () => openGallery() },
    settings.helper === 'mneme' ? { label: 'Open Shelf', ...(settings.mnemeShortcut ? { accelerator: settings.mnemeShortcut } : {}), click: toggleMneme }
      : settings.helper === 'none' ? null : { label: widget && widget.isVisible() ? 'Hide Bubble' : 'Show Bubble', ...(settings.shortcut ? { accelerator: settings.shortcut } : {}), click: toggleWidget },
    { label: 'Save what I copied', ...(settings.saveShortcut ? { accelerator: settings.saveShortcut } : {}), click: saveCopied },
    boardWins && boardWins.locked().length ? { label: 'Unlock the board', accelerator: 'CommandOrControl+Alt+U', click: () => boardWins.unlock() } : null,
    { type: 'separator' },
    settings.helper !== 'pyxis' ? null : { label: 'Keep Bubble on top' /* the Shelf always is */, type: 'checkbox', checked: settings.alwaysOnTop, click: (m) => setOnTop(m.checked) },
    { label: mac ? 'Open at login' : 'Start with Windows', type: 'checkbox', checked: login, click: (m) => { startup.set(m.checked); refreshTray(); } },
    { label: 'Open library folder', click: () => shell.openPath(lib.root) },
    { type: 'separator' },
    updateTrayItem(),
    { label: 'Quit Pandora', click: () => { app.isQuitting = true; app.quit(); } }
  ].filter(Boolean));
  // On a Mac an icon with a menu opens it on every click. Here a click still shows Bubble or the Shelf, and the other button opens the menu.
  if (mac) trayMenu = menu; else tray.setContextMenu(menu);
}

// The tray follows the update: ready to restart, a new version to look at, or a plain check.
function updateTrayItem() {
  const u = updates.get();
  if (u.phase === 'ready') return { label: `Restart to update to ${u.version}`, click: () => updates.install() };
  if (u.phase === 'available') return { label: `See what's new in ${u.version}…`, click: () => openGallery('settings:updates') };
  if (u.phase === 'downloading') return { label: `Downloading ${u.version}… ${u.percent || 0}%`, enabled: false };
  return { label: 'Check for updates…', click: checkForUpdatesFromTray };
}

function setOnTop(on) {
  settings.alwaysOnTop = !!on; saveSettings();
  if (widget && !widget.isDestroyed() && settings.helper !== 'mneme') widget.setAlwaysOnTop(settings.alwaysOnTop, 'floating');
  if (widget && !widget.isDestroyed()) widget.webContents.send('widget:ontop', settings.alwaysOnTop);
  refreshTray();
}

function newToken() { return Math.random().toString(36).slice(2) + Date.now().toString(36); }

function dataUrl(buffer, ext) {
  const mime = { jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif', avif: 'image/avif', svg: 'image/svg+xml' }[ext] || 'image/png';
  return `data:${mime};base64,${buffer.toString('base64')}`;
}

function analyzeImage(img) {
  try {
    if (!img || img.isEmpty()) return { palette: [], tone: null, color: null };
    const small = img.resize({ width: 48, quality: 'good' });
    const { width, height } = small.getSize();
    return analyzeBitmap(small.toBitmap(), width, height);
  } catch { return { palette: [], tone: null, color: null }; }
}

// ---------- background work: thumbnails and reading text ----------
// Pictures past ~120 megapixels (a 12,000 × 10,000 scan) would need half a
// gigabyte or more just to open, so Pandora doesn't decode them in the
// background: no thumbnail (the gallery shows the picture itself), no text, no colours.
const HUGE_PIXELS = 120e6;
function tooBig(file) { const s = sizeOfFile(file); return !!(s && s.width * s.height > HUGE_PIXELS); }

// Cards show at most a 1 : 2.5 piece from the middle of a picture. A long page kept whole was several times
// that, and every card on screen holds its picture unpacked in the graphics memory.
const THUMB_TALL = 2.5;
function middle(img) {
  const { width, height } = img.getSize(), h = Math.round(width * THUMB_TALL);
  return height > h + 1 ? img.crop({ x: 0, y: Math.round((height - h) / 2), width, height: h }) : img;
}
function trimThumb(file) { // one made before that
  try {
    const img = nativeImage.createFromPath(file); if (img.isEmpty()) return;
    const cut = middle(img); if (cut !== img) fs.writeFileSync(file, cut.toJPEG(88));
  } catch (e) { console.error('thumbnail not trimmed', e && e.message); }
}

function smallOf(whole) { const img = middle(whole); return (img.getSize().width > 520 ? img.resize({ width: 520, quality: 'good' }) : img).toJPEG(82); }
function makeThumb(it) {
  if (!it || !it.image) return;
  if (tooBig(lib.imagePath(it.image))) return;
  try {
    const whole = nativeImage.createFromPath(lib.imagePath(it.image));
    if (whole.isEmpty()) return;
    const file = it.id + '.jpg';
    fs.writeFileSync(lib.thumbPath(file), smallOf(whole));
    lib.setMeta(it.id, { thumb: file });
  } catch (e) { console.error('thumbnail failed', it.id, e && e.message); }
}

// ---------- backups: the whole library (library.db + images + thumbnails) in one .zip ----------
const backupDir = () => path.join(app.getPath('documents'), 'Pandora backups');
const stamp = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')} ${String(d.getHours()).padStart(2, '0')}${String(d.getMinutes()).padStart(2, '0')}`;
function libraryFiles(root) {
  const out = [];
  const walk = (dir, rel) => {
    if (!fs.existsSync(dir)) return;
    for (const f of fs.readdirSync(dir)) {
      const full = path.join(dir, f); const r = rel ? rel + '/' + f : f;
      const st = fs.statSync(full);
      if (st.isDirectory()) walk(full, r); else if (!f.endsWith('.part')) out.push({ name: r, file: full });
    }
  };
  walk(path.join(root, 'images'), 'images');
  return out;
}
// Written a file at a time with breaks in between, so the app keeps working
// while a big library (thousands of pictures, several GB) is zipped.
// One backup at a time; a second ask waits for the first.
let backingUp = Promise.resolve();
function writeBackup(file) {
  const run = backingUp.then(() => writeBackupNow(file));
  backingUp = run.catch(() => {});
  return run;
}
async function writeBackupNow(file) {
  lib.flush();
  if (!lib.kept) throw new Error('There\'s nothing saved yet to back up');
  const info = { app: 'Pandora', version: app.getVersion(), createdAt: new Date().toISOString(), items: lib.data.items.length, collections: lib.data.collections.length };
  // read as it is now, so saves made during a long backup can't tear it
  const whole = fs.readFileSync(lib.file);
  const entries = [{ name: 'pandora-backup.json', data: Buffer.from(JSON.stringify(info, null, 2)) }, { name: path.basename(lib.file), data: whole }, ...libraryFiles(lib.root)];
  const tmp = file + '.part';
  try { await writeZipAsync(tmp, entries.filter((e) => e.data || fs.existsSync(e.file))); fs.renameSync(tmp, file); } catch (e) {
    try { fs.unlinkSync(tmp); } catch {}
    if (e && e.code === 'ENOSPC') throw new Error('There isn\'t enough free space for the backup. Free up some space, or back up to another drive.');
    throw e;
  }
  settings.lastBackup = info.createdAt; saveSettings();
  return { path: file, count: info.items, bytes: fs.statSync(file).size };
}
// Weekly, when switched on: into Documents\Pandora backups, keeping the newest 4.
let autoTimer = null;
function autoBackupSoon(ms) { clearTimeout(autoTimer); autoTimer = setTimeout(runAutoBackup, ms); }
function runAutoBackup() {
  autoBackupSoon(6 * 3600 * 1000);
  if (!settings.autoBackup || libraryMissing || !lib.kept) return;
  if (settings.lastBackup && Date.now() - Date.parse(settings.lastBackup) < 7 * 24 * 3600 * 1000) return;
  try {
    fs.mkdirSync(backupDir(), { recursive: true });
    writeBackup(path.join(backupDir(), `Pandora backup ${stamp()}.zip`)).then(() => {
      const old = fs.readdirSync(backupDir()).filter((f) => /^Pandora backup .*\.zip$/.test(f)).sort().reverse().slice(4);
      for (const f of old) { try { fs.unlinkSync(path.join(backupDir(), f)); } catch {} }
    }, (e) => console.error('auto backup failed', e && e.message));
  } catch (e) { console.error('auto backup failed', e && e.message); }
}

const textQueue = [];
const rereads = new Set(); // older saves read again with the better text cleaner
let reading = false;
const queued = new Set();
function queueText(id) { if (!queued.has(id)) { queued.add(id); textQueue.push(id); } pumpText(); }
async function pumpText() {
  if (reading) return;
  reading = true;
  while (textQueue.length) {
    const id = textQueue.shift(); queued.delete(id);
    const it = lib.data.items.find((i) => i.id === id);
    if (!it || !it.image || (typeof it.text === 'string' && !rereads.has(id))) continue;
    let text = '';
    try {
      if (tooBig(lib.imagePath(it.image))) throw new Error('picture too big to read');
      let img = nativeImage.createFromPath(lib.imagePath(it.image));
      if (!img.isEmpty()) {
        if (img.getSize().width > 1600) img = img.resize({ width: 1600, quality: 'best' });
        const { width, height } = img.getSize();
        const plain = img.toPNG();
        const flat = nativeImage.createFromBitmap(ocr.normalizeForText(img.toBitmap(), width, height), { width, height }).toPNG();
        text = await ocr.readText(plain, flat);
      }
    } catch (e) { console.error('read text failed', e && e.message); }
    const was = it.masked, now = lib.setMeta(id, { text });
    // Something private turned up in a picture that Bubble just saved: it says so, like the Shelf and the gallery do.
    if (now && now.masked && !was && settings.helper === 'pyxis' && now.via?.bubble && widget && !widget.isDestroyed()) widget.webContents.send('mask:found', now);
    if (rereads.delete(id) && !rereads.size) { settings.textVersion = 2; saveSettings(); }
    broadcastSoon();
    await new Promise((r) => setTimeout(r, 150)); // stay gentle on the CPU
  }
  reading = false;
}

function afterSave(item) { makeThumb(item); queueText(item.id); broadcast(); }

function previewFromImage(buffer, ext, title) {
  const img = nativeImage.createFromBuffer(buffer);
  const size = img.isEmpty() ? {} : img.getSize();
  const token = newToken();
  const meta = { kind: 'image', title: title || 'Screenshot', site: 'Screenshot', width: size.width, height: size.height, ext, ...analyzeImage(img) };
  pending.set(token, { buffer, ext, meta });
  const snap = lib.outline();
  return { token, ...meta, preview: dataUrl(buffer, ext), suggested: title ? lib.suggest(title) : null, lastCollection: snap.lastCollection, duplicate: dupBytes(buffer) };
}

// Same image bytes as a save already in the library (screenshots pasted twice).
// Only files of exactly the same length can match, so a library of 10,000
// pictures reads a handful of files, not all of them. Sizes are remembered.
function dupBytes(buf) {
  const h = crypto.createHash('sha1').update(buf).digest('hex');
  for (const it of lib.data.items) {
    if (!it.image) continue;
    if (it._bytes === undefined) { let n = -1; try { n = fs.statSync(lib.imagePath(it.image)).size; } catch {} Object.defineProperty(it, '_bytes', { value: n, enumerable: false, writable: true }); }
    if (it._bytes !== buf.length) continue;
    if (!it._hash) { try { Object.defineProperty(it, '_hash', { value: crypto.createHash('sha1').update(fs.readFileSync(lib.imagePath(it.image))).digest('hex'), enumerable: false, writable: true }); } catch { continue; } }
    if (it._hash === h) return { id: it.id, title: it.title, collections: it.collections, createdAt: it.createdAt };
  }
  return null;
}

// ---- videos and sounds: main copies the file and never holds it in memory; the window that asked opens it,
// because only a page can play it, and sends back a still, the length and a sound's shape.
/** The file a save is, for copying, dragging and downloading: its video or sound, else its picture. */
const fileOf = (it) => { const f = it.media ? it.video : it.image; return f && fs.existsSync(lib.imagePath(f)) ? lib.imagePath(f) : null; };
const whenSaved = (it) => ({ id: it.id, title: it.title, collections: it.collections, createdAt: it.createdAt });
async function dupFile(file, bytes) {
  const same = lib.data.items.filter((i) => i.media && i.bytes === bytes && fs.existsSync(lib.imagePath(i.video)));
  if (!same.length) return null;
  const h = await media.hashFile(file);
  for (const it of same) if (await media.hashFile(lib.imagePath(it.video)).catch(() => '') === h) return whenSaved(it);
  return null;
}
async function openMedia(file, name) {
  let bytes = 0; try { const st = fs.statSync(file); bytes = st.isFile() ? st.size : 0; } catch { throw new Error('That file isn’t there any more'); }
  const no = media.refuse(name, bytes); if (no) throw new Error(no);
  const kind = media.mediaOf(name), token = newToken(), title = path.basename(name, path.extname(name)).trim() || (kind === 'video' ? 'Video' : 'Sound');
  const meta = { kind: 'image', media: kind, bytes, title, site: kind === 'video' ? 'Video' : 'Sound' }, snap = lib.outline();
  pending.set(token, { buffer: null, ext: 'jpg', meta, file, fileExt: media.extOf(name) });
  return { token, ...meta, src: `pandora://pending/${token}.${media.extOf(name)}`, preview: null, suggested: lib.suggest(title), lastCollection: snap.lastCollection, duplicate: await dupFile(file, bytes) };
}
const dropTemp = (p) => { if (p && p.temp) fs.unlink(p.file, () => {}); };
/** Into the library for good. A video or sound is copied first. */
async function keep(p, more) {
  if (!p.file) return lib.addItem({ ...p.meta, ext: p.ext, ...more }, p.buffer, p.video);
  let kept; try { kept = await lib.keepFile(p.file, p.fileExt); } catch (e) {
    if (e && e.code === 'ENOENT') throw new Error('That file isn’t there any more');
    if (e && e.code === 'ENOSPC') throw new Error('There isn’t enough free space for it');
    throw e;
  }
  return lib.addItem({ ...p.meta, ext: p.ext, ...more }, p.buffer, kept);
}

function dupInfo(url) {
  const d = lib.findByUrl(url);
  return d ? { id: d.id, title: d.title, collections: d.collections, createdAt: d.createdAt } : null;
}

// ---- several things at once
const wordsOf = (it) => (it.kind === 'note' ? copyText(it.text || '') : it.kind === 'link' ? it.url || '' : '');
/** Onto the clipboard together: pictures as files, words and links as text, in the order given. Each app takes what it can. */
async function copyTogether(ids) {
  const its = (Array.isArray(ids) ? ids : []).map((id) => lib.data.items.find((i) => i.id === id)).filter(Boolean);
  const pics = its.filter((i) => i.kind === 'image' && fileOf(i)), words = its.map(wordsOf).filter(Boolean), text = words.join('\n\n');
  if (!pics.length && !text) return null;
  const owner = [widget, gallery].find((w) => w && !w.isDestroyed());
  if (pics.length && winkeys.available && owner && await winkeys.put(owner.getNativeWindowHandle().readBigInt64LE(), pics.map(fileOf), text)) return { pictures: pics.filter((i) => !i.media).length, files: pics.filter((i) => i.media).length, words: words.length };
  if (text) { await clip.writeText(text); return { pictures: 0, files: 0, words: words.length }; }
  const pic = pics.find((i) => !i.media); if (!pic) return null;
  const img = nativeImage.createFromPath(lib.imagePath(pic.image)); if (img.isEmpty()) return null;
  await clip.writeImage(img); return { pictures: 1, files: 0, words: 0 };
}
const PICTURE = /\.(png|jpe?g|gif|webp|bmp)$/i;
/** Files copied in Explorer that Pandora keeps. A video or sound that is too big stays in, so that whoever saves it can say so. */
async function copiedPictures() {
  const all = (await winkeys.files().catch(() => [])).filter((f) => PICTURE.test(f) || media.mediaOf(f)).slice(0, 40);
  return all.filter((f) => { try { const s = fs.statSync(f); return s.isFile() && (!!media.mediaOf(f) || s.size <= 25 * 1024 * 1024); } catch { return false; } });
}
const dragDir = () => { const d = path.join(app.getPath('temp'), 'Pandora drag'); fs.mkdirSync(d, { recursive: true }); return d; };

// ---------- IPC ----------
// For the newer calls: only Pandora's own pages may ask. `this` in fn is the event.
const OURS = pathToFileURL(path.join(__dirname, 'dist-renderer')).toString();
function handle(channel, fn) {
  ipcMain.handle(channel, (e, ...args) => { if (!e.senderFrame || !e.senderFrame.url.startsWith(`${OURS}/`)) throw new Error('Blocked sender'); return fn.apply(e, args); });
}

function registerIpc() {
  ipcMain.handle('library:get', (e) => {
    if (widget && e.sender === widget.webContents) return forWidget();
    if (gallery && e.sender === gallery.webContents) { sentLib = lib; lib.takeChanges(); }
    return { ...lib.data, ...lib.outline(), deep: deep() };
  });

  // Told once, the first time the gallery opens after it happened.
  ipcMain.handle('library:notice', () => {
    if (lib.recovered && !lib.recovered.told) { lib.recovered.told = true; return lib.recovered.from; }
    if (lib.stuck) return lib.stuck.newer ? 'newer' : 'stuck';
    return lib.writeError ? (lib.writeError.code === 'ENOSPC' ? 'full' : 'error') : null;
  });

  // Text (a link) pasted into the widget
  ipcMain.handle('paste:link', async (_e, text) => {
    const url = normalizeUrl(text);
    if (!url) throw new Error("That doesn't look like a link or an image");
    const r = await resolveLink(url, net.fetch.bind(net));
    const token = newToken();
    let width, height, analysis = {};
    if (r.image) { const s = nativeImage.createFromBuffer(r.image.buffer); if (!s.isEmpty()) ({ width, height } = s.getSize()); analysis = analyzeImage(s); }
    const meta = { kind: 'link', url: r.url, site: r.site, title: r.title || r.site, width, height, ext: r.image ? r.image.ext : null, isVideo: r.isVideo, ...analysis };
    pending.set(token, { buffer: r.image ? r.image.buffer : null, ext: meta.ext, meta, video: r.video });
    const snap = lib.outline();
    return {
      token, ...meta, warning: r.warning,
      preview: r.image ? dataUrl(r.image.buffer, r.image.ext) : null,
      suggested: lib.suggest(`${r.title} ${r.url}`),
      lastCollection: snap.lastCollection,
      duplicate: dupInfo(r.url) || dupInfo(url)
    };
  });

  // Plain text pasted (not a link): it becomes a note.
  ipcMain.handle('paste:text', (_e, text) => {
    const body = toMarkdown(String(text || '').trim());
    if (!body) throw new Error('Nothing to save');
    const token = newToken();
    const meta = { kind: 'note', title: noteTitle(body), text: body, md: true, site: 'Note' };
    pending.set(token, { buffer: null, ext: null, meta });
    const snap = lib.outline();
    const same = lib.data.items.find((i) => i.kind === 'note' && i.text === body);
    return { token, ...meta, preview: null, sensitive: sureIn(body), suggested: lib.suggest(body), lastCollection: snap.lastCollection,
      duplicate: same ? { id: same.id, title: same.title, collections: same.collections, createdAt: same.createdAt } : null };
  });

  // Image bytes pasted / dropped in the renderer
  ipcMain.handle('paste:image', (_e, bytes, ext, name) => {
    const buf = Buffer.from(bytes);
    if (!buf.length) throw new Error('Empty image');
    if (buf.length > 25 * 1024 * 1024) throw new Error('Image is larger than 25 MB');
    return previewFromImage(buf, (ext || 'png').toLowerCase(), name ? name.replace(/\.[a-z0-9]+$/i, '') : null);
  });

  // The clipboard's picture as PNG bytes, or null. Ctrl V falls back to this when the paste
  // event carries no image file (some apps put only a bitmap on the clipboard).
  ipcMain.handle('clipboard:image', async () => { const img = await clip.readImage(); return img.isEmpty() ? null : img.toPNG(); });
  // Pictures copied as files, several at once too (Explorer, or a Shelf's own). Only pictures: that's what Pandora keeps.
  ipcMain.handle('clipboard:files', async () => (await copiedPictures()).map((f) => {
    const ext = path.extname(f).slice(1).toLowerCase(), name = path.basename(f);
    return media.mediaOf(f) ? { name, type: media.mimeOf(f), path: f, bytes: null } : { name, type: `image/${ext === 'jpg' ? 'jpeg' : ext}`, bytes: fs.readFileSync(f) };
  }));
  // A video or sound, by where it is, or as bytes when it came from something that isn't a file on this PC.
  ipcMain.handle('media:open', (_e, file, name) => openMedia(String(file || ''), String(name || path.basename(String(file || '')))));
  ipcMain.handle('media:bytes', async (_e, bytes, name) => {
    const f = path.join(dragDir(), `${newToken()}.${media.extOf(name) || 'bin'}`); await fs.promises.writeFile(f, Buffer.from(bytes));
    try { const r = await openMedia(f, String(name)); pending.get(r.token).temp = true; return r; } catch (e) { fs.unlink(f, () => {}); throw e; }
  });
  ipcMain.handle('media:read', (_e, token, d, still) => {
    const p = pending.get(token); if (!p || !p.file) throw new Error('Nothing to save. Copy it again');
    Object.assign(p.meta, media.clean(d || {}));
    const buf = still && still.length ? Buffer.from(still) : null, img = buf && nativeImage.createFromBuffer(buf);
    if (img && !img.isEmpty()) { p.buffer = buf; Object.assign(p.meta, analyzeImage(img)); }
    return { ...p.meta, preview: p.buffer ? dataUrl(p.buffer, 'jpg') : null };
  });
  // Only one thing plays at a time, across Pandora's windows.
  ipcMain.on('media:playing', (e) => { for (const w of [widget, gallery]) if (w && !w.isDestroyed() && w.webContents !== e.sender) w.webContents.send('media:quiet'); });
  ipcMain.handle('item:play', async (_e, id) => { const it = lib.data.items.find((i) => i.id === id), f = it && it.media && fileOf(it); if (!f || !media.mediaOf(f)) throw new Error('That file is missing'); const no = await shell.openPath(f); if (no) throw new Error(no); });
  ipcMain.handle('items:copy', (_e, ids) => copyTogether(ids));
  // "Paste from clipboard" button — read clipboard in main (works even without keyboard focus)
  ipcMain.handle('paste:clipboard', async () => {
    const img = await clip.readImage();
    if (!img.isEmpty()) return previewFromImage(img.toPNG(), 'png', null);
    const text = (await clip.readText()).trim();
    if (text) {
      const url = normalizeUrl(text);
      if (url) return { needsLink: url };
      return { needsText: text };
    }
    throw new Error('Clipboard has no link, image or text');
  });

  // Bubble's page lists what came in through Bubble. (The Shelf adds its own, in mneme:add.)
  const byBubble = (e, item) => { if (settings.helper === 'pyxis' && widget && !widget.isDestroyed() && e.sender === widget.webContents) lib.came([item.id], 'bubble'); };
  ipcMain.handle('save', async (e, token, collections, title, masked, tags) => {
    const p = pending.get(token);
    if (!p) throw new Error('Nothing to save. Paste it again');
    pending.delete(token); // taken, so a second press while a video is copied can't save it twice
    let item;
    try { item = await keep(p, { collections: Array.isArray(collections) ? collections : (collections ? [collections] : []), title: title || p.meta.title, tags, ...(typeof masked === 'boolean' ? { masked } : {}) }); }
    catch (err) { pending.set(token, p); throw err; }
    dropTemp(p);
    byBubble(e, item); afterSave(item);
    return { item, total: lib.data.items.length };
  });

  // Where it was put, else the collection that is collecting (Collect here).
  const into = (collection) => { const c = collection || (lib.current() || {}).id; return c ? [c] : []; };

  // Gallery quick-save: paste straight into a collection, no preview step
  ipcMain.handle('quicksave:image', (e, bytes, ext, collection) => {
    const buf = Buffer.from(bytes);
    const prev = previewFromImage(buf, (ext || 'png').toLowerCase(), null);
    const p = pending.get(prev.token);
    const item = lib.addItem({ ...p.meta, collections: into(collection), ext: p.ext }, p.buffer);
    pending.delete(prev.token); byBubble(e, item); afterSave(item);
    return item;
  });
  ipcMain.handle('quicksave:link', async (e, text, collection) => {
    const r = await resolveLink(text, net.fetch.bind(net));
    let width, height, analysis = {};
    if (r.image) { const s = nativeImage.createFromBuffer(r.image.buffer); if (!s.isEmpty()) ({ width, height } = s.getSize()); analysis = analyzeImage(s); }
    const target = collection || lib.suggest(`${r.title} ${r.url}`) || null;
    const item = lib.addItem({ kind: 'link', url: r.url, site: r.site, title: r.title || r.site, width, height, ext: r.image && r.image.ext, isVideo: r.isVideo, collections: target ? [target] : [], ...analysis }, r.image && r.image.buffer, r.video);
    byBubble(e, item); afterSave(item);
    return { item, warning: r.warning };
  });

  // A note written or pasted in the gallery (no preview step).
  ipcMain.handle('quicksave:text', (e, text, collection, title, masked, md) => { // md: it is Markdown already, from a note's own page
    const words = String(text || '').replace(/\r\n/g, '\n').trim(), body = md === true ? words : toMarkdown(words);
    if (!body) throw new Error('Write something first');
    const target = collection || lib.suggest(body) || null;
    const item = lib.addItem({ kind: 'note', title: String(title || '').trim() || noteTitle(body), text: body, md: true, site: 'Note', collections: target ? [target] : [], ...(typeof masked === 'boolean' ? { masked } : {}) });
    byBubble(e, item); broadcast();
    return item;
  });

  // A picture put in a note. Its file is kept beside the library's other pictures; the note's words say where it goes.
  ipcMain.handle('note:picture', (_e, bytes, ext, small) => {
    const buf = Buffer.from(bytes || []);
    if (buf.length > 25 * 1024 * 1024) throw new Error('Image is larger than 25 MB');
    try { return lib.addNotePicture(buf, ext, small && Buffer.from(small)); }
    catch (e) { if (e && e.code === 'ENOSPC') throw new Error('There isn’t enough free space for it'); throw e; }
  });

  ipcMain.handle('discard', (_e, token) => { dropTemp(pending.get(token)); pending.delete(token); });
  // ---- the library base (docs/library.md) ----
  const colls = {
    list: () => lib.listCollections(), create: (name, parent, rule, more) => lib.createCollection(name, { parent, rule, hidden: !!(more && more.hidden), info: (more && more.info) || undefined }),
    update: (id, { name, colour, parentId, coverId, rule } = {}) => { lib.setCollectionInfo(id, { ...(name !== undefined ? { name } : {}), ...(colour !== undefined ? { color: colour } : {}), ...(parentId !== undefined ? { parent: parentId } : {}), ...(coverId !== undefined ? { cover: coverId && /^(k|u|b\d)/.test(coverId) && !lib._find(coverId) ? coverId : coverId && `k${coverId}` } : {}), ...(rule ? { rule } : {}) }); },
    add: (id, ids) => lib.addToCollection(id, ids), move: (from, to, ids) => lib.moveSaves(from, to, ids, { inside: deep() }), remove: (id, ids, only) => lib.removeFromCollection(id, ids, { inside: !only && deep() }), onBoards: (id, ids, only) => lib.onBoards(id, ids, { inside: !only && deep() }), unsort: (ids) => lib.unsort(ids),
    reorder: (id, save, before) => lib.reorderSave(id, save, before || null), order: (id) => lib.orderOf(id),
    delete: (id) => lib.deleteCollection(id), restore: (ids, at) => lib.restoreCollections(ids, at), purge: (ids) => lib.purgeCollections(ids),
    setAccess: (id, a) => lib.setAccess(id, a), shareCount: (id) => lib.shareCount(id), setCurrent: (id) => lib.setCurrent(id || null), homesOf: (id) => lib.homesOf(id), opened: (id) => lib.openedCollection(id)
  };
  for (const [k, fn] of Object.entries(colls)) handle(`collections:${k}`, (...a) => { const r = fn(...a); if (broadcastTimer) broadcast(); return r; });
  // ---- notes ----
  const notes = {
    get: (id) => lib.noteInfo(id), create: (title, text, collection) => lib.addItem({ kind: 'note', title: String(title || ''), text: String(text || ''), md: true, site: 'Note', collections: into(collection) }),
    save: (id, text, version, title) => lib.saveNote(id, { text, version, title }), suggestions: (id) => lib.suggestionsFor(id), accept: (id) => lib.acceptSuggestion(id), skip: (id) => lib.skipSuggestion(id), typing: (id, on) => lib.setTyping(id, on)
  };
  for (const [k, fn] of Object.entries(notes)) handle(`notes:${k}`, (...a) => { const r = fn(...a); if (broadcastTimer) broadcast(); return r; });
  handle('library:undo', (id) => { const d = lib.undo(id); broadcast(); return d; });
  handle('library:redo', () => { const d = lib.redo(); broadcast(); return d; });
  handle('library:lastDid', () => lib.lastDid());
  setInterval(() => { try { lib.checkCurrent(); } catch {} }, 60 * 1000);

  ipcMain.handle('items:tag', (_e, ids, change) => { const r = lib.tagItems(ids, change); broadcast(); return r; });
  ipcMain.handle('item:update', (_e, id, patch) => { const r = lib.updateItem(id, patch); broadcast(); return r; });
  ipcMain.handle('item:delete', (_e, id) => { lib.deleteItem(id); broadcast(); });
  handle('item:deleteMany', (ids) => { const did = lib.deleteItems(ids); broadcast(); return did; });
  ipcMain.handle('trash:restore', (_e, ids) => { const n = lib.restoreItems(ids); broadcast(); return n; });
  ipcMain.handle('trash:purge', (_e, ids) => { const n = lib.purgeItems(ids); broadcast(); return n; });

  // ---- the gallery's own title bar ----
  ipcMain.on('win', (e, action) => {
    const w = BrowserWindow.fromWebContents(e.sender);
    if (!w || w !== gallery) return;
    if (action === 'min') w.minimize();
    else if (action === 'toggle-max') { if (w.isMaximized()) w.unmaximize(); else w.maximize(); }
    else if (action === 'close') w.close();
  });
  ipcMain.handle('win:isMax', (e) => { const w = BrowserWindow.fromWebContents(e.sender); return !!(w && w.isMaximized()); });
  ipcMain.handle('item:copy', async (_e, id) => {
    const it = lib.data.items.find((i) => i.id === id);
    if (it && it.media) { const r = await copyTogether([id]); return r && r.files ? 'file' : null; }
    if (it && it.image) { const img = nativeImage.createFromPath(lib.imagePath(it.image)); if (!img.isEmpty()) { await clip.writeImage(img); return 'image'; } }
    if (it && it.kind === 'note' && it.text) {
      const words = copyText(it.text);
      if (words) { await clip.writeText(words); return 'text'; }
      const pic = picturesIn(it.text)[0], img = pic && nativeImage.createFromPath(lib.notePath(pic)); // a note that is only a picture
      if (img && !img.isEmpty()) { await clip.writeImage(img); return 'image'; }
      return null;
    }
    if (it && it.url) { await clip.writeText(it.url); return 'link'; }
    return null;
  });
  ipcMain.handle('item:collection', (_e, id, name, on) => { const r = lib.setInCollection(id, name, on); broadcast(); return r; });
  ipcMain.handle('item:comment', (_e, id, text, box, at) => { const r = lib.addComment(id, text, box, at); broadcast(); return r; });
  ipcMain.handle('item:comment-edit', (_e, id, at, patch) => { const r = lib.updateComment(id, at, patch); broadcast(); return r; });
  ipcMain.handle('item:comment-delete', (_e, id, at) => { const r = lib.deleteComment(id, at); broadcast(); return r; });
  ipcMain.handle('item:download', async (_e, id) => {
    const it = lib.data.items.find((i) => i.id === id);
    const file = it && fileOf(it); if (!file) return false;
    const ext = path.extname(file);
    const base = (it.title || 'pandora').replace(/[\\/:*?"<>|]+/g, ' ').trim().slice(0, 80) || 'pandora';
    const r = await dialog.showSaveDialog(gallery && !gallery.isDestroyed() ? gallery : undefined, { defaultPath: path.join(app.getPath('downloads'), base + ext), filters: [{ name: it.media === 'video' ? 'Video' : it.media ? 'Sound' : 'Image', extensions: [ext.slice(1)] }] });
    if (r.canceled || !r.filePath) return false;
    await fs.promises.copyFile(file, r.filePath);
    return true;
  });
  ipcMain.handle('item:reveal', (_e, id) => { const it = lib.data.items.find((i) => i.id === id); const f = it && fileOf(it); if (f) shell.showItemInFolder(f); });
  ipcMain.handle('open:external', (_e, url) => { if (/^https?:\/\//i.test(String(url))) shell.openExternal(url); });

  ipcMain.handle('collection:add', (_e, name, inWidget, parent) => { const n = lib.addCollection(name, { inWidget: inWidget !== false, parent: parent || null }); broadcast(); return n; });
  ipcMain.handle('collection:rename', (_e, id, to) => { lib.renameCollection(id, to); broadcast(); return id; });
  ipcMain.handle('project:add', (_e, spec) => { const r = lib.addProject(spec); broadcast(); return r; });
  ipcMain.handle('collection:info', (_e, name, patch) => { const r = lib.setCollectionInfo(name, patch || {}); broadcast(); return r; });
  // An uploaded cover is kept no bigger than it is ever shown.
  ipcMain.handle('collection:cover', (_e, bytes, ext) => {
    const buf = Buffer.from(bytes || []); const img = nativeImage.createFromBuffer(buf);
    if (img.isEmpty()) { if (buf.length && buf.length < 15e6 && /^(webp|gif|avif)$/i.test(ext || '')) return lib.addCover(buf, ext); throw new Error('That file isn’t a picture Pandora can read'); }
    const { width } = img.getSize();
    return lib.addCover((width > 1600 ? img.resize({ width: 1600, quality: 'best' }) : img).toJPEG(88), 'jpg');
  });
  ipcMain.handle('collection:widget', (_e, name, show) => { lib.setCollectionInWidget(name, show); broadcast(); });

  ipcMain.on('widget:hide', () => { widget && widget.hide(); refreshTray(); });
  ipcMain.on('app:quit', () => { app.isQuitting = true; app.quit(); });
  ipcMain.on('widget:size', (_e, w, h) => {
    if (mac && w > 56 && widgetSize.w <= 56) mac.takesKeys();
    if (mac && w <= 56 && widgetSize.w > 56 && widget && !widget.isDestroyed()) mac.givesKeys(widget, gallery);
    sizeWidget(Number(w) || 56, Number(h) || 56);
    if (hideAfter && w <= 56) { hideAfter = false; if (onScreen() && widget && !widget.isDestroyed() && !widget.isFocused()) widget.hide(); } // with nothing resting on the screen the page hides itself
  });
  // ---- Mneme ----
  ipcMain.on('mneme:shape', (e, shape) => {
    e.returnValue = true;
    if (!SHELF[shape] || settings.helper !== 'mneme' || !widget || widget.isDestroyed()) return;
    if (shape !== mnemeShape) shapeShelf(shape);
    if (shape === 'rest' && (hideAfter || settings.widgetCorner === false)) { hideAfter = false; widget.hide(); }
  });
  // A moment after the mouse came to the bar: is it still there? Asked of Windows, because the page can be told "it left"
  // when it didn't, and with the mouse lying still no second move would come to put that right.
  ipcMain.handle('mneme:wanted', () => atShelf());
  ipcMain.on('mneme:drawn', () => shelfDrawn());
  ipcMain.on('mneme:solid', (_e, rects) => { solid = Array.isArray(rects) ? rects.filter((r) => Array.isArray(r) && r.length === 4 && r.every(Number.isFinite)) : null; if (pointerTimer) lookAtPointer(); });
  if (mac) ipcMain.on('mneme:left', () => { if (widget && !widget.isDestroyed() && !grab) mac.givesKeys(widget, gallery); });
  ipcMain.on('mneme:focus', () => { if (mac) mac.takesKeys(); if (widget && !widget.isDestroyed()) { widget.show(); widget.focus(); } });
  const mnemeSend = () => {
    const l = mneme.list(settings.mnemeKeep);
    if (settings.helper === 'mneme' && widget && !widget.isDestroyed()) widget.webContents.send('library:changed', forWidget()); // the saves behind the list, first
    for (const w of [widget, gallery]) if (w && !w.isDestroyed()) w.webContents.send('mneme:changed', l, mnemeOwn()); return l; };
  const mnemeOwn = () => ({ fav: mneme.fav, cats: mneme.cats.filter((c) => lib.info[c]), sets: mneme.sets });
  ipcMain.handle('mneme:own', mnemeOwn);
  ipcMain.handle('mneme:get', () => mneme.list(settings.mnemeKeep));
  const partsOf = (id) => { const c = mneme.clips.find((x) => x.id === id); return (c && c.parts) || [id]; };
  ipcMain.handle('mneme:add', (_e, id) => { mneme.add(String(id)); if (lib.came([String(id)], 'shelf')) broadcast(); return mnemeSend(); });
  // Off the Shelf, and off its page in Pandora. One of several kept as one card can go by itself.
  ipcMain.handle('mneme:drop', (_e, id) => { const ids = partsOf(String(id)); mneme.drop(String(id)); if (lib.came(ids, 'shelf', null)) broadcast(); return mnemeSend(); });
  // Clear: off the Shelf and off its page, never out of Pandora. on = false is its Undo.
  ipcMain.handle('mneme:clear', (_e, ids, on) => {
    const moved = on === false ? mneme.unclear() : mneme.clear(ids); let news = false;
    for (const c of moved) if (lib.came(c.parts || [c.id], 'shelf', on === false ? c.at : null)) news = true;
    if (news) broadcast();
    mnemeSend(); return moved.length;
  });
  ipcMain.handle('mneme:join', (_e, ids) => { const id = mneme.join(ids); mnemeSend(); return id; });
  ipcMain.handle('mneme:star', (_e, id, on) => { mneme.star(String(id), !!on); return mnemeSend(); });
  ipcMain.handle('mneme:cats', (_e, list) => { mneme.setCats(list); return mnemeSend(); });
  // What is on the clipboard. Asked only while the Shelf collects copies; it never watches the clipboard by itself. Anything private is already dots here.
  let peeked = null;
  ipcMain.handle('mneme:peek', async () => {
    const sig = (b) => crypto.createHash('sha1').update(b).digest('hex');
    if (winkeys.stamp) { const n = winkeys.stamp(); if (peeked && peeked.n === n) return peeked.is; peeked = { n, is: await peekNow(sig) }; return peeked.is; } // a Mac says whether anything was copied since
    return peekNow(sig);
  });
  const peekNow = async (sig) => {
    const img = await clip.readImage();
    if (!img.isEmpty()) {
      const { width, height } = img.getSize(), small = img.resize(width > height ? { height: Math.min(108, height) } : { width: Math.min(108, width) });
      return { sig: `${width}x${height}-${sig(small.toBitmap())}`, kind: 'image', text: `${width} × ${height}`, thumb: small.toDataURL() };
    }
    const files = await copiedPictures();
    if (files.length) {
      const one = media.mediaOf(files[0]) ? nativeImage.createEmpty() : nativeImage.createFromPath(files[0]);
      return { sig: sig(files.join('\n')), kind: 'image', text: files.length > 1 ? `${files.length} files` : path.basename(files[0]), count: files.length, thumb: one.isEmpty() ? undefined : one.resize({ height: 108 }).toDataURL() };
    }
    const text = (await clip.readText()).trim();
    if (!text) return null;
    return { sig: sig(text), kind: normalizeUrl(text) ? 'link' : 'text', text: maskText(text, { sure: true }).slice(0, 300), secret: sureIn(text).length > 0 };
  };
  ipcMain.handle('mneme:copy', (_e, text) => clip.writeText(String(text || '')));
  // What is dragged out of the Shelf leaves as files: pictures as they are, and words that go with them as one text file.
  // The little picture under the pointer is the save's own, unless it's masked. Masked words never go into a file.
  ipcMain.on('mneme:drag', (e, ids) => {
    const its = (Array.isArray(ids) ? ids : []).map((id) => lib.data.items.find((i) => i.id === id)).filter((i) => i && fileOf(i));
    if (!its.length) return;
    let icon = its[0].masked || !its[0].image ? nativeImage.createEmpty() : nativeImage.createFromPath(lib.imagePath(its[0].image));
    icon = icon.isEmpty() ? nativeImage.createFromPath(path.join(__dirname, 'assets', 'icon.png')).resize({ width: 48 }) : icon.resize({ width: 96 });
    const files = its.map(fileOf), words = ids.map((id) => lib.data.items.find((i) => i.id === id)).filter((i) => i && !its.includes(i) && !i.masked).map(wordsOf).filter(Boolean).join('\n\n');
    if (words) { const f = path.join(dragDir(), 'From Pandora.txt'); fs.writeFileSync(f, words); files.push(f); }
    e.sender.startDrag({ file: files[0], files, icon });
  });
  ipcMain.handle('mneme:grab', () => grabText());
  ipcMain.handle('mneme:pick', () => pickColour());
  ipcMain.handle('grab:screen', () => grab && grab.shot && { src: grab.shot.toDataURL(), kind: grab.kind });
  ipcMain.on('grab:ready', () => { if (grab && grab.ready) grab.ready(); });
  ipcMain.on('grab:done', (_e, box) => { if (grab) grab.done(box); });
  ipcMain.on('widget:grow', (e, w, h) => { sizeWidget(Number(w) || 56, Number(h) || 56); e.returnValue = true; });
  ipcMain.on('widget:show', () => showWidget(true));
  ipcMain.on('widget:menu', () => {
    if (!widget || widget.isDestroyed()) return;
    Menu.buildFromTemplate([
      { label: 'Open gallery', click: () => openGallery() },
      { label: 'Keep on top', type: 'checkbox', checked: settings.alwaysOnTop, click: (m) => setOnTop(m.checked) },
      { type: 'separator' },
      ...(['available', 'ready'].includes(updates.get().phase) ? [updateTrayItem(), { type: 'separator' }] : []),
      { label: 'Hide Bubble', ...(settings.shortcut ? { accelerator: settings.shortcut } : {}), click: () => { widget.hide(); refreshTray(); } }
    ]).popup({ window: widget });
  });
  // Dragging the resting icon moves the widget; the new spot is remembered.
  ipcMain.on('widget:moveStart', () => { if (widget && !widget.isDestroyed()) moveStart = widget.getBounds(); });
  ipcMain.on('widget:moveBy', (_e, dx, dy) => { if (moveStart && widget && !widget.isDestroyed()) widget.setBounds({ ...moveStart, x: Math.round(moveStart.x + dx), y: Math.round(moveStart.y + dy) }); });
  ipcMain.on('widget:moveEnd', () => {
    if (!moveStart || !widget || widget.isDestroyed()) return;
    const b = widget.getBounds(); moveStart = null;
    settings.widgetAnchor = { right: b.x + b.width, bottom: b.y + b.height }; saveSettings();
  });
  ipcMain.handle('widget:ontop:get', () => settings.alwaysOnTop);
  ipcMain.on('widget:ontop:set', (_e, on) => setOnTop(on));
  ipcMain.on('gallery:open', (_e, focusId) => openGallery(focusId));
  ipcMain.handle('app:info', () => ({ shortcut: sayKeys(settings.shortcut), libraryPath: lib.root }));

  // ---- settings screen ----
  const settingsSnap = () => ({
    libraryPath: lib.root, shortcut: sayKeys(settings.shortcut), canCopy: winkeys.available || !!TEST_HOME, copyShortcut: winkeys.available || TEST_HOME ? sayKeys(settings.copyShortcut) : '', saveShortcut: sayKeys(settings.saveShortcut), mnemeShortcut: sayKeys(settings.mnemeShortcut),
    keys: keys.keymap(settings), taken: Object.keys(taken).filter((k) => taken[k]), saveKeyNew: settings.saveKeyTold === false, helper: settings.helper, mnemeKeep: settings.mnemeKeep, alwaysOnTop: settings.alwaysOnTop,
    openAtLogin: startup.get(), version: app.getVersion(), libraryMissing,
    maskQuiet: settings.maskQuiet || [], autoBackup: !!settings.autoBackup, lastBackup: settings.lastBackup, backupDir: backupDir(),
    showSmaller: deep(), dragAdds: !!settings.dragAdds, collectHours: settings.collectHours ?? 8, trashDays: settings.trashDays, theme: settings.theme, mode: settings.mode, highContrast: !!settings.highContrast, lite: !!settings.lite, tourDone: !!settings.tourDone, widgetLocked: !!settings.widgetLocked, widgetMini: !!settings.widgetMini, widgetCorner: settings.widgetCorner !== false, setupDone: !!settings.setupDone, autoUpdate: settings.autoUpdate !== false, notes: tidyPrefs(settings.notes),
  });
  ipcMain.handle('settings:get', () => settingsSnap());
  ipcMain.handle('keys:set', (_e, changes) => { setKeys(Object(changes)); return settingsSnap(); });
  ipcMain.handle('keys:ask', (_e, id, acc) => keys.ask(keys.keymap(settings), String(id), String(acc), settings.helper));
  // While Settings waits for new keys, the ones Pandora holds reach it like any other.
  ipcMain.on('keys:listen', (e, on) => {
    if (NO_KEYS || keysOff === !!on) return;
    keysOff = !!on; bindKeys();
    if (on) e.sender.once('destroyed', () => { if (keysOff) { keysOff = false; bindKeys(); } });
  });
  ipcMain.handle('app:graphics', () => { try { const f = app.getGPUFeatureStatus(); return { hardware: f.gpu_compositing === 'enabled' || f.gpu_compositing === 'enabled_on', webgl: f.webgl2 || f.webgl || 'unknown', compositing: f.gpu_compositing }; } catch { return null; } });
  ipcMain.handle('update:get', () => updates.get());
  ipcMain.handle('update:check', () => updates.check());
  ipcMain.handle('update:download', () => updates.download());
  ipcMain.on('app:restartToUpdate', () => updates.install());
  ipcMain.handle('settings:set', (_e, key, value) => {
    if (key === 'alwaysOnTop') setOnTop(!!value);
    else if (key === 'autoBackup') { settings.autoBackup = !!value; saveSettings(); if (value) autoBackupSoon(5000); }
    else if (key === 'trashDays') { const d = Number(value); if (![30, 45, 60, 90].includes(d)) throw new Error('Pick 30, 45, 60 or 90 days'); settings.trashDays = d; saveSettings(); purgeTrash(); }
    else if (key === 'theme') { settings.theme = ['magma', 'jade', 'pink'].includes(value) ? value : 'default'; saveSettings(); for (const w of [widget, gallery]) if (w && !w.isDestroyed()) w.webContents.send('theme', settings.theme); if (tray) tray.setImage(trayIcon()); for (const w of [widget, gallery]) if (w && !w.isDestroyed()) { if (mac) mac.dressDock(settings.theme); else w.setIcon(appIcon()); } setImmediate(paintShortcuts); }
    else if (key === 'mode') { settings.mode = ['light', 'system'].includes(value) ? value : 'dark'; saveSettings(); for (const w of [widget, gallery]) if (w && !w.isDestroyed()) w.webContents.send('mode', settings.mode); if (gallery && !gallery.isDestroyed()) gallery.setBackgroundColor(lightNow() ? '#FAFAFC' : '#0F0F0F'); }
    else if (key === 'lite') { settings.lite = !!value; saveSettings(); for (const w of [widget, gallery]) if (w && !w.isDestroyed()) w.webContents.send('lite', settings.lite); }
    else if (key === 'highContrast') { settings.highContrast = !!value; saveSettings(); for (const w of [widget, gallery]) if (w && !w.isDestroyed()) w.webContents.send('contrast', settings.highContrast); }
    else if (key === 'notes') { settings.notes = tidyPrefs(value); saveSettings(); for (const w of [widget, gallery]) if (w && !w.isDestroyed()) w.webContents.send('notes:prefs', settings.notes); }
    // "Don't ask about phone numbers": the kinds Pandora no longer offers to mask.
    else if (key === 'maskQuiet') { settings.maskQuiet = (Array.isArray(value) ? value : []).filter((k) => PRIVATE[k]?.ask); saveSettings(); for (const w of [widget, gallery]) if (w && !w.isDestroyed()) w.webContents.send('mask:quiet', settings.maskQuiet); }
    else if (key === 'showSmaller') { settings.showSmaller = !!value; saveSettings(); broadcast(); }
    else if (key === 'dragAdds') { settings.dragAdds = !!value; saveSettings(); }
    else if (key === 'collectHours') { const h = Number(value); if (![0, 1, 4, 8, 24].includes(h)) throw new Error('Pick 1, 4, 8 or 24 hours, or never'); settings.collectHours = h; saveSettings(); lib.collectHours = h; lib.checkCurrent(); broadcast(); }
    else if (key === 'autoUpdate') { settings.autoUpdate = !!value; saveSettings(); if (value) updates.check({ quiet: true }); }
    else if (key === 'tourDone') { settings.tourDone = !!value; saveSettings(); }
    else if (key === 'setupDone') {
      // First-run setup finished: the P takes its place in the corner (unless it was switched off).
      settings.setupDone = !!value; saveSettings();
      if (value && onScreen()) { if (!widget || widget.isDestroyed()) createWidget(); else widget.showInactive(); }
      refreshTray();
    }
    else if (key === 'widgetLocked') { settings.widgetLocked = !!value; saveSettings(); }
    else if (key === 'widgetMini') { settings.widgetMini = !!value; saveSettings(); }
    else if (key === 'widgetCorner') {
      // Off: no star in the corner. Ctrl+Shift+P still brings up the save card, which goes away again after.
      settings.widgetCorner = !!value; saveSettings();
      if (widget && !widget.isDestroyed()) { widget.webContents.send('widget:corner', settings.widgetCorner); if (settings.widgetCorner) showWidget(false); else widget.hide(); }
      refreshTray();
    }
    else if (key === 'saveKeyTold') { settings.saveKeyTold = !!value; saveSettings(); }
    else if (key === 'mnemeKeep') { if (!KEEPS.includes(value)) throw new Error('Pick 24 hours, 7 days, 30 days or forever'); settings.mnemeKeep = value; saveSettings(); mnemeSend(); }
    else if (key === 'helper') {
      // Pyxis, Mneme or neither, never both: they share the one small window.
      if (!['pyxis', 'mneme', 'none'].includes(value)) throw new Error('Pick Bubble, Shelf or None');
      if (value !== settings.helper) {
        settings.helper = value; widgetSize = { w: 56, h: 56 }; saveSettings();
        if (widget && !widget.isDestroyed()) widget.destroy(); // the old one is gone before the new one is made
        if (gallery && !gallery.isDestroyed()) gallery.webContents.send('helper:is', value);
        widget = null; pyxisAside = false; if (value !== 'none') createWidget();
        bindKeys(); refreshTray();
      }
    }
    else if (key === 'openAtLogin') { startup.set(!!value); refreshTray(); }
    else if (RUN[key]) setKeys({ [key]: sayKeys(value) });
    return settingsSnap();
  });
  ipcMain.handle('widget:resetPosition', () => { settings.widgetAnchor = null; saveSettings(); sizeWidget(widgetSize.w, widgetSize.h); if (onScreen()) showWidget(false); });
  ipcMain.handle('library:open', () => shell.openPath(lib.root));

  // ---- library folder: change, locate a moved one, or start fresh ----
  const pickFolder = async (title) => {
    const r = await dialog.showOpenDialog(gallery && !gallery.isDestroyed() ? gallery : undefined, { title, properties: ['openDirectory', 'createDirectory'], defaultPath: app.getPath('documents') });
    return r.canceled || !r.filePaths[0] ? null : r.filePaths[0];
  };
  const useLibrary = (root) => {
    try { lib.close(); } catch {}
    lib = openLibrary(root); libraryMissing = null;
    settings.libraryPath = root; settings.hadLibrary = lib.kept; saveSettings();
    backfillSizes(); broadcast(); setTimeout(analyzeOldSaves, 500);
    return settingsSnap();
  };
  ipcMain.handle('library:locate', async () => {
    const dir = await pickFolder('Find your Pandora folder');
    if (!dir) return null;
    if (!Library.isIn(dir)) throw new Error('There is no Pandora library in that folder. Pick the one that holds library.db (or pandora.json) and images.');
    return useLibrary(dir);
  });
  // First-run setup's "Start a fresh box": a new, empty library next to the old one ("Pandora 2", "Pandora 3"…).
  ipcMain.handle('library:fresh', () => {
    const parent = path.dirname(lib.root), base = path.basename(lib.root);
    let n = 2, dir;
    do { dir = path.join(parent, `${base} ${n++}`); } while (fs.existsSync(dir));
    fs.mkdirSync(path.join(dir, 'images', 'thumbs'), { recursive: true });
    useLibrary(dir);
    return dir;
  });
  ipcMain.handle('library:startNew', () => { libraryMissing = null; settings.hadLibrary = false; saveSettings(); return settingsSnap(); });
  ipcMain.handle('library:change', async () => {
    const dir = await pickFolder('Choose where Pandora keeps your saves');
    if (!dir || path.resolve(dir) === path.resolve(lib.root)) return null;
    if (!Library.isIn(dir)) {
      // copy the current library across so nothing is left behind; the old folder stays as a backup
      fs.mkdirSync(path.join(dir, 'images', 'thumbs'), { recursive: true });
      for (const sub of ['images', path.join('images', 'thumbs'), path.join('images', 'covers'), path.join('images', 'notes'), path.join('images', 'notes', 'thumbs')]) {
        const from = path.join(lib.root, sub);
        if (fs.existsSync(from)) fs.mkdirSync(path.join(dir, sub), { recursive: true });
        if (fs.existsSync(from)) for (const f of fs.readdirSync(from)) { const src = path.join(from, f); if (fs.statSync(src).isFile()) fs.copyFileSync(src, path.join(dir, sub, f)); }
      }
      lib.flush();
      if (lib.kept) fs.copyFileSync(lib.file, path.join(dir, path.basename(lib.file)));
    }
    return useLibrary(dir);
  });

  // ---- backup and restore ----
  ipcMain.handle('library:backup', async () => {
    const owner = gallery && !gallery.isDestroyed() ? gallery : undefined;
    fs.mkdirSync(backupDir(), { recursive: true });
    const r = await dialog.showSaveDialog(owner, { title: 'Back up your library', defaultPath: path.join(backupDir(), `Pandora backup ${stamp()}.zip`), filters: [{ name: 'Zip', extensions: ['zip'] }] });
    if (r.canceled || !r.filePath) return null;
    return writeBackup(r.filePath);
  });
  ipcMain.handle('library:restore', async () => {
    const owner = gallery && !gallery.isDestroyed() ? gallery : undefined;
    const r = await dialog.showOpenDialog(owner, { title: 'Restore from a backup', defaultPath: backupDir(), properties: ['openFile'], filters: [{ name: 'Pandora backup', extensions: ['zip'] }] });
    if (r.canceled || !r.filePaths[0]) return null;
    // Big backups are never loaded into memory: read the table of contents,
    // check every file's checksum by streaming it, then copy files out one by one.
    const zipFile = r.filePaths[0];
    const files = listZip(zipFile);
    const small = (name) => { const e = files.find((f) => f.name === name); if (!e) return null; const fd = fs.openSync(zipFile, 'r'); try { return readEntry(fd, e); } finally { fs.closeSync(fd); } };
    const inZip = ['library.db', 'pandora.json'].find((n) => files.some((f) => f.name === n)); // pandora.json: a backup from 1.4 or before
    if (!inZip) throw new Error('That zip isn\'t a Pandora backup (no library inside)');
    const count = Library.look(small(inZip), inZip, app.getPath('temp')); // throws when it can't be read
    for (const f of files) if (f.name !== inZip && f.name !== 'pandora-backup.json' && (!/^images(\/[^/\\]+)+$/.test(f.name) || f.name.split('/').includes('..'))) throw new Error('The backup has an unexpected file in it: ' + f.name);
    await verifyZip(zipFile, files);
    const info = small('pandora-backup.json');
    let when = ''; try { when = info ? new Date(JSON.parse(info.toString('utf8')).createdAt).toLocaleString() : ''; } catch {}
    const now = lib.data.items.length;
    const ok = await dialog.showMessageBox(owner, {
      type: 'question', buttons: ['Restore', 'Cancel'], defaultId: 0, cancelId: 1, noLink: true,
      message: `Restore ${count} saves${when ? ' from ' + when : ''}?`,
      detail: `Your current library${now ? ` (${now} saves)` : ''} is kept in a folder next to it, so nothing is lost.`,
    });
    if (ok.response !== 0) return null;
    const root = lib.root; let keptAt = null;
    lib.close(); // Windows won't move a folder with a file that is open
    lib.box.forget();
    if (fs.existsSync(root) && fs.readdirSync(root).length) {
      keptAt = `${root} (before restore ${stamp()})`;
      try { fs.renameSync(root, keptAt); } catch { fs.cpSync(root, keptAt, { recursive: true }); fs.rmSync(path.join(root, 'images'), { recursive: true, force: true }); for (const f of ['pandora.json', 'pandora.json.bak', 'library.db']) fs.rmSync(path.join(root, f), { force: true }); }
    }
    const zfd = fs.openSync(zipFile, 'r');
    try {
      let last = Date.now();
      for (const f of files) {
        if (f.name === 'pandora-backup.json') continue;
        const dest = path.join(root, ...f.name.split('/'));
        fs.mkdirSync(path.dirname(dest), { recursive: true }); extractEntry(zfd, f, dest);
        if (Date.now() - last > 30) { await new Promise((res) => setImmediate(res)); last = Date.now(); }
      }
    } finally { fs.closeSync(zfd); }
    useLibrary(root);
    return { count, keptAt };
  });

  // ---- several at once, and export ----
  const safe = (t) => (t || 'pandora').replace(/[\\/:*?"<>|]+/g, ' ').trim().slice(0, 80) || 'pandora';
  const imageEntries = (ids) => {
    const used = new Set(); const out = [];
    const byId = new Map(lib.data.items.map((i) => [i.id, i]));
    for (const id of ids) {
      const it = byId.get(id);
      const file = it && fileOf(it); if (!file) continue;
      const ext = path.extname(file); let base = safe(it.title); let n = 2;
      while (used.has((base + ext).toLowerCase())) base = `${safe(it.title)} (${n++})`;
      used.add((base + ext).toLowerCase()); out.push({ name: base + ext, file });
    }
    return out;
  };
  ipcMain.handle('items:download', async (_e, ids) => {
    const files = imageEntries(ids || []); if (!files.length) return 0;
    const dir = await pickFolder('Download to…'); if (!dir) return 0;
    for (const f of files) await fs.promises.copyFile(f.file, path.join(dir, f.name));
    return files.length;
  });
  // Several for somebody else: one zip on the clipboard, ready to paste in a chat or an email, or a new folder. Pictures,
  // videos and sounds go as they are, words and links in one text file. Masked saves never go along.
  ipcMain.handle('items:share', async (_e, ids, as) => {
    const its = (Array.isArray(ids) ? ids : []).map((id) => lib.data.items.find((i) => i.id === id)).filter(Boolean), open = its.filter((i) => !i.masked), left = its.length - open.length;
    const entries = imageEntries(open.filter((i) => i.kind === 'image').map((i) => i.id)), said = open.map(wordsOf).filter(Boolean), count = entries.length + said.length;
    if (said.length) entries.push({ name: 'Notes and links.txt', data: Buffer.from(said.join('\r\n\r\n')) });
    if (!count) return { count, left };
    if (as === 'folder') {
      const parent = await pickFolder('Save to…'); if (!parent) return null;
      let dir = path.join(parent, 'From Pandora'), n = 2;
      while (fs.existsSync(dir)) dir = path.join(parent, `From Pandora (${n++})`);
      fs.mkdirSync(dir, { recursive: true });
      for (const f of entries) { const to = path.join(dir, f.name); if (f.data) await fs.promises.writeFile(to, f.data); else await fs.promises.copyFile(f.file, to); }
      return { count, left };
    }
    // Each in its own place, because the app it was pasted into may still be reading the last one. Older ones go after an hour.
    const home = path.join(dragDir(), 'zips'); fs.mkdirSync(home, { recursive: true });
    for (const d of fs.readdirSync(home)) if (Date.now() - Number(d) > 36e5) fs.rm(path.join(home, d), { recursive: true, force: true }, () => {});
    const zip = path.join(home, String(Date.now()), `From Pandora (${count}).zip`);
    fs.mkdirSync(path.dirname(zip)); await writeZipAsync(zip, entries);
    const owner = [widget, gallery].find((w) => w && !w.isDestroyed());
    if (winkeys.available && owner && await winkeys.put(owner.getNativeWindowHandle().readBigInt64LE(), [zip], '')) return { count, left };
    shell.showItemInFolder(zip); return { count, left, shown: true };
  });
  ipcMain.handle('collection:export', async (_e, name, as) => {
    const tree = new Set(lib.data.collections.includes(name) ? lib._treeOf(name) : []), label = lib.labelOf(name); // a collection brings what is inside it
    const ids = lib.data.items.filter((i) => (name === 'Unsorted' ? i.collections.length === 0 : i.collections.some((c) => tree.has(c)))).map((i) => i.id);
    const files = imageEntries(ids); if (!files.length) return { count: 0 };
    const owner = gallery && !gallery.isDestroyed() ? gallery : undefined;
    if (as === 'zip') {
      const r = await dialog.showSaveDialog(owner, { defaultPath: path.join(app.getPath('downloads'), safe(label) + '.zip'), filters: [{ name: 'Zip', extensions: ['zip'] }] });
      if (r.canceled || !r.filePath) return { count: 0 };
      const tmp = r.filePath + '.part';
      try { await writeZipAsync(tmp, files); fs.renameSync(tmp, r.filePath); } catch (e) { try { fs.unlinkSync(tmp); } catch {} if (e && e.code === 'ENOSPC') throw new Error('There isn\'t enough free space for the zip. Free up some space, or pick another drive.'); throw e; }
      return { count: files.length, path: r.filePath };
    }
    const parent = await pickFolder(`Export ${label} to…`); if (!parent) return { count: 0 };
    let dir = path.join(parent, safe(label)); let n = 2;
    while (fs.existsSync(dir)) dir = path.join(parent, `${safe(label)} (${n++})`);
    fs.mkdirSync(dir, { recursive: true });
    for (const f of files) await fs.promises.copyFile(f.file, path.join(dir, f.name));
    return { count: files.length, path: dir };
  });
  ipcMain.handle('path:reveal', (_e, p) => { if (p && fs.existsSync(p)) shell.showItemInFolder(p); });

  // ---- duplicates when dropping image files: same bytes as a save already in the library ----
  ipcMain.handle('image:duplicate', (_e, bytes) => dupBytes(Buffer.from(bytes)));
}

app.whenReady().then(() => {
  loadSettings();
  createSplash(settings.helper === 'none' ? () => {} : undefined); // nothing else will say when it may go
  const libRoot = settings.libraryPath || path.join(app.getPath('documents'), 'Pandora');
  // A library that used to exist but is gone (deleted or moved) gets a
  // recovery screen in the gallery instead of silently starting empty.
  if (settings.hadLibrary && !Library.isIn(libRoot)) libraryMissing = libRoot;
  lib = openLibrary(libRoot);
  ocr.setCacheDir(path.join(app.getPath('userData'), 'ocr'));

  // pandora://img/<file> serves saved images to the gallery
  protocol.handle('pandora', (req) => {
    const u = new URL(req.url);
    const name = decodeURIComponent(u.pathname.replace(/^\//, ''));
    if (u.host === 'pending') { const p = pending.get(name.replace(/\.\w+$/, '')); return p && p.file ? media.serve(p.file, req.headers.get('range')) : new Response(null, { status: 404 }); }
    if (u.host === 'img' && media.mediaOf(name)) return media.serve(lib.imagePath(name), req.headers.get('range'));
    if (u.host === 'mid') { const at = midPath(name); if (!fs.existsSync(at)) return new Response(null, { status: 204 }); return net.fetch(pathToFileURL(at).toString()); }
    const small = u.host === 'notethumb' && lib.notePath(name, true);
    const file = small ? (fs.existsSync(small) ? small : lib.notePath(name)) : u.host === 'note' ? lib.notePath(name) : u.host === 'thumb' ? lib.thumbPath(name) : u.host === 'cover' ? lib.coverPath(name) : lib.imagePath(name);
    // CORS so Kyma (distortion-waves) can picture saves: it fetches images to draw the pill.
    return net.fetch(pathToFileURL(file).toString()).then((r) => { const h = new Headers(r.headers); h.set('Access-Control-Allow-Origin', '*'); return new Response(r.body, { status: r.status, statusText: r.statusText, headers: h }); });
  });

  // Packaging self-check (dev only): reads text from one image and exits.
  if (process.env.PANDORA_OCR_SELFTEST) {
    const img = nativeImage.createFromPath(process.env.PANDORA_OCR_SELFTEST);
    const { width, height } = img.getSize();
    ocr.readText(img.toPNG(), nativeImage.createFromBitmap(ocr.normalizeForText(img.toBitmap(), width, height), { width, height }).toPNG())
      .then((t) => { fs.writeFileSync(process.env.PANDORA_OCR_SELFTEST + '.txt', t); }, (e) => { fs.writeFileSync(process.env.PANDORA_OCR_SELFTEST + '.txt', 'ERR ' + e); })
      .finally(() => { app.isQuitting = true; app.exit(0); });
    return;
  }
  // Saves made before the tour existed belong to someone who's used Pandora: no tour after an update.
  if (settings.tourDone === undefined || settings.tourDone === null) { settings.tourDone = !!(settings.welcomed || lib.data.items.length); saveSettings(); }
  // First-run setup is for new installs only: anyone who has opened Pandora before skips it.
  if (settings.setupDone === undefined || settings.setupDone === null) { settings.setupDone = !!settings.welcomed; saveSettings(); }
  // Alt V saves what was copied (Himang, 2026-12-22). New since 1.3: someone who already uses Pandora is told once, a new
  // person sees it in the setup. Test builds had Ctrl Shift V; keys that somebody picked themselves stay.
  if (settings.saveShortcut === undefined || (settings.saveShortcut === 'CommandOrControl+Shift+V' && !settings.altV)) { settings.saveShortcut = 'Alt+V'; settings.saveKeyTold = !settings.setupDone; }
  if (!settings.altV) { settings.altV = true; saveSettings(); }
  // Alt C (copies and saves in one press) is off until someone turns it on (Himang, 2026-12-23). Test builds had it on by
  // themselves, so it goes off once there too; other keys that somebody picked stay.
  if (!settings.altCOff) { if (settings.copyShortcut === undefined || settings.copyShortcut === 'Alt+C') settings.copyShortcut = ''; settings.altCOff = true; saveSettings(); }
  // Ctrl Alt Down opens the Shelf (Himang, 2026-12-24); it was Ctrl Shift M. Keys that somebody picked stay.
  if (!settings.shelfDown) { if (settings.mnemeShortcut === 'CommandOrControl+Shift+M') settings.mnemeShortcut = 'CommandOrControl+Alt+Down'; settings.shelfDown = true; saveSettings(); }
  mneme = new Mneme(path.join(app.getPath('userData'), 'mneme.json')); adoptNames(lib);
  // Saves didn't remember how they came in before 1.4: what the Shelf still keeps is where its page starts from.
  for (const c of mneme.clips) lib.came((c.parts || [c.id]).filter((id) => { const i = lib.data.items.find((x) => x.id === id); return i && !(i.via && i.via.shelf); }), 'shelf', c.at);
  registerIpc(); startBoards(); startAi();
  if (mac) for (const ev of ['display-metrics-changed', 'display-added', 'display-removed']) screen.on(ev, () => setTimeout(placeShelf, 300));
  if (mac) mac.menu({ openGallery, updates: checkForUpdatesFromTray });
  if (settings.helper !== 'none') createWidget();
  purgeTrash();
  backfillSizes();
  setInterval(purgeTrash, 6 * 3600 * 1000);
  if (!TEST_HOME) { setTimeout(analyzeOldSaves, 1500); autoBackupSoon(60 * 1000); }
  if (startup.get()) startup.set(true); // rewrites an older unquoted entry so Windows starts the right exe
  setTimeout(paintShortcuts, 4000); // an update or a new pin starts out purple again
  // A quiet look for updates a little after start, then twice a day. Only news is shown.
  const quietCheck = () => { if (settings.autoUpdate !== false) updates.check({ quiet: true }); };
  if (!TEST_HOME) { setTimeout(quietCheck, 45 * 1000); setInterval(quietCheck, 12 * 3600 * 1000); }
  if (!settings.setupDone) { settings.welcomed = true; saveSettings(); setTimeout(() => openGallery(), 300); } // the gallery opens on setup
  else if (!settings.welcomed) { settings.welcomed = true; saveSettings(); if (!lib.data.items.length) setTimeout(() => openGallery(), 800); }

  tray = new Tray(trayIcon());
  tray.setToolTip('Pandora');
  tray.on('click', toggleWidget);
  tray.on('double-click', () => openGallery());
  if (mac) tray.on('right-click', () => tray.popUpContextMenu(trayMenu));
  refreshTray();

  // If another app already owns a shortcut, say so instead of failing quietly.
  if (!NO_KEYS) bindKeys();
  const lost = Object.keys(RUN).filter((k) => taken[k]);
  if (lost.length && Notification.isSupported()) {
    const n = new Notification({ title: `${keys.say(settings[lost[0]])} is taken`, body: 'Another app already uses this shortcut. Click to pick a new one in Pandora\'s settings.', icon: appIcon() });
    n.on('click', () => openGallery('settings:shortcuts')); n.show();
  }
  if (process.argv.includes('--gallery')) openGallery();
});

// Older saves without a stored picture size: read each size once, after
// backing the library up, so the gallery can reserve every card's space
// exactly before its picture loads.
// Reads each picture's size from its file header (no decoding; decoding is
// only the fallback for formats the header reader doesn't know), a few
// hundred at a time with breaks, after the app is up. The library is backed up
// once before the sizes are written, as before.
let backfilling = false;
async function backfillSizes() {
  if (!lib || libraryMissing || backfilling) return;
  backfilling = true;
  const mine = lib;
  try {
    const measure = (f) => sizeOfFile(f) || (() => { try { const im = nativeImage.createFromPath(f); return im.isEmpty() ? null : im.getSize(); } catch { return null; } })();
    const want = mine.missingSizes();
    if (!want.length) return;
    const found = [];
    let last = Date.now();
    for (const it of want) {
      const s = measure(mine.imagePath(it.image));
      if (s && s.width > 0 && s.height > 0) found.push([it, s]);
      if (Date.now() - last > 30) { await new Promise((r) => setImmediate(r)); last = Date.now(); if (mine !== lib) return; }
    }
    if (!found.length) return;
    fs.mkdirSync(backupDir(), { recursive: true });
    await writeBackup(path.join(backupDir(), `Pandora backup ${stamp()} before sizes.zip`));
    if (mine !== lib) return;
    mine.applySizes(found);
    broadcast();
  } catch (e) { console.error('size backfill failed', e && e.message); } finally { backfilling = false; }
}

// The Shelf's collection buttons were kept by name before 1.5.
function adoptNames(l) { const to = l.db.meta('movedNames') || {}; if (mneme.cats.some((c) => to[c])) mneme.setCats(mneme.cats.map((c) => to[c] || c)); }

// Opens a library and wires up what the app needs to hear from it.
function openLibrary(root) {
  const l = new Library(root, app.getPath('userData'));
  l.collectHours = settings.collectHours ?? 8;
  // What a source chip in a note says (lib/marks.js).
  noteNames((id) => { const i = (l._find(id) || l.data.trash.find((x) => x.id === id) || l.data.boards.find((x) => x.id === id)); return i && (i.masked ? maskText(i.title) : i.title); });
  // Every window hears what changed (docs/library.md), and the ones that keep a copy of the saves get them a moment later.
  l.onChange = (c) => { if (l !== lib) return; for (const w of BrowserWindow.getAllWindows()) if (!w.isDestroyed()) w.webContents.send('library:change', c); broadcastSoon(60); };
  l.onWriteError = (e) => { if (e && gallery && !gallery.isDestroyed()) gallery.webContents.send('library:notice', e.code === 'ENOSPC' ? 'full' : 'error'); };
  if (l.recovered) console.error('the library could not be read', l.recovered);
  if (l.stuck) console.error('the library could not be opened safely', l.stuck);
  if (mneme) adoptNames(l);
  return l;
}

function purgeTrash() {
  if (!lib || libraryMissing) return;
  try { if (lib.purgeExpired(settings.trashDays)) broadcast(); lib.sweepNotePictures(); lib.sweepCovers(); } catch (e) { console.error('trash purge failed', e && e.message); }
}

// Saves made before colour analysis existed get their palette filled in once.
// Runs in small slices (about 30 ms of work, then a break), so a library with
// thousands of older saves fills in without freezing the app. Colours are read
// from the thumbnail when there is one, which is far quicker than the full picture.
async function analyzeOldSaves() {
  const mine = lib;
  const pause = () => new Promise((r) => setTimeout(r, 15));
  let changed = false, last = Date.now();
  for (const it of mine.data.items.filter((i) => i.image && !(i.palette && i.palette.length))) {
    const th = it.thumb && mine.thumbPath(it.thumb);
    if (!(th && fs.existsSync(th)) && tooBig(mine.imagePath(it.image))) continue;
    const a = analyzeImage(nativeImage.createFromPath(th && fs.existsSync(th) ? th : mine.imagePath(it.image)));
    if (a.palette.length) { mine.updateItem(it.id, { analysis: a }); changed = true; }
    if (Date.now() - last > 30) { if (changed) broadcastSoon(1500); await pause(); last = Date.now(); if (mine !== lib) return; }
  }
  if (changed) broadcastSoon(400);
  // thumbnails first (quick), then read text from older saves one by one
  const missing = [], tall = [];
  for (const i of mine.data.items) {
    if (i.image && (!i.thumb || !fs.existsSync(mine.thumbPath(i.thumb)))) missing.push(i);
    else if (i.thumb && i.width && i.height > i.width * THUMB_TALL) { const s = sizeOfFile(mine.thumbPath(i.thumb)); if (s && s.height > s.width * THUMB_TALL + 2) tall.push(mine.thumbPath(i.thumb)); }
    if (Date.now() - last > 30) { await pause(); last = Date.now(); if (mine !== lib) return; }
  }
  const step = () => {
    if (mine !== lib) return;
    const batch = missing.splice(0, 8);
    batch.forEach(makeThumb);
    if (batch.length) { broadcastSoon(1500); setTimeout(step, 30); }
    else if (tall.length) { trimThumb(tall.pop()); setTimeout(step, 60); }
    else {
      lib.data.items.filter((i) => i.image && typeof i.text !== 'string').forEach((i) => queueText(i.id));
      // Text read before the junk filter and duplicate merge (1.3) is read again, quietly, keeping the old text until then.
      if ((settings.textVersion || 1) < 2) {
        lib.data.items.filter((i) => i.image && typeof i.text === 'string').forEach((i) => { rereads.add(i.id); queueText(i.id); });
      }
    }
  };
  step();
}

// Opening Pandora again (Start menu, taskbar, a shortcut) while it already runs: the splash
// plays, then the P rests in its corner, closed. The shortcut is still how the card opens.
const again = () => {
  let done = false;
  const rest = () => { if (done) return; done = true; if (onScreen()) showWidget(false); else openGallery(); };
  createSplash(rest);
  setTimeout(rest, splash ? 4000 : 0); // never waits on a splash that didn't paint
};
app.on('second-instance', again);
// A Mac doesn't start an app twice: it tells the one that runs. A click on the Dock comes the same way, and shows the Gallery it stands for.
if (mac) app.on('activate', () => { if (gallery && !gallery.isDestroyed()) openGallery(); else if (lib) again(); });
app.on('window-all-closed', (e) => e.preventDefault()); // live in the tray
app.on('before-quit', () => { app.isQuitting = true; });
app.on('will-quit', () => { globalShortcut.unregisterAll(); try { if (ai) { askWin.close(); ai.stop(); } } catch {} try { fs.rmSync(dragDir(), { recursive: true, force: true }); } catch {} ocr.stop(); try { if (lib) lib.close(); } catch (e) { console.error('last save failed', e && e.message); } });
