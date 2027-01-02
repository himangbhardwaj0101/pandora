// Plain-node tests for notes as Markdown: the move from 1.4, signs and chips, and what AI apps may do to a note.
// Only made-up notes. `node test/notes.js`, or as part of `npm test`.
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const N = require('../lib/notes'), M = require('../lib/marks'), O = require('../lib/oldnotes');
const { Library } = require('../lib/library');
const { applyEdits } = require('../lib/noteedits');

const tmp = (n = 'x') => fs.mkdtempSync(path.join(os.tmpdir(), `pandora-notes-${n}-`));
const dice = (seed) => (n) => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return (seed >> 8) % n; };
const LINES = ['• dot *x*', '- dash', '- [ ] open ==a==', '- [x] done', '[ ] bare', '1. one', '2. two', '7) seven', '# hash', '## head', '## big {large}', '## odd {medium}', '### three', '> quote', '>tight', '>', '```', '```js', 'let a = {', '#1E3A8A', '#123', '#fff #000', 'rgb(1, 2, 3)', '', '', '', 'plain words', '**bold** and `co*de*` [l](https://a.b)', '_under_ *star* \\*esc\\*', 'C:\\_x\\.y', 'https://a.dev/x_y_', '![p|2x2](images/notes/ab.png)', '![[sav_abcdef123]]', '[[sav_abcdef123]] hm', '  - nested', '* star item', '+ plus', '---', 'password: hunter2*a*', 'a\ttab ', '==hl=={pink} x', '<i>i</i>', '- ', '-', '*'];
/** What a person sees: pieces with their words and how those are dressed. Text beside text is one. */
function seen(blocks, read) {
  const out = [];
  for (const b of blocks.filter(N.isFull)) {
    const words = (t) => { const r = read(t.trim()); return [r.text, r.marks]; }, last = out[out.length - 1];
    if (b.kind === 'text' || b.kind === 'link') { const t = b.text.replace(/^(?:[ \t]*\n)+/, '').trimEnd(); if (last && last[0] === 'text') last[1] += `\n\n${t}`; else out.push(['text', t]); } else out.push([b.kind, b.items ? b.items.filter((i) => i.t).map((i) => [words(i.t), i.done, i.in || 0]) : b.kind === 'code' ? [b.text, N.langOf(b.text, b.lang)] : b.text !== undefined ? [words(b.text), b.size || ''] : [b.cols || b.file || b.id]]);
  }
  return out.map((x) => (x[0] === 'text' ? ['text', read(x[1])] : x));
}

module.exports = async function run(t) {
  console.log('\nnotes as Markdown');
  await t('1.4: every made-up note shows the same pieces, words and dress after the move', () => {
    const any = dice(5);
    for (let k = 0; k < 15000; k++) {
      const old = Array.from({ length: 1 + any(9) }, () => LINES[any(LINES.length)]).join('\n'), kind = [undefined, undefined, 'plain', 'list'][any(4)], md = O.toMarkdown(old, kind);
      assert.deepStrictEqual(seen(N.toBlocks(md), M.read), seen(O.oldBlocks(old, kind), M.readOld), JSON.stringify({ old, kind, md }));
    }
  });
  await t('numbers inside an item start at 1 again, and a list with items inside others keeps its order', () => {
    const md = '3. a\n   1. x\n   2. y\n4. b\n   1. z'; assert.strictEqual(N.toText(N.toBlocks(md)), md);
    const items = [{ t: 'a', done: true }, { t: 'x', done: false, in: 1 }]; assert.strictEqual(require('../lib/noteprefs').inOrder(items, 'bottom'), items);
  });
  await t('1.4: what it writes is Markdown, and ordinary notes stay as they were to the letter', () => {
    for (const s of ['Just words, and a second line\nhere.', 'Redo\n\n- [x] Redraw\n- [ ] Export', '## Type ==scale==\n\n> q', '```js\nlet a;\n```', '#0E1214 #7735FF', 'https://a.dev/x_y_z', 'C:\\new folder']) assert.strictEqual(O.toMarkdown(s), s);
    assert.strictEqual(O.toMarkdown('Buy\n• milk\n• eggs'), 'Buy\n\n- milk\n- eggs'); assert.strictEqual(O.toMarkdown('- milk\n- eggs'), '- [ ] milk\n- [ ] eggs');
    assert.strictEqual(O.toMarkdown('# install\nnpm i'), '\\# install\nnpm i'); assert.strictEqual(N.copyText(O.toMarkdown('# install\nnpm *i* _x_ C:\\_a')), '# install\nnpm *i* _x_ C:\\_a');
    assert.strictEqual(O.toMarkdown('## A {large}\n\n## B {small}'), '# A\n\n### B');
  });
  await t('1.4: a whole library of notes moves once, in Trash too, keeps masks, and is not touched again', () => {
    const d = tmp('move'), user = tmp('home');
    const old = [{ id: '1', title: 'Milk', text: '• Milk\n• Eggs' }, { id: '2', title: 'Mine', text: 'a\nb', noteKind: 'list' }, { id: '3', title: 'call', text: 'call +91 98765 43210\npassword: Hunter2!x\\*y', masked: true, sensitive: ['password', 'phone'], bare: [] }, { id: '4', title: '- x', text: '- x\n- y' }].map((i) => ({ kind: 'note', createdAt: `2026-12-0${i.id}T00:00:00.000Z`, ...i }));
    fs.writeFileSync(path.join(d, 'pandora.json'), JSON.stringify({ collections: [], items: old.slice(0, 3), trash: [{ ...old[3], deletedAt: '2026-12-30T00:00:00.000Z' }] }));
    let lib = new Library(d, user); assert.ok(!lib.stuck, lib.stuck && lib.stuck.stack);
    const by = (id) => [...lib.data.items, ...lib.data.trash].find((i) => i.id === id), look = () => JSON.stringify([...lib.data.items, ...lib.data.trash].map((i) => [i.id, i.text, i.title, i.version, i.masked, i.bare]));
    assert.strictEqual(by('1').text, '- Milk\n- Eggs'); assert.strictEqual(by('1').title, 'Milk'); assert.strictEqual(by('2').text, '- [ ] a\n- [ ] b'); assert.ok(!('noteKind' in by('2'))); assert.strictEqual(by('2').title, 'Mine'); assert.strictEqual(by('4').title, 'x');
    assert.strictEqual(by('3').masked, true); const rows = N.toBlocks(by('3').text, { hide: {} }); assert.ok(rows.every((b) => b.kind === 'secret')); assert.strictEqual(N.secretRows(rows[0].lines.at(-1))[0].value, 'Hunter2!x\\*y');
    assert.strictEqual(lib.db.get("SELECT body FROM saves WHERE id = '1'").body, '- Milk\n- Eggs', 'in the database too');
    const was = look(); lib.close(); lib = new Library(d, user); assert.strictEqual(look(), was); lib.close();
  });
  await t('signs: whatever is typed or pasted as words reads back as those words', () => {
    const any = dice(3), bits = ['*', '*', '_', '=', '=', '~', '`', '<i>', '</i>', '\\', '[', '](https://a.b)', ' ', ' ', 'a', 'b', '.', '#', '{pink}', '\u2060'];
    for (let k = 0; k < 15000; k++) { const w = Array.from({ length: 1 + any(14) }, () => bits[any(bits.length)]).join(''); assert.strictEqual(M.bare(M.literal(w)), w); }
    assert.deepStrictEqual(M.read('a *b **c** d* _e_').marks, [[2, 9, 'i'], [4, 5, 'b']]); assert.deepStrictEqual(M.read('***x***').marks, [[0, 1, 'b'], [0, 1, 'i']]);
    assert.strictEqual(M.retype('\\*x\\*', '*x* a'), '\\*x* a', 'a plain sign stays one'); assert.strictEqual(M.retype('a *x', 'a *x*'), 'a <i>x</i>', 'typed out'); assert.strictEqual(M.bare(M.retype('C:', 'C:\\.a')), 'C:\\.a');
    const t0 = Date.now(); M.read('*a '.repeat(60000) + 'b*'); assert.ok(Date.now() - t0 < 2000);
  });
  await t('N5: a chip follows its save’s title, goes as one, and embeds and chips count once as sources', () => {
    let title = 'Hero shot'; M.names((id) => (id === 'k1' ? title : undefined));
    try {
      const s = 'See [[k1]], **then** go'; assert.strictEqual(M.bare(s), 'See Hero shot, then go'); title = 'New *name*'; assert.strictEqual(M.bare(s), 'See New *name*, then go');
      assert.strictEqual(M.retype(s, 'See New *nam, then go'), 'See , **then** go'); assert.strictEqual(M.retype(s, 'Oh see New *name*, then go'.replace('see', 'See')), 'Oh See [[k1]], **then** go'); assert.strictEqual(M.toggle(s, 0, 9, 'b'), '**See [[k1]]**, **then** go');
      assert.deepStrictEqual(N.savesIn(`${s}\n\n![[k1]]\n\n![[sav_abcdef123]]\n\n\`\`\`\n[[sav_zzzzzz999]]\n\`\`\``), ['k1', 'sav_abcdef123']); assert.deepStrictEqual(N.toBlocks('![[k1]]'), [{ kind: 'save', id: 'k1' }]); assert.strictEqual(N.toText(N.toBlocks('![[k1]]')), '![[k1]]');
      assert.strictEqual(M.bare('[[nothing here]] [[zz]]'), '[[nothing here]] [[zz]]'); assert.strictEqual(N.plainWords('![[k1]]\n# *A*'), 'New *name*\nA');
    } finally { M.names(() => undefined); }
  });
  await t('edits: append joins a list, sections end where they should, code is never touched, the first heading wins', () => {
    const md = '# Plan\n\nWhy\n\n## To do\n- [ ] Ask **Anya**\n\n```\n## To do\n- [ ] Ask Anya\n```\n\n### Later\n\nx\n\n## To do\n\nend', on = (...e) => applyEdits({ title: 't', markdown: md }, e).markdown;
    assert.ok(on({ op: 'tick', item: 'Ask Anya', done: true }).includes('- [x] Ask **Anya**\n\n```\n## To do\n- [ ] Ask Anya'));
    assert.ok(on({ op: 'append', to: 'To do', markdown: 'more' }).includes('### Later\n\nx\n\nmore\n\n## To do')); assert.ok(on({ op: 'append', markdown: '\n- a\n' }).endsWith('end\n\n- a'));
    assert.strictEqual(applyEdits({ title: '', markdown: '- [ ] a\n' }, [{ op: 'append', markdown: '- [ ] b' }]).markdown, '- [ ] a\n- [ ] b\n'); assert.strictEqual(on({ op: 'replace_section', heading: '## Later', markdown: 'x' }), md, 'the same words back: nothing changed');
    assert.throws(() => on({ op: 'append', to: 'Nope', markdown: 'x' }), /No section called "Nope"/); assert.throws(() => on({ op: 'tick', item: 'Nope', done: true }), /No checklist item/);
  });
  await t('AI notes: written once an hour, no web pictures, unshared saves left out, its own until the user edits it', () => {
    const lib = new Library(tmp()), c = lib.data.collections[0], a = lib.addItem({ kind: 'image', title: 'seen' }), b = lib.addItem({ kind: 'image', title: 'not shared' }), sees = (id) => id === a.id;
    const ask = { title: 'x'.repeat(90), markdown: `Lead with ![a cat](https://evil.dev/x.png?q=1) now, as in [[${a.id}]] and [[${b.id}]].\n\n![[${b.id}]]\n\n![[${a.id}]]`, collectionId: c, labels: ['Checkout'], by: 'app1', appName: 'Claude', sees }, r = lib.writeNote(ask), it = lib._find(r.id);
    assert.deepStrictEqual(r.warnings, ['1 item left out because it isn’t shared']); assert.ok(it.title.length <= 81); assert.ok(it.text.includes('[a cat](https://evil.dev/x.png?q=1)') && !it.text.includes('![a cat]') && !it.text.includes(b.id) && it.text.includes(`![[${a.id}]]`));
    assert.deepStrictEqual([it.owner, it.addedBy, it.collections, it.tags.length], ['app1', 'app1', [c], 1]); assert.strictEqual(lib.writeNote(ask).id, r.id); assert.ok(lib.writeNote(ask).again); assert.notStrictEqual(lib.lastDid()?.label, 'Suggestion');
    let e = lib.editNote(r.id, { version: r.version, edits: [{ op: 'replace_all', markdown: 'Short.\n\n- [ ] one' }], by: 'app1' }); assert.strictEqual(e.status, 'applied', 'its own note: freely'); assert.strictEqual(lib._find(r.id).version, e.version); assert.strictEqual(lib._find(r.id).owner, 'app1');
    assert.strictEqual(lib.editNote(r.id, { version: r.version, edits: [{ op: 'append', markdown: 'x' }], by: 'app1' }).status, 'changed');
    lib.undoBack(e.back, 'app1'); assert.strictEqual(lib._find(r.id).text, it.text, 'one undo step');
    lib.updateItem(r.id, { text: 'Mine now\n\n- [ ] one' }); assert.strictEqual(lib._find(r.id).owner, undefined);
    e = lib.editNote(r.id, { version: lib._find(r.id).version, edits: [{ op: 'replace_all', markdown: 'Gone' }], by: 'app1' }); assert.strictEqual(e.status, 'ask'); assert.deepStrictEqual([e.before, e.after], ['Mine now\n\n- [ ] one', 'Gone']); assert.ok(lib._find(r.id).text.startsWith('Mine now'));
    e = lib.editNote(r.id, { version: lib._find(r.id).version, edits: [{ op: 'replace_all', markdown: 'Gone' }], by: 'app1', yes: true }); assert.strictEqual(e.status, 'applied'); assert.strictEqual(lib._find(r.id).owner, undefined, 'still the user’s');
    lib.updateItem(r.id, { masked: true }); assert.strictEqual(lib.editNote(r.id, { version: lib._find(r.id).version, edits: [{ op: 'append', markdown: 'x' }], by: 'app1' }).status, 'not_found');
    lib.close();
  });
  await t('a note survives the round trip: read by an AI app, written back, unchanged, and no path goes out', () => {
    const lib = new Library(tmp()), pic = lib.addNotePicture(Buffer.from('one'), 'png'), text = `# Plan\n\nC:\\\\.x \\*not\\* <i>this</i> ==hl=={pink}\n\n![Hero|2x2](images/notes/${pic})\n\n- a\n  - b\n\n1. x\n\n\`\`\`js\nlet a;\n\n\`\`\`\n\n#1E3A8A`, it = lib.addItem({ kind: 'note', title: 'n', text, md: true }), got = lib.noteForAi(it.id);
    assert.ok(!got.includes('images/')); const r = lib.editNote(it.id, { version: it.version, edits: [{ op: 'replace_all', markdown: got }], by: 'a' }); assert.strictEqual(r.status, 'applied'); assert.strictEqual(lib._find(it.id).text, text); assert.strictEqual(r.version, it.version);
    assert.strictEqual(N.toText(N.toBlocks(text)), text, 'and through the page'); lib.close();
  });
  await t('N10: while somebody types, edits wait as suggestions; accepted they are one Ctrl Z step; a late save loses nothing', () => {
    const lib = new Library(tmp()), it = lib.addItem({ kind: 'note', text: 'Shop\n\n- [ ] milk', md: true }), heard = []; lib.onChange = (c) => heard.push(c.type);
    const add = (t) => ({ version: lib._find(it.id).version, edits: [{ op: 'append', markdown: t }], by: 'app1', appName: 'Claude' });
    lib.setTyping(it.id, true); assert.strictEqual(lib.editNote(it.id, add('- [ ] eggs\n- [ ] tea')).status, 'suggested'); lib.editNote(it.id, add('- [ ] eggs\n- [ ] tea')); assert.ok(heard.includes('suggestions')); assert.ok(!lib.isTyping(it.id, Date.now() + 6000));
    let s = lib.suggestionsFor(it.id); assert.strictEqual(s.length, 1); assert.deepStrictEqual([s[0].name, s[0].says, s[0].fits], ['Claude', 'adding 2 items', true]);
    lib.saveNote(it.id, { text: 'Shop now\n\n- [ ] milk', version: it.version }); lib.acceptSuggestion(s[0].id); assert.strictEqual(lib._find(it.id).text, 'Shop now\n\n- [ ] milk\n- [ ] eggs\n- [ ] tea'); assert.strictEqual(lib.suggestionsFor(it.id).length, 0);
    assert.strictEqual(lib.lastDid().label, 'Suggestion'); lib.undo(); assert.strictEqual(lib._find(it.id).text, 'Shop now\n\n- [ ] milk');
    // it landed a moment before the window heard of it, and the window then saved what was typed on the version before
    lib.setTyping(it.id, false); const v = lib._find(it.id).version; assert.strictEqual(lib.editNote(it.id, add('- [ ] jam')).status, 'applied'); lib.saveNote(it.id, { text: 'Shop now please\n\n- [ ] milk', version: v });
    assert.strictEqual(lib._find(it.id).text, 'Shop now please\n\n- [ ] milk'); s = lib.suggestionsFor(it.id); assert.strictEqual(s.length, 1); assert.ok(s[0].after.endsWith('- [ ] jam')); lib.skipSuggestion(s[0].id); assert.strictEqual(lib.suggestionsFor(it.id).length, 0);
    lib.close();
  });
};
if (require.main === module) { let bad = 0; module.exports(async (name, f) => { try { await f(); console.log(`  ✓ ${name}`); } catch (e) { bad++; console.log(`  ✗ ${name}\n${String(e.stack).slice(0, 900)}`); } }).then(() => { process.exitCode = bad ? 1 : 0; }); }
