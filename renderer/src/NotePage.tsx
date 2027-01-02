// A note, open as a page: a big title, then its pieces. Text, lists, code,
// colours, subheadings, pictures, a link and hidden words sit in one note and can
// be mixed; "/", the buttons at the bottom, "[] ", "- ", "1. ", "> ", "## " (or "# " and "### " for a large and a small one) and ``` add one, and a
// picture can be pasted or dropped anywhere. Selected words get a bar to dress them with. It saves as you write.
//
// The note itself is one Markdown text (lib/notes.js turns it into pieces and
// back), and one that is only read is never rewritten. What another window or an
// AI app changes in it while nobody types here appears in place, as one step for Ctrl Z.
import * as React from 'react';
import { MAC, os } from './os';
import { Reorder, useDragControls } from 'motion/react';
import { api, errText, HUES, labelOf, type Item, type Library } from './api';
import {
  AddIcon, ArrowUpRightIcon, BackIcon, CheckIcon, ChevronDownIcon, CloseIcon, CodeIcon, CopyIcon, DeleteIcon, DetailsIcon, DownIcon, DuplicateIcon,
  ExternalIcon, DotsIcon, GripIcon, HeadIcon, HideIcon, ImageIcon, LinkIcon, NumsIcon, PadlockIcon, PaletteIcon, QuoteIcon, SelectIcon, StackIcon, TextInIcon, UpIcon,
} from './icons';
import { hits } from './keymap';
import { ColourPick } from './ColourPick';
import { Dial } from './Dial';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { PinButton } from './PinButton';
import { pinSaves } from './pins';
import { ItemAside, type PickNow, setMasked, useDetails } from './ItemAside';
import { Painted, SecretRow, TickBox } from './NoteCard';
import { LinkCard, SaveBlock, Sources, Suggested, TopLine, useNoteInfo } from './NoteSaves';
import { caretAt, copyPicture, FormatBar, Inked, isPicture, keepPicture, landing, LandingLine, MarkedBox, pickedIn, PicturePiece, useBold, wordAt, type Picked, type Shape } from './NoteParts';
import { inOrder as sink, useNotePrefs } from './noteprefs';
import {
  bare, blockText, colourRows, copyText, cut, isMarked, isRows, linkAt, plainWords, retype, toggleMark, cssOf, inkOn, hideOf, isAutoTitle, isFull, kindsOf, nameOf, numbers, savesIn, langOf, LANGS, lineColours, linkOf, noteTitle, parseColour, secretRows, toBlocks, toText, wholeWords,
  type Block, type BlockKind, type Dress, type NoteHas,
} from './notes';
import type { Toast } from './pieces';
import { ASK_FRAME, MaskAsk } from './MaskAsk';
import { askAbout, findSecrets, shown, wasAsked, type Part } from './secrets';
import { askReveal } from './screens';
import { Crumbs } from './shell';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuSeparator, DropdownMenuShortcut, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';

type Row = { id: number; t: string; done: boolean; in?: number };
type Piece = { id: number; kind: BlockKind; text: string; lang: string; items: Row[]; cols: string[]; lines: string[]; size?: 'large' | 'small'; /** the first number of a list */ from?: number; /** the save it shows */ save: string; file: string; alt: string; w: number; h: number };
let seq = 1;
const make = (kind: BlockKind, o: Partial<Piece> = {}): Piece => ({ id: seq++, kind, text: '', lang: '', items: isRows(kind) && !o.items ? [row()] : [], cols: [], lines: [], save: '', file: '', alt: '', w: 0, h: 0, ...o });
function row(t = '', done = false, deep?: number): Row { return { id: seq++, t, done, ...(deep ? { in: deep } : {}) }; }
/** Some items sit inside others: then each keeps its place. */
const nested = (items: Row[]) => items.some((x) => x.in);
/** Which places in a list an item can move between: ticked ones sit below the open ones, unless they stay where they are. */
const reach = (items: Row[], x: Row, stay: boolean): [number, number] => { const open = items.filter((y) => !y.done).length; return stay ? [0, items.length] : x.done ? [open, items.length] : [0, open]; };
const LONE = /^\s*https?:\/\/\S+\s*$/;
/** A link alone on a line among other words is a piece of its own, shown as a card. */
const apart = (b: Block): Block[] => {
  if (b.kind !== 'text' || !/^\s*https?:/m.test(b.text)) return [b];
  const out: Block[] = []; let buf: string[] = [];
  const flush = () => { const text = buf.join('\n').replace(/^(?:[ \t]*\n)+|\s+$/g, ''); if (text) out.push({ kind: 'text', text }); buf = []; };
  for (const l of b.text.split('\n')) if (LONE.test(l) && linkOf(l.trim())) { flush(); out.push({ kind: 'link', text: l.trim() }); } else buf.push(l);
  flush(); return out;
};
const toPieces = (blocks: Block[]) => blocks.flatMap(apart).map((b) => (b.kind === 'save' ? make('save', { save: b.id }) : make(b.kind, { ...b, ...(isRows(b.kind) ? { items: sink((b as Extract<Block, { items: unknown }>).items.map((i) => row(i.t, i.done, i.in))) } : {}) } as Partial<Piece>)));
const asBlock = (p: Piece) => (p.kind === 'save' ? { kind: 'save', id: p.save } : p) as unknown as Block;
const full = (p: Piece) => isFull(asBlock(p));
const textOf = (ps: Piece[]) => toText(ps.map(asBlock));
/** The note as it is now, in the pieces that are on the page: what didn't change stays the same piece, so the caret stays too. */
function renew(old: Piece[], next: Piece[]): Piece[] {
  const a = old.map((p) => textOf([p])), b = next.map((p) => textOf([p])), same = (i: number, j: number) => old[i].kind === next[j].kind && a[i] === b[j];
  let s = 0; while (s < old.length && s < next.length && same(s, s)) s++;
  let z = 0; while (z < old.length - s && z < next.length - s && same(old.length - 1 - z, next.length - 1 - z)) z++;
  return next.map((p, j) => {
    if (j < s) return old[j]; if (j >= next.length - z) return old[j - next.length + old.length];
    const o = j < old.length - z ? old[j] : undefined; if (!o || o.kind !== p.kind) return p;
    return { ...p, id: o.id, items: p.items.map((x, k) => { const y = o.items.find((i) => i.t === x.t && i.in === x.in) || (o.items.length === p.items.length ? o.items[k] : undefined); return y ? { ...x, id: y.id } : x; }).map((x, k, all) => (all.findIndex((i) => i.id === x.id) < k ? { ...x, id: seq++ } : x)) };
  });
}
/** How high a heading stands: 1 is the highest. */
const levelOf = (p: Piece) => (p.kind !== 'head' ? 9 : p.size === 'large' ? 1 : p.size === 'small' ? 3 : 2);
/** The pieces that show, each with the ones folded away under it. */
function groupsOf(pieces: Piece[], folded: Set<number>): Piece[][] {
  const out: Piece[][] = []; let under = 0;
  for (const p of pieces) {
    if (under && levelOf(p) > under) { out[out.length - 1].push(p); continue; }
    out.push([p]); under = p.kind === 'head' && folded.has(p.id) ? levelOf(p) : 0;
  }
  return out;
}

const NAME: Record<BlockKind, string> = { text: 'Text', list: 'List', dots: 'Bulleted list', nums: 'Numbered list', quote: 'Quote', code: 'Code', colour: 'Colours', link: 'Link', secret: 'Hidden words', head: 'Heading', image: 'Picture', save: 'Save' };
const HAS: Record<NoteHas, string> = { plain: 'Text', list: 'List', code: 'Code', colour: 'Colours', link: 'Link', image: 'Pictures', save: 'Saves', masked: 'Hidden words' };
// name, what it is for, icon, and other words that find it after "/"
const ADDS: [BlockKind, string, string, React.ElementType, string?][] = [['head', 'Heading', 'folds what is under it', HeadIcon, 'subheading title'], ['image', 'Picture', 'paste, drop or choose', ImageIcon, 'image photo'], ['save', 'Save', 'one from Pandora', StackIcon, 'embed source'], ['list', 'List', 'things to tick', SelectIcon, 'todo checklist'], ['dots', 'Bullets', 'a point on each line', DotsIcon, 'bulleted points list'], ['nums', 'Numbers', 'one, two, three', NumsIcon, 'numbered list'], ['quote', 'Quote', 'someone’s words', QuoteIcon], ['colour', 'Colours', 'codes and swatches', PaletteIcon], ['code', 'Code', 'keeps its shape', CodeIcon]];
const found = (a: typeof ADDS[number], word: string) => [a[1], ...(a[4] || '').split(' ')].some((n) => !!n && n.toLowerCase().startsWith(word));
const plainEnter = (e: React.KeyboardEvent) => e.key === 'Enter' && !e.ctrlKey && !e.metaKey && !e.nativeEvent.isComposing;

/** The note at one moment, to go back to. */
type Step = { title: string; pieces: Piece[]; hideKey: string };
const wordsOf = (kind: BlockKind, t: string) => (kind === 'code' || kind === 'link' ? t : bare(t));
/** What changed from one moment to the next: `on` is the box someone typed a letter or two in, '' anything else; null when only empty lines did. */
function typedIn(a: Step, b: Step): { on: string; by: number; word: boolean } | null {
  const one = (on: string, x: string, y: string) => { const by = Math.sign(y.length - x.length); let n = 0; while (n < y.length && x[n] === y[n]) n++; return Math.abs(y.length - x.length) <= 2 && by ? { on, by, word: by > 0 && /\s/.test(y[n - 1] || ' ') && !/\s/.test(y[n] || ' ') } : { on: '', by: 0, word: false }; };
  if (a.pieces === b.pieces) return one('title', a.title, b.title);
  const said = (s: Step) => s.pieces.filter((p) => p.kind !== 'text' || full(p));
  const x = said(a), y = said(b);
  if (x.length === y.length && x.every((p, k) => p === y[k]) && a.title === b.title) return null;
  if (a.title !== b.title || a.pieces.length !== b.pieces.length) return { on: '', by: 0, word: false };
  const at = b.pieces.findIndex((p, k) => p !== a.pieces[k]), p = a.pieces[at], q = b.pieces[at];
  if (p.id !== q.id || p.kind !== q.kind || b.pieces.some((z, k) => k !== at && z !== a.pieces[k])) return { on: '', by: 0, word: false };
  if (!isRows(p.kind)) return p.text !== q.text ? one(`p${p.id}`, wordsOf(p.kind, p.text), wordsOf(p.kind, q.text)) : { on: '', by: 0, word: false };
  const n = q.items.findIndex((r, k) => r !== p.items[k]), r = p.items[n], t = q.items[n];
  return p.items.length === q.items.length && r.id === t.id && r.done === t.done && !q.items.some((z, k) => k !== n && z !== p.items[k]) ? one(`r${t.id}`, bare(r.t), bare(t.t)) : { on: '', by: 0, word: false };
}
/** Where to look after going from one moment to another: the piece that is different, the item in it, and the place in its words (null: only their dress). Nothing: the title. */
function changedAt(a: Step, b: Step): { id: number; row?: number; at: number | null } | null {
  if (a.pieces === b.pieces) return null;
  const old = new Map(a.pieces.map((p) => [p.id, p])), end = (x: string, y: string) => { if (x === y) return null; let z = 0; while (z < x.length && z < y.length && x[x.length - 1 - z] === y[y.length - 1 - z]) z++; return y.length - z; };
  const p = b.pieces.find((q) => old.get(q.id) !== q) || b.pieces[Math.min(b.pieces.length - 1, Math.max(0, a.pieces.findIndex((q, k) => q !== b.pieces[k])))]; if (!p) return null;
  const was = old.get(p.id);
  if (!isRows(p.kind)) return { id: p.id, at: end(was ? wordsOf(was.kind, was.text) : '', wordsOf(p.kind, p.text)) };
  const r = p.items.find((x) => !was?.items.includes(x)) || p.items[p.items.length - 1];
  return { id: p.id, row: r?.id, at: r ? end(bare(was?.items.find((x) => x.id === r.id)?.t ?? ''), bare(r.t)) : null };
}
type Menu = { piece: number; row: number | null; x: number; y: number };
type Slash = { piece: number; at: number; word: string; n: number; x: number; y: number };
type Where = 'start' | 'end' | number | [from: number, to: number];
/** Where a picture goes: after a piece (or at a place in its words), or before one (null = at the end). */
type Spot = { piece: number; at?: number } | { before: number | null };

export function NotePage({ it: opened, from, into, lib, all, onBack, onDelete, onCreated, showToast, small }: {
  /** the note, or null for a new one */
  it: Item | null; from: string; into: string | null; lib: Library; all: Item[];
  onBack: () => void; onDelete: (it: Item) => void; onCreated: (id: string) => void; showToast: (t: Toast) => void;
  /** Inside the Shelf: the same editor with a slim header, no details beside it, and a way to the full page. */
  small?: { onDone: (id: string | null) => void; onFull: (id: string | null) => void; onMenu: (open: boolean) => void; onAway: (on: boolean) => void };
}) {
  const prefs = useNotePrefs(), stay = prefs.done === 'stay';
  // ---------- the page as it is being written ----------
  const [newId, setNewId] = React.useState<string | null>(null);
  const it = opened || (newId ? all.find((i) => i.id === newId) || null : null);
  const [maskNew, setMaskNew] = React.useState(false); // a note hidden before it was first saved
  const hidden = it ? hideOf(it) : maskNew, hide = !!hidden, hideKey = JSON.stringify(hidden); // `hidden` also says which private things stay readable
  const [title, setTitle] = React.useState(() => (opened && !isAutoTitle(opened.title, opened.text || '') ? opened.title : ''));
  const [pieces, setPieces] = React.useState<Piece[]>(() => toPieces(toBlocks(opened?.text || '', { hide: hideOf(opened) })));
  const [edit, setEdit] = React.useState<number | null>(null); // the text piece being typed in; others show links and colours as chips
  const [state, setState] = React.useState<'' | 'saving' | 'saved' | 'bad'>('');
  const now = React.useRef({ title, pieces, hide, hidden, edit }); now.current = { title, pieces, hide, hidden, edit };

  // ---------- saving ----------
  const rec = React.useRef({ id: opened?.id || null as string | null, made: false, text: opened?.text || '', title: opened?.title || '', version: opened?.version, busy: false, dirty: false, timer: 0, chain: Promise.resolve() });
  const showToastRef = React.useRef(showToast); showToastRef.current = showToast;
  const save = React.useCallback(() => {
    const r = rec.current; window.clearTimeout(r.timer);
    if (!r.dirty) return r.chain;
    r.dirty = false;
    const run = async () => {
      const { title: t, pieces: ps, hide: h } = now.current;
      const text = textOf(ps), name = t.trim() || noteTitle(text);
      if (!text.trim() || (r.id && text === r.text && name === r.title)) { setState(''); return; }
      const had = { text: r.text, title: r.title };
      r.busy = true; r.text = text; r.title = name;
      try {
        if (r.id) { const kept = await api.notes.save(r.id, text, r.version, name); if (kept) r.version = kept.version; }
        else {
          const made = await api.quickSaveText(text, into, t.trim() || undefined, h || undefined, true);
          r.id = made.id; r.made = true; r.text = made.text || text; r.title = made.title; r.version = made.version;
          setNewId(made.id); onCreated(made.id);
        }
        r.busy = false; setState('saved');
      } catch (e) { Object.assign(r, had, { dirty: true, busy: false }); setState('bad'); showToastRef.current({ kind: 'bad', text: 'Couldn’t save this note', sub: errText(e) }); }
    };
    r.chain = r.chain.then(run);
    return r.chain;
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const told = React.useRef(0); // while someone types, what an AI app changes waits as a suggestion
  const touch = () => { const r = rec.current; r.dirty = true; if (r.id && Date.now() - told.current > 1500) { told.current = Date.now(); void api.notes.typing(r.id, true); } setState('saving'); window.clearTimeout(r.timer); r.timer = window.setTimeout(save, 500); };
  const [sel, setSel] = React.useState<Picked | null>(null); // the words that are selected, for the bar
  const [linking, setLinking] = React.useState(false); // the bar asks for a link's address
  const change = (next: Piece[] | ((p: Piece[]) => Piece[])) => { setPieces(next); setSel(null); setLinking(false); touch(); };
  React.useEffect(() => {
    const close = () => { save(); };
    window.addEventListener('beforeunload', close); window.addEventListener('blur', close);
    return () => {
      window.removeEventListener('beforeunload', close); window.removeEventListener('blur', close);
      // Leaving: write what's left. A new note with only a title keeps the title as its words; one emptied again goes away.
      const r = rec.current, { title: t, pieces: ps } = now.current;
      if (!textOf(ps).trim()) {
        if (!r.id && t.trim()) { r.dirty = true; now.current = { ...now.current, pieces: [make('text', { text: t.trim() })], title: '' }; }
        else if (r.id && r.made) { const id = r.id; r.chain.then(() => api.deleteItem(id)); return; }
        else if (r.id && r.dirty) showToastRef.current({ kind: 'info', text: 'Empty notes aren’t saved', sub: 'This one kept its last words. Delete it if you don’t need it.' });
      }
      save();
    };
  }, [save]);
  // Changed somewhere else while nothing here waits to be saved: it appears in place.
  React.useEffect(() => {
    const r = rec.current; if (!it || it.id !== r.id || r.dirty || r.busy) return;
    if (r.version !== undefined && it.version !== undefined && it.version < r.version) return; // from before the last save here
    const text = it.text || '', same = text === r.text; r.version = it.version;
    if (same && it.title === r.title) return;
    r.text = text; r.title = it.title;
    const name = isAutoTitle(it.title, text) ? '' : it.title; if (name !== now.current.title) setTitle(name);
    if (!same) { glide(); setPieces((ps) => renew(ps, toPieces(toBlocks(text, { hide: now.current.hidden })))); setSel(null); setLinking(false); }
  }, [it?.text, it?.title, it?.version, state]); // eslint-disable-line react-hooks/exhaustive-deps
  React.useEffect(() => () => { const id = rec.current.id; if (id) void api.notes.typing(id, false); }, []);
  const info = useNoteInfo(it && !small ? it.id : null, it?.version), waiting = hide ? [] : info?.suggestions || [];
  const accept = async (id: string) => { await save(); try { await api.notes.accept(id); setSay('Added to the note'); } catch (e) { showToast({ kind: 'bad', text: 'Couldn’t add that', sub: errText(e) }); } };
  // Hiding or showing the note's private lines re-reads it: those lines become (or stop being) hidden pieces.
  // The piece that is being typed in is left alone until the caret goes elsewhere.
  const wasHidden = React.useRef(hideKey);
  React.useEffect(() => {
    if (wasHidden.current === hideKey) return;
    wasHidden.current = hideKey;
    const typing = hide && !it?.whole ? now.current.edit : null, el = document.activeElement;
    if (typing !== null && el instanceof HTMLTextAreaElement && root.current?.contains(el)) {
      quiet.current = true; setPieces((ps) => ps.flatMap((p) => (p.id !== typing && (p.kind === 'secret' || findSecrets(textOf([p])).length) ? toPieces(toBlocks(textOf([p]), { hide: hidden })) : [p]))); return;
    }
    quiet.current = true; setEdit(null); setPieces((ps) => toPieces(toBlocks(textOf(ps), { hide: hidden })));
  }, [hideKey]); // eslint-disable-line react-hooks/exhaustive-deps
  // Something private was written or pasted: once the typing pauses, a popover under it says so.
  const [asking, setAsking] = React.useState<Part[] | null>(null), [askAt, setAskAt] = React.useState(0);
  React.useState(() => { if (opened) wasAsked(opened); });
  React.useEffect(() => {
    if (!it || asking || state === 'saving') return;
    const t = window.setTimeout(() => { const l = askAbout(it); if (l.length) setAsking(l); }, 700); return () => window.clearTimeout(t);
  }, [it, asking, state]);
  React.useLayoutEffect(() => { if (asking && root.current) setAskAt((y) => underWords(root.current!, pieces, asking) ?? y); }, [asking, pieces, edit]);
  const maskIt = (v: boolean) => { if (it) { save(); setMasked(it, v, showToast); } else { setMaskNew(v); if (v) showToast({ kind: 'ok', icon: 'lock', text: 'Hidden', sub: 'Use Show to see it', ms: 2400 }); } };

  // ---------- back and forth ----------
  // Ctrl Z takes back one thing at a time, whatever it was (Himang, 2026-12-29): pieces are never changed in place, so a
  // step is just the pieces as they were. Words typed in one go are one step. It lives and ends with this open note.
  const past = React.useRef<Step[]>([]), ahead = React.useRef<Step[]>([]), here = React.useRef<Step>({ title, pieces, hideKey }), run = React.useRef({ on: '', by: 0, at: 0, n: 0 });
  const moving = React.useRef(0), quiet = React.useRef(false); // which drag is on; a change that isn't someone's own
  React.useLayoutEffect(() => {
    const was = here.current; if (was.title === title && was.pieces === pieces) return;
    here.current = { title, pieces, hideKey };
    if (quiet.current) { quiet.current = false; return; }
    const what = moving.current ? { on: `drag${moving.current}`, by: 0, word: false } : typedIn(was, here.current); if (!what) return; // only an empty line came or went
    const r = run.current, at = Date.now(), goes = what.on !== '' && r.on === what.on && (what.on.startsWith('drag') || (r.by === what.by && at - r.at < 1000 && !(what.word && r.n > 24)));
    run.current = { on: what.on, by: what.by, at, n: goes ? r.n + 1 : 1 };
    ahead.current = []; if (!goes) past.current = [...past.current.slice(-199), was];
  }, [title, pieces]); // eslint-disable-line react-hooks/exhaustive-deps
  const dragging = (on: boolean) => { if (on) moving.current = seq++; else moving.current = 0; setGliding(on); };
  /** One step back, or forward again. False: there is none. */
  const travel = (by: 1 | -1) => {
    const [from, to] = by < 0 ? [past, ahead] : [ahead, past], step = from.current[from.current.length - 1]; if (!step) return false;
    const was = here.current; from.current = from.current.slice(0, -1); to.current = [...to.current, was]; run.current = { on: '', by: 0, at: 0, n: 0 };
    const spot = changedAt(was, step);
    // Masked since then, or shown: what was private is still hidden, or no longer. The words themselves are the same.
    const next = step.hideKey !== hideKey || hide ? step.pieces.flatMap((p) => ((step.hideKey !== hideKey && p.kind === 'secret') || (hide && p.id !== spot?.id && p.kind === 'text' && findSecrets(p.text).length) ? toPieces(toBlocks(textOf([p]), { hide: hidden })) : [p])) : step.pieces;
    quiet.current = true; glide(); setTitle(step.title); setPieces(next); setSel(null); setLinking(false); setSlash(null); touch(); setSay(by < 0 ? 'Undone' : 'Done again');
    if (!spot) { titleRef.current?.focus({ preventScroll: true }); return true; }
    const kept = typingAt(), p = next.find((x) => x.id === spot.id); if (!p) { setEdit(null); return true; }
    want.current = { id: p.id, at: spot.at === null ? (kept && kept.piece === p.id && kept.row === (spot.row ?? null) ? [kept.from, kept.to] : 'end') : spot.row !== undefined ? [spot.at, spot.at] : spot.at, row: spot.row };
    setEdit(p.kind === 'text' ? p.id : null);
    return true;
  };
  React.useEffect(() => {
    // Not in a field that keeps its own words (a link's address, a colour being typed, Details), nor under a dialog.
    const ours = () => {
      const el = document.activeElement as HTMLElement | null, field = !!el && /^(INPUT|TEXTAREA)$/.test(el.tagName);
      if (document.querySelector('[role=dialog][aria-modal=true],[role=alertdialog],[data-slot=dialog-content]')) return false;
      return !field || (!!root.current?.contains(el) && (el!.tagName === 'TEXTAREA' || ('first' in el!.dataset && !(el!.matches('[aria-label="Add a colour"]') && (el as HTMLInputElement).value))));
    };
    const onKey = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase(); if (!(e.ctrlKey || e.metaKey) || e.altKey || (k !== 'z' && k !== 'y') || (k === 'y' && e.shiftKey) || !ours()) return;
      const field = /^(INPUT|TEXTAREA)$/.test(document.activeElement?.tagName || '');
      if (travel(k === 'y' || e.shiftKey ? 1 : -1) || field) { e.preventDefault(); e.stopPropagation(); }
    };
    // The same from the menu over a text box.
    const onMenu = (e: InputEvent) => { if (!/^history(Un|Re)do$/.test(e.inputType) || !ours()) return; e.preventDefault(); travel(e.inputType === 'historyRedo' ? 1 : -1); };
    document.addEventListener('keydown', onKey, true); document.addEventListener('beforeinput', onMenu, true);
    return () => { document.removeEventListener('keydown', onKey, true); document.removeEventListener('beforeinput', onMenu, true); };
  });

  // ---------- moving the caret ----------
  const root = React.useRef<HTMLDivElement>(null);
  const titleRef = React.useRef<HTMLTextAreaElement>(null);
  const want = React.useRef<{ id: number; at: Where; grip?: boolean; row?: number } | null>(null);
  const [, poke] = React.useReducer((n: number) => n + 1, 0);
  // A heading folds what is under it, for as long as the note is open. Folded pieces are still in the note.
  const [folded, setFolded] = React.useState<Set<number>>(() => new Set()), groups = groupsOf(pieces, folded), shownOnes = groups.map((g) => g[0]);
  const fold = (id: number, on = !folded.has(id)) => { const n = new Set(folded); if (on) n.add(id); else n.delete(id); setFolded(n); };
  const caret = (id: number, at: Where = 'end') => { want.current = { id, at }; if (!isRows(now.current.pieces.find((p) => p.id === id)?.kind || '')) setEdit(id); poke(); };
  const caretNew = (p: Piece, at: Where = 'start') => { want.current = { id: p.id, at }; if (p.kind === 'text') setEdit(p.id); };
  const holdGrip = (id: number, r?: number) => { want.current = { id, at: 'start', grip: true, row: r }; poke(); };
  React.useLayoutEffect(() => {
    const w = want.current; if (!w) return;
    const box = root.current?.querySelector<HTMLElement>(`[data-piece="${w.id}"]`); if (!box) { if (folded.size && pieces.some((p) => p.id === w.id)) setFolded(new Set()); return; } // it is folded away
    if (w.grip) { want.current = null; box.querySelector<HTMLElement>(w.row !== undefined ? `[data-row="${w.row}"] [data-grip]` : '[data-grip]')?.focus({ preventScroll: true }); return; }
    const rows = [...box.querySelectorAll<HTMLTextAreaElement>('[data-item]')];
    const own = Array.isArray(w.at) && w.row !== undefined ? box.querySelector<HTMLTextAreaElement>(`[data-row="${w.row}"] [data-item]`) : null;
    const f = own || (rows.length ? (typeof w.at === 'number' ? rows[w.at] : w.at === 'start' ? rows[0] : rows[rows.length - 1]) : box.querySelector<HTMLTextAreaElement>('[data-first]'));
    if (!f) return;
    want.current = null;
    f.focus({ preventScroll: true });
    if (Array.isArray(w.at)) f.setSelectionRange(...w.at);
    else if ('setSelectionRange' in f) { const at = rows.length ? (w.at === 'start' ? 0 : f.value.length) : w.at === 'start' ? 0 : w.at === 'end' ? f.value.length : w.at; f.setSelectionRange(at, at); }
    f.scrollIntoView({ block: 'nearest' });
  });
  React.useEffect(() => { if (!opened) caret(pieces[0].id); else root.current?.focus({ preventScroll: true }); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const at = (id: number) => pieces.findIndex((p) => p.id === id);
  const put = (id: number, o: Partial<Piece>) => change((ps) => ps.map((p) => (p.id === id ? { ...p, ...o } : p)));
  const swap = (id: number, next: Piece[]) => change((ps) => ps.flatMap((p) => (p.id === id ? next : [p])));
  const near = (id: number, d: 1 | -1) => {
    const i = shownOnes.findIndex((p) => p.id === id), n = shownOnes[i + d];
    if (n) caret(n.id, d > 0 ? 'start' : 'end');
    else if (d < 0) titleRef.current?.focus({ preventScroll: true });
    else if (shownOnes[i]?.kind !== 'text') tail();
  };
  const tail = () => { const z = pieces[pieces.length - 1]; if (z.kind === 'text') { caret(z.id); return; } const t = make('text'); caretNew(t); setPieces([...pieces, t]); };

  // ---------- moving pieces ----------
  const [gliding, setGliding] = React.useState(false); // pieces only animate while something moves, never while typing
  const glideT = React.useRef(0);
  const glide = () => { setGliding(true); window.clearTimeout(glideT.current); glideT.current = window.setTimeout(() => setGliding(false), 260); };
  const [say, setSay] = React.useState('');
  const movePiece = (id: number, d: number, keep?: () => void) => {
    const i = groups.findIndex((g) => g[0].id === id), to = i + d; if (i < 0 || to < 0 || to >= groups.length) return;
    const n = groups.slice(), [g] = n.splice(i, 1), x = g[0]; n.splice(to, 0, g);
    glide(); change(n.flat()); setSay(`${NAME[x.kind]}, now piece ${to + 1} of ${n.length}`);
    if (keep) keep(); else holdGrip(id);
  };
  const moveRow = (p: Piece, r: number, d: number, keep?: () => void) => {
    const i = p.items.findIndex((x) => x.id === r), [lo, hi] = reach(p.items, p.items[i], stay || nested(p.items)), to = i + d;
    if (to < lo || to >= hi) return;
    const n = p.items.slice(), [x] = n.splice(i, 1); n.splice(to, 0, x);
    glide(); put(p.id, { items: n }); setSay(`${bare(x.t) || 'Item'}, now ${to + 1} of ${n.length}`);
    if (keep) keep(); else holdGrip(p.id, r);
  };
  const lift = (e: React.KeyboardEvent<HTMLTextAreaElement>, p: Piece) => {
    if (!(e.altKey && e.shiftKey && /^Arrow(Up|Down)$/.test(e.key))) return false;
    e.preventDefault(); const f = e.currentTarget, c = f.selectionStart;
    movePiece(p.id, e.key === 'ArrowDown' ? 1 : -1, () => window.setTimeout(() => { f.focus({ preventScroll: true }); f.setSelectionRange(c, c); f.scrollIntoView({ block: 'nearest' }); }));
    return true;
  };
  // Undo puts the piece or item back where it was and leaves anything written since alone.
  const alive = React.useRef(true); React.useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  const undoable = (text: string, back: (ps: Piece[]) => Piece[]) => showToast({ kind: 'info', text, action: 'Undo', ms: 6000, act: () => { if (alive.current) { glide(); change((ps) => back(ps.length === 1 && !full(ps[0]) ? [] : ps)); } } });
  const removePiece = (id: number) => {
    const i = at(id), b = pieces[i], rest = pieces.filter((p) => p.id !== id), next = rest.length ? rest : [make('text')], to = next[Math.min(i, next.length - 1)];
    setEdit(null); glide(); if (next.length > 1) want.current = { id: to.id, at: 'start', grip: true }; else caretNew(to);
    change(next); if (full(b)) undoable(`${NAME[b.kind]} deleted`, (ps) => (ps.some((q) => q.id === b.id) ? ps : [...ps.slice(0, i), b, ...ps.slice(i)]));
  };
  const removeRow = (p: Piece, r: number) => {
    if (p.items.length === 1) { removePiece(p.id); return; }
    const n = p.items.findIndex((x) => x.id === r), x = p.items[n], items = p.items.filter((y) => y.id !== r);
    glide(); want.current = { id: p.id, at: 'start', grip: true, row: items[Math.min(n, items.length - 1)].id };
    put(p.id, { items });
    undoable('Item deleted', (ps) => (ps.some((q) => q.id === p.id) ? ps.map((q) => (q.id === p.id && !q.items.some((y) => y.id === x.id) ? { ...q, items: sink([...q.items.slice(0, n), x, ...q.items.slice(n)]) } : q)) : [...ps, { ...p, items: [x] }]));
  };

  // ---------- adding pieces ----------
  const [slash, setSlash] = React.useState<Slash | null>(null);
  const insert = (p: Piece, before: string, adding: Piece[], after: string) => {
    const last = adding[adding.length - 1];
    swap(p.id, [...(before.trim() ? [{ ...p, text: before.replace(/\s+$/, '') }] : []), ...adding, ...(after.trim() ? [make('text', { text: after.replace(/^\s+/, '') })] : [])]);
    setEdit(null); setSlash(null); caretNew(last, isRows(last.kind) || last.kind === 'head' || last.kind === 'quote' || !full(last) ? 'start' : 'end');
  };
  const addEnd = (kind: BlockKind) => { if (kind === 'image') { choose({ before: null }); return; } const x = make(kind); setPieces([...pieces.filter(full), x]); setEdit(null); caretNew(x); };
  const blank = !it && !title.trim() && !pieces.some(full);
  const start = (kind: BlockKind) => { if (kind === 'image') { choose({ before: null }); return; } const x = make(pieces.length === 1 && pieces[0].kind === kind ? 'text' : kind); setPieces([x]); setEdit(null); caretNew(x); };

  // ---------- pictures: chosen, pasted or dropped ----------
  const place = (made: Piece[], spot: Spot) => {
    const ps = now.current.pieces, k = 'piece' in spot ? ps.findIndex((p) => p.id === spot.piece) : spot.before === null ? -1 : ps.findIndex((p) => p.id === spot.before) - 1;
    let left = k < 0 && !('before' in spot && spot.before !== null) ? ps : ps.slice(0, k + 1), right = ps.slice(left.length);
    if ('piece' in spot && spot.at !== undefined && ps[k]?.kind === 'text') {
      const p = ps[k], rest = cut(p.text, spot.at).replace(/^\s+/, '');
      left = [...left.slice(0, -1), { ...p, text: cut(p.text, 0, spot.at).replace(/\s+$/, '') }]; if (rest) right = [make('text', { text: rest }), ...right];
    }
    const kept = (x: Piece[]) => x.filter((p) => p.kind !== 'text' || full(p)); left = kept(left); right = kept(right);
    if (!right.length) right = [make('text')]; // somewhere to go on writing
    glide(); setEdit(null); change([...left, ...made, ...right]);
    if (right[0].kind === 'text') caretNew(right[0]);
  };
  const [reading, setReading] = React.useState(false);
  const addPictures = async (files: File[], spot: Spot) => {
    const pics = files.filter(isPicture), made: Piece[] = []; let bad = pics.length < files.length ? 'Only pictures can go inside a note' : '';
    setReading(true);
    for (const f of pics) { try { made.push(make('image', await keepPicture(f))); } catch (e) { bad = errText(e); } }
    if (!alive.current) return;
    setReading(false);
    if (made.length) place(made, spot);
    if (bad) showToast({ kind: 'bad', text: made.length ? 'Some files were left out' : 'Couldn’t add that', sub: bad });
  };
  const chooser = React.useRef<HTMLInputElement>(null), chosenFor = React.useRef<Spot>({ before: null });
  const choose = (spot: Spot) => { chosenFor.current = spot; small?.onAway(true); chooser.current?.click(); };
  const onAway = small?.onAway;
  React.useEffect(() => { const el = chooser.current, off = () => onAway?.(false); el?.addEventListener('cancel', off); return () => { el?.removeEventListener('cancel', off); off(); }; }, []); // eslint-disable-line react-hooks/exhaustive-deps
  React.useEffect(() => {
    const paste = (e: ClipboardEvent) => {
      const el = document.activeElement as HTMLElement | null, here = !el || el === document.body || !!root.current?.contains(el);
      if (e.defaultPrevented || !here || e.clipboardData?.getData('text/plain').trim()) return; // copied from a sheet or a page: the words win over their picture
      const box = el?.closest<HTMLElement>('[data-piece]'), field = el instanceof HTMLTextAreaElement && 'marked' in el.dataset ? el : null;
      const spot: Spot = box ? { piece: Number(box.dataset.piece), at: field ? field.selectionEnd : undefined } : { before: el === titleRef.current ? now.current.pieces[0].id : null };
      e.preventDefault(); const files = [...(e.clipboardData?.files || [])];
      if (files.length) void addPictures(files, spot);
      else api.clipboardImage().then((b) => { if (b) void addPictures([new File([b], 'image.png', { type: 'image/png' })], spot); }, () => {});
    };
    document.addEventListener('paste', paste);
    return () => document.removeEventListener('paste', paste);
  });
  const [drop, setDrop] = React.useState<{ before: number | null; y: number } | null>(null);
  const hasFiles = (e: React.DragEvent) => { const on = e.dataTransfer.types.includes('Files'); if (on && small) e.stopPropagation(); return on; };
  const [picsShown, setPicsShown] = React.useState(false); // the pictures of a masked note, for 30 seconds
  React.useEffect(() => { if (!picsShown) return; const t = window.setTimeout(() => setPicsShown(false), 30000); return () => window.clearTimeout(t); }, [picsShown]);
  React.useEffect(() => setPicsShown(false), [hide]);
  const showPics = () => { if (asked) setPicsShown(true); else askReveal(() => { setAsked(true); setPicsShown(true); }); };

  // ---------- dressing words, and turning lines into something else ----------
  const rawOf = (s: Picked) => { const p = pieces.find((x) => x.id === s.piece); return (s.row === null ? p?.text : p?.items.find((x) => x.id === s.row)?.t) || ''; };
  /** What is dressed: the letters that are selected, or all of their words (Settings, Notes). */
  const spanOf = (s: Picked): [number, number] => (prefs.exact ? [s.from, s.to] : wholeWords(rawOf(s), s.from, s.to));
  const isOn = (s: Picked, k: Dress, tint?: string) => (k === 'link' ? !!linkAt(rawOf(s), s.from, s.to) : isMarked(rawOf(s), ...spanOf(s), k, tint));
  const keepPicked = (s: Picked) => { want.current = { id: s.piece, at: [s.from, s.to], row: s.row ?? undefined }; if (s.row === null) setEdit(s.piece); setSel(s); };
  /** `url`: a link's address, or a highlight's colour. */
  const dress = (kind: Dress, url?: string, s = sel) => {
    if (!s) return;
    const next = toggleMark(rawOf(s), ...spanOf(s), kind, url);
    change((ps) => ps.map((p) => (p.id !== s.piece ? p : s.row === null ? { ...p, text: next } : { ...p, items: p.items.map((x) => (x.id === s.row ? { ...x, t: next } : x)) })));
    keepPicked(s);
  };
  /** The lines the selection touches become this kind of piece. What already is one goes back to plain text. */
  const shape = (kind: Shape, s = sel, size?: Piece['size'], stay = false) => {
    const p = s && pieces.find((x) => x.id === s.piece); if (!s || !p) return;
    if (kind === 'head' && p.kind === 'head' && stay && p.size !== size) { const n = { ...p, id: seq++, size }; swap(p.id, [n]); keepPicked({ ...s, piece: n.id }); return; } // only another size
    const as = (lines: string[], to: BlockKind): Piece[] => (to === 'head' ? lines.filter((t) => t.trim()).map((t) => make('head', { size, text: t.trim() }))
      : isRows(to) ? [make(to, { items: lines.filter((t) => t.trim()).map((t) => row(t.trim())) })] : [make(to, { text: (to === 'code' ? lines.map(bare) : lines).join('\n') })]);
    let next: Piece[], done: Piece[], first = 0; // first: where the lines that change start in the words
    if (isRows(p.kind)) {
      const all = p.items.map((x) => x.t), n = p.items.findIndex((x) => x.id === s.row);
      if (p.kind === kind || isRows(kind)) next = done = as(all, p.kind === kind ? 'text' : kind);
      else { const part = (items: Row[]) => (items.length ? [{ ...p, id: seq++, items }] : []); done = as([all[n]], kind); next = [...part(p.items.slice(0, n)), ...done, ...part(p.items.slice(n + 1))]; }
    } else {
      const words = bare(p.text), a = words.lastIndexOf('\n', s.from - 1) + 1, end = words.indexOf('\n', Math.max(s.from, s.to - 1)), z = end < 0 ? words.length : end;
      const part = (t: string) => (t.trim() ? [{ ...p, id: seq++, text: t.replace(/^\n+|\s+$/g, '') }] : []), lines: string[] = [];
      for (let x = a, l = words.slice(a, z).split('\n'), k = 0; k < l.length; x += l[k].length + 1, k++) lines.push(cut(p.text, x, x + l[k].length));
      first = a; done = as(lines, p.kind === kind ? 'text' : kind); next = [...part(cut(p.text, 0, a)), ...done, ...part(cut(p.text, z))];
    }
    if (!done.length) return;
    swap(p.id, next); setEdit(null);
    // For the dial the same words stay selected, when that is one place in the new piece.
    const d = done[0], many = isRows(p.kind), r = !isRows(d.kind) ? null : many ? d.items[p.items.filter((x) => x.t.trim()).findIndex((x) => x.id === s.row)] : d.items.length === 1 ? d.items[0] : undefined;
    const line = bare(many ? p.items.find((x) => x.id === s.row)!.t : p.text).slice(first), lead = d.kind === 'head' || r ? line.length - line.trimStart().length : 0;
    const before = many && d.kind === 'text' ? p.items.slice(0, p.items.findIndex((x) => x.id === s.row)).reduce((n, x) => n + bare(x.t).length + 1, 0) : 0;
    const from = Math.max(0, before + s.from - first - lead), to = from + s.to - s.from, room = r ? bare(r.t).length : r === null ? bare(d.text).length : -1;
    if (stay && done.length === 1 && d.kind !== 'code' && to <= room) keepPicked({ ...s, piece: d.id, row: r ? r.id : null, from, to });
    else caretNew(done[done.length - 1], 'end');
  };
  /** Where someone is typing, for the keys that need no selection. */
  const typingAt = (): Picked | null => {
    const el = document.activeElement, box = el?.closest<HTMLElement>('[data-piece]'), r = el?.closest<HTMLElement>('[data-row]');
    return box && el instanceof HTMLTextAreaElement && 'marked' in el.dataset && root.current?.contains(el) ? { piece: Number(box.dataset.piece), row: r ? Number(r.dataset.row) : null, from: el.selectionStart, to: el.selectionEnd, x: 0, top: 0, bottom: 0, left: 0, right: 0, mid: 0, tall: 0 } : null;
  };
  const frozen = React.useRef(false); frozen.current = linking;
  const held = React.useRef(false); // the button waits until the mouse has let go of the words
  React.useEffect(() => {
    const look = () => { if (!held.current && !frozen.current) setSel(root.current ? pickedIn(root.current) : null); };
    const down = () => { held.current = true; setSel(null); setLinking(false); }, up = () => { held.current = false; window.setTimeout(look); };
    document.addEventListener('selectionchange', look); document.addEventListener('pointerdown', down); document.addEventListener('pointerup', up); document.addEventListener('pointercancel', up);
    return () => { document.removeEventListener('selectionchange', look); document.removeEventListener('pointerdown', down); document.removeEventListener('pointerup', up); document.removeEventListener('pointercancel', up); };
  }, []);

  // ---------- the menu on the six dots ----------
  const [menu, setMenu] = React.useState<Menu | null>(null);
  const [menuOpen, setMenuOpen] = React.useState(false);
  const openMenu = (e: React.MouseEvent, piece: number, r: number | null) => {
    e.preventDefault(); e.stopPropagation();
    const g = e.currentTarget.getBoundingClientRect(), mouse = e.type === 'contextmenu' && e.clientX > 0;
    setMenu({ piece, row: r, x: mouse ? e.clientX : g.left, y: mouse ? e.clientY : g.bottom + 4 }); setMenuOpen(true);
  };
  const copy = (text: string, done: string) => { navigator.clipboard.writeText(text).catch(() => {}); showToast({ kind: 'ok', text: done, ms: 2000 }); };
  const copyPic = (file: string) => { copyPicture(file).then(() => showToast({ kind: 'ok', text: 'Picture copied', ms: 2000 }), () => showToast({ kind: 'bad', text: 'Couldn’t copy that picture' })); };
  const menuItems = (): (null | [React.ElementType, string, string, () => void])[] => {
    const p = menu && pieces.find((x) => x.id === menu.piece); if (!p || !menu) return [];
    if (menu.row !== null) {
      const n = p.items.findIndex((x) => x.id === menu.row), x = p.items[n]; if (!x) return [];
      const [lo, hi] = reach(p.items, x, stay || nested(p.items)), below = stay || nested(p.items) ? n + 1 : Math.min(n + 1, p.items.filter((y) => !y.done).length);
      const add = (to: number, y: Row) => put(p.id, { items: [...p.items.slice(0, to), y, ...p.items.slice(to)] });
      return ([
        p.kind === 'list' ? [CheckIcon, x.done ? 'Untick' : 'Tick', '', () => { tick(p, x.id); holdGrip(p.id, x.id); }] : false,
        [AddIcon, 'Add an item below', '', () => { add(below, row('', false, x.in)); want.current = { id: p.id, at: below }; }],
        x.t.trim() ? [CopyIcon, 'Copy', '', () => copy(bare(x.t).trim(), 'Item copied')] : false,
        x.t.trim() ? [DuplicateIcon, 'Duplicate', '', () => { glide(); add(n + 1, row(x.t, x.done, x.in)); holdGrip(p.id, x.id); }] : false,
        n > lo ? [UpIcon, 'Move up', os('Alt ↑'), () => moveRow(p, x.id, -1)] : false,
        n < hi - 1 ? [DownIcon, 'Move down', os('Alt ↓'), () => moveRow(p, x.id, 1)] : false,
        null, [DeleteIcon, 'Delete', '', () => removeRow(p, x.id)],
      ] as (false | null | [React.ElementType, string, string, () => void])[]).filter((q): q is null | [React.ElementType, string, string, () => void] => q !== false);
    }
    const i = at(p.id), lines = p.text.split('\n').filter((l) => l.trim());
    const turn = (x: Piece) => () => { swap(p.id, [x]); setEdit(null); holdGrip(x.id); };
    return ([
      full(p) ? [CopyIcon, 'Copy', '', () => (p.kind === 'image' ? copyPic(p.file) : copy(p.kind === 'code' ? p.text : plainWords(blockText(asBlock(p), true)), `${NAME[p.kind]} copied`))] : false,
      full(p) ? [DuplicateIcon, 'Duplicate', '', () => { const x = make(p.kind, { ...p, id: undefined, items: p.items.map((y) => row(y.t, y.done, y.in)) } as Partial<Piece>); x.id = seq++; glide(); swap(p.id, [p, x]); holdGrip(x.id); }] : false,
      p.kind === 'text' && lines.length === 1 ? [HeadIcon, 'Turn into a heading', '', turn(make('head', { text: lines[0].trim() }))] : false,
      ...(p.kind === 'head' && full(p) ? ([['large', 'Make it large'], [undefined, 'Make it medium'], ['small', 'Make it small']] as const).map(([size, name]): false | [React.ElementType, string, string, () => void] => (p.size !== size && [HeadIcon, name, '', turn(make('head', { text: p.text, size }))])) : []),
      ...([['list', SelectIcon, 'Turn into a list to tick'], ['dots', DotsIcon, 'Turn into bullets'], ['nums', NumsIcon, 'Turn into numbers']] as const).map(([k, I, name]) => (p.kind !== k && (p.kind === 'text' ? lines.length : isRows(p.kind) && full(p)) ? [I, name, '', turn(make(k, { items: p.kind === 'text' ? lines.map((l) => row(l.trim())) : p.items.map((y) => row(y.t, false, y.in)) }))] : false)),
      p.kind === 'text' && lines.length ? [QuoteIcon, 'Turn into a quote', '', turn(make('quote', { text: p.text }))] : false,
      p.kind === 'text' && lines.length ? [CodeIcon, 'Turn into code', '', turn(make('code', { text: bare(p.text) }))] : false,
      (isRows(p.kind) || p.kind === 'code' || p.kind === 'link' || p.kind === 'head' || p.kind === 'quote') && full(p) ? [TextInIcon, 'Turn into text', '', turn(make('text', { text: !isRows(p.kind) ? p.text : p.items.map((y) => y.t).filter((t) => t.trim()).join('\n') }))] : false,
      i > 0 ? [UpIcon, 'Move up', os('Alt Shift ↑'), () => movePiece(p.id, -1)] : false,
      shownOnes[shownOnes.length - 1].id !== p.id ? [DownIcon, 'Move down', os('Alt Shift ↓'), () => movePiece(p.id, 1)] : false,
      null, [DeleteIcon, 'Delete', '', () => removePiece(p.id)],
    ] as (false | null | [React.ElementType, string, string, () => void])[]).filter((q): q is null | [React.ElementType, string, string, () => void] => q !== false);
  };
  const tick = (p: Piece, id: number) => { glide(); put(p.id, { items: sink(p.items.map((x) => (x.id === id ? { ...x, done: !x.done } : x))) }); };

  // ---------- the page ----------
  const details = useDetails();
  const pick = React.useRef<PickNow | null>(null);
  const [asked, setAsked] = React.useState(false); // Show was agreed to once on this page
  // Ctrl B and the like, before the window's own shortcuts see them. Only while words are selected or being typed.
  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(MAC ? e.metaKey : e.ctrlKey || e.metaKey) || e.altKey || linking) return; // on a Mac Ctrl E and the like move the cursor
      const here = sel || typingAt(), k = `${e.shiftKey ? 'shift ' : ''}${/^Digit\d$/.test(e.code) ? e.code.slice(5) : e.key.toLowerCase()}`;
      const kind = ({ b: 'b', i: 'i', u: 'u', e: 'code', k: 'link', 'shift x': 's', 'shift h': 'mark' } as Record<string, Dress>)[k], to = ({ 'shift 6': 'code', 'shift 7': 'nums', 'shift 8': 'dots', 'shift 9': 'quote', 'shift 0': 'list' } as Record<string, Shape>)[k];
      const size = ({ 'shift 1': 'large', 'shift 2': 'medium', 'shift 3': 'small' } as Record<string, 'large' | 'medium' | 'small'>)[k];
      if (!here || (!kind && !to && !size)) return;
      e.preventDefault(); e.stopPropagation();
      if (size) shape('head', here, size === 'medium' ? undefined : size, true); else if (to) shape(to, here); else if (kind === 'link') { if (sel) setLinking(true); } else if (here.to > here.from) dress(kind, undefined, here);
    };
    document.addEventListener('keydown', onKey, true);
    return () => document.removeEventListener('keydown', onKey, true);
  });
  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || document.querySelector(small ? '[role=alertdialog],[role=menu]' : '[role=dialog],[role=alertdialog],[role=menu],[data-slot=popover-content]')) return;
      if (small) { if (e.key === 'Escape' || (e.key === 'Enter' && (e.ctrlKey || e.metaKey))) { e.preventDefault(); void done(); } return; }
      const el = document.activeElement as HTMLElement | null, typing = !!el && /^(INPUT|TEXTAREA)$/.test(el.tagName);
      if (e.key === 'Escape') { if (details.narrow && details.open) details.setOpen(false); else onBack(); }
      if (e.key === 'Enter' && (e.ctrlKey || e.metaKey) && !(el?.id === 'note-input')) { e.preventDefault(); onBack(); }
      if (it && document.activeElement === document.body && hits(e, 'remove')) { e.preventDefault(); onDelete(it); return; }
      const w = it && hits(e, 'labels', typing) ? 'labels' : it && hits(e, 'collections', typing) ? 'collections' : null;
      if (w) { e.preventDefault(); if (!details.open) details.setOpen(true); window.setTimeout(() => pick.current?.(w)); }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  });
  const secretTitle = hide && shown({ masked: true, bare: it?.bare }, title) !== title;
  const sum = kindsOf(pieces.map(asBlock)), contains = sum.has.map((k) => HAS[k]).join(', ') || 'Nothing yet';
  const words = [title, ...pieces.map((p) => (isRows(p.kind) ? p.items.map((i) => bare(i.t)).join(' ') : p.kind === 'secret' || p.kind === 'image' ? '' : p.kind === 'save' ? (p.save ? nameOf(p.save) : '') : p.kind === 'code' ? p.text : bare(p.text || blockText(asBlock(p), true))))].join(' ');
  const multi = pieces.length > 1, sources = prefs.sources && !small ? savesIn(textOf(pieces.filter((p) => p.kind !== 'secret'))) : [];
  // Out of the small window: write what is left first, so nothing typed is lost on the way.
  const flushed = async () => { await save(); return rec.current.id && pieces.some(full) ? rec.current.id : null; };
  const done = async () => small!.onDone(await flushed());
  const onMenu = small?.onMenu; React.useEffect(() => { if (!menuOpen || !onMenu) return; onMenu(true); return () => onMenu(false); }, [menuOpen]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <>
      {small ? <header className='flex h-9 flex-none items-center gap-2 pl-1'>
        <b className='min-w-0 flex-1 truncate font-semibold'>{opened ? 'Edit note' : 'New note'}</b>
        <span role='status' className='flex-none text-xs text-muted-foreground'>{blank ? 'Saves as you write' : state === 'saving' ? 'Saving…' : state === 'saved' ? 'Saved' : state === 'bad' ? 'Not saved' : ''}</span>
        {!hide && <Button variant='ghost' size='icon' className='pd-shelf-ctl' aria-label='Mask this note' title='Mask this note (hides what looks private)' onClick={() => maskIt(true)}><HideIcon /></Button>}
        <Button variant='ghost' size='icon' className='pd-shelf-ctl' aria-label='Open full size in Pandora' title='Open full size in Pandora' onClick={async () => small.onFull(await flushed())}><ArrowUpRightIcon /></Button>
        <Button title={os('Ctrl Enter')} onClick={done}>{opened ? 'Done' : 'Save'}</Button>
      </header> : <header className={`drag flex h-14 flex-none items-center gap-3 ${MAC ? 'pr-6' : 'pr-[136px]'}`}>
        <Crumbs icon={<BackIcon />} page={from} onPage={onBack} here={<span className='truncate'>{shown({ masked: hide, bare: it?.bare }, title.trim()) || (it ? shown(it, it.title) : 'New note')}</span>} />
        <span role='status' className='flex-none text-xs text-muted-foreground max-[760px]:sr-only'>{blank ? 'Saves as you write' : state === 'saving' ? 'Saving…' : state === 'saved' ? 'Saved' : state === 'bad' ? 'Not saved' : ''}</span>
        <div className='no-drag flex flex-none items-center gap-1'>
          <PinButton size='icon-lg' className='rounded-full' disabled={!it} on={!!it?.pinned} onChange={(to) => { if (it) pinSaves([it], to, showToast); }} />
          <Button variant='ghost' size='icon-lg' className={`rounded-full ${hide ? 'text-highlight' : ''}`} aria-pressed={hide} aria-label={hide ? 'Stop masking' : 'Mask this note'} title={hide ? 'Stop masking' : 'Mask this note (hides what looks private)'} onClick={() => maskIt(!hide)}>{hide ? <PadlockIcon /> : <HideIcon />}</Button>
          <Button variant='ghost' size='icon-lg' className='rounded-full' disabled={!pieces.some(full)} aria-label='Copy text' title='Copy text' onClick={() => { const f = pieces.filter(full), text = f.length === 1 && f[0].kind === 'code' ? f[0].text : copyText(textOf(pieces)); if (text) copy(text, 'Text copied'); else copyPic(f[0].file); }}><CopyIcon /></Button>
          <Button variant='ghost' size='icon-lg' className='rounded-full' disabled={!it} aria-label='Delete note' title='Move to Trash' onClick={() => { if (it) { rec.current.dirty = false; window.clearTimeout(rec.current.timer); rec.current.made = false; onDelete(it); } }}><DeleteIcon /></Button>
          <Button variant='ghost' size='icon-lg' className={`rounded-full ${details.open ? 'bg-foreground/10' : ''}`} aria-expanded={details.open} aria-label={details.open ? 'Collapse details' : 'Expand details'} title={details.open ? 'Collapse details' : 'Expand details'} onClick={() => details.setOpen(!details.open)}><DetailsIcon /></Button>
        </div>
      </header>}
      <div ref={details.ref} className='pd-page-body relative flex min-h-0 flex-1'>
        <div className='pd-thin min-w-0 flex-1 overflow-y-auto overflow-x-hidden [scrollbar-gutter:stable]' onDragEnter={hasFiles}
          onMouseDown={(e) => { // a press beside the words isn't leaving them: the cursor stays
            const f = document.activeElement, on = e.target as Element, side = e.currentTarget.getBoundingClientRect();
            if (e.button === 0 && f instanceof HTMLTextAreaElement && root.current?.contains(f) && !on.closest('textarea, input, button, a, img, video, [role], [tabindex="0"]') && e.clientX < side.left + e.currentTarget.clientWidth) e.preventDefault();
          }}
          onDragOver={(e) => { if (!hasFiles(e) || !root.current) return; e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; const to = landing(root.current, e.clientY); if (drop?.before !== to.before || drop?.y !== to.y) setDrop(to); }}
          onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setDrop(null); }}
          onDrop={(e) => { if (!hasFiles(e)) return; e.preventDefault(); setDrop(null); void addPictures([...e.dataTransfer.files], { before: drop ? drop.before : null }); }}>
          <div ref={root} data-fold='mid' tabIndex={-1} className={`pd-note relative mx-auto flex min-h-full w-full max-w-[840px] flex-col outline-none ${small ? 'pb-3 pl-[54px] pr-5 pt-4 [--pd-in:20px]' : 'px-[60px] pb-10 pt-12 [--pd-in:60px]'}`} onPointerDown={() => setSlash(null)}>
            <textarea ref={titleRef} rows={1} spellCheck={prefs.spell} aria-label='Title' placeholder='Untitled' maxLength={200} value={secretTitle ? shown({ masked: true, bare: it?.bare }, title) : title} readOnly={secretTitle}
              onChange={(e) => { setTitle(e.target.value.replace(/\n/g, ' ')); touch(); }}
              onKeyDown={(e) => { if (plainEnter(e) || (e.key === 'ArrowDown' && e.currentTarget.selectionStart === title.length)) { e.preventDefault(); caret(pieces[0].id, e.key === 'Enter' && pieces[0].kind === 'text' ? 'end' : 'start'); } }}
              className={`flex-none font-heading font-bold tracking-tight placeholder:text-foreground/20 ${small ? 'mb-2 text-xl leading-7' : 'mb-4 text-[34px] leading-[44px]'}`} />
            {it && !small && <TopLine it={it} info={info} writer={prefs.writer} />}
            {waiting.length > 0 && <div className='mb-6 flex flex-col gap-2'>{waiting.map((s) => <Suggested key={s.id} s={s} onAccept={() => accept(s.id)} onSkip={() => { void api.notes.skip(s.id); }} />)}</div>}

            <Reorder.Group as='div' axis='y' values={shownOnes.map((p) => p.id)} onReorder={(ids: number[]) => change(ids.flatMap((id) => groups.find((g) => g[0].id === id)!))} className='flex flex-col gap-3.5'>
              {shownOnes.map((p) => (
                <PieceBox key={p.id} p={p} multi={multi} gliding={gliding} lit={menuOpen && menu?.piece === p.id && menu.row === null} onDragging={dragging}
                  onMenu={(e) => openMenu(e, p.id, null)} onMove={(d) => movePiece(p.id, d)}>
                  {p.kind === 'text' ? (
                    <TextPiece p={p} typing={edit === p.id || !p.text.trim()} hint={blank ? 'Write or paste anything, or press / to add a picture, a list and more' : edit === p.id || !multi ? 'Write, or press / to add a picture, a list and more' : ''}
                      slash={slash?.piece === p.id ? slash : null} setSlash={setSlash}
                      onEdit={(pos) => caret(p.id, pos)} onFocus={() => setEdit(p.id)}
                      onBlur={() => {
                        setEdit((x) => (x === p.id ? null : x)); setSlash(null);
                        if (hide && findSecrets(p.text).length) { quiet.current = true; setPieces((ps) => ps.flatMap((x) => (x.id === p.id ? toPieces(toBlocks(x.text, { hide: hidden })) : [x]))); }
                      }}
                      onText={(t) => put(p.id, { text: t })} onInsert={(a, k, z) => insert(p, a, k, z)} onPicture={(pos) => choose({ piece: p.id, at: pos })} onLift={(e) => lift(e, p)}
                      onUp={() => near(p.id, -1)} onDown={pieces[at(p.id) + 1] ? () => near(p.id, 1) : undefined}
                      onJoin={() => {
                        const up = pieces[at(p.id) - 1]; if (!up) return false;
                        if (up.kind === 'text') { const n = bare(up.text).length; change(pieces.filter((x) => x.id !== p.id).map((x) => (x.id === up.id ? { ...up, text: up.text + (p.text ? `\n${p.text}` : '') } : x))); caret(up.id, n); return true; }
                        if (!p.text.trim()) { change(pieces.filter((x) => x.id !== p.id)); setEdit(null); caret(up.id); return true; }
                        return false;
                      }} />
                  ) : isRows(p.kind) ? (
                    <ListPiece p={p} stay={stay || nested(p.items)} hideDone={prefs.done === 'hide'} onKind={(kind, items) => put(p.id, { kind, items })} gliding={gliding} menuRow={menuOpen && menu?.piece === p.id ? menu.row : null} onDragging={dragging}
                      onItems={(items) => put(p.id, { items })} onTick={(id) => tick(p, id)} onMenu={(e, id) => openMenu(e, p.id, id)} onMove={(id, d, keep) => moveRow(p, id, d, keep)}
                      onLift={(e) => lift(e, p)} onUp={() => near(p.id, -1)} onDown={() => near(p.id, 1)} onAt={(n) => { want.current = { id: p.id, at: n }; poke(); }}
                      onOut={() => {
                        // Enter on an empty item ends the list and carries on in text below it.
                        const i = at(p.id), rest = p.items.filter((x) => x.t.trim()), nx = pieces[i + 1], t = nx?.kind === 'text' ? null : make('text');
                        change([...pieces.slice(0, i), ...(rest.length ? [{ ...p, items: rest }] : []), ...(t ? [t] : []), ...pieces.slice(i + 1)]);
                        if (t) caretNew(t); else caret(nx.id, 'start');
                      }}
                      onEmpty={() => { const t = make('text'); swap(p.id, [t]); caretNew(t); }} />
                  ) : p.kind === 'head' ? (
                    <HeadRow level={levelOf(p)} words={bare(p.text)} folded={folded.has(p.id)} under={groupsOf(pieces, new Set([p.id])).find((g) => g[0].id === p.id)!.length - 1} onFold={() => fold(p.id)}><MarkedBox raw={p.text} aria-label='Heading' placeholder='Heading' data-first className={`font-heading font-bold tracking-tight ${small ? (p.size === 'large' ? 'text-[20px] leading-7' : p.size === 'small' ? 'text-[15px] leading-6' : 'text-[17px] leading-6') : 'pd-n-head'}`} data-size={p.size}
                      onRaw={(raw) => put(p.id, { text: raw.replace(/\n/g, ' ') })}
                      onKeyDown={(e) => {
                        if (lift(e, p)) return;
                        const f = e.currentTarget, a = f.selectionStart, none = a === f.selectionEnd;
                        if (plainEnter(e)) {
                          fold(p.id, false); e.preventDefault(); const rest = cut(p.text, f.selectionEnd).trimStart(), nx = pieces[at(p.id) + 1];
                          if (!full(p)) { const t = make('text'); swap(p.id, [t]); caretNew(t); return; }
                          if (!rest && nx?.kind === 'text') { caret(nx.id, 'start'); return; }
                          const t = make('text', { text: rest }); swap(p.id, [{ ...p, text: cut(p.text, 0, a).trimEnd() }, t]); caretNew(t);
                        } else if (e.key === 'Backspace' && none && a === 0) { e.preventDefault(); const t = make('text', { text: p.text }); swap(p.id, [t]); caretNew(t); }
                        else if (e.key === 'ArrowUp' && none && a === 0) { e.preventDefault(); near(p.id, -1); }
                        else if (e.key === 'ArrowDown' && none && a === f.value.length) { e.preventDefault(); near(p.id, 1); }
                      }} /></HeadRow>
                  ) : p.kind === 'quote' ? (
                    <div className='pd-quote pl-4!'><MarkedBox raw={p.text} aria-label='Quote' placeholder='Quote' data-first className='pd-n-text'
                      onRaw={(raw) => put(p.id, { text: raw })}
                      onKeyDown={(e) => {
                        if (lift(e, p)) return;
                        const f = e.currentTarget, a = f.selectionStart, none = a === f.selectionEnd, words = f.value;
                        // Enter on an empty last line leaves the quote.
                        if (plainEnter(e) && none && a === words.length && (!words.trim() || words.endsWith('\n'))) {
                          e.preventDefault(); const nx = pieces[at(p.id) + 1], text = p.text.replace(/\s+$/, '');
                          if (text && nx?.kind === 'text') { put(p.id, { text }); caret(nx.id, 'start'); return; }
                          const t = make('text'); swap(p.id, [...(text ? [{ ...p, text }] : []), t]); caretNew(t);
                        } else if (e.key === 'Backspace' && none && a === 0) { e.preventDefault(); const t = make('text', { text: p.text }); swap(p.id, [t]); caretNew(t); }
                        else if (e.key === 'ArrowUp' && none && a === 0) { e.preventDefault(); near(p.id, -1); }
                        else if (e.key === 'ArrowDown' && none && a === words.length) { e.preventDefault(); near(p.id, 1); }
                      }} /></div>
                  ) : p.kind === 'image' ? (
                    <div onContextMenu={(e) => openMenu(e, p.id, null)}>
                      <PicturePiece pic={p} small={!!small} veiled={hide && !picsShown} onShow={showPics} onRemove={() => removePiece(p.id)} onUp={() => near(p.id, -1)} onDown={() => near(p.id, 1)}
                        onEnter={() => { const nx = pieces[at(p.id) + 1]; if (nx?.kind === 'text') caret(nx.id, 'start'); else { const t = make('text'); swap(p.id, [p, t]); caretNew(t); } }} />
                    </div>
                  ) : p.kind === 'save' || (p.kind === 'link' && multi && linkOf(p.text)) ? (
                    (() => {
                      const m = { onRemove: () => removePiece(p.id), onUp: () => near(p.id, -1), onDown: () => near(p.id, 1), onEnter: () => {} };
                      return p.kind === 'link' ? <LinkCard key={p.text} url={linkOf(p.text)!} {...m} />
                        : <SaveBlock id={p.save} small={!!small} {...m} onPick={(id) => { const nx = pieces[at(p.id) + 1], t = nx?.kind === 'text' ? null : make('text'); swap(p.id, [{ ...p, save: id }, ...(t ? [t] : [])]); if (t) caretNew(t); else caret(nx.id, 'start'); }} onEmpty={() => { const t = make('text'); swap(p.id, [t]); caretNew(t); }} />;
                    })()
                  ) : p.kind === 'code' ? (
                    <CodePiece p={p} onChange={(o) => put(p.id, o)} onLift={(e) => lift(e, p)} onUp={() => near(p.id, -1)} onDown={() => near(p.id, 1)} onEmpty={() => { const t = make('text'); swap(p.id, [t]); caretNew(t); }} />
                  ) : p.kind === 'colour' ? (
                    <ColourPiece p={p} big={!multi} onCols={(cols) => put(p.id, { cols })} onUp={() => near(p.id, -1)} onDown={() => near(p.id, 1)} onCopy={copy} onEmpty={() => { const t = make('text'); swap(p.id, [t]); caretNew(t); }} />
                  ) : p.kind === 'link' ? (
                    <div className='flex items-center gap-2'>
                      <label className='flex h-11 min-w-0 flex-1 items-center gap-2.5 rounded-full border border-foreground/10 bg-background px-4 focus-within:border-foreground/25'>
                        <LinkIcon className='size-4 flex-none text-muted-foreground' />
                        <input data-first type='text' spellCheck={false} aria-label='Link' placeholder='Paste a link' value={p.text} onChange={(e) => put(p.id, { text: e.target.value })}
                          onKeyDown={(e) => { if (plainEnter(e) || e.key === 'ArrowDown') { e.preventDefault(); near(p.id, 1); } else if (e.key === 'ArrowUp') near(p.id, -1); else if (e.key === 'Backspace' && !p.text) { e.preventDefault(); const t = make('text'); swap(p.id, [t]); caretNew(t); } }}
                          className='text-[15px]' />
                      </label>
                      {linkOf(p.text) && <Button size='lg' onClick={() => api.openExternal(linkOf(p.text)!)}>Open<ExternalIcon data-icon='inline-end' /></Button>}
                    </div>
                  ) : (
                    <div className='flex max-w-[480px] flex-col gap-3'>{p.lines.flatMap((l) => secretRows(l, hidden)).map((r, n) => <SecretRow key={n} {...r} ask={!asked} onAsked={() => setAsked(true)} />)}</div>
                  )}
                </PieceBox>
              ))}
            </Reorder.Group>

            <div aria-hidden className={`flex-1 cursor-text ${small ? 'min-h-4' : 'min-h-16'}`} onClick={tail} />
            <div className={small ? 'flex flex-none items-center gap-3' : '@container flex flex-none flex-col gap-2.5'}>
              <span className='flex-none text-sm text-muted-foreground'>{blank ? 'Start with' : 'Add'}</span>
              <div className={`grid w-fit justify-items-stretch ${small ? 'gap-1.5' : 'gap-2'} ${blank ? 'grid-cols-[repeat(3,auto)] @min-[640px]:grid-cols-[repeat(5,auto)]' : 'grid-cols-[repeat(3,auto)] @min-[640px]:grid-cols-[repeat(4,auto)]'}`}>
                {[...ADDS.filter(([k]) => k !== 'nums' && (blank || k !== 'quote')), ...(blank ? [['link', 'Link', '', LinkIcon] as typeof ADDS[number]] : [])].map(([k, name, , Icon]) => (
                  <Button key={k} variant={blank && pieces[0].kind === k ? 'default' : 'secondary'} size={small ? 'sm' : blank ? 'default' : 'lg'} className='justify-start' aria-pressed={blank ? pieces[0].kind === k : undefined} onClick={() => (blank ? start(k) : addEnd(k))}><Icon data-icon='inline-start' />{name}</Button>
                ))}
              </div>
            </div>
            {sources.length > 0 && <div className='order-none mt-4'><Sources ids={sources} /></div>}
            {sel && !slash && !linking && prefs.bar && prefs.style === 'dial' && <Dial at={sel} words={bare(rawOf(sel)).slice(sel.from, sel.to)} shape={pieces.find((x) => x.id === sel.piece)?.kind || 'text'} size={pieces.find((x) => x.id === sel.piece)?.size}
              isOn={(k, tint) => isOn(sel, k, tint)} onDress={(k, tint) => dress(k, tint)} onShape={(k, size) => shape(k, sel, size, true)} onLink={() => setLinking(true)} />}
            {sel && !slash && ((prefs.bar && prefs.style === 'bar' && prefs.off.length < prefs.tools.length) || linking) && <FormatBar at={sel} isOn={(k) => isOn(sel, k)} shape={pieces.find((x) => x.id === sel.piece)?.kind || 'text'} url={linkAt(rawOf(sel), sel.from, sel.to)}
              linking={linking} onDress={(k) => dress(k)} onShape={(k) => shape(k)} onLinking={(on) => { setLinking(on); if (!on) keepPicked(sel); }} onLink={(url) => dress('link', url || undefined)} />}
            {it && asking && <div className='absolute left-[var(--pd-in)] z-[8] max-w-[calc(100%-var(--pd-in)-8px)]' style={{ top: askAt + 8 }} ref={seen} onPointerDown={(e) => e.stopPropagation()}><div className={`${ASK_FRAME} max-w-full`}><MaskAsk it={it} ask={asking} plain live onGone={() => { wasAsked(it); setAsking(null); }} /></div></div>}
            {drop && <LandingLine y={drop.y} />}
            <input ref={chooser} type='file' accept='image/png,image/jpeg,image/gif,image/webp,image/bmp,image/avif' multiple hidden aria-hidden tabIndex={-1} onChange={(e) => { const f = [...(e.target.files || [])]; e.target.value = ''; onAway?.(false); if (f.length) void addPictures(f, chosenFor.current); }} />
            <span className='sr-only' role='status'>{reading ? 'Adding the picture' : say}</span>
          </div>
        </div>
        {!small && details.narrow && details.open && <button type='button' aria-label='Collapse the details' onClick={() => details.setOpen(false)} className='pd-fade-in absolute inset-0 z-[5] cursor-default bg-black/45' />}
        {!small && details.open && (it
          ? <ItemAside key={it.id} it={it} lib={lib} all={all} narrow={details.narrow} words={words} contains={contains} pickRef={pick} showToast={showToast} />
          : (
            <aside aria-label='Details' className={`flex w-80 max-w-full flex-none flex-col gap-4 border-l border-divider px-5 pt-4 ${details.narrow ? 'absolute inset-y-0 right-0 z-[6] bg-[var(--pd-page)] shadow-2xl' : ''}`}>
              <span className='flex min-h-9 items-center text-sm font-medium text-muted-foreground'>Details</span>
              <p className='m-0 text-sm leading-5 text-muted-foreground'>{into ? `Saves into ${labelOf(into)}. ` : ''}Collections and the rest show here once you’ve written something.</p>
            </aside>
          ))}
      </div>

      <DropdownMenu open={menuOpen} onOpenChange={(o) => setMenuOpen(o)}>
        {menu && (
          <DropdownMenuContent aria-label={menu.row === null ? 'Piece options' : 'Item options'} className='w-60' align='start' sideOffset={0}
            anchor={{ getBoundingClientRect: () => new DOMRect(menu.x, menu.y, 0, 0) }}
            finalFocus={() => (want.current ? false : root.current?.querySelector<HTMLElement>(`[data-piece="${menu.piece}"] ${menu.row !== null ? `[data-row="${menu.row}"] ` : ''}[data-grip]`) || false)}>
            {menuItems().map((m, k) => (m
              ? <DropdownMenuItem key={m[1]} variant={m[1] === 'Delete' ? 'destructive' : 'default'} onClick={m[3]}>{React.createElement(m[0])}{m[1]}{m[2] && <DropdownMenuShortcut>{m[2]}</DropdownMenuShortcut>}</DropdownMenuItem>
              : <DropdownMenuSeparator key={k} />))}
          </DropdownMenuContent>
        )}
      </DropdownMenu>
    </>
  );
}

// ---------- one piece, with its handle ----------
type Drag = (on: boolean) => void;
function useGrip(onDragging: Drag) {
  const controls = useDragControls();
  const moved = React.useRef(false);
  return {
    item: {
      dragListener: false, dragControls: controls,
      onDragStart: () => { moved.current = true; onDragging(true); },
      onDragEnd: () => { window.setTimeout(() => onDragging(false), 260); window.setTimeout(() => { moved.current = false; }, 0); },
    },
    down: (e: React.PointerEvent) => { if (e.button === 0) { moved.current = false; controls.start(e); } },
    clicked: () => !moved.current,
  };
}
const still = (gliding: boolean) => ({ layout: { duration: gliding ? 0.18 : 0, ease: [0.22, 1, 0.36, 1] as const } });

function Grip({ label, lit, className, onDown, onMenu, onNudge }: { label: string; lit: boolean; className: string; onDown: (e: React.PointerEvent) => void; onMenu: (e: React.MouseEvent) => void; onNudge: (d: 1 | -1) => void }) {
  return (
    <button type='button' data-grip data-lit={lit || undefined} aria-haspopup='menu' aria-label={`Move ${label}, drag, use the arrow keys, or press Enter for more`} title='Drag to move, click for more'
      onPointerDown={onDown} onClick={onMenu} onContextMenu={onMenu}
      onKeyDown={(e) => { if (/^Arrow(Up|Down)$/.test(e.key)) { e.preventDefault(); onNudge(e.key === 'ArrowDown' ? 1 : -1); } }}
      className={`pd-grip absolute flex h-7 w-6 cursor-grab touch-none items-center justify-center rounded-lg text-muted-foreground outline-none hover:bg-foreground/10 hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 active:cursor-grabbing ${className}`}>
      <GripIcon className='size-4' />
    </button>
  );
}

const GRIP_TOP: Record<BlockKind, string> = { text: 'pd-grip-text -left-8', list: 'pd-grip-row -left-[52px]', dots: 'pd-grip-row -left-[52px]', nums: 'pd-grip-row -left-[52px]', quote: 'pd-grip-text -left-8', code: 'top-2 -left-8', colour: 'top-2 -left-8', link: 'top-2 -left-8', secret: 'top-7 -left-8', head: 'top-0 -left-8', image: 'top-2 -left-8', save: 'top-2 -left-8' };
function PieceBox({ p, multi, gliding, lit, onDragging, onMenu, onMove, children }: { p: Piece; multi: boolean; gliding: boolean; lit: boolean; onDragging: Drag; onMenu: (e: React.MouseEvent) => void; onMove: (d: 1 | -1) => void; children: React.ReactNode }) {
  const g = useGrip(onDragging);
  return (
    <Reorder.Item as='div' value={p.id} {...g.item} layout='position' transition={still(gliding)} whileDrag={{ zIndex: 3 }} data-piece={p.id} data-kind={p.kind} className='pd-piece relative'>
      {multi && <Grip label={NAME[p.kind].toLowerCase()} lit={lit} className={GRIP_TOP[p.kind]} onDown={g.down} onMenu={(e) => { if (e.type === 'contextmenu' || g.clicked()) onMenu(e); }} onNudge={onMove} />}
      {children}
    </Reorder.Item>
  );
}

// ---------- a heading, which folds what is under it ----------
function HeadRow({ level, words, folded, under, onFold, children }: { level: number; words: string; folded: boolean; under: number; onFold: () => void; children: React.ReactNode }) {
  return (
    <div className='group/head flex items-start gap-2'>
      <div role='heading' aria-level={level + 1} className='min-w-0 flex-1'>{children}</div>
      {under > 0 && <Button variant='ghost' size='sm' aria-expanded={!folded} aria-label={`${folded ? 'Unfold' : 'Fold'} ${words || 'this section'}`} title={folded ? 'Show this section' : 'Fold this section'} onClick={onFold}
        className={`h-7 flex-none rounded-full px-2 text-xs text-muted-foreground transition-opacity ${folded ? '' : 'opacity-0 focus-visible:opacity-100 group-focus-within/head:opacity-100 group-hover/head:opacity-100'}`}>{folded && `${under} folded`}<ChevronDownIcon className={`size-4 transition-transform ${folded ? '-rotate-90' : ''}`} /></Button>}
    </div>
  );
}

// ---------- text ----------
/** The popover comes into view when it opens under the last line of the page. */
const seen = (el: HTMLElement | null) => { if (el && !el.dataset.seen) { el.dataset.seen = ''; el.scrollIntoView({ block: 'nearest' }); } };
/** Where the last of these private words ends, from the top of the page. */
function underWords(root: HTMLElement, pieces: Piece[], ask: Part[]): number | null {
  const top = root.getBoundingClientRect().top; let y: number | null = null;
  for (const p of pieces) {
    const text = textOf([p]), el = root.querySelector<HTMLElement>(`[data-piece="${p.id}"]`); if (!el) continue;
    for (const { value } of ask) {
      if (!text.includes(value)) continue;
      const box = el.querySelector('textarea'), last = value.split('\n').pop()!; let at = el.getBoundingClientRect().bottom;
      if (p.kind === 'text' && box) { const to = box.value.lastIndexOf(value); if (to >= 0) at = box.getBoundingClientRect().top + caretAt(box, to + value.length).y; }
      else if (p.kind === 'text') {
        const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
        for (let n = walk.nextNode(); n; n = walk.nextNode()) { const from = n.textContent!.lastIndexOf(last); if (from >= 0) { const r = document.createRange(); r.setStart(n, from); r.setEnd(n, from + last.length); at = r.getBoundingClientRect().bottom; } }
      }
      y = Math.max(y ?? 0, at - top);
    }
  }
  return y;
}
function TextPiece({ p, typing, hint, slash, setSlash, onEdit, onFocus, onBlur, onText, onInsert, onPicture, onLift, onUp, onDown, onJoin }: {
  p: Piece; typing: boolean; hint: string; slash: Slash | null; setSlash: (s: Slash | null) => void;
  onEdit: (pos: number) => void; onFocus: () => void; onBlur: () => void; onText: (t: string) => void; onInsert: (before: string, add: Piece[], after: string) => void;
  /** choose a picture for this place in the words */ onPicture: (pos: number) => void;
  onLift: (e: React.KeyboardEvent<HTMLTextAreaElement>) => boolean; onUp: () => void; onDown?: () => void; onJoin: () => boolean;
}) {
  const words = bare(p.text), read = React.useRef<HTMLDivElement>(null);
  useBold(read, typing ? '' : p.text);
  const adds = slash ? ADDS.filter((a) => found(a, slash.word)) : [];
  const pick = (kind: BlockKind) => {
    if (!slash) return;
    const a = cut(p.text, 0, slash.at), z = cut(p.text, slash.at + 1 + slash.word.length);
    if (kind === 'image') { setSlash(null); onText(a + z); onPicture(slash.at); } else onInsert(a, [make(kind)], z);
  };
  const type = 'pd-n-text';
  if (!typing) return (
    <>
      <div ref={read} role='group' tabIndex={0} data-read={words.length} aria-label='Text. Press Enter to edit' className={`${type} cursor-text whitespace-pre-wrap rounded-md outline-none [overflow-wrap:anywhere] focus-visible:ring-3 focus-visible:ring-ring/50`}
        onClick={(e) => {
          if (window.getSelection()?.toString()) return; // selecting words to copy, not placing the caret
          const r = document.caretRangeFromPoint(e.clientX, e.clientY);
          onEdit(r && e.currentTarget.contains(r.startContainer) ? wordAt(e.currentTarget, r.startContainer, r.startOffset, true) : words.length);
        }}
        onKeyDown={(e) => { if (plainEnter(e) && e.target === e.currentTarget) { e.preventDefault(); onEdit(words.length); } }}><Inked raw={p.text} live /></div>
    </>
  );
  return (
    <>
      <MarkedBox data-first aria-label='Text' placeholder={hint} raw={p.text} onFocus={onFocus} onBlur={onBlur} className={type}
        onPaste={(e) => {
          // Pasted lists, code and colours arrive as pieces when they land on an empty line.
          const got = e.clipboardData.getData('text/plain').replace(/\r\n/g, '\n'); if (!got.trim()) return;
          const f = e.currentTarget, a = cut(p.text, 0, f.selectionStart), z = cut(p.text, f.selectionEnd);
          if (a.slice(a.lastIndexOf('\n') + 1).trim() || z.split('\n')[0].trim()) return;
          const b = toBlocks(got); if (b.length === 1 && b[0].kind === 'link') { if (!LONE.test(got) || !(a + z).trim()) return; e.preventDefault(); onInsert(a, [...toPieces(b), make('text')], z); return; } // alone on its line: a card
          if (!/==|\*\*|~~|`|\]\(|\[\[|(^|\s)[*_]\S/.test(got) && b.every((x) => x.kind === 'text')) return;
          e.preventDefault(); onInsert(a, toPieces(b), z);
        }}
        onRaw={(raw, t, pos) => {
          const pre = t.slice(0, pos), line = pre.slice(pre.lastIndexOf('\n') + 1), head = cut(raw, 0, pre.length - line.length), rest = () => cut(raw, pos);
          if (/^(- )?\[ ?\] $/.test(line)) { onInsert(head, [make('list')], rest()); return; }
          const sized = ({ '# ': 'large', '## ': undefined, '### ': 'small' } as const);
          if (line in sized && t.length > words.length) { const nl = t.indexOf('\n', pos); onInsert(head, [make('head', { size: sized[line as '# '], text: cut(raw, pos, nl < 0 ? undefined : nl).trim() })], nl < 0 ? '' : cut(raw, nl + 1)); return; }
          const rows = ({ '- ': 'dots', '* ': 'dots', '• ': 'dots', '1. ': 'nums', '1) ': 'nums', '> ': 'quote' } as Record<string, 'dots' | 'nums' | 'quote'>)[line];
          if (rows && t.length > words.length) {
            const nl = t.indexOf('\n', pos), said = cut(raw, pos, nl < 0 ? undefined : nl).trim();
            onInsert(head, [make(rows, rows === 'quote' ? { text: said } : { items: [row(said)] })], nl < 0 ? '' : cut(raw, nl + 1)); return;
          }
          if (line === '```') { onInsert(head, [make('code')], rest()); return; }
          const m = /(?:^|\s)\/([a-z]*)$/i.exec(pre), word = m ? m[1].toLowerCase() : '';
          const f = document.activeElement;
          if (m && f instanceof HTMLTextAreaElement && ADDS.some((x) => found(x, word))) { const c = caretAt(f); setSlash({ piece: p.id, at: pos - word.length - 1, word, n: 0, x: Math.max(0, Math.min(c.x, f.offsetWidth - 244)), y: c.y + 4 }); }
          else if (slash) setSlash(null);
          onText(raw);
        }}
        onKeyDown={(e) => {
          if (slash && adds.length) {
            if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); setSlash({ ...slash, n: (slash.n + (e.key === 'ArrowDown' ? 1 : -1) + adds.length) % adds.length }); return; }
            if (plainEnter(e) || e.key === 'Tab') { e.preventDefault(); pick(adds[slash.n][0]); return; }
            if (e.key === 'Escape') { e.preventDefault(); setSlash(null); return; }
          }
          if (onLift(e)) return;
          const f = e.currentTarget, a = f.selectionStart, none = a === f.selectionEnd;
          if (e.key === 'Backspace' && none && a === 0) { if (onJoin()) e.preventDefault(); }
          else if (e.key === 'ArrowUp' && none && a === 0) { e.preventDefault(); onUp(); }
          else if (e.key === 'ArrowDown' && none && a === f.value.length && onDown) { e.preventDefault(); onDown(); }
        }} />
      {slash && adds.length > 0 && (
        <div role='listbox' aria-label='Add' style={{ left: slash.x, top: slash.y }} className='pd-pop-in absolute z-[7] flex w-60 flex-col rounded-2xl border border-foreground/10 bg-popover p-1 shadow-lg ring-1 ring-black/50'>
          {adds.map(([k, name, about, Icon], n) => (
            <button key={k} type='button' role='option' aria-selected={n === slash.n} onMouseDown={(e) => e.preventDefault()} onMouseEnter={() => setSlash({ ...slash, n })} onClick={() => pick(k)}
              className={`flex h-9 items-center gap-2.5 rounded-xl px-2.5 text-sm ${n === slash.n ? 'bg-foreground/10' : ''}`}><Icon className='size-4 text-muted-foreground' /><span className='flex-1 text-left'>{name}</span><span className='text-xs text-muted-foreground'>{about}</span></button>
          ))}
        </div>
      )}
    </>
  );
}

// ---------- list ----------
type RowsProps = {
  p: Piece; /** finished items keep their place */ stay: boolean; hideDone: boolean; onKind: (kind: BlockKind, items: Row[]) => void; gliding: boolean; menuRow: number | null; onDragging: Drag; onItems: (items: Row[]) => void; onTick: (id: number) => void; onMenu: (e: React.MouseEvent, id: number) => void;
  onMove: (id: number, d: 1 | -1, keep?: () => void) => void; onLift: (e: React.KeyboardEvent<HTMLTextAreaElement>) => boolean; onUp: () => void; onDown: () => void; onAt: (n: number) => void; onOut: () => void; onEmpty: () => void;
};
function ListPiece(q: RowsProps) {
  const { p } = q, [all, setAll] = React.useState(false);
  const away = q.hideDone && !all && p.kind === 'list' ? p.items.filter((x) => x.done) : [], here = away.length ? p.items.filter((x) => !x.done) : p.items, done = p.items.filter((x) => x.done).length, nos = numbers(p.items, p.from);
  return (
    <>
      <Reorder.Group as={p.kind === 'nums' ? 'ol' : 'ul'} axis='y' values={here.map((x) => x.id)} onReorder={(ids: number[]) => q.onItems(sink([...ids.map((id) => p.items.find((x) => x.id === id)!), ...away]))} className='m-0 flex list-none flex-col p-0'>
        {here.map((x, n) => <ListRow key={x.id} x={x} n={n} count={here.length} no={nos[p.items.indexOf(x)]} {...q} />)}
      </Reorder.Group>
      {q.hideDone && p.kind === 'list' && done > 0 && <Button variant='ghost' size='sm' className='-ml-1 mt-0.5 h-7 rounded-full px-2.5 text-xs text-muted-foreground' aria-expanded={all} onClick={() => setAll(!all)}><CheckIcon data-icon='inline-start' />{all ? 'Hide finished' : `${done} finished`}</Button>}
    </>
  );
}
function ListRow({ x, n, no, count, p, stay, onKind, gliding, menuRow, onDragging, onItems, onTick, onMenu, onMove, onLift, onUp, onDown, onAt, onOut, onEmpty }: RowsProps & { x: Row; n: number; /** its number */ no: number; count: number }) {
  const g = useGrip(onDragging), words = bare(x.t);
  const open = p.items.filter((y) => !y.done).length, ticks = p.kind === 'list';
  return (
    <Reorder.Item as='li' value={x.id} {...g.item} style={x.in ? { marginLeft: x.in * 28 - 10 } : undefined} layout='position' transition={still(gliding)} whileDrag={{ zIndex: 2, backgroundColor: 'var(--secondary)', boxShadow: '0 8px 20px rgb(0 0 0 / .35)' }} data-row={x.id} className='pd-row relative -ml-2.5 flex items-start rounded-[18px]'>
      <Grip label={words || `item ${n + 1}`} lit={menuRow === x.id} className='pd-grip-row -left-[18px]' onDown={g.down} onMenu={(e) => { if (e.type === 'contextmenu' || g.clicked()) onMenu(e, x.id); }} onNudge={(d) => onMove(x.id, d)} />
      {!ticks ? <span aria-hidden className='pd-n-row flex h-[calc(var(--n-row)+6px)] w-9 flex-none items-center justify-center tabular-nums text-muted-foreground'>{p.kind === 'dots' ? <i className='size-1.5 rounded-full bg-current' /> : `${no}.`}</span>
        : <button type='button' role='checkbox' aria-checked={x.done} aria-label={words || `Item ${n + 1}`} onClick={() => onTick(x.id)} className='flex h-[calc(var(--n-row)+6px)] w-9 flex-none items-center justify-center rounded-full outline-none hover:bg-foreground/[0.07] focus-visible:ring-3 focus-visible:ring-ring/50'><TickBox on={x.done} /></button>}
      <MarkedBox data-item={n} aria-label={`Item ${n + 1}`} placeholder={n ? 'Next item' : 'First item'} raw={x.t} wrap='ml-1 mr-3 flex-1'
        className={`pd-n-row py-[3px] ${x.done ? '!text-muted-foreground line-through' : ''}`}
        onRaw={(raw, t) => (!ticks && /^\[ ?\] $/.test(t) ? onKind('list', p.items.map((y) => (y.id === x.id ? { ...y, t: '' } : y))) : onItems(p.items.map((y) => (y.id === x.id ? { ...y, t: raw.replace(/\n/g, ' ') } : y))))}
        onPaste={(e) => {
          const got = e.clipboardData.getData('text/plain').split(/\r?\n/).map((l) => ({ t: l.replace(/^\s*(?:[-*•]\s+(?:\[[ xX]\]\s*)?|\[[ xX]\]\s+|\d+[.)]\s+)/, '').trim(), done: /^\s*(?:[-*•]\s+)?\[[xX]\]/.test(l) })).filter((l) => l.t);
          if (got.length < 2) return;
          e.preventDefault(); const f = e.currentTarget, first = retype(x.t, words.slice(0, f.selectionStart) + got[0].t + words.slice(f.selectionEnd));
          onItems(sink(p.items.flatMap((y) => (y.id === x.id ? [{ ...y, t: first, done: y.done || (ticks && !x.t && got[0].done) }, ...got.slice(1).map((l) => row(l.t, ticks && l.done))] : [y]))));
        }}
        onKeyDown={(e) => {
          if (onLift(e)) return;
          const f = e.currentTarget, a = f.selectionStart, none = a === f.selectionEnd;
          if (plainEnter(e)) {
            e.preventDefault(); if (!x.t.trim()) { onOut(); return; }
            // Enter in the middle splits the item; at the end it starts the next one.
            const split = none && a > 0 && a < words.length && !x.done, to = x.done && !stay ? open : n + 1;
            const items = p.items.map((y) => (y.id === x.id && split ? { ...y, t: cut(x.t, 0, a).trimEnd() } : y));
            onItems([...items.slice(0, to), row(split ? cut(x.t, a).trimStart() : '', false, x.in), ...items.slice(to)]); onAt(to);
          } else if (e.altKey && /^Arrow(Up|Down)$/.test(e.key)) { e.preventDefault(); onMove(x.id, e.key === 'ArrowDown' ? 1 : -1, () => window.setTimeout(() => { f.focus({ preventScroll: true }); f.setSelectionRange(a, a); })); }
          else if (e.key === 'Backspace' && !x.t) { e.preventDefault(); if (p.items.length > 1) { onItems(p.items.filter((y) => y.id !== x.id)); onAt(Math.max(0, n - 1)); } else onEmpty(); }
          else if (e.key === 'ArrowDown' && a === words.length) { e.preventDefault(); if (n + 1 < count) onAt(n + 1); else onDown(); }
          else if (e.key === 'ArrowUp' && (a === 0 || a === words.length)) { e.preventDefault(); if (n) onAt(n - 1); else onUp(); }
        }} />
    </Reorder.Item>
  );
}

// ---------- code ----------
function CodePiece({ p, onChange, onLift, onUp, onDown, onEmpty }: { p: Piece; onChange: (o: Partial<Piece>) => void; onLift: (e: React.KeyboardEvent<HTMLTextAreaElement>) => boolean; onUp: () => void; onDown: () => void; onEmpty: () => void }) {
  const lang = langOf(p.text, p.lang);
  const [copied, setCopied] = React.useState(false);
  React.useEffect(() => { if (!copied) return; const t = window.setTimeout(() => setCopied(false), 1600); return () => window.clearTimeout(t); }, [copied]);
  const small = 'h-7 rounded-full text-xs text-muted-foreground hover:text-foreground';
  const next = React.useRef<number | null>(null); const ref = React.useRef<HTMLTextAreaElement>(null);
  React.useLayoutEffect(() => { if (next.current !== null) { ref.current?.setSelectionRange(next.current, next.current); next.current = null; } });
  return (
    <div className='pd-code overflow-hidden rounded-[20px] border border-foreground/10 bg-background focus-within:border-foreground/25'>
      <div className='flex items-center justify-between px-2 pt-2'>
        <DropdownMenu>
          <DropdownMenuTrigger render={<Button variant='ghost' size='sm' className={`${small} pl-3.5 pr-2.5`} aria-label={`Language, ${LANGS.find((l) => l[0] === lang)![1]}`} />}>{LANGS.find((l) => l[0] === lang)![1]}<ChevronDownIcon className='size-3' /></DropdownMenuTrigger>
          <DropdownMenuContent className='w-44'><DropdownMenuRadioGroup value={lang} onValueChange={(v) => onChange({ lang: v })}>{LANGS.map(([k, name]) => <DropdownMenuRadioItem key={k} value={k}>{name}</DropdownMenuRadioItem>)}</DropdownMenuRadioGroup></DropdownMenuContent>
        </DropdownMenu>
        <Button variant='ghost' size='sm' className={`${small} pl-2.5 pr-3.5`} disabled={!p.text} onClick={() => { navigator.clipboard.writeText(p.text).catch(() => {}); setCopied(true); }}>{copied ? <CheckIcon className='size-3.5' /> : <CopyIcon className='size-3.5' />}{copied ? 'Copied' : 'Copy'}</Button>
      </div>
      {/* The coloured copy lies under a see-through text box of exactly the same shape. */}
      <div className='pd-thin overflow-x-auto pb-4 pt-1.5'>
        <div className='inline-grid min-w-full px-[22px] font-mono text-sm leading-[23px]'>
          <pre aria-hidden><Painted text={`${p.text}\n`} lang={lang} /></pre>
          <textarea ref={ref} data-first rows={1} wrap='off' spellCheck={false} autoCapitalize='off' aria-label='Code' placeholder='Paste or type code' value={p.text} onChange={(e) => onChange({ text: e.target.value })}
            onKeyDown={(e) => {
              if (onLift(e)) return;
              const f = e.currentTarget, a = f.selectionStart, z = f.selectionEnd;
              if (plainEnter(e)) { const pre = p.text.slice(0, a), ind = /^\s*/.exec(pre.slice(pre.lastIndexOf('\n') + 1))![0]; if (ind) { e.preventDefault(); next.current = a + 1 + ind.length; onChange({ text: `${pre}\n${ind}${p.text.slice(z)}` }); } }
              else if (e.key === 'Backspace' && !p.text) { e.preventDefault(); onEmpty(); }
              else if (e.key === 'ArrowDown' && a === z && a === p.text.length) { e.preventDefault(); onDown(); }
              else if (e.key === 'ArrowUp' && a === z && a === 0) { e.preventDefault(); onUp(); }
            }} />
        </div>
      </div>
    </div>
  );
}

// ---------- colours ----------
function ColourPiece({ p, big, onCols, onUp, onDown, onCopy, onEmpty }: { p: Piece; big: boolean; onCols: (c: string[]) => void; onUp: () => void; onDown: () => void; onCopy: (t: string, done: string) => void; onEmpty: () => void }) {
  const [adding, setAdding] = React.useState(!p.cols.length);
  const [draft, setDraft] = React.useState('');
  const ref = React.useRef<HTMLInputElement>(null);
  const now = parseColour(draft);
  const [picking, setPicking] = React.useState(false);
  const pickingNow = React.useRef(false); pickingNow.current = picking;
  const add = () => { if (!now) return; onCols([...p.cols, draft.trim()]); setDraft(''); };
  return (
    <div className='flex flex-col gap-3'>
      {p.cols.length > 0 && (
        <div className='flex flex-wrap gap-1 overflow-hidden rounded-[20px]'>
          {p.cols.map((c, n) => {
            const v = parseColour(c)!, ink = inkOn(v);
            return (
              <DropdownMenu key={`${n}${c}`}>
                <span className='group/col relative flex min-w-[92px] flex-1' style={{ height: big ? 200 : 112 }}>
                  <button type='button' aria-label={`Copy ${c}`} title='Copy' onClick={() => onCopy(c, `${c} copied`)} style={{ background: cssOf(v), color: ink }}
                    className='flex min-w-0 flex-1 items-end rounded-md border border-foreground/10 px-3.5 py-3.5 text-left font-mono text-[13px] font-medium outline-none focus-visible:ring-3 focus-visible:ring-inset focus-visible:ring-ring/60'><span className='truncate'>{c}</span></button>
                  <DropdownMenuTrigger aria-label={`More for ${c}`} title='Copy another way, or remove' style={{ color: ink }} className='absolute right-2 top-2 flex size-7 items-center justify-center rounded-full opacity-0 outline-none transition-opacity hover:bg-current/15 focus-visible:opacity-100 focus-visible:ring-2 focus-visible:ring-current group-hover/col:opacity-100 data-popup-open:opacity-100'><ChevronDownIcon className='size-4' /></DropdownMenuTrigger>
                </span>
                <DropdownMenuContent className='w-72'>
                  {colourRows(v).map(([k, t]) => <DropdownMenuItem key={k} onClick={() => onCopy(t, `${k} copied`)}><CopyIcon /><span className='w-12 text-muted-foreground'>{k}</span><span className='min-w-0 truncate font-mono text-[13px]'>{t}</span></DropdownMenuItem>)}
                  <DropdownMenuSeparator />
                  <DropdownMenuItem variant='destructive' onClick={() => { const cols = p.cols.filter((_, m) => m !== n); onCols(cols); if (!cols.length) setAdding(true); }}><DeleteIcon />Remove</DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            );
          })}
          {!adding && <button type='button' data-first aria-label='Add a colour' title='Add a colour' onClick={() => { setAdding(true); window.setTimeout(() => ref.current?.focus()); }} style={{ height: big ? 200 : 112 }} className='flex w-[52px] flex-none items-center justify-center rounded-md bg-foreground/[0.06] text-muted-foreground outline-none hover:bg-foreground/10 hover:text-foreground focus-visible:ring-3 focus-visible:ring-inset focus-visible:ring-ring/60'><AddIcon className='size-4.5' /></button>}
        </div>
      )}
      {adding && (
        <div className='flex flex-col gap-1.5'>
          <label className='flex h-11 items-center gap-3 rounded-full border border-foreground/10 bg-background pl-3 pr-2 focus-within:border-foreground/25'>
            <Popover open={picking} onOpenChange={(o) => { setPicking(o); if (!o) { if (now) add(); setAdding(false); } }}>
              <PopoverTrigger render={<button type='button' aria-label='Pick a colour' title='Pick a colour' onMouseDown={(e) => e.preventDefault()} className='flex-none rounded-full outline-none focus-visible:ring-3 focus-visible:ring-ring/50'><span className={`block size-5 rounded-full ${now ? 'border border-foreground/20' : 'pd-cp-any'}`} style={{ background: now ? cssOf(now) : undefined }} /></button>} />
              <PopoverContent align='start' className='w-[272px]' aria-label='Pick a colour'><ColourPick alpha value={now ? draft : '#7735FF'} onValue={setDraft} ready={HUES} fromScreen={api.mneme?.pick} /></PopoverContent>
            </Popover>
            <input ref={ref} data-first type='text' spellCheck={false} aria-label='Add a colour' placeholder={p.cols.length ? 'Add another' : 'Type or paste a colour, like #7735FF'} value={draft} className='font-mono text-sm'
              onChange={(e) => { const many = lineColours(e.target.value.replace(/\n/g, ' ')); if (many && many.length > 1) { onCols([...p.cols, ...many]); setDraft(''); } else setDraft(e.target.value); }}
              onBlur={() => { if (pickingNow.current) return; if (now) add(); if (p.cols.length || now) setAdding(false); }}
              onKeyDown={(e) => {
                if (plainEnter(e)) { e.preventDefault(); if (now) add(); else if (!draft) onDown(); }
                else if (e.key === 'Backspace' && !draft && !p.cols.length) { e.preventDefault(); onEmpty(); }
                else if (e.key === 'ArrowDown') onDown(); else if (e.key === 'ArrowUp') onUp();
              }} />
            {p.cols.length > 0 && <Button variant='ghost' size='icon-sm' className='rounded-full text-muted-foreground' aria-label='Done adding' onMouseDown={(e) => e.preventDefault()} onClick={() => { setDraft(''); setAdding(false); }}><CloseIcon /></Button>}
          </label>
          <span className='pl-3 text-xs text-muted-foreground'>{draft && !now ? 'Not a full colour yet. HEX, RGB, HSL or OKLCH.' : 'HEX, RGB, HSL or OKLCH. Press Enter to add it.'}</span>
        </div>
      )}
    </div>
  );
}
