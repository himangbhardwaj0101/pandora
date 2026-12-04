// Pandora — main process
const { app, BrowserWindow, ipcMain, Tray, Menu, nativeImage, clipboard, shell, screen, globalShortcut, protocol, net, dialog } = require('electron');
const path = require('path');
const fs = require('fs');
const { pathToFileURL } = require('url');
const { Library, suggestCollection } = require('./lib/library');
const { analyzeBitmap } = require('./lib/analyze');
const ocr = require('./lib/ocr');
const { resolveLink, normalizeUrl } = require('./lib/fetcher');

if (!app.requestSingleInstanceLock()) { app.quit(); process.exit(0); }
app.setAppUserModelId('com.himang.pandora');

protocol.registerSchemesAsPrivileged([{ scheme: 'pandora', privileges: { standard: true, secure: true, supportFetchAPI: true } }]);

let lib, tray, widget, gallery;
const pending = new Map(); // token -> { buffer, ext, meta } waiting for Save
const settingsFile = () => path.join(app.getPath('userData'), 'settings.json');
let settings = { widgetAnchor: null, alwaysOnTop: true, shortcut: 'CommandOrControl+Shift+P', galleryBounds: null, galleryMaximized: false, welcomed: false };
let widgetSize = { w: 56, h: 56 };
let moveStart = null;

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
let broadcastTimer = null;
function broadcastSoon() { if (!broadcastTimer) broadcastTimer = setTimeout(() => { broadcastTimer = null; broadcast(); }, 400); }

// The widget window is exactly as big as what it shows (a 56px icon, the 360px
// card, or the "Saved" pill) and stays pinned by its bottom-right corner.
function anchor() {
  const wa = screen.getPrimaryDisplay().workArea;
  const a = settings.widgetAnchor;
  const onScreen = a && screen.getAllDisplays().some((d) => a.right > d.workArea.x + 40 && a.bottom > d.workArea.y + 40 && a.right <= d.workArea.x + d.workArea.width + 20 && a.bottom <= d.workArea.y + d.workArea.height + 20);
  return onScreen ? a : { right: wa.x + wa.width - 24, bottom: wa.y + wa.height - 24 };
}
function boundsFor(w, h) {
  const a = anchor();
  return { x: Math.round(a.right - w), y: Math.round(a.bottom - h), width: Math.round(w), height: Math.round(h) };
}

function createWidget() {
  widget = new BrowserWindow({
    ...boundsFor(widgetSize.w, widgetSize.h),
    frame: false, transparent: true, resizable: false, maximizable: false, minimizable: false, fullscreenable: false,
    skipTaskbar: true, alwaysOnTop: settings.alwaysOnTop, show: false, hasShadow: false,
    backgroundColor: '#00000000', icon: ICON, title: 'Pandora',
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, nodeIntegration: false }
  });
  if (settings.alwaysOnTop) widget.setAlwaysOnTop(true, 'floating');
  widget.loadFile(path.join(__dirname, 'dist-renderer', 'widget.html'));
  widget.once('ready-to-show', () => { if (!process.argv.includes('--hidden')) widget.showInactive(); refreshTray(); });
  widget.on('blur', () => { if (!widget.isDestroyed()) widget.webContents.send('widget:blur'); });
  widget.on('close', (e) => { if (!app.isQuitting) { e.preventDefault(); widget.hide(); } });
}

function sizeWidget(w, h) {
  widgetSize = { w: Math.max(40, Math.min(480, w)), h: Math.max(40, Math.min(760, h)) };
  if (widget && !widget.isDestroyed()) widget.setBounds(boundsFor(widgetSize.w, widgetSize.h));
}

function openGallery(focusId) {
  if (gallery && !gallery.isDestroyed()) {
    if (gallery.isMinimized()) gallery.restore();
    gallery.show(); gallery.focus();
    if (focusId) gallery.webContents.send('gallery:focus', focusId);
    return;
  }
  const gb = settings.galleryBounds;
  const gbOk = gb && screen.getAllDisplays().some((d) => gb.x < d.workArea.x + d.workArea.width - 80 && gb.x + gb.width > d.workArea.x + 80 && gb.y >= d.workArea.y - 10 && gb.y < d.workArea.y + d.workArea.height - 80);
  gallery = new BrowserWindow({
    ...(gbOk ? { x: gb.x, y: gb.y, width: gb.width, height: gb.height } : { width: 1360, height: 880 }),
    minWidth: 760, minHeight: 540,
    backgroundColor: '#0F0F0F', icon: ICON, title: 'Pandora', autoHideMenuBar: true, show: false,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, nodeIntegration: false }
  });
  gallery.loadFile(path.join(__dirname, 'dist-renderer', 'gallery.html'));
  gallery.once('ready-to-show', () => { if (settings.galleryMaximized) gallery.maximize(); gallery.show(); if (focusId) gallery.webContents.send('gallery:focus', focusId); });
  const keep = () => {
    if (!gallery || gallery.isDestroyed()) return;
    settings.galleryMaximized = gallery.isMaximized();
    if (!gallery.isMaximized() && !gallery.isMinimized()) settings.galleryBounds = gallery.getBounds();
    saveSettings();
  };
  gallery.on('resized', keep); gallery.on('moved', keep); gallery.on('maximize', keep); gallery.on('unmaximize', keep);
  gallery.on('close', keep);
  gallery.on('closed', () => { gallery = null; });
}

function showWidget(open = true) {
  if (!widget || widget.isDestroyed()) createWidget();
  widget.show(); widget.focus();
  if (open) widget.webContents.send('widget:open');
  refreshTray();
}
// Ctrl+Shift+P: opens the card if the widget is hidden or resting as the star;
// pressed again while the card has focus, it hides the widget.
function toggleWidget() {
  if (widget && !widget.isDestroyed() && widget.isVisible() && widget.isFocused()) { widget.hide(); refreshTray(); return; }
  showWidget(true);
}

function refreshTray() {
  if (!tray) return;
  const login = app.getLoginItemSettings().openAtLogin;
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: 'Open gallery', click: () => openGallery() },
    { label: widget && widget.isVisible() ? 'Hide widget' : 'Show widget', accelerator: settings.shortcut, click: toggleWidget },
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

function analyzeImage(img) {
  try {
    if (!img || img.isEmpty()) return { palette: [], tone: null, color: null };
    const small = img.resize({ width: 48, quality: 'good' });
    const { width, height } = small.getSize();
    return analyzeBitmap(small.toBitmap(), width, height);
  } catch { return { palette: [], tone: null, color: null }; }
}

// ---------- background work: thumbnails and reading text ----------
function makeThumb(it) {
  if (!it || !it.image) return;
  try {
    const img = nativeImage.createFromPath(lib.imagePath(it.image));
    if (img.isEmpty()) return;
    const { width } = img.getSize();
    const small = width > 520 ? img.resize({ width: 520, quality: 'good' }) : img;
    const file = it.id + '.jpg';
    fs.writeFileSync(lib.thumbPath(file), small.toJPEG(82));
    lib.setMeta(it.id, { thumb: file });
  } catch {}
}

const textQueue = [];
let reading = false;
function queueText(id) { if (!textQueue.includes(id)) textQueue.push(id); pumpText(); }
async function pumpText() {
  if (reading) return;
  reading = true;
  while (textQueue.length) {
    const id = textQueue.shift();
    const it = lib.data.items.find((i) => i.id === id);
    if (!it || !it.image || typeof it.text === 'string') continue;
    let text = '';
    try {
      let img = nativeImage.createFromPath(lib.imagePath(it.image));
      if (!img.isEmpty()) {
        if (img.getSize().width > 1600) img = img.resize({ width: 1600, quality: 'best' });
        const { width, height } = img.getSize();
        const plain = img.toPNG();
        const flat = nativeImage.createFromBitmap(ocr.normalizeForText(img.toBitmap(), width, height), { width, height }).toPNG();
        text = await ocr.readText(plain, flat);
      }
    } catch (e) { console.error('read text failed', e && e.message); }
    lib.setMeta(id, { text });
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
  const snap = lib.snapshot();
  return { token, ...meta, preview: dataUrl(buffer, ext), suggested: title ? suggestCollection(title, snap.collections) : null, lastCollection: snap.lastCollection, duplicate: null };
}

function dupInfo(url) {
  const d = lib.findByUrl(url);
  return d ? { id: d.id, title: d.title, collections: d.collections, createdAt: d.createdAt } : null;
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
    let width, height, analysis = {};
    if (r.image) { const s = nativeImage.createFromBuffer(r.image.buffer); if (!s.isEmpty()) ({ width, height } = s.getSize()); analysis = analyzeImage(s); }
    const meta = { kind: 'link', url: r.url, site: r.site, title: r.title || r.site, width, height, ext: r.image ? r.image.ext : null, ...analysis };
    pending.set(token, { buffer: r.image ? r.image.buffer : null, ext: meta.ext, meta });
    const snap = lib.snapshot();
    return {
      token, ...meta, warning: r.warning,
      preview: r.image ? dataUrl(r.image.buffer, r.image.ext) : null,
      suggested: suggestCollection(`${r.title} ${r.url}`, snap.collections),
      lastCollection: snap.lastCollection,
      duplicate: dupInfo(r.url) || dupInfo(url)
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

  ipcMain.handle('save', (_e, token, collections, title) => {
    const p = pending.get(token);
    if (!p) throw new Error('Nothing to save — paste again');
    const item = lib.addItem({ ...p.meta, collections: Array.isArray(collections) ? collections : (collections ? [collections] : []), title: title || p.meta.title, ext: p.ext }, p.buffer);
    pending.delete(token);
    afterSave(item);
    return { item, total: lib.data.items.length };
  });

  // Gallery quick-save: paste straight into a collection, no preview step
  ipcMain.handle('quicksave:image', (_e, bytes, ext, collection) => {
    const buf = Buffer.from(bytes);
    const prev = previewFromImage(buf, (ext || 'png').toLowerCase(), null);
    const p = pending.get(prev.token);
    const item = lib.addItem({ ...p.meta, collections: collection ? [collection] : [], ext: p.ext }, p.buffer);
    pending.delete(prev.token); afterSave(item);
    return item;
  });
  ipcMain.handle('quicksave:link', async (_e, text, collection) => {
    const r = await resolveLink(text, net.fetch.bind(net));
    let width, height, analysis = {};
    if (r.image) { const s = nativeImage.createFromBuffer(r.image.buffer); if (!s.isEmpty()) ({ width, height } = s.getSize()); analysis = analyzeImage(s); }
    const target = collection || suggestCollection(`${r.title} ${r.url}`, lib.data.collections) || null;
    const item = lib.addItem({ kind: 'link', url: r.url, site: r.site, title: r.title || r.site, width, height, ext: r.image && r.image.ext, collections: target ? [target] : [], ...analysis }, r.image && r.image.buffer);
    afterSave(item);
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
  ipcMain.handle('item:collection', (_e, id, name, on) => { const r = lib.setInCollection(id, name, on); broadcast(); return r; });
  ipcMain.handle('item:comment', (_e, id, text) => { const r = lib.addComment(id, text); broadcast(); return r; });
  ipcMain.handle('item:download', async (_e, id) => {
    const it = lib.data.items.find((i) => i.id === id);
    if (!it || !it.image) return false;
    const ext = path.extname(it.image);
    const base = (it.title || 'pandora').replace(/[\\/:*?"<>|]+/g, ' ').trim().slice(0, 80) || 'pandora';
    const r = await dialog.showSaveDialog(gallery && !gallery.isDestroyed() ? gallery : undefined, { defaultPath: path.join(app.getPath('downloads'), base + ext), filters: [{ name: 'Image', extensions: [ext.slice(1)] }] });
    if (r.canceled || !r.filePath) return false;
    fs.copyFileSync(lib.imagePath(it.image), r.filePath);
    return true;
  });
  ipcMain.handle('item:reveal', (_e, id) => { const it = lib.data.items.find((i) => i.id === id); if (it && it.image) shell.showItemInFolder(lib.imagePath(it.image)); });
  ipcMain.handle('open:external', (_e, url) => { if (/^https?:\/\//i.test(String(url))) shell.openExternal(url); });

  ipcMain.handle('collection:add', (_e, name, inWidget) => { const n = lib.addCollection(name, { inWidget: inWidget !== false }); broadcast(); return n; });
  ipcMain.handle('collection:rename', (_e, from, to) => { lib.renameCollection(from, to); broadcast(); });
  ipcMain.handle('collection:delete', (_e, name) => { const r = lib.deleteCollection(name); broadcast(); return r; });
  ipcMain.handle('collection:restore', (_e, name, ids, index, inWidget) => { lib.restoreCollection(name, ids, index, inWidget); broadcast(); });
  ipcMain.handle('collection:widget', (_e, name, show) => { lib.setCollectionInWidget(name, show); broadcast(); });

  ipcMain.on('widget:hide', () => { widget && widget.hide(); refreshTray(); });
  ipcMain.on('app:quit', () => { app.isQuitting = true; app.quit(); });
  ipcMain.on('widget:size', (_e, w, h) => sizeWidget(Number(w) || 56, Number(h) || 56));
  ipcMain.on('widget:show', () => showWidget(true));
  ipcMain.on('widget:menu', () => {
    if (!widget || widget.isDestroyed()) return;
    Menu.buildFromTemplate([
      { label: 'Open gallery', click: () => openGallery() },
      { label: 'Keep on top', type: 'checkbox', checked: settings.alwaysOnTop, click: (m) => setOnTop(m.checked) },
      { type: 'separator' },
      { label: 'Hide widget', accelerator: settings.shortcut, click: () => { widget.hide(); refreshTray(); } }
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
  ipcMain.handle('app:info', () => ({ shortcut: settings.shortcut.replace('CommandOrControl', 'Ctrl'), libraryPath: lib.root }));
}

app.whenReady().then(() => {
  loadSettings();
  lib = new Library(path.join(app.getPath('documents'), 'Pandora'));
  ocr.setCacheDir(path.join(app.getPath('userData'), 'ocr'));

  // pandora://img/<file> serves saved images to the gallery
  protocol.handle('pandora', (req) => {
    const u = new URL(req.url);
    const name = decodeURIComponent(u.pathname.replace(/^\//, ''));
    const file = u.host === 'thumb' ? lib.thumbPath(name) : lib.imagePath(name);
    return net.fetch(pathToFileURL(file).toString());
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
  registerIpc();
  createWidget();
  setTimeout(analyzeOldSaves, 1500);
  if (!settings.welcomed) { settings.welcomed = true; saveSettings(); if (!lib.data.items.length) setTimeout(() => openGallery(), 800); }

  tray = new Tray(nativeImage.createFromPath(path.join(__dirname, 'assets', 'tray.png')));
  tray.setToolTip('Pandora');
  tray.on('click', toggleWidget);
  tray.on('double-click', () => openGallery());
  refreshTray();

  globalShortcut.register(settings.shortcut, toggleWidget);
  if (process.argv.includes('--gallery')) openGallery();
});

// Saves made before colour analysis existed get their palette filled in once.
function analyzeOldSaves() {
  let changed = false;
  for (const it of lib.data.items) {
    if (!it.image || (it.palette && it.palette.length)) continue;
    const a = analyzeImage(nativeImage.createFromPath(lib.imagePath(it.image)));
    if (a.palette.length) { lib.updateItem(it.id, { analysis: a }); changed = true; }
  }
  if (changed) broadcast();
  // thumbnails first (quick), then read text from older saves one by one
  const missing = lib.data.items.filter((i) => i.image && (!i.thumb || !fs.existsSync(lib.thumbPath(i.thumb))));
  const step = () => {
    const batch = missing.splice(0, 8);
    batch.forEach(makeThumb);
    if (batch.length) { broadcastSoon(); setTimeout(step, 30); }
    else lib.data.items.filter((i) => i.image && typeof i.text !== 'string').forEach((i) => queueText(i.id));
  };
  step();
}

app.on('second-instance', () => showWidget(true));
app.on('window-all-closed', (e) => e.preventDefault()); // live in the tray
app.on('before-quit', () => { app.isQuitting = true; });
app.on('will-quit', () => { globalShortcut.unregisterAll(); ocr.stop(); });
