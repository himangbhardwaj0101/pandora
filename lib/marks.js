// Highlighted words. A note stays plain text, so a highlight is two equals
// signs on each side, ==like this==, the way other note apps write it. Nobody
// sees the signs in Pandora: `bare` is the words without them, and the note
// page works in positions of the bare words.
//
// Careful on purpose, because older notes were written without this in mind:
// the signs only count around words on one line, never inside code such as
// "a == b" or "a==b".
const MARK = /(?<![\w=])==(?=[^\s=])((?:(?!==)[^\n])*?[^\s=])==(?![\w=])/g;

/** The words without the signs, and which parts of them are highlighted: { text, marks: [[start, end]] }. */
function read(raw) {
  raw = String(raw || '');
  if (!raw.includes('==')) return { text: raw, marks: [] };
  let text = '', at = 0; const marks = [];
  for (const m of raw.matchAll(MARK)) {
    text += raw.slice(at, m.index);
    marks.push([text.length, text.length + m[1].length]);
    text += m[1]; at = m.index + m[0].length;
  }
  return { text: text + raw.slice(at), marks };
}
const bare = (raw) => read(raw).text;
/** Where a position in the bare words is in the raw text. */
function toRaw(raw, pos, end = false) {
  let add = 0;
  for (const [a, b] of read(raw).marks) {
    if (end ? pos > a : pos >= a) add += 2;
    if (end ? pos > b : pos >= b) add += 2;
  }
  return pos + add;
}

/** Highlights that can be written down: whole words, one line each, no spaces at the ends, none touching. */
function tidy(text, marks) {
  const word = (c) => !!c && /\w/.test(c), out = [];
  for (const [from, to] of marks) {
    let a = Math.max(0, from);
    for (const line of text.slice(a, Math.min(text.length, to)).split('\n')) {
      let s = a, e = a + line.length; a = e + 1;
      while (s < e && /[\s=]/.test(text[s])) s++;
      while (e > s && /[\s=]/.test(text[e - 1])) e--;
      if (s === e) continue;
      while (word(text[s - 1])) s--;
      while (word(text[e])) e++;
      if (text[s - 1] === '=' || text[e] === '=' || text.slice(s, e).includes('==')) continue;
      out.push([s, e]);
    }
  }
  out.sort((x, y) => x[0] - y[0]);
  const one = [];
  for (const m of out) { const last = one[one.length - 1]; if (last && m[0] <= last[1]) last[1] = Math.max(last[1], m[1]); else one.push([...m]); }
  return one;
}
/** The words with the signs put back. */
function write(text, marks) {
  let out = '', at = 0;
  for (const [a, b] of tidy(text, marks)) { out += `${text.slice(at, a)}==${text.slice(a, b)}==`; at = b; }
  out += text.slice(at);
  return read(out).text === text ? out : text; // words that can't carry it are left as they are
}

/** A part of the text, by positions in the bare words, with the highlights that fall in it. */
function cut(raw, from, to = Infinity) {
  const { text, marks } = read(raw);
  if (!marks.length) return text.slice(from, to);
  const z = Math.min(to, text.length);
  return write(text.slice(from, z), marks.map(([a, b]) => [Math.max(a, from) - from, Math.min(b, z) - from]).filter(([a, b]) => b > a));
}
/** The same text after someone typed: `next` is what the box says now. Highlights keep to the words they were on. */
function retype(raw, next) {
  const { text, marks } = read(raw);
  if (!marks.length || text === next) return text === next ? raw : next;
  let a = 0; while (a < text.length && a < next.length && text[a] === next[a]) a++;
  let z = 0; while (z < text.length - a && z < next.length - a && text[text.length - 1 - z] === next[next.length - 1 - z]) z++;
  const end = text.length - z, by = next.length - text.length;
  // Typing at either end of a highlight is outside it, typing in it is inside.
  const start = (p) => (p < a ? p : p >= end ? p + by : next.length - z), stop = (p) => (p <= a ? p : p < end ? a : p + by);
  return write(next, marks.map(([s, e]) => [start(s), stop(e)]).filter(([s, e]) => e > s));
}
/** Highlights a part, or takes the highlight off when all of it has one. */
function toggle(raw, from, to) {
  const { text, marks } = read(raw), want = tidy(text, [[from, to]]);
  if (!want.length) return raw;
  if (!isOn(raw, from, to)) return write(text, [...marks, [from, to]]);
  return write(text, tidy(text, [[from, to]]).reduce((ms, [a, b]) => ms.flatMap(([s, e]) => (b <= s || a >= e ? [[s, e]] : [[s, a], [b, e]].filter(([x, y]) => y > x))), marks));
}
/** Whether every word in a part is highlighted already. */
function isOn(raw, from, to) {
  const { text, marks } = read(raw), want = tidy(text, [[from, to]]);
  return want.length > 0 && want.every(([a, b]) => marks.some(([s, e]) => s <= a && e >= b));
}

module.exports = { read, bare, toRaw, cut, retype, toggle, isOn };
