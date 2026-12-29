// A hidden line on a card in the Gallery: once shown, all of it can be read there, and the cards under it make room. (Made-up logins.)
const { test, expect } = require('@playwright/test');
const { launch } = require('../visual/app');
const { strip } = require('../visual/states');

const LONG = 'Sunrise@4821-Sunrise@4821-Sunrise@4821-A', KEY = 'demo_key_' + 'a1B2c3D4e5F6g7H8'.repeat(5), MAIL = 'ana.with.a.very.long.name.for.testing@mail.example.com';
const TEXT = `email: ${MAIL}\npassword: ${LONG}\napi key: ${KEY}`;

test.describe('secret', () => {
  let c, g;
  test.beforeAll(async () => { c = await launch({ scale: 1, name: 'a11y-secret', fixture: { helper: 'mneme' } }); g = await c.openGallery(); });
  test.afterAll(async () => { await c?.close(); });

  for (const [w, h] of [[640, 700], [1010, 700]]) test(`all of it on the card, ${w} wide`, async () => {
    await c.app.evaluate(({ BrowserWindow }, [w, h]) => { const b = BrowserWindow.getAllWindows().sort((a, z) => z.getBounds().width * z.getBounds().height - a.getBounds().width * a.getBounds().height)[0]; if (b.isMaximized()) b.unmaximize(); b.setSize(w, h); }, [w, h]);
    const id = await g.evaluate(async (text) => { const i = (await window.pandora.getLibrary()).items.find((x) => x.title === 'Studio wifi' || x.title === 'Logins'); await window.pandora.updateItem(i.id, { title: 'Logins', text, masked: true }); return i.id; }, TEXT);
    await strip(g, 'Notes'); await g.waitForTimeout(900);
    const card = g.locator(`main article:has([data-save="${id}"])`); await card.scrollIntoViewIfNeeded(); await g.waitForTimeout(400);
    const size = () => card.evaluate((e) => e.getBoundingClientRect().height), was = await size();
    /** Cards that lie over each other, and words or buttons outside their card. */
    const wrong = () => g.evaluate((id) => {
      const on = (a, b) => a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1, cards = [...document.querySelectorAll('main article')].filter((e) => e.offsetWidth).map((e) => e.getBoundingClientRect()), out = [];
      cards.forEach((a, i) => cards.forEach((b, j) => { if (j > i && on(a, b)) out.push(`cards ${i} and ${j}`); }));
      const mine = document.querySelector(`main article:has([data-save="${id}"])`), box = mine.getBoundingClientRect();
      for (const e of mine.querySelectorAll('.font-mono, button[aria-label^=Hide], button[aria-label^=Show], button[aria-label^=Copy]')) { const r = e.getBoundingClientRect(); if (r.width && (r.right > box.right || r.bottom > box.bottom || r.left < box.left)) out.push(`outside: ${e.getAttribute('aria-label') || 'the value'}`); if (e.scrollWidth > e.clientWidth + 1 && e.matches('.font-mono') && !e.querySelector('.pd-reveal')) out.push('cut off'); }
      return out;
    }, id);
    expect(await wrong()).toEqual([]);
    const eyes = card.getByRole('button', { name: /^Show / }), n = await eyes.count(); expect(n).toBeGreaterThan(1);
    for (let k = 0; k < n; k++) { await eyes.first().scrollIntoViewIfNeeded(); const b = await eyes.first().boundingBox(); await g.mouse.click(b.x + b.width / 2, b.y + b.height / 2); await g.waitForTimeout(400); const yes = g.getByRole('dialog').getByRole('button', { name: 'Show', exact: true }); if (await yes.count()) await yes.click(); await g.waitForTimeout(1100); }
    const said = (await card.locator('.font-mono').allInnerTexts()).join('\n'); for (const x of [MAIL, LONG, KEY]) expect(said).toContain(x);
    expect(await wrong()).toEqual([]); expect(await size()).toBeGreaterThan(was + 40);
    if (process.env.PD_SHOT) await g.screenshot({ path: `${process.env.PD_SHOT}-${w}.png` });
    for (let k = 0; k < n; k++) { const e = card.getByRole('button', { name: /^Hide / }).first(); await e.scrollIntoViewIfNeeded(); await e.click(); await g.waitForTimeout(900); }
    expect(await size()).toBe(was); expect(await wrong()).toEqual([]);
  });
});
