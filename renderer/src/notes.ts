// Notes, for the windows: the shared rules in lib/notes.js with types, plus
// what only the screens need (colour formats, code colours, a small cache).
// @ts-expect-error plain CommonJS file, bundled by Vite (see commonjsOptions in vite.config.mts)
import N from '../../lib/notes.js';
// @ts-expect-error the same, for bold, highlights and links
import M from '../../lib/marks.js';
import { saveOf, titleAt, type Item } from './api';
import { shown } from './secrets';

/** in: how far it sits inside the items above it */
export type ListItem = { t: string; done: boolean; in?: number };
export type Block =
  | { kind: 'text'; text: string } | { kind: 'link'; text: string } | { kind: 'code'; text: string; lang: string }
  | { kind: 'list'; items: ListItem[] } | { kind: 'dots'; items: ListItem[] } | { kind: 'nums'; items: ListItem[]; /** the first number, when it isn't 1 */ from?: number } | { kind: 'quote'; text: string } | { kind: 'colour'; cols: string[] } | { kind: 'secret'; lines: string[] }
  | { kind: 'head'; text: string; /** none: medium */ size?: 'large' | 'small' } | { kind: 'image'; file: string; alt: string; w: number; h: number }
  | { kind: 'save'; id: string };
export type BlockKind = Block['kind'];
export type NoteHas = 'plain' | 'list' | 'code' | 'colour' | 'link' | 'image' | 'save' | 'masked';
export type NoteSum = { label: NoteHas | 'mixed'; has: NoteHas[]; done: number; items: number };
export type Rgba = [number, number, number, number];

/** What a masked note hides: true = what looks private, `bare` = except these, `whole` = all of it. */
export type Hide = { bare?: string[]; whole?: boolean };
export const hideOf = (it: Pick<Item, 'masked' | 'bare' | 'whole'> | null | undefined): false | Hide => !!it?.masked && { bare: it.bare, whole: it.whole };
export const toBlocks: (text: string, o?: { hide?: boolean | Hide }) => Block[] = N.toBlocks;
export const toText: (blocks: Block[]) => string = N.toText;
export const blockText: (b: Block, alone?: boolean) => string = N.blockText;
export const isFull: (b: Block) => boolean = N.isFull;
export const kindsOf: (blocks: Block[]) => NoteSum = N.kindsOf;
export const secretRows: (line: string, hide?: boolean | Hide) => { label: string; value: string }[] = N.secretRows;
export const parseColour: (s: string) => Rgba | null = N.parseColour;
export const lineColours: (s: string) => string[] | null = N.lineColours;
export const isRows = (kind: string): kind is 'list' | 'dots' | 'nums' => N.isRows(kind);
// Text, items, quotes and subheadings carry their dressing (bold, a highlight, a link…) as signs. `bare` is what a person
// reads; positions are in those words.
export type Dress = 'mark' | 'b' | 'i' | 'u' | 's' | 'code' | 'link' | 'save';
export type Mark = [start: number, end: number, kind: Dress, /** a link's address, or a highlight's own colour */ url?: string];
export type Tint = 'yellow' | 'orange' | 'pink' | 'green' | 'blue';
/** The colours a highlight can have, apart from the one in Settings, Notes. */
export const TINTS: Record<Tint, string> = { yellow: '#FACC15', orange: '#FB923C', pink: '#F472B6', green: '#4ADE80', blue: '#38BDF8' };
/** The words and their marks, for drawing: no two marks cross. */
export const layers: (raw: string) => { text: string; marks: Mark[] } = M.layers;
export const toBare: (raw: string, at: number) => number = M.toBare;
export const bare: (raw: string) => string = M.bare;
export const cut: (raw: string, from: number, to?: number) => string = M.cut;
export const retype: (raw: string, next: string) => string = M.retype;
export const toggleMark: (raw: string, from: number, to: number, kind?: Dress, url?: string) => string = M.toggle;
/** A part, made as long as the words it touches. */
export const wholeWords: (raw: string, from: number, to: number) => [number, number] = M.words;
export const isMarked: (raw: string, from: number, to: number, kind?: Dress, tint?: string) => boolean = M.isOn;
export const linkAt: (raw: string, from: number, to?: number) => string | null = M.linkAt;
/** A note as words only: no signs, no picture lines. */
export const plainWords: (text: string) => string = N.plainWords;
export const linkOf: (s: string) => string | null = N.linkOf;
export const noteTitle: (body: string) => string = N.noteTitle;
export const isAutoTitle: (title: string, body: string) => boolean = N.isAutoTitle;
export const langOf: (text: string, named?: string) => string = N.langOf;
export const LANGS: [string, string][] = N.LANGS;

/** A note's pieces and what it holds. Worked out once per version of a save, so a long list of notes stays quick. */
const cache = new WeakMap<Item, { blocks: Block[]; sum: NoteSum }>();
export function noteOf(it: Item) {
  let n = cache.get(it);
  if (!n) { const blocks = toBlocks(it.text || '', { hide: hideOf(it) }); n = { blocks, sum: kindsOf(blocks) }; cache.set(it, n); }
  return n;
}

/** The pieces a small card has room for: the first few, with a picture among them when the note has one further down. */
export function firstPieces(full: Block[], n: number): Block[] {
  const first = full.slice(0, n), pic = full.slice(n).find((b) => b.kind === 'image');
  return pic && n > 1 && !first.some((b) => b.kind === 'image') ? [...first.slice(0, n - 1), pic] : first;
}

export const KIND_NAME: Record<NoteSum['label'], string> = { plain: 'Note', list: 'List', code: 'Code', colour: 'Colour', link: 'Link', image: 'Picture', save: 'Save', masked: 'Masked', mixed: 'Note' };

/** How long ago, on a card. */
export function ago(at: number) {
  const m = (Date.now() - at) / 60000;
  return m < 1.5 ? 'Just now' : m < 60 ? `${Math.round(m)} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} ${m < 2160 ? 'day' : 'days'} ago`;
}

const hex2 = (n: number) => Math.round(n).toString(16).padStart(2, '0').toUpperCase();
export const cssOf = ([r, g, b, a]: Rgba) => `rgb(${r} ${g} ${b} / ${a})`;
const light = ([r, g, b]: Rgba) => { const c = (v: number) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4); return 0.2126 * c(r) + 0.7152 * c(g) + 0.0722 * c(b); };
/** Black or white, whichever reads better on this colour. */
export const inkOn = (c: Rgba) => ((light(c) + 0.05) ** 2 > 1.05 * (0.0048 + 0.05) ? '#0F0F0F' : '#FFFFFF');
/** How see-through small words may be on it: a middling colour has no contrast to spare. */
export const softOn = (c: Rgba) => { const l = light(c) + 0.05, k = inkOn(c) === '#FFFFFF' ? 1.05 / l : l / (0.0048 + 0.05); return k > 7 ? 0.8 : k > 5.6 ? 0.9 : 1; };
/** One colour written four ways, to copy. */
export function colourRows([r, g, b, a]: Rgba): [string, string][] {
  const alpha = a < 1 ? ` / ${+a.toFixed(2)}` : '';
  const R = r / 255, G = g / 255, B = b / 255, mx = Math.max(R, G, B), mn = Math.min(R, G, B), d = mx - mn, l = (mx + mn) / 2;
  const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
  let h = 0;
  if (d) h = mx === R ? ((G - B) / d) % 6 : mx === G ? (B - R) / d + 2 : (R - G) / d + 4;
  h = Math.round(((h * 60) + 360) % 360);
  const lin = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  const lr = lin(R), lg = lin(G), lb = lin(B);
  const l_ = Math.cbrt(0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb);
  const m_ = Math.cbrt(0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb);
  const s_ = Math.cbrt(0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb);
  const L = 0.2104542553 * l_ + 0.793617785 * m_ - 0.0040720468 * s_;
  const A = 1.9779984951 * l_ - 2.428592205 * m_ + 0.4505937099 * s_;
  const Bk = 0.0259040371 * l_ + 0.7827717662 * m_ - 0.808675766 * s_;
  const C = Math.hypot(A, Bk), H = C < 0.0004 ? 0 : ((Math.atan2(Bk, A) * 180) / Math.PI + 360) % 360;
  return [
    ['HEX', `#${hex2(r)}${hex2(g)}${hex2(b)}${a < 1 ? hex2(a * 255) : ''}`],
    ['RGB', `rgb(${Math.round(r)} ${Math.round(g)} ${Math.round(b)}${alpha})`],
    ['HSL', `hsl(${h} ${Math.round(s * 100)}% ${Math.round(l * 100)}%${alpha})`],
    ['OKLCH', `oklch(${+L.toFixed(3)} ${+C.toFixed(3)} ${Math.round(H)}${alpha})`],
  ];
}

// ---------- code colours: comment, string, keyword, number, function ----------
const STR = '"(?:\\\\.|[^"\\\\\\n])*"|\'(?:\\\\.|[^\'\\\\\\n])*\'';
const NUM = '\\b\\d[\\d.]*(?:px|ms|s|em|rem|%|deg|fr|vh|vw)?|(?<![\\w)])\\.\\d+';
const HEX = '#[0-9a-fA-F]{3,8}\\b';
const RULES: Record<string, string[]> = {
  js: ['//[^\\n]*|/\\*[\\s\\S]*?(?:\\*/|$)', `${STR}|\`(?:\\\\.|[^\`\\\\])*\``, '\\b(?:const|let|var|function|return|if|else|for|while|of|in|new|class|extends|import|from|export|default|async|await|try|catch|throw|null|undefined|true|false|this|typeof|switch|case|break|type|interface)\\b', NUM, '[\\w$]+(?=\\()'],
  css: ['/\\*[\\s\\S]*?(?:\\*/|$)', STR, '@[\\w-]+|--[\\w-]+|[\\w-]+(?=\\s*:[^:{}]*[;}])', `${HEX}|${NUM}`, '[\\w-]+(?=\\()'],
  html: ['<!--[\\s\\S]*?(?:-->|$)', STR, '</?[\\w-]+|/?>|<!\\w+', '(?!)', '[\\w:@-]+(?==)'],
  py: ['#[^\\n]*', `"""[\\s\\S]*?(?:"""|$)|${STR}`, '\\b(?:def|return|if|elif|else|for|while|in|not|and|or|is|import|from|as|class|with|try|except|raise|lambda|None|True|False|pass|yield|async|await)\\b', NUM, '\\w+(?=\\()'],
};
const COMPILED: Record<string, RegExp> = Object.fromEntries(Object.entries(RULES).map(([k, r]) => [k, new RegExp(r.map((x) => `(${x})`).join('|'), 'g')]));
const TOKEN = ['pd-c-note', 'pd-c-str', 'pd-c-key', 'pd-c-num', 'pd-c-fn'];
export function paint(t: string, lang: string): { t: string; c?: string }[] {
  const re = COMPILED[lang];
  if (!re || t.length > 40000) return [{ t }]; // a huge paste stays plain, so typing in it never lags
  const out: { t: string; c?: string }[] = []; let at = 0;
  for (const m of t.matchAll(re)) {
    if (!m[0]) continue;
    if (m.index! > at) out.push({ t: t.slice(at, m.index) });
    out.push({ t: m[0], c: TOKEN[m.slice(1).findIndex((x) => x !== undefined)] });
    at = m.index! + m[0].length;
  }
  if (at < t.length) out.push({ t: t.slice(at) });
  return out;
}

/** Words with the colour codes and links in them picked out, to show as small chips. */
export type Bit = { t: string; hex?: Rgba; url?: string };
const BITS = /(#[0-9a-f]{6}\b|https?:\/\/[^\s<>"')\]]+|www\.[^\s<>"')\]]+|\b[a-z0-9-]+(?:\.[a-z0-9-]+)*\.(?:dev|com|app|org|io|net|co|in)(?:\/[^\s,)<>"'\]]*)?(?![\w@-]))/gi;
export function bitsOf(text: string): Bit[] {
  const out: Bit[] = []; let at = 0;
  const put = (t: string) => { const l = out[out.length - 1]; if (l && !l.hex && !l.url) l.t += t; else if (t) out.push({ t }); };
  for (const m of text.matchAll(BITS)) {
    let t = m[0]; const end = /[.,;:!?]+$/.exec(t); if (end) t = t.slice(0, -end[0].length);
    if (!t || text[m.index! - 1] === '@') continue; // an e-mail address isn't a link
    put(text.slice(at, m.index));
    const c = t[0] === '#' ? parseColour(t) : null;
    out.push(c ? { t, hex: c } : { t, url: /^https?:/i.test(t) ? t : `https://${t}` });
    at = m.index! + t.length;
  }
  put(text.slice(at));
  return out;
}
/** The words a note leaves with when it's copied (the same as main's "Copy"). */
export const copyText: (text: string) => string = N.copyText;

// ---------- saves in a note ----------
M.names((id: string) => { const i = saveOf(id); return i ? shown(i, i.title) : titleAt(id); });
/** What a source chip says: the save's title as it is now. */
export const nameOf: (id: string) => string = M.nameOf;
/** The saves a note shows or cites, each once. */
export const savesIn: (text: string) => string[] = N.savesIn;
let opener: ((id: string) => void) | null = null;
/** Each window says how it opens a save that a note points at. */
export function openSaveWith(f: ((id: string) => void) | null) { opener = f; }
export const openSave = (id: string) => opener?.(id);
/** Can it be opened? Not one in the trash, or gone. */
export const canOpen = (id: string) => { const i = saveOf(id); return i ? !i.deletedAt : titleAt(id) !== undefined; };
/** The chip at a place in the words, or null. */
export const saveAt = (raw: string, at: number): string | null => layers(raw).marks.find((m) => m[2] === 'save' && at >= m[0] && at <= m[1])?.[3] || null;
/** What an item of a numbered list is called, with the ones inside others counted by themselves. */
export function numbers(items: ListItem[], from = 1): number[] {
  const at: number[] = [];
  return items.map((i) => { const d = i.in || 0; at.length = d + 1; return (at[d] = (at[d] ?? (d ? 0 : from - 1)) + 1); });
}

