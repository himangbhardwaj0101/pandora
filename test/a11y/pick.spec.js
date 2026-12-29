// Labels and collections picked with a real mouse, everywhere they can be picked, and written to the library.
const { test, expect } = require('@playwright/test');
const { launch } = require('../visual/app');
const { strip, sidebar, settingsPage, showSide } = require('../visual/states');

test.describe('pick', () => {
  let c, g, id;
  test.beforeAll(async () => { c = await launch({ scale: 1, name: 'a11y-pick', fixture: { helper: 'mneme' } }); g = await c.openGallery(); });
  test.afterAll(async () => { await c?.close(); });
  const wait = (ms = 450) => g.waitForTimeout(ms);
  const has = (one = id) => g.evaluate(async (one) => { const i = (await window.pandora.getLibrary()).items.find((x) => x.id === one); return { c: i.collections, t: i.tags || [] }; }, one);
  /** Point, press, let go, as a hand does it. */
  const press = async (loc, dx = 0.5) => { await loc.scrollIntoViewIfNeeded(); const b = await loc.boundingBox(); await g.mouse.move(b.x + b.width * dx, b.y + b.height / 2, { steps: 4 }); await g.waitForTimeout(120); await g.mouse.down(); await g.waitForTimeout(60); await g.mouse.up(); await wait(); };
  const menu = () => g.locator('[role=listbox][aria-multiselectable]');
  /** A row that isn't ticked: its place, and its name. */
  const row = async (skip = 0) => { const r = menu().locator('[role=option][aria-selected=false]').filter({ hasNot: g.locator('[data-unfold]') }).nth(skip); return [r, await r.evaluate((e) => [...e.querySelectorAll('span')].map((x) => x.childNodes.length === 1 && x.firstChild.nodeType === 3 ? x.textContent : '').find((t) => t && !/^\d|^, /.test(t)))]; };
  const card = () => g.locator(`main article:has([data-save="${id}"])`);

  test('in Details: a name, its box, a folder’s arrow and a new one', async () => {
    await strip(g, 'Gallery'); await sidebar(g, /^Screenshots/); id = await g.locator('main article [data-save]').first().getAttribute('data-save');
    await g.locator(`main [data-save="${id}"]`).click(); await wait(800);
    const side = g.getByRole('button', { name: /^(Expand|Collapse) details$/ }); if (await side.getAttribute('aria-expanded') !== 'true') { await side.click(); await wait(800); } // folded at first in a small window
    for (const [kind, key] of [['label', 't'], ['collection', 'c']]) {
      const open = () => press(g.getByRole('button', { name: new RegExp(`^Add ${kind}`) }).last());
      await open(); let [r, name] = await row(); await press(r);
      expect((await has())[key], `${kind} by its name`).toContain(name); await expect(menu()).toHaveCount(0);
      await open(); [r, name] = await row(1); await press(r, 0.05);
      expect((await has())[key], `${kind} by its box`).toContain(name); await expect(menu()).toHaveCount(1); // stays for more
      await press(menu().locator('[role=option][aria-selected=true]').filter({ hasText: name }).first(), 0.05); expect((await has())[key], `${kind} off again`).not.toContain(name);
      await g.keyboard.type(`fresh ${kind}`); await wait(); await press(menu().getByText(/^Create new/).last());
      expect((await has())[key], `a new ${kind}`).toContain(`fresh ${kind}`);
    }
    await press(g.getByRole('button', { name: /^Add collection/ }).last()); const n = await menu().locator('[role=option]').count(), was = await has();
    await press(menu().locator('[data-unfold]').first()); expect(await menu().locator('[role=option]').count()).not.toBe(n); expect(await has()).toEqual(was); // only opens it
    for (let n = 0; n < 4 && !(await g.locator(`main [data-save="${id}"]`).isVisible()); n++) { await g.keyboard.press('Escape'); await wait(800); } // the menu, Details when they lie over the page, the save
  });

  test('on a card and in its right-click menu', async () => {
    await g.locator(`main [data-save="${id}"]`).hover(); await wait(); await press(card().locator('[data-picker]'));
    let [r, name] = await row(); await press(r); expect((await has()).c).toContain(name);
    await g.mouse.move(5, 5); await g.locator(`main [data-save="${id}"]`).click({ button: 'right' }); await wait();
    await g.getByRole('menuitem', { name: 'Move to' }).hover(); await wait(); const off = g.locator('[role=menuitemcheckbox][aria-checked=false]').first(); const before = (await has()).c.length;
    await press(off); expect((await has()).c.length).toBe(before + 1); await g.keyboard.press('Escape'); await wait();
    await g.locator(`main [data-save="${id}"]`).click({ button: 'right' }); await wait(); await press(g.getByRole('menuitem', { name: /label/i }).first());
    [r, name] = await row(); await press(r); expect((await has()).t).toContain(name);
  });

  test('several saves at once', async () => {
    const two = await g.locator('main article [data-save]').evaluateAll((l) => l.slice(0, 2).map((e) => e.dataset.save));
    await g.locator(`main [data-save="${two[0]}"]`).click({ button: 'right' }); await wait(); await press(g.getByRole('menuitem', { name: /^Select/ })); await press(g.locator(`main [data-save="${two[1]}"]`));
    await press(g.getByRole('button', { name: /label/i }).last()); const [r, name] = await row(); await press(r); await wait(600);
    for (const one of two) expect((await has(one)).t).toContain(name);
    await g.keyboard.press('Escape'); await wait();
  });

  test('a label in the sidebar and on a collection', async () => {
    const all = await g.locator('main [data-save]').count(); await showSide(g); const tag = g.locator('.pd-side-list').getByRole('button', { name: /^fresh label/ }); await tag.scrollIntoViewIfNeeded(); await press(tag); await wait(500);
    expect(await g.locator('main [data-save]').count()).toBe(1); expect(all).toBeGreaterThan(1);
    await strip(g, 'Collections'); await press(g.getByRole('button', { name: /^New collection/ }).first()); await g.keyboard.type('Picked by hand');
    const hint = g.getByRole('group', { name: 'Labels you already use' }).getByRole('button').first(), said = await hint.innerText(); await press(hint); await press(g.getByRole('button', { name: 'Create', exact: true })); await wait(700);
    expect(await g.evaluate(async () => JSON.stringify((await window.pandora.getLibrary()).collections.concat(await window.pandora.collectionInfo?.() ?? [])))).toContain('Picked by hand');
    await g.locator('main').getByText('Picked by hand').first().waitFor(); await g.locator('main').getByText(said, { exact: true }).last().waitFor();
  });

  test('on the Shelf’s page', async () => {
    await strip(g, 'Shelf'); await press(g.getByRole('group', { name: 'On your Shelf' }).getByRole('button', { name: 'Collection', exact: true }));
    const [r, name] = await row(); await press(r); await g.getByRole('group', { name: 'On your Shelf' }).getByRole('button', { name: new RegExp(`^${name}`) }).waitFor({ timeout: 4000 });
  });

  test('nothing runs out of a small card', async () => {
    await strip(g, 'Gallery'); await sidebar(g, /^Links/); await wait();
    const out = await g.evaluate(() => [...document.querySelectorAll('main article')].flatMap((a) => { const was = a.style.cssText; a.style.width = '205px'; const b = a.getBoundingClientRect();
      const bad = [...a.querySelectorAll('button:not([data-save])')].filter((x) => { const r = x.getBoundingClientRect(); return r.width && (r.right > b.right - 4 || r.left < b.left + 4); }).map((x) => x.innerText || x.ariaLabel); a.style.cssText = was; return bad; }));
    expect(out).toEqual([]);
  });

  test('a click on a part of the dial does what was picked for it in Settings', async () => {
    const open = async () => { await strip(g, 'Notes'); await g.getByRole('button', { name: /New note/ }).first().click(); await wait(800); await g.keyboard.insertText('Three small words'); await g.keyboard.press('Home'); await g.keyboard.press('Shift+End'); await wait(600); };
    /** Out along the dial: the list is under its middle, the heading to its lower left. */
    const click = async (turn) => { const h = g.locator('[data-hub]'); await h.hover(); await wait(700); const b = await g.locator('[data-hit]').boundingBox(), a = ((turn - 90) * Math.PI) / 180, k = b.width / 308;
      await g.mouse.move(b.x + b.width / 2 + 78 * k * Math.cos(a), b.y + b.height / 2 + 78 * k * Math.sin(a), { steps: 6 }); await wait(500); await g.mouse.down(); await wait(60); await g.mouse.up(); await wait(900); };
    const newest = () => g.evaluate(async () => { const l = (await window.pandora.getLibrary()).items.filter((i) => i.kind === 'note').sort((a, b) => b.createdAt - a.createdAt); return JSON.stringify(l.find((i) => JSON.stringify(i).includes('Three small words')) || null); });
    await open(); await click(180); await g.keyboard.press('Escape'); await g.keyboard.press('Escape'); await wait(1200); expect(await newest()).toContain('• Three small words');
    await settingsPage(g, 'notes'); await press(g.getByRole('group', { name: 'A click on List' }).getByText('Numbers')); await press(g.getByRole('group', { name: 'A click on Heading' }).getByText('Large')); await wait(400);
    expect(await g.evaluate(async () => (await window.pandora.getSettings()).notes.first)).toEqual({ under: 'u', list: 'nums', head: 'large', block: 'quote' });
    await open(); await click(180); await g.keyboard.press('Escape'); await g.keyboard.press('Escape'); await wait(1200); expect(await newest()).toContain('1. Three small words');
  });
});
