// Notes as 1.4 and before wrote them, and words somebody pastes as a new note, turned into the Markdown of today.
//
// 1.4 read a note's plain text with rules of its own: "•" for bullets, dashes as a list to tick, "## Words {large}" for a
// heading's size, "# words" as just words. This file reads with those rules and writes what it saw as Markdown, so a note
// looks the same after the move. Most notes come out as they were, to the letter.
const { isDeepStrictEqual } = require('util');
const { upgrade, bare, plain } = require('./marks');
const { parts, toBlocks, toText, noteTitle } = require('./notes');
const { FENCE, linkOf, colourCodes, lineColours, looksLikeCode, pictureOf } = parts;

const BOX = /^\s*[-*•]\s+\[([ xX])\](?:\s+|$)/;
const ITEM = /^\s*(?:[-*•]\s+(?:\[[ xX]\]\s*)?|\[[ xX]\]\s+|\d+[.)]\s+)/;
const isDone = (l) => /^\s*(?:[-*•]\s+)?\[[xX]\]/.test(l);
const DOT = /^\s*•[ \t]+(?!\[[ xX]\])(?=\S)/, NUM = /^\s*(\d{1,3})[.)][ \t]+(?=\S)/, QUOTE = /^>(?:[ \t]+(.*))?$/;
const DASH = /^\s*(?:[-*]\s+|•\s+\[[ xX]\]|\[[ xX]\]\s+)/;
const HEAD = /^##[ \t]+(?=\S)(.*?)(?:[ \t]+\{(large|medium|small)\})?[ \t]*$/;
/** Dashes without boxes also made a list to tick, when most of the note was one. */
function mostlyBullets(lines) {
  const l = lines.filter((x) => x.trim());
  if (l.length < 2) return false;
  const rest = DASH.test(l[0]) ? l : l.slice(1);
  return rest.length >= 2 && rest.filter((x) => DASH.test(x)).length >= Math.ceil(rest.length * 0.6);
}

/** The pieces 1.4 showed. kind: how the person had asked to see it ('plain', 'list', or nothing). */
function oldBlocks(text, kind) {
  const src = String(text || '').replace(/\r\n/g, '\n').replace(/\s+$/, '');
  if (!src.trim()) return [{ kind: 'text', text: '' }];
  const lines = src.split('\n'), marked = /^`{3}/m.test(src) || lines.some((l) => BOX.test(l) || pictureOf(l));
  if (kind !== 'plain') {
    if (linkOf(src)) return [{ kind: 'link', text: src.trim() }];
    const cols = colourCodes(src);
    if (cols) return [{ kind: 'colour', cols }];
    if (kind !== 'list' && !marked && looksLikeCode(src)) return [{ kind: 'code', text: src, lang: '' }];
  } else if (!marked) return [{ kind: 'text', text: src }];
  const bullets = kind === 'list' || (kind !== 'plain' && mostlyBullets(lines));
  const everyLine = kind === 'list' && !lines.some((l) => ITEM.test(l)); // chosen as a list by hand: every line is an item

  const out = []; let buf = [], gap = false;
  const flush = () => { const t = buf.join('\n').replace(/^(?:[ \t]*\n)+|\s+$/g, ''); if (t.trim()) out.push({ kind: 'text', text: t }); buf = []; };
  const into = (k, make) => { const b = out[out.length - 1]; if (!buf.length && b && b.kind === k && !gap) return b; flush(); out.push({ kind: k, ...make }); return out[out.length - 1]; };
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i], f = FENCE.exec(l);
    if (f) {
      let j = i + 1; while (j < lines.length && lines[j].trimEnd() !== f[1]) j++;
      if (j < lines.length) { flush(); out.push({ kind: 'code', lang: f[2], text: lines.slice(i + 1, j).join('\n') }); i = j; gap = false; continue; }
    }
    const pic = pictureOf(l), head = kind !== 'plain' && !everyLine && HEAD.exec(l);
    if (pic || head) { flush(); out.push(pic || { kind: 'head', text: head[1], ...(head[2] && head[2] !== 'medium' && { size: head[2] }) }); gap = false; continue; }
    if (kind !== 'plain' && kind !== 'list') {
      const dot = DOT.test(l), num = !dot && NUM.exec(l), last = !buf.length && out[out.length - 1], quote = QUOTE.exec(l);
      if (dot) { into('dots', { items: [] }).items.push({ t: l.replace(DOT, '').trim(), done: false }); gap = false; continue; }
      if (num && (+num[1] === 1 || (last && last.kind === 'nums' && +num[1] === last.items.length + 1))) {
        const item = { t: l.replace(NUM, '').trim(), done: false };
        if (+num[1] === 1) { flush(); out.push({ kind: 'nums', items: [item] }); } else last.items.push(item);
        gap = false; continue;
      }
      if (quote) { const b = into('quote', { text: null }); b.text = b.text === null ? quote[1] || '' : `${b.text}\n${quote[1] || ''}`; gap = false; continue; }
    }
    const cols = kind === 'plain' ? null : lineColours(l);
    if (everyLine ? l.trim() : (BOX.test(l) || (bullets && ITEM.test(l) && (kind === 'list' || !NUM.test(l))))) into('list', { items: [] }).items.push({ t: l.replace(ITEM, '').trim(), done: isDone(l) });
    else if (cols && !(cols.length === 1 && /^#\d{3,4}$/.test(cols[0]))) into('colour', { cols: [] }).cols.push(...cols);
    else if (l.trim() || buf.length) buf.push(l);
    gap = !l.trim();
  }
  flush();
  return out.length ? out : [{ kind: 'text', text: '' }];
}

/** An old note as Markdown. */
function toMarkdown(text, kind) {
  const src = String(text || '').replace(/\r\n/g, '\n');
  const up = (t) => upgrade(t), blocks = oldBlocks(src, kind).map((b) => (b.items ? { ...b, items: b.items.map((i) => ({ ...i, t: up(i.t) })) } : ['text', 'quote', 'head'].includes(b.kind) ? { ...b, text: up(b.text) } : b));
  return isDeepStrictEqual(toBlocks(src), blocks) ? src : toText(blocks);
}

/** The title 1.4 gave a note nobody had named: when that is what it has, it may follow the words again. */
function oldTitle(body) {
  const lines = String(body || '').split('\n').filter((l) => l.trim() && !FENCE.test(l)), words = lines.filter((l) => !pictureOf(l));
  return bare((words[0] || (lines.length ? 'Picture' : 'Note')).replace(BOX, '').replace(DOT, '').replace(HEAD, '$1').replace(QUOTE, (_, w) => w || '')).trim() || 'Note';
}
function wasAuto(title, body) {
  const t = String(title || '').trim(), cut = t.replace(/…$/, ''); if (!cut) return true;
  const first = (String(body || '').split('\n').find((l) => l.trim()) || '').trim();
  return [oldTitle(body), plain(oldTitle(body)), first].some((x) => x === t || (t.endsWith('…') && x.startsWith(cut)));
}

/** A note of a save, as the app has it, brought to Markdown. Others, and ones that are, come back as they were. */
function modern(item) {
  if (item.kind !== 'note' || item.md) return item;
  const text = toMarkdown(item.text, item.noteKind), title = text !== item.text && wasAuto(item.title, item.text) ? noteTitle(text) : item.title;
  const { noteKind, ...rest } = item; // eslint-disable-line no-unused-vars
  return { ...rest, text, title, md: true };
}

module.exports = { oldBlocks, toMarkdown, modern };
