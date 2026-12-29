// Highlights over several lines, and two colours side by side, never lie over each other: they're see-through, so it would show as a darker band.
const { test, expect } = require('@playwright/test');
const { launch } = require('../visual/app');
const { SHELF, strip } = require('../visual/states');

const LINE = 'for section five put ==more effort, but in section three we should be covering quite a few more lines than one so it wraps=={orange} ==almost all the main features of it, and then some=={yellow} and the rest';
const TEXT = `${LINE}\n\n## ==A large heading that is long enough to need a second line of its own== {large}\n\n> ==A quote that goes on and on, with a highlight over all of it, so it takes more than a line or two== here\n\n- ==A row of a list that is so long that it has to go on below itself, in the same highlight==\n- two`;

test.describe('marker', () => {
  let c, g;
  test.beforeAll(async () => { c = await launch({ scale: 1, name: 'a11y-marker', fixture: { helper: 'mneme' } }); g = await c.openGallery(); await c.resize(g, { width: 900, height: 760 }); });
  test.afterAll(async () => { await c?.close(); });
  /** Marks whose lines lie over each other, and how many lines were looked at. */
  const over = (p, within) => p.evaluate((within) => {
    const r = [...document.querySelectorAll(`${within} .pd-mark`)].filter((e) => e.offsetWidth || e.getClientRects().length).flatMap((e) => [...e.getClientRects()].filter((x) => x.width > 1).map((x) => { const cs = getComputedStyle(e), less = cs.backgroundImage.includes('gradient') ? Math.max(0, x.height - (parseFloat(cs.lineHeight) - 2)) / 2 : 0; return { in: e.parentElement, left: x.left, right: x.right, top: x.top + less, bottom: x.bottom - less }; })), bad = []; // in one piece: a cut-off piece goes on, unseen, behind the next
    r.forEach((a, i) => r.forEach((b, j) => { if (j > i && a.in === b.in && a.left < b.right - .5 && b.left < a.right - .5 && a.top < b.bottom - .1 && b.top < a.bottom - .1) bad.push(`${a.top.toFixed(1)} to ${a.bottom.toFixed(1)}, ${b.top.toFixed(1)} to ${b.bottom.toFixed(1)}`); }));
    return { lines: r.length, bad: bad.slice(0, 6), shadow: [...document.querySelectorAll(`${within} .pd-mark`)].some((e) => getComputedStyle(e).boxShadow !== 'none') };
  }, within);
  const clean = async (p, within, least = 3) => { const o = await over(p, within); expect(o.lines, within).toBeGreaterThanOrEqual(least); expect(o.bad, within).toEqual([]); expect(o.shadow).toBe(false); };
  const shot = async (p, name) => { if (process.env.PD_SHOT) await p.screenshot({ path: `${process.env.PD_SHOT}-${name}.png` }); };

  test('on a card, in the open note at every size, and in the Shelf', async () => {
    const id = await g.evaluate(async (text) => { const i = (await window.pandora.getLibrary()).items.find((x) => x.title === 'Prompt for hero illustrations'); await window.pandora.updateItem(i.id, { text }); return i.id; }, TEXT);
    await strip(g, 'Notes'); await g.waitForTimeout(900);
    await clean(g, `main article:has([data-save="${id}"])`, 4); await shot(g, 'card');
    await g.locator(`main [data-save="${id}"]`).click(); await g.waitForTimeout(1200);
    for (const s of ['s', '', 'l']) { await g.evaluate((s) => { if (s) document.documentElement.dataset.noteSize = s; else delete document.documentElement.dataset.noteSize; }, s); await g.waitForTimeout(300); await clean(g, '.pd-note', 5); }
    await g.evaluate(() => { delete document.documentElement.dataset.noteSize; }); await shot(g, 'read');
    await g.locator('.pd-note [data-read]').first().click({ position: { x: 10, y: 10 } }); await g.waitForTimeout(400); await clean(g, '.pd-note', 5); await shot(g, 'write');
    await g.emulateMedia({ colorScheme: 'light' }); await g.evaluate(() => { document.documentElement.dataset.mode = 'light'; }); await g.waitForTimeout(400); await shot(g, 'light');
    const w = await c.page('mneme'); for (const name of ['shelf-open', 'shelf-look-text']) { await SHELF.find((s) => s.name === name).go(w, c); await shot(w, name); await clean(w, 'body', 3); }
  });
});
