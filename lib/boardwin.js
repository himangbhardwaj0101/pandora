// Boards, the part that needs windows: the calls they make, boards pinned on top, and export.
const fs = require('fs');
const path = require('path');
const { BrowserWindow, dialog, nativeImage, app, screen } = require('electron');

const { writeImage } = require('./clip');

const TILE = 2048, MOST = 120e6 /* pixels in one picture: 480 MB while it is put together */, LONGEST = 16000;

/**
 * boards: lib/boards.js. page(win, query): loads board.html. owner(): the window a dialog belongs to. say(channel, data): to
 * every window. keys(): binds the global shortcuts again (Ctrl Alt U only exists while a board lets clicks through).
 */
function createBoardWindows({ ipcMain, boards, page, owner, say, keys, look }) {
  const pins = new Map(); // id -> { win, mode: 'top' | 'through', visible }
  const jobs = new Map(); // an export's window -> what it has to draw
  const state = (id) => { const p = pins.get(id); return p ? { mode: p.mode, visible: p.visible } : { mode: 'off', visible: 1 }; };
  const locked = () => [...pins].filter(([, p]) => p.mode === 'through').map(([id]) => id);
  const told = (id) => { say('board:changed', { type: 'pin', id, ...state(id) }); say('board:locked', locked().length); keys(); };

  function dress(id) {
    const p = pins.get(id); if (!p || p.win.isDestroyed()) return;
    p.win.setAlwaysOnTop(true, 'floating');
    p.win.setOpacity(p.visible);
    p.win.setIgnoreMouseEvents(p.mode === 'through', { forward: true });
    p.win.setFocusable(p.mode !== 'through'); // Tab and Alt Tab shouldn't land on something that can't be clicked
    if (p.mode === 'through') p.win.blur();
  }
  function pin(id, mode, visible) {
    const had = pins.get(id);
    if (mode === 'off') { if (had) had.win.close(); return state(id); }
    const v = Math.min(1, Math.max(0.2, Number.isFinite(visible) ? visible : had ? had.visible : 1));
    if (had) { had.mode = mode === 'through' ? 'through' : 'top'; had.visible = v; dress(id); told(id); return state(id); }
    if (!boards().get(id)) return state(id);
    const wa = screen.getPrimaryDisplay().workArea, w = Math.min(640, wa.width - 80), h = Math.min(460, wa.height - 80), n = pins.size * 28;
    const win = new BrowserWindow({ x: wa.x + wa.width - w - 40 - n, y: wa.y + 40 + n, width: w, height: h, minWidth: 320, minHeight: 240, frame: false, maximizable: false, minimizable: false, fullscreenable: false, skipTaskbar: true, show: false, title: 'Pandora', ...look(),
      webPreferences: { preload: path.join(__dirname, '..', 'preload.js'), contextIsolation: true, sandbox: true, nodeIntegration: false } });
    pins.set(id, { win, mode: mode === 'through' ? 'through' : 'top', visible: v });
    win.once('ready-to-show', () => { dress(id); win.showInactive(); });
    win.on('closed', () => { pins.delete(id); told(id); });
    page(win, { pin: id }); told(id);
    return state(id);
  }
  /** The way out of click-through, from Bubble, the tray and Ctrl Alt U. */
  function unlock() { const l = locked(); for (const id of l) { const p = pins.get(id); p.mode = 'top'; dress(id); } l.forEach(told); return l.length; }

  // ---------- export ----------
  const safe = (n) => String(n).replace(/[<>:"/\\|?*\x00-\x1f]/g, '-').replace(/[. ]+$/, '').slice(0, 80) || 'Board';
  /** Draws it in a hidden window, at any scale, whatever the screen's own is. */
  async function draw(job, work) {
    const win = new BrowserWindow({ width: 800, height: 600, show: false, paintWhenInitiallyHidden: true, ...look(), webPreferences: { preload: path.join(__dirname, '..', 'preload.js'), contextIsolation: true, backgroundThrottling: false, sandbox: true, nodeIntegration: false, backgroundThrottling: false } });
    try {
      const drawn = new Promise((ok, no) => { const t = setTimeout(() => no(new Error('The board took too long to draw')), 60000); jobs.set(win.webContents.id, { job, ok: (v) => { clearTimeout(t); ok(v); } }); win.webContents.once('render-process-gone', () => { clearTimeout(t); no(new Error('The board couldn’t be drawn')); }); });
      const wc = win.webContents.id; page(win, { export: '1' });
      const size = await drawn; jobs.delete(wc);
      if (!size || !size.w) throw new Error('There is nothing here to export');
      return await work(win.webContents, size);
    } finally { if (!win.isDestroyed()) win.destroy(); }
  }
  async function picture(job, scale) {
    return draw(job, async (wc, { w, h }) => {
      // Too big for one picture: as sharp as still fits.
      const s = Math.min(scale, LONGEST / Math.max(w, h), Math.sqrt(MOST / (w * h))), W = Math.max(1, Math.round(w * s)), H = Math.max(1, Math.round(h * s));
      wc.debugger.attach('1.3');
      const tile = Math.floor(TILE / s), rows = Buffer.alloc(W * H * 4);
      const send = (m, p) => wc.debugger.sendCommand(m, p);
      await send('Emulation.setDeviceMetricsOverride', { width: Math.min(tile, Math.ceil(w)), height: Math.min(tile, Math.ceil(h)), deviceScaleFactor: s, mobile: false });
      for (let y = 0; y < h; y += tile) for (let x = 0; x < w; x += tile) {
        await wc.executeJavaScript(`window.pdTile(${x}, ${y})`);
        const { data } = await send('Page.captureScreenshot', { format: 'png' });
        const img = nativeImage.createFromBuffer(Buffer.from(data, 'base64')), got = img.getSize(), bits = img.toBitmap(), px = Math.round(x * s), py = Math.round(y * s);
        const wide = Math.min(got.width, W - px); if (wide <= 0) continue;
        for (let k = 0; k < got.height && py + k < H; k++) bits.copy(rows, ((py + k) * W + px) * 4, k * got.width * 4, (k * got.width + wide) * 4);
      }
      return { image: nativeImage.createFromBitmap(rows, { width: W, height: H }), scale: s };
    });
  }
  /** opt: { as: 'copy' | 'png' | 'pdf', scale, ids (only these), frame (only this one) }. Null: cancelled. */
  async function exportBoard(id, { as = 'png', scale = 2, ids = null, frame = null } = {}) {
    const b = boards().get(id); if (!b) throw new Error('This board is gone');
    const s = [1, 2, 3].includes(scale) ? scale : 2, job = { id, ids, frame, pages: as === 'pdf' };
    const f = frame && b.placements.find((r) => r.id === frame), name = safe(f ? (f.extra && f.extra.name) || 'Frame' : b.board.name);
    if (as === 'copy') { const p = await picture(job, 2); await writeImage(p.image); return { scale: p.scale }; }
    const ext = as === 'pdf' ? 'pdf' : 'png';
    const to = process.env.PANDORA_TEST_HOME ? { filePath: path.join(process.env.PANDORA_TEST_HOME, `${name}.${ext}`) } : await dialog.showSaveDialog(owner(), { defaultPath: path.join(app.getPath('downloads'), `${name}.${ext}`), filters: [{ name: ext === 'pdf' ? 'PDF' : 'Picture', extensions: [ext] }] });
    if (to.canceled || !to.filePath) return null;
    if (as === 'pdf') { const pdf = await draw(job, (wc) => wc.printToPDF({ printBackground: true, preferCSSPageSize: true, margins: { marginType: 'none' } })); await fs.promises.writeFile(to.filePath, pdf); return { path: to.filePath, scale: 1 }; }
    const p = await picture(job, s); await fs.promises.writeFile(to.filePath, p.image.toPNG()); return { path: to.filePath, scale: p.scale };
  }

  const on = (name, fn) => ipcMain.handle(`boards:${name}`, (_e, ...a) => fn(...a));
  for (const m of ['list', 'get', 'create', 'rename', 'trash', 'view', 'place', 'takeOff', 'addText', 'addFrame', 'addArrow', 'tidy', 'undo', 'redo', 'unplaced', 'where']) on(m, (...a) => boards()[m](...a));
  on('pin', (id, mode, visible) => pin(id, mode, visible)); on('pinned', state); on('unlock', unlock); on('locked', () => locked().length);
  on('export', exportBoard);
  ipcMain.handle('boards:job', (e) => { const j = jobs.get(e.sender.id); return j ? j.job : null; });
  ipcMain.on('boards:drawn', (e, size) => { const j = jobs.get(e.sender.id); if (j) j.ok(size); });
  return { unlock, locked, pin };
}
module.exports = { createBoardWindows };
