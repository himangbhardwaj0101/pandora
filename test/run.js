// Plain-node tests for the library and link fetcher (no Electron needed).
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { Library, suggestCollection } = require('../lib/library');
const { resolveLink, normalizeUrl, parseHtml, pinterestCandidates, cleanTitle } = require('../lib/fetcher');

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
    assert.deepStrictEqual(lib.data.collections, ['UI', 'Artwork', 'Branding', 'Typography', 'Illustration', 'Other']);
  });
  await t('adds an item with image and persists it', () => {
    const lib = new Library(dir);
    const it = lib.addItem({ kind: 'link', url: 'https://pin.it/x', site: 'pinterest.com', title: 'Dash', collection: 'UI', ext: 'png' }, PNG);
    assert.ok(fs.existsSync(path.join(dir, 'images', it.image)));
    const again = new Library(dir);
    assert.strictEqual(again.data.items[0].title, 'Dash');
    assert.strictEqual(again.data.lastCollection, 'UI');
  });
  await t('unknown collection on save is created', () => {
    const lib = new Library(dir);
    const it = lib.addItem({ kind: 'image', title: 'x', collection: 'Motion' }, PNG);
    assert.strictEqual(it.collection, 'Motion');
    assert.ok(lib.data.collections.includes('Motion'));
  });
  await t('rename moves items, delete sends them to Other', () => {
    const lib = new Library(dir);
    lib.renameCollection('UI', 'Interfaces');
    assert.ok(lib.data.items.some((i) => i.collection === 'Interfaces'));
    lib.deleteCollection('Interfaces');
    assert.ok(!lib.data.collections.includes('Interfaces'));
    assert.ok(lib.data.items.every((i) => i.collection !== 'Interfaces'));
    assert.ok(lib.data.items.some((i) => i.collection === 'Other'));
  });
  await t('duplicate collection names are rejected case-insensitively', () => {
    const lib = new Library(dir);
    assert.strictEqual(lib.addCollection('branding'), 'Branding');
    assert.throws(() => lib.renameCollection('Artwork', 'BRANDING'));
  });
  await t('delete removes the image file', () => {
    const lib = new Library(dir);
    const it = lib.data.items[0];
    lib.deleteItem(it.id);
    assert.ok(!fs.existsSync(path.join(dir, 'images', it.image)));
  });
  await t('imagePath cannot escape the images folder', () => {
    const lib = new Library(dir);
    assert.strictEqual(path.dirname(lib.imagePath('../../etc/passwd')), lib.imgDir);
  });
  await t('suggests collections from titles', () => {
    const cols = ['UI', 'Artwork', 'Branding', 'Typography', 'Illustration', 'Other'];
    assert.strictEqual(suggestCollection('Fintech dashboard dark mode', cols), 'UI');
    assert.strictEqual(suggestCollection('Coffee roaster logo and packaging', cols), 'Branding');
    assert.strictEqual(suggestCollection('Grotesk type specimen', cols), 'Typography');
    assert.strictEqual(suggestCollection('random thing', cols), null);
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
  await t('unreachable page still returns the link', async () => {
    const r = await resolveLink('https://down.example.com/x', async () => { throw new Error('ENOTFOUND'); });
    assert.ok(r.warning && !r.image);
  });

  console.log(`\n${pass} passed${process.exitCode ? ', some failed' : ''}`);
})();
