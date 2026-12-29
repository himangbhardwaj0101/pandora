// A click beside the words of an open note leaves the cursor in them, and the words look the same read or written.
const { test, expect } = require('@playwright/test');
const { launch } = require('../visual/app');
const { strip } = require('../visual/states');

const TEXT = 'for section 5 put **more effort**, but `npm run` in ==section 3==, lets say 6? the accent is #7F56D9 and then the refs from these\nhttps://www.example.com/pricing?ref=a-very-long-address\nexample.org/about\nand my personal fav-https://www.example.net/?ref=one';

test.describe('still', () => {
  let c, g;
  test.beforeAll(async () => { c = await launch({ scale: 1, name: 'a11y-still', fixture: { helper: 'mneme' } }); g = await c.openGallery(); });
  test.afterAll(async () => { await c?.close(); });
  const paste = (text) => g.evaluate((text) => { const f = document.activeElement; Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(f, text); f.dispatchEvent(new Event('input', { bubbles: true })); }, text);
  /** Where every letter of the words is drawn, and whether they are being written. */
  const drawn = () => g.evaluate(() => {
    const box = document.querySelector('.pd-note [data-piece] [data-words], .pd-note [data-piece] [data-read]'), walk = document.createTreeWalker(box, NodeFilter.SHOW_TEXT), r = document.createRange(), at = []; let words = '';
    for (let t = walk.nextNode(); t; t = walk.nextNode()) for (let k = 0; k < t.length; k++) { if (t.data[k] === '\n') continue; r.setStart(t, k); r.setEnd(t, k + 1); const b = r.getBoundingClientRect(); words += t.data[k]; at.push([Math.round(b.left * 2) / 2, Math.round(b.top * 2) / 2]); }
    return { writing: 'words' in box.dataset, words, at };
  });
  const cursor = () => g.evaluate(() => { const f = document.activeElement; return f?.matches?.('.pd-note textarea[data-first]') ? [f.selectionStart, f.value.length] : null; });

  test('the cursor stays, and nothing moves', async () => {
    await strip(g, 'Notes'); await g.getByRole('button', { name: /New note/ }).first().click(); await g.waitForTimeout(900);
    await paste(TEXT); await g.waitForTimeout(500);
    const write = await drawn(); expect(write.writing).toBe(true); expect(write.words).toContain('https://www.example.com');
    const box = await g.locator('.pd-note').boundingBox(), words = await g.locator('.pd-note [data-piece]').first().boundingBox(), low = [box.x + box.width / 2, words.y + words.height + 40];
    // under the words, far below, and in the margin on both sides, each pressed as slowly as a hand does
    for (const [x, y] of [low, low, low, [low[0], low[1] + 12], [box.x + 10, words.y + 20], [box.x + box.width - 8, words.y + 30], low]) {
      await g.mouse.move(x, y); await g.mouse.down(); await g.waitForTimeout(140); expect((await drawn()).writing, `while pressed at ${x}, ${y}`).toBe(true);
      await g.mouse.up(); await g.waitForTimeout(160); expect((await drawn()).writing, `after a click at ${x}, ${y}`).toBe(true); expect(await cursor()).not.toBeNull();
    }
    const [at, all] = await cursor(); expect(at).toBe(all); await g.keyboard.type('!'); expect((await drawn()).words.endsWith('one!')).toBe(true); await g.keyboard.press('Backspace');
    // leaving the words: they are read now, and every letter is where it was
    await g.getByRole('textbox', { name: 'Title' }).click(); await g.waitForTimeout(300);
    const read = await drawn(); expect(read.writing).toBe(false); expect(read.words).toBe(write.words); expect(read.at).toEqual(write.at);
    // from reading: one click writes at the end, the next ones stay
    for (let n = 0; n < 4; n++) { await g.mouse.move(...low); await g.mouse.down(); await g.waitForTimeout(90); await g.mouse.up(); await g.waitForTimeout(250); expect((await drawn()).writing).toBe(true); expect((await drawn()).at).toEqual(write.at); }
  });

  test('a click in the words puts the cursor there, and links still open', async () => {
    await c.app.evaluate(({ shell }) => { global.opened = []; shell.openExternal = async (u) => { global.opened.push(u); }; });
    await g.getByRole('textbox', { name: 'Title' }).click(); await g.waitForTimeout(300);
    await g.locator('.pd-note [data-read] a').first().click(); await g.waitForTimeout(300);
    expect((await c.app.evaluate(() => global.opened))[0]).toBe('https://www.example.com/pricing?ref=a-very-long-address'); expect((await drawn()).writing).toBe(false);
    const read = await drawn(), n = read.words.indexOf('section 5'); await g.mouse.click(read.at[n][0] + 1, read.at[n][1] + 8); await g.waitForTimeout(300);
    expect((await cursor())[0]).toBe(TEXT.indexOf('section 5'));
    const link = read.words.indexOf('example.org'); await g.mouse.move(read.at[link + 4][0], read.at[link + 4][1] + 8); await g.keyboard.down('Control'); await g.mouse.down(); await g.mouse.up(); await g.keyboard.up('Control'); await g.waitForTimeout(300);
    expect(await c.app.evaluate(() => global.opened)).toHaveLength(2);
  });
});
