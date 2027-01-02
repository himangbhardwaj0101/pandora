// Speed check: runs the real Pandora on big libraries and times what people feel.
//
//   npm run test:perf                     -> 1,000 / 2,900 / 5,000 / 10,000 saves, checks budgets
//   node test/perf/measure.js 10000       -> one size, prints the numbers
//   PD_PERF_JSON=out.json ...             -> also writes the numbers as JSON
//
// Measures, per library size:
//   load      the first start: moving a 1.4 library in (main process, plain node)
//   write     one change written to disk (a comment added)
//   open      gallery asked to open -> first card picture on screen
//   cards     how many cards are in the page (should stay small: only what's near the screen)
//   memory    whole app (all processes), MB
//   scroll    3 s of fast scrolling: share of frames slower than 50 ms, and the worst frame
//   search    typing "dash" in Search: slowest keystroke until the screen updates
//   change    a rename from the window -> the gallery shows it
//   backfill  filling in picture sizes for every save that lacks them
//   backup    zipping the whole library
//   trash     emptying expired Trash (a tenth of the library)
// Budgets (BUDGETS below) are for the 10,000-save library on a CI machine;
// a run over any budget fails.
const path = require('path');
const fs = require('fs');
const os = require('os');
const { _electron: electron } = require('@playwright/test');
const { buildBigLibrary } = require('../fixtures/big-library');
const { Library } = require('../../lib/library');
const { writeZip } = require('../../lib/zip');

const REPO = path.resolve(__dirname, '..', '..');

// Limits for the biggest library measured. Generous for slow CI machines,
// tight enough that going back to drawing every card or writing the whole
// library per change fails.
// Measured on the cloud test machine at 10,000 saves (software drawing, no GPU), 22 December 2026:
// load 238, write 73, open ~950, cards 33, memory ~865 MB (all processes, shared parts counted each time),
// slow frames 0%, search key ~320, change ~240, backup ~200, Trash ~280. Before this work the gallery never finished opening at that size.
const BUDGETS = {
  load: 1500, write: 500, open: 5000, cards: 400, memoryMB: 1500,
  scrollSlowPct: 30, searchKey: 800, change: 2000, backfill: 30000, backup: 30000, trash: 5000
};

const frame = (p) => p.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))));
const ms = (t) => Math.round(performance.now() - t);

async function measure(count) {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), `pandora-perf-${count}-`));
  const out = { saves: count };
  try {
    const built = buildBigLibrary(home, { count });
    const file = path.join(built.root, 'pandora.json');
    out.jsonMB = +(fs.statSync(file).size / 1048576).toFixed(1);

    // ---- library on disk (no window) ----
    let t = performance.now(); const lib = new Library(built.root); out.load = ms(t);
    t = performance.now(); lib.addComment(lib.data.items[5].id, 'perf'); if (lib.flush) lib.flush(); out.write = ms(t);
    // ---- backup: same writer the app uses, every file in the library ----
    const files = [];
    const walk = (d, rel) => { for (const f of fs.readdirSync(d)) { const full = path.join(d, f); const r = rel + '/' + f; if (fs.statSync(full).isDirectory()) walk(full, r); else files.push({ name: r, file: full }); } };
    walk(path.join(built.root, 'images'), 'images');
    t = performance.now(); await writeZip(path.join(home, 'backup.zip'), [{ name: 'pandora.json', file }, ...files]); out.backup = ms(t);
    fs.rmSync(path.join(home, 'backup.zip'), { force: true });
    // ---- Trash: everything older than 0 days goes ----
    t = performance.now(); lib.purgeExpired(0.0001, Date.now() + 864e5 * 60); if (lib.flush) lib.flush(); out.trash = ms(t);
    lib.close(); for (const f of ['library.db', '.pandora']) fs.rmSync(path.join(built.root, f), { recursive: true, force: true }); // the app moves it in itself
    rebuildTrash(built, home, count);

    // ---- the app ----
    // Sizes are cleared on every save, so start-up has to fill them all in (the PR 12 backfill).
    const noSizes = JSON.parse(fs.readFileSync(file, 'utf8'));
    noSizes.items.forEach((i) => { i.width = null; i.height = null; });
    fs.writeFileSync(file, JSON.stringify(noSizes));

    const args = [REPO, '--disable-gpu-vsync', '--lang=en-GB'];
    if (process.platform === 'linux') args.push('--no-sandbox');
    const t0 = performance.now();
    const app = await electron.launch({ args, cwd: REPO, env: { ...process.env, PANDORA_TEST_HOME: home, PANDORA_PERF: '1', TZ: 'UTC' }, timeout: 120000 });
    try {
      const page = async (name) => { for (const end = Date.now() + 60000; Date.now() < end; await new Promise((r) => setTimeout(r, 50))) { const p = app.windows().find((w) => w.url().includes(`/${name}.html`)); if (p) return p; } throw new Error('no ' + name); };
      const widget = await page('widget');
      await widget.waitForLoadState('domcontentloaded');
      out.start = ms(t0);
      // backfill: wait for every size to be on disk
      t = performance.now();
      for (const end = Date.now() + 120000; Date.now() < end; await new Promise((r) => setTimeout(r, 100))) {
        try { const d = JSON.parse(fs.readFileSync(file, 'utf8')); if (d.items.every((i) => !i.image || i.width > 0)) break; } catch {}
      }
      out.backfill = ms(t);

      t = performance.now();
      await widget.evaluate(() => window.pandora.openGallery());
      const g = await page('gallery');
      try { await g.waitForFunction(() => [...document.querySelectorAll('article img')].some((i) => i.complete && i.naturalWidth > 0), null, { timeout: 90000, polling: 16 }); }
      catch { out.open = 'over 90 s'; out.cards = await g.evaluate(() => document.querySelectorAll('article').length).catch(() => 'unknown'); return out; }
      out.open = ms(t);
      await g.waitForTimeout(1500);
      out.cards = await g.evaluate(() => document.querySelectorAll('article').length);
      const metrics = await app.evaluate(({ app }) => app.getAppMetrics());
      out.memoryMB = Math.round(metrics.reduce((s, m) => s + m.memory.workingSetSize, 0) / 1024);

      // scroll: 3 s, 80 px per frame
      const sc = await g.evaluate(() => new Promise((done) => {
        const el = document.querySelector('main'); const d = []; let last = performance.now(); const end = last + 3000;
        const step = (now) => { d.push(now - last); last = now; el.scrollTop += 80; if (el.scrollTop + el.clientHeight >= el.scrollHeight - 2) el.scrollTop = 0; if (now < end) requestAnimationFrame(step); else done(d); };
        requestAnimationFrame(step);
      }));
      out.scrollFrames = sc.length;
      out.scrollSlowPct = Math.round(100 * sc.filter((x) => x > 50).length / sc.length);
      out.scrollWorst = Math.round(Math.max(...sc));
      // wheel: 3 s of turning a mouse wheel, 12 notches a second, gliding as it does for people
      await g.evaluate(() => { document.querySelector('main').scrollTop = 0; }); await g.waitForTimeout(500);
      const wh = await g.evaluate(() => new Promise((done) => {
        const el = document.querySelector('main'); const d = []; let last = performance.now(), next = last; const end = last + 3000;
        const step = (now) => {
          d.push(now - last); last = now;
          if (now >= next) { next = now + 83; const e = new WheelEvent('wheel', { deltaY: 100, bubbles: true, cancelable: true }); Object.defineProperty(e, 'wheelDeltaY', { value: -120 }); el.firstElementChild.dispatchEvent(e); }
          if (now < end) requestAnimationFrame(step); else done({ d, moved: el.scrollTop });
        };
        requestAnimationFrame(step);
      }));
      out.wheelMoved = Math.round(wh.moved);
      out.wheelSlowPct = Math.round(100 * wh.d.filter((x) => x > 50).length / wh.d.length);
      out.wheelWorst = Math.round(Math.max(...wh.d));
      await g.waitForTimeout(1000);
      out.cardsAfterScroll = await g.evaluate(() => document.querySelectorAll('article').length);
      await g.evaluate(() => { document.querySelector('main').scrollTop = 0; });

      // search: slowest keystroke
      await g.locator('[data-pd=search]').click();
      await g.waitForTimeout(800);
      let worst = 0;
      for (const ch of 'dash') { t = performance.now(); await g.keyboard.type(ch); await frame(g); worst = Math.max(worst, ms(t)); }
      await g.waitForTimeout(600); // a debounced search shows its results here
      out.searchKey = worst;
      await g.keyboard.press('Escape'); await g.waitForTimeout(600);

      // change: rename the first save from the window, wait until the card shows it
      const first = await g.evaluate(() => document.querySelector('article [data-save]')?.getAttribute('aria-label'));
      t = performance.now();
      await g.evaluate(async () => { const l = await window.pandora.getLibrary(); await window.pandora.updateItem(l.items[0].id, { title: 'Renamed by the speed test' }); });
      await g.waitForFunction(() => !!document.querySelector('article [aria-label*="Renamed by the speed test"]'), null, { timeout: 30000, polling: 16 });
      out.change = ms(t);
      out.firstCard = first;
    } finally {
      await app.evaluate(({ app }) => { app.isQuitting = true; setTimeout(() => app.exit(0), 50); }).catch(() => {});
      await app.close().catch(() => {});
    }
  } finally {
    fs.rmSync(home, { recursive: true, force: true });
  }
  return out;
}

// Put a fresh Trash back after the purge test, so the app run has one too.
function rebuildTrash(built, home, count) {
  const fresh = buildBigLibrary(path.join(home, 'again'), { count: 1, trash: Math.round(count / 10) });
  const file = path.join(built.root, 'pandora.json');
  const d = JSON.parse(fs.readFileSync(file, 'utf8'));
  d.trash = fresh.data.trash;
  fs.writeFileSync(file, JSON.stringify(d));
  for (const t of d.trash) {
    if (t.image) fs.copyFileSync(path.join(fresh.root, 'images', t.image), path.join(built.root, 'images', t.image));
    if (t.thumb) fs.copyFileSync(path.join(fresh.root, 'images', 'thumbs', t.thumb), path.join(built.root, 'images', 'thumbs', t.thumb));
  }
  fs.rmSync(path.join(home, 'again'), { recursive: true, force: true });
}

(async () => {
  const sizes = process.argv.slice(2).map(Number).filter(Boolean);
  const runs = sizes.length ? sizes : [1000, 2900, 5000, 10000];
  const all = [];
  for (const n of runs) {
    const r = await measure(n);
    all.push(r);
    console.log(JSON.stringify(r));
  }
  if (process.env.PD_PERF_JSON) fs.writeFileSync(process.env.PD_PERF_JSON, JSON.stringify(all, null, 2));
  if (process.env.PD_PERF_BUDGET) {
    const top = all[all.length - 1];
    const over = Object.entries(BUDGETS).filter(([k, v]) => typeof top[k] !== 'number' || top[k] > v).map(([k, v]) => `${k}: ${top[k]} (limit ${v})`);
    for (const r of all) if (!(r.cards > 0) || !(r.cardsAfterScroll > 0)) over.push(`${r.saves} saves: the gallery showed no cards`);
    if (over.length) { console.error(`Over budget at ${top.saves} saves:\n  ` + over.join('\n  ')); process.exitCode = 1; }
    else console.log(`All within budget at ${top.saves} saves.`);
  }
})().catch((e) => { console.error(e); process.exitCode = 1; });

module.exports = { BUDGETS };
