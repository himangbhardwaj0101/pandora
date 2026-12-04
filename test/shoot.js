// Screenshot harness: electron test/shoot.js <outDir>   (dev only)
const { app, BrowserWindow } = require('electron');
const path = require('path');
const fs = require('fs');
const out = process.argv[process.argv.length - 1];
require('../main.js');
const log = (m) => process.stderr.write(`[shoot] ${m}\n`);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const withTimeout = (p, ms, what) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error('timeout: ' + what)), ms))]);

app.whenReady().then(async () => {
  try {
    await wait(2500);
    const shot = async (w, name) => { const img = await withTimeout(w.webContents.capturePage(), 5000, name); fs.writeFileSync(path.join(out, name), img.toPNG()); log('saved ' + name); };
    const widget = BrowserWindow.getAllWindows()[0];
    widget.webContents.on('console-message', (_e, lvl, msg) => log('console ' + msg.slice(0, 400)));
    widget.webContents.reload(); await wait(2500);
    log('documents ' + app.getPath('documents'));
    await shot(widget, 'widget-idle.png');

    const b64 = fs.readFileSync(path.join(app.getPath('documents'), 'Pandora', 'images', 'seed7.png')).toString('base64');
    const js = `(() => {
      const bin = atob('${b64}'); const u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
      const file = new File([u], 'fitness-onboarding.png', { type: 'image/png' });
      const dt = new DataTransfer(); dt.items.add(file);
      document.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true }));
      return document.body.innerText.length;
    })()`;
    log('paste ' + await withTimeout(widget.webContents.executeJavaScript(js), 5000, 'paste'));
    await wait(1200);
    await shot(widget, 'widget-preview.png');
    await withTimeout(widget.webContents.executeJavaScript(`[...document.querySelectorAll('button')].find(b => b.textContent.trim() === 'Save').click(), 1`), 5000, 'save');
    await wait(600);
    await shot(widget, 'widget-saved.png');

    await withTimeout(widget.webContents.executeJavaScript(`window.pandora.openGallery(), 1`), 5000, 'open');
    await wait(3000);
    const gallery = BrowserWindow.getAllWindows().find((w) => w !== widget);
    gallery.setSize(1360, 880); await wait(1000);
    await shot(gallery, 'gallery.png');
    await withTimeout(gallery.webContents.executeJavaScript(`document.querySelector('article').click(), 1`), 5000, 'card');
    await wait(1200);
    await shot(gallery, 'gallery-detail.png');
  } catch (e) { log('ERR ' + e.stack); }
  app.isQuitting = true; app.exit(0);
});
