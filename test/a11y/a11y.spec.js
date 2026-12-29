// Every screen the visual suite photographs, checked with axe-core for WCAG 2.1
// AA problems: missing names, wrong roles, low contrast, broken ARIA.
// Each look (theme, dark or light) is checked on the screens where colour matters most.
//
//   npm run test:a11y               fail on any problem
//   PD_A11Y_REPORT=1 npm run test:a11y   also write a11y-report.json
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const { launch } = require('../visual/app');
const S = require('../visual/states');
const { GROUPS, eachState, want, calm } = require('../visual/groups');
const { runAxe } = require('./axe');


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

for (const group of GROUPS) {
  const shots = group.states.map((st) => ({ st, size: 'half', name: st.name })).filter((x) => want(x.name));
  eachState(group.name, group, { shots }, check);
}

// Contrast in every look: Pithos (default), Hephaestus (magma), Elpis (jade), Aphrodite (pink), each dark and light.
for (const look of S.LOOKS) for (const group of GROUPS) {
  if (look.name === 'default-dark') continue; // everything above
  const shots = group.states.filter((st) => S.THEMED.includes(st.name)).map((st) => ({ st, size: 'half', name: `look-${look.name}-${st.name}` })).filter((x) => want(x.name));
  eachState(`look ${look.name}, ${group.name}`, group, { fixture: { theme: look.theme, mode: look.mode }, shots }, check);
}

// Bigger text: Ctrl+Plus up to 200% on a full-screen window. Nothing may spill,
// clip or overlap (the same layout check the visual suite runs).
test.describe('text at 200%', () => {
  let detect = null;
  try { detect = require('../layout/detect').source; } catch { /* no layout check */ }
  let c, g;
  test.beforeAll(async () => { c = await launch({ scale: 1, name: 'a11y-zoom' }); g = await c.openGallery(); await calm(g); await c.resize(g, c.sizes.full); });
  test.afterAll(async () => { await c?.close(); });
  for (const stName of ['gallery', 'details', 'collections', 'trash', 'settings-look', 'settings-about-available', 'search-query', 'card-menu', 'filters']) {
    if (!want(`zoom-200-${stName}`)) continue;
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
