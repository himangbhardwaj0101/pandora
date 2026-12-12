// Visual regression + layout check for every Pandora screen.
//
//   npm run test:visual            compare against the approved pictures
//   npm run test:visual:approve    accept what's on screen now as the new approved pictures
//   PD_SCALES=1.25 npm run test:visual   one display scale only
//
// Each state is photographed at 3 window sizes (minimum, snapped to half a
// 1920×1080 screen, full screen) × 3 display scales (100%, 125%, 150%), and
// the layout detector (test/layout/detect.js) checks the same screen for text
// or boxes that spill, clip, overlap or run off screen.
const { test, expect } = require('@playwright/test');
const path = require('path');
const fs = require('fs');
const { launch, SCALES, SIZE_NAMES } = require('./app');
const S = require('./states');

const scales = (process.env.PD_SCALES ? process.env.PD_SCALES.split(',').map(Number) : SCALES);
const only = process.env.PD_ONLY ? new RegExp(process.env.PD_ONLY) : null;
const want = (name) => !only || only.test(name);

let detect = null;
try { detect = require('../layout/detect').source; } catch { /* the detector lands with the window-size work */ }

// Device pixels, so 125%/150% rendering (half-pixel borders, blurry text) is what gets compared.
// The P logo and the Chromatic button honour reduced motion (one still frame), so nothing needs masking.
const shotOpts = () => ({ animations: 'disabled', caret: 'hide', scale: 'device', timeout: 15000 });
const calm = (page) => page.emulateMedia({ reducedMotion: 'reduce' });

async function checkLayout(page, testInfo, label) {
  if (!detect) return;
  const found = await page.evaluate(`(${detect})()`).catch((e) => [{ kind: 'error', text: String(e) }]);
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

for (const scale of scales) {
  const tag = `@${scale}x`;

  // ---- the gallery and everything that opens from it, on the messy library ----
  test.describe(`gallery ${tag}`, () => {
    let c, g;
    test.beforeAll(async () => { c = await launch({ scale }); g = await c.openGallery(); await calm(g); });
    test.afterAll(async () => { await c?.close(); });
    for (const st of S.GALLERY) for (const size of (st.sizes === 'all' ? SIZE_NAMES : ['half'])) {
      const name = `${st.name}-${size}${tag}`;
      if (!want(name)) continue;
      test(name, async ({}, testInfo) => {
        await c.resize(g, c.sizes[size]);
        await g.reload(); await g.waitForSelector('article', { timeout: 20000 }); await g.waitForTimeout(900);
        await park(g);
        await st.go(g, c);
        if (!st.keepMouse) await park(g);
        await checkLayout(g, testInfo, name);
        await expect(g).toHaveScreenshot(`${name}.png`, shotOpts(g));
      });
    }
  });

  // ---- other app starts: first-run setup, an empty box, a missing library ----
  for (const [label, fixture, states] of [['setup', { setupDone: false, tourDone: false, empty: true }, S.SETUP], ['empty', { empty: true }, S.EMPTY], ['missing', { libraryMissing: true }, S.MISSING]]) {
    test.describe(`${label} ${tag}`, () => {
        let c, g;
      test.beforeAll(async () => { c = await launch({ scale, fixture, name: label }); g = await c.page('gallery').catch(() => c.openGallery()); await g.waitForSelector('#root > *', { timeout: 20000 }); await calm(g); });
      test.afterAll(async () => { await c?.close(); });
      for (const st of states) for (const size of (st.sizes === 'all' ? SIZE_NAMES : ['half'])) {
        const name = `${st.name}-${size}${tag}`;
        if (!want(name)) continue;
        test(name, async ({}, testInfo) => {
          await c.resize(g, c.sizes[size]);
          // Finishing or skipping setup is remembered; start every setup shot from a fresh install.
          if (label === 'setup') await g.evaluate(() => window.pandora.setSetting('setupDone', false));
          await g.reload(); await g.waitForSelector('#root > *', { timeout: 20000 }); await g.waitForTimeout(900);
          await park(g);
          await st.go(g, c);
          await park(g);
          await checkLayout(g, testInfo, name);
          await expect(g).toHaveScreenshot(`${name}.png`, shotOpts(g));
        });
      }
    });
  }

  // ---- the quick-save widget (it sizes its own window) ----
  test.describe(`widget ${tag}`, () => {
    let c, w;
    test.beforeAll(async () => { c = await launch({ scale, name: 'widget' }); w = await c.page('widget'); await c.app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().forEach((x) => x.webContents.getURL().includes('widget.html') && x.show())); await calm(w); });
    test.afterAll(async () => { await c?.close(); });
    for (const st of S.WIDGET) {
      const name = `${st.name}${tag}`;
      if (!want(name)) continue;
      test(name, async ({}, testInfo) => {
        await w.reload(); await w.waitForSelector('button[aria-label="Paste into Pandora"]', { timeout: 20000 }); await w.waitForTimeout(800);
        await st.go(w, c);
        await checkLayout(w, testInfo, name);
        await expect(w).toHaveScreenshot(`${name}.png`, shotOpts(w));
      });
    }
  });
}

// ---- dropping files in to save: the drop pill in the gallery and on the P ----
// Its own app start, because every drop adds saves to the library.
for (const scale of scales) {
  const tag = `@${scale}x`;
  test.describe(`drop ${tag}`, () => {
    let c, g, w, k = 0;
    test.beforeAll(async () => { c = await launch({ scale, name: 'drop' }); g = await c.openGallery(); await calm(g); w = await c.page('widget'); await c.app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().forEach((x) => x.webContents.getURL().includes('widget.html') && x.show())); await calm(w); });
    test.afterAll(async () => { await c?.close(); });
    for (const st of S.DROP) for (const size of (st.sizes === 'all' ? SIZE_NAMES : ['half'])) {
      const name = `${st.name}-${size}${tag}`;
      if (!want(name)) continue;
      test(name, async ({}, testInfo) => {
        await c.resize(g, c.sizes[size]);
        await g.reload(); await g.waitForSelector('article', { timeout: 20000 }); await g.waitForTimeout(900);
        await park(g);
        await st.go(g, c, k++);
        await checkLayout(g, testInfo, name);
        // Drops add saves, so the grid behind depends on the states before it: run this group whole.
        await expect(g).toHaveScreenshot(`${name}.png`, shotOpts(g));
      });
    }
    for (const st of S.DROP_WIDGET) {
      const name = `${st.name}${tag}`;
      if (!want(name)) continue;
      test(name, async ({}, testInfo) => {
        await w.reload(); await w.waitForSelector('button[aria-label="Paste into Pandora"]', { timeout: 20000 }); await w.waitForTimeout(800);
        await st.go(w, c, k++);
        await checkLayout(w, testInfo, name);
        await expect(w).toHaveScreenshot(`${name}.png`, shotOpts(w));
      });
    }
  });
}

// ---- every theme, on the screens where colour matters most (half size, 125%) ----
test.describe('themes @1.25x', () => {
  if (!scales.includes(1.25)) return;
  let c, g;
  test.beforeAll(async () => { c = await launch({ scale: 1.25, name: 'themes' }); g = await c.openGallery(); await calm(g); await c.resize(g, c.sizes.half); });
  test.afterAll(async () => { await c?.close(); });
  for (const theme of S.THEMES) for (const stName of S.THEMED) {
    const st = S.GALLERY.find((s) => s.name === stName);
    const name = `theme-${theme}-${stName}@1.25x`;
    if (!want(name)) continue;
    test(name, async ({}, testInfo) => {
      await g.evaluate((t) => window.pandora.setSetting('theme', t), theme);
      await g.reload(); await g.waitForSelector('article', { timeout: 20000 }); await g.waitForTimeout(900);
      await park(g);
      await st.go(g, c);
      await park(g);
      await checkLayout(g, testInfo, name);
      await expect(g).toHaveScreenshot(`${name}.png`, shotOpts(g));
    });
  }
});

// ---- More contrast (the themes' third input), every theme ----
test.describe('contrast @1.25x', () => {
  if (!scales.includes(1.25)) return;
  let c, g;
  test.beforeAll(async () => { c = await launch({ scale: 1.25, name: 'contrast' }); g = await c.openGallery(); await calm(g); await c.resize(g, c.sizes.half); });
  test.afterAll(async () => { await c?.close(); });
  for (const theme of ['default', ...S.THEMES]) for (const stName of ['gallery', 'details']) {
    const st = S.GALLERY.find((s) => s.name === stName);
    const name = `contrast-${theme}-${stName}@1.25x`;
    if (!want(name)) continue;
    test(name, async ({}, testInfo) => {
      await g.evaluate((t) => Promise.all([window.pandora.setSetting('theme', t), window.pandora.setSetting('highContrast', true)]), theme);
      await g.reload(); await g.waitForSelector('article', { timeout: 20000 }); await g.waitForTimeout(900);
      await park(g);
      await st.go(g, c);
      await park(g);
      await checkLayout(g, testInfo, name);
      await expect(g).toHaveScreenshot(`${name}.png`, shotOpts(g));
    });
  }
});
