// Rows of small pictures never cover each other, however many there are and however short the window is.
const { test, expect } = require('@playwright/test');
const { launch } = require('../visual/app');
const { strip } = require('../visual/states');

test.describe('thumbnails', () => {
  let c, g;
  test.beforeAll(async () => { c = await launch({ scale: 1, name: 'a11y-thumbs' }); g = await c.openGallery(); });
  test.afterAll(async () => { await c?.close(); });
  /** The grid filled up to `n` tiles with copies of its own: how many are there, how many rows, and which ones touch. */
  const look = (sel, n = 0) => g.evaluate(([sel, n]) => {
    const el = document.querySelector(sel), had = [...el.children], added = [], hid = n ? had.slice(n) : [];
    hid.forEach((x) => { x.style.display = 'none'; });
    while (el.children.length < n) { const x = had[added.length % had.length].cloneNode(true); el.append(x); added.push(x); }
    const r = [...el.children].filter((x) => !hid.includes(x)).map((x) => { const b = x.getBoundingClientRect(), i = x.querySelector('img')?.getBoundingClientRect(); return { l: b.left, r: b.right, t: b.top, b: Math.max(b.bottom, x.matches('[role=radio]') || !i ? 0 : i.bottom) }; });
    const touch = r.flatMap((a, i) => r.slice(i + 1).filter((b) => a.l < b.r - 1 && b.l < a.r - 1 && a.t < b.b - 1 && b.t < a.b - 1)).length;
    const out = { tiles: r.length, rows: new Set(r.map((a) => Math.round(a.t))).size, touch, least: Math.round(Math.min(...r.map((a) => a.b - a.t))) };
    added.forEach((x) => x.remove()); hid.forEach((x) => { x.style.display = ''; }); return out;
  }, [sel, n]);
  const covers = '[role=radiogroup][aria-labelledby=c-cover]';

  test('a collection’s cover: few saves, many saves and the gradients', async () => {
    await strip(g, 'Collections'); await g.getByRole('button', { name: /^New collection/ }).first().click(); await g.waitForTimeout(700);
    const grad = await look(covers); expect(grad.touch).toBe(0); expect((await look(covers, 40)).touch).toBe(0);
    await g.getByRole('button', { name: 'Your saves' }).click(); await g.waitForTimeout(400);
    for (const n of [1, 5, 14, 24, 60]) { const s = await look(covers, n); console.log('saves', JSON.stringify(s)); expect(s.touch).toBe(0); expect(s.least).toBeGreaterThan(40); }
    await g.keyboard.press('Escape');
  });

  test('the starter templates in a short window', async () => {
    await c.app.evaluate(({ BrowserWindow }) => { const w = BrowserWindow.getAllWindows().find((x) => /gallery/.test(x.webContents.getURL())); w.setSize(760, 480); }); await g.waitForTimeout(600);
    await g.locator('main [data-fold=card]').filter({ hasText: /template/i }).first().click(); await g.waitForTimeout(700);
    const s = await look('[role=dialog] .pd-thin.grid', 18); console.log('templates', JSON.stringify(s)); expect(s.touch).toBe(0);
  });
});
