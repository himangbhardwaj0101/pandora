// Plain-node tests for the library base: the move from 1.4, the two files of the database, collections, undo and what AI
// apps see. Only made-up libraries. `node test/library.js`, or as part of `npm test`.
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { isDeepStrictEqual } = require('util');
const { Library } = require('../lib/library');
const { Db } = require('../lib/db');
const { cleanTags } = require('../lib/tags');
const access = require('../lib/access');
const { cleanRule, ruleTest } = require('../lib/rules');
const { buildMessyLibrary } = require('./fixtures/messy-library');

const tmp = (n = 'x') => fs.mkdtempSync(path.join(os.tmpdir(), `pandora-base-${n}-`));
const note = (title, more) => ({ kind: 'note', title, text: title, ...more });
const names = (lib, l = lib.outline().collections) => l.map((c) => lib.labelOf(c));
const idOf = (lib, name) => lib.data.collections.find((c) => lib.labelOf(c) === name);
const titles = (lib) => lib.data.items.map((i) => i.title);

module.exports = async function run(t) {
  console.log('\nlibrary base');
  await t('1.4: a messy library moves with every save, label, comment, collection, order, cover and trash item', () => {
    const home = tmp('messy'), { root } = withRoot(buildMessyLibrary(home), home), user = tmp('home');
    const old = JSON.parse(fs.readFileSync(path.join(root, 'pandora.json'), 'utf8')), info = JSON.parse(fs.readFileSync(path.join(root, 'images', 'collections.json'), 'utf8')).info;
    const before = [fs.readFileSync(path.join(root, 'pandora.json')), fs.readFileSync(path.join(root, 'images', 'collections.json'))];
    const lib = new Library(root, user);
    assert.ok(!lib.stuck, lib.stuck && lib.stuck.stack);
    assert.deepStrictEqual(lib.data.items.map((i) => i.id).sort(), old.items.map((i) => i.id).sort());
    assert.deepStrictEqual(lib.data.trash.map((i) => i.id).sort(), (old.trash || []).map((i) => i.id).sort());
    assert.deepStrictEqual(names(lib, lib.data.collections), old.collections);
    for (const i of old.items) {
      const n = lib._find(i.id);
      for (const k of ['title', 'url', 'site', 'image', 'thumb', 'width', 'height', 'comments', 'createdAt', 'pinned', 'palette']) if (i[k] !== undefined && i[k] !== null) assert.deepStrictEqual(n[k], i[k], `${i.id} ${k}`);
      assert.deepStrictEqual(names(lib, n.collections), i.collections || []);
    }
    for (const [name, i] of Object.entries(info)) if (old.collections.includes(name)) { const n = lib.info[idOf(lib, name)]; for (const k of ['cover', 'color', 'pinned']) assert.strictEqual(n[k], i[k]); assert.deepStrictEqual(n.tags || [], cleanTags(i.tags, 8)); if (i.parent) assert.strictEqual(lib.labelOf(n.parent), i.parent); }
    assert.deepStrictEqual([fs.readFileSync(path.join(root, 'pandora.json')), fs.readFileSync(path.join(root, 'images', 'collections.json'))], before, 'the old files are untouched');
    assert.deepStrictEqual(fs.readFileSync(path.join(root, 'pandora.json.before-collections')), before[0]);
    const some = lib.data.collections.find((c) => lib.orderOf(c).length > 2), at = lib.data.items.map((i) => i.id);
    assert.deepStrictEqual(lib.orderOf(some), lib.data.items.filter((i) => i.collections.includes(some)).map((i) => i.id).sort((a, b) => at.indexOf(a) - at.indexOf(b)));
    lib.close();
    const again = new Library(root, user); assert.ok(!again.moved); assert.ok(isDeepStrictEqual(JSON.parse(JSON.stringify(again.data.items)), JSON.parse(JSON.stringify(lib.data.items))), 'the same after opening again'); again.close();
  });
  await t('1.4: odd values move too: half an emoji, an empty note, no title, a masked note with a readable part', () => {
    const d = tmp('odd');
    fs.writeFileSync(path.join(d, 'pandora.json'), JSON.stringify({ collections: ['A', 'a', 'Ünï'], items: [{ id: '1', kind: 'note', text: null, title: null }, { id: '2', kind: 'image', title: 'x'.repeat(3) + '😀'.slice(0, 1), url: '', image: '', masked: 'yes', collections: ['Ünï'] },
      { id: '3', kind: 'note', text: 'call 98765 43210\npassword: Hunter2!x', masked: true, sensitive: ['password'] }, { id: '4', kind: 'link', url: 'https://x.y', masked: false, text: 'a\u0000b', comments: [{ text: 'hi', at: '2026-01-01T00:00:00.000Z', box: [0, 0, 1, 1] }] }] }));
    const lib = new Library(d); assert.ok(!lib.stuck, lib.stuck && lib.stuck.stack);
    assert.strictEqual(lib.data.items.length, 4); assert.strictEqual(lib._find('4').masked, false); assert.strictEqual(lib._find('4').text, 'ab'); assert.strictEqual(lib._find('3').masked, true); lib.close();
  });
  await t('1.4: when the move fails nothing changes, the saves are still shown, and the next start tries again', () => {
    const d = tmp('fail'), user = tmp('home'), file = path.join(d, 'pandora.json');
    fs.writeFileSync(file, JSON.stringify({ collections: ['UI'], items: [{ id: 'a', kind: 'note', title: 'safe', text: 'safe', collections: ['UI'] }] }));
    const was = fs.readFileSync(file, 'utf8'), real = fs.renameSync;
    fs.renameSync = (a, b) => { if (/\.db$/.test(b)) throw Object.assign(new Error('no'), { code: 'EPERM' }); return real(a, b); };
    let lib; try { lib = new Library(d, user); } finally { fs.renameSync = real; }
    assert.ok(lib.stuck); assert.deepStrictEqual(titles(lib), ['safe']);
    assert.throws(() => lib.addItem(note('lost')), /changes nothing/); assert.strictEqual(fs.readFileSync(file, 'utf8'), was); assert.ok(!fs.existsSync(path.join(d, 'library.db')));
    lib.close(); const next = new Library(d, user); assert.ok(!next.stuck); assert.deepStrictEqual(titles(next), ['safe']); next.close();
  });
  await t('1.4 used again after the move: its new saves come along, once', () => {
    const d = tmp('back'), file = path.join(d, 'pandora.json'), old = { collections: ['UI'], items: [{ id: 'a', kind: 'note', title: 'a', text: 'a', createdAt: '2026-01-01T00:00:00.000Z', collections: ['UI'] }] };
    fs.writeFileSync(file, JSON.stringify(old)); let lib = new Library(d); lib.deleteItem('a'); lib.close();
    const later = new Date(Date.now() + 1000).toISOString();
    fs.writeFileSync(file, JSON.stringify({ ...old, collections: ['UI', 'New'], items: [{ id: 'b', kind: 'note', title: 'b', text: 'b', createdAt: later, collections: ['UI', 'New'] }, ...old.items] }));
    lib = new Library(d); assert.deepStrictEqual(titles(lib), ['b']); assert.deepStrictEqual(names(lib, lib._find('b').collections), ['UI', 'New']); lib.purgeItems(['a']); lib.deleteItem('b'); lib.purgeItems(['b']); lib.close();
    lib = new Library(d); assert.deepStrictEqual(titles(lib), []); lib.close();
  });

  await t('an empty folder gets no file until something is saved; then the folder has a whole copy', () => {
    const d = tmp(), user = tmp('home'); let lib = new Library(d, user); assert.ok(!lib.kept); assert.deepStrictEqual(names(lib), ['UI', 'Branding', 'Typography', 'Illustration', 'Artwork']); lib.close();
    assert.deepStrictEqual(fs.readdirSync(d), ['images']); assert.deepStrictEqual(fs.readdirSync(path.join(user, 'libraries')), []);
    lib = new Library(d, user); lib.addItem(note('one')); assert.ok(Library.isIn(d)); lib.addItem(note('two')); lib.close();
    assert.deepStrictEqual(fs.readdirSync(d).sort(), ['images', 'library.db'], 'one finished file, no journals');
    const moved = tmp('moved'); fs.cpSync(d, moved, { recursive: true }); lib = new Library(moved, tmp('home')); assert.deepStrictEqual(titles(lib), ['two', 'one'], 'the folder alone is enough'); lib.close();
  });
  await t('a crash before the folder has its copy loses nothing', () => {
    const d = tmp(), user = tmp('home'); const a = new Library(d, user); a.addItem(note('one')); a.addItem(note('two')); // no close
    const b = new Library(d, user); assert.deepStrictEqual(titles(b), ['two', 'one']); b.close(); a.db.close(); clearTimeout(a._send);
  });
  await t('a damaged live file: the folder\'s copy is used and the damaged one is kept; both damaged: kept aside too', () => {
    const d = tmp(), user = tmp('home'); let lib = new Library(d, user); lib.addItem(note('one')); lib.close(); const live = lib.box.live;
    fs.writeFileSync(live, Buffer.alloc(9000, 7)); lib = new Library(d, user); assert.deepStrictEqual(titles(lib), ['one']); assert.strictEqual(lib.recovered.from, 'backup'); assert.ok(fs.readdirSync(d).some((f) => /^library\.damaged-/.test(f))); lib.close();
    fs.writeFileSync(live, 'x'.repeat(5000)); fs.writeFileSync(lib.file, 'y'.repeat(5000)); lib = new Library(d, user); assert.strictEqual(lib.recovered.from, 'nothing'); assert.ok(fs.readdirSync(d).filter((f) => /^library\.damaged-/.test(f)).length >= 2); lib.close();
  });
  await t('two computers on one folder: nobody\'s saves are lost', () => {
    const d = tmp(), h1 = tmp('pc1'), h2 = tmp('pc2'); let a = new Library(d, h1); a.addItem(note('first', { collections: ['UI'] })); a.close();
    let b = new Library(d, h2); assert.deepStrictEqual(titles(b), ['first']); b.addItem(note('from b', { collections: [b.createCollection('B only')] })); b.close();
    a = new Library(d, h1); assert.deepStrictEqual(titles(a), ['from b', 'first'], 'nothing changed here: theirs is taken');
    // both open, both save
    b = new Library(d, h2); b.addItem(note('b2', { tags: ['blue'] })); a.addItem(note('a2')); b.send(); a.send();
    assert.deepStrictEqual(titles(a).sort(), ['a2', 'b2', 'first', 'from b']); assert.deepStrictEqual(a.data.items.find((i) => i.title === 'b2').tags, ['blue']);
    assert.ok(fs.readdirSync(d).some((f) => /^library from another computer/.test(f)));
    const all = names(a).sort(); b.send(); b.close(); a.close(); b = new Library(d, h2); assert.deepStrictEqual(titles(b).sort(), ['a2', 'b2', 'first', 'from b']); assert.deepStrictEqual(names(b).sort(), all); b.close();
  });
  await t('a library from a newer Pandora is shown as a message, never touched', () => {
    const d = tmp(), user = tmp('home'); let lib = new Library(d, user); lib.addItem(note('one')); lib.close();
    for (const f of [lib.file, lib.box.live]) { const x = new Db(f); x.sql.exec('PRAGMA user_version = 99'); x.whole(); x.close(); for (const e of ['-wal', '-shm']) fs.rmSync(f + e, { force: true }); }
    const was = fs.readFileSync(lib.file); lib = new Library(d, user); assert.ok(lib.stuck.newer); assert.throws(() => lib.addItem(note('x')), /newer version/); lib.close(); assert.deepStrictEqual(fs.readFileSync(lib.file), was);
  });

  await t('C1 C2 C3 C9: a save in several collections, once in each, and Unsorted after the last', () => {
    const lib = new Library(tmp()), [a, b, c] = lib.data.collections, it = lib.addItem(note('x'));
    for (const k of [a, b, c]) assert.deepStrictEqual(lib.addToCollection(k, [it.id]), [it.id]);
    assert.deepStrictEqual(lib.addToCollection(a, [it.id]), []); assert.strictEqual(lib.homesOf(it.id).length, 3);
    lib.updateItem(it.id, { title: 'new' }); for (const k of [a, b, c]) assert.strictEqual(lib._find(lib.orderOf(k)[0]).title, 'new');
    lib.moveSaves(a, b, [it.id]); assert.deepStrictEqual(lib._find(it.id).collections, [b, c]); lib.removeFromCollection(b, [it.id]); lib.removeFromCollection(c, [it.id]); assert.deepStrictEqual(lib._find(it.id).collections, []); lib.close();
  });
  await t('from a collection that shows its smaller ones, a save goes out of those too; Unsorted and several in a new order are one step', () => {
    const lib = new Library(tmp()), top = lib.createCollection('Top'), sub = lib.createCollection('Sub', { parent: top }), other = lib.createCollection('Other'), its = ['a', 'b', 'c', 'd'].map((x) => lib.addItem(note(x, { collections: [sub] })).id);
    lib.moveSaves(top, other, [its[0]], { inside: true }); assert.deepStrictEqual(lib._find(its[0]).collections, [other]); lib.undo(); assert.deepStrictEqual(lib._find(its[0]).collections, [sub]);
    lib.moveSaves(top, sub, [its[0]], { inside: true }); assert.deepStrictEqual(lib._find(its[0]).collections, [sub]);
    lib.removeFromCollection(top, [its[1]]); assert.deepStrictEqual(lib._find(its[1]).collections, [sub]); lib.removeFromCollection(top, [its[1]], { inside: true }); assert.deepStrictEqual(lib._find(its[1]).collections, []); lib.undo();
    const was = lib.orderOf(sub); lib.reorderSave(sub, [was[2], was[3]], was[0]); assert.deepStrictEqual(lib.orderOf(sub), [was[2], was[3], was[0], was[1]]); lib.undo(); assert.deepStrictEqual(lib.orderOf(sub), was);
    lib.addToCollection(other, its); lib.unsort(its); assert.ok(its.every((i) => !lib._find(i).collections.length)); lib.undo(); assert.deepStrictEqual(lib.orderOf(sub), was); assert.strictEqual(lib.orderOf(other).length, 4); lib.close();
  });
  await t('C4 C5: deleting takes the smaller ones and their boards along; restoring brings back order, boards and all', () => {
    const d = tmp(), lib = new Library(d), top = lib.createCollection('Launch'), sub = lib.createCollection('Posters', { parent: top }), its = ['a', 'b', 'c'].map((x) => lib.addItem(note(x, { collections: [sub] })).id);
    lib.reorderSave(sub, its[2], null); const order = lib.orderOf(sub); assert.deepStrictEqual(order, [its[1], its[0], its[2]]);
    lib.change('New board', () => { lib.db.run("INSERT INTO saves (id, kind, title, saved_at) VALUES ('sav_b', 'board', 'Wall', '2027-01-01T00:00:00.000Z')"); lib.db.run("INSERT INTO boards (save_id, collection_id) VALUES ('sav_b', ?)", sub); lib.db.run("INSERT INTO placements (id, board_id, type, save_id, x, layer) VALUES ('plc_1', 'sav_b', 'save', ?, 12.5, 'a0')", its[0]); });
    assert.deepStrictEqual(lib.data.boards.map((b) => [b.title, b.collections]), [['Wall', [sub]]]); assert.strictEqual(lib.onBoards(sub, [its[0]]), 1); assert.ok(!titles(lib).includes('Wall'));
    const now = () => { const s = lib.snapshot(); return JSON.parse(JSON.stringify({ ...s, lastCollection: 0, items: s.items.map((i) => ({ ...i, version: 0, editedAt: undefined })) })); }, was = now(), r = lib.deleteCollection(top);
    assert.deepStrictEqual([r.ids, r.saves, r.boards], [[top, sub], 3, 1]); assert.strictEqual(lib.data.items.length, 3); assert.ok(lib.data.items.every((i) => !i.collections.length)); assert.strictEqual(lib.data.boards.length, 0); assert.strictEqual(lib.data.trash.length, 0); assert.strictEqual(lib.data.goneCollections[0].saves, 3);
    lib.updateItem(its[0], { title: 'changed while away' }); lib.updateItem(its[0], { title: 'a' });
    lib.restoreCollections(r.ids, r.at); assert.deepStrictEqual(lib.orderOf(sub), order); assert.strictEqual(lib.db.get("SELECT x FROM placements WHERE id = 'plc_1'").x, 12.5);
    assert.deepStrictEqual(now(), was); lib.undo(); lib.undo(r.did);
    assert.strictEqual(lib.data.boards.length, 1); lib.deleteCollection(top); lib.purgeCollections([top]); assert.strictEqual(lib.db.get('SELECT COUNT(*) AS n FROM boards').n, 0); assert.strictEqual(lib.data.items.length, 3); lib.close();
    const back = new Library(d); assert.ok(!names(back).includes('Launch')); back.close();
  });
  await t('a parent deleted for good before its child is restored: the child comes back at the top', () => {
    const lib = new Library(tmp()), top = lib.createCollection('Top'), kid = lib.createCollection('Kid', { parent: top }), k = lib.deleteCollection(kid); lib.deleteCollection(top);
    assert.strictEqual(lib.data.goneCollections.length, 2); lib.purgeCollections([top]); lib.restoreCollections(k.ids, k.at); assert.strictEqual(lib.info[kid].parent, undefined); lib.close();
  });
  await t('C6 C7 C16: five levels, never inside itself, "Launch 2", and nothing dropped into a smart one', () => {
    const lib = new Library(tmp()); let up = null; const line = []; for (let n = 1; n <= 5; n++) line.push((up = lib.createCollection(`L${n}`, { parent: up })));
    assert.throws(() => lib.createCollection('L6', { parent: up }), /five deep/); assert.throws(() => lib.setCollectionInfo(line[0], { parent: line[3] }), /inside itself/); assert.throws(() => lib.setCollectionInfo(line[1], { parent: lib.createCollection('Other', { parent: lib.data.collections[0] }) }) && 0, /five deep/);
    assert.strictEqual(lib.labelOf(lib.createCollection('l1')), 'l1 2'); assert.strictEqual(lib.labelOf(lib.createCollection('x'.repeat(80))).length, 60);
    const it = lib.addItem(note('pay', { tags: ['checkout'] })), smart = lib.createCollection('Checkout', { rule: { match: 'all', rules: [{ field: 'label', is: 'checkout' }, { field: 'nonsense' }] } });
    assert.strictEqual(lib.listCollections().find((c) => c.id === smart).count, 1); assert.throws(() => lib.addToCollection(smart, [it.id]), /fills itself/); assert.throws(() => lib.createCollection('In it', { parent: smart })); lib.close();
  });
  await t('smart rules: kind, words, colour, days, all or any', () => {
    const now = Date.now(), i = (m) => ({ kind: 'image', title: '', palette: [], comments: [], collections: [], createdAt: new Date(now - 864e5).toISOString(), ...m }), on = (rules, x, match = 'all') => ruleTest(cleanRule({ match, rules }), { now })(x);
    assert.ok(on([{ field: 'colour', near: '#1E3A8A' }], i({ palette: ['#213f92'] }))); assert.ok(!on([{ field: 'colour', near: '#1E3A8A' }], i({ palette: ['#8A3A1E'] }))); assert.ok(on([{ field: 'colour', near: '#1E3A8A' }], i({ kind: 'note', text: '#1e3a8a' })));
    assert.ok(on([{ field: 'saved', within_days: 2 }, { field: 'kind', is: 'picture' }], i({}))); assert.ok(!on([{ field: 'kind', is_not: 'picture' }], i({}))); assert.ok(on([{ field: 'kind', is: 'sound' }, { field: 'words', contain: 'HI' }], i({ title: 'oh hi' }), 'any'));
    assert.ok(!on([{ field: 'words', contain: 'secret' }], i({ text: 'secret', masked: true }))); assert.strictEqual(cleanRule({ rules: [{ field: 'kind', is: 'nope' }] }), null);
  });
  await t('C17: Ctrl Z goes back step by step, 100 at most, and forward again; what an AI app did is not in it', () => {
    const d = tmp(), lib = new Library(d), a = lib.addItem(note('one')), c = lib.createCollection('Launch'); lib.addToCollection(c, [a.id]); lib.updateItem(a.id, { title: 'two' }); lib.tagItems([a.id], { add: ['x'] }); lib.deleteItem(a.id);
    lib.change('AI', () => lib.db.run("UPDATE collections SET colour = '#112233' WHERE id = ?", c), { by: 'claude' });
    assert.strictEqual(lib.lastDid().label, 'Delete'); lib.undo(); assert.strictEqual(lib.data.items.length, 1); lib.undo(); assert.ok(!lib._find(a.id).tags); lib.undo(); assert.strictEqual(lib._find(a.id).title, 'one'); lib.undo(); assert.deepStrictEqual(lib._find(a.id).collections, []);
    lib.redo(); assert.deepStrictEqual(lib._find(a.id).collections, [c]); assert.strictEqual(lib.info[c].color, '#112233', 'what the AI app did since stays'); lib.undo(); lib.undo(); assert.ok(!lib.info[c]); lib.undo(); assert.strictEqual(lib.data.trash.length, 1, 'an undone save waits in the trash'); assert.strictEqual(lib.undo(), null);
    lib.close(); const back = new Library(d); assert.strictEqual(back.data.items.length, 0); const e = back.createCollection('E'); for (let n = 0; n < 120; n++) back.setCollectionInfo(e, { name: `E${n}` }); assert.strictEqual(back.did.length, 100); back.close();
  });
  await t('undo leaves a thumbnail that arrived meanwhile alone', () => {
    const lib = new Library(tmp()), a = lib.addItem({ kind: 'image', title: 'a' }); lib.setMeta(a.id, { thumb: 't.jpg' }); lib.updateItem(a.id, { title: 'b' }); lib.undo(); assert.deepStrictEqual([lib._find(a.id).title, lib._find(a.id).thumb], ['a', 't.jpg']); lib.close();
  });
  await t('5,000 saves dropped at once are one step', () => {
    const lib = new Library(tmp()), c = lib.createCollection('Big'); lib.change(null, () => { for (let n = 0; n < 5000; n++) lib.db.run("INSERT INTO saves (id, kind, title, saved_at) VALUES (?, 'picture', 'x', '2027-01-01T00:00:00.000Z')", `s${n}`); });
    const t0 = Date.now(); assert.strictEqual(lib.addToCollection(c, lib.data.items.map((i) => i.id)).length, 5000); lib.undo(); assert.ok(lib.data.items.every((i) => !i.collections.length)); assert.ok(Date.now() - t0 < 15000, `${Date.now() - t0} ms`); lib.close();
  });
  await t('C10–C15 and AI access: shared is seen, private above all, masked never', () => {
    const lib = new Library(tmp()), app = { key: 'claude' }, seen = (words = '') => access.searchVisible(lib.db, app, words).map((r) => r.title).sort();
    const launch = lib.createCollection('Launch'), kid = lib.createCollection('Kid', { parent: launch }), secret = lib.createCollection('Secret');
    const a = lib.addItem(note('alpha', { collections: [launch] })), b = lib.addItem(note('beta', { collections: [kid] })); lib.addItem(note('loose')); const m = lib.addItem(note('bank', { text: 'password: Hunter2!x', collections: [launch] })); assert.ok(m.masked);
    assert.deepStrictEqual(seen(), []); lib.setAccess(launch, 'shared'); assert.deepStrictEqual(seen(), ['alpha', 'beta']); assert.deepStrictEqual(seen('alp'), ['alpha']); assert.deepStrictEqual(seen('Hunter2'), []);
    assert.deepStrictEqual(lib.shareCount(launch), { seen: 2, hidden: 1, private: 0, elsewhere: 0 }); lib.addToCollection(secret, [a.id]); lib.setAccess(secret, 'private'); assert.deepStrictEqual(seen(), ['beta'], 'at once'); assert.ok(!access.visibleSave(lib.db, app, a.id)); assert.ok(access.visibleSave(lib.db, app, b.id));
    lib.setAccess(launch, 'private'); lib.setAccess(kid, 'shared'); assert.strictEqual(lib.accessOf(kid), 'private'); assert.deepStrictEqual(seen(), []);
    const made = lib.createCollection('By AI', { by: 'claude' }); assert.strictEqual(lib.accessOf(made), 'shared'); assert.ok(lib.info[made].fresh); lib.openedCollection(made); assert.ok(!lib.info[made].fresh);
    const pic = lib.addItem({ kind: 'image', title: 'scan', collections: [kid] }); lib.setAccess(launch, 'shared'); assert.ok(seen().includes('scan')); lib.db.run('UPDATE saves SET doubtful = 1 WHERE id = ?', pic.id); assert.ok(!seen().includes('scan'), 'not decided yet: not shown'); lib.close();
  });
  await t('Collect here: one at a time, eight quiet hours, over a restart, and off when its collection goes', () => {
    const d = tmp(); let lib = new Library(d); const c = lib.createCollection('Launch'), heard = []; lib.onChange = (x) => x.type === 'current' && heard.push([x.id, x.why]);
    lib.setCurrent(c); lib.close(); lib = new Library(d); lib.onChange = (x) => x.type === 'current' && heard.push([x.id, x.why]); assert.strictEqual(lib.current().id, c);
    lib.checkCurrent(Date.now() + 7 * 36e5); assert.ok(lib.current()); lib.checkCurrent(Date.now() + 9 * 36e5); assert.strictEqual(lib.current(), null); assert.deepStrictEqual(heard.at(-1), [null, 'quiet']);
    lib.collectHours = 0; lib.setCurrent(c); assert.strictEqual(lib.current(Date.now() + 1e10).id, c); lib.deleteCollection(c); assert.strictEqual(lib.current(), null); assert.deepStrictEqual(heard.at(-1), [null, 'deleted']); lib.close();
  });
  await t('every change says what changed', () => {
    const lib = new Library(tmp()), c = lib.createCollection('Launch'), heard = []; lib.onChange = (x) => heard.push(x.type); const a = lib.addItem(note('a', { collections: [c] })); assert.deepStrictEqual(heard.splice(0).sort(), ['pointers', 'saves']);
    lib.updateItem(a.id, { text: 'b' }); assert.deepStrictEqual(heard.splice(0), ['saves', 'note']); assert.strictEqual(a.version, 2); lib.setAccess(c, 'shared'); assert.deepStrictEqual(heard.splice(0), ['collections']); lib.close();
  });
};
function withRoot(r, home) { return { root: r && r.root ? r.root : path.join(home, 'Documents', 'Pandora') }; }

if (require.main === module) {
  let n = 0;
  module.exports(async (name, fn) => { try { await fn(); n++; console.log('  ✓', name); } catch (e) { console.error('  ✗', name, '\n   ', e.stack); process.exitCode = 1; } }).then(() => console.log(`\n${n} passed`));
}
