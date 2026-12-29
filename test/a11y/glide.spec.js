// A mouse wheel glides up and down in the main window; a touchpad and reduced motion are left as they are.
const { test, expect } = require('@playwright/test');
const { launch } = require('../visual/app');
const { strip, sidebar } = require('../visual/states');

test.describe('glide', () => {
  let c, g;
  test.beforeAll(async () => { c = await launch({ scale: 1, name: 'a11y-glide' }); g = await c.openGallery(); await g.emulateMedia({ reducedMotion: 'no-preference' }); });
  test.afterAll(async () => { await c?.close(); });
  /** One notch of a wheel (or a touchpad's small step) on an element, and where it stood on every frame after. */
  const turn = (sel, by, notch = true, times = 1) => g.evaluate(async ([sel, by, notch, times]) => {
    const el = document.querySelector(sel), from = el.scrollTop, seen = []; let taken = 0;
    for (let i = 0; i < times; i++) { const e = new WheelEvent('wheel', { deltaY: by, bubbles: true, cancelable: true }); Object.defineProperty(e, 'wheelDeltaY', { value: notch ? (by > 0 ? -120 : 120) : -by * 3 }); el.firstElementChild.dispatchEvent(e); if (e.defaultPrevented) taken++; }
    for (let i = 0; i < 60; i++) { await new Promise(requestAnimationFrame); seen.push(Math.round(el.scrollTop - from)); }
    return { taken, seen, end: seen.at(-1), steps: new Set(seen).size };
  }, [sel, by, notch, times]);

  test('the Gallery glides, adds up quick turns and stops when taken hold of', async () => {
    await strip(g, 'Gallery'); await sidebar(g, /^Everything/); await g.waitForTimeout(600);
    const one = await turn('main', 100); expect(one.taken).toBe(1); expect(one.end).toBe(100); expect(one.steps).toBeGreaterThan(5);
    expect(one.seen).toEqual([...one.seen].sort((a, b) => a - b)); // never back on itself
    const back = await turn('main', -100); expect(back.end).toBe(-100);
    const three = await turn('main', 100, true, 3); expect(three.end).toBe(300);
    await g.evaluate(() => { document.querySelector('main').scrollTop = 0; });
    const pad = await turn('main', 8, false); expect(pad.taken).toBe(0); expect(pad.end).toBe(0); // left to Chromium
    await g.emulateMedia({ reducedMotion: 'reduce' }); expect((await turn('main', 100)).taken).toBe(0); await g.emulateMedia({ reducedMotion: 'no-preference' });
  });

  test('a real wheel moves the page once, not twice', async () => {
    await g.evaluate(() => { document.querySelector('main').scrollTop = 0; });
    const b = await g.locator('main').boundingBox(); await g.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await g.mouse.wheel(0, 120); await g.waitForTimeout(900);
    expect(await g.evaluate(() => Math.round(document.querySelector('main').scrollTop))).toBe(120);
  });
});
