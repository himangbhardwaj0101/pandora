// What Electron can't do on Windows, asked of Windows itself (user32, through koffi):
//   copy()       presses Copy in the app in front, for "Copy what's selected"
//   maskMenu()   keeps the front app's menu bar from lighting up after an Alt shortcut
//   files()      the files on the clipboard; put() writes files and words there together
//   raise()      puts a window of ours in front of every other, those that are "always on top" too
//   mouseHeld()  is a mouse button down, in any app? (something may be on its way to the Shelf)
// Loaded the first time one of them is needed. Anywhere but Windows, `available` is false and nothing is loaded. It turns
// false on Windows too when koffi can't be loaded (a virus scanner took it, say): Pandora then does without these.
let available = process.platform === 'win32';

const VK = { SHIFT: 0x10, CTRL: 0x11, ALT: 0x12, INSERT: 0x2d, C: 0x43, LWIN: 0x5b, RWIN: 0x5c, LSHIFT: 0xa0, RSHIFT: 0xa1, LCTRL: 0xa2, RCTRL: 0xa3, LALT: 0xa4, RALT: 0xa5, DOWN: 0x28, NOTHING: 0xe8 };
const EXTENDED = new Set([VK.INSERT, VK.LWIN, VK.RWIN, VK.RCTRL, VK.RALT, VK.DOWN]);
const UP = 2, INPUT_SIZE = 40; // sizeof(INPUT) on 64-bit Windows

// Ctrl C stops a running command in these, so they get Ctrl Insert, which copies there and never stops anything.
// The code editors are here for the terminal inside them.
const CONSOLES = new Set(['ConsoleWindowClass', 'CASCADIA_HOSTING_WINDOW_CLASS', 'PuTTY', 'mintty', 'VirtualConsoleClass']);
const TERMINALS = /^(windowsterminal|openconsole|conhost|cmd|powershell|pwsh|putty|kitty|mintty|alacritty|wezterm-gui|hyper|tabby|warp|mobaxterm|securecrt|conemu(64)?|code( - insiders)?|vscodium|cursor|windsurf|zed|idea64|webstorm64|pycharm64|phpstorm64|rider64|goland64|clion64|rubymine64|studio64|devenv)\.exe$/i;
const isTerminal = (cls, exe) => CONSOLES.has(cls) || TERMINALS.test(exe);

/** One key press or release as Windows' INPUT record. */
function record(vk, up, scan) {
  const b = Buffer.alloc(INPUT_SIZE);
  b.writeUInt32LE(1, 0); // INPUT_KEYBOARD
  b.writeUInt16LE(vk, 8); b.writeUInt16LE(scan || 0, 10);
  b.writeUInt32LE((up ? UP : 0) | (EXTENDED.has(vk) ? 1 : 0), 12);
  return b;
}
/** The presses for Copy while `held` keys (those of the shortcut itself) are down: lift them, copy, put them back.
 *  Going down again they'd light up the menu when let go, so a key that means nothing follows them. */
function copyPresses(held, terminal) {
  const ctrl = held.find((k) => k === VK.LCTRL || k === VK.RCTRL), lift = held.filter((k) => k !== ctrl), key = terminal ? VK.INSERT : VK.C, out = [];
  if (lift.length) out.push([VK.NOTHING, false], [VK.NOTHING, true]);
  if (!ctrl) out.push([VK.LCTRL, false]);
  for (const k of lift) out.push([k, true]);
  out.push([key, false], [key, true]);
  if (!ctrl) out.push([VK.LCTRL, true]);
  for (const k of lift) out.push([k, false]);
  if (lift.length) out.push([VK.NOTHING, false], [VK.NOTHING, true]);
  return out;
}

let api = null, loading = false;
function load() {
  if (api || !available || loading) return api; // asked again while it loads: not there yet
  loading = true;
  try { api = connect(); } catch (e) { available = false; console.error('winkeys', e && e.message); } finally { loading = false; }
  return api;
}
function connect() {
  const koffi = require('koffi'), user = koffi.load('user32.dll'), kernel = koffi.load('kernel32.dll'), shell = koffi.load('shell32.dll');
  return {
    send: user.func('uint32_t __stdcall SendInput(uint32_t n, void *inputs, int size)'),
    scan: user.func('uint32_t __stdcall MapVirtualKeyW(uint32_t code, uint32_t type)'),
    down: user.func('int16_t __stdcall GetAsyncKeyState(int vk)'),
    front: user.func('void * __stdcall GetForegroundWindow()'),
    cls: user.func('int __stdcall GetClassNameW(void *win, void *out, int max)'),
    pid: user.func('uint32_t __stdcall GetWindowThreadProcessId(void *win, _Out_ uint32_t *pid)'),
    seq: user.func('uint32_t __stdcall GetClipboardSequenceNumber()'),
    open: kernel.func('void * __stdcall OpenProcess(uint32_t access, bool inherit, uint32_t pid)'),
    image: kernel.func('bool __stdcall QueryFullProcessImageNameW(void *proc, uint32_t flags, void *out, _Inout_ uint32_t *size)'),
    close: kernel.func('bool __stdcall CloseHandle(void *h)'),
    place: user.func('bool __stdcall SetWindowPos(intptr_t win, intptr_t after, int x, int y, int w, int h, uint32_t how)'), under: user.func('void * __stdcall WindowFromPoint(int64_t point)'), root: user.func('intptr_t __stdcall GetAncestor(void *win, uint32_t how)'),
    clipOpen: user.func('bool __stdcall OpenClipboard(intptr_t win)'), clipShut: user.func('bool __stdcall CloseClipboard()'), clipEmpty: user.func('bool __stdcall EmptyClipboard()'),
    clipHas: user.func('bool __stdcall IsClipboardFormatAvailable(uint32_t kind)'), clipGet: user.func('void * __stdcall GetClipboardData(uint32_t kind)'), clipSet: user.func('void * __stdcall SetClipboardData(uint32_t kind, void *mem)'),
    alloc: kernel.func('void * __stdcall GlobalAlloc(uint32_t how, size_t size)'), lock: kernel.func('void * __stdcall GlobalLock(void *mem)'), unlock: kernel.func('bool __stdcall GlobalUnlock(void *mem)'), free: kernel.func('void * __stdcall GlobalFree(void *mem)'),
    fill: kernel.func('void __stdcall RtlMoveMemory(void *to, const void *from, size_t size)'), file: shell.func('uint32_t __stdcall DragQueryFileW(void *drop, uint32_t n, void *out, uint32_t max)'),
  };
}
const held = (vk) => (api.down(vk) & 0x8000) !== 0;
function press(list) {
  const all = Buffer.concat(list.map(([vk, up]) => record(vk, up, api.scan(vk, 0))));
  return api.send(list.length, all, INPUT_SIZE) === list.length;
}
const wide = (buf, n) => buf.toString('utf16le', 0, n * 2);
function frontApp() {
  const win = api.front(); if (!win) return { cls: '', exe: '' };
  const c = Buffer.alloc(512), cls = wide(c, api.cls(win, c, 256)), pid = [0];
  api.pid(win, pid);
  let exe = '';
  const p = api.open(0x1000, false, pid[0]); // enough to ask its name, also for apps run as administrator
  if (p) { const b = Buffer.alloc(2048), n = [1024]; if (api.image(p, 0, b, n)) exe = wide(b, n[0]).split('\\').pop(); api.close(p); }
  return { cls, exe };
}

/** Copies what is selected in the app in front. True once something new is on the clipboard; false if nothing came:
 *  nothing was selected, or the app runs as administrator and takes no keys from others. The clipboard then stays as it was. */
async function copy(wait = 700) {
  if (!load()) return false;
  const before = api.seq(), app = frontApp();
  press(copyPresses([VK.LALT, VK.RALT, VK.LSHIFT, VK.RSHIFT, VK.LWIN, VK.RWIN, VK.LCTRL, VK.RCTRL].filter(held), isTerminal(app.cls, app.exe)));
  for (let t = Date.now(); Date.now() - t < wait;) {
    await new Promise((r) => setTimeout(r, 15));
    if (api.seq() !== before) { await new Promise((r) => setTimeout(r, 40)); return true; } // apps write several kinds one after another
  }
  return false;
}
function maskMenu() { if (load() && (held(VK.LALT) || held(VK.RALT))) press([[VK.NOTHING, false], [VK.NOTHING, true]]); }

// ---- the clipboard, for what Electron can't put there: files, and files with words beside them
const FILES = 15, WORDS = 13; // CF_HDROP, CF_UNICODETEXT
/** Windows' DROPFILES record: 20 bytes, then the paths, each ended by a zero, and one more at the end. */
function dropFiles(paths) {
  const head = Buffer.alloc(20); head.writeUInt32LE(20, 0); head.writeUInt32LE(1, 16);
  return Buffer.concat([head, Buffer.from(`${paths.map((p) => `${p}\0`).join('')}\0`, 'utf16le')]);
}
/** Another app may have it open for a moment. */
async function withClipboard(win, fn) {
  for (let i = 0; i < 12; i++) { if (api.clipOpen(win)) { try { return fn(); } finally { api.clipShut(); } } await new Promise((r) => setTimeout(r, 25)); }
  throw new Error('Another app is using the clipboard. Try again');
}
async function files() {
  if (!load() || !api.clipHas(FILES)) return [];
  return withClipboard(0, () => {
    const h = api.clipGet(FILES); if (!h) return [];
    return Array.from({ length: Math.min(200, api.file(h, 0xffffffff, null, 0)) }, (_, i) => { const n = api.file(h, i, null, 0), b = Buffer.alloc((n + 1) * 2); return wide(b, api.file(h, i, b, n + 1)); });
  });
}
/** Files and words at once: an app takes the kind it knows. `win` is a window of ours, which owns them. */
async function put(win, paths, text) {
  if (!load()) return false;
  return withClipboard(win, () => {
    api.clipEmpty();
    for (const [kind, data] of [[FILES, paths.length && dropFiles(paths)], [WORDS, text && Buffer.from(`${text.replace(/\r?\n/g, '\r\n')}\0`, 'utf16le')]]) {
      if (!data) continue;
      const mem = api.alloc(2, data.length); // movable, and Windows' own once it is on the clipboard
      api.fill(api.lock(mem), data, data.length); api.unlock(mem);
      if (!api.clipSet(kind, mem)) { api.free(mem); return false; }
    }
    return true;
  });
}
/** `win` in front, without taking the focus. With `at`, a point of its own on the screen, it does nothing while it can be seen there.
 *  Windows keeps the order among "always on top" windows as it is when one of them asks again, so it steps down first. */
function raise(win, at) {
  if (!load()) return;
  if (at && BigInt(api.root(api.under((BigInt(at.y) << 32n) | BigInt.asUintN(32, BigInt(at.x))), 2)) === BigInt(win)) return;
  const how = 0x413; // same place, same size, no focus, and no asking around first
  return [api.place(win, -2, 0, 0, 0, 0, how), api.place(win, -1, 0, 0, 0, 0, how)];
}
function mouseHeld() { return !!load() && (held(1) || held(2)); }

module.exports = { get available() { return available; }, copy, frontApp: () => (load() ? frontApp() : { cls: '', exe: '' }), maskMenu, mouseHeld, raise, files, put, dropFiles, copyPresses, record, isTerminal, VK };
