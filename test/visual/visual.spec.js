// Visual regression + layout check for every Pandora screen.
//
//   npm run test:visual            compare against the approved pictures
//   npm run test:visual:approve    accept what's on screen now as the new approved pictures
//   PD_SCALES=1.25 npm run test:visual   one display scale only
//   PD_ONLY="^shelf-.*@1x$"        only the pictures whose name matches
//   PD_LOOKS=all                   every state in all 8 looks (4 themes, dark and light), not only the ones in THEMED
//   PD_LOOKS=none                  no looks at all, only dark Pithos
//   PD_PART=2/4                    every fourth picture, so four can run side by side (give each its own display and TMPDIR)
//
// Each state is photographed at 3 window sizes (minimum, snapped to half a
// 1920×1080 screen, full screen) × 3 display scales (100%, 125%, 150%), and
// the layout detector (test/layout/detect.js) checks the same screen for text
// or boxes that spill, clip, overlap or run off screen. The looks are
// photographed once each, at the middle size and 100%.
//
// The states themselves are in states.js. Every one starts from the same
// library: after a state that changes it (`dirty`), Pandora is started afresh.
const { test, expect } = require('@playwright/test');
const { launch, SCALES, SIZE_NAMES } = require('./app');
const S = require('./states');
const { source: detect } = require('../layout/detect');

const scales = (process.env.PD_SCALES ? process.env.PD_SCALES.split(',').map(Number) : SCALES);
const only = process.env.PD_ONLY ? new RegExp(process.env.PD_ONLY) : null;
const [part, parts] = (process.env.PD_PART || '1/1').split('/').map(Number);
let turn = 0;
const want = (name) => (!only || only.test(name)) && turn++ % parts === part - 1;

// Device pixels, so 125%/150% rendering (half-pixel borders, blurry text) is what gets compared.
// The P logo and the Metal button honour reduced motion (one still frame), so nothing needs masking.
const shotOpts = { animations: 'disabled', caret: 'hide', scale: 'device', timeout: 15000 };
const calm = (page) => page.emulateMedia({ reducedMotion: 'reduce' });

async function checkLayout(page, testInfo, label) {
  const look = () => page.evaluate(`(${detect})()`).catch((e) => [{ kind: 'error', text: String(e) }]);
  let found = await look();
  if (found.some((f) => f.kind !== 'truncated')) { await page.waitForTimeout(700); found = await look(); } // a popup may still be finding its place
  const bad = found.filter((f) => f.kind !== 'truncated');
  const warn = found.filter((f) => f.kind === 'truncated');
  if (warn.length) testInfo.annotations.push({ type: 'truncated', description: `${label}: ${warn.map((w) => `${w.where} "${w.text}"`).join('; ')}` });
  if (found.length) await testInfo.attach(`layout-${label}.json`, { body: JSON.stringify(found, null, 2), contentType: 'application/json' });
  expect.soft(bad, `layout problems on ${label}`).toEqual([]);
}

async function park(page) { // keep the pointer off anything with a hover state
  const w = await page.evaluate(() => innerWidth);
  await page.mouse.move(w - 6, 140);
}

// How each window is started, and brought back to its beginning before a state.
const show = (c, name) => c.app.evaluate(({ BrowserWindow }, n) => BrowserWindow.getAllWindows().forEach((x) => x.webContents.getURL().includes(`/${n}.html`) && x.show()), name);
const gallery = {
  start: async (c) => { const g = await c.openGallery(); await calm(g); return g; },
  ready: async (g) => { await g.evaluate(() => localStorage.clear()); await g.reload(); await g.waitForSelector('article', { timeout: 20000 }); await g.waitForTimeout(900); await park(g); },
};
const first = { // a new install, an empty box or a missing library: the Gallery opens by itself, or is asked to
  start: async (c) => { const g = await c.page('gallery').catch(() => c.openGallery()); await g.waitForSelector('#root > *', { timeout: 20000 }); await calm(g); return g; },
  ready: async (g, group) => {
    // Finishing or skipping setup is remembered; start every setup shot from a fresh install.
    if (group.name === 'setup') await g.evaluate(() => Promise.all([window.pandora.setSetting('setupDone', false), window.pandora.setSetting('helper', 'pyxis')]));
    await g.reload(); await g.waitForSelector('#root > *', { timeout: 20000 }); await g.waitForTimeout(900); await park(g);
  },
};
const bubble = {
  start: async (c) => { const w = await c.page('widget'); await show(c, 'widget'); await calm(w); return w; },
  ready: async (w) => { await w.reload(); await w.waitForSelector('button[aria-label="Paste into Pandora"]', { timeout: 20000 }); await w.waitForTimeout(800); },
};
// The Shelf's window is see-through. A plain backdrop stands in for the desktop, so its edges and glow can be judged.
const shelf = {
  start: async (c) => { await c.cursor(5, 900); const w = await c.page('mneme'); await show(c, 'mneme'); await calm(w); return w; },
  ready: async (w, _group, c) => {
    await c.cursor(5, 900); await w.reload(); await S.shelfIs(w, 'bar');
    await w.addStyleTag({ content: 'html{background:linear-gradient(160deg,#9fb4c7,#5b6b7f) fixed!important}' }); await w.waitForTimeout(900);
  },
};
const GROUPS = [
  { name: 'gallery', on: gallery, states: S.GALLERY, resize: true },
  { name: 'gallery-shelf', on: gallery, states: S.GALLERY_SHELF, resize: true, fixture: { helper: 'mneme' } },
  { name: 'gallery-none', on: gallery, states: S.GALLERY_NONE, resize: true, fixture: { helper: 'none' } },
  { name: 'setup', on: first, states: S.SETUP, resize: true, fixture: { setupDone: false, tourDone: false, empty: true } },
  { name: 'empty', on: first, states: S.EMPTY, resize: true, fixture: { empty: true } },
  { name: 'missing', on: first, states: S.MISSING, resize: true, fixture: { libraryMissing: true } },
  { name: 'widget', on: bubble, states: [...S.WIDGET, ...S.DROP_WIDGET] }, // it sizes its own window
  { name: 'shelf', on: shelf, states: S.SHELF, fixture: { helper: 'mneme' } },
  { name: 'shelf-empty', on: shelf, states: S.SHELF_EMPTY, fixture: { helper: 'mneme', empty: true } },
  { name: 'drop', on: gallery, states: S.DROP, resize: true },
];

// One start of Pandora, kept for all the pictures of a group.
function photograph(title, group, scale, fixture, shots) {
  if (!shots.length) return;
  test.describe(title, () => {
    let c = null, page = null;
    const stop = async () => { const was = c; c = null; await was?.close(); };
    test.afterAll(stop);
    for (const { st, size, name } of shots) {
      test(name, async ({}, testInfo) => {
        if (!c) { c = await launch({ scale, fixture: { ...group.fixture, ...fixture }, name: group.name }); page = await group.on.start(c); }
        try {
          if (group.resize) await c.resize(page, c.sizes[size]);
          await group.on.ready(page, group, c);
          await st.go(page, c);
          if (group.resize && !st.keepMouse) await park(page);
          await checkLayout(page, testInfo, name);
          await expect(page).toHaveScreenshot(`${name}.png`, shotOpts);
        } finally { if (st.dirty) await stop(); }
      });
    }
  });
}

for (const scale of scales) {
  const tag = `@${scale}x`;
  for (const group of GROUPS) {
    const shots = group.states.flatMap((st) => (!group.resize ? [null] : st.sizes === 'all' ? SIZE_NAMES : [st.sizes || 'half'])
      .map((size) => ({ st, size, name: `${st.name}${size ? `-${size}` : ''}${tag}` }))).filter((x) => want(x.name));
    photograph(`${group.name} ${tag}`, group, scale, {}, shots);
  }
}

// ---- every look: the four themes, dark and light ----
const every = process.env.PD_LOOKS === 'all';
if (scales.includes(1) && process.env.PD_LOOKS !== 'none') for (const look of S.LOOKS) {
  if (look.name === 'default-dark') continue; // everything above
  for (const group of GROUPS) {
    const shots = group.states.filter((st) => every || S.THEMED.includes(st.name)).map((st) => ({ st, size: 'half', name: `look-${look.name}-${st.name}@1x` })).filter((x) => want(x.name));
    photograph(`look ${look.name}, ${group.name}`, group, 1, { theme: look.theme, mode: look.mode }, shots);
  }
}

// ---- More contrast (the themes' third input), every look ----
if (scales.includes(1) && process.env.PD_LOOKS !== 'none') for (const look of S.LOOKS) {
  const shots = S.GALLERY.filter((st) => ['gallery', 'details'].includes(st.name)).map((st) => ({ st, size: 'half', name: `contrast-${look.name}-${st.name}@1x` })).filter((x) => want(x.name));
  photograph(`contrast ${look.name}`, GROUPS[0], 1, { theme: look.theme, mode: look.mode, settings: { highContrast: true } }, shots);
}
