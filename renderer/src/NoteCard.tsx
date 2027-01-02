// A note on a card, drawn as what it is: words with their colours and links as
// chips, lists you can tick, code in its colours, swatches, and hidden lines
// with their own Show and Copy. A note that mixes these shows a short version
// of each. Only the ticks and small buttons take clicks; the rest of the card
// belongs to the card (it opens the note).
import { Eye, RevealText } from './Reveal';
import * as React from 'react';
import { api, type Item } from './api';
import { CheckIcon, CodeIcon, ExternalIcon, ImageIcon, LinkIcon, NoteIcon, PadlockIcon, PaletteIcon, SelectIcon, StackIcon } from './icons';
import { SaveLine } from './NoteSaves';
import { Dressed, letters, NotePicture } from './NoteParts';
import { inOrder, notePrefs, useNotePrefs } from './noteprefs';
import { PinMark } from './pins';
import { ago, bare, bitsOf, blockText, cssOf, firstPieces, hideOf, colourRows, inkOn, softOn, isAutoTitle, isFull, isRows, KIND_NAME, langOf, linkOf, noteOf, numbers, paint, parseColour, plainWords, secretRows, toText, type Block, type ListItem, type NoteHas, type NoteSum, type Rgba } from './notes';
import { askReveal } from './screens';
import { shown } from './secrets';

export const KIND_ICON: Record<NoteSum['label'], React.ElementType> = { plain: NoteIcon, mixed: NoteIcon, list: SelectIcon, code: CodeIcon, colour: PaletteIcon, link: LinkIcon, image: ImageIcon, save: StackIcon, masked: PadlockIcon };

/** Words as they are dressed, and colour codes and links as chips. Links open only where `live`. */
export function Words({ text, live = false }: { text: string; live?: boolean }) {
  return <Dressed raw={text} live={live} leaf={(t, from, bare, bold) => (bare ? <span data-o={live ? from : undefined}>{live && bold ? letters(t) : t}</span> : <Bits text={t} from={from} live={live} bold={bold} />)} />;
}
/** The same words without the chips, for small places. */
export const Marked = ({ text }: { text: string }) => <Dressed raw={text} />;
/** The items of a bulleted or numbered list, without anything to tick. */
export function Points({ b, max, clip = false, className = '' }: { b: Block; max?: number; clip?: boolean; className?: string }) {
  if (b.kind !== 'dots' && b.kind !== 'nums') return null;
  const no = numbers(b.items, b.kind === 'nums' ? b.from : 1);
  return <span className={`flex flex-col ${className}`}>{b.items.slice(0, max).map((i, n) => <span key={n} className='flex min-w-0 gap-2' style={i.in ? { paddingLeft: i.in * 16 } : undefined}><span aria-hidden className='min-w-3 flex-none text-right tabular-nums text-muted-foreground'>{b.kind === 'dots' ? '•' : `${no[n]}.`}</span><span className={`min-w-0 ${clip ? 'truncate' : '[overflow-wrap:anywhere]'}`}><Marked text={i.t} /></span></span>)}</span>;
}
// data-o: where each bit starts in the words, data-n: how long a chip really is. The note page finds selected words by them.
function Bits({ text, from, live, bold }: { text: string; from: number; live: boolean; bold: boolean }) {
  let at = from;
  return <>{bitsOf(text).map((b, k) => { const o = at; at += b.t.length; const pos = live ? { 'data-o': o, ...(b.hex || b.url ? { 'data-n': b.t.length } : {}) } : {}; return b.hex
    ? <span key={k} {...pos} className='pd-bit'><i style={{ background: cssOf(b.hex) }} />{b.t}</span>
    : b.url ? (live
      ? <a key={k} {...pos} href={b.url} title={b.url} onClick={(e) => { e.preventDefault(); e.stopPropagation(); api.openExternal(b.url!); }} className='pd-bit pd-bit-link'><LinkIcon className='size-3' /><span className='truncate'>{b.t.replace(/^https?:\/\/(www\.)?/, '')}</span></a>
      : <span key={k} className='pd-bit pd-bit-link'><LinkIcon className='size-3' /><span className='truncate'>{b.t.replace(/^https?:\/\/(www\.)?/, '')}</span></span>)
    : live ? <span key={k} {...pos}>{bold ? letters(b.t) : b.t}</span> : <React.Fragment key={k}>{b.t}</React.Fragment>; })}</>;
}

export function Painted({ text, lang }: { text: string; lang?: string }) {
  return <>{paint(text, langOf(text, lang)).map((x, k) => (x.c ? <span key={k} className={x.c}>{x.t}</span> : x.t))}</>;
}

// Cards in the Gallery have a worked-out height. One that shows something hidden in full is this much taller meanwhile.
export const taller = { by: new Map<string, number>(), tell: new Set<() => void>(), set(id: string, px: number) { if ((this.by.get(id) || 0) === px) return; if (px) this.by.set(id, px); else this.by.delete(id); this.tell.forEach((f) => f()); } };

/** A hidden line: what it is, dots, Show for 30 seconds, Copy. onTall: how much more room the whole value takes. */
export function SecretRow({ label, value, small = false, ask = true, onAsked, onTall }: { label: string; value: string; small?: boolean; ask?: boolean; onAsked?: () => void; onTall?: (px: number) => void }) {
  const row = React.useRef<HTMLSpanElement>(null), said = React.useRef<HTMLSpanElement>(null), tell = React.useRef(onTall); tell.current = onTall;
  const [long, setLong] = React.useState(false); // too long to stand beside its buttons: they go under it
  const [on, setOn] = React.useState(false);
  const [copied, setCopied] = React.useState(false);
  React.useEffect(() => { if (!on) return; const t = window.setTimeout(() => setOn(false), 30000); return () => window.clearTimeout(t); }, [on]);
  React.useEffect(() => { if (!copied) return; const t = window.setTimeout(() => setCopied(false), 1400); return () => window.clearTimeout(t); }, [copied]);
  React.useLayoutEffect(() => {
    const el = row.current; if (!on || !el || !tell.current) return;
    const ro = new ResizeObserver(() => tell.current?.(Math.max(0, el.offsetHeight - 32))); ro.observe(el); tell.current(Math.max(0, el.offsetHeight - 32));
    return () => { ro.disconnect(); tell.current?.(0); };
  }, [on, long]);
  const show = () => { setLong(small && !!said.current && value.length * 7.9 > said.current.clientWidth); setOn(true); };
  const btn = `flex-none rounded-full px-2.5 font-medium text-muted-foreground outline-none transition-colors hover:bg-foreground/10 hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 ${small ? 'h-6 text-xs' : 'h-7 text-[13px]'}`;
  const flip = () => { if (on) setOn(false); else if (ask) askReveal(() => { onAsked?.(); show(); }); else show(); };
  return (
    <span className='flex min-w-0 flex-col gap-1.5'>
      <span className='truncate text-xs text-muted-foreground first-letter:uppercase'>{label}</span>
      <span ref={row} className={`flex min-w-0 items-center gap-0.5 ${on && long ? 'flex-wrap justify-end pb-1' : ''} rounded-[18px] border border-foreground/10 bg-background ${small ? 'min-h-8 pl-3 pr-1' : 'min-h-10 pl-4 pr-1.5'}`}>
        <span ref={said} className={`min-w-0 font-mono text-[13px] ${on && long ? 'basis-full pr-2 pt-1.5' : 'flex-1'} ${on ? `whitespace-pre-wrap [overflow-wrap:anywhere] ${small ? '' : 'py-2'}` : 'overflow-hidden whitespace-nowrap tracking-[.2em]'}`}><RevealText value={value} on={on} /></span>
        <button type='button' className={`${btn} px-2`} aria-label={`${on ? 'Hide' : 'Show'} ${label}`} title={on ? 'Hide' : 'Show for 30 seconds'} onClick={flip}><Eye open={on} /></button>
        <button type='button' className={btn} aria-label={`Copy ${label}`} onClick={() => { navigator.clipboard.writeText(value).catch(() => {}); setCopied(true); }}>{copied ? 'Copied' : 'Copy'}</button>
      </span>
    </span>
  );
}

export function TickBox({ on, className = '' }: { on: boolean; className?: string }) {
  return <span aria-hidden className={`flex size-[18px] flex-none items-center justify-center rounded-[5px] transition-colors ${on ? 'bg-[var(--heat-1)] text-white' : 'border-[1.5px] border-muted-foreground/70'} ${className}`}>{on && <CheckIcon className='size-3' />}</span>;
}

// ---------- how much of a note a card shows ----------
const LINE = 20, ROW = 28;
type Face = { b: Block; lines: number; h: number; more: number }; // more: list items or lines left out
/** The items a list shows: all of them, or only what is left to do (Settings, Notes). */
const listed = (b: Block & { items: ListItem[] }) => (notePrefs().done === 'hide' && b.kind === 'list' && b.items.some((i) => !i.done) ? b.items.filter((i) => !i.done) : b.items);
const wrapped = (text: string, per: number) => text.split('\n').reduce((n, l) => n + Math.max(1, Math.ceil(l.length / per)), 0);
/** Which pieces fit on a card this wide, and the card's exact height. */
function layout(it: Item, w: number): { title: string; faces: Face[]; rest: number; height: number } {
  const { blocks, sum } = noteOf(it);
  const per = Math.max(10, Math.floor((w - 32) / 7.2));
  const full = blocks.filter(isFull), mixed = full.length > 1;
  const title = isAutoTitle(it.title, it.text || '') ? '' : shown(it, it.title);
  let h = 16 + 16 + 16; // padding, top line, padding
  if (title) h += 8 + Math.min(2, Math.ceil(title.length / (per * 0.92))) * 20;
  const faces: Face[] = [], shownOnes = firstPieces(full, 3), rest = full.length - shownOnes.length;
  for (const b of shownOnes) {
    let lines = 0, bh = 0, more = 0;
    if (b.kind === 'head') { lines = Math.min(2, wrapped(bare(b.text), per * (b.size === 'large' ? 0.8 : 0.92))); bh = lines * LINE; }
    else if (b.kind === 'image') bh = Math.round(b.w && b.h ? Math.max(64, Math.min(mixed ? 132 : 300, ((w - 32) * b.h) / b.w)) : 120);
    else if (b.kind === 'text') { const n = wrapped(bare(b.text), per); lines = Math.min(n, mixed ? 3 : 9); more = n - lines; bh = lines * LINE; }
    else if (b.kind === 'quote') { const n = wrapped(bare(b.text), per - 2); lines = Math.min(n, mixed ? 3 : 9); more = n - lines; bh = lines * LINE; }
    else if (b.kind === 'dots' || b.kind === 'nums') { const n = b.items.length; lines = Math.min(n, mixed ? 3 : 6); more = n - lines; bh = lines * 24 + (more ? 18 : 0); }
    else if (b.kind === 'list') { const n = listed(b).length, max = mixed ? 3 : 6; lines = Math.min(n, max); more = n - lines; bh = lines * ROW + (more ? 18 : 0); }
    else if (b.kind === 'code') { const n = b.text.split('\n').length; lines = Math.min(n, mixed ? 3 : 9); more = n - lines; bh = lines * 19 + (mixed ? 20 : 0); }
    else if (b.kind === 'colour') bh = mixed ? 36 : 112;
    else if (b.kind === 'save') bh = 36;
    else if (b.kind === 'link') { lines = Math.min(2, wrapped(b.text, per)); bh = lines * LINE + 12 + 32; }
    else { const rows = b.lines.flatMap((l) => secretRows(l, hideOf(it))); lines = Math.min(rows.length, mixed ? 1 : 3); more = rows.length - lines; bh = lines * 56 + (lines - 1) * 10; }
    faces.push({ b, lines, h: bh, more });
    h += bh + (faces.length > 1 || title ? 12 : 10);
  }
  if (!faces.length) h += 30;
  if (rest) h += 24;
  return { title, faces, rest, height: Math.max(116, Math.round(h)) + (sum.label === 'colour' ? 0 : 2) };
}
export const noteHeight = (it: Item, w: number) => layout(it, w).height;

/** The note's words in reading order, for the card's accessible name. */
export function noteWords(it: Item) {
  const { blocks, sum } = noteOf(it);
  const title = isAutoTitle(it.title, it.text || '') ? '' : shown(it, it.title);
  const body = blocks.filter((b) => b.kind !== 'secret').map((b) => (isRows(b.kind) ? (b as Extract<Block, { items: unknown }>).items.map((i) => bare(i.t)).join(', ') : b.kind === 'code' ? b.text : b.kind === 'image' ? 'picture' : plainWords(blockText(b, true)))).join(' ');
  return [KIND_NAME[sum.label], title, body].filter(Boolean).join(' ').replace(/\s+/g, ' ').slice(0, 400);
}

const HAS_ORDER: NoteHas[] = ['image', 'list', 'code', 'colour', 'link', 'masked'];

/** One colour's code, large, and the same colour written two other ways under it. */
export function ColourCode({ c, v }: { c: string; v: Rgba }) {
  return <>
    <b className='truncate font-heading text-[23px] font-semibold leading-7 tracking-[-.01em]'>{c.toUpperCase()}</b>
    {colourRows(v).filter(([n, x]) => n !== 'HEX' && x.toUpperCase() !== c.toUpperCase()).slice(0, 2).map(([n, x]) => <span key={n} className='truncate text-xs leading-[18px]' style={{ opacity: softOn(v) }}>{x}</span>)}
  </>;
}

/** The face of a note. width: the card's width, where the caller knows it (it decides how much is shown). */
export function NoteFace({ it, width, live = false, className = '' }: { it: Item; width?: number; live?: boolean; className?: string }) {
  useNotePrefs();
  const { blocks, sum } = noteOf(it);
  const { title, faces, rest } = layout(it, width || 260), tall = React.useRef(new Map<number, number>());
  const Icon = KIND_ICON[sum.label];
  const tick = (b: Block, n: number) => {
    if (b.kind !== 'list') return;
    const items = b.items.map((x, k) => (k === n ? { ...x, done: !x.done } : x));
    api.updateItem(it.id, { text: toText(blocks.map((x) => (x === b ? { ...b, items: inOrder(items) } : x))) });
  };
  // One colour is the whole card, as on the Shelf (Himang, 2026-12-29).
  const only = faces.length === 1 && !rest && !it.masked && faces[0].b.kind === 'colour' && faces[0].b.cols.length === 1 ? faces[0].b.cols[0] : null, paint1 = only ? parseColour(only) : null;
  if (only && paint1) return (
    <div className={`pd-colour-face flex size-full flex-col overflow-hidden p-4 text-left ${className}`} style={{ '--tint': cssOf(paint1), '--ink': inkOn(paint1) } as React.CSSProperties}>
      <ColourCode c={only} v={paint1} />
      {title && <span className='mt-auto line-clamp-2 pt-2 font-heading text-sm font-semibold leading-5 [overflow-wrap:anywhere]'>{title}</span>}
      <span className={`flex min-w-0 flex-none items-center gap-1.5 whitespace-nowrap text-xs leading-4 ${title ? 'mt-1' : 'mt-auto pt-2'}`}>
        <Icon className='size-3.5 flex-none' /><span className='font-medium'>{KIND_NAME[sum.label]}</span>{it.pinned && <PinMark />}<span className='pd-colour-when ml-auto truncate' style={{ opacity: softOn(paint1) }}>{ago(+new Date(it.createdAt))}</span>
      </span>
    </div>
  );
  return (
    <div className={`flex size-full flex-col overflow-hidden bg-[color-mix(in_oklch,var(--card),var(--foreground)_3%)] p-4 text-left text-sm leading-5 ${className}`}>
      <span className='flex h-4 min-w-0 flex-none items-center gap-1.5 whitespace-nowrap text-xs text-muted-foreground'>
        <Icon className='size-3.5 flex-none' />{KIND_NAME[sum.label]}
        {it.pinned && <PinMark />}
        <span className='ml-auto flex items-center gap-1.5'>
          {sum.label === 'mixed' && HAS_ORDER.filter((k) => sum.has.includes(k)).map((k) => { const I = KIND_ICON[k]; return <I key={k} className='size-3.5' />; })}
          {it.masked && sum.label !== 'masked' && !sum.has.includes('masked') && <PadlockIcon className='size-3.5 text-highlight' />}
          {sum.items > 0 && <span className='tabular-nums'>{sum.done} of {sum.items}</span>}
        </span>
      </span>
      {title && <span className='mt-2 line-clamp-2 flex-none font-heading font-semibold [overflow-wrap:anywhere]'>{title}</span>}
      <div className='mt-2.5 flex min-h-0 flex-col gap-3'>
        {faces.map(({ b, lines, h, more }, k) => (
          b.kind === 'head' ? <b key={k} className={`-mb-1 line-clamp-2 flex-none font-heading font-semibold [overflow-wrap:anywhere] ${b.size === 'large' ? 'text-[16px] leading-5' : b.size === 'small' ? 'text-[13px] leading-5' : ''}`}><Marked text={b.text} /></b>
          : b.kind === 'image' ? <span key={k} className='block flex-none' style={{ height: h }}><NotePicture pic={b} small veiled={it.masked} className='size-full rounded-xl' /></span>
          : b.kind === 'text' ? <p key={k} className={`m-0 flex-none overflow-hidden whitespace-pre-wrap text-foreground/85 [overflow-wrap:anywhere] ${more ? '[mask-image:linear-gradient(to_bottom,black_55%,transparent)]' : ''}`} style={{ maxHeight: h }}><Words text={b.text} /></p>
          : b.kind === 'quote' ? <p key={k} className={`pd-quote m-0 flex-none overflow-hidden whitespace-pre-wrap text-foreground/85 [overflow-wrap:anywhere] ${more ? '[mask-image:linear-gradient(to_bottom,black_55%,transparent)]' : ''}`} style={{ maxHeight: h }}><Words text={b.text} /></p>
          : b.kind === 'dots' || b.kind === 'nums' ? <span key={k} className='flex flex-none flex-col'><Points b={b} max={lines} clip className='leading-6' />{more > 0 && <span className='text-xs leading-[18px] text-muted-foreground'>{more} more</span>}</span>
          : b.kind === 'list' ? (
            <span key={k} className='-my-1 flex flex-none flex-col'>
              {listed(b).slice(0, lines).map((i, n) => (
                <span key={n} className='flex h-7 min-w-0 items-center gap-2.5' style={i.in ? { paddingLeft: i.in * 18 } : undefined}>
                  {live ? (
                    <button type='button' role='checkbox' aria-checked={i.done} aria-label={bare(i.t) || `Item ${n + 1}`} onClick={(e) => { e.stopPropagation(); tick(b, b.items.indexOf(i)); }}
                      className='pointer-events-auto relative z-[2] -m-1 flex flex-none rounded-lg p-1 outline-none hover:bg-foreground/10 focus-visible:ring-3 focus-visible:ring-ring/50'><TickBox on={i.done} /></button>
                  ) : <TickBox on={i.done} />}
                  <span className={`min-w-0 truncate ${i.done ? 'text-muted-foreground line-through' : ''}`}><Marked text={i.t} /></span>
                </span>
              ))}
              {more > 0 && <span className='text-xs text-muted-foreground'>{more} more</span>}
            </span>
          ) : b.kind === 'code' ? (
            <span key={k} className={`block flex-none overflow-hidden whitespace-pre font-mono text-xs leading-[19px] text-muted-foreground [mask-image:linear-gradient(90deg,black_82%,transparent)] ${faces.length > 1 ? 'rounded-xl bg-background px-3 py-2.5' : ''}`} style={{ height: h }}><Painted text={b.text.split('\n').slice(0, lines).join('\n')} lang={b.lang} /></span>
          ) : b.kind === 'colour' ? (
            <span key={k} className='flex flex-none gap-1 overflow-hidden rounded-xl' style={{ height: h }}>
              {b.cols.slice(0, 6).map((c, n) => { const v = parseColour(c)!; return <span key={n} className='flex min-w-0 flex-1 items-end rounded-[5px] border border-foreground/10 px-2 py-1.5 font-mono text-[11px] leading-4' style={{ background: cssOf(v), color: inkOn(v) }}>{h > 40 && ((width || 260) - 32) / b.cols.length > 66 && <span className='truncate'>{c}</span>}</span>; })}
            </span>
          ) : b.kind === 'save' ? <span key={k} className='flex h-9 flex-none'><SaveLine id={b.id} /></span>
          : b.kind === 'link' ? (
            <span key={k} className='flex flex-none flex-col items-start gap-3'>
              <span className='line-clamp-2 text-muted-foreground [overflow-wrap:anywhere]'>{b.text.replace(/^https?:\/\/(www\.)?/, '')}</span>
              {live && <button type='button' onClick={(e) => { e.stopPropagation(); api.openExternal(linkOf(b.text)!); }} className='pointer-events-auto relative z-[2] flex h-8 items-center gap-1.5 rounded-full bg-foreground/10 pl-4 pr-3 font-medium outline-none hover:bg-foreground/15 focus-visible:ring-3 focus-visible:ring-ring/50'>Open<ExternalIcon className='size-3.5' /></button>}
            </span>
          ) : (
            <span key={k} className='flex flex-none flex-col gap-2.5'>
              {b.lines.flatMap((l) => secretRows(l, hideOf(it))).slice(0, lines).map((r, n) => (live
                ? <span key={n} className='pointer-events-auto relative z-[2]' onClick={(e) => e.stopPropagation()}><SecretRow {...r} small onTall={(px) => { tall.current.set(n, px); taller.set(it.id, [...tall.current.values()].reduce((a, b) => a + b, 0)); }} /></span>
                : <span key={n} className='flex flex-col gap-1.5'><span className='truncate text-xs text-muted-foreground first-letter:uppercase'>{r.label}</span><span className='flex h-8 items-center rounded-full border border-foreground/10 bg-background px-3 font-mono text-[13px] tracking-[.2em]'>••••••••</span></span>))}
            </span>
          )))}
        {rest > 0 && <span className='text-xs leading-4 text-muted-foreground'>{rest} more {rest === 1 ? 'piece' : 'pieces'}</span>}
        {!faces.length && <span className='text-muted-foreground'>Empty note</span>}
      </div>
    </div>
  );
}
