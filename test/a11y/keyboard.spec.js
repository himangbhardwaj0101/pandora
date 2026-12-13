// Keyboard-only use: Tab reaches things you can see and always shows where
// focus is; Esc closes what's open and puts focus back; arrow keys move
// around the gallery grid and menus.
const { test, expect } = require('@playwright/test');
const { launch } = require('../visual/app');

const calm = (p) => p.emulateMedia({ reducedMotion: 'reduce' });
const settle = (p, ms = 600) => p.waitForTimeout(ms);

// Press Tab up to `max` times and report every stop that is invisible or has no visible focus style.
async function tabWalk(page, max = 60) {
  const bad = []; const seen = [];
  for (let i = 0; i < max; i++) {
    await page.keyboard.press('Tab');
    await page.waitForTimeout(140);
    const r = await page.evaluate(async () => {
      const wait = () => new Promise((res) => setTimeout(res, 40)); // reduced motion still runs 1 ms transitions
      const el = document.activeElement;
      if (!el || el === document.body) return null;
      const name = (el.getAttribute('aria-label') || el.textContent || el.getAttribute('title') || el.tagName).trim().replace(/\s+/g, ' ').slice(0, 60);
      const id = `${el.tagName.toLowerCase()} "${name}"`;
      const rect = el.getBoundingClientRect();
      let hidden = rect.width < 2 || rect.height < 2;
      for (let n = el; n && n !== document.documentElement; n = n.parentElement) { const cs = getComputedStyle(n); if (cs.visibility === 'hidden' || cs.display === 'none' || Number(cs.opacity) < 0.05) hidden = true; }
      const look = (e) => { const s = getComputedStyle(e); const a = getComputedStyle(e, '::after'); return [s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) > 0 ? s.outlineColor + s.outlineWidth : '', s.boxShadow, s.backgroundColor, s.borderColor, s.color, a.boxShadow, a.borderColor, a.outlineStyle].join('|'); };
      const around = (e) => [e, e.parentElement, e.parentElement?.parentElement].filter(Boolean).map(look).join('/'); // a ring can sit on the field around a control
      const withFocus = around(el);
      el.blur(); await wait(); const without = around(el); el.focus(); await wait();
      return { id, hidden, ring: withFocus !== without };
    });
    if (!r) continue;
    if (seen.includes(r.id) && seen[0] === r.id) break; // wrapped around
    seen.push(r.id);
    if (r.hidden) bad.push(`invisible: ${r.id}`);
    else if (!r.ring) bad.push(`no focus ring: ${r.id}`);
  }
  return { bad, seen };
}

test.describe('keyboard', () => {
  let c, g;
  test.beforeAll(async () => { c = await launch({ scale: 1, name: 'a11y-keys' }); g = await c.openGallery(); await calm(g); await c.resize(g, c.sizes.half); });
  test.afterAll(async () => { await c?.close(); });
  const fresh = async () => { await g.reload(); await g.waitForSelector('article', { timeout: 20000 }); await settle(g, 700); await g.mouse.click(5, 300); };

  test('gallery: every Tab stop is visible and shows focus', async () => {
    await fresh();
    const { bad, seen } = await tabWalk(g, 70);
    expect(seen.length).toBeGreaterThan(10);
    expect(bad).toEqual([]);
  });

  test('settings: every Tab stop is visible and shows focus; Esc closes and focus returns', async () => {
    await fresh();
    const opener = g.getByRole('button', { name: 'Settings', exact: true }).first();
    await opener.focus(); await g.keyboard.press('Enter'); await settle(g, 900);
    await expect(g.getByRole('dialog')).toBeVisible();
    for (const page of ['library', 'backup', 'widget', 'shortcuts', 'look', 'windows', 'about']) {
      await g.locator(`[data-page="${page}"]`).focus();
      await g.keyboard.press('Enter'); await settle(g, 500);
      const { bad } = await tabWalk(g, 30);
      expect(bad, `settings › ${page}`).toEqual([]);
    }
    await g.keyboard.press('Escape'); await settle(g, 700);
    await expect(g.getByRole('dialog')).toHaveCount(0);
    expect(await opener.evaluate((e) => e === document.activeElement)).toBe(true);
  });

  test('gallery: arrow keys move between cards, Enter opens, Esc closes back to the card', async () => {
    await fresh();
    const first = g.locator('[data-grid-cell]').first();
    await first.focus();
    const at = () => g.evaluate(() => document.activeElement?.getAttribute('aria-label'));
    const start = await at();
    await g.keyboard.press('ArrowRight'); const right = await at();
    expect(right).not.toBe(start);
    await g.keyboard.press('ArrowDown'); const down = await at();
    expect(down).not.toBe(right);
    await g.keyboard.press('ArrowUp'); expect(await at()).toBe(right);
    await g.keyboard.press('ArrowLeft'); expect(await at()).toBe(start);
    await g.keyboard.press('End'); expect(await at()).not.toBe(start);
    await g.keyboard.press('Home'); expect(await at()).toBe(start);
    await g.keyboard.press('Enter'); await settle(g, 1200);
    await expect(g.getByRole('dialog')).toBeVisible();
    await g.keyboard.press('Escape'); await settle(g, 900);
    await expect(g.getByRole('dialog')).toHaveCount(0);
    expect(await at()).toBe(start);
  });

  test('card menu opens from the keyboard next to the card, arrows move, Esc returns', async () => {
    await fresh();
    const first = g.locator('[data-grid-cell]').first();
    await first.focus();
    const label = await first.getAttribute('aria-label');
    await g.keyboard.press('Shift+F10'); await settle(g, 600);
    const menu = g.getByRole('menu');
    await expect(menu).toBeVisible();
    const box = await menu.boundingBox(), card = await first.boundingBox();
    expect(Math.abs(box.x - card.x)).toBeLessThan(card.width + 40);
    await g.keyboard.press('ArrowDown');
    expect(await g.evaluate(() => document.activeElement?.getAttribute('role'))).toMatch(/menuitem/);
    await g.keyboard.press('Escape'); await settle(g, 600);
    expect(await g.evaluate(() => document.activeElement?.getAttribute('aria-label'))).toBe(label);
  });

  test('shortcuts sheet: ? opens, Esc closes', async () => {
    await fresh();
    await g.keyboard.press('Shift+?'); await settle(g, 700);
    await expect(g.getByRole('dialog')).toBeVisible();
    await g.keyboard.press('Escape'); await settle(g, 700);
    await expect(g.getByRole('dialog')).toHaveCount(0);
  });

  test('search: / opens, typing filters, Esc closes', async () => {
    await fresh();
    await g.keyboard.press('/'); await settle(g, 600);
    await g.keyboard.type('pr'); await settle(g, 500);
    expect(await g.evaluate(() => document.activeElement?.tagName)).toBe('INPUT');
    await g.keyboard.press('Escape'); await settle(g, 600);
    expect(await g.evaluate(() => document.activeElement?.tagName)).not.toBe('INPUT');
  });

  test('Ctrl + and Ctrl 0 change the text size', async () => {
    await fresh();
    const zoom = () => c.app.evaluate(({ BrowserWindow }, url) => BrowserWindow.getAllWindows().find((w) => w.webContents.getURL() === url).webContents.getZoomFactor(), g.url());
    // Real key presses through Windows' input path (Playwright's own keys skip the window's key hooks).
    const key = (k) => c.app.evaluate(({ BrowserWindow }, { url, k }) => { const w = BrowserWindow.getAllWindows().find((x) => x.webContents.getURL() === url); w.webContents.sendInputEvent({ type: 'keyDown', keyCode: k, modifiers: ['control'] }); w.webContents.sendInputEvent({ type: 'keyUp', keyCode: k, modifiers: ['control'] }); }, { url: g.url(), k });
    await key('='); await settle(g, 150); await key('='); await settle(g, 300);
    expect(await zoom()).toBeCloseTo(1.2, 2);
    await key('-'); await settle(g, 300);
    expect(await zoom()).toBeCloseTo(1.1, 2);
    await key('0'); await settle(g, 300);
    expect(await zoom()).toBeCloseTo(1, 2);
  });

  test('trash: Tab stops show focus', async () => {
    await fresh();
    await g.getByRole('navigation', { name: 'Library' }).getByRole('button', { name: 'Trash' }).first().click(); await settle(g, 900);
    const { bad } = await tabWalk(g, 40);
    expect(bad).toEqual([]);
  });
});

test.describe('widget keyboard', () => {
  let c, w;
  test.beforeAll(async () => { c = await launch({ scale: 1, name: 'a11y-widget-keys' }); w = await c.page('widget'); await c.app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().forEach((x) => x.webContents.getURL().includes('widget.html') && x.show())); await calm(w); });
  test.afterAll(async () => { await c?.close(); });
  test('the P, its menu and quick save work from the keyboard', async () => {
    await w.reload(); await w.waitForSelector('button[aria-label="Paste into Pandora"]', { timeout: 20000 }); await settle(w, 600);
    const p = w.locator('button[aria-label="Paste into Pandora"]');
    await p.focus(); await w.keyboard.press('Shift+F10'); await settle(w, 800);
    await expect(w.getByRole('menu')).toBeVisible();
    await w.keyboard.press('ArrowDown');
    expect(await w.evaluate(() => document.activeElement?.getAttribute('role'))).toMatch(/menuitem/);
    await w.keyboard.press('Escape'); await settle(w, 800);
    await expect(w.getByRole('menu')).toHaveCount(0);
    const { bad } = await tabWalk(w, 12);
    expect(bad).toEqual([]);
  });
});

test.describe('setup keyboard', () => {
  let c, g;
  test.beforeAll(async () => { c = await launch({ scale: 1, fixture: { setupDone: false, tourDone: false, empty: true }, name: 'a11y-setup-keys' }); g = await c.page('gallery').catch(() => c.openGallery()); await calm(g); await c.resize(g, c.sizes.half); });
  test.afterAll(async () => { await c?.close(); });
  test('setup can be finished with the keyboard alone, with focus always shown', async () => {
    await g.getByText('Welcome to Pandora').waitFor({ timeout: 20000 }); await settle(g, 1500);
    const all = [];
    for (let step = 0; step < 6; step++) {
      const { bad } = await tabWalk(g, 14); all.push(...bad);
      const next = g.getByRole('dialog', { name: 'Set up Pandora' }).getByRole('button', { name: /^(Get started|Continue|Open the box|Done|Finish)/ }).first();
      if (!(await next.count())) break;
      await next.focus(); await g.keyboard.press('Enter'); await settle(g, 1300);
    }
    expect(all).toEqual([]);
    await expect(g.getByRole('dialog', { name: 'Set up Pandora' })).toHaveCount(0);
  });
});

// Windows Contrast themes (high contrast): box-shadow rings disappear there, so focus must still show.
test.describe('high contrast', () => {
  let c, g;
  test.beforeAll(async () => { c = await launch({ scale: 1, name: 'a11y-hc' }); g = await c.openGallery(); await c.resize(g, c.sizes.half); await g.emulateMedia({ reducedMotion: 'reduce', forcedColors: 'active' }); });
  test.afterAll(async () => { await c?.close(); });
  test('gallery and settings show focus in high contrast', async () => {
    await g.reload(); await g.waitForSelector('article', { timeout: 20000 }); await settle(g, 700); await g.mouse.click(5, 300);
    expect(await g.evaluate(() => matchMedia('(forced-colors: active)').matches)).toBe(true);
    const a = await tabWalk(g, 60);
    expect(a.bad).toEqual([]);
    await g.keyboard.press('Control+,'); await settle(g, 900);
    const b = await tabWalk(g, 20);
    expect(b.bad).toEqual([]);
  });
});
