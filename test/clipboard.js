// The real clipboard, there and back through lib/clip.js: npx electron test/clipboard.js
// (test/run.js runs without Electron, so this has its own small start.)
const { app, clipboard, nativeImage } = require('electron');
const assert = require('assert');
const path = require('path');
const { execFileSync } = require('child_process');
const clip = require('../lib/clip');

app.whenReady().then(async () => {
  try {
    await clipboard.clear();
    assert.ok((await clip.readImage()).isEmpty(), 'an empty clipboard has no picture');
    await clip.writeText('héllo https://example.com');
    assert.strictEqual(await clip.readText(), 'héllo https://example.com');
    assert.ok((await clip.readImage()).isEmpty(), 'words are not a picture');
    const file = path.join(__dirname, '..', 'assets', 'icon.png');
    const img = nativeImage.createFromPath(file);
    await clip.writeImage(img);
    const back = await clip.readImage();
    assert.deepStrictEqual(back.getSize(), img.getSize());
    assert.ok(back.toBitmap().equals(img.toBitmap()), 'the picture comes back the same');
    if (process.platform === 'win32') {
      // How many Windows apps copy a picture: only a bitmap, no PNG.
      execFileSync('powershell', ['-NoProfile', '-STA', '-Command', `Add-Type -AssemblyName System.Windows.Forms, System.Drawing; $b = New-Object System.Drawing.Bitmap 40, 30; [System.Drawing.Graphics]::FromImage($b).Clear('Red'); $d = New-Object System.Windows.Forms.DataObject; $d.SetData([System.Windows.Forms.DataFormats]::Bitmap, $b); [System.Windows.Forms.Clipboard]::SetDataObject($d, $true)`]);
      const bmp = await clip.readImage();
      assert.deepStrictEqual(bmp.getSize(), { width: 40, height: 30 }, 'a plain Windows bitmap is read too');
    }
    console.log('clipboard: all passed');
    app.exit(0);
  } catch (e) { console.error(e); app.exit(1); }
});
