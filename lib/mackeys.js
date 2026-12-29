// What Electron can't do on a Mac, asked of macOS itself (CoreGraphics and AppKit, through koffi). It answers to the
// same names as lib/winkeys.js, so main.js needs no second way of doing things:
//   copy()       presses ⌘ C in the app in front; needs the Accessibility permission (allowed())
//   files()      the files on the clipboard; put() writes files and words there together
//   mouseHeld()  is a mouse button down, in any app? (something may be on its way to the Shelf)
//   inFront()    which app you are in; bring() goes back to it
//   stamp()      a number that goes up with every copy, so nobody has to read the clipboard to see if it changed
// A window's level keeps the Shelf in front on a Mac, and no menu lights up, so raise() and maskMenu() have nothing to do.
// Loaded the first time one of them is needed.
let available = process.platform === 'darwin';
const COMMAND = 0x100000, C = 8; // kCGEventFlagMaskCommand; the C key on a US keyboard
const HELD = 0x1e0000n; // shift, control, option or command

let api = null, loading = false;
function load() {
  if (api || !available || loading) return api;
  loading = true;
  try { api = connect(); } catch (e) { available = false; console.error('mackeys', e && e.message); } finally { loading = false; }
  return api;
}
function connect() {
  const koffi = require('koffi'), objc = koffi.load('/usr/lib/libobjc.A.dylib');
  koffi.load('/System/Library/Frameworks/AppKit.framework/AppKit'); // in Pandora it is there already; the tests run without it
  const cg = koffi.load('/System/Library/Frameworks/ApplicationServices.framework/ApplicationServices'), cf = koffi.load('/System/Library/Frameworks/CoreFoundation.framework/CoreFoundation');
  const cls = objc.func('void *objc_getClass(const char *name)'), sel = objc.func('void *sel_registerName(const char *name)'), sels = {}, sends = {};
  // objc_msgSend takes the shape of the method it calls: one here for each shape.
  const send = (ret, args) => (sends[`${ret}|${args}`] ||= objc.func('objc_msgSend', ret, ['void *', 'void *', ...args]));
  const call = (ret, on, name, args = [], ...v) => (on ? send(ret, args)(on, sels[name] ||= sel(name), ...v) : null);
  return {
    cls, call,
    string: (s) => call('void *', cls('NSString'), 'stringWithUTF8String:', ['const char *'], s),
    board: () => call('void *', cls('NSPasteboard'), 'generalPasteboard'),
    held: cg.func('bool CGEventSourceButtonState(int state, uint32_t button)'),
    down: cg.func('bool CGEventSourceKeyState(int state, uint16_t code)'), mods: cg.func('uint64_t CGEventSourceFlagsState(int state)'),
    trusted: cg.func('bool AXIsProcessTrusted()'),
    source: cg.func('void *CGEventSourceCreate(int state)'),
    key: cg.func('void *CGEventCreateKeyboardEvent(void *source, uint16_t code, bool down)'),
    letters: cg.func('void CGEventKeyboardGetUnicodeString(void *event, unsigned long max, _Out_ unsigned long *n, void *out)'),
    flags: cg.func('void CGEventSetFlags(void *event, uint64_t flags)'),
    post: cg.func('void CGEventPost(uint32_t tap, void *event)'),
    release: cf.func('void CFRelease(void *thing)'),
  };
}
/** Work with AppKit's objects, let go of together at the end. */
function pooled(fn) {
  const pool = api.call('void *', api.call('void *', api.cls('NSAutoreleasePool'), 'alloc'), 'init');
  try { return fn(); } finally { api.call('void', pool, 'drain'); }
}
const stamp = () => (load() ? Number(api.call('long', api.board(), 'changeCount')) : 0);
const allowed = () => !!load() && api.trusted();

/** The key that types a C: it isn't in the same place on every keyboard. */
function letterC(source) {
  const out = Buffer.alloc(8), n = [0];
  for (let code = 0; code < 51; code++) {
    const e = api.key(source, code, true); if (!e) continue;
    api.flags(e, 0); api.letters(e, 4, n, out); api.release(e);
    if (Number(n[0]) === 1 && out.readUInt16LE(0) === 0x63) return code;
  }
  return C;
}
/** Copies what is selected in the app in front. True once something new is on the clipboard, false if nothing came. */
async function copy(wait = 700) {
  if (!allowed()) return false;
  // The shortcut's own keys are still down: ⌘ C on top of a held ⌥ is another shortcut to the app in front, or none.
  for (let t = Date.now(); Date.now() - t < 600 && ((BigInt(api.mods(0)) & HELD) || api.down(0, C));) await new Promise((r) => setTimeout(r, 10));
  const before = stamp(), source = api.source(-1), code = letterC(source);
  for (const down of [true, false]) { const e = api.key(source, code, down); api.flags(e, COMMAND); api.post(1, e); api.release(e); }
  if (source) api.release(source);
  for (let t = Date.now(); Date.now() - t < wait;) {
    await new Promise((r) => setTimeout(r, 15));
    if (stamp() !== before) { await new Promise((r) => setTimeout(r, 40)); return true; } // apps write several kinds one after another
  }
  return false;
}

async function files() {
  if (!load()) return [];
  return pooled(() => {
    const { call, cls, string } = api, board = api.board();
    // Asked by kind first: that reads nothing, so macOS has nothing to ask permission for.
    if (!call('void *', board, 'availableTypeFromArray:', ['void *'], call('void *', cls('NSArray'), 'arrayWithObject:', ['void *'], string('public.file-url')))) return [];
    const kinds = call('void *', cls('NSArray'), 'arrayWithObject:', ['void *'], cls('NSURL')), all = call('void *', board, 'readObjectsForClasses:options:', ['void *', 'void *'], kinds, null), out = [];
    for (let i = 0, n = Math.min(200, Number(call('unsigned long', all, 'count') || 0)); i < n; i++) {
      const url = call('void *', all, 'objectAtIndex:', ['unsigned long'], i);
      if (call('bool', url, 'isFileURL')) out.push(call('const char *', call('void *', url, 'path'), 'UTF8String'));
    }
    return out.filter(Boolean);
  });
}
/** Files and words at once: an app takes the kind it knows. */
async function put(_win, paths, text) {
  if (!load()) return false;
  return pooled(() => {
    const { call, cls, string } = api, board = api.board(), list = call('void *', cls('NSMutableArray'), 'array');
    for (const p of paths) call('void', list, 'addObject:', ['void *'], call('void *', cls('NSURL'), 'fileURLWithPath:', ['void *'], string(p)));
    if (text) call('void', list, 'addObject:', ['void *'], string(text));
    call('long', board, 'clearContents');
    return call('bool', board, 'writeObjects:', ['void *'], list);
  });
}
/** The app in front, as its process number. Null if that is Pandora itself, or nothing. */
function inFront() {
  if (!load()) return null;
  return pooled(() => { const pid = Number(api.call('int', api.call('void *', api.call('void *', api.cls('NSWorkspace'), 'sharedWorkspace'), 'frontmostApplication'), 'processIdentifier') || 0); return pid > 0 && pid !== process.pid ? pid : null; });
}
/** Brings that app to the front again. */
function bring(pid) {
  if (!load()) return false;
  return pooled(() => !!api.call('bool', api.call('void *', api.cls('NSRunningApplication'), 'runningApplicationWithProcessIdentifier:', ['int'], pid), 'activateWithOptions:', ['unsigned long'], 0));
}
function mouseHeld() { return !!load() && (api.held(0, 0) || api.held(0, 1)); }

module.exports = { get available() { return available; }, copy, allowed, stamp, files, put, mouseHeld, inFront, bring, frontApp: () => ({ cls: '', exe: '' }), maskMenu() {}, raise() {} };
