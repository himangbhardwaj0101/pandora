// "Move to" with collections inside collections: each level in a menu of its own, picked with a real mouse at every level.
const { test, expect } = require('@playwright/test');
const { launch } = require('../visual/app');
const { strip, shelfOpen } = require('../visual/states');

test.describe('submenus', () => {
  let c, g, id, key;
  test.beforeAll(async () => {
    c = await launch({ scale: 1, name: 'a11y-submenus', fixture: { helper: 'mneme' } }); g = await c.openGallery();
    key = await g.evaluate(async () => {
      const { name } = await window.pandora.addProject({ name: 'Field kit', color: '#7F56D9', inside: [{ name: 'Screens', inside: ['Settings', 'Profiles', 'Pricing'] }, { name: 'Motion', inside: Array.from({ length: 24 }, (_, k) => `Effect ${k + 1}`) }] });
      const l = await window.pandora.getLibrary(), find = (label, up) => l.collections.find((x) => ((l.info[x] || {}).name || x) === label && (l.info[x] || {}).parent === up), screens = find('Screens', name), motion = find('Motion', name);
      return { kit: name, screens, motion, settings: find('Settings', screens), last: find('Effect 24', motion) };
    });
    await strip(g, 'Gallery'); await g.waitForTimeout(700); id = await g.locator('main [data-save]').nth(1).getAttribute('data-save');
  });
  test.afterAll(async () => { await c?.close(); });
  const wait = (ms = 450) => g.waitForTimeout(ms);
  const has = (one = id) => g.evaluate(async (one) => (await window.pandora.getLibrary()).items.find((x) => x.id === one).collections, one);
  const at = (name) => g.locator(`[role=menu] [data-coll="${name}"]`);
  /** Glides there as a hand does, and back with where it is. */
  const glide = async (loc, steps = 12) => { const b = await loc.boundingBox(); await g.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps }); await wait(); return b; };
  const press = async (loc) => { await glide(loc); await g.mouse.down(); await g.waitForTimeout(60); await g.mouse.up(); await wait(); };
  const inside = async () => expect(await g.evaluate(() => [...document.querySelectorAll('[role=menu]')].filter((m) => m.offsetWidth).map((m) => m.getBoundingClientRect()).filter((r) => r.left < 0 || r.top < 0 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1).length)).toBe(0);
  const open = async (x) => { await g.locator(`main [data-save="${id}"]`).scrollIntoViewIfNeeded(); await wait(); /* a scroll shuts a menu */ const b = await g.locator(`main [data-save="${id}"]`).boundingBox(); await g.mouse.click(b.x + b.width * x, b.y + 60, { button: 'right' }); await wait(); await glide(g.getByRole('menuitem', { name: 'Move to', exact: true })); };
  const shot = async (name) => { if (process.env.PD_SHOT) await g.screenshot({ path: `${process.env.PD_SHOT}-${name}.png` }); };

  for (const [w, h] of [[1000, 740], [640, 560]]) test(`on a save, ${w} wide`, async () => {
    await c.resize(g, { width: w, height: h }); await wait(700); await open(0.6);
    await expect(at(key.kit)).toHaveCount(1); await expect(at(key.screens)).toHaveCount(0); await expect(at(key.settings)).toHaveCount(0); // only the main ones
    await press(at(key.kit)); expect(await has()).toContain(key.kit); await press(at(key.kit)); expect(await has()).not.toContain(key.kit); // one that holds others, by its own row
    await glide(at(key.kit)); await expect(at(key.screens)).toHaveCount(1); await glide(at(key.screens)); await expect(at(key.settings)).toHaveCount(1); await inside(); await shot(`save-${w}`);
    await press(at(key.settings)); expect(await has()).toContain(key.settings); await press(at(key.settings)); // the deepest
    await press(at(key.screens)); expect(await has()).toContain(key.screens); await expect(at(key.settings)).toHaveCount(1); await press(at(key.screens));
    for (const k of ['kit', 'screens', 'settings']) expect(await has()).not.toContain(key[k]);
    // on the way to a menu the mouse crosses the row under it, and the menu stays
    const a = await at(key.screens).boundingBox(), z = await at(key.settings).locator('xpath=..').boundingBox(), right = z.x > a.x, to = [right ? z.x + 24 : z.x + z.width - 24, Math.min(z.y + z.height - 14, h - 14)];
    await g.mouse.move(a.x + a.width / 2, a.y + 18, { steps: 5 }); await wait(); await g.mouse.move(...to, { steps: 14 }); await wait(); await expect(at(key.settings)).toHaveCount(1);
    // a long one scrolls inside the window
    await glide(at(key.motion)); await expect(at(key.settings)).toHaveCount(0); await inside(); await at(key.last).scrollIntoViewIfNeeded(); await wait(); await press(at(key.last)); expect(await has()).toContain(key.last); await press(at(key.last)); await inside();
    await g.keyboard.press('Escape'); await wait(); await expect(g.locator('[role=menu]')).toHaveCount(0);
  });

  test('with the arrow keys', async () => {
    await c.resize(g, { width: 1000, height: 740 }); await wait(700);
    await g.locator(`main [data-save="${id}"]`).scrollIntoViewIfNeeded(); await wait(); const b = await g.locator(`main [data-save="${id}"]`).boundingBox(); await g.mouse.click(b.x + 40, b.y + 60, { button: 'right' }); await wait(); await g.mouse.move(2, 2);
    const k = async (x) => { await g.keyboard.press(x); await g.waitForTimeout(250); }, now = () => g.evaluate(() => document.activeElement.dataset.coll || document.activeElement.textContent);
    for (let n = 0; n < 12 && (await now()) !== 'Move to'; n++) await k('ArrowDown');
    await k('ArrowRight'); for (let n = 0; n < 40 && (await now()) !== key.kit; n++) await k('ArrowDown'); expect(await now()).toBe(key.kit);
    await k('ArrowRight'); expect(await now()).toBe(key.screens); await k('ArrowRight'); expect(await now()).toBe(key.settings); await k('Enter'); expect(await has()).toContain(key.settings); await k('Enter'); expect(await has()).not.toContain(key.settings);
    await k('ArrowLeft'); expect(await now()).toBe(key.screens); await k('ArrowDown'); expect(await now()).toBe(key.motion); await k('ArrowLeft'); expect(await now()).toBe(key.kit); await k('ArrowLeft'); expect(await now()).toBe('Move to'); await k('Escape');
  });

  test('with several saves selected', async () => {
    const go = async (path) => {
      const ids = await g.evaluate(() => [...document.querySelectorAll('main [data-save]')].slice(1, 3).map((e) => e.dataset.save));
      for (const x of ids) await g.locator(`main [data-save="${x}"]`).click({ modifiers: ['Control'], position: { x: 30, y: 40 } }); await wait(700);
      await g.getByRole('toolbar', { name: '2 selected' }).getByRole('button', { name: 'Move to', exact: true }).click(); await wait(); await expect(at(key.screens)).toHaveCount(0);
      for (const p of path.slice(0, -1)) await glide(at(p)); await inside(); await shot(`several-${path.length}`); await press(at(path.at(-1))); await wait(600);
      for (const x of ids) expect(await has(x)).toContain(path.at(-1)); await expect(g.locator('[role=menu]')).toHaveCount(0);
    };
    await go([key.kit, key.screens, key.settings]); await go([key.kit, key.screens]); await go([key.kit]);
  });

  test('moving a collection', async () => {
    const own = await g.evaluate(async () => { const n = await window.pandora.addCollection('Moved about', true); return n; }), up = () => g.evaluate(async (n) => ((await window.pandora.getLibrary()).info[n] || {}).parent || null, own);
    await strip(g, 'Collections'); await wait(900);
    const go = async (path) => { await g.getByRole('button', { name: /^More.*Moved about/ }).first().click(); await wait(); await glide(g.getByRole('menuitem', { name: 'Move to', exact: true })); for (const p of path.slice(0, -1)) await glide(at(p)); await inside(); await shot(`coll-${path.length}`); await press(at(path.at(-1))); await wait(500); await expect(g.locator('[role=menu]')).toHaveCount(0); };
    await go([key.kit]); expect(await up()).toBe(key.kit);
  });

  test('on the floating Shelf', async () => {
    const w = await c.page('mneme'); await shelfOpen(w, c); await w.waitForTimeout(900);
    const row = (name) => w.locator(`[role=menu] [data-coll="${name}"]`), to = async (loc) => { const b = await loc.boundingBox(); await w.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 12 }); await w.waitForTimeout(450); };
    await w.locator('[data-clip]').first().click({ button: 'right' }); await w.waitForTimeout(450); await to(w.getByRole('menuitem', { name: 'Move to', exact: true }));
    await expect(row(key.kit)).toHaveCount(1); await expect(row(key.screens)).toHaveCount(0); await to(row(key.kit)); await to(row(key.screens)); await expect(row(key.settings)).toHaveCount(1);
    if (process.env.PD_SHOT) await w.screenshot({ path: `${process.env.PD_SHOT}-shelf.png` });
    expect(await w.evaluate(() => [...document.querySelectorAll('[role=menu]')].map((m) => m.getBoundingClientRect()).filter((r) => r.left < 0 || r.top < 0 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1).length)).toBe(0);
    await to(row(key.settings)); await w.mouse.down(); await w.mouse.up(); await w.waitForTimeout(500); await expect(row(key.settings)).toHaveAttribute('aria-checked', 'true');
  });
});
