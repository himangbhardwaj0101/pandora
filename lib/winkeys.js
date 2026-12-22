// What Electron can't do on Windows, asked of Windows itself (user32, through koffi):
//   copy()       presses Copy in the app in front, for "Copy what's selected"
//   maskMenu()   keeps the front app's menu bar from lighting up after an Alt shortcut
//   mouseHeld()  is a mouse button down, in any app? (something may be on its way to the Shelf)
// Loaded the first time one of them is needed. Anywhere but Windows, `available` is false and nothing is loaded.
const available = process.platform === 'win32';

const VK = { SHIFT: 0x10, CTRL: 0x11, ALT: 0x12, INSERT: 0x2d, C: 0x43, LWIN: 0x5b, RWIN: 0x5c, LSHIFT: 0xa0, RSHIFT: 0xa1, LCTRL: 0xa2, RCTRL: 0xa3, LALT: 0xa4, RALT: 0xa5, NOTHING: 0xe8 };
const EXTENDED = new Set([VK.INSERT, VK.LWIN, VK.RWIN, VK.RCTRL, VK.RALT]);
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

let api = null;
function load() {
  if (api || !available) return api;
  const koffi = require('koffi'), user = koffi.load('user32.dll'), kernel = koffi.load('kernel32.dll');
  api = {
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
  };
  return api;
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
function mouseHeld() { return !!load() && (held(1) || held(2)); }

module.exports = { available, copy, frontApp: () => (load() ? frontApp() : { cls: '', exe: '' }), maskMenu, mouseHeld, copyPresses, record, isTerminal, VK };
