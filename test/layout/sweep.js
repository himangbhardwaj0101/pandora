// Window-size sweep (dev + CI). Opens every screen, dialog, menu and widget
// state of the real app at several window sizes, runs the overflow detector
// (test/layout/detect.js) on each, and writes screenshots plus report.json.
//
//   npx electron --no-sandbox test/layout/sweep.js <outDir>      (needs a display; use xvfb-run on Linux)
//   ONLY=s05-look SIZES=760x540 ...                              limit states / sizes
//   NOSHOTS=1                                                    skip screenshots (faster, for CI)
//
// Exits 1 when anything other than a "truncated" warning is found.
const { app, BrowserWindow, nativeImage } = require('electron');
const path = require('path'); const fs = require('fs'); const os = require('os');
const repo = path.resolve(__dirname, '..', '..');
const out = path.resolve(process.argv[process.argv.length - 1]);
fs.mkdirSync(out, { recursive: true });
const { source: DETECT } = require('./detect');

// Window sizes in Windows "logical" pixels. A 1920x1080 screen at 125% scaling
// is 1536x864; at 150% it is 1280x720. Half of a screen is what Snap gives.
const SIZES = (process.env.SIZES || '640x480,760x540,960x1040,1280x720,1536x824,1920x1040').split(',').map((s) => s.split('x').map(Number));
const ONLY = (process.env.ONLY || '').split(',').filter(Boolean);
const want = (n) => !ONLY.length || ONLY.some((o) => n.startsWith(o));

// ---------- a throwaway library with awkward data (long names, long titles) ----------
const docs = fs.mkdtempSync(path.join(os.tmpdir(), 'pd-sweep-'));
app.setPath('documents', docs); app.setPath('userData', path.join(docs, 'userdata'));
const root = path.join(docs, 'Pandora'); fs.mkdirSync(path.join(root, 'images'), { recursive: true });
fs.mkdirSync(path.join(docs, 'userdata'), { recursive: true });
fs.writeFileSync(path.join(docs, 'userdata', 'settings.json'), JSON.stringify({ welcomed: true, tourDone: true, hadLibrary: true }));
function img(w, h, bg, fg, ac) {
  const b = Buffer.alloc(w * h * 4); const hex = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
  const [B, F, A] = [hex(bg), hex(fg), hex(ac)];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let c = B;
    if (x > w * .12 && x < w * .88 && y > h * .15 && y < h * .85) c = F;
    if ((x - w * .68) ** 2 + (y - h * .6) ** 2 < (Math.min(w, h) * .14) ** 2) c = A;
    const o = (y * w + x) * 4; b[o] = c[2]; b[o + 1] = c[1]; b[o + 2] = c[0]; b[o + 3] = 255; }
  return nativeImage.createFromBitmap(b, { width: w, height: h }).toPNG();
}
const LONG = 'Spring campaign moodboard and packaging'; // collection names max out at 40 characters
const seeds = [
  ['Fintech dashboard — dark mode', 'link', 'pinterest.com', 'https://www.pinterest.com/pin/1001/', ['Dashboards I love'], 720, 512, '#1C2433', '#2A3447', '#335CFF', 'Blue', 'dark'],
  ['Pricing table snippet', 'image', null, null, ['Pricing pages'], 640, 420, '#232323', '#FFFFFF', '#335CFF', 'White', 'light'],
  ['An extremely long title for a saved reference that someone pasted straight from a web page heading', 'link', 'behance.net', 'https://www.behance.net/gallery/2001/a-really-long-slug-that-keeps-going-and-going', [LONG], 800, 600, '#E8C9A0', '#F7F1E8', '#335CFF', 'Brown', 'light'],
  ['Grotesk specimen poster', 'image', null, null, ['Type crushes'], 540, 675, '#F2E14C', '#171717', '#F2E14C', 'Yellow', 'light'],
  ['Risograph shapes study', 'link', 'pinterest.com', 'https://www.pinterest.com/pin/1002/', [], 600, 750, '#D8D2F0', '#D8D2F0', '#FF6B2C', 'Purple', 'light'],
  ['Grocery checkout flow', 'link', 'dribbble.com', 'https://dribbble.com/shots/3003-grocery', ['Grocery app refs', LONG], 600, 800, '#C9D6C2', '#FFFFFF', '#1FC16B', 'Green', 'light'],
  ['Fitness app onboarding', 'link', 'pinterest.com', 'https://www.pinterest.com/pin/1003/', ['Onboarding flows'], 600, 820, '#FF6B2C', '#FFFFFF', '#171717', 'Orange', 'light'],
  ['Studio landing page', 'image', null, null, ['Dashboards I love', 'Pricing pages'], 900, 600, '#EDEDED', '#FFFFFF', '#171717', 'White', 'light'],
  ['Neon gig poster', 'link', 'x.com', 'https://x.com/i/status/4004', [], 600, 800, '#120B1F', '#120B1F', '#FF4FA3', 'Pink', 'dark'],
  ['Ceramic bottle render', 'link', 'pinterest.com', 'https://www.pinterest.com/pin/1004/', [], 900, 600, '#1E2B45', '#1E2B45', '#97BAFF', 'Blue', 'dark'],
];
const items = seeds.map(([title, kind, site, url, collections, w, h, bg, fg, ac, color, tone], k) => {
  const id = 'seed' + k;
  fs.writeFileSync(path.join(root, 'images', id + '.png'), img(w / 4 | 0, h / 4 | 0, bg, fg, ac));
  return { id, kind, url, site: kind === 'image' ? null : site, title, comments: k === 0 ? [{ text: 'Use this card spacing for the metrics row. Also check how the long comment wraps when the window is narrow.', at: new Date(Date.now() - 2 * 864e5).toISOString() }] : [],
    collections, image: id + '.png', width: w, height: h, palette: [], tone, color, text: k === 1 ? 'Start free trial\nPro plan\nper month' : '', createdAt: new Date(Date.now() - k * 36e5 * 7).toISOString() };
});
const trash = [{ ...items[2], id: 'tr1', deletedAt: new Date(Date.now() - 3 * 864e5).toISOString() }, { ...items[8], id: 'tr2', deletedAt: new Date(Date.now() - 20 * 864e5).toISOString() }];
fs.copyFileSync(path.join(root, 'images', 'seed2.png'), path.join(root, 'images', 'tr1.png')); trash[0].image = 'tr1.png';
fs.copyFileSync(path.join(root, 'images', 'seed8.png'), path.join(root, 'images', 'tr2.png')); trash[1].image = 'tr2.png';
fs.writeFileSync(path.join(root, 'pandora.json'), JSON.stringify({ version: 2, collections: ['Dashboards I love', 'Pricing pages', 'Type crushes', 'Onboarding flows', 'Grocery app refs', LONG, 'Empty states'], widgetHidden: [], items, trash, lastCollection: 'Pricing pages' }, null, 2));

process.chdir(repo);
require(path.join(repo, 'main.js'));
const log = (m) => process.stderr.write(`[sweep] ${m}\n`);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const run = (w, js) => Promise.race([w.webContents.executeJavaScript(js), wait(5000).then(() => 'timeout')]).catch((e) => 'err ' + e.message);
const click = (w, text) => run(w, `(() => { const b = [...document.querySelectorAll('button,[role=menuitem],[role=menuitemradio],[role=option]')].filter(b => b.offsetParent !== null || b.getClientRects().length).find((b) => [b.getAttribute('aria-label') || '', b.title || '', b.textContent.trim()].some((s) => s.startsWith(${JSON.stringify(text)}))); if (!b) return 'missing ${text}'; b.click(); return 'ok'; })()`);
const key = (w, keyCode, mods = []) => { w.webContents.sendInputEvent({ type: 'keyDown', keyCode, modifiers: mods }); w.webContents.sendInputEvent({ type: 'char', keyCode, modifiers: mods }); w.webContents.sendInputEvent({ type: 'keyUp', keyCode, modifiers: mods }); };
const esc = (w) => key(w, 'Escape');
const report = [];
const check = async (w, name, size) => {
  if (!want(name)) return;
  await wait(250);
  const found = await run(w, `(${DETECT})()`);
  const list = Array.isArray(found) ? found : [{ kind: 'error', text: String(found), where: '' }];
  for (const f of list) report.push({ state: name, size, ...f });
  if (!process.env.NOSHOTS) { const im = await w.webContents.capturePage(); fs.writeFileSync(path.join(out, `${size}__${name}.png`), im.toPNG()); }
  if (process.env.PROBE) log('probe ' + JSON.stringify(await run(w, process.env.PROBE)));
  log(`${size} ${name}: ${list.length ? list.map((f) => f.kind).join(',') : 'ok'}`);
};

async function galleryStates(g, size) {
  const S = (n) => check(g, n, size);
  await run(g, `(() => { document.querySelectorAll('[data-slot=dialog-close]').forEach(b=>b.click()); return 1 })()`);
  esc(g); await wait(300); esc(g); await wait(300);
  log(await click(g, 'Everything')); await click(g, 'Clear all'); await wait(700);
  await S('g01-gallery');
  await run(g, `(() => { const a = document.querySelectorAll('article')[1]; if (!a) return 0; const r = a.getBoundingClientRect(); a.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, clientX: r.left + r.width/2, clientY: r.top + r.height/2 })); return 1 })()`); await wait(600);
  await run(g, `(() => { const b=[...document.querySelectorAll('[role=menuitem]')].find(b=>b.textContent.includes('Move to')); b && b.dispatchEvent(new MouseEvent('mouseover',{bubbles:true})); b && b.click(); return 1 })()`); await wait(500);
  await S('g02-card-menu'); esc(g); await wait(300); esc(g); await wait(300);
  log(await click(g, 'Recent')); await wait(500); await S('g03-sort'); esc(g); await wait(400);
  log(await click(g, 'Filters')); await wait(600); await S('g04-filters');
  log(await click(g, 'By colour')); await wait(400); await S('g04b-filters-colour');
  log(await click(g, 'Filters')); await wait(500);
  log(await click(g, 'Search saves')); await wait(800); await S('g05-search');
  log(await click(g, 'Collections')); await wait(600); await S('g05b-search-colls');
  await run(g, `(() => { const i = document.getElementById('sq'); if (!i) return 0; const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set; set.call(i, 'pr'); i.dispatchEvent(new Event('input', { bubbles: true })); return 1; })()`); await wait(600);
  await S('g05c-search-query'); esc(g); await wait(400); esc(g); await wait(600);
  await click(g, 'Clear search'); await click(g, 'Everything'); await click(g, 'Clear all'); await wait(600);
  log(await click(g, 'Open Fintech')); await wait(1300); await S('g06-details'); esc(g); await wait(700);
  log(await click(g, 'Open An extremely')); await wait(1300); await S('g06b-details-long'); esc(g); await wait(700);
  await run(g, `(() => { const bs=[...document.querySelectorAll('article > button')]; [0,2].forEach(i => bs[i] && bs[i].dispatchEvent(new MouseEvent('click', { bubbles: true, ctrlKey: true }))); return 1 })()`); await wait(800);
  await S('g07-selection');
  log(await click(g, 'Clear selection')); await wait(500);
  log(await click(g, 'Collections')); await wait(900); await S('g08-collections');
  log(await click(g, LONG)); await wait(900); await S('g08b-long-collection');
  log(await click(g, 'Trash')); await wait(900); await S('g09-trash');
  log(await click(g, 'Empty states')); await wait(900); await S('g10-empty-coll');
  log(await click(g, 'Everything')); await wait(500);
  if (ONLY.length === 0 || ONLY.some((o) => o.startsWith('s'))) {
    log(await click(g, 'Settings')); await wait(1000);
    for (const p of ['library', 'backup', 'widget', 'shortcuts', 'look', 'windows', 'about']) {
      await run(g, `(() => { const b = document.querySelector('[data-page=${p}]'); b && b.click(); return 1 })()`); await wait(700); await S('s-' + p);
    }
    esc(g); await wait(600);
  }
  // updates: the About panel and the banner with a newer version waiting
  if (want('s-about-update') || want('g13')) {
    const notes = '## What’s new\n- **Trash** keeps deleted saves for 30 days, then they’re gone for good\n- A custom title bar that matches your theme\n- Hephaestus, a warm orange theme\n\n### Fixes\n- Text no longer runs out of cards when the window is small: `min-w-0` everywhere';
    const st = { phase: 'available', current: '1.3.0', canInstall: true, page: 'https://github.com/himangbhardwaj0101/pandora/releases', lastChecked: new Date().toISOString(), version: '1.4.0', date: new Date().toISOString(), installable: true, url: '',
      releases: [{ version: '1.4.0', name: 'Pandora 1.4.0', date: new Date().toISOString(), notes, url: '', installable: true }, { version: '1.3.1', name: 'Pandora 1.3.1', date: new Date().toISOString(), notes, url: '', installable: true }] };
    g.webContents.send('update:state', st); await wait(900); await S('g13-update-banner');
    log(await click(g, 'Settings')); await wait(900);
    await run(g, `(() => { const b = document.querySelector('[data-page=about]'); b && b.click(); return 1 })()`); await wait(700);
    g.webContents.send('update:state', st); await wait(700); await S('s-about-update');
    g.webContents.send('update:state', { ...st, phase: 'error', during: 'check', error: 'GitHub didn’t answer. Check your connection and try again in a minute.' }); await wait(500); await S('s-about-update-error');
    g.webContents.send('update:state', { ...st, phase: 'idle', releases: [] }); await wait(300);
    esc(g); await wait(600);
  }
  // the first-save tour
  if (want('g14')) {
    log(await click(g, 'Settings')); await wait(900);
    await run(g, `(() => { const b = document.querySelector('[data-page=about]'); b && b.click(); return 1 })()`); await wait(600);
    log(await click(g, 'Replay the tour')); await wait(1400);
    for (let i = 1; i <= 3; i++) { await S('g14-tour-' + i); key(g, 'Right'); await wait(900); }
    esc(g); await wait(400);
  }
  key(g, '?', ['shift']); await wait(900); await S('g11-shortcuts'); esc(g); await wait(500);
  await run(g, `(() => { const b=[...document.querySelectorAll('article > button')][0]; b && b.focus(); return 1 })()`);
  key(g, 'C', ['control']); await wait(700); await S('g12-toast'); await wait(2500);
}

app.whenReady().then(async () => {
  try {
    await wait(2500);
    const widget = BrowserWindow.getAllWindows()[0];
    widget.show(); await wait(800);
    const W = (n) => check(widget, n, 'widget');
    await W('w01-idle');
    await run(widget, `document.querySelector('button[aria-label="Paste into Pandora"]').dispatchEvent(new MouseEvent('contextmenu', { bubbles: true })), 1`); await wait(900);
    await W('w02-menu');
    esc(widget); await wait(300); await run(widget, `(() => { const b=[...document.querySelectorAll('[role=menuitem]')].find(b=>b.textContent.includes('Open popover')); b && b.click(); return 1 })()`); await wait(900);
    await W('w03-open');
    const b64 = fs.readFileSync(path.join(root, 'images', 'seed1.png')).toString('base64');
    await run(widget, `(() => { const bin = atob('${b64}'); const u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
      const dt = new DataTransfer(); dt.items.add(new File([u], 'a-screenshot-with-a-very-long-file-name-from-the-desktop.png', { type: 'image/png' })); document.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true })); return 'ok'; })()`);
    await wait(1400); await W('w04-preview');
    await run(widget, `(() => { const b = document.querySelector('button[aria-haspopup=listbox]'); b && b.click(); return 'ok' })()`); await wait(700);
    await W('w05-picker');
    log(await click(widget, LONG)); await wait(400);
    log(await click(widget, 'Save')); await wait(1200);
    await W('w06-saved');
    log(await click(widget, 'Change')); await wait(900);
    await W('w07-move');
    await run(widget, `(() => { const b = document.querySelector('button[aria-label=Done]'); b && b.click(); return 1 })()`); await wait(800);

    await run(widget, 'window.pandora.openGallery(), 1'); await wait(3000);
    const gallery = BrowserWindow.getAllWindows().find((w) => w !== widget && !w.isDestroyed() && w.isVisible());
    gallery.setMinimumSize(320, 320);
    for (const [w, h] of SIZES) {
      gallery.setSize(w, h); await wait(2500);
      await galleryStates(gallery, `${w}x${h}`);
    }
    // first-run setup (same component as the app, pretend backend) at every size
    const setupSteps = ['intro', 'welcome', 'library', 'found', 'theme', 'shortcut', 'paste', 'ready'];
    if (setupSteps.some((st) => want('f-' + st))) {
      const sw = new BrowserWindow({ width: 1280, height: 800, show: true, frame: false, webPreferences: { preload: path.join(repo, 'preload.js') } });
      sw.setMinimumSize(320, 320);
      for (const [w, h] of SIZES) {
        sw.setSize(w, h);
        for (const st of setupSteps) {
          if (!want('f-' + st)) continue;
          await sw.loadFile(path.join(repo, 'dist-renderer', 'startup.html'), { query: { step: st, 'still-heat': '1' } }); await wait(st === 'intro' ? 600 : 1500);
          await check(sw, 'f-' + st, `${w}x${h}`);
        }
      }
      sw.destroy();
    }
    if (want('t01')) {
      const tray = new BrowserWindow({ width: 400, height: 520, show: true, webPreferences: { preload: path.join(repo, 'preload.js') } });
      await tray.loadFile(path.join(repo, 'dist-renderer', 'preview.html'), { query: { screen: 'tray' } }); await wait(2000);
      await check(tray, 't01-tray', 'tray');
    }
  } catch (e) { log('ERR ' + e.stack); report.push({ kind: 'error', text: e.message, state: 'sweep' }); }
  fs.writeFileSync(path.join(out, 'report.json'), JSON.stringify(report, null, 1));
  const bad = report.filter((r) => r.kind !== 'truncated');
  const by = {}; for (const r of report) by[r.kind] = (by[r.kind] || 0) + 1;
  log(`done: ${report.length} findings ${JSON.stringify(by)}, report in ${path.join(out, 'report.json')}`);
  app.isQuitting = true; app.exit(bad.length ? 1 : 0);
});
