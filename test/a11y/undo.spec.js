// Ctrl Z, Ctrl Shift Z and Ctrl Y in notes, in the Shelf's note and in a comment, with real keys.
const { test, expect } = require('@playwright/test');
const { launch } = require('../visual/app');
const { SHELF, sidebar, strip } = require('../visual/states');

test.describe('undo', () => {
  let c, g;
  test.beforeAll(async () => { c = await launch({ scale: 1, name: 'a11y-undo', fixture: { helper: 'mneme' } }); g = await c.openGallery(); });
  test.afterAll(async () => { await c?.close(); });
  const looks = (p) => {
    const wait = (ms = 250) => p.waitForTimeout(ms), note = p.locator('.pd-note');
    /** The note as the page holds it: each piece, its words and their dress, and what is ticked. */
    const now = () => note.evaluate((n) => [n.querySelector('[aria-label=Title]').value, ...[...n.querySelectorAll('[data-piece]')].map((b) => {
      const said = (e) => { const w = e.querySelector('[data-words]') || e.querySelector('[data-read]'); const f = (x) => [...x.childNodes].map((y) => (y.nodeType === 3 ? y.textContent : /^(MARK|B|I|EM|U|S|CODE)$/.test(y.tagName) ? `<${y.tagName.toLowerCase()}>${f(y)}</>` : f(y))).join(''); return w ? f(w).replace(/\n$/, '') : (e.querySelector('textarea,input') || {}).value || ''; };
      const rows = [...b.querySelectorAll('[data-row]')]; return `${b.dataset.kind}:${rows.length ? rows.map((r) => (r.querySelector('[role=checkbox][aria-checked=true]') ? '✓' : '') + said(r)).join('|') : said(b)}`;
    })].filter((x) => x && x !== 'text:').join(' / '));
    /** Does something, sees that it changed the note, takes it back and does it again. */
    const both = async (name, f) => {
      const was = await now(); await f(); await wait(500); const is = await now(); expect(is, `${name}: nothing happened`).not.toBe(was);
      await p.keyboard.press('Control+z'); await wait(); expect(await now(), `${name}, back`).toBe(was);
      await p.keyboard.press('Control+Shift+z'); await wait(); expect(await now(), `${name}, again`).toBe(is);
      await p.keyboard.press('Control+z'); await wait(); await p.keyboard.press('Control+y'); await wait(); expect(await now(), `${name}, with Ctrl Y`).toBe(is);
    };
    return { wait, now, both, note };
  };
  const fresh = async () => { await strip(g, 'Notes'); await g.getByRole('button', { name: /New note/ }).first().click(); await g.waitForTimeout(900); };
  const paste = (p, text) => p.evaluate((text) => { const dt = new DataTransfer(); dt.setData('text/plain', text); document.activeElement.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true })); }, text);
  const errors = [];

  test('everything on the note page, one step at a time', async () => {
    g.on('pageerror', (e) => errors.push(e.message));
    await fresh(); const { wait, now, both, note } = looks(g), k = g.keyboard;
    await both('typing', () => k.type('Lead with the picture'));
    await wait(1100); await both('typing on', () => k.type(' today'));
    await k.press('Control+z'); await wait(); await k.type(' now'); await wait(); expect(await now()).toBe('text:Lead with the picture now'); // the caret came back too
    await k.press('Home'); await k.press('Shift+End'); await wait(500);
    for (const [name, key] of [['bold', 'Control+b'], ['italic', 'Control+i'], ['underline', 'Control+u'], ['highlight', 'Control+Shift+h'], ['strike', 'Control+Shift+x']]) await both(name, () => k.press(key));
    await both('bullets', () => k.press('Control+Shift+8')); await k.press('End'); await k.press('Enter'); await wait(); await both('a second item', () => k.type('Two'));
    await both('Enter', () => k.press('Enter')); await k.type('Three'); await wait(1100);
    await both('moving an item', () => k.press('Alt+ArrowUp'));
await both('a subheading', () => note.getByRole('button', { name: 'Subheading', exact: true }).click()); await k.press('Control+z'); await wait(); await k.press('Control+y'); await wait(); await both('its words', () => k.type('Next'));
    await both('to a list to tick', async () => { await note.locator('[data-kind=dots] > [data-grip]').click(); await g.getByRole('menuitem', { name: 'Turn into a list to tick' }).click(); });
    await both('a tick', () => note.getByRole('checkbox').first().click());
    await both('deleting an item', async () => { await note.locator('[data-row] [data-grip]').first().click(); await g.getByRole('menuitem', { name: 'Delete' }).click(); });
    await note.locator('[data-kind=head] textarea').click(); await k.press('End');
    await k.press('Enter'); await wait(); await both('pasted code', () => paste(g, '```js\nconst a = 1;\n```'));
    await both('typing in code', async () => { await note.locator('[data-kind=code] textarea').click(); await k.press('Control+End'); await k.type(' b'); });
    await both('the title', async () => { await note.getByLabel('Title').click(); await k.type('Plan'); });
    await both('deleting a piece', async () => { await note.locator('[data-kind=code] [data-grip]').click(); await g.getByRole('menuitem', { name: 'Delete' }).click(); });
    await both('a picture', async () => {
      await g.evaluate(async () => { const cv = new OffscreenCanvas(40, 30); cv.getContext('2d').fillRect(0, 0, 40, 30); const f = new File([await cv.convertToBlob({ type: 'image/png' })], 'sketch.png', { type: 'image/png' }), dt = new DataTransfer(); dt.items.add(f); document.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true })); });
      await note.locator('[data-kind=image]').waitFor();
    });
    // All the way back and all the way on again, and what is saved is what shows.
    const all = await now(); for (let n = 0; n < 60; n++) await k.press('Control+z'); await wait(400); expect(await now()).toBe('');
    for (let n = 0; n < 60; n++) await k.press('Control+y'); await wait(1200); expect(await now()).toBe(all);
    const saved = await g.evaluate(async () => (await window.pandora.getLibrary()).items.filter((i) => i.kind === 'note').sort((a, b) => b.createdAt - a.createdAt)[0].text); for (const w of ['Two', 'Lead', 'Next', '![']) expect(saved).toContain(w);
    // Another note knows nothing of it.
    await k.press('Escape'); await wait(800); await fresh(); for (let n = 0; n < 5; n++) await k.press('Control+z'); await wait(); expect(await now()).toBe(''); await k.press('Escape'); await wait(600);
    expect(errors).toEqual([]);
  });

  test('part of a word: whole words, or exactly the letters', async () => {
    const { wait, now } = looks(g), k = g.keyboard;
    const go = async (exact) => {
      await g.evaluate((exact) => window.pandora.setSetting('notes', { exact }), exact); await wait(300); await fresh(); await k.type('all the main features'); await wait(600);
      await k.press('Home'); await k.press('Shift+End'); await k.press('Shift+ArrowLeft'); await k.press('Shift+ArrowLeft'); await wait(400); await k.press('Control+Shift+h'); await wait(600);
    };
    await go(false); expect(await now()).toBe('text:<mark>all the main features</>'); await k.press('Control+Shift+h'); await wait(); expect(await now()).toBe('text:all the main features'); await k.press('Escape'); await k.press('Escape'); await wait(700);
    await go(true); expect(await now()).toBe('text:<mark>all the main featur</>es');
    // The drawn words lie exactly over the ones being typed.
    const wide = await g.evaluate(() => { const w = document.querySelector('.pd-note [data-words]'), r = document.createRange(); r.selectNodeContents(w); const a = r.getBoundingClientRect().width, s = document.createElement('span'); s.className = w.className; s.style.cssText = 'position:absolute;width:max-content'; s.textContent = w.textContent; w.parentElement.append(s); r.selectNodeContents(s); const b = r.getBoundingClientRect().width; s.remove(); return Math.abs(a - b); }); expect(wide).toBeLessThan(0.3);
    await wait(900); await k.press('Escape'); await k.press('Escape'); await wait(900); await g.locator('main article', { hasText: 'all the main features' }).first().click(); await wait(900);
    expect(await now()).toBe('text:<mark>all the main featur</>es'); await k.press('Escape'); await wait(600); await g.evaluate(() => window.pandora.setSetting('notes', {}));
  });

  test('in a comment', async () => {
    await strip(g, 'Gallery'); await sidebar(g, /^Screenshots/); const { wait } = looks(g), k = g.keyboard, box = g.locator('#note-input');
    await g.locator('main article [data-save]').first().click(); await wait(900); const side = g.getByRole('button', { name: /^(Expand|Collapse) details$/ }); if (await side.getAttribute('aria-expanded') !== 'true') { await side.click(); await wait(700); }
    await box.click(); await k.type('one two'); await wait(); await k.press('Control+z'); await wait(); expect(await box.inputValue()).not.toBe('one two'); await k.press('Control+y'); await wait(); expect(await box.inputValue()).toBe('one two'); await k.press('Control+a'); await k.press('Delete'); await k.press('Escape'); await k.press('Escape'); await wait(500);
  });

  test('in the Shelf’s note', async () => {
    const w = await c.page('mneme'); await SHELF.find((s) => s.name === 'shelf-new-note').go(w, c);
    const { wait, now, both } = looks(w), k = w.keyboard;
    await both('typing', () => k.type('Ring the printer')); await k.press('Home'); await k.press('Shift+End'); await wait(400); await both('bold', () => k.press('Control+b')); await both('a list', () => k.press('Control+Shift+7'));
    for (let n = 0; n < 8; n++) await k.press('Control+z'); await wait(); expect(await now()).toBe(''); await expect(w.locator('.pd-note')).toHaveCount(1);
  });
});
