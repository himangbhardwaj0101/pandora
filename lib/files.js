// Writing files so that a crash, a power cut or another program can't leave half of one.
const fs = require('fs');

// Windows won't replace a file while another program has it open. OneDrive, a virus scanner or a backup does that for a
// blink, just after each write, so it is tried again for a quarter of a second.
const LOCKED = new Set(['EPERM', 'EACCES', 'EBUSY']);
function swap(from, to) {
  for (let i = 0; ; i++) {
    try { fs.renameSync(from, to); return; } catch (e) {
      if (!LOCKED.has(e.code) || i >= 10) throw e;
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 25);
    }
  }
}
/** Pushed all the way to the disk, so swapping it in can't leave an empty file after a power cut. */
function settle(file) { const fd = fs.openSync(file, 'r+'); try { fs.fsyncSync(fd); } finally { fs.closeSync(fd); } }

module.exports = { LOCKED, swap, settle };
