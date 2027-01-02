// Boards without any window: what is on them, undo, Tidy, and the numbered rules of the Board doc (B1 to B16).
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
const { Boards, STEPS } = require('../lib/boards'), { Library } = require('../lib/library'), { normItem, writeItem } = require('../lib/rows');
const { tidy, tidyBoard, firstSize, cardOf, readingOrder, around } = require('../lib/tidy');
let pass = 0;
const t = (name, fn) => { try { fn(); pass++; console.log('  ✓', name); } catch (e) { console.error('  ✗', name, '\n   ', e.stack); process.exitCode = 1; } };

// A real library in a folder of its own, with the saves under short names.
function world(n = 6) {
  const lib = new Library(fs.mkdtempSync(path.join(os.tmpdir(), 'pd-boards-'))), at = Date.parse('2026-12-01T12:00:00Z'), [L, K] = ['Launch', 'Kitchen'].map((c) => lib.createCollection(c)), S = lib.createCollection('Small', { parent: L });
  const put = (id, more) => lib.change(null, () => writeItem(lib.db, normItem({ kind: 'image', title: id, collections: [L], width: 1600, height: 900, palette: ['#3366cc'], createdAt: new Date(at - lib.data.items.length * 1000).toISOString(), ...more }, id)));
  for (let k = 0; k < n; k++) put(`p${k}`);
  put('far', { collections: [K] }); put('deep', { collections: [S] }); put('note', { kind: 'note', text: 'Buy milk' });
  const said = []; lib.onChange = (c) => said.push(c);
  return { lib, said, L, K, S, b: new Boards(() => lib), homes: (id) => lib._find(id).collections, saves: () => JSON.stringify(lib.data.items) };
}
const save = (id, x = 0, y = 0) => ({ type: 'save', save_id: id, x, y });

console.log('boards');
t('B1, B2: a board belongs to one collection, and placing a save changes nothing about it', () => {
  const { b, L, K, saves } = world(), was = saves(), id = b.create(L, { name: 'Mood' }).id;
  const { ids: [p] } = b.place(id, [save('p0', 10, 20)]); b.place(id, [{ id: p, extra: { crop: [0, 0, .5, .5], fade: .4 } }]);
  assert.deepStrictEqual(b.list(L).map((x) => x.name), ['Mood']); assert.strictEqual(b.list(K).length, 0);
  assert.strictEqual(saves(), was);
});
t('B3: one from elsewhere joins the collection first, one from a smaller collection inside doesn’t need to', () => {
  const { b, L, K, S, homes } = world(), id = b.create(L).id;
  assert.deepStrictEqual(b.place(id, [save('far')]).joined, ['far']); assert.deepStrictEqual(homes('far'), [K, L]);
  assert.deepStrictEqual(b.place(id, [save('deep')]).joined, []); assert.deepStrictEqual(homes('deep'), [S]);
  b.undo(id); b.undo(id); assert.deepStrictEqual(homes('far'), [K], 'one undo takes back both');
  b.redo(id); assert.deepStrictEqual(homes('far'), [K, L]);
});
t('B4, B5, B6: Unplaced is what is left, and the same save can be there twice', () => {
  const { b, L } = world(3), id = b.create(L).id, left = () => b.unplaced(id).map((i) => i.id);
  const { ids } = b.place(id, [save('p0'), { ...save('p0', 500), extra: { crop: [0, 0, .5, 1] } }, save('p1')]);
  assert.deepStrictEqual(left(), ['p2', 'deep', 'note']); b.takeOff(id, [ids[0]]); assert.ok(!left().includes('p0'), 'still there once');
  b.takeOff(id, [ids[1]]); assert.ok(left().includes('p0'));
});
t('B7: leaving the collection takes it off that collection’s boards, after a count, and one undo brings both back', () => {
  const { b, L, K, lib } = world(), id = b.create(L, { name: 'One' }).id; b.place(id, [save('p0'), save('p1')]);
  assert.strictEqual(lib.onBoards(L, ['p0']), 1); assert.strictEqual(lib.onBoards(K, ['p0']), 0);
  lib.removeFromCollection(L, ['p0']); assert.deepStrictEqual(b.get(id).placements.map((r) => r.save_id), ['p1']); lib.undo(); assert.strictEqual(b.get(id).placements.length, 2);
});
t('B9: an arrow goes with the items it joins, and never joins nothing or itself', () => {
  const { b, L } = world(), id = b.create(L).id, { ids: [p, q] } = b.place(id, [save('p0'), save('p1', 600)]);
  assert.ok(b.addArrow(id, p, q)); assert.strictEqual(b.addArrow(id, p, p), undefined); assert.strictEqual(b.addArrow(id, p, 'plc_none'), undefined);
  b.takeOff(id, [q]); assert.deepStrictEqual(b.get(id).placements.map((r) => r.id), [p]);
  b.undo(id); assert.strictEqual(b.get(id).placements.length, 3, 'both are back after one undo');
});
t('taking off a frame leaves what was in it', () => {
  const { b, L } = world(), id = b.create(L).id, f = b.addFrame(id, { x: 0, y: 0, extra: { name: 'Hero' } }), { ids: [p] } = b.place(id, [{ ...save('p0', 20, 20), frame_id: f }]);
  assert.strictEqual(b.get(id).placements.find((r) => r.id === p).frame_id, f); b.takeOff(id, [f]);
  assert.deepStrictEqual(b.get(id).placements.map((r) => [r.id, r.frame_id]), [[p, null]]);
});
t('copies in one call keep their frame and arrows', () => {
  const { b, L } = world(), id = b.create(L).id;
  const { ids } = b.place(id, [{ type: 'frame', ref: 'a', w: 500, h: 500 }, { ...save('p0'), ref: 'b', frame_id: 'a' }, { ...save('p1'), ref: 'c' }, { type: 'arrow', extra: { from: 'b', to: 'c' } }]);
  const rows = b.get(id).placements; assert.strictEqual(rows[1].frame_id, ids[0]); assert.deepStrictEqual([rows[3].extra.from, rows[3].extra.to], [ids[1], ids[2]]);
  b.undo(id); assert.strictEqual(b.get(id).placements.length, 0);
});
t('B13: every action is one step, Tidy too, and a board keeps 100', () => {
  const { b, L } = world(6), id = b.create(L).id, { ids } = b.place(id, [0, 1, 2, 3, 4, 5].map((k) => save(`p${k}`, k * 37, k * 211))), was = JSON.stringify(b.get(id).placements);
  assert.ok(b.tidy(id)); assert.notStrictEqual(JSON.stringify(b.get(id).placements), was); b.undo(id); assert.strictEqual(JSON.stringify(b.get(id).placements), was);
  const other = b.create(L).id; b.place(other, [save('p0')]); b.undo(id); assert.strictEqual(b.get(other).placements.length, 1, 'the other board has its own steps');
  b.redo(id); for (let k = 0; k < STEPS + 20; k++) b.place(id, [{ id: ids[0], x: 1000 + k }]);
  let n = 0; while (b.undo(id)) n++; assert.strictEqual(n, STEPS);
});
t('nothing changed is no step, and a new change ends redo', () => {
  const { b, L } = world(), id = b.create(L).id, { ids: [p] } = b.place(id, [save('p0', 5, 5)]);
  b.place(id, [{ id: p, x: 5 }]); assert.strictEqual(b.get(id).undo, 1); b.place(id, [{ id: p, x: 9 }]); b.undo(id); assert.strictEqual(b.get(id).redo, 1); b.place(id, [{ id: p, x: 7 }]); assert.strictEqual(b.get(id).redo, 0);
});
t('B15: Open as board places the newest 300', () => {
  const { b, L } = world(320), id = b.create(L, { fill: true }).id, g = b.get(id); assert.strictEqual(g.placements.length, 300); assert.strictEqual(g.unplaced, 22);
  const l = g.placements; for (let i = 0; i < l.length; i++) for (let j = i + 1; j < l.length; j++) assert.ok(l[i].x + l[i].w <= l[j].x + .5 || l[j].x + l[j].w <= l[i].x + .5 || l[i].y + l[i].h <= l[j].y + .5 || l[j].y + l[j].h <= l[i].y + .5, 'two lie over each other');
});
t('deleting a board leaves every save, and it comes back whole', () => {
  const { b, L, saves } = world(), id = b.create(L).id; b.place(id, [save('p0'), save('p1')]); const n = saves();
  b.trash(id); assert.strictEqual(saves(), n); assert.ok(b.get(id).board.trashed); assert.strictEqual(b.list(L).length, 0); b.trash(id, false); assert.strictEqual(b.list(L)[0].count, 2);
});
t('every change is told; a save in the trash keeps its place, one gone for good leaves with its arrows', () => {
  const { b, L, said, lib } = world(), id = b.create(L).id; said.length = 0; const { ids } = b.place(id, [save('p0'), save('p1', 600), save('p2', 1200)]); assert.ok(said.some((c) => c.type === 'board' && c.id === id)); assert.ok(!said.some((c) => c.type === 'pointers'));
  b.addArrow(id, ids[0], ids[1]); lib.deleteItem('p0'); assert.ok(b.get(id).saves.p0.deletedAt); assert.strictEqual(b.get(id).placements.length, 4); lib.purgeItems(['p0']); assert.deepStrictEqual(b.get(id).placements.map((r) => r.save_id), ['p1', 'p2']); b.undo(id); assert.ok(b.undo(id));
});
t('it is there after a restart, with the place the window looked at', () => {
  const { b, L, lib } = world(), id = b.create(L, { name: 'Kept' }).id; b.place(id, [save('p0')]); b.view(id, { x: 1, y: 2, zoom: .5 }); lib.close();
  const again = new Library(lib.root), c = new Boards(() => again); assert.strictEqual(c.list(L)[0].name, 'Kept'); assert.deepStrictEqual(c.get(id).board.view, { x: 1, y: 2, zoom: .5 }); again.close();
});
t('an AI app’s change is its own: not in the user’s undo, and its step reverses it', () => {
  const { b, L, lib } = world(), id = b.create(L).id; b.place(id, [save('p0')]); const last = lib.lastDid();
  const { back } = lib.change('Lay out', () => { b.place(id, [save('p1'), save('p2', 9)], 'claude'); b.tidy(id, {}, 'claude'); }, { by: 'claude' });
  assert.strictEqual(b.get(id).undo, 1); assert.deepStrictEqual(lib.lastDid(), last); lib.undoBack(JSON.parse(JSON.stringify(back)), 'claude'); assert.strictEqual(b.get(id).placements.length, 1);
});
t('for AI apps: a board in groups, read back, changed in one step and put back', () => {
  const { b, L, lib } = world(), { id } = lib.createBoard({ name: 'Plan', collectionId: L, groups: [{ title: 'Warm', saveIds: ['p0', 'p1', 'none'] }, { title: 'Cold', saveIds: ['p2'] }], layout: 'timeline', by: 'claude' });
  const r = lib.readBoard(id); assert.deepStrictEqual(r.frames.map((f) => [f.title, f.saveIds]), [['Warm', ['p1', 'p0']], ['Cold', ['p2']]]); assert.strictEqual(lib.data.boards[0].addedBy, 'claude');
  const g = b.get(id), f = g.placements.filter((x) => x.type === 'frame'); assert.ok(f[0].x + f[0].w <= f[1].x || f[0].y + f[0].h <= f[1].y); for (const k of g.placements) if (k.frame_id) { const z = f.find((x) => x.id === k.frame_id); assert.ok(k.x >= z.x && k.x + k.w <= z.x + z.w + .1 && k.y >= z.y && k.y + k.h <= z.y + z.h + .1); }
  const was = JSON.stringify(b.get(id).placements), { result, back } = lib.change('x', () => lib.editBoard(id, { add: [{ saveIds: ['p3'], group: 'cold' }, { saveIds: ['far'] }], takeOff: ['p1'], regroup: [{ saveIds: ['p0'], group: 'New' }], tidy: true }, 'claude'), { by: 'claude' });
  assert.deepStrictEqual(result, { added: ['p3', 'far'], takenOff: ['p1'] }); const n = lib.readBoard(id); assert.deepStrictEqual(n.frames.map((x) => [x.title, x.saveIds.sort()]).sort(), [['Cold', ['p2', 'p3']], ['New', ['p0']], ['Warm', []]]); assert.deepStrictEqual(n.loose, ['far']);
  lib.undoBack(back, 'claude'); assert.strictEqual(JSON.stringify(b.get(id).placements), was); assert.strictEqual(b.get(id).undo, 0); assert.strictEqual(lib.readBoard('nope'), null);
});
t('front and back', () => {
  const { b, L } = world(), id = b.create(L).id, { ids: [x, y, z] } = b.place(id, [save('p0'), save('p1'), save('p2')]), order = () => b.get(id).placements.sort((m, n) => (m.layer < n.layer ? -1 : 1)).map((r) => r.id);
  b.place(id, [{ id: x, layer: 'front' }]); assert.deepStrictEqual(order(), [y, z, x]); b.place(id, [{ id: z, layer: 'back' }]); assert.deepStrictEqual(order(), [z, y, x]);
});

console.log('tidy');
const box = (id, w, h, x = 0, y = 0, more) => ({ id, type: 'save', card: 'picture', frame_id: null, w, h, x, y, ...more });
t('full rows end at the same edge and keep every shape', () => {
  const out = tidy([1, 2, 3, 4, 5, 6, 7].map((k) => box(k, 100 + k * 40, 200)), 900), first = out.filter((b) => b.y === 0);
  assert.ok(Math.abs(around(first).w - 900) < .01); for (const b of out) assert.ok(Math.abs(b.w / b.h - (100 + b.id * 40) / 200) < 1e-9);
});
t('notes, links and sounds keep their size and go underneath', () => {
  const out = tidyBoard([box('n', 320, 200, 0, 0, { card: 'note' }), box('a', 480, 270, 10, 400), box('b', 480, 270, 700, 380)]), n = out.find((b) => b.id === 'n');
  assert.deepStrictEqual([n.w, n.h], [320, 200]); for (const b of out) if (b.id !== 'n') assert.ok(b.y + b.h <= n.y);
});
t('reading order goes row by row', () => assert.deepStrictEqual(readingOrder([box('c', 90, 90, 0, 200), box('b', 90, 90, 200, 12), box('a', 90, 90, 0, 20)]).map((b) => b.id), ['a', 'b', 'c']));
t('by colour: hue, then lightness, greys last', () => assert.deepStrictEqual(tidyBoard(['#888888', '#2244ff', '#ff2020', '#801010'].map((hex, k) => box(hex, 100, 100, k * 200, 0, { hex })), { by: 'colour' }).map((b) => b.id), ['#801010', '#ff2020', '#2244ff', '#888888']));
t('a frame is tidied inside itself, and the rest stays away from it', () => {
  const rows = [{ id: 'f', type: 'frame', card: 'frame', frame_id: null, x: 0, y: 0, w: 960, h: 640 }, box('a', 480, 270, 50, 50, { frame_id: 'f' }), box('b', 480, 270, 90, 90, { frame_id: 'f' }), box('c', 480, 270, 100, 100)];
  const out = tidyBoard(rows), by = Object.fromEntries(out.map((b) => [b.id, b])), f = by.f; for (const k of ['a', 'b']) assert.ok(by[k].x >= f.x && by[k].x + by[k].w <= f.x + f.w && by[k].y + by[k].h <= f.y + f.h); assert.ok(by.c.y >= f.y + f.h);
  assert.ok(!tidyBoard(rows, { frame: 'f' }).some((b) => b.id === 'c'));
});
t('first sizes', () => {
  assert.deepStrictEqual(firstSize({ kind: 'image', width: 1600, height: 900 }), { w: 480, h: 270 }); assert.deepStrictEqual(firstSize({ kind: 'image', width: 900, height: 9000 }), { w: 320, h: 640 });
  assert.deepStrictEqual(firstSize({ kind: 'link' }), { w: 320, h: 96 }); assert.deepStrictEqual(firstSize({ kind: 'image', media: 'sound' }), { w: 280, h: 64 }); assert.deepStrictEqual(firstSize({ kind: 'note', text: '#ff0044', noteKind: null }), { w: 120, h: 120 });
  assert.strictEqual(cardOf({ kind: 'note', text: '#ff0044', masked: true }), 'note'); assert.strictEqual(firstSize({ kind: 'note', text: 'hello' }).w, 320);
});
console.log(`\n${pass} passed`);
