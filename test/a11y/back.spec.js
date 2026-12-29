// Back takes one step at a time, from wherever you are, and to the page as it was.
const { test, expect } = require('@playwright/test');
const { launch } = require('../visual/app');
const { openSave, strip, sidebar } = require('../visual/states');

test.describe('back', () => {
  let c, g;
  test.beforeAll(async () => { c = await launch({ scale: 1, name: 'a11y-back', fixture: { helper: 'mneme' } }); g = await c.openGallery(); await g.emulateMedia({ reducedMotion: 'reduce' });
    await g.evaluate(async () => { const l = await window.pandora.getLibrary(); await window.pandora.mneme.join(l.items.filter((i) => i.via?.shelf && i.kind !== 'note').slice(0, 3).map((i) => i.id)); }); });
  test.afterAll(async () => { await c?.close(); });
  const wait = (ms = 500) => g.waitForTimeout(ms);
  const press = async (n) => { await g.evaluate((button) => window.dispatchEvent(new MouseEvent('mouseup', { button, cancelable: true })), n); await wait(); };
  const back = () => press(3), forward = () => press(4);
  const at = () => g.evaluate(() => ({ title: document.querySelector('main h1, main h2')?.textContent, cards: document.querySelectorAll('main [data-grid-cell]').length, open: [...document.querySelectorAll('nav[aria-label="You are here"] [aria-current=page]')].pop()?.textContent, chips: [...document.querySelectorAll('main button[aria-label^="Remove"]')].map((b) => b.ariaLabel), top: Math.round(document.querySelector('main').scrollTop) }));

  test('out of a batch on the Shelf page: the whole Shelf page, then where you were', async () => {
    const first = await at(); await strip(g, 'Shelf'); await g.locator('main').getByRole('button', { name: 'All', exact: true }).click(); await wait(); const page = await at(); expect(page.title).toBe('Shelf');
    for (const out of [back, () => g.keyboard.press('Escape'), () => g.getByRole('navigation', { name: 'You are here' }).getByRole('button', { name: 'Shelf' }).last().click()]) {
      await g.locator('main .pd-batch').first().click(); await wait(700); const inside = await at(); expect(inside.cards).toBeLessThan(page.cards); expect(inside.open).toBe('Kept together');
      await out(); await wait(700); expect(await at()).toEqual(page);
    }
    await g.locator('main .pd-batch').first().click(); await wait(700); await g.locator('main [data-grid-cell]').first().click(); await wait(700);
    await back(); expect((await at()).open).toBe('Kept together'); // the save
    await back(); expect(await at()).toEqual(page); // the batch
    await back(); expect((await at()).title).toBe('Shelf'); await back(); expect(await at()).toEqual(first);
    await forward(); await forward(); expect(await at()).toEqual(page); await forward(); expect((await at()).open).toBe('Kept together'); await back(); await back();
  });

  test('labels, collections, filters, scrolling and an open save are each one step', async () => {
    await strip(g, 'Gallery'); await sidebar(g, /^Everything/); await wait(); // the test before ends on the Shelf page, which can be too short to scroll
    const first = await at(); await sidebar(g, /^Screenshots/); await wait(); const shots = await at(); expect(shots.title).toBe('Screenshots');
    await sidebar(g, /^Navigation/); await wait(); const coll = await at(); expect(coll).not.toEqual(shots);
    await back(); expect(await at()).toEqual(shots); await back(); expect(await at()).toEqual(first);
    // the list may still be growing right after a page change
    await expect.poll(async () => { await g.locator('main').evaluate((m) => { (m.scrollHeight > m.clientHeight ? m : [...m.querySelectorAll('*')].find((e) => e.scrollHeight > e.clientHeight + 300 && /auto|scroll/.test(getComputedStyle(e).overflowY)) || m).scrollTop = 700; }); return (await at()).top; }).toBeGreaterThan(300); await wait(); const low = await at(); expect(low.top).toBeGreaterThan(300);
    await sidebar(g, /^Navigation/); await wait(); await back(); await wait(); expect(Math.abs((await at()).top - low.top)).toBeLessThan(3);
    await sidebar(g, /^Screenshots/); await sidebar(g, /^Screenshots/); await wait(); await back(); await wait(); expect((await at()).title).toBe(first.title); // the same page twice is no step
    // a label pressed in an open save: back is that save again, then the page under it
    await g.evaluate(() => { document.querySelector('main').scrollTop = 0; }); await wait(); await g.locator('main [data-grid-cell]').first().click(); await wait(800); const save = (await at()).open;
    await sidebar(g, /^Navigation/); await wait(700); await back(); await wait(700); expect((await at()).open).toBe(save); await back(); expect((await at()).title).toBe(first.title); expect((await at()).open).not.toBe(save);
  });

  test('one press that Windows reports twice is one step', async () => {
    await strip(g, 'Shelf'); await g.locator('main').getByRole('button', { name: 'All', exact: true }).click(); await wait(); await g.locator('main .pd-batch').first().click(); await wait(700);
    await c.app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().find((w) => /gallery/.test(w.webContents.getURL())).emit('app-command', {}, 'browser-backward')); await press(3);
    expect((await at()).title).toBe('Shelf');
  });

  test('a video plays on in the small player, without a stop, and back in its save', async () => {
    const mini = g.getByRole('region', { name: 'Playing now' });
    await strip(g, 'Gallery'); await wait(); await openSave(g, 'Checkout flow, screen recording'); await wait(400); expect(await mini.count()).toBe(0);
    await g.evaluate(() => { const v = document.querySelector('video'); v.loop = true; window.film = v; window.stops = 0; v.addEventListener('pause', () => { window.stops++; }); return v.play(); });
    const same = () => g.evaluate(() => [document.querySelector('video') === window.film, window.film.paused, window.stops]);
    await back(); await expect(mini).toBeVisible(); expect(await same()).toEqual([true, false, 0]);
    await strip(g, 'Notes'); await wait(); await expect(mini).toBeVisible(); expect(await same()).toEqual([true, false, 0]);
    await mini.getByRole('button', { name: /^Open/ }).first().click(); await wait(); await expect(mini).toHaveCount(0); expect(await same()).toEqual([true, false, 0]);
    await back(); await mini.getByRole('button', { name: 'Stop and close' }).click(); await expect(mini).toHaveCount(0); expect(await g.locator('video').count()).toBe(0);
  });
});
