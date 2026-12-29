// Pandora among other Windows apps, with real key presses and a real mouse: node test/windows.js   (Windows only)
// Alt C then Alt V from another app, dragging a picture onto the Shelf, and one Gallery window however it's opened.
const path = require('path'), fs = require('fs'), os = require('os'), assert = require('assert');
const { spawn } = require('child_process');
const { _electron: electron } = require('@playwright/test');
const koffi = require('koffi');
const { record, VK } = require('../lib/winkeys');

const user = koffi.load('user32.dll');
const send = user.func('uint32_t __stdcall SendInput(uint32_t n, void *inputs, int size)');
const down = user.func('int16_t __stdcall GetAsyncKeyState(int vk)');
const setPos = user.func('bool __stdcall SetCursorPos(int x, int y)');
const under = user.func('void *__stdcall WindowFromPoint(int64_t pt)'), top = user.func('void *__stdcall GetAncestor(void *h, uint32_t how)');
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const key = async (vk, up) => { send(1, record(vk, up), 40); await wait(25); };
const tap = async (mods, vk) => { for (const m of mods) await key(m, false); await key(vk, false); await key(vk, true); for (const m of [...mods].reverse()) await key(m, true); };
const button = (up, right) => { const b = Buffer.alloc(40); b.writeUInt32LE((up ? 4 : 2) * (right ? 4 : 1), 20); send(1, b, 40); };
const nudge = () => { const b = Buffer.alloc(40); b.writeUInt32LE(1, 20); send(1, b, 40); }; // a move of nothing, so the app sees the new place
const move = async (from, to, ms) => { const n = Math.max(1, Math.round(ms / 20)); for (let i = 1; i <= n; i++) { setPos(Math.round(from[0] + (to[0] - from[0]) * i / n), Math.round(from[1] + (to[1] - from[1]) * i / n)); nudge(); await wait(20); } };
const click = async (at) => { setPos(...at); nudge(); await wait(140); button(false); await wait(50); button(true); await wait(150); };
const until = async (what, f, ms = 8000) => { for (let t = Date.now(); ;) { const v = await f(); if (v) return v; if (Date.now() - t > ms) throw new Error(`waited for ${what}`); await wait(60); } };

const home = fs.mkdtempSync(path.join(os.tmpdir(), 'pd-win-')), log = path.join(home, 'target.log'), REPO = path.join(__dirname, '..');
fs.mkdirSync(path.join(home, 'userData'), { recursive: true }); fs.mkdirSync(path.join(home, 'Documents'));
fs.writeFileSync(path.join(home, 'userData', 'settings.json'), JSON.stringify({ welcomed: true, setupDone: true, tourDone: true, helper: 'mneme' }));
const pics = ['a', 'b'].map((n, i) => { const f = path.join(home, `${n}.png`); fs.copyFileSync(path.join(REPO, i ? 'test/fixture-pricing.png' : 'assets/icon.png'), f); return f; });
const said = () => (fs.existsSync(log) ? fs.readFileSync(log, 'utf8') : '');
const target = async (pic) => {
  fs.writeFileSync(log, '');
  const p = spawn('powershell', ['-NoProfile', '-STA', '-ExecutionPolicy', 'Bypass', '-File', path.join(__dirname, 'windows-target.ps1'), log, pic], { stdio: 'inherit' });
  await until('the other app', () => said().includes('ready'), 30000); await wait(500);
  await click([320, 432]); // its title bar: in front, and the words stay selected
  return p;
};

// The windows from the top down, as Windows keeps them.
const P = 'intptr_t', nextWin = user.func(`${P} __stdcall GetWindow(${P} w, uint32_t how)`), topWin = user.func(`${P} __stdcall GetTopWindow(${P} w)`), seenWin = user.func(`bool __stdcall IsWindowVisible(${P} w)`);
const inOrder = () => { const o = []; for (let h = topWin(0), i = 0; h && i < 400; h = nextWin(h, 2), i++) if (seenWin(h)) o.push(String(h)); return o; };
let failed = 0;
const SCALE = Number(process.env.PD_SCALE) || 1; // Windows' own scaling, for the pulls: PD_SCALE=1.25 PD_ONLY=pull
const only = process.env.PD_ONLY && new RegExp(process.env.PD_ONLY); // PD_ONLY="picker|Alt V" runs just those
const t = async (name, f) => { if (only && !only.test(name)) return; try { await f(); console.log('  ✓', name); } catch (e) { failed++; console.log('  ✗', name, '\n     ', e.message, '\n     ', await trail().catch(() => '')); } };
let trail = async () => ''; // what the Shelf went through and what the other app saw, for a test that failed

(async () => {
  let other = await target(pics[0]);
  const app = await electron.launch({ args: SCALE === 1 ? [REPO] : [REPO, `--force-device-scale-factor=${SCALE}`], cwd: REPO, env: { ...process.env, PANDORA_TEST_HOME: home, PANDORA_TEST_KEYS: '1' } });
  const shelf = await until('the Shelf', () => app.windows().find((p) => p.url().includes('mneme.html')), 30000);
  await shelf.waitForLoadState(); await wait(6500);
  const state = () => shelf.evaluate(() => document.documentElement.dataset.shelf);
  // The open Shelf's "…" menu, with the real mouse. Gives back where the choice was.
  const more = async (name) => { await click(await place(shelf.getByRole('button', { name: 'More', exact: true }))); await wait(500); const at = await place(shelf.getByRole('menuitem', { name: new RegExp(`^${name}`) })); await click(at); return at; };
  const saves = () => { const f = path.join(home, 'Documents', 'Pandora', 'pandora.json'); return fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')).items : []; };
  const clip = (x) => app.evaluate(({ clipboard }, v) => (v === undefined ? clipboard.readText() : clipboard.writeText(v)), x);
  const box = () => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().find((w) => /mneme\.html/.test(w.webContents.getURL())).getBounds());
  const place = async (l) => { const b = await box(), r = await l.boundingBox(); return [Math.round((b.x + r.x + r.width / 2) * SCALE), Math.round((b.y + r.y + r.height / 2) * SCALE)]; };
  await shelf.evaluate(() => { const h = document.documentElement, l = window.trail = []; new MutationObserver(() => l.push(`${Math.round(performance.now())} ${h.dataset.shelf}`)).observe(h, { attributes: true, attributeFilter: ['data-shelf'] });
    for (const k of ['dragenter', 'drop', 'pointerdown', 'click', 'blur', 'visibilitychange']) window.addEventListener(k, (e) => l.push(`${Math.round(performance.now())} ${k} ${e.target && e.target.closest ? (e.target.closest('button') || e.target).getAttribute('aria-label') || '' : document.visibilityState}`), true);
    for (const k of ['mouseenter', 'mouseleave']) document.documentElement.addEventListener(k, () => l.push(`${Math.round(performance.now())} ${k}`)); });
  // When its window was out of sight, changed size, and was told that the mouse is there: the last few, by the page's clock.
  await app.evaluate(({ BrowserWindow }) => { const w = BrowserWindow.getAllWindows().find((x) => /mneme\.html/.test(x.webContents.getURL())), l = globalThis.windowTrail = [], c = w.webContents; let last;
    for (const [o, k, say] of [[w, 'setOpacity', (v) => (v ? 'seen' : 'hidden')], [w, 'setBounds', (b) => b.width], [w, 'setIgnoreMouseEvents', (v) => (v ? 'through' : 'solid')], [c, 'send', (n, v) => (n === 'mneme:over' && v !== last ? `over ${last = v}` : '')], [c, 'capturePage', () => 'capture']]) {
      const was = o[k].bind(o); o[k] = (...a) => { const t = say(...a); if (t) l.push([Date.now(), t]); return was(...a); }; } });
  const windowTrail = async () => { const zero = await shelf.evaluate(() => performance.timeOrigin); return (await app.evaluate(() => globalThis.windowTrail.slice(-24))).map(([t, x]) => `${Math.round(t - zero)} ${x}`); };
  trail = async () => JSON.stringify([await windowTrail(), await shelf.evaluate(() => [Math.round(performance.now()), ...window.trail.slice(-18)]), said().trim().split('\n').slice(-4), await box(), saves().map((x) => x.title)]);
  await click([320, 432]);
  await t('at rest it covers only its own bar', async () => { await until('rest', async () => (await state()) === 'bar', 12000); await wait(500);
    const b = await box(), hwnd = await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().find((w) => /mneme\.html/.test(w.webContents.getURL())).getNativeWindowHandle().readBigUInt64LE().toString());
    const at = (y) => String(koffi.address(top(under((BigInt(y) << 32n) | BigInt(b.x + 80)), 2))); console.log('     ', JSON.stringify(b));
    assert.strictEqual(at(b.y + 3), hwnd, 'the bar is not there for the mouse'); assert.notStrictEqual(at(b.y + 20), hwnd, 'it takes clicks below its bar'); });

  await t('Alt C is off until it is turned on: the keys go to the app in front', async () => {
    await clip('before'); await tap([VK.LALT], VK.C); await wait(900);
    assert.strictEqual(await clip(), 'before'); assert.strictEqual(saves().length, 0); assert.strictEqual(await state(), 'bar');
    await shelf.evaluate(() => window.pandora.setSetting('copyShortcut', 'Alt+C')); await tap([], 0x1b); await wait(300);
    const at = other; other = await target(pics[0]); at.kill(); await wait(700); await click([320, 432]); // two clicks close together on a title bar fill the screen with it
  });
  await t('Alt C: copied and saved in one press, nothing typed, no menu, even with V right behind it', async () => {
    await clip('before');
    await key(VK.LALT, false); await key(VK.C, false); await key(VK.C, true); await key(0x56, false); await key(0x56, true); await wait(80); await key(VK.LALT, true);
    await until('the save', () => saves().length === 1);
    assert.strictEqual(await clip(), 'Words from another app');
    assert.match(JSON.stringify(saves()[0]), /Words from another app/);
    await until('saved', async () => (await state()) === 'saved'); await wait(600); assert.strictEqual(await state(), 'saved', 'V behind it saved it twice');
    assert.ok(!/menu|text:/.test(said()), `the other app noticed: ${said()}`);
    for (const k of [VK.ALT, VK.CTRL, VK.SHIFT]) assert.ok(!(down(k) & 0x8000), 'no key is left down');
  });
  await t('Alt V saves what is already copied', async () => {
    await wait(1500); await clip('Copied by hand'); await tap([VK.LALT], 0x56); await until('the save', () => saves().length === 2);
    await wait(300); assert.ok(!/menu|text:/.test(said()), `the other app noticed: ${said()}`);
  });
  await t('a comment right after saving: it stays while someone types, and goes on that save', async () => {
    await wait(1500); const n = saves().length; await clip('Something to talk about'); await tap([VK.LALT], 0x56); await until('the save', () => saves().length === n + 1);
    await until('saved', async () => (await state()) === 'saved'); await wait(700); await click(await place(shelf.locator('[data-saved-look] input'))); await wait(300);
    await tap([], 0x48); await tap([], 0x49); await wait(6000);
    assert.strictEqual(await shelf.locator('[data-saved-look] input').inputValue(), 'hi', 'it went, or the keys went elsewhere');
    await tap([], 0x0d); await until('the comment', () => saves().some((x) => /Something to talk about/.test(JSON.stringify(x)) && x.comments?.[0]?.text === 'hi'));
    await click([320, 432]); await until('rest', async () => (await state()) === 'bar', 12000);
  });
  await t('a new copy brings nothing out, and the mouse passing by neither', async () => {
    await until('rest', async () => (await state()) === 'bar', 12000); const b = await until('the small window', async () => { const x = await box(); return x.width < 200 && x; }), n = saves().length; await wait(400);
    await clip('Something new'); await wait(1200); assert.strictEqual(await state(), 'bar', 'a copy brought it out');
    setPos(b.x + 80, b.y + 2); nudge(); await wait(200); await move([b.x + 80, b.y + 2], [320, 432], 120); await wait(900); assert.strictEqual(await state(), 'bar', 'passing by brought it out');
    await move([320, 432], [b.x + 80, b.y + 2], 200); await until('the tab', async () => (await state()) === 'tab', 3000); setPos(320, 432); nudge(); assert.strictEqual(saves().length, n);
  });
  await t('nothing moves on the bar at rest, also when the mouse comes back while it is only just folding', async () => {
    let dx = 60; // never twice to the same pixel: Chromium tells a page nothing about a move that ends where the last one did
    for (const early of [0, 400, 0]) {
      const b = await until('the small window', async () => { const x = await box(); return x.width < 200 && x; }, 12000); await wait(early); dx += 7; await move([320, 432], [b.x + dx, b.y + 2], 200);
      await until('the tab', async () => (await state()) === 'tab', 3000); await wait(400); setPos(320, 432); nudge(); await until('rest', async () => (await state()) === 'bar', 12000); await wait(500);
      assert.strictEqual(await shelf.evaluate(() => document.getAnimations().filter((a) => a.playState === 'running').length), 0, 'something still moves at rest');
    }
  });
  await t('collecting: the cross saves nothing, Save keeps them as one card', async () => {
    const n = saves().length, go = async () => { await tap([VK.LCTRL, VK.LALT], VK.DOWN); await until('the open Shelf', async () => (await state()) === 'open'); await wait(700); await more('Collect several copies'); await until('the tray', async () => (await state()) === 'collect'); await wait(700); await click([320, 432]); };
    const three = async () => { for (const x of ['one', 'two', 'three']) { await clip(`batch ${x}`); await wait(1500); } await shelf.getByRole('button', { name: 'Save 3' }).waitFor({ timeout: 4000 }); };
    await go(); await three(); assert.strictEqual(saves().length, n, 'saved before anyone said so');
    await click(await place(shelf.getByRole('button', { name: /^Cancel/ }))); await wait(1200); assert.strictEqual(saves().length, n, 'the cross saved them');
    await wait(3000); await clip('between'); await go(); await three(); await click(await place(shelf.getByRole('button', { name: 'Save 3' }))); await until('three saves', () => saves().length === n + 3); await wait(5500);
  });
  await t('right click on a clip: the menu is there, whole, and the Shelf stays', async () => {
    await tap([VK.LCTRL, VK.LALT], VK.DOWN); await until('the open Shelf', async () => (await state()) === 'open'); await wait(900);
    const c = await place(shelf.locator('[data-clip]').first()); setPos(...c); nudge(); await wait(200); button(false, true); await wait(60); button(true, true); await wait(700);
    const m = await shelf.locator('[role=menu]').boundingBox(), v = await shelf.evaluate(() => [innerWidth, innerHeight]);
    assert.ok(m && m.x >= 0 && m.y >= 0 && m.x + m.width <= v[0] && m.y + m.height <= v[1], JSON.stringify([m, v])); assert.strictEqual(await state(), 'open');
    const n = saves().length; await click(await place(shelf.getByRole('menuitem', { name: 'Delete' }))); await until('Trash', () => saves().length === n - 3); // the newest is the card of three
    assert.strictEqual(await state(), 'open');
    await click(await place(shelf.getByRole('button', { name: 'Undo' }))); await until('back', () => saves().length === n); await click([320, 432]); await wait(700);
  });
  await t('nothing selected: the clipboard stays as it was, and the Shelf says so', async () => {
    const was = saves().length;
    await click([300, 505]); await clip('kept'); await tap([VK.LALT], VK.C);
    await until('the message', async () => (await state()) === 'none'); assert.strictEqual(await clip(), 'kept'); assert.strictEqual(saves().length, was, 'it saved the old copy again');
  });
  await t('a command in a terminal keeps running', async () => {
    const c = spawn('conhost.exe', ['cmd.exe', '/c', 'ping -n 60 127.0.0.1'], { windowsHide: false, detached: true }); let over = false; c.on('exit', () => { over = true; });
    await wait(2500); await tap([VK.LALT], VK.C); await wait(1500);
    const front = require('../lib/winkeys').frontApp(); c.kill();
    assert.match(front.cls, /Console|CASCADIA/, `the terminal was not in front, ${front.cls} was`); assert.ok(!over, 'the command was stopped');
  });

  await t('dragging a picture onto the open Shelf: it stays, saves, and closes at the next click elsewhere', async () => {
    await wait(3500); await click([320, 432]); await tap([VK.LCTRL, VK.LALT], VK.DOWN); await until('the open Shelf', async () => (await state()) === 'open'); await wait(700);
    const n = saves().length, b = await box(), from = [130, 590], to = [b.x + Math.round(b.width / 2), b.y + 150];
    setPos(...from); nudge(); await wait(100); button(false); await wait(250);
    await move(from, [from[0] + 40, from[1] - 20], 900); assert.strictEqual(await state(), 'open', 'closed as the drag began');
    await move([from[0] + 40, from[1] - 20], to, 1500); await wait(400); assert.strictEqual(await state(), 'open', 'closed on the way'); button(true);
    if (!/drag/.test(said())) console.log('      the other app never saw the press; there:', JSON.stringify(inOrder().slice(0, 6)));
    await until('the save', () => saves().length === n + 1); await wait(1800); assert.strictEqual(await state(), 'open', 'closed after the drop');
    await click([320, 432]); await until('closing', async () => (await state()) !== 'open', 3000);
  });
  await t('a click elsewhere closes the open Shelf', async () => {
    await wait(1500); await tap([VK.LCTRL, VK.LALT], VK.DOWN); await until('the open Shelf', async () => (await state()) === 'open'); await wait(500);
    await click([320, 432]); await until('closing', async () => (await state()) !== 'open', 1500);
  });
  await t('dragging to the resting bar opens it and saves', async () => {
    other.kill(); other = await target(pics[1]);
    await until('rest', async () => (await state()) === 'bar', 12000); await wait(700);
    const n = saves().length, b = await box(), from = [130, 590], top = [b.x + Math.round(b.width / 2) + 60, b.y + 1];
    setPos(...from); nudge(); await wait(100); button(false); await wait(250); await move(from, top, 1200);
    for (let i = 0; i < 20; i++) { nudge(); await wait(30); }
    assert.notStrictEqual(await state(), 'bar', 'the bar did not open'); await move(top, [top[0] - 40, top[1] + 28], 300); await wait(300); button(true);
    await until('the save', () => saves().length === n + 1);
  });

  await t('one Gallery window, however it is opened', async () => {
    const G = () => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().filter((w) => /gallery\.html/.test(w.webContents.getURL())).map((w) => ({ id: w.id, seen: w.isVisible() && !w.isMinimized(), front: w.isFocused(), max: w.isMaximized() })));
    const set = (what) => app.evaluate(({ BrowserWindow }, x) => BrowserWindow.getAllWindows().find((w) => /gallery\.html/.test(w.webContents.getURL()))[x](), what);
    const viaShelf = async (twice) => {
      if ((await state()) !== 'open') await tap([VK.LCTRL, VK.LALT], VK.DOWN);
      await until('the open Shelf', async () => (await state()) === 'open'); await wait(700);
      const at = await place(shelf.getByRole('button', { name: 'Open Pandora', exact: true })); await click(at); if (twice) await click(at); await wait(1500);
    };
    await viaShelf(true); const first = await until('the Gallery', async () => { const g = await G(); return g.length && g[0].seen && g; }, 15000); assert.strictEqual(first.length, 1);
    const same = async (how) => { const g = await G(); console.log('     ', how, JSON.stringify(g)); assert.deepStrictEqual(g.map((x) => x.id), [first[0].id], how); assert.ok(g[0].seen && g[0].front, `${how}: not in front`); return g[0]; };
    await same('opened for the first time'); await click([320, 432]); await viaShelf(); await same('behind another app');
    await set('minimize'); await wait(600); await viaShelf(); await same('minimised');
    await set('maximize'); await wait(600); await viaShelf(); assert.ok((await same('maximised')).max, 'it lost its size');
    await set('minimize'); await wait(600); await viaShelf(); assert.ok((await same('maximised, then minimised')).max, 'it lost its size');
    await tap([VK.LCTRL, VK.LALT], VK.DOWN); await wait(900); await shelf.locator('[data-clip]').first().locator('[data-go]').focus(); await shelf.keyboard.press(' '); await wait(900);
    await click(await place(shelf.getByRole('button', { name: /Show in Pandora/ }))); await wait(1000); await same('Show in Pandora');
    const again = spawn(require('electron'), [REPO], { env: { ...process.env, PANDORA_TEST_HOME: home, PANDORA_TEST_KEYS: '1' } }); await new Promise((r) => { again.on('exit', r); setTimeout(r, 15000); }); await wait(4500);
    assert.strictEqual((await G()).length, 1, 'starting Pandora again made another window');
  });

  await t('the resting Shelf opens over a full-size Gallery too', async () => {
    await app.evaluate(({ BrowserWindow }) => { const g = BrowserWindow.getAllWindows().find((w) => /gallery\.html/.test(w.webContents.getURL())); g.show(); g.maximize(); g.focus(); });
    setPos(320, 432); nudge(); await until('rest', async () => (await state()) === 'bar', 12000); await wait(800);
    const b = await box(); await move([320, 432], [b.x + 80, b.y + 2], 200); await until('the tab', async () => /tab/.test(await state()), 3000); await wait(900);
    await click(await place(shelf.locator('.pd-pull'))); await until('the open Shelf', async () => (await state()) === 'open', 2000); await wait(500);
    await click([320, 500]); await until('closing', async () => (await state()) !== 'open', 2000);
  });
  await t('bold words in a note stand exactly on the plain ones under them, in every font and size', async () => {
    const g = app.windows().find((x) => /gallery\.html/.test(x.url())); await app.evaluate(({ BrowserWindow }) => { const w = BrowserWindow.getAllWindows().find((x) => /gallery\.html/.test(x.webContents.getURL())); w.show(); w.focus(); });
    await g.keyboard.press('Escape'); await g.locator('button[aria-label="Notes"]').first().click(); await g.getByRole('button', { name: /New note/ }).first().click(); await g.locator('.pd-under').first().waitFor({ state: 'attached' }); await wait(600);
    await g.keyboard.insertText('**Ship it before Friday**, then **AV Tokyo WAVE office 1,234.50** and plain words. **Someone always makes a whole paragraph bold, and it has to break its lines in the very same places as the letters under it, every single time.** The **end**');
    for (const font of ['sans', 'serif', 'mono']) for (const size of ['s', 'm', 'l']) {
      await g.evaluate((x) => window.pandora.setSetting('notes', x), { font, size }); await wait(400);
      const r = await g.evaluate(() => {
        const under = document.querySelector('.pd-under'), plain = document.createElement('span'); plain.className = under.className; plain.textContent = under.textContent; under.parentElement.append(plain);
        const spots = (root) => { const out = [], walk = document.createTreeWalker(root, 4), range = document.createRange(); for (let n = walk.nextNode(); n; n = walk.nextNode()) for (let k = 0; k < n.length; k++) { range.setStart(n, k); range.setEnd(n, k + 1); const b = [...range.getClientRects()].pop(); if (/\S/.test(n.data[k])) out.push([b.left, b.top]); } return out; };
        const a = spots(under), b = spots(plain); plain.remove();
        return { letters: a.length, bold: under.querySelectorAll('[data-l]').length, off: Math.max(...a.map((x, k) => Math.abs(x[0] - b[k][0]))), line: Math.max(...a.map((x, k) => Math.abs(x[1] - b[k][1]))) };
      });
      console.log('     ', font, size, JSON.stringify(r)); assert.ok(r.bold > 150, 'nothing is bold'); assert.ok(r.off < 1 && r.line < 6, `${font} ${size}: the letters are off by ${r.off} and ${r.line}`);
    }
  });
  await t('the colour picker: the Shelf folds, a click takes the colour, the Shelf comes back with it', async () => {
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().filter((w) => /gallery\.html/.test(w.webContents.getURL())).forEach((w) => w.close())); await wait(600);
    await click([320, 432]); await until('rest', async () => (await state()) === 'bar', 12000); await tap([VK.LCTRL, VK.LALT], VK.DOWN); await until('the open Shelf', async () => (await state()) === 'open'); await wait(700);
    await more('Pick a colour');
    const seen = () => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().filter((w) => /grab/.test(w.webContents.getURL()) && w.isVisible()).length);
    await until('the picker', async () => (await seen()) === 1); await wait(400); await click([180, 590]); // the purple patch
    await until('the picker to go', async () => (await seen()) === 0); await wait(700);
    assert.strictEqual(await clip(), '#800080'); assert.strictEqual(await state(), 'saved'); await shelf.getByText('#800080', { exact: true }).first().waitFor({ timeout: 2000 }); assert.strictEqual(saves()[0].text, '#800080', 'it was not kept');
  });
  await t('nothing stays in front of the Shelf', async () => {
    await click([320, 432]); await until('rest', async () => (await state()) === 'bar', 12000);
    const hwnd = await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().find((w) => /mneme\.html/.test(w.webContents.getURL())).getNativeWindowHandle().readBigUInt64LE().toString());
    const b = await box(), above = () => { const o = inOrder(); return o.indexOf(hwnd) < o.indexOf(cover); };
    const cover = await app.evaluate(({ BrowserWindow }, b) => { const w = global.cover = new BrowserWindow({ x: b.x - 100, y: 0, width: 500, height: 200, frame: false, alwaysOnTop: true, title: 'cover' }); w.setAlwaysOnTop(true, 'screen-saver'); w.moveTop(); return w.getNativeWindowHandle().readBigUInt64LE().toString(); }, b);
    try {
      console.log('     ', above() ? 'never covered' : 'covered, waiting'); await until('the Shelf in front again', above, 4000);
      const hit = (y) => String(koffi.address(top(under((BigInt(b.y + y) << 32n) | BigInt(b.x + 80)), 2))) === hwnd; console.log('     ', 'there for the mouse at', [0, 1, 2, 3, 4, 5, 6, 20].filter(hit).join(' '));
      await tap([VK.LCTRL, VK.LALT], VK.DOWN); await until('the open Shelf', async () => (await state()) === 'open'); await wait(700); assert.ok(above(), 'open, it is behind');
    } finally { await app.evaluate(() => { global.cover.destroy(); }); await click([320, 432]); }
  });
  await t('several at once: pictures as files and words as text, and several files save in one press', async () => {
    const winkeys = require('../lib/winkeys');
    await tap([VK.LCTRL, VK.LALT], VK.DOWN); await until('the open Shelf', async () => (await state()) === 'open'); await wait(700);
    await tap([VK.LCTRL], 0x41); await wait(300); const n = await shelf.locator('[data-clip][data-picked]').count(); console.log('     ', JSON.stringify(await shelf.evaluate(async () => [(await window.pandora.mneme.get()).length, [...document.querySelectorAll('[data-view=open] [data-clip]')].map((c) => c.innerText.slice(0, 30) + (c.dataset.picked ? '*' : ''))]))); await tap([VK.LCTRL], VK.C); await wait(800);
    const f = await winkeys.files(), words = await clip(); console.log('     ', n, f.length, JSON.stringify(words).slice(0, 160));
    assert.ok(n > 2 && f.length >= 1 && f.every((x) => fs.existsSync(x)), 'the pictures are not there as files'); assert.match(words, /Copied by hand/);
    // Share, from the tray: one zip on the clipboard, with the pictures and one file of words in it
    await shelf.getByRole('button', { name: 'Share all' }).click(); await shelf.getByRole('menuitem', { name: 'Copy as one zip' }).click(); await wait(1500);
    const zip = await winkeys.files(), inside = zip[0] ? require('../lib/zip').listZip(zip[0]).map((x) => x.name) : []; console.log('     ', JSON.stringify([zip, inside]));
    assert.ok(zip.length === 1 && zip[0].endsWith('.zip') && inside.includes('Notes and links.txt') && inside.length > 1, 'Share did not leave a zip on the clipboard');
    await click([320, 432]); await wait(1500);
    const more = [1, 2, 3].map((k) => { const to = path.join(home, `more-${k}.png`); fs.copyFileSync(pics[0], to); fs.appendFileSync(to, String(k)); return to; }), was = saves().length;
    const own = await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].getNativeWindowHandle().readBigInt64LE().toString());
    await app.evaluate(async (_, x) => { await process.mainModule.require('./lib/winkeys').put(BigInt(x.own), x.more, ''); }, { own, more });
    await tap([VK.LALT], 0x56); await until('three saves', () => saves().length === was + 3, 15000);
  });
  await t('a video and a sound copied as files: one press saves them, and they copy back as files', async () => {
    await wait(5200); await click([320, 432]); const n = saves().length, files = ['clip.mp4', 'memo.mp3'].map((f) => { const to = path.join(home, `My ${f}`); fs.copyFileSync(path.join(REPO, 'test', 'fixtures', f), to); return to; });
    const own = await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].getNativeWindowHandle().readBigInt64LE().toString());
    await app.evaluate(async (_, x) => { await process.mainModule.require('./lib/winkeys').put(BigInt(x.own), x.files, ''); }, { own, files });
    await tap([VK.LALT], 0x56); await until('two saves', () => saves().length === n + 2, 20000);
    const got = saves().slice(0, 2), v = got.find((x) => x.media === 'video'), a = got.find((x) => x.media === 'sound'); console.log('     ', JSON.stringify([v, a]).slice(0, 700));
    assert.ok(v && v.image && Math.round(v.length) === 3 && v.width === 320 && !v.cant, 'the video has no picture or length'); assert.ok(a && a.wave.length === 64 && Math.round(a.length) === 4, 'the sound has no shape or length'); assert.strictEqual(v.title, 'My clip');
    await shelf.evaluate((id) => window.pandora.copyItem(id), v.id); const f = await require('../lib/winkeys').files(); assert.ok(f.length === 1 && /\.mp4$/.test(f[0]) && fs.statSync(f[0]).size === fs.statSync(files[0]).size, JSON.stringify(f));
    const dropped = await shelf.evaluate(() => { const i = document.createElement('input'); i.type = 'file'; i.id = 'zz'; document.body.append(i); return true; }); assert.ok(dropped); await shelf.setInputFiles('#zz', files[1]);
    assert.strictEqual(path.normalize(await shelf.evaluate(() => window.pandora.pathOf(document.getElementById('zz').files[0]))), path.normalize(files[1])); await shelf.evaluate(() => document.getElementById('zz').remove());
  });
  await t('pulling the bar opens the Shelf, pushing it shuts it', async () => {
    await click([320, 432]); await until('rest', async () => (await state()) === 'bar', 12000); await wait(600);
    const b = await box(); setPos(Math.round((b.x + 80) * SCALE), Math.round((b.y + 2) * SCALE)); nudge(); await until('the tab', async () => /tab/.test(await state())); await wait(900);
    const pull = shelf.locator('.pd-pull'); let p = await place(pull); setPos(...p); nudge(); await wait(200); button(false); await move(p, [p[0], p[1] + 170], 500); button(true); await wait(900); assert.strictEqual(await state(), 'open');
    p = await place(pull); setPos(...p); nudge(); await wait(200); button(false); await move(p, [p[0], p[1] - 190], 500); button(true); await wait(900); assert.notStrictEqual(await state(), 'open');
  });
  // Himang, 2026-12-24: "try to pull the shelf down". Only a strip on the tab's edge took hold; from anywhere else the pull shut it.
  await t('a pull opens it from anywhere on the resting bar and the tab, and beside them', async () => {
    const go = (x, y) => { setPos(Math.round(x * SCALE), Math.round(y * SCALE)); nudge(); }, bad = [];
    for (const [what, dx, y] of [['bar', 0, 3], ['bar', -80, 3], ['tab', 0, 34], ['tab', 60, 46], ['tab', -60, 52], ['tab', 0, 68], ['tab', 182, 30], ['bar', 86, 3], ['tab', 80, 30], ['tab', -80, 30]]) {
      go(256, 700); await until('rest', async () => (await state()) === 'bar' && (await box()).width < 200, 15000); await wait(700);
      const b = await box(), x = b.x + b.width / 2;
      if (what === 'tab') { go(x, b.y + 2); await until('the tab', async () => (await state()) === 'tab'); await wait(800); }
      go(x + dx, b.y + y); await wait(what === 'tab' ? 200 : 60); button(false); await wait(60);
      await move([(x + dx) * SCALE, (b.y + y) * SCALE], [(x + dx) * SCALE, (b.y + y + 400) * SCALE], 500); await wait(500);
      const held = await state(); button(true); await wait(900); const end = await state();
      if (held !== 'open' || end !== 'open') bad.push(`${what} at ${dx},${y}: ${held}, then ${end}`);
      if (end === 'open') await shelf.keyboard.press('Escape');
    }
    assert.deepStrictEqual(bad, []);
  });
  await t('a screen change or Alt F4 can’t take the Shelf away', async () => {
    const win = (f) => app.evaluate(({ BrowserWindow }, how) => { const w = BrowserWindow.getAllWindows().find((x) => /mneme\.html/.test(x.webContents.getURL())); if (how === 'move') w.setBounds({ ...w.getBounds(), x: 40, y: 200 }); if (how === 'close') w.close(); return { ...w.getBounds(), seen: w.isVisible() }; }, f);
    setPos(320, 700); nudge(); await until('rest', async () => (await state()) === 'bar' && (await box()).width < 200, 15000); await wait(600);
    const was = await win(); await win('move'); await until('its place', async () => { const b = await win(); return Math.abs(b.x - was.x) < 3 && Math.abs(b.y - was.y) < 3; }, 6000);
    await tap([VK.LCTRL, VK.LALT], VK.DOWN); await until('the open Shelf', async () => (await state()) === 'open'); await wait(500); await win('close');
    await until('rest', async () => (await state()) === 'bar', 8000); assert.ok((await win()).seen, 'it is gone');
  });
  await t('“Saved to Shelf” stays while its bar is held, and pulls down into the open Shelf', async () => {
    setPos(320, 432); nudge(); await until('rest', async () => (await state()) === 'bar', 15000);
    await clip('Pulled down'); await tap([VK.LALT], 0x56); await until('the message', async () => (await state()) === 'saved'); await wait(900);
    const p = await place(shelf.locator('.pd-pull')); setPos(...p); nudge(); await wait(200); button(false); await wait(5600); assert.strictEqual(await state(), 'saved', 'it left while held');
    await move(p, [p[0], p[1] + 170], 500); button(true); await wait(900); assert.strictEqual(await state(), 'open');
    await shelf.keyboard.press('Escape');
  });
  await t('after a long rest: however late its first picture is, the old bar never shows in the wrong place', async () => {
    const gdi = koffi.load('gdi32.dll'), kern = koffi.load('kernel32.dll'), nt = koffi.load('ntdll.dll'), dc = user.func('intptr_t __stdcall GetDC(intptr_t w)')(0), pixel = gdi.func('uint32_t __stdcall GetPixel(intptr_t dc, int x, int y)');
    const get = kern.func('intptr_t __stdcall OpenProcess(uint32_t access, bool inherit, uint32_t pid)'), trim = kern.func('bool __stdcall K32EmptyWorkingSet(intptr_t p)'), stop = nt.func('int __stdcall NtSuspendProcess(intptr_t p)'), go = nt.func('int __stdcall NtResumeProcess(intptr_t p)');
    for (const who of ['GPU', 'Tab', 'none', 'Tab', 'none', 'none']) {
      setPos(320, 432); nudge(); await until('rest', async () => (await state()) === 'bar' && (await box()).width < 200, 15000); await wait(900);
      const all = await app.evaluate(({ app: a, BrowserWindow }) => { const w = BrowserWindow.getAllWindows().find((x) => /mneme\.html/.test(x.webContents.getURL())); return { all: a.getAppMetrics().map((m) => m.pid), GPU: a.getAppMetrics().find((m) => m.type === 'GPU').pid, Tab: w.webContents.getOSProcessId() }; });
      for (const pid of all.all) trim(get(0x1f0fff, false, pid)); // what Windows does with a program nobody used for long
      const b = await box(), wrong = [b.x + b.width / 2 - 550 + 80, b.y + 2], before = pixel(dc, ...wrong), h = who === 'none' ? 0 : get(0x1f0fff, false, all[who]), seen = new Set();
      await move([b.x + 50, b.y + 2], [b.x + 80, b.y + 2], 100); await wait(200); // a hand moves; one lone move to the very pixel it left last can be dropped as a repeat
      if (h) stop(h); // asleep just as it is asked out, and awake again half a second later
      const t0 = Date.now(); while (Date.now() - t0 < 700) { seen.add(pixel(dc, ...wrong)); await wait(8); }
      if (h) go(h);
      for (const t1 = Date.now(); Date.now() - t1 < 900;) { seen.add(pixel(dc, ...wrong)); await wait(8); }
      console.log('     ', who, before, JSON.stringify([...seen])); assert.deepStrictEqual([...seen], [before], `${who}: something showed off to the left`);
      await until('the tab', async () => (await state()) === 'tab' && (await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().find((x) => /mneme\.html/.test(x.webContents.getURL())).getOpacity())) === 1, 4000);
    }
    setPos(320, 432); nudge(); await until('rest', async () => (await state()) === 'bar', 15000);
  });
  await t('one helper window, however often it is switched, opened and shut', async () => {
    const all = () => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().map((w) => w.webContents.getURL().split('/').pop().split('.')[0]).filter((n) => n !== 'gallery').sort());
    for (let i = 0; i < 6; i++) { await tap([VK.LCTRL, VK.LALT], VK.DOWN); await wait(i % 2 ? 90 : 260); }
    assert.deepStrictEqual(await all(), ['mneme']);
    if (process.env.PD_FRAMES) { // what is on the screen while it opens and shuts
      await wait(6000); await app.evaluate(() => { globalThis.pdShots = []; });
      const film = app.evaluate(async ({ desktopCapturer }) => { const end = Date.now() + 2600; while (Date.now() < end) { const t = Date.now(), [x] = await desktopCapturer.getSources({ types: ['screen'], thumbnailSize: { width: 1024, height: 768 } }); globalThis.pdShots.push([t, x.thumbnail]); } return globalThis.pdShots.map(([t, i]) => [t, i.crop({ x: 0, y: 0, width: 1024, height: 680 }).resize({ width: 360 }).toJPEG(45).toString('base64')]); });
      await wait(150); await tap([VK.LCTRL, VK.LALT], VK.DOWN); await wait(1300); await tap([VK.LCTRL, VK.LALT], VK.DOWN);
      for (const [at, b] of await film) console.log(`FRAME ${at} ${b}`);
    }
    await app.evaluate(({ BrowserWindow }) => { globalThis.pdMost = 0; setInterval(() => { const n = BrowserWindow.getAllWindows().filter((w) => /(mneme|widget)\.html/.test(w.webContents.getURL())).length; if (n > globalThis.pdMost) globalThis.pdMost = n; }, 4).unref(); });
    for (const h of ['pyxis', 'mneme', 'none']) { const w = app.windows().find((x) => /gallery|mneme|widget/.test(x.url())); await w.evaluate((v) => { window.pandora.setSetting('helper', v); }, h).catch(() => {}); await wait(350); if (h === 'none') { assert.deepStrictEqual(await all(), []); } else assert.strictEqual((await all()).length, 1); }
    assert.strictEqual(await app.evaluate(() => globalThis.pdMost), 1, 'the Shelf and Bubble were there together');
  });

  other.kill();
  await app.evaluate(({ app: a }) => { a.isQuitting = true; setTimeout(() => a.exit(0), 50); }).catch(() => {});
  console.log(failed ? `${failed} failed` : 'windows: all passed'); process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
