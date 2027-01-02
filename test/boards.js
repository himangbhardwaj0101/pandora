// Boards without any window: what is on them, undo, Tidy, and the numbered rules of the Board doc (B1 to B16).
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
const { Boards, STEPS } = require('../lib/boards');
const { tidy, tidyBoard, firstSize, cardOf, readingOrder, around } = require('../lib/tidy');
let pass = 0;
const t = (name, fn) => { try { fn(); pass++; console.log('  ✓', name); } catch (e) { console.error('  ✗', name, '\n   ', e.stack); process.exitCode = 1; } };

function world(n = 6) {
  const saves = new Map(), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pd-boards-'));
  const put = (id, more) => saves.set(id, { id, kind: 'image', title: id, collections: ['Launch'], width: 1600, height: 900, palette: ['#3366cc'], color: null, ...more });
  for (let k = 0; k < n; k++) put(`p${k}`);
  put('far', { collections: ['Kitchen'] }); put('deep', { collections: ['Launch/Small'] }); put('note', { kind: 'note', text: 'Buy milk', collections: ['Launch'] });
  const lib = {
    save: (id) => saves.get(id) || null,
    members: (c) => [...saves.values()].filter((i) => !i.deletedAt && i.collections.some((x) => x === c || x.startsWith(`${c}/`))),
    join: (id, c) => { const i = saves.get(id); if (i && !i.collections.includes(c)) i.collections.push(c); },
    leave: (id, c) => { const i = saves.get(id); if (i) i.collections = i.collections.filter((x) => x !== c); },
  };
  const said = [], file = path.join(dir, 'boards.json');
  return { saves, lib, said, file, put, b: new Boards(file, lib, (c) => said.push(c)) };
}
const save = (id, x = 0, y = 0) => ({ type: 'save', save_id: id, x, y });

console.log('boards');
t('B1, B2: a board belongs to one collection, and placing a save changes nothing about it', () => {
  const { b, saves } = world(), was = JSON.stringify([...saves]), id = b.create('Launch', { name: 'Mood' }).id;
  const { ids: [p] } = b.place(id, [save('p0', 10, 20)]); b.place(id, [{ id: p, extra: { crop: [0, 0, .5, .5], fade: .4 } }]);
  assert.deepStrictEqual(b.list('Launch').map((x) => x.name), ['Mood']); assert.strictEqual(b.list('Kitchen').length, 0);
  assert.strictEqual(JSON.stringify([...saves]), was);
});
t('B3: one from elsewhere joins the collection first, one from a smaller collection inside doesn’t need to', () => {
  const { b, saves } = world(), id = b.create('Launch').id;
  assert.deepStrictEqual(b.place(id, [save('far')]).joined, ['far']); assert.deepStrictEqual(saves.get('far').collections, ['Kitchen', 'Launch']);
  assert.deepStrictEqual(b.place(id, [save('deep')]).joined, []); assert.deepStrictEqual(saves.get('deep').collections, ['Launch/Small']);
  b.undo(id); b.undo(id); assert.deepStrictEqual(saves.get('far').collections, ['Kitchen'], 'one undo takes back both');
  b.redo(id); assert.deepStrictEqual(saves.get('far').collections, ['Kitchen', 'Launch']);
});
t('B4, B5, B6: Unplaced is what is left, and the same save can be there twice', () => {
  const { b } = world(3), id = b.create('Launch').id, left = () => b.unplaced(id).map((i) => i.id);
  const { ids } = b.place(id, [save('p0'), { ...save('p0', 500), extra: { crop: [0, 0, .5, 1] } }, save('p1')]);
  assert.deepStrictEqual(left(), ['p2', 'deep', 'note']); b.takeOff(id, [ids[0]]); assert.ok(!left().includes('p0'), 'still there once');
  b.takeOff(id, [ids[1]]); assert.ok(left().includes('p0'));
});
t('B7: leaving the collection takes it off that collection’s boards', () => {
  const { b } = world(), id = b.create('Launch', { name: 'One' }).id; b.place(id, [save('p0'), save('p1')]);
  assert.deepStrictEqual(b.where(['p0'], 'Launch').map((x) => x.name), ['One']); assert.deepStrictEqual(b.where(['p0'], 'Kitchen'), []);
  b.left(['p0'], 'Launch'); assert.deepStrictEqual(b.get(id).placements.map((r) => r.save_id), ['p1']);
});
t('B9: an arrow goes with the items it joins, and never joins nothing or itself', () => {
  const { b } = world(), id = b.create('Launch').id, { ids: [p, q] } = b.place(id, [save('p0'), save('p1', 600)]);
  assert.ok(b.addArrow(id, p, q)); assert.strictEqual(b.addArrow(id, p, p), undefined); assert.strictEqual(b.addArrow(id, p, 'plc_none'), undefined);
  b.takeOff(id, [q]); assert.deepStrictEqual(b.get(id).placements.map((r) => r.id), [p]);
  b.undo(id); assert.strictEqual(b.get(id).placements.length, 3, 'both are back after one undo');
});
t('taking off a frame leaves what was in it', () => {
  const { b } = world(), id = b.create('Launch').id, f = b.addFrame(id, { x: 0, y: 0, extra: { name: 'Hero' } }), { ids: [p] } = b.place(id, [{ ...save('p0', 20, 20), frame_id: f }]);
  assert.strictEqual(b.get(id).placements.find((r) => r.id === p).frame_id, f); b.takeOff(id, [f]);
  assert.deepStrictEqual(b.get(id).placements.map((r) => [r.id, r.frame_id]), [[p, null]]);
});
t('copies in one call keep their frame and arrows', () => {
  const { b } = world(), id = b.create('Launch').id;
  const { ids } = b.place(id, [{ type: 'frame', ref: 'a', w: 500, h: 500 }, { ...save('p0'), ref: 'b', frame_id: 'a' }, { ...save('p1'), ref: 'c' }, { type: 'arrow', extra: { from: 'b', to: 'c' } }]);
  const rows = b.get(id).placements; assert.strictEqual(rows[1].frame_id, ids[0]); assert.deepStrictEqual([rows[3].extra.from, rows[3].extra.to], [ids[1], ids[2]]);
  b.undo(id); assert.strictEqual(b.get(id).placements.length, 0);
});
t('B13: every action is one step, Tidy too, and a board keeps 100', () => {
  const { b } = world(6), id = b.create('Launch').id, { ids } = b.place(id, [0, 1, 2, 3, 4, 5].map((k) => save(`p${k}`, k * 37, k * 211))), was = JSON.stringify(b.get(id).placements);
  assert.ok(b.tidy(id)); assert.notStrictEqual(JSON.stringify(b.get(id).placements), was); b.undo(id); assert.strictEqual(JSON.stringify(b.get(id).placements), was);
  const other = b.create('Launch').id; b.place(other, [save('p0')]); b.undo(id); assert.strictEqual(b.get(other).placements.length, 1, 'the other board has its own steps');
  b.redo(id); for (let k = 0; k < STEPS + 20; k++) b.place(id, [{ id: ids[0], x: 1000 + k }]);
  let n = 0; while (b.undo(id)) n++; assert.strictEqual(n, STEPS);
});
t('nothing changed is no step, and a new change ends redo', () => {
  const { b } = world(), id = b.create('Launch').id, { ids: [p] } = b.place(id, [save('p0', 5, 5)]);
  b.place(id, [{ id: p, x: 5 }]); assert.strictEqual(b.get(id).undo, 1); b.place(id, [{ id: p, x: 9 }]); b.undo(id); assert.strictEqual(b.get(id).redo, 1); b.place(id, [{ id: p, x: 7 }]); assert.strictEqual(b.get(id).redo, 0);
});
t('B15: Open as board places the newest 300', () => {
  const { b } = world(320), id = b.create('Launch', { fill: true }).id, g = b.get(id); assert.strictEqual(g.placements.length, 300); assert.strictEqual(g.unplaced, 22);
  const l = g.placements; for (let i = 0; i < l.length; i++) for (let j = i + 1; j < l.length; j++) assert.ok(l[i].x + l[i].w <= l[j].x + .5 || l[j].x + l[j].w <= l[i].x + .5 || l[i].y + l[i].h <= l[j].y + .5 || l[j].y + l[j].h <= l[i].y + .5, 'two lie over each other');
});
t('deleting a board leaves every save, and it comes back whole', () => {
  const { b, saves } = world(), id = b.create('Launch').id; b.place(id, [save('p0'), save('p1')]); const n = saves.size;
  b.trash(id); assert.strictEqual(saves.size, n); assert.strictEqual(b.list('Launch').length, 0); b.trash(id, false); assert.strictEqual(b.list('Launch')[0].count, 2);
});
t('every change is told, and a save in the trash or gone keeps its place', () => {
  const { b, said, saves } = world(), id = b.create('Launch').id; said.length = 0; b.place(id, [save('p0'), save('p1')]); assert.deepStrictEqual(said, [{ type: 'board', id }]);
  saves.get('p0').deletedAt = 'now'; saves.delete('p1'); const g = b.get(id); assert.strictEqual(g.placements.length, 2); assert.ok(g.saves.p0.deletedAt); assert.strictEqual(g.saves.p1, null);
});
t('it is there after a restart, and a damaged file opens the last good copy', () => {
  const { b, lib, file } = world(), id = b.create('Launch', { name: 'Kept' }).id; b.place(id, [save('p0')]); b.flush(); b.rename(id, 'Kept 2'); b.flush();
  assert.strictEqual(new Boards(file, lib).list('Launch')[0].name, 'Kept 2'); fs.writeFileSync(file, '{"boards": [');
  const again = new Boards(file, lib); assert.strictEqual(again.list('Launch')[0].name, 'Kept'); again.rename(id, 'x'); again.flush(); assert.strictEqual(JSON.parse(fs.readFileSync(`${file}.bak`)).boards.length, 1);
});
t('front and back', () => {
  const { b } = world(), id = b.create('Launch').id, { ids: [x, y, z] } = b.place(id, [save('p0'), save('p1'), save('p2')]), order = () => b.get(id).placements.sort((m, n) => (m.layer < n.layer ? -1 : 1)).map((r) => r.id);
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
