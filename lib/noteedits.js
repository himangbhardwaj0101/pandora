// What an AI app can do to a note, as changes to its Markdown (section 4.8 of the notes doc). Only text in, text out.
const { bare, readIds } = require('./marks');
const { headOf, itemOn, parts: { FENCE } } = require('./notes');

/** A mistake in what was asked. Its message is for the AI app. */
class EditError extends Error { constructor(m) { super(m); this.edit = true; } }

const MD = { type: 'string', maxLength: 20000 }, HEADING = { type: 'string', description: 'The words of a heading in the note, without its # signs' };
const shape = (op, description, properties, required = Object.keys(properties)) => ({ type: 'object', description, properties: { op: { const: op }, ...properties }, required: ['op', ...required], additionalProperties: false });
const EDIT_SCHEMA = {
  type: 'array', minItems: 1, maxItems: 20,
  items: { oneOf: [
    shape('append', 'Add Markdown at the end of the note, or at the end of one section', { to: HEADING, markdown: MD }, ['markdown']),
    shape('tick', 'Tick or untick a checklist item', { item: { type: 'string', description: 'The words of the item' }, done: { type: 'boolean' } }),
    shape('replace_section', 'Replace what stands under a heading. In a note the user wrote, they are asked first', { heading: HEADING, markdown: MD }),
    shape('replace_all', 'Replace the whole note. In a note the user wrote, they are asked first', { markdown: MD }),
    shape('rename', 'Change the title, at most 80 characters. In a note the user wrote, they are asked first', { title: { type: 'string', maxLength: 80 } })
  ] }
};
/** Which edits take the user's own words away: those ask first (N9). */
const replaces = (edits) => edits.some((e) => !['append', 'tick'].includes(e.op));

const LEVEL = { large: 1, small: 3 };
const tidy = (md) => String(md).replace(/\r\n/g, '\n').replace(/^(?:[ \t]*\n)+|\s+$/g, '');
const saying = (words) => bare(String(words)).replace(/\s+/g, ' ').trim();

function checkEdits(edits) {
  if (!Array.isArray(edits) || !edits.length || edits.length > 20) throw new EditError('Send 1 to 20 edits.');
  const text = (v, name) => { if (typeof v !== 'string') throw new EditError(`"${name}" must be text.`); if (v.length > 20000) throw new EditError('That is too long. A note takes up to 20,000 characters at a time.'); return v; };
  return edits.map((e) => {
    const op = e && e.op;
    if (op === 'append') return { op, ...(e.to !== undefined && { to: text(e.to, 'to') }), markdown: text(e.markdown, 'markdown') };
    if (op === 'replace_section') return { op, heading: text(e.heading, 'heading'), markdown: text(e.markdown, 'markdown') };
    if (op === 'replace_all') { if (!text(e.markdown, 'markdown').trim()) throw new EditError('A note can’t be empty.'); return { op, markdown: e.markdown }; }
    if (op === 'rename') { if (!text(e.title, 'title').trim()) throw new EditError('A title can’t be empty.'); return { op, title: e.title.replace(/\s+/g, ' ').trim().slice(0, 80) }; }
    if (op === 'tick') { if (typeof e.done !== 'boolean') throw new EditError('"done" must be true or false.'); return { op, item: text(e.item, 'item'), done: e.done }; }
    throw new EditError(`There is no edit called "${op}".`);
  });
}

/** Which lines stand in a code block that is closed: nothing in there is a heading or an item. */
function codeLines(lines) {
  const inside = new Set();
  for (let i = 0; i < lines.length; i++) {
    const m = FENCE.exec(lines[i]); if (!m) continue;
    let j = i + 1; while (j < lines.length && lines[j].trimEnd() !== m[1]) j++;
    if (j < lines.length) { for (let k = i; k <= j; k++) inside.add(k); i = j; }
  }
  return inside;
}

/** note: { title, markdown }. Gives the same, changed. Throws EditError when something isn't there. */
function applyEdits(note, edits) {
  let { title } = note, lines = note.markdown.split('\n');
  const section = (heading) => {
    const code = codeLines(lines), level = (i) => { const h = !code.has(i) && headOf(lines[i]); return h ? LEVEL[h.size] || 2 : 0; }, want = saying(heading.replace(/^#+\s+/, ''));
    const start = lines.findIndex((l, i) => level(i) > 0 && saying(headOf(l).text) === want); // the first one, when there are more
    if (start < 0) throw new EditError(`No section called "${heading}".`);
    let end = start + 1; while (end < lines.length && !(level(end) > 0 && level(end) <= level(start))) end++;
    return { start, end };
  };
  for (const e of edits) {
    if (e.op === 'rename') title = e.title;
    else if (e.op === 'replace_all') lines = tidy(e.markdown).split('\n');
    else if (e.op === 'append') {
      const more = tidy(e.markdown); if (!more) continue;
      let at = e.to ? section(e.to).end : lines.length; while (at > 0 && !lines[at - 1].trim()) at--;
      const last = at ? itemOn(lines[at - 1]) : null, first = itemOn(more.split('\n')[0]), on = last && first && last.kind === first.kind && !codeLines(lines).has(at - 1);
      lines.splice(at, 0, ...(at && !on ? [''] : []), ...more.split('\n'));
    } else if (e.op === 'replace_section') {
      const { start, end } = section(e.heading), more = tidy(e.markdown), close = start + 1 < end && !!lines[start + 1].trim();
      lines.splice(start + 1, end - start - 1, ...(close ? [] : ['']), ...(more ? [...more.split('\n'), ''] : []));
      while (lines.length && !lines[lines.length - 1].trim()) lines.pop();
    } else {
      const code = codeLines(lines), want = saying(e.item.replace(/^\s*[-*+]\s+\[[ xX]\]\s+/, '')), raw = e.item.trim();
      const is = (l, i) => { const it = !code.has(i) && itemOn(l); return it && it.kind === 'list' && (it.t === raw || saying(it.t) === want || readIds(it.t).text === raw); };
      const i = lines.findIndex(is); if (i < 0) throw new EditError(`No checklist item called "${e.item}".`);
      lines[i] = lines[i].replace(/\[[ xX]\]/, e.done ? '[x]' : '[ ]');
    }
  }
  return { title, markdown: lines.join('\n') };
}

/** What the edits do, to go after an app's name: "suggests adding 2 items". */
function sayEdits(edits) {
  const parts = [], count = (n, one, many) => (n === 1 ? one : `${n} ${many}`);
  let items = 0, other = 0, done = 0, undone = 0;
  for (const e of edits) {
    if (e.op === 'append') { const l = tidy(e.markdown).split('\n').filter((x) => x.trim()); if (l.length && l.every((x) => itemOn(x))) items += l.length; else if (l.length) other++; }
    else if (e.op === 'tick') { if (e.done) done++; else undone++; }
  }
  if (items) parts.push(`adding ${count(items, 'an item', 'items')}`);
  if (other) parts.push(items ? 'some text' : 'adding some text');
  if (done) parts.push(`ticking ${count(done, 'an item', 'items')}`);
  if (undone) parts.push(`unticking ${count(undone, 'an item', 'items')}`);
  const sections = edits.filter((e) => e.op === 'replace_section').map((e) => `“${saying(e.heading.replace(/^#+\s+/, ''))}”`);
  if (sections.length) parts.push(`changing ${sections.length > 2 ? `${sections.length} sections` : sections.join(' and ')}`);
  if (edits.some((e) => e.op === 'replace_all')) parts.push('rewriting this note');
  const named = edits.findLast((e) => e.op === 'rename'); if (named) parts.push(`the title “${named.title}”`);
  return parts.length > 1 ? `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}` : parts[0] || 'a change';
}

module.exports = { EditError, EDIT_SCHEMA, checkEdits, applyEdits, replaces, sayEdits };
