// The window in which Pandora asks before an AI app does something (5.9): one at a time, in front of other apps, and it
// never takes the keyboard by itself, so a key meant for another app can't say yes.
const path = require('path');
const { BrowserWindow, screen } = require('electron');

const LIFE = 45000; // without an answer: nothing changes
const WAIT = 10000; // how long another question waits for its turn
const EARLY = 500; // a click already on its way when the window appeared isn't an answer

/** handle: for calls from Pandora's pages. page(win): loads approve.html. look(): its colours and icon. */
function createAskWindow({ handle, page, look }) {
  let now = null; const line = [];

  const next = () => { while (!now && line.length) { const w = line.shift(); clearTimeout(w.timer); if (!w.signal || !w.signal.aborted) { show(w); return; } w.ok({ answer: 'no_answer' }); } };
  function end(r) { const n = now; if (!n) return; now = null; clearTimeout(n.timer); if (n.signal) n.signal.removeEventListener('abort', n.off); if (!n.win.isDestroyed()) n.win.destroy(); n.ok(r); setTimeout(next, 250); }
  const live = () => { clearTimeout(now.timer); now.until = Date.now() + LIFE; now.timer = setTimeout(() => end({ answer: 'no_answer' }), LIFE); };

  function show(w) {
    const a = screen.getDisplayNearestPoint(screen.getCursorScreenPoint()).workArea, W = Math.min(480, a.width - 32);
    const win = new BrowserWindow({ x: a.x + Math.round((a.width - W) / 2), y: a.y + Math.round(a.height * 0.22), width: W, height: 300, frame: false, resizable: false, maximizable: false, minimizable: false, fullscreenable: false, skipTaskbar: false, show: false, title: `${w.request.app} ${w.request.title}`, ...look(),
      webPreferences: { preload: path.join(__dirname, '..', '..', 'preload.js'), contextIsolation: true, sandbox: true, nodeIntegration: false } });
    win.setAlwaysOnTop(true, 'pop-up-menu');
    now = { ...w, win, area: a, shown: 0, off: () => end({ answer: 'no_answer' }) }; live();
    if (w.signal) w.signal.addEventListener('abort', now.off);
    const mine = now; win.on('closed', () => { if (now === mine) end({ answer: 'declined' }); });
    win.webContents.on('will-navigate', (e) => e.preventDefault()); win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    Promise.resolve(page(win)).catch(() => { if (now === mine) end({ answer: 'no_answer' }); });
  }

  /** Gives { answer: 'done' | 'declined' | 'no_answer' | 'busy', ids }: ids are the ones left ticked. */
  const ask = (request, signal) => new Promise((ok) => {
    if (signal && signal.aborted) { ok({ answer: 'no_answer' }); return; }
    const w = { request, signal, ok };
    w.timer = setTimeout(() => { const k = line.indexOf(w); if (k >= 0) { line.splice(k, 1); ok({ answer: 'busy' }); } }, WAIT);
    line.push(w); next();
  });

  const mine = (e) => now && !now.win.isDestroyed() && e.sender === now.win.webContents;
  handle('ask:get', function () { return mine(this) ? { ...now.request, until: now.until } : null; });
  /** The page knows how tall it is, and is drawn: now it may be seen. */
  handle('ask:size', function (h) {
    if (!mine(this) || !Number.isFinite(h)) return;
    const a = now.area, H = Math.round(Math.max(120, Math.min(h, a.height - 48))), [W] = now.win.getSize();
    now.win.setBounds({ x: a.x + Math.round((a.width - W) / 2), y: a.y + Math.round(Math.max(24, (a.height - H) * 0.36)), width: W, height: H });
    if (!now.shown) { now.shown = Date.now(); live(); now.win.showInactive(); now.win.moveTop(); now.win.flashFrame(true); }
  });
  /** Somebody is looking through the list: 45 seconds more. */
  handle('ask:busy', function () { if (mine(this)) live(); return now ? now.until : 0; });
  handle('ask:answer', function (ids) {
    if (!mine(this)) return;
    if (ids === null) { end({ answer: 'declined' }); return; }
    if (!now.shown || Date.now() - now.shown < EARLY) return;
    const all = (now.request.items || []).map((i) => i.id), left = Array.isArray(ids) ? all.filter((id) => ids.includes(id)) : [];
    if (all.length && !left.length) return;
    end({ answer: 'done', ids: left });
  });
  return { ask, close: () => { for (const w of line.splice(0)) { clearTimeout(w.timer); w.ok({ answer: 'no_answer' }); } end({ answer: 'no_answer' }); } };
}
module.exports = { createAskWindow };
