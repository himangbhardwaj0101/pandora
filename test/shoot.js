// Screenshot harness (dev only): electron test/shoot.js <outDir>
// Seeds a throwaway library, runs the real app and captures the main states.
const { app, BrowserWindow, nativeImage, clipboard } = require('electron');
const path = require('path');
const fs = require('fs');
const os = require('os');
const clip = require('../lib/clip');
const out = path.resolve(process.argv[process.argv.length - 1]);
fs.mkdirSync(out, { recursive: true });

const docs = fs.mkdtempSync(path.join(os.tmpdir(), 'pandora-shoot-'));
app.setPath('documents', docs);
app.setPath('userData', path.join(docs, 'userdata'));
const root = path.join(docs, 'Pandora');
fs.mkdirSync(path.join(root, 'images'), { recursive: true });

function img(w, h, bg, fg, accent) {
  const b = Buffer.alloc(w * h * 4);
  const hex = (c) => [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)];
  const [B, F, A] = [hex(bg), hex(fg), hex(accent)];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let c = B;
    if (x > w * 0.12 && x < w * 0.88 && y > h * 0.15 && y < h * 0.85) c = F;
    if (x > w * 0.18 && x < w * 0.45 && y > h * 0.22 && y < h * 0.3) c = A;
    if ((x - w * 0.68) ** 2 + (y - h * 0.6) ** 2 < (Math.min(w, h) * 0.14) ** 2) c = A;
    const o = (y * w + x) * 4; b[o] = c[2]; b[o + 1] = c[1]; b[o + 2] = c[0]; b[o + 3] = 255;
  }
  return nativeImage.createFromBitmap(b, { width: w, height: h }).toPNG();
}
const seeds = [
  ['Fintech dashboard — dark mode', 'link', 'pinterest.com', 'https://www.pinterest.com/pin/1001/', ['Dashboards I love'], 720, 512, '#1C2433', '#2A3447', '#335CFF'],
  ['Pricing table snippet', 'image', null, null, ['Pricing pages'], 640, 420, '#232323', '#FFFFFF', '#335CFF'],
  ['Grotesk specimen poster', 'image', null, null, ['Type crushes'], 540, 675, '#F2E14C', '#171717', '#F2E14C'],
  ['Coffee roaster identity', 'link', 'behance.net', 'https://www.behance.net/gallery/2001/coffee', [], 800, 600, '#E8C9A0', '#F7F1E8', '#335CFF'],
  ['Risograph shapes study', 'link', 'pinterest.com', 'https://www.pinterest.com/pin/1002/', [], 600, 750, '#D8D2F0', '#D8D2F0', '#FF6B2C'],
  ['Grocery checkout flow', 'link', 'dribbble.com', 'https://dribbble.com/shots/3003-grocery', ['Grocery app refs'], 600, 800, '#C9D6C2', '#FFFFFF', '#1FC16B'],
  ['Fitness app onboarding', 'link', 'pinterest.com', 'https://www.pinterest.com/pin/1003/', ['Onboarding flows'], 600, 820, '#FF6B2C', '#FFFFFF', '#171717'],
  ['Studio landing page', 'image', null, null, ['Dashboards I love', 'Pricing pages'], 900, 600, '#EDEDED', '#FFFFFF', '#171717'],
  ['Neon gig poster', 'link', 'x.com', 'https://x.com/i/status/4004', [], 600, 800, '#120B1F', '#120B1F', '#FF4FA3'],
  ['Ceramic bottle render', 'link', 'pinterest.com', 'https://www.pinterest.com/pin/1004/', [], 900, 600, '#1E2B45', '#1E2B45', '#97BAFF'],
];
const items = seeds.map(([title, kind, site, url, collections, w, h, bg, fg, ac], k) => {
  const id = 'seed' + k;
  if (k === 1) { fs.copyFileSync(path.join(__dirname, 'fixture-pricing.png'), path.join(root, 'images', id + '.png')); w = 900; h = 520; }
  else fs.writeFileSync(path.join(root, 'images', id + '.png'), img(w / 4 | 0, h / 4 | 0, bg, fg, ac));
  return { id, kind, url, site: kind === 'image' ? null : site, title, comments: k === 0 ? [{ text: 'Use this card spacing for the metrics row.', at: new Date(Date.now() - 2 * 864e5).toISOString() }] : [],
    collections, image: id + '.png', width: w, height: h, palette: [], tone: null, color: null, createdAt: new Date(Date.now() - k * 36e5 * 7).toISOString() };
});
fs.writeFileSync(path.join(root, 'pandora.json'), JSON.stringify({ version: 2, collections: ['Dashboards I love', 'Pricing pages', 'Type crushes', 'Onboarding flows', 'Grocery app refs', 'Empty states'], widgetHidden: ['Onboarding flows'], items, lastCollection: 'Pricing pages' }, null, 2));

require('../main.js');
const log = (m) => process.stderr.write(`[shoot] ${m}\n`);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const run = (w, js) => Promise.race([w.webContents.executeJavaScript(js), wait(5000).then(() => { throw new Error('timeout ' + js.slice(0, 60)); })]);
const click = (w, text) => run(w, `(() => { const b = [...document.querySelectorAll('button')].find((b) => [b.getAttribute('aria-label') || '', b.title || '', b.textContent.trim()].some((s) => s.startsWith(${JSON.stringify(text)}))); if (!b) return 'missing'; b.click(); return 'ok'; })()`);

app.whenReady().then(async () => {
  try {
    await wait(2500);
    const shot = async (w, name) => { const im = await w.webContents.capturePage(); fs.writeFileSync(path.join(out, name), im.toPNG()); log(`saved ${name} ${JSON.stringify(w.getBounds())}`); };
    const widget = BrowserWindow.getAllWindows()[0];
    widget.webContents.on('console-message', (e) => log('widget console ' + e.message.slice(0, 300)));
    widget.show();
    await wait(800);
    await shot(widget, '01-widget-idle.png');
    // Clicking the star with nothing copied opens the card with a hint...
    await clipboard.clear();
    const starClick = `(() => { const b = document.querySelector('button[aria-label="Paste into Pandora"]'); b.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0, pointerId: 1 })); b.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, button: 0, pointerId: 1 })); return 1; })()`;
    await run(widget, starClick); await wait(700);
    await shot(widget, '01b-star-empty-clipboard.png');
    await run(widget, `document.querySelector('button[aria-label="Close"]').click(), 1`); await wait(500);
    // ...and with a screenshot copied it goes straight to the preview.
    await clip.writeImage(nativeImage.createFromPath(path.join(root, 'images', 'seed1.png')));
    await run(widget, starClick); await wait(900);
    await shot(widget, '01c-star-pasted.png');
    await run(widget, `document.querySelector('button[aria-label="Discard"]').click(), 1`); await wait(500);
    widget.webContents.send('widget:open'); await wait(600);
    await shot(widget, '02-widget-open.png');

    const b64 = fs.readFileSync(path.join(root, 'images', 'seed1.png')).toString('base64');
    log('paste ' + await run(widget, `(() => {
      const bin = atob('${b64}'); const u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
      const dt = new DataTransfer(); dt.items.add(new File([u], 'pricing-table.png', { type: 'image/png' }));
      document.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true })); return 'ok';
    })()`));
    await wait(1200);
    await shot(widget, '03-widget-preview.png');
    log('pill ' + await click(widget, 'Suggested by Pandora')); await wait(400);
    await shot(widget, '04-widget-picker.png');
    log('new ' + await click(widget, 'New collection')); await wait(300);
    await shot(widget, '05-widget-newcoll.png');
    log('pick ' + await click(widget, 'Pricing pages')); await wait(300);
    log('save ' + await click(widget, 'Save')); await wait(700);
    await shot(widget, '06-widget-saved.png');

    await run(widget, 'window.pandora.openGallery(), 1');
    await wait(3000);
    const gallery = BrowserWindow.getAllWindows().find((w) => w !== widget);
    gallery.webContents.on('console-message', (e) => log('gallery console ' + e.message.slice(0, 300)));
    gallery.setSize(1440, 960); await wait(9000); // let thumbnails and text reading finish
    await shot(gallery, '10-gallery.png');
    log('search ' + await click(gallery, 'Search saves')); await wait(500);
    await shot(gallery, '18-search-empty.png');
    await run(gallery, `(() => { const i = document.getElementById('sq'); const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set; set.call(i, 'free trial'); i.dispatchEvent(new Event('input', { bubbles: true })); return 1; })()`); await wait(400);
    await shot(gallery, '19-search-query.png');
    await click(gallery, 'Pricing table snippet'); await wait(1000);
    await shot(gallery, '20-details-text.png');
    await run(gallery, `document.querySelectorAll('button[aria-label="Close"]').forEach((b) => b.click()), 1`); await wait(300);
    log('lib ' + JSON.stringify(JSON.parse(fs.readFileSync(path.join(root, 'pandora.json'), 'utf8')).items.map((i) => [i.title.slice(0, 12), !!i.thumb, i.text === null ? null : i.text.length])));
    log('sort ' + await click(gallery, 'Recent')); await wait(300);
    await shot(gallery, '11-gallery-sort.png');
    await click(gallery, 'Title'); await wait(300);
    log('filters ' + await click(gallery, 'Filters')); await wait(300);
    await click(gallery, 'By colour'); await wait(300);
    await shot(gallery, '12-gallery-filters.png');
    await click(gallery, 'Clear all'); await click(gallery, 'Done'); await wait(300);
    log('open ' + await click(gallery, 'Open Fintech')); await wait(1200);
    await shot(gallery, '13-details.png');
    await click(gallery, 'Rename'); await wait(300);
    await click(gallery, '+ Add to collection'); await wait(300);
    await shot(gallery, '14-details-edit.png');
    await click(gallery, 'Close'); await wait(300);
    await run(gallery, `document.querySelectorAll('button[aria-label="Close"]').forEach((b) => b.click()), 1`); await wait(300);
    log('empty coll ' + await click(gallery, 'Empty states')); await wait(400);
    await shot(gallery, '15-empty-collection.png');
    log('collections ' + await click(gallery, 'All collections')); await wait(600);
    await shot(gallery, '16-collections.png');
    await click(gallery, 'More for Pricing pages'); await wait(200);
    await click(gallery, 'Delete collection'); await wait(300);
    await shot(gallery, '17-collection-delete.png');
    await click(gallery, 'Cancel'); await wait(200);
    await click(gallery, 'Everything'); await wait(200);
    gallery.setSize(900, 680); await wait(800);
    await shot(gallery, '21-small-gallery.png');
    await click(gallery, 'Open Fintech'); await wait(900);
    await shot(gallery, '22-small-details.png');
  } catch (e) { log('ERR ' + e.stack); }
  app.isQuitting = true; app.exit(0);
});
