// Every screen the visual suite photographs, checked with axe-core for WCAG 2.1
// AA problems: missing names, wrong roles, low contrast, broken ARIA.
// Each theme is checked on the screens where colour matters most.
//
//   npm run test:a11y               fail on any problem
//   PD_A11Y_REPORT=1 npm run test:a11y   also write a11y-report.json
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const { launch } = require('../visual/app');
const S = require('../visual/states');
const { runAxe } = require('./axe');

const only = process.env.PD_ONLY ? new RegExp(process.env.PD_ONLY) : null;
const want = (n) => !only || only.test(n);
const calm = (p) => p.emulateMedia({ reducedMotion: 'reduce' });

// With "Show animations" off in Windows (prefers-reduced-motion), nothing should keep moving
// except a loading spinner, which is how Pandora says it's still working.
async function stillMoving(page) {
  return page.evaluate(() => document.getAnimations().filter((a) => {
    if (a.playState !== 'running') return false;
    const t = a.effect?.getComputedTiming?.() || {};
    if (!(t.iterations === Infinity || (Number(t.duration) || 0) > 60)) return false;
    const el = a.effect?.target;
    return !(el && el.closest && el.closest('[data-slot="spinner"],[role="status"],.pd-key-spin,.animate-spin,[aria-busy="true"]'));
  }).map((a) => `${a.animationName || a.constructor.name} on ${a.effect?.target?.tagName?.toLowerCase()}.${String(a.effect?.target?.className?.baseVal ?? a.effect?.target?.className ?? '').split(' ').slice(0, 4).join('.')}`));
}

async function check(page, name) {
  await page.waitForTimeout(400);
  expect.soft(await stillMoving(page), `still animating with reduced motion on ${name}`).toEqual([]);
  const v = await runAxe(page);
  if (process.env.PD_A11Y_REPORT) { const f = 'a11y-report.json'; const r = fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : {}; r[name] = v; fs.writeFileSync(f, JSON.stringify(r, null, 2)); }
  const lines = v.map((x) => `${x.id} (${x.count}): ${x.help}\n${x.nodes.map((n) => `    ${n.target}  ${n.why || ''}`).join('\n')}`);
  expect.soft(lines, `accessibility problems on ${name}`).toEqual([]);
}

test.describe('gallery', () => {
  let c, g;
  test.beforeAll(async () => { c = await launch({ scale: 1, name: 'a11y' }); g = await c.openGallery(); await calm(g); await c.resize(g, c.sizes.half); });
  test.afterAll(async () => { await c?.close(); });
  for (const st of S.GALLERY) {
    if (!want(st.name)) continue;
    test(st.name, async () => {
      await g.reload(); await g.waitForSelector('article', { timeout: 20000 }); await g.waitForTimeout(700);
      await st.go(g, c);
      await check(g, st.name);
    });
  }
});

for (const [label, fixture, states] of [['setup', { setupDone: false, tourDone: false, empty: true }, S.SETUP], ['empty', { empty: true }, S.EMPTY], ['missing', { libraryMissing: true }, S.MISSING]]) {
  test.describe(label, () => {
    let c, g;
    test.beforeAll(async () => { c = await launch({ scale: 1, fixture, name: `a11y-${label}` }); g = await c.page('gallery').catch(() => c.openGallery()); await g.waitForSelector('#root > *', { timeout: 20000 }); await calm(g); await c.resize(g, c.sizes.half); });
    test.afterAll(async () => { await c?.close(); });
    for (const st of states) {
      if (!want(st.name)) continue;
      test(st.name, async () => {
        if (label === 'setup') await g.evaluate(() => window.pandora.setSetting('setupDone', false));
        await g.reload(); await g.waitForSelector('#root > *', { timeout: 20000 }); await g.waitForTimeout(700);
        await st.go(g, c);
        await check(g, st.name);
      });
    }
  });
}

test.describe('widget', () => {
  let c, w;
  test.beforeAll(async () => { c = await launch({ scale: 1, name: 'a11y-widget' }); w = await c.page('widget'); await c.app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().forEach((x) => x.webContents.getURL().includes('widget.html') && x.show())); await calm(w); });
  test.afterAll(async () => { await c?.close(); });
  for (const st of S.WIDGET) {
    if (!want(st.name)) continue;
    test(st.name, async () => {
      await w.reload(); await w.waitForSelector('button[aria-label="Paste into Pandora"]', { timeout: 20000 }); await w.waitForTimeout(600);
      await st.go(w, c);
      await check(w, st.name);
    });
  }
});

// Contrast in every Greek theme: Pithos (default), Hephaestus (magma), Elpis (jade), Aphrodite (pink).
test.describe('themes', () => {
  let c, g;
  test.beforeAll(async () => { c = await launch({ scale: 1, name: 'a11y-themes' }); g = await c.openGallery(); await calm(g); await c.resize(g, c.sizes.half); });
  test.afterAll(async () => { await c?.close(); });
  for (const theme of S.THEMES) for (const stName of S.THEMED) {
    const name = `theme-${theme}-${stName}`;
    if (!want(name)) continue;
    test(name, async () => {
      await g.evaluate((t) => window.pandora.setSetting('theme', t), theme);
      await g.reload(); await g.waitForSelector('article', { timeout: 20000 }); await g.waitForTimeout(700);
      await S.GALLERY.find((s) => s.name === stName).go(g, c);
      await check(g, name);
    });
  }
});

// Bigger text: Ctrl+Plus up to 200% on a full-screen window. Nothing may spill,
// clip or overlap (the same layout check the visual suite runs).
test.describe('text at 200%', () => {
  let detect = null;
  try { detect = require('../layout/detect').source; } catch { /* no layout check */ }
  let c, g;
  test.beforeAll(async () => { c = await launch({ scale: 1, name: 'a11y-zoom' }); g = await c.openGallery(); await calm(g); await c.resize(g, c.sizes.full); });
  test.afterAll(async () => { await c?.close(); });
  for (const stName of ['gallery', 'details', 'collections', 'trash', 'settings-look', 'settings-about-available', 'search-query', 'card-menu', 'filters']) {
    test(`zoom-200-${stName}`, async () => {
      test.skip(!detect, 'layout check not present');
      await g.reload(); await g.waitForSelector('article', { timeout: 20000 });
      await c.app.evaluate(({ BrowserWindow }, url) => BrowserWindow.getAllWindows().find((w) => w.webContents.getURL() === url).webContents.setZoomFactor(2), g.url());
      await g.waitForTimeout(800);
      expect(await g.evaluate(() => innerWidth)).toBeLessThan(1000); // really at 200%
      await S.GALLERY.find((s) => s.name === stName).go(g, c);
      const found = await g.evaluate(`(${detect})()`);
      expect.soft(found.filter((f) => f.kind !== 'truncated'), `layout problems at 200% on ${stName}`).toEqual([]);
    });
  }
});
