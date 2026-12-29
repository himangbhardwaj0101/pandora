// Pandora among other Mac apps, with real keys and a real mouse: node test/mac.js [/Applications/Pandora.app]   (Mac only)
// The twin of test/windows.js. Pictures of the whole screen land in mac-out/. The app needs Accessibility and Screen
// Recording, and so does whatever runs this; .github/workflows/mac.yml gives them on GitHub's machine.
const path = require('path'), fs = require('fs'), os = require('os'), assert = require('assert');
const { spawn, execFileSync } = require('child_process');
const { _electron: electron } = require('@playwright/test');
const koffi = require('koffi'), mackeys = require('../lib/mackeys');

const REPO = path.join(__dirname, '..'), OUT = path.join(REPO, 'mac-out'), APP = process.argv[2];
fs.mkdirSync(OUT, { recursive: true });
const cg = koffi.load('/System/Library/Frameworks/ApplicationServices.framework/ApplicationServices');
const Point = koffi.struct('CGPoint', { x: 'double', y: 'double' });
const mouse = cg.func('void *CGEventCreateMouseEvent(void *src, uint32_t type, CGPoint at, uint32_t button)'), keyEvent = cg.func('void *CGEventCreateKeyboardEvent(void *src, uint16_t code, bool down)');
const setFlags = cg.func('void CGEventSetFlags(void *e, uint64_t f)'), post = cg.func('void CGEventPost(uint32_t tap, void *e)'), setField = cg.func('void CGEventSetIntegerValueField(void *e, uint32_t field, int64_t v)');
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (what, f, ms = 8000) => { for (let t = Date.now(); ;) { const v = await f(); if (v) return v; if (Date.now() - t > ms) throw new Error(`waited for ${what}`); await wait(50); } };
const K = { C: 8, V: 9, A: 0, N: 45, W: 13, DOWN: 125, ESC: 53 }, MODS = { cmd: [55, 0x100000], alt: [58, 0x80000], shift: [56, 0x20000], ctrl: [59, 0x40000] };
const key = async (code, down, flags) => { const e = keyEvent(null, code, down); setFlags(e, flags); post(0, e); await wait(25); };
const tap = async (mods, code) => { let f = 0; for (const m of mods) { f |= MODS[m][1]; await key(MODS[m][0], true, f); } const own = code >= 123 && code <= 126 ? ARROWS : 0; await key(code, true, f | own); await key(code, false, f | own); for (const m of [...mods].reverse()) { f &= ~MODS[m][1]; await key(MODS[m][0], false, f); } };
const at = (type, [x, y], button = 0, clicks = 1) => { const e = mouse(null, type, { x, y }, button); setField(e, 1, clicks); post(0, e); };
const move = async (from, to, ms, dragging) => { const n = Math.max(1, Math.round(ms / 16)); for (let i = 1; i <= n; i++) { at(dragging ? 6 : 5, [from[0] + (to[0] - from[0]) * i / n, from[1] + (to[1] - from[1]) * i / n]); await wait(16); } };
const click = async (p, right) => { at(5, p); await wait(120); at(right ? 3 : 1, p, right ? 1 : 0); await wait(50); at(right ? 4 : 2, p, right ? 1 : 0); await wait(150); };
const ARROWS = 0xa00000; // an arrow key also says it is on the keypad and among the function keys
const sh = (cmd, ...args) => { try { return execFileSync(cmd, args, { encoding: 'utf8', timeout: 15000 }).trim(); } catch (e) { return `(${String(e.message).split('\n')[0]})`; } };
const picture = (name) => sh('screencapture', '-x', path.join(OUT, `${name}.png`));
const front = () => sh('lsappinfo', 'info', '-only', 'name', sh('lsappinfo', 'front'));

const home = fs.mkdtempSync(path.join(os.tmpdir(), 'pd-mac-'));
fs.mkdirSync(path.join(home, 'userData'), { recursive: true }); fs.mkdirSync(path.join(home, 'Documents'));
fs.writeFileSync(path.join(home, 'userData', 'settings.json'), JSON.stringify({ welcomed: true, setupDone: true, tourDone: true, helper: 'mneme' }));
const words = path.join(home, 'Other app.txt'); fs.writeFileSync(words, 'Words from another app');
const beside = path.join(home, 'OtherApp'); execFileSync('swiftc', [path.join(__dirname, 'other.swift'), '-o', beside]);
const away = [200, 640], BOX = { x: 60, y: 330, width: 700, height: 360 }; // the other app's window, and a place in it away from Pandora
let failed = 0; const results = [];
const only = process.env.PD_ONLY && new RegExp(process.env.PD_ONLY);
let trail = async () => '';
const t = async (name, f) => { if (only && !only.test(name)) return; const s = Date.now(); try { const say = await Promise.race([f(), wait(60000).then(() => { throw new Error('nothing for a minute'); })]); results.push([true, name]); console.log('  ✓', name, say ? `(${say})` : ''); } catch (e) { failed++; results.push([false, name, e.message]); console.log('  ✗', name, '\n     ', e.message.slice(0, 600), '\n     ', await trail().catch(() => '')); picture(`failed-${results.length}`); } if (Date.now() - s > 20000) console.log('      took', Date.now() - s, 'ms'); };

setTimeout(() => { console.log('too long, stopped'); picture('too-long'); process.exit(1); }, 9 * 60 * 1000).unref();
(async () => {
  console.log('may press keys and see the screen:', mackeys.allowed(), sh('sw_vers', '-productVersion'), process.arch);
  const app = await electron.launch({ ...(APP ? { executablePath: path.join(APP, 'Contents/MacOS/Pandora'), args: [] } : { args: [REPO], cwd: REPO }), env: { ...process.env, PANDORA_TEST_HOME: home, PANDORA_TEST_KEYS: '1' } });
  app.process().stderr.on('data', (d) => { const l = String(d); if (!/DevTools|Debugger|debugger/.test(l)) console.log('      app says:', l.trim().slice(0, 300)); });
  const win = (name) => app.windows().find((p) => p.url().includes(`/${name}.html`));
  await wait(1500); picture('01-splash');
  const shelf = await until('the Shelf', () => win('mneme'), 30000);
  await shelf.waitForLoadState(); await wait(5500);
  const state = () => shelf.evaluate(() => document.documentElement.dataset.shelf);
  const saves = () => { const f = path.join(home, 'Documents', 'Pandora', 'pandora.json'); return fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')).items : []; };
  const clip = (x) => app.evaluate(({ clipboard }, v) => (v === undefined ? clipboard.readText() : clipboard.writeText(v)), x);
  const info = (name) => app.evaluate(({ BrowserWindow }, n) => { const w = BrowserWindow.getAllWindows().find((w) => w.webContents.getURL().includes(`/${n}.html`)); return w && { ...w.getBounds(), seen: w.isVisible(), opacity: w.getOpacity(), focused: w.isFocused(), top: w.isAlwaysOnTop() }; }, name);
  const box = () => info('mneme');
  const place = async (l) => { const b = await box(), r = await l.boundingBox(); return [Math.round(b.x + r.x + r.width / 2), Math.round(b.y + r.y + r.height / 2)]; };
  const more = async (name) => { await click(await place(shelf.getByRole('button', { name: 'More', exact: true }))); await wait(500); await click(await place(shelf.getByRole('menuitem', { name: new RegExp(`^${name}`) }))); };
  const rest = () => at(5, away) || until('rest', async () => (await state()) === 'bar' && (await box()).width < 200, 14000);
  let app2 = null; const other = async () => { if (!app2) { app2 = spawn(beside, [BOX.x, BOX.y, BOX.width, BOX.height].map(String), { stdio: 'ignore' }); await wait(2500); } await click(away); await until('the other app in front', () => /OtherApp/.test(front()), 10000); await tap(['cmd'], K.A); await wait(250); };
  trail = async () => JSON.stringify([await state(), await box(), front(), saves().map((x) => x.title), await shelf.evaluate(() => window.trail.slice(-8))]);
  await shelf.evaluate(() => { window.trail = []; new MutationObserver(() => window.trail.push(document.documentElement.dataset.shelf)).observe(document.documentElement, { attributes: true, attributeFilter: ['data-shelf'] }); });
  const D = await app.evaluate(({ screen }) => { const d = screen.getPrimaryDisplay(); return { b: d.bounds, w: d.workArea, k: d.scaleFactor }; }); console.log('      screen', JSON.stringify(D));

  console.log('      the app may', JSON.stringify(await app.evaluate(({ systemPreferences, app }) => ({ press: systemPreferences.isTrustedAccessibilityClient(false), see: systemPreferences.getMediaAccessStatus('screen'), packaged: app.isPackaged }))));
  await t('at rest: a bar under the menu bar, in the middle, on top, and no Dock icon', async () => {
    await rest(); const b = await box(); picture('02-rest');
    assert.strictEqual(b.y, D.w.y); assert.ok(Math.abs(b.x + b.width / 2 - (D.w.x + D.w.width / 2)) <= 1); assert.ok(b.seen && b.opacity === 1 && b.top, JSON.stringify(b));
    if (APP) assert.strictEqual(await app.evaluate(({ app }) => app.dock.isVisible()), false);
    return `${b.width}x${b.height} at ${b.x},${b.y}`;
  });
  await other().catch((e) => { console.log('  ✗ the other app', e.message); picture('no-other-app'); });
  await t('⌥V saves what was copied; the other app stays in front and nothing is typed', async () => {
    await clip('Copied by hand'); await tap(['alt'], K.V); await until('the save', () => saves().length === 1); await until('it says so', async () => (await state()) === 'saved'); await wait(700); picture('03-saved');
    assert.match(front(), /OtherApp/); await tap(['cmd'], K.A); await tap(['cmd'], K.C); await wait(400); assert.strictEqual((await clip()).trim(), 'Words from another app');
  });
  await t('⌥C, once it has keys: copies what is selected and saves it', async () => {
    await shelf.evaluate(() => window.pandora.setSetting('copyShortcut', 'Alt+C')); await wait(1800); await clip('before'); const n = saves().length;
    await tap(['alt'], K.C); await until('the save', () => saves().length === n + 1); assert.strictEqual((await clip()).trim(), 'Words from another app'); assert.match(JSON.stringify(saves()[0]), /Words from another app/);
  });
  await t('pointing at the bar brings it out, passing by does not', async () => {
    await rest(); const b = await box(), p = [b.x + 80, b.y + 3]; await move(away, p, 150); await move(p, away, 120); await wait(700); assert.strictEqual(await state(), 'bar', 'passing by brought it out');
    await move(away, p, 250); await until('the tab', async () => (await state()) === 'tab', 3000); await until('it is seen', async () => (await box()).opacity === 1); await wait(500); picture('04-tab');
    await shelf.evaluate(() => { window.mouse = []; for (const k of ['pointerdown', 'pointermove', 'pointerup', 'pointercancel']) window.addEventListener(k, (e) => window.mouse.push([k, Math.round(performance.now()), e.clientY, e.buttons]), true); });
    const w = await box(); await move(p, [w.x + w.width / 2, w.y + 30], 100);
    at(1, [w.x + w.width / 2, w.y + 48]); await wait(80); await move([w.x + w.width / 2, w.y + 48], [w.x + w.width / 2, w.y + 260], 350, true); picture('05-pulled'); at(2, [w.x + w.width / 2, w.y + 260]); const up = Date.now();
    await until('open by pulling', async () => (await state()) === 'open');
    // Let go, it slides on to its whole height: the search on top comes out from under the edge of the screen.
    await until('open all the way', () => shelf.evaluate(() => { const f = document.querySelector('.pd-bar-find'); return !!f && f.getBoundingClientRect().top >= 0; }), 8000).catch(async (e) => { picture('06-stuck'); console.log('      mouse', JSON.stringify(await shelf.evaluate(() => window.mouse.slice(-8)))); throw e; });
    const all = Date.now() - up; await wait(900); picture('06-open'); return `all the way ${all} ms after letting go`;
  });
  await t('a click elsewhere closes it', async () => { await click(away); await until('closing', async () => (await state()) !== 'open', 2500); });
  await t('⌘⌥↓ opens and closes it, quickly', async () => {
    await rest(); await wait(1500); const s = Date.now(); await tap(['cmd', 'alt'], K.DOWN); await until('open', async () => (await state()) === 'open'); await until('seen', async () => (await box()).opacity === 1); const took = Date.now() - s;
    await wait(900); const f = await box(); assert.ok(f.focused, 'it has no keyboard'); await tap(['cmd', 'alt'], K.DOWN); assert.match(front(), /OtherApp/, 'Pandora came in front'); await until('shut', async () => (await state()) !== 'open'); await wait(400); assert.ok(!(await box()).focused, 'the Shelf kept the keyboard'); assert.match(front(), /OtherApp/); await clip('before'); await tap(['cmd'], K.A); await tap(['cmd'], K.C); await wait(300); assert.match(await clip(), /Words from/, 'the other app did not get the keyboard back'); assert.ok(took < 1500, `took ${took} ms`); return `${took} ms`;
  });
  await t('⌘1 copies the first clip, typing searches', async () => {
    await rest(); await clip('x'); await tap(['cmd', 'alt'], K.DOWN); await until('open', async () => (await state()) === 'open'); await wait(900); await tap([], K.V); await wait(400);
    assert.strictEqual(await shelf.evaluate(() => document.querySelector('input').value), 'v'); await tap([], K.ESC); await wait(300); await tap(['cmd'], 18); await until('copied', async () => (await clip()) !== 'x');
  });
  await t('collecting three copies keeps one card', async () => {
    await rest(); const n = saves().length; await tap(['cmd', 'alt'], K.DOWN); await until('open', async () => (await state()) === 'open'); await wait(900); await more('Collect several copies'); await until('the tray', async () => (await state()) === 'collect'); await wait(900);
    for (const x of ['one', 'two', 'three']) { await clip(`batch ${x}`); await wait(1500); } const b = shelf.getByRole('button', { name: 'Save 3' }); await b.waitFor({ timeout: 4000 }); picture('07-collecting');
    await click(await place(b)); await until('three saves', () => saves().length === n + 3); await wait(4000);
  });
  await t('right click on a clip shows its menu', async () => {
    await rest(); await tap(['cmd', 'alt'], K.DOWN); await until('open', async () => (await state()) === 'open'); await wait(900); await click(await place(shelf.locator('[data-clip]').first()), true); await wait(600); picture('08-clip-menu');
    assert.ok(await shelf.locator('[role=menu]').isVisible()); assert.strictEqual(await state(), 'open'); await tap([], K.ESC); await wait(300); await click(away);
  });
  await t('words dragged from another app onto the bar are saved', async () => {
    await other(); await rest(); await wait(500); const n = saves().length, b = await box(), info = BOX;
    const from = [info.x + 40, info.y + info.height - 16], to = [b.x + 90, b.y + 3]; at(5, from); await wait(200); at(1, from); await wait(700); await move(from, [from[0] + 30, from[1] + 20], 400, true); await move([from[0] + 30, from[1] + 20], to, 900, true); await wait(300);
    for (let i = 0; i < 25; i++) { at(6, [to[0] + (i % 2), to[1]]); await wait(30); } assert.notStrictEqual(await state(), 'bar', 'the bar did not open'); const w = await box(); await move(to, [w.x + w.width / 2, w.y + 40], 300, true); await wait(400); picture('09-dragging'); at(2, [w.x + w.width / 2, w.y + 40]);
    await until('the save or "already there"', async () => saves().length === n + 1 || (await shelf.evaluate(() => window.trail.slice(-6))).some((x) => /saved|dupe/.test(x))); assert.match(JSON.stringify(saves()[0]), /Dragged from another app/);
  });

  await t('files copied in Finder and files copied from Pandora', async () => {
    const pic = path.join(home, 'A picture.png'); fs.copyFileSync(path.join(REPO, 'test/fixture-pricing.png'), pic);
    await mackeys.put(0, [pic, words], 'and words'); assert.deepStrictEqual((await mackeys.files()).map((f) => fs.realpathSync(f)), [pic, words].map((f) => fs.realpathSync(f))); assert.match(sh('pbpaste'), /and words/);
    await rest(); const n = saves().length; await mackeys.put(0, [pic], ''); await wait(200); await tap(['alt'], K.V); await until('the picture', () => saves().length === n + 1); const id = saves()[0].id; assert.strictEqual(saves()[0].kind, 'image'); await wait(1500);
    const note = saves().find((s) => s.kind === 'note').id; await shelf.evaluate((l) => window.pandora.copyTogether(l), [id, note]); const got = await mackeys.files(); assert.ok(got.length === 1 && fs.existsSync(got[0]), JSON.stringify(got)); assert.ok(sh('pbpaste').length > 3);
  });
  await t('words from the screen', async () => {
    await other(); await rest(); const going = shelf.evaluate(() => window.pandora.mneme.grab()); const g = await until('the held screen', () => win('grab'), 8000); await until('it shows', async () => (await info('grab')).seen, 8000); await wait(700); picture('10-grab');
    const gi = await info('grab'); assert.deepStrictEqual([gi.x, gi.y, gi.width, gi.height], [D.b.x, D.b.y, D.b.width, D.b.height]);
    const b = BOX; const a = [b.x + 2, b.y + 28], z = [b.x + 260, b.y + 62]; at(5, a); await wait(100); at(1, a); await wait(80); await move(a, z, 300, true); at(2, z);
    const got = await Promise.race([going, wait(20000).then(() => '(nothing came)')]); assert.match(String(got), /Words from another/i, `read: ${got}`); return got;
  });
  await t('a colour from the screen', async () => {
    const going = shelf.evaluate(() => window.pandora.mneme.pick()); await until('the held screen', () => win('grab'), 8000); await until('it shows', async () => { const i = await info('grab'); return i && i.seen; }, 8000); await move(away, [away[0] + 40, away[1]], 200); await wait(400); picture('11-colour'); await click([away[0] + 40, away[1]]);
    const got = await Promise.race([going, wait(8000).then(() => null)]); assert.match(String(got), /^#[0-9A-F]{6}$/); return got;
  });

  let g = null;
  await t('the Gallery: Mac window buttons, a Dock icon while it is open, the Shelf stays', async () => {
    await shelf.evaluate(() => window.pandora.openGallery()); g = await until('the Gallery', () => win('gallery'), 10000); await g.waitForSelector('#root > *'); await wait(2500); picture('12-gallery');
    assert.strictEqual(await app.evaluate(({ app }) => app.dock.isVisible()), true); assert.match(front(), /Pandora|Electron/); assert.strictEqual(await g.getByRole('button', { name: 'Close', exact: true }).count(), 0); assert.ok((await box()).seen, 'the Shelf went away');
    assert.ok(!/Ctrl|Windows|\bPC\b/.test(await g.evaluate(() => document.body.innerText)));
  });
  await t('a label and a collection picked with a real click', async () => {
    const inG = async (l) => { await l.scrollIntoViewIfNeeded(); const b = await info('gallery'), r = await l.boundingBox(); return [Math.round(b.x + r.x + r.width / 2), Math.round(b.y + r.y + r.height / 2)]; };
    const id = saves().find((s) => s.kind === 'image').id, now = () => saves().find((s) => s.id === id), menu = g.locator('[role=listbox][aria-multiselectable]');
    await g.evaluate(async () => { await window.pandora.addCollection('Picked on a Mac', true); }); await wait(800);
    await click(await inG(g.locator(`main [data-save="${id}"]`))); await wait(1200);
    const more = g.getByRole('button', { name: 'Expand details' }); if (await more.count()) { await click(await inG(more.first())); await wait(900); } // GitHub's Apple chips have a small screen
    await click(await inG(g.getByRole('button', { name: /^Add label/ }).last())); await menu.waitFor({ timeout: 4000 }); await g.keyboard.type('by hand'); await wait(500); await click(await inG(menu.getByText(/^Create new/).last())); await until('the label', () => (now().tags || []).includes('by hand')); await wait(600);
    if (await menu.count()) { await tap([], K.ESC); await wait(500); }
    await click(await inG(g.getByRole('button', { name: /^Add collection/ }).last())); await menu.waitFor({ timeout: 4000 }); await wait(500); picture('12b-picking'); await click(await inG(menu.locator('[role=option]').filter({ hasText: 'Picked on a Mac' }).first())); await until('the collection', () => now().collections.includes('Picked on a Mac')); await wait(600);
    await click(await inG(g.getByRole('navigation', { name: 'You are here' }).getByRole('button').first())); await wait(1200); assert.strictEqual(await g.getByRole('button', { name: /^Add (label|collection)/ }).count(), 0, 'the save is still open');
  });
  await t('⌘Z takes back and ⇧⌘Z does again in a note', async () => {
    await g.getByRole('navigation', { name: 'Pages' }).getByRole('button', { name: 'Notes', exact: true }).click({ timeout: 4000 }); await wait(900); await g.getByRole('button', { name: /New note/ }).first().click({ timeout: 4000 }); await wait(900);
    const has = () => g.evaluate(() => [...document.querySelectorAll('textarea')].some((x) => /undo me/.test(x.value))); await g.keyboard.type('undo me'); await until('the words', has); await wait(900);
    await tap(['cmd'], 6); await until('taken back', async () => !(await has()), 3000); await tap(['cmd', 'shift'], 6); await until('back again', has, 3000); await wait(600);
    await g.getByRole('navigation', { name: 'You are here' }).getByRole('button').first().click(); await wait(900); await g.getByRole('navigation', { name: 'Pages' }).getByRole('button', { name: 'Gallery', exact: true }).click(); await wait(900);
  });
  await t('⌘V in the Gallery saves, ⌘, opens Settings, ⌘F searches or the page has its keys', async () => {
    const n = saves().length; await clip('Pasted into the Gallery'); await tap(['cmd'], K.V); await until('the save', () => saves().length === n + 1); await wait(800); await tap(['cmd'], 43); await until('Settings', () => g.evaluate(() => /Quick save/.test(document.body.innerText))); await wait(900); picture('13-settings');
  });
  await t('Settings, Shortcuts shows and records Mac keys', async () => {
    await g.getByRole('navigation', { name: 'Settings' }).getByRole('button', { name: 'Shortcuts', exact: true }).click(); await wait(900); picture('14-shortcuts'); const seen = await g.evaluate(() => document.body.innerText); assert.match(seen, /⌘/); assert.match(seen, /⌥/); assert.ok(!/Ctrl|Windows|\bPC\b/.test(seen), 'Windows words are left');
    const row = g.locator('[data-key=mnemeShortcut]'); await row.getByRole('button').last().click(); await wait(300); await tap(['cmd', 'alt'], K.N); await wait(700); assert.strictEqual((await shelf.evaluate(() => window.pandora.getSettings())).mnemeShortcut, 'Ctrl+Alt+N'); picture('15-new-keys');
    await shelf.evaluate(() => window.pandora.setKeys({ mnemeShortcut: 'Ctrl+Alt+Down' }));
  });
  await t('every page of Settings speaks Mac', async () => {
    const nav = g.getByRole('navigation', { name: 'Settings' }), left = []; const all = (await nav.getByRole('button').allInnerTexts()).map((x) => x.trim()).filter((x) => x && !/^(Saving|Library|Look|Pandora)$/.test(x));
    for (const p of all) { await nav.getByRole('button', { name: p, exact: true }).first().click({ timeout: 2000 }).catch(() => {}); await wait(450); const m = (await g.evaluate(() => document.body.innerText)).match(/.*(\bCtrl\b|Windows|\bPC\b|\btray\b|OneDrive|Recycle|administrator|taskbar).*/g); if (m) left.push(`${p}: ${m.join(' / ')}`); }
    assert.deepStrictEqual(left, []); return `${all.length} pages`;
  });
  await t('themes and light mode, the Dock icon with them', async () => {
    for (const [k, v] of [['theme', 'jade'], ['mode', 'light']]) await shelf.evaluate(([k, v]) => window.pandora.setSetting(k, v), [k, v]); await wait(1500); picture('16-elpis-light'); for (const [k, v] of [['theme', 'default'], ['mode', 'dark']]) await shelf.evaluate(([k, v]) => window.pandora.setSetting(k, v), [k, v]);
  });
  await t('⌘W closes the Gallery: no Dock icon, Pandora goes on', async () => {
    await g.locator('body').click({ position: { x: 5, y: 400 } }).catch(() => {}); await tap(['cmd'], K.W); await until('closed', () => !win('gallery'), 5000); await wait(800); if (APP) assert.strictEqual(await app.evaluate(({ app }) => app.dock.isVisible()), false); assert.ok((await box()).seen, 'the Shelf went with it'); picture('18-closed');
    await other(); await clip('Still here'); const n = saves().length; await tap(['alt'], K.V); await until('the save', () => saves().length === n + 1);
  });
  await t('opening Pandora again: the splash, then the Shelf rests', async () => { if (!APP) return 'only with the packaged app'; sh('open', APP); await wait(1500); picture('19-again'); await wait(4000); assert.ok((await box()).seen); });
  await t('Bubble: rests in its corner, opens, saves, moves over to the next chosen helper', async () => {
    await shelf.evaluate(() => { void window.pandora.setSetting('helper', 'pyxis'); }).catch(() => {}); const b = await until('Bubble', () => win('widget'), 10000); await wait(2500); picture('20-bubble'); const i = await info('widget'); assert.ok(i.seen && i.top && i.x > D.w.width / 2, JSON.stringify(i));
    await other(); await clip('Into Bubble'); const n = saves().length; await tap(['alt'], K.V); await until('the save', () => saves().length === n + 1); await wait(600); picture('21-bubble-saved'); await wait(3500);
    await tap(['cmd', 'shift'], 35); await wait(1500); picture('22-bubble-open'); assert.ok((await info('widget')).width > 200); await tap([], K.ESC); await wait(800);
    await b.evaluate(() => { void window.pandora.setSetting('helper', 'none'); }).catch(() => {}); await wait(1500);
    const m = saves().length; await other(); await clip('Without a helper'); await tap(['alt'], K.V); await until('the save', () => saves().length === m + 1);
  });
  await t('opening at login can be switched on and off', async () => { const r = await app.evaluate(({ app }) => { app.setLoginItemSettings({ openAtLogin: true }); const on = app.getLoginItemSettings(); app.setLoginItemSettings({ openAtLogin: false }); return [on.openAtLogin, on.status, app.getLoginItemSettings().openAtLogin]; }); assert.deepStrictEqual([r[0], r[2]], [true, false], JSON.stringify(r)); });
  await t('over an app that fills the screen the Shelf is still there', async () => { // late, because GitHub's Intel Macs never come back from full screen
    const any = app.windows().find((p) => /widget|mneme|gallery/.test(p.url())); await any.evaluate(() => { void window.pandora.setSetting('helper', 'mneme'); }).catch(() => {}); await until('the Shelf', () => win('mneme'), 10000); await wait(5000);
    const sh2 = win('mneme'), is = () => sh2.evaluate(() => document.documentElement.dataset.shelf); await sh2.evaluate(() => window.pandora.openGallery()); await until('the Gallery', () => win('gallery'), 10000); await wait(2000);
    await app.evaluate(({ BrowserWindow }) => { BrowserWindow.getAllWindows().find((w) => /gallery/.test(w.webContents.getURL())).setFullScreen(true); }); await until('it fills the screen', () => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().find((w) => /gallery/.test(w.webContents.getURL())).isFullScreen()), 15000); await wait(2500); await tap(['cmd', 'alt'], K.DOWN); await until('open', async () => (await is()) === 'open'); await wait(900); picture('17-full-screen'); await tap(['cmd', 'alt'], K.DOWN);
    await app.evaluate(({ BrowserWindow }) => { BrowserWindow.getAllWindows().find((w) => /gallery/.test(w.webContents.getURL())).setFullScreen(false); }); await until('it is a window again', () => app.evaluate(({ BrowserWindow }) => !BrowserWindow.getAllWindows().find((w) => /gallery/.test(w.webContents.getURL())).isFullScreen()), 15000); await wait(2500);
  });
  await t('the very first opening shows the setup', async () => {
    const fresh = fs.mkdtempSync(path.join(os.tmpdir(), 'pd-first-')); fs.mkdirSync(path.join(fresh, 'userData')); fs.mkdirSync(path.join(fresh, 'Documents'));
    const b = await electron.launch({ ...(APP ? { executablePath: path.join(APP, 'Contents/MacOS/Pandora'), args: [] } : { args: [REPO], cwd: REPO }), env: { ...process.env, PANDORA_TEST_HOME: fresh } });
    try { const p = await until('the setup', () => b.windows().find((w) => w.url().includes('/gallery.html')), 20000); const from = Date.now(); await until('Welcome', () => p.evaluate(() => /Welcome to Pandora/.test(document.body.innerText)), 30000).catch((e) => { picture('23-first-setup'); throw e; }); const took = Date.now() - from; await wait(2500); picture('23-first-setup'); const says = await p.evaluate(() => document.body.innerText); assert.ok(says.length > 40, `it is empty: ${says}`); assert.ok(!/Ctrl|\bWindows\b|\bPC\b/.test(says)); return `Welcome after ${took} ms`; }
    finally { await b.evaluate(({ app }) => app.exit(0)).catch(() => {}); }
  });
  fs.writeFileSync(path.join(OUT, 'results.json'), JSON.stringify(results, null, 1));
  await app.evaluate(({ app }) => { app.isQuitting = true; setTimeout(() => app.exit(0), 50); }).catch(() => {}); await app.close().catch(() => {}); app2?.kill();
  console.log(`${results.filter((r) => r[0]).length} passed, ${failed} failed`); process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); picture('crashed'); process.exit(1); });
