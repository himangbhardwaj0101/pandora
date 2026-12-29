// What stands on a clip's card on the open Shelf (Himang, 2026-12-23: "it looks too bare bones"). A picture is an
// object on a stage lit in its own colours; every other kind has a look of its own. Only what the save already holds.
import * as React from 'react';
import { SOURCE_META, sourceOf, type Item } from './api';
import { CodeIcon, ImageIcon, LinkIcon, SelectIcon, NoteIcon, PadlockIcon, PaletteIcon, PlayIcon, SoundIcon, StackIcon, VideoIcon } from './icons';
import { SoundPill } from './MediaPieces';
import { clock, formatOf } from './media';
import { Marked, Painted, Points, TickBox } from './NoteCard';
import { NotePicture } from './NoteParts';
import { bare, blockText, colourRows, plainWords, cssOf, firstPieces, inkOn, isFull, noteOf, parseColour, type Block } from './notes';
import { shown } from './secrets';
import { coloursIn, Face, hostOf, kindOf, Pic, type Card, type Kind } from './ShelfClip';
import { SoftFoot } from './SoftPicture';
import { SourceMark } from './SourceMark';

/** Each kind's own colour: its label, and the light on cards that have no colours of their own. */
export const KIND_TINT: Record<Kind, string> = { picture: '#38BDF8', video: '#A78BFA', sound: '#F472B6', link: '#60A5FA', colour: '#C084FC', list: '#34D399', code: '#2DD4BF', text: '#FBBF24', mixed: '#FBBF24', private: '#94A3B8', set: '#A78BFA' };
export const KIND_ICON: Record<Kind, (p: { className?: string }) => React.ReactNode> = { picture: ImageIcon, video: VideoIcon, sound: SoundIcon, link: LinkIcon, colour: PaletteIcon, list: SelectIcon, code: CodeIcon, text: NoteIcon, mixed: NoteIcon, private: PadlockIcon, set: StackIcon };

// The liveliest colour in a picture. A masked one gives nothing away, not even that.
const lively = (l: string[]) => l.map((h) => { const c = parseColour(h); return { h, n: c ? Math.max(c[0], c[1], c[2]) - Math.min(c[0], c[1], c[2]) : 0 }; }).sort((a, b) => b.n - a.n)[0];
export function tintOf(card: Card): string {
  const k = kindOf(card), it = card.its[0];
  if (it.masked) return KIND_TINT.private;
  if (k === 'colour') return cssOf(parseColour(coloursIn(it)[0])!);
  const own = it.image && k !== 'set' ? lively(it.palette || []) : undefined;
  if (own && own.n > 40) return own.h;
  const src = k === 'link' ? sourceOf(it) : 'Web';
  return src !== 'Web' && src !== 'X' ? SOURCE_META[src][1] : KIND_TINT[k];
}

/** "Wikipedia" from en.wikipedia.org. */
export function siteName(it: Item) {
  const s = sourceOf(it); if (s !== 'Web') return s;
  const p = hostOf(it.url).split('.'), n = p.length > 2 && /^(co|com|org|ac|gov|net)$/.test(p[p.length - 2]) ? p[p.length - 3] : p[p.length - 2] || p[0];
  return n[0].toUpperCase() + n.slice(1);
}
/** A page with no title of its own is named by the end of its address, where that is words. */
export function pageName(it: Item) {
  const host = hostOf(it.url), t = shown(it, it.title);
  if (t && t !== host && t !== it.url && !/^https?:/.test(t)) return t;
  try {
    const end = decodeURIComponent(new URL(it.url!).pathname.split('/').filter(Boolean).pop() || '').replace(/\.\w{2,5}$/, '').replace(/[-_+]+/g, ' ').replace(/^\d+ (?=\p{L})/u, '').trim();
    if (/^[\p{L}\p{N}' ,()]+$/u.test(end) && /\p{L}{3}/u.test(end) && !/\d{5}/.test(end) && end.length < 80 && (end.includes(' ') || end.length < 18)) return shown(it, end[0].toUpperCase() + end.slice(1));
  } catch { /* not an address with a path */ }
  return t || siteName(it);
}

const pathOf = (it: Item) => { if (it.masked) return ''; try { const p = decodeURI(new URL(it.url!).pathname); return p.length > 1 ? p : ''; } catch { return ''; } };
/** A picture fills the whole card, and goes softly out of focus where its name stands. */
const Cover = ({ it, badge }: { it: Item; badge?: React.ReactNode }) => (
  <span className='pd-cover'><span className='pd-cover-pic'><Pic it={it} cors className='object-[50%_28%]!' /><SoftFoot it={it} /></span>
    {it.masked && <PadlockIcon className='absolute left-1/2 top-[38%] size-5 -translate-1/2 text-white' />}
    {!it.masked && badge}
  </span>
);

function Words({ b, alone, veiled }: { b: Block; alone: boolean; veiled: boolean }) {
  if (b.kind === 'image') return <NotePicture pic={b} small veiled={veiled} className={`w-full flex-none rounded-[10px] ${alone ? 'h-full' : 'h-[72px]'}`} />;
  if (b.kind === 'head') return <b className={`line-clamp-2 flex-none font-heading font-semibold leading-5 [overflow-wrap:anywhere] ${b.size === 'large' ? 'text-[17px]' : b.size === 'small' ? 'text-[13px]' : 'text-[15px]'}`}><Marked text={b.text} /></b>;
  if (b.kind === 'list') return <span className='flex flex-col gap-2'>{b.items.slice(0, alone ? 4 : 2).map((i, n) => <span key={n} className='flex min-w-0 items-center gap-2.5'><TickBox on={i.done} className='size-4!' /><span className={`truncate ${i.done ? 'text-muted-foreground line-through' : ''}`}><Marked text={i.t} /></span></span>)}</span>;
  if (b.kind === 'dots' || b.kind === 'nums') return <Points b={b} max={alone ? 5 : 2} clip className='gap-1.5' />;
  if (b.kind === 'quote') return <span className={`pd-quote whitespace-pre-line [overflow-wrap:anywhere] ${alone ? 'line-clamp-6 text-[16px] font-medium leading-[22px]' : 'line-clamp-3'}`}><Marked text={b.text} /></span>;
  if (b.kind === 'code') return <span className='flex gap-2.5 overflow-hidden rounded-[10px] bg-[var(--shelf-well)] p-2.5 font-mono text-[11px] leading-4'>
    <span aria-hidden className='flex-none select-none text-right text-muted-foreground/60'>{b.text.split('\n').slice(0, alone ? 7 : 2).map((_, n) => <span key={n} className='block'>{n + 1}</span>)}</span>
    <span className='min-w-0 overflow-hidden whitespace-pre'><Painted text={b.text.split('\n').slice(0, alone ? 7 : 2).join('\n')} lang={b.lang} /></span></span>;
  if (b.kind === 'colour') return <span className='flex h-7 gap-1'>{b.cols.slice(0, 6).map((c, n) => <i key={n} className='flex-1 rounded-lg' style={{ background: cssOf(parseColour(c)!) }} />)}</span>;
  if (b.kind === 'secret') return <span className='flex items-center gap-2 text-muted-foreground'><PadlockIcon className='size-3.5 flex-none' /><span className='font-mono tracking-[.2em]'>••••••••</span></span>;
  const t = blockText(b, true).replace(/^https?:\/\/(www\.)?/, '').trim(), [head, ...rest] = t.split('\n'), body = rest.join('\n').trim();
  // A few words stand large. A heading with lines under it reads as one. Anything longer is simply text, fading out at the end.
  if (!alone) return <span className='line-clamp-3 whitespace-pre-line [overflow-wrap:anywhere]'><Marked text={t} /></span>;
  if (body && bare(head).length < 48) return <><b className='line-clamp-2 font-heading text-[15px] font-semibold leading-5 [overflow-wrap:anywhere]'><Marked text={head} /></b><span className='line-clamp-5 whitespace-pre-line text-muted-foreground [overflow-wrap:anywhere]'><Marked text={body} /></span></>;
  return <span className={`whitespace-pre-line [overflow-wrap:anywhere] ${t.length < 44 ? 'line-clamp-4 font-heading text-[21px] font-semibold leading-[26px] tracking-[-.01em]' : t.length < 110 ? 'line-clamp-5 text-[16px] font-medium leading-[22px]' : 'line-clamp-7'}`}><Marked text={t} /></span>;
}

export function ShelfFace({ card, live }: { card: Card; live: boolean }) {
  const k = kindOf(card), it = card.its[0];
  if (k === 'set') return <span className='pd-stage'><span className='pd-fan' data-n={Math.min(3, card.its.length)}>{card.its.slice(0, 3).map((x) => <span key={x.id}><Face card={{ id: x.id, at: card.at, its: [x], set: false }} small /></span>)}</span></span>;
  if (k === 'picture') return <Cover it={it} />;
  if (k === 'video' && it.image) return <Cover it={it} badge={<span className='absolute left-1/2 top-[38%] flex size-10 -translate-1/2 items-center justify-center rounded-full bg-black/70 text-white ring-1 ring-white/25'><PlayIcon className='ml-0.5 size-4' /></span>} />;
  if (k === 'video') return <span className='pd-stage'><VideoIcon className='size-9 text-[var(--kind)]' /></span>;
  if (k === 'sound') return it.masked
    ? <span className='pd-stage'><span className='flex size-12 items-center justify-center rounded-full bg-foreground/10'><PadlockIcon className='size-5' /></span></span>
    : <span className='pd-stage pt-0!'><SoundPill it={it} live={live} /></span>;
  if (k === 'link' && it.image) return <Cover it={it} badge={<SourceMark source={sourceOf(it)} size={26} className='absolute! left-2.5 top-2.5 shadow-md' />} />;
  if (k === 'link') { const site = shown(it, siteName(it)), known = sourceOf(it) !== 'Web'; return (
    <span className='absolute inset-x-(--in) top-(--in) flex flex-col gap-2.5'>
      <span className='flex items-center gap-2.5'>
        {known ? <SourceMark source={sourceOf(it)} size={36} /> : <span className='pd-site'>{site[0]}</span>}
        <span className='flex min-w-0 flex-col'><span className='truncate text-[13px] font-medium leading-[18px]'>{site}</span><span className='truncate text-xs leading-4 text-muted-foreground'>{shown(it, hostOf(it.url))}</span></span>
      </span>
      <b className='line-clamp-3 font-heading text-[17px] font-semibold leading-[22px] tracking-[-.01em] [overflow-wrap:anywhere]'>{pageName(it)}</b>
      <span className='-mt-1.5 line-clamp-2 text-xs leading-4 text-muted-foreground [overflow-wrap:anywhere]'>{pathOf(it)}</span>
    </span>); }
  if (k === 'colour') {
    const cols = coloursIn(it).slice(0, 6).map((c) => ({ c, v: parseColour(c)! }));
    if (cols.length > 1) return <span className='pd-cover bottom-[60px]! flex'>{cols.map(({ c, v }) => <i key={c} className='flex-1' style={{ background: cssOf(v) }} />)}</span>;
    const { c, v } = cols[0];
    return <span className='absolute inset-x-(--in) top-(--in) flex flex-col gap-0.5' style={{ color: inkOn(v) }}>
      <b className='truncate font-heading text-[23px] font-semibold leading-7 tracking-[-.01em]'>{c.toUpperCase()}</b>
      {colourRows(v).filter(([n, x]) => n !== 'HEX' && x.toUpperCase() !== c.toUpperCase()).slice(0, 2).map(([n, x]) => <span key={n} className='truncate text-xs leading-[18px] opacity-80'>{x}</span>)}</span>;
  }
  if (k === 'private') return <span className='pd-stage'><span className='flex flex-col items-center gap-2.5 text-muted-foreground'><span className='flex size-12 items-center justify-center rounded-full bg-foreground/10 text-foreground'><PadlockIcon className='size-5' /></span><span className='font-mono text-sm tracking-[.25em]'>••••••••</span></span></span>;
  const full = noteOf(it).blocks.filter(isFull), alone = full.length === 1;
  return <span className='pd-words' data-long={(it.text || '').length > 150 || undefined}>{firstPieces(full, alone ? 1 : 3).map((b, n) => <Words key={n} b={b} alone={alone} veiled={!!it.masked} />)}</span>;
}

/** Cards that are the thing itself, to the edges: a picture, or one colour. */
export function wearsOf(card: Card): 'picture' | 'colour' | undefined {
  const k = kindOf(card), it = card.its[0];
  return k !== 'set' && it.image ? 'picture' : k === 'colour' && coloursIn(it).length === 1 ? 'colour' : undefined;
}

/** What is worth saying next to the kind: how long, how many, how far. */
export function detailOf(card: Card): string {
  const k = kindOf(card), it = card.its[0];
  if (k === 'set') return `${card.its.length} clips`;
  if (it.masked) return 'Masked';
  if (it.media === 'sound') return formatOf(it);
  if (it.media) return it.length ? clock(it.length) : '';
  if (k === 'picture') return it.width && it.height ? `${it.width} × ${it.height}` : '';
  if (k === 'link') return it.image ? siteName(it) : '';
  if (it.kind !== 'note') return '';
  const s = noteOf(it).sum, words = plainWords(it.text || '').split(/\s+/).filter(Boolean).length;
  return k === 'list' ? `${s.done} of ${s.items} done` : k === 'code' ? `${(it.text || '').trim().split('\n').length} lines` : k === 'colour' ? (coloursIn(it).length > 1 ? `${coloursIn(it).length} shades` : '') : words > 5 ? `${words} words` : '';
}
