// Pandora — main process
const { app, BrowserWindow, ipcMain, Tray, Menu, nativeImage, clipboard, shell, screen, globalShortcut, protocol, net } = require('electron');
const path = require('path');
const fs = require('fs');
const { pathToFileURL } = require('url');
const { Library, suggestCollection } = require('./lib/library');
const { resolveLink, normalizeUrl } = require('./lib/fetcher');

if (!app.requestSingleInstanceLock()) { app.quit(); process.exit(0); }
app.setAppUserModelId('com.himang.pandora');

protocol.registerSchemesAsPrivileged([{ scheme: 'pandora', privileges: { standard: true, secure: true, supportFetchAPI: true } }]);

let lib, tray, widget, gallery;
const pending = new Map(); // token -> { buffer, ext, meta } waiting for Save
const settingsFile = () => path.join(app.getPath('userData'), 'settings.json');
let settings = { widgetBounds: null, alwaysOnTop: true, shortcut: 'CommandOrControl+Shift+P' };

function loadSettings() {
  try { settings = { ...settings, ...JSON.parse(fs.readFileSync(settingsFile(), 'utf8')) }; } catch {}
}
function saveSettings() {
  try { fs.writeFileSync(settingsFile(), JSON.stringify(settings, null, 2)); } catch {}
}

const ICON = path.join(__dirname, 'assets', process.platform === 'win32' ? 'icon.ico' : 'icon.png');

function broadcast() {
  const snap = lib.snapshot();
  for (const w of [widget, gallery]) if (w && !w.isDestroyed()) w.webContents.send('library:changed', snap);
}

function createWidget() {
  const wa = screen.getPrimaryDisplay().workArea;
  const W = 360, H = 452;
  let b = settings.widgetBounds;
  const onScreen = b && screen.getAllDisplays().some((d) => b.x >= d.workArea.x - 20 && b.y >= d.workArea.y - 20 && b.x + 40 < d.workArea.x + d.workArea.width && b.y + 40 < d.workArea.y + d.workArea.height);
  if (!onScreen) b = { x: wa.x + wa.width - W - 24, y: wa.y + wa.height - H - 24 };

  widget = new BrowserWindow({
    x: b.x, y: b.y, width: W, height: H,
    frame: false, transparent: true, resizable: false, maximizable: false, fullscreenable: false,
    skipTaskbar: true, alwaysOnTop: settings.alwaysOnTop, show: false, hasShadow: false,
    icon: ICON, title: 'Pandora',
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, nodeIntegration: false }
  });
  if (settings.alwaysOnTop) widget.setAlwaysOnTop(true, 'floating');
  widget.loadFile(path.join(__dirname, 'dist-renderer', 'widget.html'));
  widget.once('ready-to-show', () => widget.showInactive());
  const remember = () => { if (!widget.isDestroyed()) { const { x, y } = widget.getBounds(); settings.widgetBounds = { x, y }; saveSettings(); } };
  widget.on('moved', remember);
  widget.on('close', (e) => { if (!app.isQuitting) { e.preventDefault(); widget.hide(); } });
}

function openGallery(focusId) {
  if (gallery && !gallery.isDestroyed()) {
    if (gallery.isMinimized()) gallery.restore();
    gallery.show(); gallery.focus();
    if (focusId) gallery.webContents.send('gallery:focus', focusId);
    return;
  }
  gallery = new BrowserWindow({
    width: 1280, height: 860, minWidth: 720, minHeight: 520,
    backgroundColor: '#FFFFFF', icon: ICON, title: 'Pandora', autoHideMenuBar: true, show: false,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, nodeIntegration: false }
  });
  gallery.loadFile(path.join(__dirname, 'dist-renderer', 'gallery.html'));
  gallery.once('ready-to-show', () => { gallery.show(); if (focusId) gallery.webContents.send('gallery:focus', focusId); });
  gallery.on('closed', () => { gallery = null; });
}

function toggleWidget() {
  if (!widget || widget.isDestroyed()) return createWidget();
  if (widget.isVisible()) widget.hide(); else { widget.show(); widget.focus(); }
  refreshTray();
}

function refreshTray() {
  if (!tray) return;
  const login = app.getLoginItemSettings().openAtLogin;
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: widget && widget.isVisible() ? 'Hide widget' : 'Show widget', accelerator: settings.shortcut, click: toggleWidget },
    { label: 'Open gallery', click: () => openGallery() },
    { type: 'separator' },
    { label: 'Keep widget on top', type: 'checkbox', checked: settings.alwaysOnTop, click: (m) => setOnTop(m.checked) },
    { label: 'Start with Windows', type: 'checkbox', checked: login, click: (m) => app.setLoginItemSettings({ openAtLogin: m.checked, args: ['--hidden'] }) },
    { label: 'Open library folder', click: () => shell.openPath(lib.root) },
    { type: 'separator' },
    { label: 'Quit Pandora', click: () => { app.isQuitting = true; app.quit(); } }
  ]));
}

function setOnTop(on) {
  settings.alwaysOnTop = !!on; saveSettings();
  if (widget && !widget.isDestroyed()) widget.setAlwaysOnTop(settings.alwaysOnTop, 'floating');
  if (widget && !widget.isDestroyed()) widget.webContents.send('widget:ontop', settings.alwaysOnTop);
  refreshTray();
}

function newToken() { return Math.random().toString(36).slice(2) + Date.now().toString(36); }

function dataUrl(buffer, ext) {
  const mime = { jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif', avif: 'image/avif', svg: 'image/svg+xml' }[ext] || 'image/png';
  return `data:${mime};base64,${buffer.toString('base64')}`;
}

function previewFromImage(buffer, ext, title) {
  const img = nativeImage.createFromBuffer(buffer);
  const size = img.isEmpty() ? {} : img.getSize();
  const token = newToken();
  const meta = { kind: 'image', title: title || 'Screenshot', site: 'Screenshot', width: size.width, height: size.height, ext };
  pending.set(token, { buffer, ext, meta });
  const snap = lib.snapshot();
  return { token, ...meta, preview: dataUrl(buffer, ext), suggested: null, lastCollection: snap.lastCollection };
}

// ---------- IPC ----------
function registerIpc() {
  ipcMain.handle('library:get', () => lib.snapshot());

  // Text (a link) pasted into the widget
  ipcMain.handle('paste:link', async (_e, text) => {
    const url = normalizeUrl(text);
    if (!url) throw new Error("That doesn't look like a link or an image");
    const r = await resolveLink(url, net.fetch.bind(net));
    const token = newToken();
    let width, height;
    if (r.image) { const s = nativeImage.createFromBuffer(r.image.buffer); if (!s.isEmpty()) ({ width, height } = s.getSize()); }
    const meta = { kind: 'link', url: r.url, site: r.site, title: r.title || r.site, width, height, ext: r.image ? r.image.ext : null };
    pending.set(token, { buffer: r.image ? r.image.buffer : null, ext: meta.ext, meta });
    const snap = lib.snapshot();
    return {
      token, ...meta, warning: r.warning,
      preview: r.image ? dataUrl(r.image.buffer, r.image.ext) : null,
      suggested: suggestCollection(`${r.title} ${r.url}`, snap.collections),
      lastCollection: snap.lastCollection
    };
  });

  // Image bytes pasted / dropped in the renderer
  ipcMain.handle('paste:image', (_e, bytes, ext, name) => {
    const buf = Buffer.from(bytes);
    if (!buf.length) throw new Error('Empty image');
    if (buf.length > 25 * 1024 * 1024) throw new Error('Image is larger than 25 MB');
    return previewFromImage(buf, (ext || 'png').toLowerCase(), name ? name.replace(/\.[a-z0-9]+$/i, '') : null);
  });

  // "Paste from clipboard" button — read clipboard in main (works even without keyboard focus)
  ipcMain.handle('paste:clipboard', async () => {
    const img = clipboard.readImage();
    if (!img.isEmpty()) return previewFromImage(img.toPNG(), 'png', null);
    const text = clipboard.readText().trim();
    if (text) {
      const url = normalizeUrl(text);
      if (url) return { needsLink: url };
    }
    throw new Error('Clipboard has no link or image');
  });

  ipcMain.handle('save', (_e, token, collection, title) => {
    const p = pending.get(token);
    if (!p) throw new Error('Nothing to save — paste again');
    const item = lib.addItem({ ...p.meta, collection, title: title || p.meta.title, ext: p.ext }, p.buffer);
    pending.delete(token);
    broadcast();
    return { item, total: lib.data.items.length };
  });

  // Gallery quick-save: paste straight into a collection, no preview step
  ipcMain.handle('quicksave:image', (_e, bytes, ext, collection) => {
    const buf = Buffer.from(bytes);
    const prev = previewFromImage(buf, (ext || 'png').toLowerCase(), null);
    const p = pending.get(prev.token);
    const item = lib.addItem({ ...p.meta, collection, ext: p.ext }, p.buffer);
    pending.delete(prev.token); broadcast();
    return item;
  });
  ipcMain.handle('quicksave:link', async (_e, text, collection) => {
    const r = await resolveLink(text, net.fetch.bind(net));
    let width, height;
    if (r.image) { const s = nativeImage.createFromBuffer(r.image.buffer); if (!s.isEmpty()) ({ width, height } = s.getSize()); }
    const target = collection || suggestCollection(`${r.title} ${r.url}`, lib.data.collections) || lib.data.lastCollection;
    const item = lib.addItem({ kind: 'link', url: r.url, site: r.site, title: r.title || r.site, width, height, ext: r.image && r.image.ext, collection: target }, r.image && r.image.buffer);
    broadcast();
    return { item, warning: r.warning };
  });

  ipcMain.handle('discard', (_e, token) => { pending.delete(token); });
  ipcMain.handle('item:update', (_e, id, patch) => { const r = lib.updateItem(id, patch); broadcast(); return r; });
  ipcMain.handle('item:delete', (_e, id) => { lib.deleteItem(id); broadcast(); });
  ipcMain.handle('item:copy', (_e, id) => {
    const it = lib.data.items.find((i) => i.id === id);
    if (it && it.image) { const img = nativeImage.createFromPath(lib.imagePath(it.image)); if (!img.isEmpty()) { clipboard.writeImage(img); return 'image'; } }
    if (it && it.url) { clipboard.writeText(it.url); return 'link'; }
    return null;
  });
  ipcMain.handle('item:reveal', (_e, id) => { const it = lib.data.items.find((i) => i.id === id); if (it && it.image) shell.showItemInFolder(lib.imagePath(it.image)); });
  ipcMain.handle('open:external', (_e, url) => { if (/^https?:\/\//i.test(String(url))) shell.openExternal(url); });

  ipcMain.handle('collection:add', (_e, name) => { const n = lib.addCollection(name); broadcast(); return n; });
  ipcMain.handle('collection:rename', (_e, from, to) => { lib.renameCollection(from, to); broadcast(); });
  ipcMain.handle('collection:delete', (_e, name) => { lib.deleteCollection(name); broadcast(); });

  ipcMain.on('widget:hide', () => { widget && widget.hide(); refreshTray(); });
  ipcMain.on('widget:resize', (_e, h) => { if (widget && !widget.isDestroyed()) { const b = widget.getBounds(); widget.setBounds({ ...b, height: Math.max(300, Math.min(700, Math.round(h))) }); } });
  ipcMain.handle('widget:ontop:get', () => settings.alwaysOnTop);
  ipcMain.on('widget:ontop:set', (_e, on) => setOnTop(on));
  ipcMain.on('gallery:open', (_e, focusId) => openGallery(focusId));
  ipcMain.handle('app:info', () => ({ shortcut: settings.shortcut.replace('CommandOrControl', 'Ctrl'), libraryPath: lib.root }));
}

app.whenReady().then(() => {
  loadSettings();
  lib = new Library(path.join(app.getPath('documents'), 'Pandora'));

  // pandora://img/<file> serves saved images to the gallery
  protocol.handle('pandora', (req) => {
    const u = new URL(req.url);
    const file = lib.imagePath(decodeURIComponent(u.pathname.replace(/^\//, '')));
    return net.fetch(pathToFileURL(file).toString());
  });

  registerIpc();
  createWidget();

  tray = new Tray(nativeImage.createFromPath(path.join(__dirname, 'assets', 'tray.png')));
  tray.setToolTip('Pandora');
  tray.on('click', toggleWidget);
  tray.on('double-click', () => openGallery());
  refreshTray();

  globalShortcut.register(settings.shortcut, toggleWidget);
  if (process.argv.includes('--gallery')) openGallery();
});

app.on('second-instance', () => { if (widget && !widget.isDestroyed()) { widget.show(); widget.focus(); } else createWidget(); });
app.on('window-all-closed', (e) => e.preventDefault()); // live in the tray
app.on('before-quit', () => { app.isQuitting = true; });
app.on('will-quit', () => globalShortcut.unregisterAll());
