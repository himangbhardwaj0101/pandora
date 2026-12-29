// How words in a note are dressed: highlighted, bold, italic, underlined, struck out, code, or a link. A note stays
// plain text, so the dressing is written as signs around the words, the way other note apps do it:
//
//   ==highlighted==   **bold**   <i>italic</i>   <u>underlined</u>   ~~struck out~~   `code`   [words](https://…)
//
// A highlight can have a colour of its own, named after it: ==highlighted=={pink}. Without one it is the colour from
// Settings, Notes.
//
// Nobody sees the signs in Pandora: `bare` is the words without them, and the note page works in positions of the
// bare words. One dressed part is a mark: [start, end, kind, url or colour?].
//
// Part of a word can be dressed too. ==, **, ~~ and ` only count at the edge of a word, so where one stands in the middle
// of it an invisible sign (U+2060, "no break here") stands beside it: ==featur==|es, with | for it. It is a sign like the others: never
// in the bare words. Notes from before there was one read as they did.
//
// Careful on purpose, because older notes were written without this in mind: the signs only count around words on one
// line, never inside code such as "a == b" or "2**3", and never in the middle of an address.
const ORDER = ['link', 'mark', 'b', 'i', 'u', 's', 'code']; // from the outside in, when two cover the same words
const SIGN = { mark: ['==', '=='], b: ['**', '**'], i: ['<i>', '</i>'], u: ['<u>', '</u>'], s: ['~~', '~~'], code: ['`', '`'] };
const COLOURS = ['yellow', 'orange', 'pink', 'green', 'blue'], TINT = /\{(yellow|orange|pink|green|blue)\}/y;
const PAIR = { '=': 'mark', '*': 'b', '~': 's' };
const SEAM = '\u2060';
const ANY = /==|\*\*|~~|`|<[iu]>|\]\(/;
const LINK = /\[([^[\]\n]{1,500})\]\(((?:https?:\/\/|mailto:)[^\s()<>]+)\)/y;
const isWord = (c) => !!c && /[\p{L}\p{N}\p{M}]/u.test(c), isGap = (c) => !c || /\s/.test(c);
const inAddress = (s, i) => { let j = i; while (j > 0 && i - j < 300 && !/[\s)]/.test(s[j - 1])) j--; return s.slice(j, i).includes('://'); };

/** What starts at this place in a line: its kind, where its words start and stop, and where the line goes on. `none` remembers what has no end. */
function startsHere(s, i, end, none) {
  const c = s[i], before = s[i - 1];
  if (c === '`') {
    if (none.code || isWord(before) || before === '`' || s[i + 1] === '`' || isGap(s[i + 1])) return null;
    const j = s.indexOf('`', i + 1); if (j < 0 || j >= end) { if (j < 0) none.code = true; return null; }
    return isGap(s[j - 1]) || isWord(s[j + 1]) || s[j + 1] === '`' ? null : { kind: 'code', from: i + 1, to: j, next: j + 1 };
  }
  if (c === '[') {
    if (before === '!') return null;
    LINK.lastIndex = i; const m = LINK.exec(s);
    return m && i + m[0].length <= end && m[1].trim() ? { kind: 'link', url: m[2], from: i + 1, to: i + 1 + m[1].length, next: i + m[0].length } : null;
  }
  if (c === '<') {
    const kind = s.startsWith('<i>', i) ? 'i' : s.startsWith('<u>', i) ? 'u' : null; if (!kind || none[kind]) return null;
    const j = s.indexOf(SIGN[kind][1], i + 3); if (j < 0) none[kind] = true;
    if (j < 0 || j + 4 > end || isGap(s[i + 3]) || isGap(s[j - 1]) || j === i + 3) return null;
    return { kind, from: i + 3, to: j, next: j + 4 };
  }
  const kind = PAIR[c];
  if (!kind || none[kind] || s[i + 1] !== c || before === c || isWord(before) || s[i + 2] === c || isGap(s[i + 2]) || inAddress(s, i)) return null;
  for (let j = i + 2; j < end - 1; j++) {
    if (s[j] === '`') { const code = startsHere(s, j, end, none); if (code) { j = code.next - 1; continue; } }
    if (s[j] !== c || s[j + 1] !== c) continue;
    if (isGap(s[j - 1]) || s[j + 2] === c || isWord(s[j + 2])) return null; // the first pair decides
    TINT.lastIndex = j + 2; const m = kind === 'mark' && TINT.exec(s);
    return m && j + 2 + m[0].length <= end ? { kind, tint: m[1], from: i + 2, to: j, next: j + 2 + m[0].length } : { kind, from: i + 2, to: j, next: j + 2 };
  }
  if (end === s.length) none[kind] = true;
  return null;
}
function readLine(s, at, out, end = s.length, i = 0, base = 0, none = {}) {
  let shut = false; // a mark just ended here
  while (i < end) {
    if (s[i] === SEAM && (shut || ('=*~`<['.includes(s[i + 1]) && i + 1 < end && startsHere(s, i + 1, end, none)))) { shut = false; i++; continue; }
    const h = '=*~`<['.includes(s[i]) ? startsHere(s, i, end, none) : null;
    if (!h) { shut = false; out.pos.push(base + i); at.text += s[i++]; continue; }
    const from = at.text.length;
    if (h.kind === 'code') for (let k = h.from; k < h.to; k++) { out.pos.push(base + k); at.text += s[k]; } else readLine(s, at, out, h.to, h.from, base, none);
    const more = h.url || h.tint; out.marks.push(more ? [from, at.text.length, h.kind, more] : [from, at.text.length, h.kind]);
    i = h.next; shut = true;
  }
}
const rank = (m) => ORDER.indexOf(m[2]);
const byPlace = (x, y) => x[0] - y[0] || y[1] - x[1] || rank(x) - rank(y);
/** Marks of one kind that touch, or have only a space between them, are one. Code, different links and different colours stay apart. */
function join(text, marks) {
  const out = [];
  for (const kind of ORDER) {
    const own = marks.filter((m) => m[2] === kind).sort(byPlace), done = [];
    for (const m of own) {
      const last = done[done.length - 1];
      if (last && m[0] < last[1] && m[3] !== last[3]) { if (m[1] > last[1]) done.push([last[1], m[1], kind, m[3]]); continue; }
      if (last && m[3] === last[3] && (m[0] < last[1] || (kind !== 'code' && /^[ \t]*$/.test(text.slice(last[1], m[0]))))) last[1] = Math.max(last[1], m[1]);
      else done.push([...m]);
    }
    out.push(...done);
  }
  return out.sort(byPlace);
}
function look(raw) {
  raw = String(raw || '');
  if (!ANY.test(raw)) return { text: raw, marks: [], pos: null };
  const at = { text: '' }, out = { marks: [], pos: [] }; let base = 0;
  for (const line of raw.split('\n')) {
    if (base) { at.text += '\n'; out.pos.push(base - 1); }
    if (ANY.test(line)) readLine(line, at, out, line.length, 0, base); else { at.text += line; for (let k = 0; k < line.length; k++) out.pos.push(base + k); }
    base += line.length + 1;
  }
  return { text: at.text, marks: join(at.text, out.marks), pos: out.pos };
}
/** The words without the signs, and how they are dressed: { text, marks: [[start, end, kind, url?]] }. */
const read = (raw) => { const { text, marks } = look(raw); return { text, marks }; };
const bare = (raw) => look(raw).text;
/** Where a position in the bare words is in the raw text. */
function toRaw(raw, at, end = false) {
  const { pos } = look(raw); if (!pos) return at;
  return end ? (at > 0 ? pos[at - 1] + 1 : 0) : at < pos.length ? pos[at] : String(raw).length;
}
/** The other way round: where a place in the raw text is in the bare words. */
function toBare(raw, at) { const { pos } = look(raw); if (!pos) return at; const n = pos.findIndex((p) => p >= at); return n < 0 ? pos.length : n; }

/** Marks that can be written down: exactly the letters that were picked (Himang, 2026-12-29), one line each, no spaces at the ends. */
function tidy(text, marks) {
  const out = [];
  for (const [from, to, kind, url] of marks) {
    let a = Math.max(0, from);
    for (const line of text.slice(a, Math.min(text.length, to)).split('\n')) {
      let s = a, e = a + line.length; a = e + 1;
      const own = { mark: '=', b: '*', s: '~', code: '`' }[kind], off = (c) => isGap(c) || c === own;
      while (s < e && off(text[s])) s++;
      while (e > s && off(text[e - 1])) e--;
      if (s === e) continue;
      out.push(url ? [s, e, kind, url] : [s, e, kind]);
    }
  }
  // What covers part of some code covers all of it: signs can't stand inside.
  for (const c of out) if (c[2] === 'code') for (const m of out) if (m[2] !== 'code' && m[0] < c[1] && m[1] > c[0]) { m[0] = Math.min(m[0], c[0]); m[1] = Math.max(m[1], c[1]); }
  return join(text, out);
}
/** The same marks, cut so that each lies wholly inside or outside every other. */
function nest(marks) {
  const out = [];
  for (const m of [...marks].sort((x, y) => rank(x) - rank(y))) {
    const cuts = new Set();
    for (const p of out) { if (p[0] < m[0] && m[0] < p[1] && p[1] < m[1]) cuts.add(p[1]); if (m[0] < p[0] && p[0] < m[1] && m[1] < p[1]) cuts.add(p[0]); }
    let a = m[0]; for (const z of [...cuts, m[1]].sort((x, y) => x - y)) { out.push([a, z, ...m.slice(2)]); a = z; }
  }
  return out.sort(byPlace);
}
/** For drawing: the words, and marks that never cross. */
const layers = (raw) => { const { text, marks } = look(raw); return { text, marks: nest(marks) }; };

function signed(line, marks) {
  const at = nest(marks).map((m) => { let [a, b] = m; while (a < b && isGap(line[a])) a++; while (b > a && isGap(line[b - 1])) b--; return [a, b, ...m.slice(2)]; }).filter(([a, b]) => b > a).sort(byPlace);
  let out = '';
  for (let i = 0; i <= line.length; i++) {
    const ends = at.filter((x) => x[1] === i).reverse(), starts = at.filter((x) => x[0] === i), here = [...ends, ...starts];
    for (const m of ends) out += m[2] === 'link' ? `](${m[3]})` : SIGN[m[2]][1] + (m[3] ? `{${m[3]}}` : '');
    if (here.some((m) => m[2] !== 'link' && m[2] !== 'i' && m[2] !== 'u') && ((ends.length && (starts.length || isWord(line[i]))) || (starts.length && isWord(line[i - 1])))) out += SEAM;
    for (const m of starts) out += m[2] === 'link' ? '[' : SIGN[m[2]][0];
    if (i < line.length) out += line[i];
  }
  return out;
}
const same = (x, y) => JSON.stringify(x) === JSON.stringify(y);
/** The words with the signs put back. Words that can't carry one are left as they are. */
function write(text, marks) {
  const all = tidy(text, marks); if (!all.length) return text;
  let base = 0;
  return text.split('\n').map((line) => {
    const from = base, mine = all.filter((m) => m[0] >= from && m[1] <= from + line.length).map((m) => [m[0] - from, m[1] - from, ...m.slice(2)]); base += line.length + 1;
    if (!mine.length) return line;
    const works = (ms) => { const s = signed(line, ms), r = look(s); return r.text === line && same(r.marks, join(line, ms)) ? s : null; };
    const whole = works(mine); if (whole !== null) return whole;
    let kept = [], best = line;
    for (const m of mine) { const s = works([...kept, m]); if (s !== null) { kept = [...kept, m]; best = s; } }
    return best;
  }).join('\n');
}

/** A part of the text, by positions in the bare words, dressed as it was. */
function cut(raw, from, to = Infinity) {
  const { text, marks } = look(raw);
  if (!marks.length) return text.slice(from, to);
  const z = Math.min(to, text.length);
  return write(text.slice(from, z), marks.map(([a, b, ...k]) => [Math.max(a, from) - from, Math.min(b, z) - from, ...k]).filter(([a, b]) => b > a));
}
/** The same text after someone typed: `next` is what the box says now. Marks keep to the words they were on, and signs typed out become marks. */
function retype(raw, next) {
  const { text, marks } = look(raw);
  if (text === next) return raw;
  if (!marks.length) return next;
  let a = 0; while (a < text.length && a < next.length && text[a] === next[a]) a++;
  let z = 0; while (z < text.length - a && z < next.length - a && text[text.length - 1 - z] === next[next.length - 1 - z]) z++;
  const end = text.length - z, by = next.length - text.length;
  // Typing at either end of a mark is outside it, typing in it is inside.
  const start = (p) => (p < a ? p : p >= end ? p + by : next.length - z), stop = (p) => (p <= a ? p : p < end ? a : p + by);
  // A dressed word that is written on stays one: letters typed right at its end or its start belong to it.
  const last = next.length - z, grow = ([s, e, ...k], [s0, e0]) => {
    if (!isWord(text[e0])) while (e >= a && e < last && isWord(next[e - 1]) && isWord(next[e])) e++;
    if (!isWord(text[s0 - 1])) while (s > a && s <= last && isWord(next[s]) && isWord(next[s - 1])) s--;
    return [s, e, ...k];
  };
  const kept = marks.map((m) => [[start(m[0]), stop(m[1]), ...m.slice(2)], m]).filter(([[s, e]]) => e > s).map(([m, old]) => grow(m, old)), typed = look(next);
  if (!typed.marks.length) return write(next, kept);
  const land = (p) => { const n = typed.pos.findIndex((x) => x >= p); return n < 0 ? typed.pos.length : n; };
  return write(typed.text, [...kept.map(([s, e, ...k]) => [land(s), land(e), ...k]), ...typed.marks]);
}
const without = (marks, parts, kind) => parts.reduce((ms, [a, b]) => ms.flatMap((m) => (m[2] !== kind || b <= m[0] || a >= m[1] ? [m] : [[m[0], a, ...m.slice(2)], [b, m[1], ...m.slice(2)]].filter(([x, y]) => y > x))), marks);
/**
 * Dresses a part, or undresses it when all of it is that already. A link with an address always sets it; without one it
 * goes. For a highlight `url` is its colour: '' is the one from Settings, and none given means any colour counts as on.
 */
function toggle(raw, from, to, kind = 'mark', url) {
  const { text, marks } = look(raw), want = tidy(text, [[from, to, kind]]);
  if (!want.length) return raw;
  if (kind === 'link') return write(text, [...without(marks, url ? want : marks.filter((m) => m[2] === 'link' && m[0] < to && m[1] > from), kind), ...(url ? [[from, to, kind, String(url).replace(/[()<>\s]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase().padStart(2, '0')}`)]] : [])]);
  const on = isOn(raw, from, to, kind, url), rest = on || kind === 'mark' ? without(marks, want, kind) : marks; // a new colour takes the place of the old one
  return write(text, on ? rest : [...rest, COLOURS.includes(url) ? [from, to, kind, url] : [from, to, kind]]);
}
/** A part made as long as the words it touches, for who wants whole words dressed (Settings, Notes). */
function words(raw, from, to) {
  const { text } = look(raw); let a = from, b = to;
  while (a < b && isGap(text[a])) a++; while (b > a && isGap(text[b - 1])) b--;
  if (a === b) return [from, to];
  if (isWord(text[a])) while (isWord(text[a - 1])) a--;
  if (isWord(text[b - 1])) while (isWord(text[b])) b++;
  return [a, b];
}
/** Whether every word in a part is dressed that way already. A highlight can be asked for in one colour ('' = the one from Settings). */
function isOn(raw, from, to, kind = 'mark', tint) {
  const { text, marks } = look(raw), want = tidy(text, [[from, to, kind]]);
  return want.length > 0 && want.every(([a, b]) => marks.some((m) => m[2] === kind && (tint === undefined || (m[3] || '') === tint) && m[0] <= a && m[1] >= b));
}
/** The address behind the words at a place, or null. */
const linkAt = (raw, from, to = from) => { const m = look(raw).marks.find((x) => x[2] === 'link' && x[0] <= from && x[1] >= to); return m ? m[3] : null; };
/** The words as they leave Pandora: without signs, and a link's address after its words. */
function plain(raw) {
  const { text, marks } = look(raw); let out = '', at = 0;
  for (const [a, b, kind, url] of marks) if (kind === 'link') { const w = text.slice(a, b), short = (u) => u.replace(/^(?:https?:\/\/(?:www\.)?|mailto:)/, '').replace(/\/$/, ''); out += text.slice(at, a) + (short(w) === short(url) ? url : `${w} (${url})`); at = b; }
  return out + text.slice(at);
}

module.exports = { read, bare, layers, toRaw, toBare, cut, retype, toggle, words, isOn, linkAt, plain };
