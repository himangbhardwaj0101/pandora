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
const button = (up) => { const b = Buffer.alloc(40); b.writeUInt32LE(up ? 4 : 2, 20); send(1, b, 40); };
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

// Why something is still in front: the windows from the top down, and which way of asking helps.
async function whatIsAbove(app, hwnd, at) {
  const P = 'intptr_t', next = user.func(`${P} __stdcall GetWindow(${P} w, uint32_t how)`), first = user.func(`${P} __stdcall GetTopWindow(${P} w)`), ex = user.func(`${P} __stdcall GetWindowLongPtrW(${P} w, int n)`), seen = user.func(`bool __stdcall IsWindowVisible(${P} w)`);
  const order = () => { const o = []; for (let h = first(0), i = 0; h && i < 300 && o.length < 8; h = next(h, 2), i++) if (seen(h)) o.push(`${h}${String(h) === hwnd ? '*' : ''}:${Number(ex(h, -20)).toString(16)}`); return o.join(' '); };
  const out = [`shelf ${hwnd}, on the point ${at()}`, order()];
  const ways = {
    state: (w) => [w.isVisible(), w.isAlwaysOnTop(), w.getOpacity()], raise: (w, m) => String(m.raise(w.getNativeWindowHandle().readBigInt64LE())), moveTop: (w) => w.moveTop(),
    again: (w) => { w.setAlwaysOnTop(false); w.setAlwaysOnTop(true, 'pop-up-menu'); }, screen: (w) => { w.setAlwaysOnTop(true, 'screen-saver'); w.moveTop(); }, reshow: (w) => { w.hide(); w.showInactive(); },
  };
  for (const [name, f] of Object.entries(ways)) {
    const r = await app.evaluate(({ BrowserWindow }, f) => { try { return eval(`(${f})`)(BrowserWindow.getAllWindows().find((x) => /mneme/.test(x.webContents.getURL())), process.mainModule.require('./lib/winkeys')); } catch (e) { return String(e); } }, String(f));
    await wait(300); out.push(`${name} ${JSON.stringify(r)}: ${at() === hwnd ? 'IN FRONT' : 'behind'}, ${order()}`);
  }
  return out.join('\n       ');
}
let failed = 0;
const only = process.env.PD_ONLY && new RegExp(process.env.PD_ONLY); // PD_ONLY="picker|Alt V" runs just those
const t = async (name, f) => { if (only && !only.test(name)) return; try { await f(); console.log('  ✓', name); } catch (e) { failed++; console.log('  ✗', name, '\n     ', e.message, '\n     ', await trail().catch(() => '')); } };
let trail = async () => ''; // what the Shelf went through and what the other app saw, for a test that failed

(async () => {
  let other = await target(pics[0]);
  const app = await electron.launch({ args: [REPO], cwd: REPO, env: { ...process.env, PANDORA_TEST_HOME: home, PANDORA_TEST_KEYS: '1' } });
  const shelf = await until('the Shelf', () => app.windows().find((p) => p.url().includes('mneme.html')), 30000);
  await shelf.waitForLoadState(); await wait(6500);
  const state = () => shelf.evaluate(() => document.documentElement.dataset.shelf);
  const saves = () => { const f = path.join(home, 'Documents', 'Pandora', 'pandora.json'); return fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')).items : []; };
  const clip = (x) => app.evaluate(({ clipboard }, v) => (v === undefined ? clipboard.readText() : clipboard.writeText(v)), x);
  const box = () => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().find((w) => /mneme/.test(w.webContents.getURL())).getBounds());
  const place = async (l) => { const b = await box(), r = await l.boundingBox(); return [Math.round(b.x + r.x + r.width / 2), Math.round(b.y + r.y + r.height / 2)]; };
  await shelf.evaluate(() => { const h = document.documentElement, l = window.trail = []; new MutationObserver(() => l.push(`${Math.round(performance.now())} ${h.dataset.shelf}`)).observe(h, { attributes: true, attributeFilter: ['data-shelf'] });
    for (const k of ['dragenter', 'drop', 'pointerdown', 'click', 'blur', 'visibilitychange']) window.addEventListener(k, (e) => l.push(`${Math.round(performance.now())} ${k} ${e.target && e.target.closest ? (e.target.closest('button') || e.target).getAttribute('aria-label') || '' : document.visibilityState}`), true); });
  trail = async () => JSON.stringify([await shelf.evaluate(() => [Math.round(performance.now()), ...window.trail.slice(-18)]), said().trim().split('\n').slice(-4), await box(), saves().map((x) => x.title)]);
  await click([320, 432]);
  await t('at rest it covers only its own bar', async () => { await until('rest', async () => (await state()) === 'bar', 12000); await wait(500);
    const b = await box(), hwnd = await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().find((w) => /mneme/.test(w.webContents.getURL())).getNativeWindowHandle().readBigUInt64LE().toString());
    const at = (y) => String(koffi.address(top(under((BigInt(y) << 32n) | BigInt(b.x + 80)), 2))); console.log('     ', JSON.stringify(b));
    assert.strictEqual(at(b.y + 3), hwnd, 'the bar is not there for the mouse'); assert.notStrictEqual(at(b.y + 20), hwnd, 'it takes clicks below its bar'); });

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
  await t('nothing selected: the clipboard stays as it was, and the Shelf says so', async () => {
    await click([300, 505]); await clip('kept'); await tap([VK.LALT], VK.C);
    await until('the message', async () => (await state()) === 'none'); assert.strictEqual(await clip(), 'kept'); assert.strictEqual(saves().length, 2, 'it saved the old copy again');
  });
  await t('a command in a terminal keeps running', async () => {
    const c = spawn('conhost.exe', ['cmd.exe', '/c', 'ping -n 60 127.0.0.1'], { windowsHide: false, detached: true }); let over = false; c.on('exit', () => { over = true; });
    await wait(2500); await tap([VK.LALT], VK.C); await wait(1500);
    const front = require('../lib/winkeys').frontApp(); c.kill();
    assert.match(front.cls, /Console|CASCADIA/, `the terminal was not in front, ${front.cls} was`); assert.ok(!over, 'the command was stopped');
  });

  await t('dragging a picture onto the open Shelf: it stays, saves, and closes at the next click elsewhere', async () => {
    await wait(3500); await click([320, 432]); await tap([VK.LCTRL, VK.LSHIFT], 0x4d); await until('the open Shelf', async () => (await state()) === 'open'); await wait(700);
    const n = saves().length, b = await box(), from = [130, 590], to = [b.x + Math.round(b.width / 2), b.y + 150];
    setPos(...from); nudge(); await wait(100); button(false); await wait(250);
    await move(from, [from[0] + 40, from[1] - 20], 900); assert.strictEqual(await state(), 'open', 'closed as the drag began');
    await move([from[0] + 40, from[1] - 20], to, 1500); await wait(400); assert.strictEqual(await state(), 'open', 'closed on the way'); button(true);
    await until('the save', () => saves().length === n + 1); await wait(1800); assert.strictEqual(await state(), 'open', 'closed after the drop');
    await click([320, 432]); await until('closing', async () => (await state()) !== 'open', 3000);
  });
  await t('a click elsewhere closes the open Shelf', async () => {
    await wait(1500); await tap([VK.LCTRL, VK.LSHIFT], 0x4d); await until('the open Shelf', async () => (await state()) === 'open'); await wait(500);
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
    const G = () => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().filter((w) => /gallery/.test(w.webContents.getURL())).map((w) => ({ id: w.id, seen: w.isVisible() && !w.isMinimized(), front: w.isFocused(), max: w.isMaximized() })));
    const set = (what) => app.evaluate(({ BrowserWindow }, x) => BrowserWindow.getAllWindows().find((w) => /gallery/.test(w.webContents.getURL()))[x](), what);
    const viaShelf = async (twice) => {
      if ((await state()) !== 'open') await tap([VK.LCTRL, VK.LSHIFT], 0x4d);
      await until('the open Shelf', async () => (await state()) === 'open'); await wait(700);
      const at = await place(shelf.getByRole('button', { name: 'Open Pandora', exact: true })); await click(at); if (twice) await click(at); await wait(1500);
    };
    await viaShelf(true); const first = await until('the Gallery', async () => { const g = await G(); return g.length && g[0].seen && g; }, 15000); assert.strictEqual(first.length, 1);
    const same = async (how) => { const g = await G(); console.log('     ', how, JSON.stringify(g)); assert.deepStrictEqual(g.map((x) => x.id), [first[0].id], how); assert.ok(g[0].seen && g[0].front, `${how}: not in front`); return g[0]; };
    await click([320, 432]); await viaShelf(); await same('behind another app');
    await set('minimize'); await wait(600); await viaShelf(); await same('minimised');
    await set('maximize'); await wait(600); await viaShelf(); assert.ok((await same('maximised')).max, 'it lost its size');
    await set('minimize'); await wait(600); await viaShelf(); assert.ok((await same('maximised, then minimised')).max, 'it lost its size');
    await tap([VK.LCTRL, VK.LSHIFT], 0x4d); await wait(900); await shelf.locator('[data-clip]').first().locator('[data-go]').focus(); await shelf.keyboard.press(' '); await wait(900);
    await click(await place(shelf.getByRole('button', { name: /Show in Pandora/ }))); await wait(1000); await same('Show in Pandora');
    const again = spawn(require('electron'), [REPO], { env: { ...process.env, PANDORA_TEST_HOME: home, PANDORA_TEST_KEYS: '1' } }); await new Promise((r) => { again.on('exit', r); setTimeout(r, 15000); }); await wait(4500);
    assert.strictEqual((await G()).length, 1, 'starting Pandora again made another window');
  });

  await t('the colour picker: the Shelf folds, a click takes the colour, the Shelf comes back with it', async () => {
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().filter((w) => /gallery/.test(w.webContents.getURL())).forEach((w) => w.close())); await wait(600);
    await click([320, 432]); await until('rest', async () => (await state()) === 'bar', 12000); await tap([VK.LCTRL, VK.LSHIFT], 0x4d); await until('the open Shelf', async () => (await state()) === 'open'); await wait(700);
    await click(await place(shelf.getByRole('button', { name: /colour/i }).first()));
    const seen = () => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().filter((w) => /grab/.test(w.webContents.getURL()) && w.isVisible()).length);
    await until('the picker', async () => (await seen()) === 1); await wait(400); await click([180, 590]); // the purple patch
    await until('the picker to go', async () => (await seen()) === 0); await wait(700);
    assert.strictEqual(await clip(), '#800080'); assert.strictEqual(await state(), 'copied');
  });
  await t('nothing stays in front of the Shelf', async () => {
    await click([320, 432]); await until('rest', async () => (await state()) === 'bar', 12000);
    const hwnd = await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().find((w) => /mneme/.test(w.webContents.getURL())).getNativeWindowHandle().readBigUInt64LE().toString());
    const b = await box(), at = () => String(koffi.address(top(under((BigInt(b.y + 3) << 32n) | BigInt(b.x + 80)), 2)));
    await app.evaluate(({ BrowserWindow }, b) => { const w = global.cover = new BrowserWindow({ x: b.x - 100, y: 0, width: 500, height: 200, frame: false, alwaysOnTop: true, title: 'cover' }); w.setAlwaysOnTop(true, 'screen-saver'); w.moveTop(); }, b);
    await wait(500); console.log('     ', at() === hwnd ? 'never covered' : 'covered, waiting');
    try { await until('the Shelf in front again', () => at() === hwnd, 4000).catch(async (e) => { console.log('     ', await whatIsAbove(app, hwnd, at)); throw e; });
      await tap([VK.LCTRL, VK.LSHIFT], 0x4d); await until('the open Shelf', async () => (await state()) === 'open'); await wait(700);
      assert.strictEqual(String(koffi.address(top(under((BigInt(b.y + 60) << 32n) | BigInt(b.x + 80)), 2))), hwnd, 'open, it is behind');
    } finally { await app.evaluate(() => { global.cover.destroy(); }); await click([320, 432]); }
  });
  await t('several at once: pictures as files and words as text, and several files save in one press', async () => {
    const winkeys = require('../lib/winkeys');
    await tap([VK.LCTRL, VK.LSHIFT], 0x4d); await until('the open Shelf', async () => (await state()) === 'open'); await wait(700);
    await tap([VK.LCTRL], 0x41); await wait(300); const n = await shelf.locator('[data-clip][data-picked]').count(); await tap([VK.LCTRL], VK.C); await wait(800);
    const f = await winkeys.files(), words = await clip(); console.log('     ', n, f.length, JSON.stringify(words).slice(0, 160));
    assert.ok(n > 2 && f.length >= 1 && f.every((x) => fs.existsSync(x)), 'the pictures are not there as files'); assert.match(words, /Copied by hand/);
    await click([320, 432]); await wait(1500);
    const more = [1, 2, 3].map((k) => { const to = path.join(home, `more-${k}.png`); fs.copyFileSync(pics[0], to); fs.appendFileSync(to, String(k)); return to; }), was = saves().length;
    const own = await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].getNativeWindowHandle().readBigInt64LE().toString());
    await app.evaluate(async (_, x) => { await process.mainModule.require('./lib/winkeys').put(BigInt(x.own), x.more, ''); }, { own, more });
    await tap([VK.LALT], 0x56); await until('three saves', () => saves().length === was + 3, 15000);
  });
  await t('pulling the tab opens the Shelf, pushing it shuts it', async () => {
    await click([320, 432]); await until('rest', async () => (await state()) === 'bar', 12000); await wait(600);
    const b = await box(); setPos(b.x + 80, b.y + 2); nudge(); await until('the tab', async () => /tab|copied/.test(await state())); await wait(900);
    const pull = shelf.locator('.pd-pull'); let p = await place(pull); setPos(...p); nudge(); await wait(200); button(false); await move(p, [p[0], p[1] + 170], 500); button(true); await wait(900); assert.strictEqual(await state(), 'open');
    p = await place(pull); setPos(...p); nudge(); await wait(200); button(false); await move(p, [p[0], p[1] - 190], 500); button(true); await wait(900); assert.notStrictEqual(await state(), 'open');
  });
  await t('one helper window, however often it is switched, opened and shut', async () => {
    const all = () => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().map((w) => w.webContents.getURL().split('/').pop().split('.')[0]).filter((n) => n !== 'gallery').sort());
    for (let i = 0; i < 6; i++) { await tap([VK.LCTRL, VK.LSHIFT], 0x4d); await wait(i % 2 ? 90 : 260); }
    assert.deepStrictEqual(await all(), ['mneme']);
    if (process.env.PD_FRAMES) { // what is on the screen while it opens and shuts
      await wait(6000); await app.evaluate(() => { globalThis.pdShots = []; });
      const film = app.evaluate(async ({ desktopCapturer }) => { const end = Date.now() + 2600; while (Date.now() < end) { const t = Date.now(), [x] = await desktopCapturer.getSources({ types: ['screen'], thumbnailSize: { width: 1024, height: 768 } }); globalThis.pdShots.push([t, x.thumbnail]); } return globalThis.pdShots.map(([t, i]) => [t, i.crop({ x: 0, y: 0, width: 1024, height: 680 }).resize({ width: 360 }).toJPEG(45).toString('base64')]); });
      await wait(150); await tap([VK.LCTRL, VK.LSHIFT], 0x4d); await wait(1300); await tap([VK.LCTRL, VK.LSHIFT], 0x4d);
      for (const [at, b] of await film) console.log(`FRAME ${at} ${b}`);
    }
    for (const h of ['pyxis', 'mneme', 'none']) { const w = app.windows().find((x) => /gallery|mneme|widget/.test(x.url())); await w.evaluate((v) => { window.pandora.setSetting('helper', v); }, h).catch(() => {}); await wait(350); if (h === 'none') { assert.deepStrictEqual(await all(), []); } else assert.strictEqual((await all()).length, 1); }
  });

  other.kill();
  await app.evaluate(({ app: a }) => { a.isQuitting = true; setTimeout(() => a.exit(0), 50); }).catch(() => {});
  console.log(failed ? `${failed} failed` : 'windows: all passed'); process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
