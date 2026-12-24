// Launches the real Pandora (Electron) on a throwaway messy library for the
// visual tests, at a forced Windows-style display scale (1, 1.25, 1.5).
const path = require('path');
const fs = require('fs');
const os = require('os');
const { _electron: electron } = require('@playwright/test');
const { buildMessyLibrary } = require('../fixtures/messy-library');
const { freezeClock, TEST_NOW } = require('../../lib/test-clock');

const REPO = path.resolve(__dirname, '..', '..');
const SCALES = [1, 1.25, 1.5];
const MIN = { width: 640, height: 480 }; // gallery minWidth/minHeight in main.js
// A 1920×1080 screen with a 40 px taskbar, in the window's own (DIP) units at each scale.
function sizesFor(scale) {
  const W = Math.round(1920 / scale), Hh = Math.round(1040 / scale);
  return {
    min: { ...MIN },
    half: { width: Math.max(MIN.width, Math.round(W / 2)), height: Math.max(MIN.height, Hh) }, // snapped to half the screen
    full: { width: W, height: Hh },
  };
}
const SIZE_NAMES = ['min', 'half', 'full'];

async function launch({ scale = 1, fixture = {}, name = 'box' } = {}) {
  // A fixed folder per start, so the library path Pandora shows is the same every run.
  const home = path.join(os.tmpdir(), 'pandora-visual', `${name}-${scale}x`);
  fs.rmSync(home, { recursive: true, force: true }); fs.mkdirSync(home, { recursive: true });
  // Every start uses the same fixed clock, in the library, in main and in each window.
  const lib = buildMessyLibrary(home, { now: Date.parse(TEST_NOW), ...fixture });
  const args = [REPO, `--force-device-scale-factor=${scale}`, '--disable-gpu-vsync', '--font-render-hinting=none', '--lang=en-GB'];
  if (process.platform === 'linux') args.push('--no-sandbox');
  if (process.platform === 'darwin' && process.env.CI) args.push('--use-angle=swiftshader', '--enable-unsafe-swiftshader'); // GitHub's Macs have no graphics card to draw Kyma and the heat with
  const app = await electron.launch({ args, cwd: REPO, env: { ...process.env, PANDORA_TEST_HOME: home, PANDORA_TEST_NOW: TEST_NOW, TZ: 'UTC' }, timeout: 60000 });
  const clock = `(${freezeClock})(${Date.parse(TEST_NOW)})`, known = new Set();
  app.context().setDefaultTimeout(8000); // a button that isn't there any more fails in seconds
  const ctx = { app, home, lib, scale, sizes: sizesFor(scale) };
  ctx.page = async (name, timeout = 20000) => {
    const end = Date.now() + timeout;
    for (;;) {
      const p = app.windows().find((w) => w.url().includes(`/${name}.html`));
      if (p) { if (!known.has(p)) { known.add(p); await p.addInitScript(clock); } await p.waitForLoadState('domcontentloaded'); return p; }
      if (Date.now() > end) throw new Error(`no ${name} window`);
      await new Promise((r) => setTimeout(r, 200));
    }
  };
  ctx.openGallery = async () => {
    // With None nothing waits on the screen: opening Pandora a second time shows the Gallery.
    if (fixture.helper === 'none') await app.evaluate(({ app }) => { app.emit('second-instance'); });
    else { await ctx.page(fixture.helper === 'mneme' ? 'mneme' : 'widget'); await app.evaluate(({ BrowserWindow }) => { const w = BrowserWindow.getAllWindows().find((w) => /\/(widget|mneme)\.html/.test(w.webContents.getURL())); return w && w.webContents.executeJavaScript('window.pandora.openGallery(), 1'); }); }
    const g = await ctx.page('gallery');
    await g.waitForSelector('#root > *', { timeout: 20000 });
    return g;
  };
  // Resize the window that shows `page` (content size = window size: frameless).
  ctx.resize = async (page, { width, height }) => {
    const url = page.url();
    await app.evaluate(({ BrowserWindow }, { url, width, height }) => {
      const w = BrowserWindow.getAllWindows().find((w) => w.webContents.getURL() === url);
      if (w.isMaximized()) w.unmaximize();
      w.setContentSize(width, height);
    }, { url, width, height });
    await page.waitForFunction(({ width, height }) => Math.abs(innerWidth - width) <= 1 && Math.abs(innerHeight - height) <= 1, { width, height }, { timeout: 5000 }).catch(() => {});
  };
  // Where the app thinks the mouse is on the screen. The Shelf asks main, not the page.
  ctx.cursor = (x, y) => app.evaluate(({ screen }, p) => { screen.getCursorScreenPoint = () => p; }, { x, y });
  // The Shelf's or Bubble's window: Bubble's page is widget.html, the Shelf's is mneme.html.
  ctx.send = (name, channel, ...args) => app.evaluate(({ BrowserWindow }, { name, channel, args }) => { const w = BrowserWindow.getAllWindows().find((w) => w.webContents.getURL().includes(`/${name}.html`)); if (w) w.webContents.send(channel, ...args); }, { name, channel, args });
  // Pretend main just broadcast a new update state (Settings › About, banner, tray).
  ctx.sendUpdate = (st) => app.evaluate(({ BrowserWindow }, st) => { for (const w of BrowserWindow.getAllWindows()) w.webContents.send('update:state', st); }, st);
  ctx.close = async () => {
    await app.evaluate(({ app }) => { app.isQuitting = true; setTimeout(() => app.exit(0), 50); }).catch(() => {});
    await app.close().catch(() => {});
    fs.rmSync(home, { recursive: true, force: true });
  };
  return ctx;
}

module.exports = { launch, SCALES, SIZE_NAMES, sizesFor, REPO };
