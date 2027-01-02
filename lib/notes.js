// A note is one Markdown text, and that text is the real note. This file turns it into the pieces the note page shows
// (text, lists, code, colours, a link, saves, hidden words) and back:
//
//   heading     "# ", "## " or "### " before the words: large, medium, small
//   list        "- thing" lines, and numbers: "1. thing". Two spaces more in front: one level deeper
//   checklist   "- [ ] thing" / "- [x] thing" lines
//   code        between ``` lines, the first one naming the language
//   colours     a line with nothing but colour codes
//   quote       "> words" lines
//   a picture   "![name|800x600](images/notes/file.png)" alone on a line; the file is in the library folder
//   a save      "![[sav_…]]" alone on a line; [[sav_…]] in the words is a source chip (marks.js)
//   highlights  ==words==, **bold**, links and the like in text, lists, quotes and headings (marks.js)
//   everything else is text, kept as written. Words that only look like one of these have a backslash: "\# not a heading"
//
// A note that is only opened is never rewritten; text is put back together (toText) only after someone changes it.
// Notes from 1.4 and before, and words pasted as a new note, come in through toMarkdown (oldnotes.js).
// Used by main (titles, AI apps), the windows and the tests.
const { findSecrets } = require('./sensitive');
const { bare, plain, isSave, nameOf, read } = require('./marks');

// ---------- colours ----------
const clamp = (n, a = 0, b = 255) => Math.min(b, Math.max(a, n));
const COLOUR = /#[0-9a-f]{8}\b|#[0-9a-f]{6}\b|#[0-9a-f]{3,4}\b|(?:rgba?|hsla?|oklch)\([^()\n]*\)/gi;
const alphaOf = (s) => (s ? clamp(s.endsWith('%') ? parseFloat(s) / 100 : +s, 0, 1) : 1);

/** One colour code as [r, g, b, alpha], or null. */
function parseColour(raw) {
  const s = String(raw || '').trim();
  let m = /^#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.exec(s);
  if (m) {
    let h = m[1]; if (h.length <= 4) h = h.split('').map((c) => c + c).join('');
    return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16), h.length === 8 ? parseInt(h.slice(6, 8), 16) / 255 : 1];
  }
  m = /^rgba?\(\s*(\d{1,3})[\s,]+(\d{1,3})[\s,]+(\d{1,3})(?:[\s,/]+([\d.]+%?))?\s*\)$/i.exec(s);
  if (m) return [clamp(+m[1]), clamp(+m[2]), clamp(+m[3]), alphaOf(m[4])];
  m = /^hsla?\(\s*([\d.]+)(?:deg)?[\s,]+([\d.]+)%[\s,]+([\d.]+)%(?:[\s,/]+([\d.]+%?))?\s*\)$/i.exec(s);
  if (m) {
    const h = ((+m[1] % 360) + 360) % 360, sat = clamp(+m[2], 0, 100) / 100, l = clamp(+m[3], 0, 100) / 100;
    const k = (n) => (n + h / 30) % 12, a = sat * Math.min(l, 1 - l);
    const f = (n) => Math.round(255 * (l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)))));
    return [f(0), f(8), f(4), alphaOf(m[4])];
  }
  m = /^oklch\(\s*([\d.]+)(%?)[\s,]+([\d.]+)(%?)[\s,]+(-?[\d.]+)(?:deg)?(?:[\s,/]+([\d.]+%?))?\s*\)$/i.exec(s);
  if (m) {
    const L = clamp(m[2] ? +m[1] / 100 : +m[1], 0, 1), C = m[4] ? (+m[3] / 100) * 0.4 : +m[3], H = (+m[5] * Math.PI) / 180;
    const a = C * Math.cos(H), b = C * Math.sin(H);
    const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3, mm = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3, ss = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
    const g = (c) => Math.round(clamp(255 * (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055)));
    return [g(4.0767416621 * l - 3.3077115913 * mm + 0.2309699292 * ss), g(-1.2684380046 * l + 2.6097574011 * mm - 0.3413193965 * ss), g(-0.0041960863 * l - 0.7034186147 * mm + 1.707614701 * ss), alphaOf(m[6])];
  }
  m = /^(\d{1,3})\s+(\d{1,3})\s+(\d{1,3})$/.exec(s); // "119 53 255"
  if (m && +m[1] < 256 && +m[2] < 256 && +m[3] < 256) return [+m[1], +m[2], +m[3], 1];
  return null;
}
/** The codes on a line that holds nothing but colour codes, else null. */
function lineColours(line) {
  const toks = line.match(COLOUR);
  if (!toks || line.replace(COLOUR, '').replace(/[\s,;]+/g, '')) return null;
  return toks.every(parseColour) ? toks : null;
}
/** Every colour code in a note that is nothing but colour codes, else null. */
function colourCodes(text) {
  const t = String(text || '').trim();
  if (!t || t.length > 2000) return null;
  const out = [];
  for (const line of t.split('\n')) {
    const l = line.trim();
    if (!l) continue;
    if (parseColour(l)) { out.push(l); continue; }
    const toks = lineColours(l);
    if (!toks) return null;
    out.push(...toks);
  }
  return out.length ? out : null;
}

// ---------- links ----------
const URL_RE = /^(?:https?:\/\/|www\.)\S+$/i;
function linkOf(text) {
  const t = String(text || '').trim();
  return URL_RE.test(t) ? (/^www\./i.test(t) ? `https://${t}` : t) : null;
}

// ---------- lists ----------
const DASH = /^([ \t]*)[-*+][ \t]+(?=\S)(.*)$/, TICK = /^\[([ xX])\](?:[ \t]+|$)/, NUM = /^([ \t]*)(\d{1,3})[.)][ \t]+(?=\S)(.*)$/, QUOTE = /^>[ \t]?(.*)$/;
const DEEP = 4; // how far a list goes in
/** The pieces that are made of items. */
const isRows = (kind) => kind === 'list' || kind === 'dots' || kind === 'nums';
/** A line as an item: { kind, t, done, wide (how far it stands in), n }, or null. */
function itemOn(line) {
  let m = DASH.exec(line); const wide = (s) => s.replace(/\t/g, '    ').length;
  if (m) { const b = TICK.exec(m[2]); return b ? { kind: 'list', t: m[2].slice(b[0].length).trim(), done: b[1] !== ' ', wide: wide(m[1]) } : { kind: 'dots', t: m[2].trim(), done: false, wide: wide(m[1]) }; }
  m = NUM.exec(line); return m ? { kind: 'nums', t: m[3].trim(), done: false, wide: wide(m[1]), n: +m[2] } : null;
}

// ---------- code ----------
const FENCE = /^(`{3,})[ \t]*([\w+#.-]*)[ \t]*$/;
const LANGS = [['js', 'JavaScript'], ['css', 'CSS'], ['html', 'HTML'], ['py', 'Python'], ['txt', 'Plain text']];
const ALIAS = { javascript: 'js', jsx: 'js', ts: 'js', tsx: 'js', typescript: 'js', json: 'js', scss: 'css', less: 'css', svg: 'html', xml: 'html', vue: 'html', python: 'py', text: 'txt', plain: 'txt' };
/** Which of the five languages to colour as: the one named, else worked out from the code. */
function langOf(text, named) {
  const n = String(named || '').toLowerCase();
  if (LANGS.some((l) => l[0] === n)) return n;
  if (ALIAS[n]) return ALIAS[n];
  if (n) return 'txt';
  const t = String(text || '');
  if (/^\s*<(!|[a-z])/i.test(t)) return 'html';
  if (/^\s*(def |from \w+ import|import \w+$|class \w+.*:$|print\(|elif )/m.test(t) && !/[;{]\s*$/m.test(t)) return 'py';
  if (/(^|\n)\s*(@[\w-]+|[.#:*]?[\w-][^\n{};=]*)\s*\{/.test(t) && /[\w-]+\s*:\s*[^;{}]+[;}]/.test(t) && !/\b(const|let|function|return)\b|=>/.test(t)) return 'css';
  return /[;{}()=]/.test(t) ? 'js' : 'txt';
}
/** Text that is clearly code, though nobody marked it (a snippet pasted as a note). Careful on purpose: prose must never match. */
function looksLikeCode(text) {
  const lines = String(text || '').replace(/(==)\{(?:yellow|orange|pink|green|blue)\}|(^##[ \t].*[ \t])\{(?:large|medium|small)\}/gm, '$1$2').split('\n').filter((l) => l.trim()); // a colour or a size is no brace of code
  if (lines.length < 2) return false;
  const hard = lines.filter((l) => /[;{}]\s*$|^\s*[})\]]|=>|^\s*<\/?[a-z][^>]*>|^\s*(?:\/\/|\/\*|\*\/)/i.test(l)
    || /^\s*(?:import\s.+\sfrom\s|from\s\w+\simport\s|export\s|const\s\w|let\s\w+\s*=|var\s\w+\s*=|function\s*\w*\(|def\s\w+\(|class\s\w+.*[:{]\s*$|return\b.*[;(]|elif\s.*:\s*$)/.test(l)).length;
  return hard >= 2 && hard / lines.length >= 0.5;
}

// ---------- headings, pictures and saves ----------
const HEAD = /^(#{1,6})[ \t]+(?=\S)(.*?)[ \t]*$/, SIZES = { 1: 'large', 2: undefined }, HASHES = { large: '#', small: '###' };
const headOf = (line) => { const m = HEAD.exec(line), size = m && (m[1].length in SIZES ? SIZES[m[1].length] : 'small'); return m && { kind: 'head', text: m[2], ...(size && { size }) }; };
const EMBED = /^[ \t]*!\[\[([\w-]{1,64})\]\][ \t]*$/;
const embedOf = (line) => { const m = EMBED.exec(line); return m && isSave(m[1]) ? { kind: 'save', id: m[1] } : null; };
const PICTURE = /^[ \t]*!\[([^\]\n]*?)(?:\|(\d{1,5})x(\d{1,5}))?\]\(images\/notes\/([\w-]{1,80}\.(?:png|jpe?g|gif|webp|bmp|avif))\)[ \t]*$/i;
function pictureOf(line) {
  const m = PICTURE.exec(line);
  return m && { kind: 'image', file: m[4], alt: m[1], w: +m[2] || 0, h: +m[3] || 0 };
}
/** The files of the pictures in a note. */
const picturesIn = (text) => (String(text || '').includes('](images/notes/') ? [...new Set(String(text).split('\n').map(pictureOf).filter(Boolean).map((p) => p.file))] : []);

/** Every line outside code, with the code left as it is: f(line) gives what to put there, null to leave it out. */
function eachLine(text, f) {
  const lines = String(text || '').split('\n'), out = [];
  for (let i = 0; i < lines.length; i++) {
    const m = FENCE.exec(lines[i]); let j = -1;
    if (m) { j = i + 1; while (j < lines.length && lines[j].trimEnd() !== m[1]) j++; }
    if (m && j < lines.length) { out.push(...lines.slice(i, j + 1)); i = j; continue; }
    const l = f(lines[i]); if (l !== null) out.push(l);
  }
  return out.join('\n');
}
/** The saves a note shows or cites, each once, in the order they come. */
function savesIn(text) {
  const out = new Set(); if (!String(text || '').includes('[[')) return [];
  eachLine(text, (l) => { const e = embedOf(l); if (e) out.add(e.id); else if (l.includes('[[')) read(l).marks.forEach((m) => { if (m[2] === 'save') out.add(m[3]); }); return null; });
  return [...out];
}
/** A note as words only, to read, search and copy: without picture lines and the signs that dress its words. Code is left alone. */
function plainWords(text) {
  const src = String(text || '');
  if (!/[=*_~`<\\]|\]\(|\[\[|^#|^>/m.test(src)) return src;
  let cut = false, last = '';
  return eachLine(src, (l) => {
    if (pictureOf(l)) { cut = true; return null; }
    if (cut && !l.trim() && !last.trim()) return null; // one gap, not two, where a picture was
    cut = false; last = l;
    const e = embedOf(l), h = headOf(l); if (e) return nameOf(e.id);
    return plain(h ? h.text : l.replace(QUOTE, '$1'));
  }).trim();
}

// ---------- text to pieces ----------
/**
 * The pieces of a note. hide: the note is masked, so lines with a secret become a hidden piece. With nothing recognised
 * in it, all of it is hidden: the person masked it because they know something the check doesn't. It can also say more:
 * { whole } hides all of it, { bare } holds the ids of the private things that were left readable (lib/sensitive.js).
 */
function toBlocks(text, { hide = false } = {}) {
  const src = String(text || '').replace(/\r\n/g, '\n').replace(/\s+$/, '');
  if (!src.trim()) return [{ kind: 'text', text: '' }];
  const lines = src.split('\n');
  const secret = new Array(lines.length).fill(-1); // which secret a line belongs to
  if (hide) {
    const starts = []; let at = 0;
    for (const l of lines) { starts.push(at); at += l.length + 1; }
    const all = hide.whole ? [] : findSecrets(src), bare = hide.bare?.length ? new Set(findSecrets(src, hide).map((s) => s.start)) : null;
    all.filter((s) => !bare || bare.has(s.start)).forEach((s, n) => lines.forEach((l, i) => { if (starts[i] < s.end && starts[i] + l.length > s.start && secret[i] < 0) secret[i] = n; }));
    if (!all.length) lines.forEach((l, i) => { if (l.trim()) secret[i] = i; });
  }
  if (!secret.some((n) => n >= 0)) {
    if (linkOf(src)) return [{ kind: 'link', text: src.trim() }];
    const cols = colourCodes(src);
    if (cols) return [{ kind: 'colour', cols }];
  }

  const out = []; let buf = [], gap = false, deep = []; // deep: how far in each level of the list stands
  const flush = () => { const t = buf.join('\n').replace(/^(?:[ \t]*\n)+|\s+$/g, ''); if (t.trim()) out.push({ kind: 'text', text: t }); buf = []; };
  const into = (k, make) => { const b = out[out.length - 1]; if (!buf.length && b && b.kind === k && !gap) return b; flush(); out.push({ kind: k, ...make }); return out[out.length - 1]; };
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i], f = FENCE.exec(l);
    if (f) {
      let j = i + 1; while (j < lines.length && lines[j].trimEnd() !== f[1]) j++;
      if (j < lines.length) {
        flush(); deep = [];
        if (secret.slice(i, j + 1).some((n) => n >= 0)) out.push({ kind: 'secret', lines: [lines.slice(i, j + 1).join('\n')] });
        else out.push({ kind: 'code', lang: f[2], text: lines.slice(i + 1, j).join('\n') });
        i = j; gap = false; continue;
      }
    }
    if (secret[i] >= 0) {
      let j = i; while (j + 1 < lines.length && secret[j + 1] === secret[i]) j++; // a key that runs over several lines stays whole
      into('secret', { lines: [] }).lines.push(lines.slice(i, j + 1).join('\n'));
      i = j; gap = false; continue;
    }
    const one = pictureOf(l) || embedOf(l) || headOf(l), row = !one && itemOn(l);
    if (l.trim() && !row) deep = [];
    if (one) { flush(); out.push(one); gap = false; continue; }
    if (row) {
      while (deep.length && deep[deep.length - 1] > row.wide) deep.pop();
      if (!deep.length || deep[deep.length - 1] < row.wide) deep.push(row.wide);
      const level = Math.min(DEEP, deep.length - 1), item = { t: row.t, done: row.done, ...(level && { in: level }) };
      into(row.kind, { items: [], ...(row.kind === 'nums' && row.n !== 1 && { from: row.n }) }).items.push(item);
      gap = false; continue;
    }
    const quote = QUOTE.exec(l);
    if (quote) { const b = into('quote', { text: null }); b.text = b.text === null ? quote[1] : `${b.text}\n${quote[1]}`; gap = false; continue; }
    const cols = lineColours(l);
    // "#123" alone on a line is more likely an issue number than a colour
    if (cols && !(cols.length === 1 && /^#\d{3,4}$/.test(cols[0]))) into('colour', { cols: [] }).cols.push(...cols);
    else if (l.trim() || buf.length) buf.push(l);
    gap = !l.trim();
  }
  flush();
  return out.length ? out : [{ kind: 'text', text: '' }];
}

// ---------- pieces to text ----------
const isFull = (b) => (isRows(b.kind) ? b.items.some((i) => i.t.trim()) : b.kind === 'colour' ? b.cols.length > 0 : b.kind === 'secret' ? b.lines.length > 0 : b.kind === 'image' ? !!b.file : b.kind === 'save' ? !!b.id : !!b.text.trim());
/** A line of text that would be read as something else gets a backslash, so that it stays text. */
function asText(l) {
  if (HEAD.test(l) || QUOTE.test(l) || FENCE.test(l)) return `\\${l}`;
  if (pictureOf(l) || embedOf(l)) return l.replace('![', '!\\[');
  if (DASH.test(l)) return l.replace(/[-*+]/, '\\$&');
  if (NUM.test(l)) return l.replace(/[.)]/, '\\$&');
  return lineColours(l) ? l.replace(/#|\(/, '\\$&') : l;
}
function blockText(b, alone = false) {
  if (isRows(b.kind)) {
    const at = []; // the numbers inside an item start at 1 again
    return b.items.filter((i) => i.t.trim()).map((i) => {
      const deep = i.in || 0; at.length = deep + 1; at[deep] = (at[deep] ?? (deep ? 0 : (b.from ?? 1) - 1)) + 1;
      const t = i.t.trim(), lead = (b.kind === 'nums' ? '   ' : '  ').repeat(i.in || 0);
      return lead + (b.kind === 'list' ? `- [${i.done ? 'x' : ' '}] ${t}` : b.kind === 'nums' ? `${at[deep]}. ${t}` : `- ${TICK.test(t) ? '\\' : ''}${t}`);
    }).join('\n');
  }
  if (b.kind === 'quote') return b.text.trim().split('\n').map((l) => `> ${l}`.trimEnd()).join('\n');
  if (b.kind === 'colour') {
    const bare = (c) => /^\d/.test(c.trim());
    if (alone) return b.cols.join(b.cols.some(bare) ? '\n' : ' ');
    return b.cols.map((c) => (bare(c) ? `rgb(${c.trim().split(/\s+/).join(', ')})` : c)).join(' ');
  }
  if (b.kind === 'secret') return b.lines.join('\n');
  if (b.kind === 'save') return `![[${b.id}]]`;
  if (b.kind === 'image') return `![${String(b.alt || '').replace(/[[\]|()\s]+/g, ' ').trim().slice(0, 80)}${b.w && b.h ? `|${b.w}x${b.h}` : ''}](images/notes/${b.file})`;
  if (b.kind === 'head') return `${HASHES[b.size] || '##'} ${b.text.replace(/\s+/g, ' ').trim()}`;
  if (b.kind === 'code') {
    const t = b.text, run = Math.max(2, ...(t.match(/^`{3,}/gm) || []).map((x) => x.length)), f = '`'.repeat(run + 1);
    return `${f}${b.lang || langOf(t)}\n${t}\n${f}`;
  }
  const t = b.text.replace(/\s+$/, '');
  return b.kind === 'text' ? t.split('\n').map(asText).join('\n') : t;
}
function toText(blocks) {
  const f = blocks.filter(isFull);
  return f.map((b) => blockText(b, f.length === 1)).join('\n\n');
}
/** What to put on the clipboard: code without its ``` lines when the note is only code. */
function copyText(text) {
  const b = toBlocks(text);
  return b.length === 1 && b[0].kind === 'code' ? b[0].text : plainWords(text);
}

// ---------- what a note holds ----------
function kindsOf(blocks) {
  const f = blocks.filter(isFull), ks = [...new Set(f.map((b) => (['text', 'head', 'quote', 'dots', 'nums'].includes(b.kind) ? 'plain' : b.kind === 'secret' ? 'masked' : b.kind)))];
  const label = !ks.length ? 'plain' : ks.length === 1 && (ks[0] === 'plain' || f.length === 1) ? ks[0] : 'mixed';
  const items = f.flatMap((b) => (b.kind === 'list' ? b.items.filter((i) => i.t.trim()) : []));
  return { label, has: ks, done: items.filter((i) => i.done).length, items: items.length };
}
/** Each hidden line as what it is ("Password") and the words to keep hidden. */
function secretRows(line, hide) {
  line = plain(line);
  const hits = hide?.whole ? [] : findSecrets(line, hide);
  if (!hits.length) return [{ label: 'Hidden', value: line }];
  const tidy = (s) => s.replace(/^\s*(?:`{3,}\S*\s*)?(?:[-*•]\s+)?(?:\[[ xX]\]\s*)?/, '').replace(/[\s:=>→"'–—-]+$/, '').trim();
  return hits.map((h, n) => {
    const before = tidy(line.slice(n ? hits[n - 1].end : 0, h.start)), after = n === hits.length - 1 ? line.slice(h.end).replace(/`{3,}\s*$/, '').replace(/^["']/, '').trim() : '';
    return { label: [before, after && `… ${after}`].filter(Boolean).join(' ') || 'Hidden', value: line.slice(h.start, h.end) };
  });
}

/** A note's title when nobody wrote one: its first line, cut at a word near 80 characters. */
function noteTitle(body) {
  const lines = String(body || '').split('\n').filter((l) => l.trim() && !FENCE.test(l)), words = lines.find((l) => !pictureOf(l) && !embedOf(l)) || '';
  const e = !words && lines.map(embedOf).find(Boolean), row = itemOn(words);
  const line = (e ? nameOf(e.id) : bare(row ? row.t : headOf(words)?.text ?? (words || (lines.length ? 'Picture' : 'Note')).replace(QUOTE, '$1'))).trim() || 'Note';
  return cutTitle(line);
}
function cutTitle(line) {
  if (line.length <= 80) return line;
  const cut = line.slice(0, 80), sp = cut.lastIndexOf(' ');
  return `${(sp > 40 ? cut.slice(0, sp) : cut).trim()}…`;
}
/** Whether a title only repeats how the note starts, so there is no need to show it twice. */
function isAutoTitle(title, body) {
  const t = String(title || '').trim().replace(/…$/, '');
  if (!t) return true;
  if (noteTitle(body).replace(/…$/, '') === t) return true;
  const raw = (String(body || '').split('\n').find((l) => l.trim()) || '').trim();
  return raw === t || (/…$/.test(String(title).trim()) && raw.startsWith(t));
}

// What oldnotes.js shares with this file.
const parts = { FENCE, TICK, linkOf, colourCodes, lineColours, looksLikeCode, pictureOf };

module.exports = { parts, eachLine, headOf, itemOn, embedOf, savesIn, cutTitle, parseColour, colourCodes, lineColours, linkOf, LANGS, langOf, looksLikeCode, toBlocks, toText, blockText, isFull, isRows, copyText, kindsOf, secretRows, noteTitle, isAutoTitle, picturesIn, plainWords };
