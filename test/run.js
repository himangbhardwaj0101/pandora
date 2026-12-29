// Plain-node tests for the library and link fetcher (no Electron needed).
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { Library, suggestCollection } = require('../lib/library');
const { resolveLink, normalizeUrl, parseHtml, pinterestCandidates, cleanTitle, timeouts } = require('../lib/fetcher');
const { analyzeBitmap, nameOf } = require('../lib/analyze');

let pass = 0;
async function t(name, fn) { try { await fn(); pass++; console.log('  ✓', name); } catch (e) { console.error('  ✗', name, '\n   ', e.stack); process.exitCode = 1; } }

const PNG = Buffer.from('89504e470d0a1a0a0000000d4948445200000001000000010806000000', 'hex');

function mockFetch(routes) {
  return async (url) => {
    const r = routes[url];
    if (!r) return { ok: false, status: 404, url, headers: new Map([['content-type', 'text/html']]), text: async () => '', arrayBuffer: async () => new ArrayBuffer(0), json: async () => ({}) };
    const headers = new Map([['content-type', r.type]]);
    return {
      ok: true, status: 200, url: r.finalUrl || url, headers: { get: (k) => headers.get(k) },
      text: async () => r.body, json: async () => JSON.parse(r.body),
      arrayBuffer: async () => { const b = Buffer.isBuffer(r.body) ? r.body : Buffer.from(r.body); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); }
    };
  };
}

(async () => {
  console.log('library');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pandora-'));
  await t('starts with default collections', () => {
    const lib = new Library(dir);
    assert.deepStrictEqual(lib.data.collections, ['UI', 'Branding', 'Typography', 'Illustration', 'Artwork']);
  });
  await t('adds an item with image and persists it', () => {
    const lib = new Library(dir);
    const it = lib.addItem({ kind: 'link', url: 'https://pin.it/x', site: 'pinterest.com', title: 'Dash', collection: 'UI', ext: 'png' }, PNG);
    assert.ok(fs.existsSync(path.join(dir, 'images', it.image)));
    const again = new Library(dir);
    assert.strictEqual(again.data.items[0].title, 'Dash');
    assert.deepStrictEqual(again.data.items[0].collections, ['UI']);
    assert.strictEqual(again.data.lastCollection, 'UI');
  });
  await t('unknown collection on save is created', () => {
    const lib = new Library(dir);
    const it = lib.addItem({ kind: 'image', title: 'x', collections: ['Motion'] }, PNG);
    assert.deepStrictEqual(it.collections, ['Motion']);
    assert.ok(lib.data.collections.includes('Motion'));
  });
  await t('a save with no collection is Unsorted and remembered as such', () => {
    const lib = new Library(dir);
    const it = lib.addItem({ kind: 'image', title: 'loose', collections: [] }, PNG);
    assert.deepStrictEqual(it.collections, []);
    assert.strictEqual(lib.data.lastCollection, '');
    assert.throws(() => lib.addCollection('unsorted'));
  });
  await t('a save can sit in several collections', () => {
    const lib = new Library(dir);
    const it = lib.data.items.find((i) => i.title === 'Dash');
    lib.setInCollection(it.id, 'Branding', true);
    assert.deepStrictEqual(new Library(dir).data.items.find((i) => i.id === it.id).collections, ['UI', 'Branding']);
    lib.setInCollection(it.id, 'Branding', false);
    assert.deepStrictEqual(lib.data.items.find((i) => i.id === it.id).collections, ['UI']);
  });
  await t('sub-collections, tags and covers live beside pandora.json and follow renames, delete and Undo', () => {
    const d = fs.mkdtempSync(path.join(os.tmpdir(), 'pandora-info-'));
    const lib = new Library(d);
    lib.addCollection('Pricing');
    const before = fs.readFileSync(path.join(d, 'pandora.json'), 'utf8');
    lib.setCollectionInfo('UI', { tags: ['#Dark', 'dark', ' web '], cover: 'b4', color: '#9a86c9' });
    lib.setCollectionInfo('Pricing', { parent: 'UI' });
    assert.strictEqual(fs.readFileSync(path.join(d, 'pandora.json'), 'utf8'), before, 'pandora.json is not touched');
    let s = new Library(d).snapshot();
    assert.deepStrictEqual(s.info, { UI: { tags: ['dark', 'web'], cover: 'b4', color: '#9a86c9' }, Pricing: { parent: 'UI' } });
    assert.deepStrictEqual(s.collections.slice(0, 2), ['UI', 'Pricing']);
    assert.throws(() => lib.setCollectionInfo('Branding', { parent: 'Pricing' }));
    assert.throws(() => lib.setCollectionInfo('UI', { parent: 'Branding' }));
    lib.renameCollection('UI', 'Screens');
    assert.strictEqual(lib.snapshot().info.Pricing.parent, 'Screens');
    assert.strictEqual(lib.snapshot().info.Screens.cover, 'b4');
    const { undo } = lib.deleteCollection('Screens');
    assert.deepStrictEqual(new Library(d).snapshot().info, {});
    lib.restoreCollection('Screens', [], undo.index, true, undo);
    s = new Library(d).snapshot();
    assert.strictEqual(s.info.Pricing.parent, 'Screens');
    assert.deepStrictEqual(s.info.Screens.tags, ['dark', 'web']);
    // an uploaded cover goes when another replaces it
    const up = lib.addCover(PNG, 'png');
    lib.setCollectionInfo('Screens', { cover: up });
    assert.ok(fs.existsSync(lib.coverPath(up.slice(1))));
    lib.setCollectionInfo('Screens', { cover: null });
    assert.ok(!fs.existsSync(lib.coverPath(up.slice(1))));
    assert.strictEqual(lib.setCollectionInfo('Screens', { cover: '../../x' }).cover, undefined);
    // a damaged file is put aside and the library still opens
    fs.writeFileSync(path.join(d, 'images', 'collections.json'), '{oops');
    assert.deepStrictEqual(new Library(d).snapshot().info, {});
    assert.ok(fs.existsSync(path.join(d, 'images', 'collections.json.damaged')));
  });
  await t('projects: three levels, the same name in different places, and Undo', () => {
    const d = fs.mkdtempSync(path.join(os.tmpdir(), 'pandora-project-'));
    const lib = new Library(d);
    const { name, made } = lib.addProject({ name: 'UI/UX Design', project: 'ui-ux', color: '#9a86c9', inside: [{ name: 'Components', color: '#7fa892', inside: ['Buttons', 'Menus'] }, { name: 'Typography', inside: ['Buttons'] }] });
    assert.strictEqual(name, 'UI/UX Design'); assert.strictEqual(made.length, 6);
    let s = new Library(d).snapshot();
    assert.strictEqual(s.collections[0], 'UI/UX Design', 'projects come first');
    assert.strictEqual(new Set(s.collections.map((c) => c.toLowerCase())).size, s.collections.length, 'every key is its own');
    assert.strictEqual(s.info['Typography (UI/UX Design)'].name, 'Typography');
    assert.deepStrictEqual(s.info['Buttons (Typography)'], { parent: 'Typography (UI/UX Design)', name: 'Buttons' });
    assert.throws(() => lib.addProject({ name: 'ui/ux design', inside: [] }));
    assert.throws(() => lib.setCollectionInfo('UI', { parent: 'Buttons' }), 'no fourth level');
    assert.throws(() => lib.setCollectionInfo(name, { parent: 'UI' }));
    assert.throws(() => lib.setCollectionInfo('Typography', { parent: name }), 'one of that name is there');
    // a new one goes where it was asked for, and an old name is found only in its own place
    assert.strictEqual(lib.addCollection('Buttons', { parent: 'Components' }), 'Buttons');
    assert.strictEqual(lib.addCollection('Menus'), 'Menus 2');
    assert.strictEqual(lib.labelOf('Menus 2'), 'Menus');
    // a loose one with sub-collections can move into a project, and back
    lib.addCollection('Pricing', { parent: 'UI' });
    lib.setCollectionInfo('UI', { parent: name });
    assert.strictEqual(lib.snapshot().info.Pricing.parent, 'UI');
    lib.setCollectionInfo('UI', { parent: null });
    assert.throws(() => lib.setCollectionInfo('UI', { parent: 'Branding' }));
    // names: the key follows, what is inside follows the key
    assert.strictEqual(lib.renameCollection('Components', 'Branding'), 'Branding (UI/UX Design)');
    assert.strictEqual(lib.snapshot().info.Buttons.parent, 'Branding (UI/UX Design)');
    assert.throws(() => lib.renameCollection('Typography (UI/UX Design)', 'Branding'));
    assert.strictEqual(lib.renameCollection('Branding (UI/UX Design)', 'Components'), 'Components');
    // deleted with everything in it, the saves stay, and Undo puts all of it back
    const it = lib.addItem({ kind: 'note', title: 'a', text: 'x', collections: ['Buttons (Typography)', 'UI'] }), only = lib.addItem({ kind: 'note', title: 'b', text: 'y', collections: ['Buttons'] });
    const had = lib.snapshot(), { moved, undo } = lib.deleteTree(name);
    assert.strictEqual(moved, 1); assert.deepStrictEqual(lib._find(it.id).collections, ['UI']); assert.deepStrictEqual(lib._find(only.id).collections, []);
    assert.ok(!new Library(d).snapshot().collections.includes('Buttons'));
    lib.restoreTree(JSON.parse(JSON.stringify(undo)));
    s = new Library(d).snapshot();
    assert.deepStrictEqual(s.collections, had.collections); assert.deepStrictEqual(s.info, had.info);
    assert.deepStrictEqual([...s.items.find((i) => i.id === it.id).collections].sort(), ['Buttons (Typography)', 'UI']);
    // one collection taken out of a project leaves what was inside it in the project
    lib.deleteCollection('Components');
    assert.strictEqual(lib.snapshot().info.Menus.parent, name);
    // a loop in the file is not followed
    lib.info.UI = { parent: 'Branding' }; lib.info.Branding = { parent: 'UI' };
    assert.ok(lib.snapshot().collections.includes('UI') && lib.snapshot().collections.includes('Branding'));
    assert.strictEqual(lib.suggest('A tidy menus page'), 'Menus');
  });
  await t('projects: in the first setup the five starting collections make way, but never one that was used', () => {
  const spec = (name) => ({ name, project: 'coding', fresh: true, inside: [{ name: 'UI', inside: ['Forms'] }] });
  let lib = new Library(fs.mkdtempSync(path.join(os.tmpdir(), 'pandora-project-')));
  lib.addProject(spec('Coding')); lib.addProject(spec('More'));
  assert.deepStrictEqual(lib.data.collections.filter((c) => !lib._up(c)), ['Coding', 'More']);
  assert.strictEqual(lib.labelOf(lib._kidsOf('More')[0]), 'UI');
  lib = new Library(fs.mkdtempSync(path.join(os.tmpdir(), 'pandora-project-'))); lib.addCollection('Mine'); lib.addProject(spec('Coding'));
  assert.ok(lib.data.collections.includes('Branding') && lib.data.collections.includes('Mine'));
  lib = new Library(fs.mkdtempSync(path.join(os.tmpdir(), 'pandora-project-'))); lib.addItem({ kind: 'note', text: 'hello', title: 'hello', collections: [] }); lib.addProject(spec('Coding'));
  assert.ok(lib.data.collections.includes('Branding'));
});

await t('projects: an older library opens untouched, and 1.3.0 reads one with projects', () => {
    const d = fs.mkdtempSync(path.join(os.tmpdir(), 'pandora-old-')); fs.mkdirSync(path.join(d, 'images'));
    const old = JSON.stringify({ version: 2, collections: ['UI', 'Motion', 'Pricing'], widgetHidden: ['Motion'], items: [{ id: 'a', kind: 'note', title: 't', text: 'x', collections: ['Pricing'], comments: [], createdAt: '2026-01-01T00:00:00.000Z' }], lastCollection: 'UI' });
    const info = JSON.stringify({ version: 1, info: { Pricing: { parent: 'UI', color: '#9a86c9' } } });
    fs.writeFileSync(path.join(d, 'pandora.json'), old); fs.writeFileSync(path.join(d, 'images', 'collections.json'), info);
    const lib = new Library(d), s = lib.snapshot();
    assert.deepStrictEqual(s.collections, ['UI', 'Pricing', 'Motion']); assert.deepStrictEqual(s.info, { Pricing: { parent: 'UI', color: '#9a86c9' } });
    assert.strictEqual(fs.readFileSync(path.join(d, 'pandora.json'), 'utf8'), old); assert.strictEqual(fs.readFileSync(path.join(d, 'images', 'collections.json'), 'utf8'), info);
    lib.addProject({ name: 'Work', project: 'ui-ux', inside: [{ name: 'UI', inside: ['Pricing'] }] });
    lib.setInCollection('a', 'Pricing (UI)', true);
    // the 1.3.0 release's own library, as it was published
    const Old = require('./fixtures/1.3.0/library').Library, then = new Old(d);
    assert.deepStrictEqual(then.data.collections, ['UI', 'Motion', 'Pricing', 'Work', 'UI (Work)', 'Pricing (UI)']);
    then.renameCollection('Motion', 'Moving'); then.addItem({ kind: 'note', title: 'new', text: 'z', collections: ['UI (Work)'] });
    const back = new Library(d).snapshot();
    assert.strictEqual(back.info['Pricing (UI)'].parent, 'UI (Work)'); assert.strictEqual(back.info['UI (Work)'].name, 'UI');
    assert.deepStrictEqual(back.items.find((i) => i.id === 'a').collections, ['Pricing', 'Pricing (UI)']);
    assert.ok(back.collections.includes('Moving'));
  });
  await t('pins stay with saves and collections; pinned collections come first', () => {
    const d = fs.mkdtempSync(path.join(os.tmpdir(), 'pandora-pin-'));
    const lib = new Library(d);
    const it = lib.addItem({ kind: 'note', title: 'a', text: 'x' });
    lib.updateItem(it.id, { pinned: true }); lib.updateItem(it.id, { title: 'b' });
    const at = new Library(d).snapshot().items[0].pinned;
    assert.ok(Date.parse(at));
    lib.updateItem(it.id, { pinned: false });
    assert.ok(!('pinned' in new Library(d).snapshot().items[0]));
    lib.updateItem(it.id, { pinned: at }); // Undo puts the same pin back
    assert.strictEqual(lib.snapshot().items[0].pinned, at);
    const stored = [...lib.data.collections], last = stored[stored.length - 1];
    lib.setCollectionInfo(last, { pinned: true });
    assert.strictEqual(lib.snapshot().collections[0], last);
    assert.deepStrictEqual(lib.data.collections, stored, 'the stored order is not touched');
    lib.setCollectionInfo(last, { pinned: false });
    assert.deepStrictEqual(lib.snapshot().collections, stored);
  });
  await t('rename moves items; delete leaves saves in Unsorted, and can be undone', () => {
    const lib = new Library(dir);
    lib.renameCollection('UI', 'Interfaces');
    const ids = lib.data.items.filter((i) => i.collections.includes('Interfaces')).map((i) => i.id);
    assert.ok(ids.length);
    const { moved } = lib.deleteCollection('Interfaces');
    assert.ok(!lib.data.collections.includes('Interfaces'));
    assert.strictEqual(moved, ids.length);
    assert.ok(lib.data.items.every((i) => !i.collections.includes('Interfaces')));
    lib.restoreCollection('Interfaces', ids, 0, true);
    assert.strictEqual(lib.data.collections[0], 'Interfaces');
    assert.ok(ids.every((id) => lib.data.items.find((i) => i.id === id).collections.includes('Interfaces')));
  });
  await t('collections can be hidden from the widget', () => {
    const lib = new Library(dir);
    lib.setCollectionInWidget('Branding', false);
    assert.ok(new Library(dir).data.widgetHidden.includes('Branding'));
    lib.setCollectionInWidget('Branding', true);
    assert.ok(!lib.data.widgetHidden.includes('Branding'));
  });
  await t('comments are kept in order', () => {
    const lib = new Library(dir);
    const it = lib.data.items[0];
    lib.addComment(it.id, 'first'); lib.addComment(it.id, '  ');
    lib.addComment(it.id, 'second');
    // a comment can be about a part of the picture, be changed, deleted and put back where it was
    const at = it.comments[0].at;
    lib.addComment(it.id, 'here', [0.25, 0.5, 0.9, 0.25]);
    const part = it.comments[2];
    assert.deepStrictEqual(part.box, [0.25, 0.5, 0.75, 0.25]);
    assert.strictEqual(new Set(it.comments.map((c) => c.at)).size, 3);
    lib.updateComment(it.id, part.at, { text: 'there', box: [0, 0, 0.5, 0.5] });
    assert.deepStrictEqual([part.text, part.box], ['there', [0, 0, 0.5, 0.5]]);
    lib.updateComment(it.id, part.at, { box: ['x', 0, 1, 1] });
    assert.deepStrictEqual(part.box, [0, 0, 0.5, 0.5]);
    lib.deleteComment(it.id, at);
    assert.deepStrictEqual(it.comments.map((c) => c.text), ['second', 'there']);
    lib.addComment(it.id, 'first', null, at);
    assert.strictEqual(it.comments[0].text, 'first');
    lib.deleteComment(it.id, part.at);
    assert.deepStrictEqual(new Library(dir).data.items[0].comments.map((c) => c.text), ['first', 'second']);
  });
  await t('finds an existing save by link, ignoring www, query and trailing slash', () => {
    const lib = new Library(dir);
    const it = lib.addItem({ kind: 'link', url: 'https://www.dribbble.com/shots/42/', title: 'Shot' }, null);
    assert.strictEqual(lib.findByUrl('https://dribbble.com/shots/42?ref=x').id, it.id);
    assert.strictEqual(lib.findByUrl('https://dribbble.com/shots/43'), null);
  });
  await t('migrates a v1 library: single collection, note, and Other → Unsorted', () => {
    const d = fs.mkdtempSync(path.join(os.tmpdir(), 'pandora-v1-'));
    fs.writeFileSync(path.join(d, 'pandora.json'), JSON.stringify({ collections: ['UI', 'Other', 'Posters'], lastCollection: 'Other', items: [
      { id: 'a', kind: 'image', title: 'A', note: 'why I kept it', collection: 'Posters', createdAt: '2026-11-01T00:00:00Z' },
      { id: 'b', kind: 'link', title: 'B', note: '', collection: 'Other', createdAt: '2026-11-02T00:00:00Z' }
    ] }));
    const lib = new Library(d);
    assert.deepStrictEqual(lib.data.collections, ['UI', 'Posters']);
    assert.strictEqual(lib.data.lastCollection, '');
    assert.deepStrictEqual(lib.data.items[0].collections, ['Posters']);
    assert.strictEqual(lib.data.items[0].comments[0].text, 'why I kept it');
    assert.deepStrictEqual(lib.data.items[1].collections, []);
    assert.strictEqual(lib.data.items[1].collection, undefined);
  });
  await t('duplicate collection names are rejected case-insensitively', () => {
    const lib = new Library(dir);
    assert.strictEqual(lib.addCollection('branding'), 'Branding');
    assert.throws(() => lib.renameCollection('Artwork', 'BRANDING'));
  });
  await t('delete moves a save to Trash; restore brings it back', () => {
    const lib = new Library(dir);
    const it = lib.data.items.find((i) => i.image);
    const n = lib.data.items.length;
    lib.deleteItem(it.id);
    assert.strictEqual(lib.data.items.length, n - 1);
    assert.ok(fs.existsSync(path.join(dir, 'images', it.image)), 'file kept while in Trash');
    const again = new Library(dir);
    assert.strictEqual(again.data.trash[0].id, it.id);
    assert.ok(again.data.trash[0].deletedAt);
    assert.strictEqual(again.findByUrl(it.url), null, 'trashed saves are not duplicates');
    assert.strictEqual(again.restoreItems([it.id]), 1);
    assert.ok(again.data.items.some((i) => i.id === it.id && !('deletedAt' in i)));
    assert.strictEqual(again.data.trash.length, 0);
  });
  await t('delete forever and expiry remove the image file', () => {
    const lib = new Library(dir);
    const [a, b] = lib.data.items.filter((i) => i.image);
    lib.deleteItem(a.id); lib.deleteItem(b.id);
    lib.purgeItems([a.id]);
    assert.ok(!fs.existsSync(path.join(dir, 'images', a.image)));
    assert.strictEqual(lib.purgeExpired(30), 0, 'fresh trash stays');
    assert.strictEqual(lib.purgeExpired(30, Date.now() + 31 * 86400000), 1);
    assert.ok(!fs.existsSync(path.join(dir, 'images', b.image)));
    assert.strictEqual(lib.data.trash.length, 0);
  });
  await t('imagePath cannot escape the images folder', () => {
    const lib = new Library(dir);
    assert.strictEqual(path.dirname(lib.imagePath('../../etc/passwd')), lib.imgDir);
  });
  await t('suggests collections from titles', () => {
    const cols = ['UI', 'Artwork', 'Branding', 'Typography', 'Illustration'];
    assert.strictEqual(suggestCollection('Fintech dashboard dark mode', cols), 'UI');
    assert.strictEqual(suggestCollection('Coffee roaster logo and packaging', cols), 'Branding');
    assert.strictEqual(suggestCollection('Grotesk type specimen', cols), 'Typography');
    assert.strictEqual(suggestCollection('random thing', cols), null);
  });
  await t('suggests the user\'s own collections by name', () => {
    const cols = ['Dashboards I love', 'Pricing pages', 'Type crushes'];
    assert.strictEqual(suggestCollection('SaaS pricing page with toggle', cols), 'Pricing pages');
    assert.strictEqual(suggestCollection('Fintech dashboard', cols), 'Dashboards I love');
  });

  console.log('analyze');
  const px = (rgb, n) => { const b = Buffer.alloc(n * 4); for (let k = 0; k < n; k++) { b[k * 4] = rgb[2]; b[k * 4 + 1] = rgb[1]; b[k * 4 + 2] = rgb[0]; b[k * 4 + 3] = 255; } return b; };
  await t('a mostly blue image is Blue, with a blue first in the palette', () => {
    const r = analyzeBitmap(Buffer.concat([px([51, 92, 255], 70), px([255, 255, 255], 30)]), 10, 10);
    assert.strictEqual(r.color, 'Blue');
    assert.strictEqual(r.palette[0], '#335CFF');
    assert.strictEqual(r.palette.length, 2);
  });
  await t('tone follows brightness', () => {
    assert.strictEqual(analyzeBitmap(px([15, 15, 15], 100), 10, 10).tone, 'dark');
    assert.strictEqual(analyzeBitmap(px([247, 247, 247], 100), 10, 10).tone, 'light');
  });
  await t('a colour wins over a white page when it covers a fair share', () => {
    assert.strictEqual(analyzeBitmap(Buffer.concat([px([255, 255, 255], 70), px([255, 107, 44], 30)]), 10, 10).color, 'Orange');
  });
  await t('names colour families', () => {
    assert.strictEqual(nameOf(232, 201, 160), 'Sand');
    assert.strictEqual(nameOf(30, 43, 110), 'Navy');
    assert.strictEqual(nameOf(31, 193, 107), 'Green');
    assert.strictEqual(nameOf(255, 79, 163), 'Pink');
    assert.strictEqual(nameOf(140, 140, 140), 'Grey');
  });

  console.log('reading text');
  const { cleanText, mergeLines, normalizeForText, readText, stop: stopOcr } = require('../lib/ocr');
  await t('keeps real words, drops icon noise', () => {
    assert.strictEqual(cleanText('Start free trial\n|| ~\nIi\n$24 / month\n—'), 'Start free trial\n$24 / month');
  });
  await t('drops junk lines and keeps one copy of lines both passes read', () => {
    const plain = ['The star is your quick save', 'It sits in the corner of your screen. Copy', 'CuishiftP to openit.', '— Stowmetesar so (@D'].map((text) => ({ text, conf: 80 }));
    const flat = [{ text: 'Theistarisiyour quick save', conf: 70 }, { text: 'It sits in the corner of your screen. Copy J', conf: 75 }, { text: 'CuiShittP to openit. Je', conf: 60 }, { text: '= smeesm so (Q(B)', conf: 40 }];
    assert.strictEqual(mergeLines([plain, flat]), 'The star is your quick save\nIt sits in the corner of your screen. Copy\nCuishiftP to openit.');
  });
  await t('a clearer second reading replaces a worse first one', () => {
    assert.strictEqual(mergeLines([[{ text: 'Start free tria1', conf: 62 }], [{ text: 'Start free trial', conf: 91 }]]), 'Start free trial');
  });
  await t('light text on a dark block comes out dark on light', () => {
    const w = 60, h = 60, b = Buffer.alloc(w * h * 4);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const o = (y * w + x) * 4, text = x > 26 && x < 34 && y > 20 && y < 40;
      b[o] = text ? 255 : 255; b[o + 1] = text ? 255 : 92; b[o + 2] = text ? 255 : 51; b[o + 3] = 255; // white bar on #335CFF
    }
    const out = normalizeForText(b, w, h);
    const at = (x, y) => out[(y * w + x) * 4];
    assert.ok(at(30, 30) < 120, 'text should be dark: ' + at(30, 30));
    assert.ok(at(3, 3) > 200, 'background should be light: ' + at(3, 3));
  });
  await t('reads the words on a pricing card', async () => {
    const txt = await readText(fs.readFileSync(path.join(__dirname, 'fixture-pricing.png')));
    assert.ok(/Unlimited projects/.test(txt) && /month/.test(txt), txt);
    await stopOcr();
  });

  console.log('fetcher');
  await t('normalizes links', () => {
    assert.strictEqual(normalizeUrl('pin.it/abc'), 'https://pin.it/abc');
    assert.strictEqual(normalizeUrl('www.dribbble.com/shots/1'), 'https://www.dribbble.com/shots/1');
    assert.strictEqual(normalizeUrl('hello world'), null);
    assert.strictEqual(normalizeUrl('javascript:alert(1)'), null);
  });
  await t('parses og tags in either attribute order', () => {
    const r = parseHtml('<meta content="https://cdn.x/a.jpg" property="og:image"><meta property="og:title" content="Nice &amp; clean | Dribbble">', 'https://dribbble.com/s/1');
    assert.strictEqual(r.imageUrl, 'https://cdn.x/a.jpg');
    assert.strictEqual(r.title, 'Nice & clean');
  });
  await t('pinterest image upgrades to originals first', () => {
    const c = pinterestCandidates('https://i.pinimg.com/236x/ab/cd/ef.jpg');
    assert.deepStrictEqual(c.slice(0, 2), ['https://i.pinimg.com/originals/ab/cd/ef.jpg', 'https://i.pinimg.com/736x/ab/cd/ef.jpg']);
  });
  await t('cleans pinterest titles', () => assert.strictEqual(cleanTitle('Pin on Dashboard UI'), 'Dashboard UI'));

  await t('resolves a pinterest short link via redirect + og:image, falling back from originals to 736x', async () => {
    const f = mockFetch({
      'https://pin.it/3xYz': { type: 'text/html', finalUrl: 'https://www.pinterest.com/pin/123/', body: '<meta property="og:image" content="https://i.pinimg.com/736x/aa/bb/cc.jpg"><meta property="og:title" content="Fintech dashboard">' },
      'https://i.pinimg.com/736x/aa/bb/cc.jpg': { type: 'image/jpeg', body: PNG }
    });
    const r = await resolveLink('pin.it/3xYz', f);
    assert.strictEqual(r.site, 'pinterest.com');
    assert.strictEqual(r.title, 'Fintech dashboard');
    assert.ok(r.image && r.image.ext === 'jpg' && r.image.buffer.length === PNG.length);
  });
  await t('pinterest oEmbed fallback when the page has no og:image', async () => {
    const pin = 'https://www.pinterest.com/pin/999/';
    const f = mockFetch({
      [pin]: { type: 'text/html', body: '<html><title>Pinterest</title></html>' },
      [`https://www.pinterest.com/oembed.json?url=${encodeURIComponent(pin)}`]: { type: 'application/json', body: JSON.stringify({ title: 'Brand board', thumbnail_url: 'https://i.pinimg.com/236x/11/22/33.png' }) },
      'https://i.pinimg.com/originals/11/22/33.png': { type: 'image/png', body: PNG }
    });
    const r = await resolveLink(pin, f);
    assert.ok(r.image);
    assert.strictEqual(r.image.ext, 'png');
  });
  await t('direct image URL is downloaded as-is', async () => {
    const f = mockFetch({ 'https://example.com/shots/hero-banner.webp': { type: 'image/webp', body: PNG } });
    const r = await resolveLink('https://example.com/shots/hero-banner.webp', f);
    assert.strictEqual(r.image.ext, 'webp');
    assert.strictEqual(r.title, 'hero banner');
  });
  await t('page without image saves link only with a warning', async () => {
    const f = mockFetch({ 'https://blog.example.com/post': { type: 'text/html', body: '<title>A post</title>' } });
    const r = await resolveLink('https://blog.example.com/post', f);
    assert.strictEqual(r.image, null);
    assert.ok(r.warning);
    assert.strictEqual(r.title, 'A post');
  });
  await t('a site that never answers gives up and saves the link only', async () => {
    const was = timeouts.page; timeouts.page = 150;
    const hang = (_url, opts) => new Promise((_, no) => opts.signal.addEventListener('abort', () => no(new Error('aborted'))));
    const t0 = Date.now();
    const r = await resolveLink('https://slow.example.com/post', hang);
    timeouts.page = was;
    assert.ok(Date.now() - t0 < 2000);
    assert.strictEqual(r.image, null);
    assert.match(r.warning, /too long/);
  });
  await t('a page whose body never finishes also gives up', async () => {
    const was = timeouts.page; timeouts.page = 150;
    const stall = async (url) => ({ ok: true, status: 200, url, headers: { get: () => 'text/html' }, text: () => new Promise(() => {}) });
    const r = await resolveLink('https://slow.example.com/body', stall);
    timeouts.page = was;
    assert.match(r.warning, /too long/);
  });
  await t('finds a playable video on a page', async () => {
    const html = '<meta property="og:image" content="https://cdn.x/p.jpg"><meta property="og:video" content="https://cdn.x/clip.mp4">';
    const p = parseHtml(html, 'https://x.com/a');
    assert.strictEqual(p.videoUrl, 'https://cdn.x/clip.mp4'); assert.strictEqual(p.isVideo, true);
    const pin = parseHtml('<script>{"video_list":{"V_720P":{"url":"https://v1.pinimg.com/videos/mc/720p/ab/cd/ef.mp4"}},"is_video":true}</script>', 'https://www.pinterest.com/pin/1/');
    assert.strictEqual(pin.videoUrl, 'https://v1.pinimg.com/videos/mc/720p/ab/cd/ef.mp4');
    const hls = parseHtml('<meta property="og:video" content="https://cdn.x/s.m3u8">', 'https://x.com/a');
    assert.strictEqual(hls.videoUrl, null); assert.strictEqual(hls.isVideo, true);
  });
  await t('unreachable page still returns the link', async () => {
    const r = await resolveLink('https://down.example.com/x', async () => { throw new Error('ENOTFOUND'); });
    assert.ok(r.warning && !r.image);
  });

  await t('export zip: valid archive with names and contents intact', () => {
    const { writeZip, crc32 } = require('../lib/zip');
    const os = require('os'); const fsx = require('fs'); const p = require('path');
    const file = p.join(os.tmpdir(), `pd-test-${Date.now()}.zip`);
    const a = Buffer.from('first image bytes'), b = Buffer.alloc(5000, 7);
    writeZip(file, [{ name: 'Pricing table.png', data: a }, { name: 'Ünïcode (2).jpg', data: b }]);
    const z = fsx.readFileSync(file); fsx.unlinkSync(file);
    assert.strictEqual(z.readUInt32LE(0), 0x04034b50);
    const end = z.length - 22; assert.strictEqual(z.readUInt32LE(end), 0x06054b50);
    assert.strictEqual(z.readUInt16LE(end + 10), 2);
    assert.strictEqual(z.readUInt32LE(14), crc32(a));
    assert.ok(z.includes(Buffer.from('Ünïcode (2).jpg', 'utf8')));
    assert.strictEqual(crc32(Buffer.from('123456789')), 0xCBF43926);
  });

  await t('backup zip: files on disk round-trip, damage is caught', () => {
    const { writeZip, readZip } = require('../lib/zip');
    const os = require('os'); const fsx = require('fs'); const p = require('path');
    const dir = fsx.mkdtempSync(p.join(os.tmpdir(), 'pd-bk-'));
    const img = p.join(dir, 'a.png'); fsx.writeFileSync(img, Buffer.alloc(3000, 9));
    const lib = Buffer.from(JSON.stringify({ items: [{ id: 'a' }], collections: ['UI'] }));
    const file = p.join(dir, 'backup.zip');
    writeZip(file, [{ name: 'pandora.json', data: lib }, { name: 'images/a.png', file: img }, { name: 'images/thumbs/a.jpg', data: Buffer.from('t') }]);
    const back = readZip(file);
    assert.deepStrictEqual(back.map((e) => e.name), ['pandora.json', 'images/a.png', 'images/thumbs/a.jpg']);
    assert.ok(back[0].data.equals(lib) && back[1].data.equals(fsx.readFileSync(img)));
    const z = fsx.readFileSync(file); z[30 + 'pandora.json'.length + 2] ^= 0xff; fsx.writeFileSync(file, z);
    assert.throws(() => readZip(file), /damaged/);
    fsx.writeFileSync(file, 'not a zip'); assert.throws(() => readZip(file), /isn't a zip/);
    fsx.rmSync(dir, { recursive: true, force: true });
  });

  await t('sensitive text: passwords, keys, tokens and card numbers are found and masked; ordinary text is not', () => {
    const S = require('../lib/sensitive');
    assert.deepStrictEqual(S.kindsIn('wifi password: hunter22'), ['password']);
    assert.deepStrictEqual(S.kindsIn('card 4242 4242 4242 4242'), ['card']);
    assert.deepStrictEqual(S.kindsIn('sk-proj-abcDEF1234567890abcdefXYZ', 'AKIAIOSFODNN7EXAMPLE', 'ghp_0123456789abcdefghijABCDEFGHIJ0123'), ['key']);
    for (const ok of ['Forgot password? Reset it', 'order 1234 5678 9012 3456', 'pin.it/abc123', 'password is required', 'Phone +44 7700 900123']) assert.deepStrictEqual(S.sureIn(ok), [], ok);
    assert.strictEqual(S.maskText('wifi password: hunter22'), 'wifi password: ••••••••');
    assert.ok(S.maskText('my card 4242424242424242').endsWith('4242') && !S.maskText('my card 4242424242424242').includes('42424242'));
    assert.strictEqual(S.describe(['password', 'card']), 'a password and a card number');
  });

  await t('sensitive text: every kind on the list is found, and what only looks like one is not', () => {
    const S = require('../lib/sensitive'); // all of these are made up
    for (const [text, kind] of [
      ['Wi-Fi: Studio 5G / lantern2026', 'password'], ['WIFI:T:WPA;S:Studio;P:lantern2026;;', 'password'], ['DB_PASSWORD=marble-door-9', 'password'], ['postgres://app:marble9door@db.example:5432/app', 'password'],
      ['PIN: 4821', 'pin'], ['OTP 482913', 'otp'], ['482913 is your Acme verification code', 'otp'], ['Backup codes:\n4f9a-81bc\n77de-02fa', 'backup'], ['First pet: Biscuit', 'answer'],
      ['STRIPE_HOOK_SECRET=whsec_1234567890abcdef', 'key'], ['-----BEGIN RSA PRIVATE KEY-----\nabc\n-----END RSA PRIVATE KEY-----', 'private'], ['https://hooks.slack.com/services/T000/B000/0000', 'hook'], ['https://example.com/login?token=abc123def456ghi', 'hook'],
      ['Licence key: AB12C-34DEF-56GH7', 'licence'], ['Seed phrase: apple river stone cloud paper light green table chair mouse house wind', 'seed'],
      ['4242 4242 4242 4242', 'card'], ['CVV 123', 'cvv'], ['GB82 WEST 1234 5698 7654 32', 'bank'], ['Account no: 123456789012', 'bank'],
      ['Aadhaar: 2345 6789 0124', 'aadhaar'], ['ABCPE1234F', 'pan'], ['078-05-1120', 'ssn'], ['Passport no. K1234567', 'passport'], ['Driving licence: KA01 20110012345', 'driving'],
      ['+91 98765 43210', 'phone'], ['ana.k@okaxis', 'upi'], ['DOB: 12/05/1990', 'dob'], ['Flat 12, Rose Court, Pune 411001', 'address'], ['Flat 12\nRose Court\nPune 411001', 'address'],
    ]) { assert.deepStrictEqual(S.kindsIn(text), [kind], text); assert.deepStrictEqual(S.sureIn(text), ['phone', 'upi', 'dob', 'address'].includes(kind) ? [] : [kind], text); assert.ok(S.maskText(text).includes('••••••••'), text); }
    for (const ok of ['1000 2000 3000 4000', 'Sizes 1200 1600 1920 2400', 'Tracking 919876543210', 'Meeting 12-12-2026 at 10:30, room 4', 'Pin 2024 posters to the wall', 'API_KEY=process.env.API_KEY', 'password: string', 'border radius 12 16 20 24 28 32', 'ana@example.com', 'ABCDE1234F']) assert.deepStrictEqual(S.kindsIn(ok), [], ok);
    assert.strictEqual(S.maskText('password: abc12'), S.maskText('password: abc12def34ghi56')); // the dots never give the length away
  });

  await t('masking: sure things are hidden at once, a phone number waits to be asked about, and each piece keeps its own choice', () => {
    const S = require('../lib/sensitive'), N = require('../lib/notes'), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pd-bare-')), lib = new Library(dir);
    const id = S.idOf('+91 98765 43210'), again = (i) => new Library(dir).data.items.find((x) => x.id === i.id);
    const phone = lib.addItem({ kind: 'note', title: 'p', text: 'Ana +91 98765 43210' }), both = lib.addItem({ kind: 'note', title: 'b', text: 'PIN: 4821\nAna +91 98765 43210\nhello' });
    assert.strictEqual(phone.masked, undefined); assert.deepStrictEqual(phone.sensitive, ['phone']);
    assert.strictEqual(both.masked, true); assert.deepStrictEqual(both.bare, [id]); assert.deepStrictEqual(S.partsOf(both).map((p) => p.kind), ['pin', 'phone']);
    assert.deepStrictEqual(N.toBlocks(both.text, { hide: { bare: both.bare } }).map((b) => b.kind), ['secret', 'text']);
    lib.updateItem(both.id, { bare: [] }); assert.strictEqual(again(both).bare, undefined); // and it stays hidden after a restart
    lib.updateItem(both.id, { bare: [S.idOf('4821')] }); assert.deepStrictEqual(again(both).bare, [S.idOf('4821')]);
    lib.updateItem(both.id, { masked: false }); assert.strictEqual(both.bare, undefined); lib.updateItem(both.id, { text: `${both.text}\nCVV 123` }); assert.strictEqual(again(both).masked, true); assert.deepStrictEqual(again(both).bare, [S.idOf('4821'), id]); // kept visible stays visible, what is new is masked
    lib.updateItem(both.id, { text: both.text.replace('4821', '4822') }); assert.deepStrictEqual(both.bare, [S.idOf('4822'), id]); // a corrected PIN is as readable as it was
    lib.updateItem(phone.id, { text: 'Ana +91 98765 43210\npassword: hunter22' }); assert.strictEqual(phone.masked, true); assert.deepStrictEqual(phone.bare, [id]);
    lib.updateItem(phone.id, { text: 'nothing left' }); assert.strictEqual(phone.masked, undefined);
    const own = lib.addItem({ kind: 'note', title: 'o', text: 'marble' }); lib.updateItem(own.id, { masked: true }); lib.updateItem(own.id, { text: 'marble\nAna +91 98765 43210' });
    assert.strictEqual(again(own).whole, true); assert.ok(S.isWhole(own));
    const pic = lib.addItem({ kind: 'image', title: 'shot', ext: 'png' }, Buffer.from('x')); lib.setMeta(pic.id, { text: 'Ana +91 98765 43210' }); assert.strictEqual(pic.masked, undefined); assert.strictEqual(pic.sensitive, undefined);
    // a library from before the list grew: a note hidden whole stays whole, a phone number in a masked note stays readable
    const file = path.join(dir, 'pandora.json'), d = JSON.parse(fs.readFileSync(file, 'utf8'));
    d.items = [{ id: 'w', kind: 'note', title: 'w', text: 'Ana +91 98765 43210', masked: true }, { id: 'k', kind: 'note', title: 'k', text: 'password: hunter22\nAna +91 98765 43210', masked: true, sensitive: ['password'] }]; fs.writeFileSync(file, JSON.stringify(d));
    const [w, k] = new Library(dir).data.items; assert.strictEqual(w.whole, true); assert.strictEqual(k.whole, undefined); assert.deepStrictEqual(k.bare, [id]);
  });

  await t('sensitive text: a password nobody labelled, beside an address or alone, and what only looks like one', () => {
    const S = require('../lib/sensitive');
    for (const [text, hidden] of [
      ['ana@example.com\nSunrise@4821', 'Sunrise@4821'], ['ana@example.com\r\n\r\n  Sunrise@4821  \r\n', 'Sunrise@4821'], ['ana@example.com\nsunrise4821', 'sunrise4821'], ['ana@example.com\nsunrise!', 'sunrise!'],
      ['ana@example.com:sunrise4821', 'sunrise4821'], ['ana@example.com / Sunrise#48', 'Sunrise#48'], ['ana@example.com Sunrise@4821', 'Sunrise@4821'], ['Netflix\nana@example.com\nSunrise@4821\nprofile 2', 'Sunrise@4821'],
      ['username: ana_k\nSunrise@4821', 'Sunrise@4821'], ['Sunrise@4821', 'Sunrise@4821'], ['Studio wifi\nSunrise@4821', 'Sunrise@4821'], ['pw: sunrise', 'sunrise'],
    ]) { assert.deepStrictEqual(S.kindsIn(text), ['password'], text); const m = S.maskText(text); assert.ok(!m.includes(hidden) && m.includes('•'), text); if (text.includes('ana@')) assert.ok(m.includes('ana@example.com'), text); }
    for (const ok of [
      'ana@example.com', 'ana@example.com\nben@example.com', 'ana@example.com\n+44 7700 900123', 'ana@example.com\nwww.example.com', 'ana@example.com\nexample.com/ana2026', 'ana@example.com\n@ana_2026', 'ana@example.com\nDesigner', 'ana@example.com\n12 High Street',
      'ana@example.com\nINV-20418', 'ana@example.com\nreport2026.pdf', 'ana@example.com\n#FF7A00', 'Mail ana@example.com before 10:30am', 'Mail ana@example.com today', 'git@github.com:ana/box2026.git', 'ana@example.com:8080',
      'React@18.2.0', 'Icon@2x', 'Order#120456', 'Starting@499', 'Invoice\nINV-20418', 'https://example.com/Path@2026', 'Notes_2026.md', 'Q4-2026', '#ShotOniPhone15', 'Meet @Ana2026 at 5', 'const Total2026 = a * b', 'oklch(0.7 0.1 200)', 'iPhone15Pro', 'pw is short for password',
    ]) assert.deepStrictEqual(S.sureIn(ok), [], ok);
  });

  await t('sensitive text: a recovery phrase nobody labelled checks itself; other lists of words are left alone', () => {
    const S = require('../lib/sensitive'); // these two are the public examples of the standard, no one's wallet
    const a = 'legal winner thank year wave sausage worth useful legal winner thank yellow', b = 'void come effort suffer camp survey warrior heavy shoot primary clutch crush open amazing screen patrol group space point ten exist slush involve unfold', list = a.split(' ');
    for (const text of [a, b, `my wallet ${a} keep safe`, list.map((w, i) => `${i + 1}. ${w}`).join('\n'), list.join('\n'), a.toUpperCase()]) { assert.deepStrictEqual(S.sureIn(text), ['seed'], text); assert.ok(!/winner|effort/i.test(S.maskText(text)), text); }
    for (const ok of [a.replace('yellow', 'zebra'), a.replace('yellow', 'zone'), list.slice(0, 11).join(' '), 'nature ocean animal school garden summer music video camera photo travel design', list.join(', ')]) assert.deepStrictEqual(S.sureIn(ok), [], ok);
  });

  await t('something private in a comment masks the save, and Leave visible is respected', () => {
    const lib = new Library(fs.mkdtempSync(path.join(os.tmpdir(), 'pd-say-'))), pic = lib.addItem({ kind: 'image', title: 'shot', ext: 'png' }, Buffer.from('x')), note = lib.addItem({ kind: 'note', title: 'Trip', text: 'Trip to Goa' });
    lib.addComment(pic.id, 'lovely spacing'); assert.strictEqual(pic.masked, undefined);
    lib.addComment(pic.id, 'password: Sunrise@4821'); assert.strictEqual(pic.masked, true); assert.deepStrictEqual(pic.sensitive, ['password']);
    lib.updateItem(pic.id, { masked: false }); lib.addComment(pic.id, 'and it is blue'); assert.strictEqual(pic.masked, false);
    lib.addComment(note.id, 'nice'); assert.strictEqual(note.masked, undefined);
    lib.updateComment(note.id, note.comments[0].at, { text: 'pin: 4821' }); assert.strictEqual(note.masked, true);
  });

  await t('sensitive text: an old save recognised only now is hidden, and one kept visible stays visible', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pd-late-')), lib = new Library(dir), text = 'ana@example.com\nSunrise@4821';
    const pic = lib.addItem({ kind: 'image', title: 'shot', ext: 'png' }, Buffer.from('x')); pic.text = ''; lib.setMeta(pic.id, { text });
    const a = lib.addItem({ kind: 'note', title: 'a', text }), b = lib.addItem({ kind: 'note', title: 'b', text }), c = lib.addItem({ kind: 'note', title: 'c', text }); lib.updateItem(b.id, { masked: false });
    const file = path.join(dir, 'pandora.json'), d = JSON.parse(fs.readFileSync(file, 'utf8')); for (const i of d.items) if (i.id !== c.id) delete i.sensitive; fs.writeFileSync(file, JSON.stringify(d));
    const now = Object.fromEntries(new Library(dir).data.items.map((i) => [i.id, i]));
    assert.strictEqual(now[a.id].masked, true); assert.strictEqual(now[b.id].masked, false); assert.strictEqual(now[c.id].masked, true); assert.strictEqual(now[a.id].text, text); assert.strictEqual(now[pic.id].masked, undefined); assert.deepStrictEqual(now[pic.id].sensitive, ['password']); // an older picture is asked about, not hidden
  });

  await t('notes: text saves, flagged when they look private, masked by choice, kept across restarts', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pd-note-'));
    const lib = new Library(dir);
    const n = lib.addItem({ kind: 'note', title: 'Wifi', text: 'Studio wifi\nwifi password: hunter22' });
    assert.strictEqual(n.kind, 'note'); assert.deepStrictEqual(n.sensitive, ['password']); assert.strictEqual(n.masked, true);
    lib.updateItem(n.id, { masked: true, text: 'Studio wifi\nno secrets now' });
    const img = lib.addItem({ kind: 'image', title: 'shot', ext: 'png' }, Buffer.from('x'));
    lib.setMeta(img.id, { text: 'api_key: sk-live-4f9a8b7c6d5e4f3a2b1c0d9e8f7a' });
    const link = lib.addItem({ kind: 'link', url: 'https://a.b/', title: 'link' });
    lib.addComment(link.id, 'card 4242 4242 4242 4242');
    const again = new Library(dir);
    const N = again.data.items.find((i) => i.id === n.id);
    assert.strictEqual(N.masked, true); assert.strictEqual(N.sensitive, undefined); assert.strictEqual(N.text, 'Studio wifi\nno secrets now');
    assert.deepStrictEqual(again.data.items.find((i) => i.id === img.id).sensitive, ['key']);
    assert.deepStrictEqual(again.data.items.find((i) => i.id === link.id).sensitive, ['card']);
  });

  await t('missing picture sizes are filled in once, after the backup hook', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pd-size-'));
    const lib = new Library(dir);
    const a = lib.addItem({ kind: 'image', title: 'old', ext: 'png' }, Buffer.from('x'));
    const b = lib.addItem({ kind: 'image', title: 'sized', ext: 'png', width: 10, height: 20 }, Buffer.from('y'));
    const l = lib.addItem({ kind: 'link', url: 'https://a.b/', title: 'link' });
    let backups = 0;
    const n = lib.backfillSizes((f) => (f.endsWith(a.image) ? { width: 1600, height: 400 } : null), () => backups++);
    assert.strictEqual(n, 1); assert.strictEqual(backups, 1);
    const again = new Library(dir);
    const A = again.data.items.find((i) => i.id === a.id);
    assert.deepStrictEqual([A.width, A.height], [1600, 400]);
    assert.deepStrictEqual([again.data.items.find((i) => i.id === b.id).width], [10]);
    assert.strictEqual(again.data.items.find((i) => i.id === l.id).width, null);
    assert.strictEqual(again.backfillSizes(() => ({ width: 1, height: 1 }), () => backups++), 0);
    assert.strictEqual(backups, 1);
    fs.rmSync(dir, { recursive: true, force: true });
  });

  await t('updates: only newer, published releases, newest first, with their notes', () => {
    const { pickReleases, newer, parseVersion } = require('../lib/updater');
    assert.ok(newer('1.4.0', '1.3.0') && newer('v1.3.10', '1.3.9') && newer('2.0.0', '1.99.99'));
    assert.ok(!newer('1.3.0', '1.3.0') && !newer('1.2.9', '1.3.0') && !newer('banana', '1.0.0'));
    assert.strictEqual(parseVersion('v1.2'), null);
    const rel = (tag, extra = {}) => ({ tag_name: tag, name: `Pandora ${tag}`, body: `notes ${tag}`, html_url: `https://x/${tag}`, published_at: '2026-12-05T00:00:00Z', assets: [{ name: 'latest.yml' }], ...extra });
    const list = [rel('v1.3.1'), rel('v1.5.0', { draft: true }), rel('v1.4.0-beta.1'), rel('v1.4.0', { assets: [] }), rel('v1.2.0'), rel('website-2'), rel('v1.3.0'), rel('v1.6.0', { prerelease: true })];
    const got = pickReleases(list, '1.3.0');
    assert.deepStrictEqual(got.map((r) => r.version), ['1.4.0', '1.3.1']);
    assert.strictEqual(got[0].installable, false); // no latest.yml: link instead of Update now
    assert.strictEqual(got[1].installable, true);
    assert.strictEqual(got[1].notes, 'notes v1.3.1');
    assert.deepStrictEqual(pickReleases(list, '1.4.0'), []);
    assert.deepStrictEqual(pickReleases(null, '1.0.0'), []);
  });

  console.log('\nbig and broken libraries');
  const fresh = () => fs.mkdtempSync(path.join(os.tmpdir(), 'pandora-edge-'));
  await t('a damaged pandora.json is kept, and the copy from the write before is used', () => {
    const d = fresh();
    const lib = new Library(d);
    lib.addItem({ kind: 'image', title: 'first' }, PNG);
    lib.addItem({ kind: 'image', title: 'second' }, PNG); // pandora.json.bak now holds "first"
    fs.writeFileSync(path.join(d, 'pandora.json'), '{"items": [ {"id": "cut sho');
    const back = new Library(d);
    assert.deepStrictEqual(back.data.items.map((i) => i.title), ['first']);
    assert.strictEqual(back.recovered.from, 'backup');
    assert.ok(fs.readdirSync(d).some((f) => /^pandora\.damaged-.*\.json$/.test(f)), 'damaged file kept');
    fs.rmSync(d, { recursive: true, force: true });
  });
  await t('a damaged pandora.json with no earlier copy is kept aside, never overwritten', () => {
    const d = fresh();
    fs.mkdirSync(path.join(d, 'images'), { recursive: true });
    fs.writeFileSync(path.join(d, 'pandora.json'), 'garbage');
    const lib = new Library(d);
    assert.strictEqual(lib.recovered.from, 'nothing');
    lib.addItem({ kind: 'image', title: 'after' }, PNG);
    const kept = fs.readdirSync(d).find((f) => /^pandora\.damaged-/.test(f));
    assert.strictEqual(fs.readFileSync(path.join(d, kept), 'utf8'), 'garbage');
    fs.rmSync(d, { recursive: true, force: true });
  });
  await t('broken entries are skipped or repaired; one bad save never stops the library opening', () => {
    const d = fresh();
    fs.mkdirSync(path.join(d, 'images'), { recursive: true });
    fs.writeFileSync(path.join(d, 'pandora.json'), JSON.stringify({
      collections: ['UI', 42, null, 'UI', '  Spaced  '],
      items: [null, 'text', 7, [], { id: 'a', title: 12345, collections: 'UI', width: 'wide', height: -3, createdAt: 'yesterday', comments: [null, { text: 'ok' }], image: '../../evil.png' },
        { id: 'a', title: 'same id' }, { title: 'no id' }, { id: 'ü-日本', title: '日本語 🎉', collections: ['Ünïcode', 5] }],
      trash: [{ id: 'a', title: 'also a', deletedAt: 'never' }, undefined]
    }));
    const lib = new Library(d);
    assert.strictEqual(lib.data.items.length, 4);
    const ids = [...lib.data.items, ...lib.data.trash].map((i) => i.id);
    assert.strictEqual(new Set(ids).size, ids.length, 'ids are unique');
    const a = lib.data.items[0];
    assert.strictEqual(a.title, '12345');
    assert.deepStrictEqual(a.collections, []);
    assert.strictEqual(a.width, null); assert.strictEqual(a.height, null);
    assert.strictEqual(a.image, 'evil.png', 'paths cannot leave the images folder');
    assert.deepStrictEqual(a.comments, [{ text: 'ok' }]);
    assert.ok(!isNaN(Date.parse(a.createdAt)) && !isNaN(Date.parse(lib.data.trash[0].deletedAt)));
    assert.deepStrictEqual(lib.data.collections.slice(0, 2), ['UI', 'Spaced']);
    assert.deepStrictEqual(lib.data.items[3].collections, ['Ünïcode']);
    assert.ok(lib.data.collections.includes('Ünïcode'));
    fs.rmSync(d, { recursive: true, force: true });
  });
  await t('a full disk: the change stays in memory, pandora.json is untouched, and the next write catches up', () => {
    const d = fresh();
    const lib = new Library(d);
    lib.addItem({ kind: 'image', title: 'kept' }, PNG);
    const before = fs.readFileSync(path.join(d, 'pandora.json'), 'utf8');
    const real = fs.writeFileSync; let errors = [];
    lib.onWriteError = (e) => errors.push(e && e.code);
    fs.writeFileSync = (f, ...a) => { if (String(f).endsWith('.tmp')) throw Object.assign(new Error('no space'), { code: 'ENOSPC' }); return real(f, ...a); };
    try { assert.throws(() => lib.addCollection('Lost?'), /disk is full/); } finally { fs.writeFileSync = real; }
    assert.strictEqual(fs.readFileSync(path.join(d, 'pandora.json'), 'utf8'), before);
    assert.ok(!fs.existsSync(path.join(d, 'pandora.json.tmp')));
    assert.ok(lib.data.collections.includes('Lost?'));
    lib.flush();
    assert.ok(new Library(d).data.collections.includes('Lost?'));
    assert.deepStrictEqual(errors, ['ENOSPC', null]);
    fs.rmSync(d, { recursive: true, force: true });
  });
  await t('a library file held by another program (OneDrive, a virus scanner): the save works, and is written when it is free', async () => {
    const dir = fresh(), l = new Library(dir), real = fs.renameSync; let n = 3; const held = () => { throw Object.assign(new Error('EPERM'), { code: 'EPERM' }); };
    const titles = () => JSON.parse(fs.readFileSync(path.join(dir, 'pandora.json'), 'utf8')).items.map((i) => i.title);
    try {
      fs.renameSync = (a, b) => (n-- > 0 ? held() : real(a, b));
      l.addItem({ kind: 'note', title: 'blink', text: 'blink' }); assert.deepStrictEqual(titles(), ['blink']);
      n = 1e9; l.addItem({ kind: 'note', title: 'longer', text: 'longer' }); assert.strictEqual(l.writeError || null, null); assert.deepStrictEqual(titles(), ['blink']);
      n = 0; await new Promise((r) => setTimeout(r, 900)); assert.deepStrictEqual(titles(), ['longer', 'blink']);
    } finally { fs.renameSync = real; }
    fs.rmSync(dir, { recursive: true, force: true });
  });
  await t('background results are grouped into one write, and flush writes them now', () => {
    const d = fresh();
    const lib = new Library(d);
    const it = lib.addItem({ kind: 'image', title: 'x' }, PNG);
    let writes = 0; const real = fs.renameSync; fs.renameSync = (...a) => { writes++; return real(...a); };
    try { for (let k = 0; k < 50; k++) lib.setMeta(it.id, { text: 'words ' + k }); } finally { fs.renameSync = real; }
    assert.strictEqual(writes, 0);
    lib.flush();
    assert.strictEqual(new Library(d).data.items[0].text, 'words 49');
    fs.rmSync(d, { recursive: true, force: true });
  });
  await t('changes are tracked per save, so the gallery is sent only what changed', () => {
    const d = fresh();
    const lib = new Library(d);
    const a = lib.addItem({ kind: 'image', title: 'a' }, PNG), b = lib.addItem({ kind: 'image', title: 'b' }, PNG);
    lib.takeChanges();
    lib.addComment(a.id, 'hi'); lib.deleteItem(b.id);
    assert.deepStrictEqual([...lib.takeChanges().ids].sort(), [a.id, b.id].sort());
    assert.strictEqual(lib.takeChanges().ids.size, 0);
    lib.renameCollection('UI', 'Screens');
    assert.strictEqual(lib.takeChanges().all, true);
    fs.rmSync(d, { recursive: true, force: true });
  });
  await t('picture sizes come from the file header (PNG, JPEG incl. EXIF rotation, GIF, WebP, BMP)', () => {
    const { sizeOf } = require('../lib/imagesize');
    const { png } = require('./fixtures/messy-library');
    assert.deepStrictEqual(sizeOf(png(37, 21, '#000000', '#ffffff', '#ff0000')), { width: 37, height: 21 });
    const sof = Buffer.from([0xff, 0xc0, 0x00, 0x11, 0x08, 0x02, 0x58, 0x03, 0x20]); // 800 × 600
    assert.deepStrictEqual(sizeOf(Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x04, 0, 0]), sof, Buffer.alloc(16)])), { width: 800, height: 600 });
    const tiff = Buffer.alloc(26); tiff.write('MM'); tiff.writeUInt16BE(42, 2); tiff.writeUInt32BE(8, 4); tiff.writeUInt16BE(1, 8);
    tiff.writeUInt16BE(0x0112, 10); tiff.writeUInt16BE(3, 12); tiff.writeUInt32BE(1, 14); tiff.writeUInt16BE(6, 18); // orientation 6: turned
    const body = Buffer.concat([Buffer.from('Exif\0\0', 'latin1'), tiff]);
    const app1 = Buffer.concat([Buffer.from([0xff, 0xe1, (body.length + 2) >> 8, (body.length + 2) & 255]), body]);
    assert.deepStrictEqual(sizeOf(Buffer.concat([Buffer.from([0xff, 0xd8]), app1, sof, Buffer.alloc(16)])), { width: 600, height: 800 }, 'rotated phone photo');
    const gif = Buffer.alloc(30); gif.write('GIF89a'); gif.writeUInt16LE(320, 6); gif.writeUInt16LE(240, 8);
    assert.deepStrictEqual(sizeOf(gif), { width: 320, height: 240 });
    const webp = Buffer.alloc(40); webp.write('RIFF'); webp.write('WEBPVP8X', 8); webp.writeUIntLE(1919, 24, 3); webp.writeUIntLE(1079, 27, 3);
    assert.deepStrictEqual(sizeOf(webp), { width: 1920, height: 1080 });
    const bmp = Buffer.alloc(40); bmp.write('BM'); bmp.writeInt32LE(64, 18); bmp.writeInt32LE(-48, 22);
    assert.deepStrictEqual(sizeOf(bmp), { width: 64, height: 48 });
    assert.strictEqual(sizeOf(Buffer.from('not a picture at all, just words')), null);
  });
  await t('zip: more than 65,535 files switches to ZIP64 and reads back', () => {
    const { writeZip, listZip, readZip } = require('../lib/zip');
    const d = fresh(); const file = path.join(d, 'many.zip');
    const n = 70000;
    writeZip(file, Array.from({ length: n }, (_, k) => ({ name: `images/${k}.txt`, data: Buffer.from(String(k)) })));
    const list = listZip(file);
    assert.strictEqual(list.length, n);
    const back = readZip(file);
    assert.strictEqual(back[69999].data.toString(), '69999');
    fs.rmSync(d, { recursive: true, force: true });
  });
  await t('zip: a picture deleted during a backup is left out instead of failing it', async () => {
    const { writeZipAsync, readZip } = require('../lib/zip');
    const d = fresh(); const file = path.join(d, 'b.zip');
    fs.writeFileSync(path.join(d, 'a.png'), PNG);
    await writeZipAsync(file, [{ name: 'images/a.png', file: path.join(d, 'a.png') }, { name: 'images/gone.png', file: path.join(d, 'gone.png') }]);
    assert.deepStrictEqual(readZip(file).map((e) => e.name), ['images/a.png']);
    fs.rmSync(d, { recursive: true, force: true });
  });
  await t('10,000 saves: opens, changes and empties Trash quickly', () => {
    const { buildBigLibrary } = require('./fixtures/big-library');
    const d = fresh();
    const b = buildBigLibrary(d, { count: 10000, big: 0, thumbs: false });
    let t0 = Date.now(); const lib = new Library(b.root); const load = Date.now() - t0;
    assert.strictEqual(lib.data.items.length, 10000);
    t0 = Date.now(); lib.addComment(lib.data.items[9999].id, 'last one'); const write = Date.now() - t0;
    t0 = Date.now(); const gone = lib.purgeExpired(1, Date.now() + 864e5 * 60); const purge = Date.now() - t0;
    assert.strictEqual(gone, 1000);
    console.log(`      load ${load} ms, one change ${write} ms, Trash of 1,000 emptied ${purge} ms`);
    assert.ok(load < 3000 && write < 1500 && purge < 5000);
    fs.rmSync(d, { recursive: true, force: true });
  });

  await t('start with Windows: written quoted, read back on, Task Manager off respected', () => {
    const { makeStartup, exeOf } = require('../lib/startup');
    const exe = 'C:\\Program Files\\Pandora\\Pandora.exe';
    const RUN = 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Run';
    const OK = 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\StartupApproved\\Run';
    const reg = {}; // key -> { name -> [type, value] }, a stand-in for reg.exe
    const run = (a) => {
      const [op, key, , name] = a; const k = (reg[key] = reg[key] || {});
      if (op === 'query') { if (!k[name]) throw new Error('not found'); return `\r\n${key}\r\n    ${name}    ${k[name][0]}    ${k[name][1]}\r\n`; }
      if (op === 'add') { k[name] = [a[5], a[7]]; return ''; }
      if (op === 'delete') { if (!k[name]) throw new Error('not found'); delete k[name]; return ''; }
    };
    const s = makeStartup({ name: 'com.himang.pandora', exe, run });
    assert.strictEqual(s.get(), false);
    assert.strictEqual(s.set(true), true);
    assert.strictEqual(reg[RUN]['com.himang.pandora'][1], `"${exe}" --hidden`);
    // What Electron used to write: unquoted, which it then read back as "C:\Program".
    reg[RUN]['com.himang.pandora'][1] = `${exe} --hidden`;
    assert.strictEqual(exeOf(reg[RUN]['com.himang.pandora'][1]), exe);
    assert.strictEqual(s.get(), true);
    reg[OK] = { 'com.himang.pandora': ['REG_BINARY', '030000000000000000000000'] }; // switched off in Task Manager
    assert.strictEqual(s.get(), false);
    assert.strictEqual(s.set(true), true); // turning it on here undoes that
    assert.strictEqual(s.set(false), false);
    assert.strictEqual(reg[RUN]['com.himang.pandora'], undefined);
    assert.strictEqual(makeStartup({ name: 'com.himang.pandora', exe: 'D:\\Other\\Pandora.exe', run }).get(), false);
  });

  await t('notes: text turns into pieces and back without losing anything', () => {
    const N = require('../lib/notes');
    const mixed = 'Slide it, never animate its width.\n\nSecond thought.\n\n- [ ] Slide the cards\n- [x] Lay out once\n\n```js\nconst a = 1;\n\n  a();\n```\n\nStrip colours:\n\n#0E1214 #7735FF\n\nThe end';
    const b = N.toBlocks(mixed);
    assert.deepStrictEqual(b.map((x) => x.kind), ['text', 'list', 'code', 'text', 'colour', 'text']);
    assert.deepStrictEqual(b[1].items, [{ t: 'Slide the cards', done: false }, { t: 'Lay out once', done: true }]);
    assert.strictEqual(b[2].text, 'const a = 1;\n\n  a();');
    assert.strictEqual(N.toText(b), mixed);
    assert.deepStrictEqual(N.kindsOf(b), { label: 'mixed', has: ['plain', 'list', 'code', 'colour'], done: 1, items: 2 });
    // code that holds ``` itself survives, an opening ``` that never closes stays text
    const odd = [{ kind: 'text', text: 'a' }, { kind: 'code', lang: 'txt', text: 'x\n```\ny' }];
    assert.deepStrictEqual(N.toBlocks(N.toText(odd)), odd);
    assert.deepStrictEqual(N.toBlocks('hello\n```\nworld').map((x) => x.kind), ['text']);
  });
  await t('notes: ones written before mixed notes open as they did', () => {
    const N = require('../lib/notes'); const k = (s, o) => N.toBlocks(s, o).map((x) => x.kind).join();
    assert.strictEqual(k('Pick up the frames on Thursday and ask about the matte finish.'), 'text');
    assert.strictEqual(k('https://transitions.dev/x'), 'link');
    assert.strictEqual(k('#2B1B3D, #5A2A6B\n#A13D7A'), 'colour');
    assert.strictEqual(k('119 53 255\n12 3 4'), 'colour'); assert.strictEqual(N.toText(N.toBlocks('119 53 255\n12 3 4')), '119 53 255\n12 3 4');
    assert.strictEqual(k('Redo the icon set\n- [x] Redraw\n- [ ] Export'), 'text,list');
    assert.strictEqual(k('- milk\n- eggs'), 'list'); assert.strictEqual(k('- milk\n- eggs', { kind: 'plain' }), 'text');
    assert.strictEqual(k('milk\neggs', { kind: 'list' }), 'list');
    assert.strictEqual(k('Fixed in\n\n#123'), 'text');
    assert.strictEqual(k("import x from 'y';\nconst a = () => {\n  x();\n};"), 'code');
    assert.strictEqual(k('Dear Anya;\nthanks for the photos.\nSee you soon'), 'text');
    assert.deepStrictEqual(N.parseColour('oklch(0.72 0.17 163)').slice(0, 3).map((n) => Math.round(n / 8)), [0, 25, 17]);
    assert.ok(N.isAutoTitle('Redo the icon set', 'Redo the icon set\n- [x] a')); assert.ok(!N.isAutoTitle('Icons', 'Redo the icon set'));
    assert.strictEqual(N.noteTitle('```js\nlet a;\n```'), 'let a;'); assert.strictEqual(N.noteTitle('- [ ] Milk'), 'Milk');
  });
  await t('notes: a masked note hides only the private lines, and saving keeps them exact', () => {
    const N = require('../lib/notes');
    const s = 'Staging login\n\npassword: hunter2024\ntoken = abcdef1234567890\n\nAsk Anya for access';
    const b = N.toBlocks(s, { hide: true });
    assert.deepStrictEqual(b.map((x) => x.kind), ['text', 'secret', 'text']);
    const own = 'ana.r@studio.example\nmarble\n\n- door 12', o = N.toBlocks(own, { hide: true }); // masked by hand, nothing in it looks private
    assert.ok(o.every((x) => x.kind === 'secret')); assert.strictEqual(N.toText(o), own);
    assert.deepStrictEqual(b[1].lines.map((l) => N.secretRows(l)[0].label), ['password', 'token']);
    assert.strictEqual(N.toText(b), s);
    const code = '```js\nconst password = "hunter2024";\n```\n\nok';
    assert.deepStrictEqual(N.toBlocks(code, { hide: true }).map((x) => x.kind), ['secret', 'text']); assert.strictEqual(N.toText(N.toBlocks(code, { hide: true })), code);
  });

  await t('notes: subheadings, pictures and highlights come back as written, and read as plain words', () => {
    const N = require('../lib/notes'), M = require('../lib/marks');
    const pic = '![Hero shot|1200x800](images/notes/0a1b2c3d.png)';
    const s = `Try ==two weights== here.\n\n## Type ==scale==\n\n${pic}\n\n- [ ] Ask ==Anya==\n- [x] Done\n\n\`\`\`js\nif (a ==b== c) x();\n## not a heading\n\`\`\``;
    const b = N.toBlocks(s);
    assert.deepStrictEqual(b.map((x) => x.kind), ['text', 'head', 'image', 'list', 'code']);
    assert.deepStrictEqual(b[2], { kind: 'image', file: '0a1b2c3d.png', alt: 'Hero shot', w: 1200, h: 800 });
    assert.strictEqual(N.toText(b), s);
    assert.deepStrictEqual(N.kindsOf(b).has, ['plain', 'image', 'list', 'code']);
    assert.strictEqual(N.copyText(s), 'Try two weights here.\n\nType scale\n\n- [ ] Ask Anya\n- [x] Done\n\n```js\nif (a ==b== c) x();\n## not a heading\n```');
    assert.deepStrictEqual(N.picturesIn(s), ['0a1b2c3d.png']);
    assert.strictEqual(N.noteTitle(`${pic}\n\n## Moodboard`), 'Moodboard'); assert.strictEqual(N.noteTitle(pic), 'Picture'); assert.strictEqual(N.copyText(pic), '');
    assert.deepStrictEqual(N.toBlocks('![x](https://a.com/b.png)').map((x) => x.kind), ['text'], 'only Pandora’s own pictures'); assert.deepStrictEqual(N.toBlocks('![x](images/notes/../../a.png)').map((x) => x.kind), ['text']);
    // words that only look like it stay as they are
    for (const w of ['if a == b and c == d', 'a==b and c==d', '====', 'x ==\n== y', '##hash', '#### four']) { assert.strictEqual(M.bare(w), w); assert.strictEqual(N.copyText(w), w); assert.deepStrictEqual(N.toBlocks(w), [{ kind: 'text', text: w }]); }
    assert.ok(N.isAutoTitle('## Type', '## Type\n\nx'), 'a title an older version made');
  });
  await t('notes: highlights follow the words while you type', () => {
    const M = require('../lib/marks');
    const s = M.toggle('one two three', 4, 7); assert.strictEqual(s, 'one ==two== three'); assert.strictEqual(M.toggle(s, 4, 7), 'one two three');
    assert.strictEqual(M.toggle('one two three', 5, 10), 'one t==wo th==\u2060ree'.replace('t==wo', 't\u2060==wo'), 'exactly the letters'); assert.strictEqual(M.toggle('a\n\nb c', 0, 6), '==a==\n\n==b c==', 'line by line');
    assert.strictEqual(M.toggle('one ==two three==', 8, 13), 'one ==two== three'); assert.ok(M.isOn('one ==two three==', 4, 7)); assert.ok(!M.isOn(s, 0, 7));
    assert.strictEqual(M.toggle('f(x) y', 1, 4), 'f\u2060==(x)== y');
    assert.strictEqual(M.retype(s, 'one two! three'), 'one ==two==! three'); assert.strictEqual(M.retype(s, 'one tWwo three'), 'one ==tWwo== three');
    assert.strictEqual(M.retype(s, 'zero one two three'), 'zero one ==two== three'); assert.strictEqual(M.retype(s, 'one  three'), 'one  three'); assert.strictEqual(M.retype(s, ''), '');
    assert.strictEqual(M.cut(s, 0, 5) + '|' + M.cut(s, 5), 'one ==t==|==wo== three');
    // whatever is highlighted and typed, the signs are never left showing
    const words = 'ab (c) d-e, f=g ==h i\nj'; for (let a = 0; a < words.length; a++) for (let z = a + 1; z <= words.length; z++) assert.strictEqual(M.bare(M.toggle(words, a, z)), words, `${a}-${z}`);
  });
  await t('notes: bold, links and the rest share words, and are never left as signs', () => {
    const M = require('../lib/marks'), N = require('../lib/notes'), words = 'ab (c) d-e, f=g ==h i\nj snake_case a**b `x https://a.com/b, naïve हिन्दी ok', kinds = ['mark', 'b', 'i', 'u', 's', 'code', 'link'];
    let seed = 7; const any = (n) => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed % n; };
    for (let k = 0; k < 3000; k++) {
      let raw = words; for (let n = 0; n <= any(5); n++) { const a = any(words.length), kind = kinds[any(7)]; raw = M.toggle(raw, a, a + 1 + any(20), kind, kind === 'link' ? 'https://x.dev/a(b)' : undefined); }
      assert.strictEqual(M.bare(raw), words, raw); assert.deepStrictEqual(M.read(M.cut(raw, 0)), M.read(raw), raw);
    }
    const s = M.toggle('one two three four', 4, 13, 'b'); assert.strictEqual(M.toggle(s, 8, 18), 'one **two** ==**three** four==');
    assert.strictEqual(M.retype('one ==two== x', 'one two x **y**'), 'one ==two== x **y**', 'signs typed out'); assert.strictEqual(M.linkAt('see [docs](https://a.dev)', 5), 'https://a.dev');
    assert.strictEqual(N.copyText('see [the docs](https://a.dev/x), **now**'), 'see the docs (https://a.dev/x), now');
    { // part of a word: written, read back, taken off, and never seen
      const w = 'almost all the main features, (x)y', at = w.indexOf('features'), S = '\u2060';
      for (const [k, a, z] of [['mark', '==', '=='], ['b', '**', '**'], ['s', '~~', '~~'], ['code', '`', '`']]) {
        const on = M.toggle(w, 0, at + 6, k); assert.strictEqual(on, `${a}almost all the main featur${z}${S}es, (x)y`); assert.strictEqual(M.bare(on), w); assert.strictEqual(M.plain(on), w); assert.strictEqual(M.toggle(on, 0, at + 6, k), w);
        const mid = M.toggle(w, at + 1, at + 4, k); assert.strictEqual(mid, `almost all the main f${S}${a}eat${z}${S}ures, (x)y`); assert.deepStrictEqual(M.read(mid).marks, [[at + 1, at + 4, k]]); assert.ok(!M.isOn(mid, at, at + 4, k));
        if (k !== 'code') assert.deepStrictEqual(M.read(M.toggle(on, at + 2, at + 6, k)).marks, [[0, at + 2, k]], 'taken off part of a word');
      }
      assert.strictEqual(M.toggle('two', 1, 2, 'i'), 't<i>w</i>o'); assert.deepStrictEqual(M.read(M.toggle(M.toggle('three', 0, 2, 'mark', 'pink'), 2, 5, 'mark', 'blue')).marks, [[0, 2, 'mark', 'pink'], [2, 5, 'mark', 'blue']]);
      assert.strictEqual(M.retype('one ==two==', 'one twos'), 'one ==twos==', 'a dressed word written on'); assert.deepStrictEqual(M.read(M.retype(M.toggle('features', 0, 3), 'feaXtures')).marks, [[0, 3, 'mark']]); assert.strictEqual(M.bare(`a${S}b`), `a${S}b`);
      assert.deepStrictEqual([M.words('one two three', 5, 10), M.words('one two', 3, 5), M.words('a  b', 1, 3)], [[4, 13], [4, 7], [1, 3]], 'whole words, for who picks that');
    }
    for (const w of ['2**3 and 4**5', '**kwargs and **args', 'it`s', 'https://a.com/**x**', '__init__', '~~', 'a <b> c']) assert.strictEqual(M.bare(w), w);
    assert.strictEqual(require('../lib/sensitive').findSecrets('[here](https://a.dev/?token=abcdef1234567890)').length, 1, 'behind a link too');
  });
  await t('notes: a highlight keeps its own colour, a subheading its size, and older notes are not touched by either', () => {
    const M = require('../lib/marks'), N = require('../lib/notes'), words = 'lead with the picture today', at = [0, 21];
    const pink = M.toggle(words, ...at, 'mark', 'pink'); assert.strictEqual(pink, '==lead with the picture=={pink} today'); assert.strictEqual(M.bare(pink), words); assert.strictEqual(M.plain(pink), words);
    assert.ok(M.isOn(pink, ...at)); assert.ok(M.isOn(pink, ...at, 'mark', 'pink')); assert.ok(!M.isOn(pink, ...at, 'mark', 'blue')); assert.ok(!M.isOn(pink, ...at, 'mark', ''));
    assert.strictEqual(M.toggle(pink, 5, 9, 'mark', 'blue'), '==lead=={pink} ==with=={blue} ==the picture=={pink} today', 'another colour takes its place');
    assert.strictEqual(M.toggle(pink, ...at, 'mark', ''), '==lead with the picture== today'); assert.strictEqual(M.toggle(pink, ...at, 'mark', 'pink'), words); assert.strictEqual(M.toggle(pink, ...at), words, 'the bar takes off any colour');
    assert.strictEqual(M.cut(pink, 5, 9), '==with=={pink}'); assert.strictEqual(M.retype(pink, 'lead with a picture today'), '==lead with a picture=={pink} today'); assert.strictEqual(M.toggle(words, ...at, 'mark', 'red'), '==lead with the picture== today');
    let seed = 11; const any = (n) => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return (seed >> 8) % n; }, text = 'ab (c) d-e, f=g {pink} j snake a**b [x](https://a.dev) ok', bare = M.bare(text);
    for (let k = 0; k < 3000; k++) { let raw = text; for (let n = 0; n < 5; n++) { const a = any(bare.length), kind = ['mark', 'mark', 'b', 'i', 'code'][any(5)]; raw = M.toggle(raw, a, a + 1 + any(20), kind, kind === 'mark' ? ['', 'pink', 'blue', undefined][any(4)] : undefined); } assert.strictEqual(M.bare(raw), bare, raw); }
    const s = '## Big {large}\n\n## As before\n\n## Little {small}\n\n==a=={green}', b = N.toBlocks(s);
    assert.deepStrictEqual(b.slice(0, 3), [{ kind: 'head', text: 'Big', size: 'large' }, { kind: 'head', text: 'As before' }, { kind: 'head', text: 'Little', size: 'small' }]);
    assert.strictEqual(N.toText(b), s); assert.strictEqual(N.copyText(s), 'Big\n\nAs before\n\nLittle\n\na'); assert.strictEqual(N.noteTitle(s), 'Big');
    const own = N.toText([{ kind: 'head', text: 'Sizes {large}' }]); assert.deepStrictEqual(N.toBlocks(own), [{ kind: 'head', text: 'Sizes {large}' }], 'words that look like a size stay words');
    assert.deepStrictEqual(N.toBlocks('one ==two=={pink}\n==three=={blue}').map((x) => x.kind), ['text'], 'braces at the end of a line are not code');
    // the new signs are never read into what was written without them
    for (const w of ['# one', '### three', '{pink} x', 'a == b=={pink}', '## {large}', 'x {large}']) assert.strictEqual(N.toText(N.toBlocks(w)), w);
    assert.deepStrictEqual(N.toBlocks('# one\n### three').map((x) => x.kind), ['text']);
  });
  await t('notes: bullets, numbers and quotes come back as written; dashes still make a list to tick', () => {
    const N = require('../lib/notes'), s = 'Buy\n\n• a **b**\n• c\n\n1. x\n2. y\n\n> q\n>\n> r', b = N.toBlocks(s);
    assert.deepStrictEqual(b.map((x) => x.kind), ['text', 'dots', 'nums', 'quote']); assert.strictEqual(N.toText(b), s); assert.deepStrictEqual(N.kindsOf(b), { label: 'plain', has: ['plain'], done: 0, items: 0 });
    assert.deepStrictEqual(N.toBlocks('- a\n- b').map((x) => x.kind), ['list']); assert.deepStrictEqual(N.toBlocks('5. a').map((x) => x.kind), ['text']); assert.deepStrictEqual(N.toBlocks(s, { kind: 'plain' }).map((x) => x.kind), ['text']);
    { const Q = require('../lib/noteprefs'); assert.strictEqual(Q.tidyPrefs({ mark: '#FACC15', bar: true, tools: ['link'], off: ['i'] }).style, 'dial'); assert.strictEqual(Q.tidyPrefs({ style: 'bar' }).style, 'bar'); } // settings from before there was a dial get it, whoever picks the bar keeps it
    { const F = require('../lib/noteprefs').tidyPrefs; assert.deepStrictEqual(F({}).first, { under: 'u', list: 'dots', head: 'medium', block: 'quote' }); assert.deepStrictEqual(F({ first: { list: 'nums', head: 'huge', x: 1 } }).first, { under: 'u', list: 'nums', head: 'medium', block: 'quote' }); } // what a click in the dial does
    const P = require('../lib/noteprefs'); assert.deepStrictEqual(P.tidyPrefs({ mark: 'red', size: 'xl', bar: 0 }), P.tidyPrefs()); assert.strictEqual(P.tidyPrefs({ mark: '#facc15' }).mark, '#FACC15');
  });
  await t('notes: the bar keeps every button once, in the chosen order, with the hidden ones in their places', () => {
    const P = require('../lib/noteprefs'), p = P.tidyPrefs({ tools: ['link', 'b', 'nope', 'b', 7], off: ['i', 'zz', 'i'] });
    assert.deepStrictEqual(P.tidyPrefs().tools, P.TOOLS); assert.deepStrictEqual(P.tidyPrefs({ tools: 'b', off: {} }), P.tidyPrefs());
    assert.deepStrictEqual(p.tools.slice(0, 4), ['link', 'b', 'i', 'u']); assert.strictEqual(new Set(p.tools).size, P.TOOLS.length); assert.deepStrictEqual(p.off, ['i']);
    const shown = P.shownTools(p); assert(!shown.includes('i')); assert.deepStrictEqual(P.movedTools(p, [shown[1], shown[0], ...shown.slice(2)]).slice(0, 4), ['b', 'link', 'i', 'u']);
  });
  await t('notes: a highlight never hides a password from the check', () => {
    const N = require('../lib/notes'), S = require('../lib/sensitive');
    assert.deepStrictEqual(S.kindsIn('Wifi\n==Sunrise@4821=='), ['password']); assert.strictEqual(S.maskText('password: ==hunter22=='), 'password: ==••••••••==');
    const s = 'Login\n\npassword: ==hunter2024==', b = N.toBlocks(s, { hide: true }); assert.deepStrictEqual(b.map((x) => x.kind), ['text', 'secret']);
    assert.deepStrictEqual(N.secretRows(b[1].lines[0]), [{ label: 'password', value: 'hunter2024' }]); assert.strictEqual(N.toText(b), s);
  });
  await t('notes: a picture’s file stays as long as a note or Trash has it, then goes', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pd-np-')), lib = new Library(dir), line = (f) => `![|2x2](images/notes/${f})`, day = 86400e3;
    const a = lib.addNotePicture(Buffer.from('one'), 'png', Buffer.from('s')), b = lib.addNotePicture(Buffer.from('two'), 'jpg'); assert.strictEqual(lib.addNotePicture(Buffer.from('one'), 'png'), a);
    const has = (f) => fs.existsSync(lib.notePath(f)); assert.throws(() => lib.addNotePicture(Buffer.from('x'), 'exe'));
    const n = lib.addItem({ kind: 'note', title: 'n', text: `${line(a)}\n\n${line(b)}` }), m = lib.addItem({ kind: 'note', title: 'm', text: line(a) });
    assert.strictEqual(lib.sweepNotePictures(Date.now() + 99 * day), 0);
    const old = new Date(Date.now() - 90 * day); fs.utimesSync(lib.notePath(b), old, old);
    lib.updateItem(n.id, { text: line(a) }); assert.strictEqual(lib.sweepNotePictures(), 0, 'counted from when it was taken out'); assert.ok(has(b));
    assert.strictEqual(lib.sweepNotePictures(Date.now() + 31 * day), 1); assert.ok(!has(b));
    lib.deleteItem(n.id); assert.ok(has(a)); lib.purgeItems([n.id]); assert.ok(has(a), 'the other note still has it');
    lib.deleteItem(m.id); assert.strictEqual(lib.sweepNotePictures(Date.now() + 99 * day), 0); lib.purgeItems([m.id]); assert.ok(!has(a) && !fs.existsSync(lib.notePath(a, true)));
  });

  await t('Mneme: newest on top, a repeat comes back up, and clips leave after their time', () => {
    const { Mneme } = require('../lib/mneme');
    const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'pandora-mn-')), 'mneme.json'), h = 3600e3;
    const m = new Mneme(f);
    m.add('a', 0); m.add('b', 10 * h); m.add('a', 20 * h);
    assert.deepStrictEqual(m.list(24, 21 * h).map((c) => c.id), ['a', 'b']);
    assert.deepStrictEqual(new Mneme(f).list(24, 35 * h).map((c) => c.id), ['a']);
    assert.deepStrictEqual(new Mneme(f).list(0, 9999 * h).map((c) => c.id), ['a'], 'a clip that left stays gone, forever keeps the rest');
    fs.writeFileSync(f, 'not json'); assert.deepStrictEqual(new Mneme(f).list(24), []);
  });

  await t('without its Windows helper Pandora carries on: nothing throws, and it stops counting on it', async () => {
    const file = require.resolve('../lib/winkeys'), was = Object.getOwnPropertyDescriptor(process, 'platform'), say = console.error;
    delete require.cache[file]; Object.defineProperty(process, 'platform', { ...was, value: 'win32' }); console.error = () => {};
    const Module = require('module'), load = Module._load; Module._load = (id, ...a) => { if (id === 'koffi') throw new Error('blocked'); return load(id, ...a); };
    try {
      const w = require('../lib/winkeys'); assert.ok(w.available);
      assert.deepStrictEqual(w.frontApp(), { cls: '', exe: '' }); assert.ok(!w.available);
      w.raise(1n); w.maskMenu(); assert.strictEqual(w.mouseHeld(), false);
      assert.deepStrictEqual([await w.copy(), await w.files(), await w.put(1n, ['a'], '')], [false, [], false]);
    } finally { Module._load = load; console.error = say; Object.defineProperty(process, 'platform', was); delete require.cache[file]; }
  });

  await t('Alt C: lifts the keys that are held, copies, puts them back, and never sends Ctrl C to a terminal', () => {
    const { copyPresses, isTerminal, record, VK } = require('../lib/winkeys');
    const say = (l) => l.map(([k, up]) => (up ? '-' : '+') + Object.keys(VK).find((n) => VK[n] === k)).join(' ');
    assert.strictEqual(say(copyPresses([VK.LALT], false)), '+NOTHING -NOTHING +LCTRL -LALT +C -C -LCTRL +LALT +NOTHING -NOTHING');
    assert.strictEqual(say(copyPresses([VK.LCTRL, VK.LSHIFT], false)), '+NOTHING -NOTHING -LSHIFT +C -C +LSHIFT +NOTHING -NOTHING');
    assert.strictEqual(say(copyPresses([], true)), '+LCTRL +INSERT -INSERT -LCTRL');
    for (const [c, e, yes] of [['ConsoleWindowClass', '', true], ['', 'WindowsTerminal.exe', true], ['Chrome_WidgetWin_1', 'Code.exe', true], ['Chrome_WidgetWin_1', 'chrome.exe', false], ['Notepad', 'Notepad.exe', false]]) assert.strictEqual(isTerminal(c, e), yes, e || c);
    const r = record(VK.INSERT, true, 0x52);
    assert.deepStrictEqual([r.length, r.readUInt32LE(0), r.readUInt16LE(8), r.readUInt16LE(10), r.readUInt32LE(12)], [40, 1, 0x2d, 0x52, 3]);
  });

  await t('Mneme: several kept as one card, stars that stay, and its collection buttons', () => {
    const { Mneme } = require('../lib/mneme');
    const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'pandora-mn-')), 'mneme.json'), h = 3600e3;
    const m = new Mneme(f);
    for (const id of ['a', 'b', 'c']) m.add(id, h);
    const set = m.join(['a', 'b', 'a'], 2 * h);
    assert.deepStrictEqual(m.list(0).map((c) => c.id), [set, 'c'], 'its parts leave the list by themselves');
    assert.deepStrictEqual(new Mneme(f).list(0)[0].parts, ['a', 'b']);
    assert.strictEqual(m.join(['c'], 3 * h), 'c', 'one alone is not a set');
    const old = new Mneme(f); assert.deepStrictEqual(old.list(24, 99 * h), []); assert.deepStrictEqual(new Mneme(f).sets, [{ id: set, parts: ['a', 'b'] }], 'the card leaves after its time, what belongs together is still known');
    old.drop('a'); assert.deepStrictEqual(new Mneme(f).sets, [], 'one alone is no longer a set'); m.write();
    m.star(set, true); m.star('c', true); m.star('c', false);
    assert.deepStrictEqual(m.list(24, 99 * h).map((c) => c.id), [set], 'a star outlasts the 24 hours');
    m.setCats(['Icons', 'Icons', 'Dark UI', 7]); m.renamed('Icons', 'Signs'); m.renamed('Dark UI', null);
    const items = [{ id: 'a', collections: [] }, { id: 'x', collections: ['Signs'] }, { id: 'y', collections: ['Other'] }, ...Array.from({ length: 40 }, (_, i) => ({ id: `m${i}`, collections: ['Signs'] }))];
    const near = m.near(items, 0);
    assert.deepStrictEqual(near.shelf, { fav: [set], cats: ['Signs'], n: { Signs: 41 } });
    assert.strictEqual(near.items.length, 25, 'its clips, and the first 24 of a collection'); assert.ok(!near.items.some((i) => i.id === 'y'));
    m.drop(set); assert.deepStrictEqual(m.fav, []);
  });

  await t('videos and sounds: kept as files, read back, thrown away with their save, and safe in 1.3', async () => {
    const media = require('../lib/media'), d = fs.mkdtempSync(path.join(os.tmpdir(), 'pandora-md-')), from = path.join(d, 'My song.MP3'); fs.writeFileSync(from, 'sound'.repeat(100));
    assert.deepStrictEqual(['a.mp4', 'b.MOV', 'c.webm', 'd.wav', 'e.m4a', 'f.flac', 'g.exe', 'h.png'].map(media.mediaOf), ['video', 'video', 'video', 'sound', 'sound', 'sound', null, null]);
    assert.match(media.refuse('a.mp4', 201 * 1048576), /201 MB.*up to 200 MB/); assert.match(media.refuse('a.mp3', 101 * 1048576), /up to 100 MB/); assert.strictEqual(media.refuse('a.mp3', 5), null); assert.ok(media.refuse('a.exe', 5)); assert.ok(media.refuse('a.mp3', 0));
    const lib = new Library(path.join(d, 'lib')), kept = await lib.keepFile(from, 'mp3');
    const it = lib.addItem({ kind: 'image', media: 'sound', title: 'My song', site: 'Sound', bytes: 500, ...media.clean({ length: 12.5, wave: [1, 200, -4, 'x'], width: 0 }) }, null, kept);
    assert.deepStrictEqual([it.id, it.video, it.image, it.length, it.wave, it.text], [kept.id, kept.name, null, 12.5, [1, 99, 0, 0], '']);
    const again = new Library(path.join(d, 'lib')).data.items[0]; assert.deepStrictEqual([again.kind, again.media, again.length, again.wave], ['image', 'sound', 12.5, [1, 99, 0, 0]]);
    assert.ok(!('media' in JSON.parse(JSON.stringify(new Library(dir).data.items.find((i) => !i.video) || {}))), 'other saves get nothing new');
    await assert.rejects(lib.keepFile(path.join(d, 'gone.mp3'), 'mp3')); assert.deepStrictEqual(fs.readdirSync(lib.imgDir).filter((f) => /part$/.test(f)), [], 'nothing half copied');
    lib.deleteItem(it.id); assert.ok(fs.existsSync(path.join(lib.imgDir, it.video)), 'still there in Trash'); lib.purgeItems([it.id]); assert.ok(!fs.existsSync(path.join(lib.imgDir, it.video)));
    assert.deepStrictEqual(media.rangeOf('bytes=0-', 10), [0, 9]); assert.deepStrictEqual(media.rangeOf('bytes=4-99', 10), [4, 9]); assert.deepStrictEqual(media.rangeOf('bytes=-3', 10), [7, 9]); assert.strictEqual(media.rangeOf('bytes=10-', 10), false); assert.strictEqual(media.rangeOf(null, 10), null);
    const r = media.serve(from, 'bytes=5-9'); assert.deepStrictEqual([r.status, r.headers.get('content-range'), await r.text()], [206, 'bytes 5-9/500', 'sound']);
  });
  await t('tags: cleaned, on several at once, taken back, and an older library opens untouched', () => {
    const T = require('../lib/tags');
    assert.deepStrictEqual(T.cleanTags([' #Poster ', 'poster', 'Two   Words', 'a,b', '', null, 7, {}]), ['poster', 'two words', 'a b', '7']);
    assert.strictEqual([...T.cleanTag('😀'.repeat(40))].length, T.TAG_LEN); assert.strictEqual(T.cleanTags([...Array(50).keys()].map(String)).length, T.SAVE_TAGS);
    const d = fs.mkdtempSync(path.join(os.tmpdir(), 'pandora-tg-')), file = path.join(d, 'pandora.json'), item = (id, more) => ({ id, kind: 'note', url: null, site: null, title: id, text: id, comments: [], collections: [], image: null, thumb: null, width: null, height: null, palette: [], tone: null, color: null, createdAt: '2026-12-01T00:00:00.000Z', ...more });
    const old = JSON.stringify({ version: 1, collections: ['Refs'], widgetHidden: [], lastCollection: '', items: [item('a'), item('b', { collections: ['Refs'] }), item('c')], trash: [] }); fs.writeFileSync(file, old);
    const lib = new Library(d), of = (l, id) => l.data.items.find((i) => i.id === id).tags;
    assert.strictEqual(fs.readFileSync(file, 'utf8'), old, 'opening writes nothing'); assert.ok(!lib.data.items.some((i) => 'tags' in i));
    lib.tagItems(['a'], { add: ['One'] }); const was = lib.tagItems(['a', 'b', 'gone'], { add: ['#Two'], remove: ['one'] });
    assert.deepStrictEqual(was, { a: ['one'], b: [] }); assert.deepStrictEqual([of(lib, 'a'), of(lib, 'b'), of(lib, 'c')], [['two'], ['two'], undefined]);
    assert.deepStrictEqual(lib.tagItems(['a'], { add: ['two'] }), {}, 'nothing to change, nothing written');
    lib.setCollectionInfo('Refs', { tags: ['Three'] }); assert.deepStrictEqual(lib.allTags(), ['two', 'three']);
    assert.deepStrictEqual(of(new Library(d), 'a'), ['two'], 'still there after a restart');
    lib.tagItems(['a', 'b'], { set: was }); assert.deepStrictEqual([of(lib, 'a'), 'tags' in lib.data.items.find((i) => i.id === 'b')], [['one'], false]);
  });
  await t('zip: a long video goes in and comes out in pieces', async () => {
    const { writeZipAsync, listZip, verifyZip, readZip } = require('../lib/zip'), d = fs.mkdtempSync(path.join(os.tmpdir(), 'pandora-bz-')), big = path.join(d, 'v.mp4'), z = path.join(d, 'z.zip');
    const body = require('crypto').randomBytes(9 * 1048576 + 17); fs.writeFileSync(big, body); let last = 0;
    await writeZipAsync(z, [{ name: 'a.txt', data: Buffer.from('hi') }, { name: 'images/v.mp4', file: big }, { name: 'b.txt', data: Buffer.from('yo') }], (n, all) => { last = n; assert.ok(n <= all); });
    assert.strictEqual(last, 3); await verifyZip(z, listZip(z)); const [a, v, b] = readZip(z); assert.strictEqual(a.data + '' + b.data, 'hiyo'); assert.ok(v.data.equals(body));
  });

  await t('shortcuts: only the ones to this Pandora, with an icon of ours, are repainted', () => {
    const { ours } = require('../lib/shortcuts'), exe = 'C:\\Program Files\\Pandora\\Pandora.exe', icons = 'C:\\Program Files\\Pandora\\resources\\app.asar.unpacked\\assets';
    assert.ok(ours({ target: exe.toLowerCase(), icon: '' }, exe, icons)); assert.ok(ours({ target: exe, icon: exe }, exe, icons)); assert.ok(ours({ target: exe, icon: icons + '\\icon-jade.ico' }, exe, icons));
    assert.ok(!ours({ target: exe, icon: 'D:\\mine.ico' }, exe, icons)); assert.ok(!ours({ target: 'D:\\Old\\Pandora.exe', icon: '' }, exe, icons)); assert.ok(!ours({ target: '' }, exe, icons));
  });

  // The same rules, as each system has them, whichever one this runs on.
  const keysOn = (platform) => { const is = Object.getOwnPropertyDescriptor(process, 'platform'), id = require.resolve('../lib/keys'); delete require.cache[id]; Object.defineProperty(process, 'platform', { ...is, value: platform }); try { return require(id); } finally { Object.defineProperty(process, 'platform', is); delete require.cache[id]; } };
  await t('keys on a Mac: Ctrl is ⌘, in words too, and macOS keeps its own', () => {
    const k = keysOn('darwin'), map = k.keymap({});
    for (const h of ['mneme', 'pyxis', 'none']) for (const a of k.active(h)) assert.strictEqual(k.wrong(a.keys, a.in), '', a.name);
    assert.strictEqual(k.say('CommandOrControl+Alt+Down'), '⌘ ⌥ ↓'); assert.strictEqual(k.electron('Ctrl+Alt+Down'), 'CommandOrControl+Alt+Down');
    assert.match(k.wrong('Ctrl+Space', 'win'), /^macOS keeps/); assert.match(k.wrong('N', 'win'), /⌘ or ⌥/); assert.match(k.wrong('Ctrl+Q', 'app'), /always/); assert.strictEqual(k.wrong('F12', 'win'), '');
    assert.match(k.ask(map, 'grabShortcut', 'Ctrl+Shift+Z', 'mneme').warn, /^⌘ ⇧ Z redoes/);
  });
  await t('keys: what a shortcut may be, whose keys they are, and trading them', () => {
    const k = keysOn('win32'), map = k.keymap({ mnemeShortcut: 'CommandOrControl+Alt+Down', shortcut: 'CommandOrControl+Shift+P', keys: { search: 'Ctrl+K', goNotes: '' } });
    assert.deepStrictEqual([map.mnemeShortcut, map.search, map.note, map.goNotes], ['Ctrl+Alt+Down', 'Ctrl+K', 'N', '']); assert.strictEqual(k.electron('Ctrl+Alt+Down'), 'CommandOrControl+Alt+Down');
    for (const h of ['mneme', 'pyxis', 'none']) { const d = k.keymap({}); for (const a of k.active(h)) { assert.strictEqual(k.wrong(a.keys, a.in), '', a.name); assert.strictEqual(k.clash(d, a.id, a.keys, h), null, a.name); } assert.strictEqual(new Set(k.active(h).map((a) => a.id)).size, k.active(h).length); }
    for (const [acc, place, ok] of [['K', 'win', 0], ['Shift+K', 'win', 0], ['F8', 'win', 1], ['F12', 'win', 0], ['Alt+F4', 'win', 0], ['Alt+V', 'win', 1], ['Ctrl+Alt+Down', 'win', 1], ['K', 'app', 1], ['Ctrl+V', 'app', 0], ['Enter', 'app', 0], ['K', 'shelf', 0], ['Space', 'shelf', 1], ['Ctrl+1', 'shelf', 0], ['Alt+Ctrl+K', 'app', 0], ['Escape', 'app', 0], ['toString', 'app', 0]]) assert.strictEqual(!k.wrong(acc, place), !!ok, `${acc} ${place}`);
    assert.deepStrictEqual(k.ask(map, 'note', 'Ctrl+K', 'mneme'), { clash: { id: 'search', name: 'Search', gets: 'N' } });
    assert.deepStrictEqual(k.ask(map, 'saveShortcut', 'N', 'mneme').wrong, 'From any app it needs Ctrl or Alt, or an F key');
    assert.strictEqual(k.ask(map, 'saveShortcut', 'Ctrl+K', 'mneme').clash.gets, 'Alt+V'); assert.strictEqual(k.ask(map, 'grabShortcut', 'Ctrl+K', 'mneme').clash.gets, '');
    assert.ok(/copies/.test(k.ask(map, 'grabShortcut', 'Ctrl+C', 'none').warn || k.ask({ ...map, copy: '' }, 'grabShortcut', 'Ctrl+C', 'none').warn)); assert.ok(/reloads/.test(k.ask(map, 'grabShortcut', 'F5', 'mneme').warn)); assert.deepStrictEqual(k.ask(map, 'sidebar', 'Ctrl+S', 'mneme'), {});
    assert.deepStrictEqual(k.ask(map, 'shelfPin', 'Ctrl+K', 'mneme'), {}); // the Shelf and Pandora's own window never listen at once
    const next = k.check(map, { note: 'Ctrl+K', search: 'N' }, 'mneme'); assert.deepStrictEqual([next.note, next.search], ['Ctrl+K', 'N']);
    assert.throws(() => k.check(map, { note: 'Ctrl+K' }, 'mneme'), /Already used for “Search”/); assert.throws(() => k.check(map, { nope: 'K' }, 'mneme'), /Unknown/);
  });

  await t('trash: a renamed or deleted collection does not come back with something in Trash', () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'pandora-trash-')), lib = new Library(root);
    const a = lib.addItem({ kind: 'note', title: 'a', text: 'a', collections: ['Artwork', 'UI'] }); lib.deleteItem(a.id);
    lib.renameCollection('Artwork', 'Art'); lib.deleteCollection('UI'); lib.flush();
    const then = new Library(root); assert.deepStrictEqual(then.data.collections, ['Branding', 'Typography', 'Illustration', 'Art']);
    then.restoreItems([a.id]); assert.deepStrictEqual(then.data.items[0].collections, ['Art']);
  });

  await t('main.js parses (a broken main process means Pandora never starts)', () => {
    new (require('vm').Script)(fs.readFileSync(path.join(__dirname, '..', 'main.js'), 'utf8').replace(/^#!.*/, ''), { filename: 'main.js' });
  });

  console.log(`\n${pass} passed${process.exitCode ? ', some failed' : ''}`);
})();
