// What each tool does. One function per tool: (app, args) with args already checked (schema.js). Everything that goes
// back to an AI app is made here, and every save and collection in it went through lib/access.js first.
const access = require('../access');
const { ruleTest, cleanRule, kindOf } = require('../rules');
const { parseColour, noteTitle } = require('../notes');
const { cleanTag, cleanTags } = require('../tags');
const { normalizeUrl } = require('../fetcher');
const { addPointers } = require('../rows');
const { sureIn } = require('../sensitive');
const { ToolError } = require('./schema');

const PART = 10000; // characters in one reply
const BIG = 25; // from this many saves on, the user sees the list first
const PICTURE_MAX = 10 * 1024 * 1024;
const NOT_FOUND = 'Not found.';
const many = (n, one, more = `${one}s`) => `${n} ${n === 1 ? one : more}`;
const short = (s, n = 60) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);

/** deps: { lib(), actions, unsorted(), ask(app, request) → { answer, ids? }, picture(save, side) → base64 | null,
 *  open(buffer) → { width, height, … } | null, download(url) → { buffer, ext }, saved(save) } */
function makeTools(deps) {
  const lib = () => deps.lib(), db = () => lib().db, opts = () => ({ unsorted: deps.unsorted() });
  const save = (app, id) => { if (!access.visibleSave(db(), app, id, opts())) throw new ToolError(NOT_FOUND); return lib()._find(id) || lib().data.boards.find((b) => b.id === id) || (() => { throw new ToolError(NOT_FOUND); })(); };
  const colls = (app) => access.visibleCollections(db(), app);
  const coll = (app, id, seen = colls(app)) => { if (!seen.has(id) || !lib().info[id]) throw new ToolError(NOT_FOUND); return id; };
  const fillable = (app, id) => { coll(app, id); if (lib().info[id].rule) throw new ToolError(`“${lib().labelOf(id)}” fills itself, so nothing can be put in by hand.`); return id; };
  /** Where something new goes: the one it named, or Collect here when that is shared, or Unsorted. */
  const target = (app, id) => { if (id) return fillable(app, id); const c = lib().current(); return c && colls(app).has(c.id) ? c.id : null; };
  const where = (id) => (id ? lib().labelOf(id) : 'Unsorted');
  const titleOf = (i) => short(i.title || (i.masked ? '' : i.url) || 'Untitled');

  const shownItems = (app) => { const ok = new Set(access.allVisible(db(), app, '', opts()).map((r) => r.id)); return lib().data.items.filter((i) => ok.has(i.id)); };
  const tagsOf = (seen) => (i) => [...(i.tags || []), ...i.collections.filter((c) => seen.has(c)).flatMap((c) => lib()._chainOf(c).filter((x) => seen.has(x)).flatMap((x) => lib().info[x].tags || []))];
  /** Every label the app can come across, the most used first: [{ name, saves }]. */
  const labels = (app) => {
    const seen = colls(app), of = tagsOf(seen), n = new Map();
    for (const c of seen) for (const t of (lib().info[c] || {}).tags || []) n.set(t, 0);
    for (const i of shownItems(app)) for (const t of new Set(of(i))) n.set(t, (n.get(t) || 0) + 1);
    return [...n].map(([name, saves]) => ({ name, saves })).sort((a, b) => b.saves - a.saves || a.name.localeCompare(b.name));
  };
  /** Existing labels come first: a new one needs new_labels. */
  const useLabels = (app, list, fresh) => {
    const want = cleanTags(list); if (!want.length) return want;
    if (!fresh) {
      const have = labels(app).map((l) => l.name), not = want.filter((t) => !have.includes(t));
      if (not.length) throw new ToolError(`Nothing changed. ${not.length > 1 ? 'These labels don’t' : 'This label doesn’t'} exist yet: ${not.join(', ')}. ${have.length ? `Labels already in use: ${have.slice(0, 80).join(', ')}.` : 'No labels are in use yet.'} Use one of those, or send new_labels: true if none fits.`);
    }
    return want;
  };

  const card = (i, seen, extra) => {
    const c = { id: i.id, kind: kindOf(i), title: i.title || undefined, ...extra, url: i.url || undefined, colours: i.palette && i.palette.length ? i.palette.slice(0, 5) : undefined, labels: i.tags, collections: i.collections.filter((x) => seen.has(x)).map((x) => ({ id: x, name: lib().labelOf(x) })), saved: i.createdAt.slice(0, 10) };
    if (kindOf(i) === 'colour') c.colours = [i.text.trim()];
    if (!c.collections.length) delete c.collections;
    return c;
  };
  const say = (app, tool, text, items) => deps.actions.log(app, tool, text, items && items.length ? { items } : null);
  const plainNote = (i) => lib().noteForAi(i.id);
  const words = (i) => (i.kind === 'note' ? plainNote(i) : i.text || '');
  /** Only once Pandora has read it: until then nobody knows whether a password is in it. */
  const seePicture = (i, side) => (i.image && typeof i.text === 'string' ? deps.picture(i, side) : null);
  const need = (r, done = 'done') => { if (r.answer === done) return r; throw new ToolError(r.answer === 'declined' ? 'The user declined. Don’t ask again unless they bring it up.' : r.answer === 'busy' ? 'Pandora is asking the user something else. Nothing changed. Try again in a minute.' : 'Nobody answered, so nothing changed.'); };
  const thumbs = (its) => its.map((i) => ({ id: i.id, title: titleOf(i), thumb: i.masked ? null : i.thumb || null, image: i.masked || i.media ? null : i.image || null, kind: kindOf(i), ...(kindOf(i) === 'colour' ? { colour: i.text.trim() } : {}) }));
  /** Adds the save inside an open change. */
  const put = (app, meta, buffer, into, tags) => {
    const i = lib().addItem({ ...meta, tags, collections: into ? [into] : [], addedBy: app.key }, buffer); i.unseen = true;
    lib()._touch(i.id); lib()._save(); db().run('UPDATE collection_saves SET added_by = ? WHERE save_id = ?', app.key, i.id);
    return i;
  };
  const change = (app, tool, work, tell) => { try { return deps.actions.change(app, tool, work, tell); } catch (e) { lib()._read(); lib().touchAll = true; throw e instanceof ToolError || e.edit || !/^[A-Z“].{10,}/.test(e.message) || e.code ? e : new ToolError(`${e.message}.`.replace(/\.\.$/, '.')); } };

  const newHome = (app, name) => { const id = lib().createCollection(name, { by: app.key }); lib()._readCollections(); return id; }; // read again: the change it is in isn't over

  const addPictures = async (app, tool, list, into, fresh) => {
    const to = target(app, into), want = list.map((p) => {
      const url = normalizeUrl(p.address), source = p.source ? normalizeUrl(p.source) : null;
      if (!url || !/^https:/i.test(url)) throw new ToolError('Each picture needs its own https address.');
      if (p.source && !source) throw new ToolError('“source” must be the address of the page it came from.');
      return { ...p, url, source: source || url, tags: useLabels(app, p.labels, fresh) };
    });
    // Nothing goes online before the yes: an address can carry words out of the library (M7). So the user sees it whole.
    const r = need(await deps.ask(app, { kind: 'download', verb: 'Add', title: `wants to add ${many(want.length, 'picture')} to ${where(to)}`, sub: 'Pandora downloads them from these addresses.', button: `Add ${many(want.length, 'picture')}`, keep: 'Don’t add', items: want.map((p, n) => ({ id: String(n), title: p.title || new URL(p.url).hostname, address: p.url })) }));
    const got = await Promise.all(want.filter((_, n) => r.ids.includes(String(n))).map(async (p) => { try { const f = await deps.download(p.url), look = deps.open(f.buffer); return look ? { ...p, ...f, look } : { ...p, failed: true }; } catch { return { ...p, failed: true }; } }));
    const good = got.filter((p) => !p.failed), failed = got.filter((p) => p.failed).map((p) => p.url);
    if (!good.length) throw new ToolError('None of these could be downloaded. Check that each address is the picture itself, not a page.');
    const goes = to && lib().info[to] ? to : null;
    const out = change(app, tool, () => good.map((p) => put(app, { kind: 'image', url: p.source, site: new URL(p.source).hostname.replace(/^www\./, ''), title: p.title || '', ext: p.ext, ...p.look }, p.buffer, goes, p.tags).id),
      (ids) => ({ summary: `Added ${many(ids.length, 'picture')} to ${where(goes)}`, items: ids, open: ids.length > 1 && goes ? { collection: goes } : { save: ids[0] } }));
    out.result.forEach((id) => deps.saved(lib()._find(id)));
    return { data: { added: out.result, ...(failed.length ? { could_not_download: failed } : {}), ...(good.length + failed.length < want.length ? { left_out_by_user: want.length - got.length } : {}) }, did: out };
  };

  return {
    // ---------- look ----------
    search_saves(app, a) {
      const seen = colls(app), isIn = (c, top) => c === top || (a.include_smaller && seen.has(c) && lib()._isIn(c, top));
      const tests = [], rule = (field, more) => tests.push(ruleTest({ match: 'all', rules: [{ field, ...more }] }, { isIn, tagsOf: tagsOf(seen) }));
      if (a.kind) tests.push((i) => kindOf(i) === a.kind);
      if (a.colour) rule('colour', { near: a.colour });
      for (const l of a.labels || []) rule('label', { is: cleanTag(l) });
      if (a.no_labels) tests.push((i) => !tagsOf(seen)(i).length);
      if (a.saved_after) { const d = Date.parse(`${a.saved_after}T00:00`); tests.push((i) => Date.parse(i.createdAt) >= d); }
      if (a.saved_before) { const d = Date.parse(`${a.saved_before}T00:00`); tests.push((i) => Date.parse(i.createdAt) < d); }
      let place = () => true, smart = false;
      if (a.collection_id === 'unsorted') place = (i) => !i.collections.length;
      else if (a.collection_id) { const c = coll(app, a.collection_id), r = lib().info[c].rule; if (r) { smart = true; const ids = new Set(lib().smartItems(r).map((i) => i.id)); place = (i) => ids.has(i.id); } else place = (i) => i.collections.some((x) => isIn(x, c)); }
      const all = new Map([...lib().data.items, ...lib().data.boards].map((i) => [i.id, i])), text = (a.words || '').trim();
      const found = access.allVisible(db(), app, text, opts()).filter((r) => { const i = all.get(r.id); return i && place(i) && tests.every((t) => t({ palette: [], comments: [], ...i })); });
      const from = a.cursor ? Number(Buffer.from(a.cursor, 'base64url').toString()) : 0; if (!Number.isInteger(from) || from < 0) throw new ToolError('That cursor isn’t from Pandora.');
      const page = found.slice(from, from + a.limit), hidden = smart ? 0 : access.hiddenOnes(db(), app, opts()).filter((id) => { const i = all.get(id); return i && place(i); }).length;
      say(app, 'search_saves', `Searched ${text ? `for “${short(text, 40)}”` : a.collection_id ? where(a.collection_id === 'unsorted' ? null : a.collection_id) : 'your saves'}, found ${found.length}`);
      return { data: { found: found.length, saves: page.map((r) => card(all.get(r.id), seen, text ? { match: access.snippetOf(db(), r.seq, text).replace(/images\/\S+/g, '') || undefined } : {})), ...(from + page.length < found.length ? { cursor: Buffer.from(String(from + page.length)).toString('base64url') } : {}), ...(hidden ? { masked_left_out: hidden } : {}), ...(found.length ? {} : { note: 'No matches. Try fewer words or drop the date.' }) } };
    },
    get_save(app, a) {
      const i = save(app, a.id), seen = colls(app); if (i.kind === 'board') throw new ToolError('That is a board. Open it with pandora_get_board.');
      const t = words(i), part = t.slice(a.from, a.from + PART), pic = a.picture ? seePicture(i, a.picture_size === 'large' ? 1280 : 512) : null;
      say(app, 'get_save', `Opened ${titleOf(i)}`, [i.id]);
      return { data: { ...card(i, seen), ...(i.site && i.kind !== 'note' ? { site: i.site } : {}), ...(part ? { [i.kind === 'note' ? 'text' : 'words_in_picture']: part } : {}), ...(a.from + PART < t.length ? { more_from: a.from + PART, length: t.length } : {}), ...(i.comments.length ? { comments: i.comments.map((c) => c.text) } : {}), version: i.version, ...(i.width ? { size: `${i.width} × ${i.height}` } : {}), ...(a.picture && !pic ? { picture: i.image ? 'Pandora is still reading this picture. Try again in a moment.' : 'This save has no picture.' } : {}) }, pictures: pic ? [pic] : [] };
    },
    see_pictures(app, a) {
      const its = [...new Set(a.ids)].map((id) => save(app, id)), got = its.map((i) => ({ i, pic: i.kind === 'board' ? null : seePicture(i, 384) })), ok = got.filter((g) => g.pic);
      say(app, 'see_pictures', `Looked at ${many(ok.length, 'picture')}`, ok.map((g) => g.i.id));
      return { data: { shown: ok.map((g) => ({ id: g.i.id, title: g.i.title || undefined, labels: g.i.tags })), ...(ok.length < its.length ? { no_picture: got.filter((g) => !g.pic).map((g) => g.i.id) } : {}) }, pictures: ok.map((g) => g.pic) };
    },
    list_collections(app, a) {
      const seen = colls(app), its = shownItems(app), cur = lib().current(), up = (c) => { const p = lib()._up(c); return p && seen.has(p) ? p : null; };
      if (a.parent_id) coll(app, a.parent_id, seen);
      const rows = lib().outline().collections.filter((c) => seen.has(c) && (!a.parent_id || (c !== a.parent_id && lib()._isIn(c, a.parent_id)))), ok = new Set(its.map((i) => i.id));
      say(app, 'list_collections', 'Looked at your collections');
      return { data: { collections: rows.map((c) => { const i = lib().info[c]; return { id: c, name: i.name, ...(up(c) ? { inside: up(c) } : {}), saves: i.rule ? lib().smartItems(i.rule).filter((x) => ok.has(x.id)).length : its.filter((x) => x.collections.includes(c)).length, ...(i.rule ? { fills_itself: true } : {}), ...(i.tags ? { labels: i.tags } : {}) }; }),
        current: cur && seen.has(cur.id) ? cur.id : null, ...(deps.unsorted() ? { unsorted: its.filter((i) => !i.collections.length && !db().get('SELECT 1 FROM collection_saves WHERE save_id = ?', i.id)).length } : {}), labels: labels(app).slice(0, 200), ...(rows.length ? {} : { note: 'The user hasn’t shared any collection. They can do that in Pandora’s settings, under AI apps.' }) } };
    },
    get_board(app, a) {
      const i = save(app, a.id); if (i.kind !== 'board') throw new ToolError('That is not a board. Open it with pandora_get_save.');
      const b = lib().readBoard(i.id), ok = new Map(), sees = (id) => { if (!ok.has(id)) ok.set(id, !!access.visibleSave(db(), app, id, opts())); return ok.get(id); }; let left = 0;
      const safe = (t) => (sureIn(t).length ? '••••' : t), its = (l) => l.filter((id) => sees(id) || (left++, false)).map((id) => { const s = lib()._find(id); return { id, kind: kindOf(s), title: s.title || undefined }; });
      const end = (e) => (e.saveId ? (sees(e.saveId) ? { save_id: e.saveId } : null) : e.text ? { text: safe(e.text) } : e);
      say(app, 'get_board', `Opened the board ${titleOf(i)}`, [i.id]);
      return { data: { id: i.id, title: b.title, version: i.version, ...(colls(app).has(b.collectionId) ? { collection: { id: b.collectionId, name: where(b.collectionId) } } : {}), groups: b.frames.map((f) => ({ title: f.title, saves: its(f.saveIds) })), loose: its(b.loose), texts: b.texts.map(safe), arrows: b.arrows.map((x) => ({ from: end(x.from), to: end(x.to), words: x.words ? safe(x.words) : undefined })).filter((x) => x.from && x.to), beside_it: b.unplaced, ...(left ? { left_out: left } : {}) } };
    },

    // ---------- add ----------
    create_board(app, a) {
      const groups = a.groups.map((g) => ({ title: g.title.trim(), saveIds: [...new Set(g.save_ids)].map((id) => { const i = save(app, id); if (i.kind === 'board') throw new ToolError('A board can’t go on a board.'); return i.id; }) })), name = a.name.trim(), to = a.collection_id ? fillable(app, a.collection_id) : null;
      const out = change(app, 'create_board', () => lib().createBoard({ name, collectionId: to || newHome(app, name), groups, layout: a.layout, by: app.key }).id, (id) => ({ summary: `Made the board ${name}`, items: [id], open: { board: id } }));
      return { data: { id: out.result, saves: new Set(groups.flatMap((g) => g.saveIds)).size }, did: out };
    },
    edit_board(app, a) {
      const i = save(app, a.id); if (i.kind !== 'board') throw new ToolError('That is not a board.');
      const these = (l, k = 'save_ids') => l.map((g) => ({ saveIds: [...new Set(g[k])].map((id) => { const s = save(app, id); if (s.kind === 'board') throw new ToolError('A board can’t go on a board.'); return s.id; }), group: g.group && g.group.trim() }));
      const add = these(a.add || []), regroup = these(a.regroup || []), takeOff = (a.take_off || []).map((id) => save(app, id).id); if (!add.length && !regroup.length && !takeOff.length && !a.tidy) throw new ToolError('Say what to change: add, take_off, regroup or tidy.');
      const out = change(app, 'edit_board', () => lib().editBoard(i.id, { add, takeOff, regroup, tidy: a.tidy }, app.key), () => ({ summary: `Changed the board ${titleOf(i)}`, items: [i.id], open: { board: i.id } }));
      return { data: { id: i.id, added: out.result.added.length, taken_off: out.result.takenOff.length }, did: out };
    },
    async add_save(app, a) {
      if (a.kind === 'picture' && !/^data:/i.test(a.content)) { const r = await addPictures(app, 'add_save', [{ address: a.content, source: a.source, title: a.title, labels: a.labels }], a.collection_id, a.new_labels); return { ...r, data: { id: r.data.added[0], already_saved: false } }; }
      const to = target(app, a.collection_id), tags = useLabels(app, a.labels, a.new_labels), text = a.content.replace(/\r\n/g, '\n').trim(); let meta, buffer, had;
      const same = (t) => lib().data.items.find((i) => i.kind === 'note' && (i.text || '').trim().toLowerCase() === t.toLowerCase() && access.visibleSave(db(), app, i.id, opts()));
      if (a.kind === 'link') {
        const url = normalizeUrl(text); if (!url) throw new ToolError('That isn’t a web address.');
        const d = lib().findByUrl(url); if (d && access.visibleSave(db(), app, d.id, opts())) had = d;
        const host = new URL(url).hostname.replace(/^www\./, ''); meta = { kind: 'link', url, site: host, title: a.title || host }; // no preview: nothing goes online (M7)
      } else if (a.kind === 'colour') {
        if (!parseColour(text)) throw new ToolError('That isn’t a colour code Pandora knows, such as #1E3A8A.');
        had = same(text); meta = { kind: 'note', text, title: a.title || text, site: 'Note' };
      } else if (a.kind === 'text') { if (text.length > 20000) throw new ToolError('Text can be 20,000 characters at most.'); had = same(text); meta = { kind: 'note', text, title: a.title || noteTitle(text), site: 'Note' }; }
      else {
        const m = /^data:image\/(png|jpe?g|webp|gif|bmp|avif);base64,([A-Za-z0-9+/=\s]+)$/i.exec(a.content); buffer = m && Buffer.from(m[2], 'base64');
        const look = buffer && buffer.length <= PICTURE_MAX ? deps.open(buffer) : null; if (!look) throw new ToolError('That isn’t a picture Pandora can read, or it is larger than 10 MB.');
        const source = a.source ? normalizeUrl(a.source) : null; meta = { kind: 'image', ext: m[1].toLowerCase(), title: a.title || '', url: source, site: source ? new URL(source).hostname.replace(/^www\./, '') : null, ...look };
      }
      if (had) {
        const more = tags.filter((t) => !(had.tags || []).includes(t)), file = to && !had.collections.includes(to);
        if (more.length || file) change(app, 'add_save', () => { if (more.length) lib().tagItems([had.id], { add: more }); if (file) addPointers(db(), to, [had.id], app.key); }, () => ({ summary: `Filed ${titleOf(had)}${file ? ` in ${where(to)}` : ''}`, items: [had.id], open: { save: had.id } }));
        return { data: { id: had.id, already_saved: true } };
      }
      const word = { link: 'a link', colour: 'a colour', text: 'some text', picture: 'a picture' }[a.kind];
      const out = change(app, 'add_save', () => put(app, meta, buffer, to, tags).id, (id) => ({ summary: `Added ${word} to ${where(to)}`, items: [id], open: { save: id } })), i = lib()._find(out.result);
      if (buffer) deps.saved(i);
      return { data: { id: i.id, already_saved: false, collection: where(to), ...(i.masked ? { note: 'Something private was recognised in it, so Pandora hides it, from AI apps too.' } : {}) }, did: out };
    },
    async add_pictures(app, a) { return addPictures(app, 'add_pictures', a.pictures, a.collection_id, a.new_labels); },
    write_note(app, a) {
      const to = target(app, a.collection_id), tags = useLabels(app, a.labels, a.new_labels);
      const out = change(app, 'write_note', () => {
        const r = lib().writeNote({ title: a.title, markdown: a.markdown, collectionId: to, labels: tags, by: app.key, appName: app.name, sees: (id) => !!access.visibleSave(db(), app, id, opts()) });
        if (!r.again) db().run("UPDATE saves SET extra = json_set(extra, '$.unseen', json('true')) WHERE id = ?", r.id);
        return r;
      }, (r) => ({ summary: `Added a note to ${where(to)}`, items: [r.id], open: { save: r.id } })), { id, warnings, again } = out.result;
      const i = lib()._find(id), hid = (i.masked || (i.sensitive || []).length && i.masked === undefined);
      return { data: { id, version: i.version, collection: where(to), ...(again ? { already_saved: true } : {}), ...(warnings.length ? { warnings } : {}), ...(hid ? { note: 'Something private was recognised in it, so Pandora hides it, from AI apps too.' } : {}) }, did: out };
    },
    async edit_note(app, a) {
      const i = save(app, a.id); if (i.kind !== 'note') throw new ToolError('That is not a note.');
      const go = (yes) => change(app, 'edit_note', () => lib().editNote(i.id, { version: a.version, edits: a.edits, by: app.key, appName: app.name, yes, sees: (id) => !!access.visibleSave(db(), app, id, opts()) }), () => ({ summary: `Changed the note ${titleOf(lib()._find(i.id) || i)}`, items: [i.id], open: { save: i.id } }));
      let out = go(false), r = out.result;
      if (r.status === 'ask') {
        need(await deps.ask(app, { kind: 'note', title: `wants to change your note “${titleOf(i)}”`, sub: 'This takes some of your own words away.', button: 'Change the note', keep: 'Keep it as it is', before: r.before, after: r.after, renamed: r.title }));
        save(app, a.id); out = go(true); r = out.result;
      }
      if (r.status === 'not_found') throw new ToolError(NOT_FOUND);
      const more = r.warnings && r.warnings.length ? { warnings: r.warnings } : {};
      if (r.status === 'changed') return { data: { status: 'changed', message: 'This note has changed. Here is the latest version.', version: r.version, text: r.markdown } };
      if (r.status === 'suggested') { say(app, 'edit_note', `Suggested a change to the note ${titleOf(i)}`, [i.id]); return { data: { status: 'suggested', message: 'Added as a suggestion. The user will decide.', version: r.version, ...more } }; }
      return { data: { status: 'done', version: lib()._find(i.id).version, ...more }, did: out };
    },
    create_collection(app, a) {
      const seen = colls(app), parent = a.parent_id ? fillable(app, a.parent_id) : null, name = a.name.trim();
      const had = lib()._kidsOf(parent).find((c) => seen.has(c) && lib().labelOf(c).toLowerCase() === name.toLowerCase()); if (had) return { data: { id: had, name: lib().labelOf(had), already_there: true } };
      const rule = a.rule ? cleanRule(a.rule) : null; if (a.rule && !rule) throw new ToolError('Pandora can’t read that rule. Each line needs a field, and one of is, is_not, contain, near, within_days, before or after.');
      for (const r of rule ? rule.rules : []) if (r.field === 'collection') coll(app, r.is || r.is_not, seen);
      const out = change(app, 'create_collection', () => {
        const id = lib().createCollection(name, { parent, rule, by: app.key, info: a.colour ? { color: a.colour } : undefined });
        if (parent && lib().db.get("SELECT 1 FROM live_collections WHERE id = ? AND access = 'shared'", parent)) db().run('UPDATE collections SET ai_access = NULL WHERE id = ?', id); // follows the one it is in, also when that one is no longer shared
        return id;
      }, (id) => ({ summary: `Made the collection ${name}`, items: [id], open: { collection: id } }));
      return { data: { id: out.result, name: lib().labelOf(out.result) }, did: out };
    },
    async organise_saves(app, a) {
      const todo = a.changes.map((c) => ({ ids: [...new Set(c.save_ids)].map((id) => save(app, id).id), tags: useLabels(app, c.add_labels, a.new_labels), to: c.add_to ? fillable(app, c.add_to) : null }));
      if (todo.some((c) => !c.tags.length && !c.to)) throw new ToolError('Each entry needs add_labels or add_to.');
      const all = [...new Set(todo.flatMap((c) => c.ids))]; if (all.length > 200) throw new ToolError('That is more than 200 saves. Send them in smaller batches.');
      if (all.some((id) => !lib()._find(id))) throw new ToolError('Boards can’t be labelled or filed.');
      let ok = new Set(all);
      const what = [todo.some((c) => c.tags.length) && 'label', todo.some((c) => c.to) && 'file'].filter(Boolean).join(' and ');
      if (all.length >= BIG) {
        const r = need(await deps.ask(app, { kind: 'saves', title: `wants to ${what} ${all.length} saves`, sub: 'Nothing is moved or deleted. It only adds.', button: `${what[0].toUpperCase()}${what.slice(1)} ${all.length}`, verb: `${what[0].toUpperCase()}${what.slice(1)}`, keep: 'Change nothing',
          items: thumbs(all.map((id) => lib()._find(id))).map((t) => ({ ...t, sub: todo.filter((c) => c.ids.includes(t.id)).flatMap((c) => [...c.tags, ...(c.to ? [`→ ${where(c.to)}`] : [])]).join(', ') })) }));
        ok = new Set(r.ids.filter((id) => access.visibleSave(db(), app, id, opts())));
      }
      const out = change(app, 'organise_saves', () => {
        const hit = new Set();
        for (const c of todo) { const its = c.ids.filter((id) => ok.has(id)); if (c.tags.length) Object.keys(lib().tagItems(its, { add: c.tags })).forEach((id) => hit.add(id)); if (c.to && lib().info[c.to]) addPointers(db(), c.to, its, app.key).forEach((id) => hit.add(id)); }
        return [...hit];
      }, (ids) => ({ summary: `${what === 'file' ? 'Filed' : what === 'label' ? 'Labelled' : 'Labelled and filed'} ${many(ids.length, 'save')}`, items: ids, open: ids.length === 1 ? { save: ids[0] } : todo[0].to ? { collection: todo[0].to } : null }));
      return { data: { changed: out.result.length, already_so: ok.size - out.result.length, ...(ok.size < all.length ? { left_out_by_user: all.length - ok.size } : {}) }, did: out };
    },

    // ---------- ask ----------
    async move_saves(app, a) {
      const from = fillable(app, a.from), to = fillable(app, a.to); if (from === to) throw new ToolError('Those are the same collection.');
      const its = [...new Set(a.save_ids)].map((id) => save(app, id)).filter((i) => i.collections.includes(from)); if (!its.length) throw new ToolError(`None of these are in “${where(from)}”.`);
      const boards = lib().onBoards(from, its.map((i) => i.id)), n = many(its.length, 'save');
      const r = need(await deps.ask(app, { kind: 'saves', title: `wants to move ${n} from ${where(from)} to ${where(to)}`, sub: boards ? `They leave ${many(boards, 'board')} in ${where(from)}.` : '', button: `Move ${its.length}`, verb: 'Move', keep: 'Keep them all', items: thumbs(its) }));
      coll(app, from); coll(app, to); const ids = r.ids.filter((id) => access.visibleSave(db(), app, id, opts()));
      const out = change(app, 'move_saves', () => lib().moveSaves(from, to, ids, app.key), () => ({ summary: `Moved ${many(ids.length, 'save')} from ${where(from)} to ${where(to)}`, items: ids, open: { collection: to } }));
      return { data: { status: 'done', moved: ids.length }, did: out };
    },
    async edit_labels(app, a) {
      const have = labels(app).map((l) => l.name), to = cleanTag(a.to), from = cleanTags(a.from).filter((t) => t !== to); if (!to || !from.length) throw new ToolError('Give the old names and a different one that stays.');
      if (from.some((t) => !have.includes(t))) throw new ToolError(NOT_FOUND);
      const has = (t) => (t || []).some((x) => from.includes(x)), its = lib().data.items.filter((i) => has(i.tags)), cs = lib().data.collections.filter((c) => has(lib().info[c].tags));
      const verb = from.length > 1 || have.includes(to) ? 'merge' : 'rename', n = many(its.length, 'save');
      need(await deps.ask(app, { kind: 'plain', title: `wants to ${verb} ${from.length > 1 ? 'labels' : 'a label'}`, sub: `${n} change${its.length === 1 ? 's' : ''}${cs.length ? `, and ${many(cs.length, 'collection')}` : ''}.`, lines: [`${from.join(', ')} → ${to}`], button: verb === 'merge' ? 'Merge labels' : 'Rename label', keep: 'Keep them' }));
      const out = change(app, 'edit_labels', () => {
        for (const c of cs) lib().setCollectionInfo(c, { tags: [...new Set(lib().info[c].tags.map((t) => (from.includes(t) ? to : t)))] }, app.key);
        const now = lib().data.items.filter((i) => has(i.tags)); lib().tagItems(now.map((i) => i.id), { set: Object.fromEntries(now.map((i) => [i.id, [...new Set(i.tags.map((t) => (from.includes(t) ? to : t)))]])) });
        return now.map((i) => i.id);
      }, (ids) => ({ summary: `${verb === 'merge' ? 'Merged' : 'Renamed'} ${from.join(', ')} into ${to}`, items: ids }));
      return { data: { status: 'done' }, did: out };
    },
    async edit_collection(app, a) {
      const id = coll(app, a.id), name = where(id), one = ['rename', 'move_under', 'merge_into', 'delete'].filter((k) => a[k]); if (one.length !== 1) throw new ToolError('Ask for exactly one change: rename, move_under, merge_into or delete.');
      const tree = lib()._treeOf(id), out = new Set(tree), saves = lib().data.items.filter((i) => i.collections.some((c) => out.has(c))).length, boards = lib().data.boards.filter((b) => out.has(b.collections[0])).length;
      const inside = tree.length > 1 ? `${many(tree.length - 1, 'smaller collection')} inside` : '', stay = `${many(saves, 'save')} stay${saves === 1 ? 's' : ''} in your library.`;
      let req, work, summary, open = { collection: id };
      if (a.rename) { const to = a.rename.trim(); req = { title: `wants to rename ${name}`, lines: [`${name} → ${to}`], button: 'Rename', keep: 'Keep the name' }; work = () => lib().setCollectionInfo(id, { name: to }, app.key); summary = `Renamed ${name} to ${to}`; }
      else if (a.move_under) { const to = a.move_under === 'top' ? null : fillable(app, a.move_under); req = { title: `wants to move ${name} ${to ? `into ${where(to)}` : 'to the top level'}`, sub: inside ? `With ${inside}.` : '', button: 'Move it', keep: 'Keep it here' }; work = () => lib().setCollectionInfo(id, { parent: to }, app.key); summary = `Moved ${name} ${to ? `into ${where(to)}` : 'to the top level'}`; }
      else if (a.merge_into) {
        const to = fillable(app, a.merge_into); if (lib()._isIn(to, id)) throw new ToolError('A collection can’t be merged into itself or one inside it.'); if (lib().info[id].rule) throw new ToolError(`“${name}” fills itself, so there is nothing to merge.`);
        req = { title: `wants to merge ${name} into ${where(to)}`, sub: `${many(lib().orderOf(id).length, 'save')}${boards ? `, ${many(boards, 'board')}` : ''}${inside ? ` and ${inside}` : ''} go to ${where(to)}. ${name} goes to the trash.`, button: 'Merge', keep: 'Keep both' };
        work = () => { for (const k of lib()._kidsOf(id)) lib()._fits(to, lib()._heightOf(k)); addPointers(db(), to, lib().orderOf(id), app.key); db().run('UPDATE boards SET collection_id = ? WHERE collection_id = ?', to, id); db().run('UPDATE collections SET parent_id = ? WHERE parent_id = ?', to, id); db().run('UPDATE collections SET trashed_at = ? WHERE id = ?', lib()._trashTime(), id); };
        summary = `Merged ${name} into ${where(to)}`; open = { collection: to };
      } else { req = { title: `wants to delete ${name}`, sub: `${stay}${boards ? ` ${many(boards, 'board')} go${boards === 1 ? 'es' : ''} to the trash.` : ''}${inside ? ` So ${tree.length === 2 ? 'does' : 'do'} ${inside}.` : ''} You can restore it from there.`, button: `Delete ${name}`, keep: 'Keep it' }; work = () => lib().deleteCollection(id, app.key); summary = `Deleted the collection ${name}`; open = null; }
      need(await deps.ask(app, { kind: 'plain', ...req })); coll(app, id);
      return { data: { status: 'done' }, did: change(app, 'edit_collection', work, () => ({ summary, items: [id], open })) };
    },
    async trash_saves(app, a) {
      const its = [...new Set(a.save_ids)].map((id) => save(app, id)), n = many(its.length, 'save');
      const r = need(await deps.ask(app, { kind: 'saves', title: `wants to move ${n} to the trash`, sub: `You can restore ${its.length === 1 ? 'it' : 'them'} for ${deps.trashDays()} days.`, button: `Move ${its.length} to trash`, verb: 'Move', after: 'to trash', keep: its.length === 1 ? 'Keep it' : 'Keep them all', bad: true, items: thumbs(its) }));
      const at = new Date().toISOString(), ids = r.ids.filter((id) => access.visibleSave(db(), app, id, opts()));
      const out = change(app, 'trash_saves', () => ids.forEach((id) => db().run('UPDATE saves SET trashed_at = ? WHERE id = ?', at, id)), () => ({ summary: `Moved ${many(ids.length, 'save')} to the trash`, items: ids }));
      return { data: { status: 'done', trashed: ids.length }, did: out };
    }
  };
}

module.exports = { makeTools, PART, BIG };
