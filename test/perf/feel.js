// How quick Pandora feels: does the everyday things, with real clicks and keys, and times each one.
//
//   npm run build:ui && node test/perf/feel.js                       -> a made-up library of 100 saves
//   node test/perf/feel.js --library "C:\path\to\Pandora"            -> a copy of a real library
//   ... --size 10000 | --mode light | --helper pyxis | --maximized | --out feel.json
//   ... --trace       one more pass that writes down what each process was busy with (goes into --out)
//   ... --args "--x"  extra switches for Electron
//
// The library named is only read: it is copied to a temporary folder, Pandora runs on the copy with
// its own settings, and the copy is deleted at the end. Titles and words never appear in the results.
// Takes about a minute. Leave the mouse and keyboard alone meanwhile, with the window in front.
//
// For each action:
//   react    press -> the first picture that shows it (Chromium's Event Timing, in steps of 8 ms)
//   settle   press -> everything has stopped moving
//   worst    the longest frame in that time, ms
//   slow     frames that took more than two of this screen's own frames, and `lost`, the time they lost
const fs = require('fs'), os = require('os'), path = require('path');
const { _electron: electron } = require('@playwright/test');
const REPO = path.resolve(__dirname, '..', '..');
const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i < 0 ? d : (process.argv[i + 1] || '').startsWith('--') || !process.argv[i + 1] ? true : process.argv[i + 1]; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const TIMES = +arg('times', 3);

// In the page: one recorder. `start()`, then the action, then `stop()`.
function recorder() {
  const R = window.__feel = { on: false };
  const po = new PerformanceObserver((l) => { if (R.on) R.events.push(...l.getEntries().map((e) => [e.name, e.startTime, e.duration, e.processingStart - e.startTime, e.processingEnd - e.processingStart])); });
  po.observe({ type: 'event', durationThreshold: 16 });
  const moving = () => document.getAnimations().filter((a) => {
    const t = a.effect?.getComputedTiming();
    return a.playState === 'running' && t && Number.isFinite(t.endTime) && t.endTime < 3000;
  });
  R.start = () => {
    Object.assign(R, { on: true, events: [], frames: [], anims: {}, t0: performance.now(), last: performance.now(), busy: 0, first: 0 });
    const seen = new MutationObserver(() => { R.busy = performance.now(); if (!R.first) R.first = R.busy; });
    seen.observe(document.body, { subtree: true, childList: true, attributes: true });
    R.off = () => seen.disconnect();
    const step = () => {
      if (!R.on) return;
      const now = performance.now(); R.frames.push([now, now - R.last]); R.last = now;
      const m = moving();
      if (m.length) R.busy = now;
      for (const a of m) { const k = a.animationName || (a.transitionProperty ? 'fade ' + a.transitionProperty : 'motion'), t = a.effect.getComputedTiming(); R.anims[k] = Math.max(R.anims[k] || 0, Math.round(t.endTime)); }
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  };
  R.stop = () => { R.on = false; R.off(); return { t0: R.t0, first: R.first, events: R.events, frames: R.frames, busy: R.busy, anims: R.anims }; };
  // This screen's own frame, from an idle second.
  R.hz = () => new Promise((done) => { const d = []; let l = performance.now(); const f = () => { const n = performance.now(); d.push(n - l); l = n; if (d.length < 60) requestAnimationFrame(f); else done(d.sort((a, b) => a - b)[30]); }; requestAnimationFrame(f); });
}
const mid = (a) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.floor(s.length / 2)] : null; };

(async () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'pandora-feel-')), from = arg('library');
  const rows = {}, notes = [];
  let app;
  try {
    if (typeof from === 'string') {
      fs.mkdirSync(path.join(home, 'Documents'), { recursive: true }); fs.mkdirSync(path.join(home, 'userData'), { recursive: true });
      fs.cpSync(from, path.join(home, 'Documents', 'Pandora'), { recursive: true });
    } else require('../fixtures/big-library').buildBigLibrary(home, { count: +arg('size', 100) });
    const file = path.join(home, 'userData', 'settings.json');
    fs.writeFileSync(file, JSON.stringify({ ...(fs.existsSync(file) ? JSON.parse(fs.readFileSync(file)) : {}), welcomed: true, setupDone: true, tourDone: true, saveKeyTold: true, helper: arg('helper', 'mneme'), mode: arg('mode', 'dark'), galleryMaximized: !!arg('maximized') }));
    app = await electron.launch({ args: [REPO, ...(process.platform === 'linux' ? ['--no-sandbox', '--enable-unsafe-swiftshader'] : []), ...(process.argv.includes('--args') ? process.argv[process.argv.indexOf('--args') + 1].split(' ') : [])], cwd: REPO, env: { ...process.env, PANDORA_TEST_HOME: home }, timeout: 60000 });
    const win = async (n) => { for (let i = 0; i < 300; i++) { const w = app.windows().find((x) => x.url().includes(`/${n}.html`)); if (w) return w; await sleep(20); } throw new Error(`no ${n} window`); };
    const helper = await win(arg('helper', 'mneme') === 'mneme' ? 'mneme' : 'widget');
    await sleep(6000);

    let frame = 17;
    const note = (name, r, press) => {
      const from = press ?? r.t0, ev = r.events.filter((e) => /^(pointerup|click|keydown|contextmenu|pointerdown|mousedown|beforeinput|input)$/.test(e[0]));
      const start = ev.length ? Math.min(...ev.map((e) => e[1])) : from, fr = r.frames.slice(1).filter((f) => /Gallery behind/.test(name) || f[0] <= r.busy + 60).map((f) => f[1]);
      const slow = fr.filter((f) => f > frame * 2 + 4);
      const top = ev.length ? ev.reduce((a, b) => (b[2] > a[2] ? b : a)) : null;
      (rows[name] ??= []).push({ react: top ? top[2] : r.first ? Math.round(r.first - from) : 0, wait: top ? Math.round(top[3]) : 0, code: top ? Math.round(top[4]) : 0, settle: Math.max(0, Math.round(r.busy - start)), worst: Math.round(Math.max(0, ...fr)), slow: slow.length, lost: Math.round(slow.reduce((a, f) => a + f - frame, 0)), anims: r.anims });
    };
    // --trace: one more pass that isn't timed but writes down what every process was busy with, longest jobs first
    // (kept out of the timed passes, because recording slows the app down).
    let tracing = null; const work = {};
    const traced = async (name, fn, wait) => {
      const got = [], take = (d) => got.push(...d.value), procs = {};
      tracing.on('Tracing.dataCollected', take);
      try {
        await tracing.send('Tracing.start', { transferMode: 'ReportEvents', traceConfig: { includedCategories: ['devtools.timeline', 'disabled-by-default-devtools.timeline', 'cc', 'viz', 'gpu', 'gpu.angle', '__metadata'] } });
        await sleep(60); await fn(); await sleep(Math.min(wait, 900));
        const done = new Promise((r) => tracing.once('Tracing.tracingComplete', r)); await tracing.send('Tracing.end'); await done;
      } catch (e) { notes.push(`trace ${name}: ${e.message.split('\n')[0].slice(0, 140)}`); }
      tracing.off('Tracing.dataCollected', take);
      for (const e of got) if (e.name === 'process_name') procs[e.pid] = e.args.name;
      const sum = {};
      for (const e of got) if (e.ph === 'X' && e.dur > 300 && e.name !== 'RunTask') { const x = sum[`${procs[e.pid] || e.pid}: ${e.name}`] ??= [0, 0, 0]; x[0]++; x[1] += e.dur / 1000; x[2] = Math.max(x[2], e.dur / 1000); }
      work[name] ??= Object.entries(sum).sort((a, b) => b[1][2] - a[1][2]).slice(0, 30).map(([k, v]) => [k, v[0], Math.round(v[1]), Math.round(v[2] * 10) / 10]); // [what, times, ms in all, longest]
    };
    const act = async (page, name, fn, wait = 1100) => {
      if (tracing) { await traced(name, fn, wait); return; }
      try { await page.evaluate(() => window.__feel.start()); await sleep(60); await fn(); await sleep(wait); }
      catch (e) { notes.push(`${name}: ${e.message.split('\n')[0].slice(0, 140)}`); }
      note(name, await page.evaluate(() => window.__feel.stop())); await sleep(150);
    };

    // The Gallery opens
    let t = performance.now();
    await helper.evaluate(() => window.pandora.openGallery());
    const g = await win('gallery');
    await g.waitForFunction(() => [...document.querySelectorAll('.pd-card img')].some((i) => i.complete && i.naturalWidth), null, { polling: 16, timeout: 60000 }).catch(() => notes.push('no picture showed'));
    const openMs = Math.round(performance.now() - t);
    await sleep(6500);
    await g.evaluate(recorder); await helper.evaluate(recorder); g.setDefaultTimeout(2500); helper.setDefaultTimeout(2500);
    frame = await g.evaluate(() => window.__feel.hz());
    const screen = await app.evaluate(({ screen, app }) => { const d = screen.getPrimaryDisplay(); return { size: d.size, scale: d.scaleFactor, hz: d.displayFrequency, gpu: app.getGPUFeatureStatus().gpu_compositing }; });
    // What draws it: a laptop on battery, or on its small graphics chip, explains a lot.
    const machine = await app.evaluate(async ({ app, powerMonitor }) => { const i = await Promise.race([app.getGPUInfo('complete').catch(() => null), new Promise((r) => setTimeout(r, 4000))]); return { battery: powerMonitor.isOnBatteryPower(), accessibility: app.accessibilitySupportEnabled, features: app.getGPUFeatureStatus(), cards: ((i && i.gpuDevice) || []).map((d) => ({ active: d.active, vendor: d.vendorId, device: d.deviceId, name: d.deviceString, driver: d.driverVersion })), renderer: i && i.auxAttributes && i.auxAttributes.glRenderer }; });
    const memory = () => app.evaluate(({ app }) => app.getAppMetrics().map((p) => ({ what: p.name || p.type, mb: Math.round((p.memory.privateBytes || p.memory.workingSetSize) / 1024) })));
    const memoryBefore = await memory();
    const view = await g.evaluate(() => [innerWidth, innerHeight]);

    const box = async (l) => { const b = await l.boundingBox(); if (!b) throw new Error('not on screen'); return b; };
    const click = async (l, o) => { const b = await box(l); await g.mouse.click(b.x + b.width / 2, b.y + b.height / 2, o); };
    const strip = (n) => click(g.locator(`nav[aria-label=Pages] [aria-label="${n}"]`));
    const side = () => click(g.locator('nav[aria-label=Pages] [aria-controls=pd-sidebar]'));
    const go = (n, to, wait) => act(g, n, () => strip(to), wait);

    for (let k = 0; k < TIMES + (arg('trace') ? 1 : 0); k++) {
      if (k === TIMES) tracing = await app.context().newCDPSession(g);
      await go('page: Notes', 'Notes'); await go('page: Collections', 'Collections'); await go('page: Settings', 'Settings'); await go('page: Gallery', 'Gallery');
      const card = g.locator('.pd-card [data-save]').nth(k + 1);
      await act(g, 'open a save', () => click(card)); await act(g, 'close a save', () => g.keyboard.press('Escape'));
      await act(g, 'sidebar', side); await act(g, 'sidebar', side);
      await act(g, 'search opens', () => click(g.locator('[data-pd=search]')), 900);
      for (const c of 'das') await act(g, 'search, a letter', () => g.keyboard.press(c), 450);
      await act(g, 'search closes', async () => { await g.keyboard.press('Escape'); await sleep(40); if (await g.locator('[role=dialog] input').count()) await g.keyboard.press('Escape'); }, 700);
      await act(g, 'menu opens', () => click(g.getByRole('button', { name: /^(Recent|Sort)/ }).last()), 700); await act(g, 'menu closes', () => g.keyboard.press('Escape'), 500);
      await act(g, 'right-click menu', () => click(card, { button: 'right' }), 700); await g.keyboard.press('Escape'); await sleep(300);
      await act(g, 'dialog opens', () => click(g.getByRole('button', { name: /new collection/i }).first()), 800); await act(g, 'dialog closes', () => g.keyboard.press('Escape'), 600);
      await act(g, 'pointer over cards', async () => { for (let i = 0; i < 50; i++) { await g.mouse.move(view[0] * (0.3 + 0.6 * ((i * 0.031) % 1)), view[1] * (0.3 + 0.5 * ((i * 0.017) % 1))); await sleep(16); } }, 400);
      await act(g, 'scrolling', async () => { for (let i = 0; i < 45; i++) { await g.mouse.wheel(0, i < 30 ? 160 : -320); await sleep(24); } }, 500);
      await g.evaluate(() => document.querySelector('main').scrollTo(0, 0)); await sleep(300);
    }
    if (tracing) { await tracing.detach(); tracing = null; }
    const memoryAfter = await memory();
    await go('light and dark', arg('mode', 'dark') === 'light' ? 'Switch to dark' : 'Switch to light', 1200); await go('light and dark', arg('mode', 'dark') === 'light' ? 'Switch to light' : 'Switch to dark', 1200);

    // The Shelf, over whatever is on the screen
    if (arg('helper', 'mneme') === 'mneme') {
      const tell = (c) => app.evaluate(({ BrowserWindow }, c) => BrowserWindow.getAllWindows().find((w) => /mneme\.html/.test(w.webContents.getURL())).webContents.send(c), c);
      const both = async (name, c, wait) => { // the Shelf's own frames, and what it does to the Gallery behind it
        await g.evaluate(() => window.__feel.start()); await act(helper, name, () => tell(c), wait); note(`${name} (Gallery behind)`, await g.evaluate(() => window.__feel.stop()));
      };
      for (let k = 0; k < TIMES; k++) { await both('Shelf opens', 'mneme:toggle', 1000); await both('Shelf closes', 'mneme:toggle', 1700); }
    }
    const out = { commit: (() => { try { return require('child_process').execSync('git rev-parse --short HEAD', { cwd: REPO, stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim(); } catch { return ''; } })(), library: typeof from === 'string' ? 'a copy' : +arg('size', 100), mode: arg('mode', 'dark'), window: view, screen, machine, frameMs: +frame.toFixed(1), galleryOpens: openMs, memory: { before: memoryBefore, after: memoryAfter }, actions: {}, work, notes };
    console.log(`Pandora ${out.commit}, ${view.join(' x ')} window, ${screen.size.width} x ${screen.size.height} at ${screen.scale * 100}%, ${screen.hz} Hz (a frame is ${out.frameMs} ms), graphics card: ${screen.gpu}\nGallery opens: ${openMs} ms to its first picture\n`);
    console.log('action'.padEnd(32) + ['react', 'settle', 'worst', 'slow', 'lost'].map((h) => h.padStart(8)).join('') + '   longest animations');
    for (const [n, r] of Object.entries(rows)) {
      const a = {}; for (const x of r) for (const [k, v] of Object.entries(x.anims)) a[k] = Math.max(a[k] || 0, v);
      const m = out.actions[n] = Object.fromEntries(['react', 'wait', 'code', 'settle', 'worst', 'slow', 'lost'].map((k) => [k, mid(r.map((x) => x[k]))]));
      if (/Gallery behind/.test(n)) m.react = 0; // nothing was pressed there, only its frames count
      m.reactMax = Math.max(...r.map((x) => x.react)); m.worstMax = Math.max(...r.map((x) => x.worst)); m.anims = a;
      console.log(n.padEnd(32) + [m.react, m.settle, m.worst, m.slow, m.lost].map((v) => String(v).padStart(8)).join('') + '   ' + Object.entries(a).sort((x, y) => y[1] - x[1]).slice(0, 4).map(([k, v]) => `${k} ${v}`).join(', '));
    }
    if (notes.length) console.log('\nSkipped or odd:\n' + notes.join('\n'));
    if (typeof arg('out') === 'string') fs.writeFileSync(arg('out'), JSON.stringify(out, null, 1));
  } finally {
    if (app) { await app.evaluate(({ app }) => { app.isQuitting = true; setTimeout(() => app.exit(0), 50); }).catch(() => {}); await Promise.race([app.close().catch(() => {}), sleep(4000)]); }
    for (let i = 0; i < 5; i++) { try { fs.rmSync(home, { recursive: true, force: true }); break; } catch { await sleep(500); } }
  }
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
