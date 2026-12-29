// One clip on the Shelf. A click opens its preview (Himang, 2026-12-29: "it should open a preview not copy it"), Ctrl
// click selects it, Copy and Ctrl 1 to 9 copy it, and it can be dragged into any app. What
// is private in a masked save is only ever dots or a blur here.
import * as React from 'react';
import { imgSrc, thumbSrc, type Item } from './api';
import { Act, NamePill } from './NamePill';
import { PinButton } from './PinButton';
import { CheckIcon, CloseIcon, CopyIcon, LinkIcon, PadlockIcon, TakeOffIcon } from './icons';
import { Button } from '@/components/ui/button';
import { tip } from './keymap';
import { BareVideo, Length, SoundFace } from './MediaPieces';
import { Marked, Painted, Points, TickBox } from './NoteCard';
import { NotePicture } from './NoteParts';
import { blockText, cssOf, firstPieces, inkOn, isFull, noteOf, parseColour, type Block } from './notes';
import { shown } from './secrets';
import { detailOf, KIND_ICON, KIND_TINT, pageName, ShelfFace, tintOf, wearsOf } from './ShelfFace';

/** A card on the Shelf: one save, or several kept together. */
export type Card = { id: string; at: number; its: Item[]; set: boolean };
export type Kind = 'picture' | 'video' | 'sound' | 'link' | 'colour' | 'list' | 'code' | 'text' | 'private' | 'mixed' | 'set';
export type Group = 'Pictures' | 'Videos' | 'Sounds' | 'Links' | 'Colours' | 'Text' | 'Sets';

export const hostOf = (u?: string | null) => { try { return new URL(/^https?:/i.test(u || '') ? u! : `https://${u}`).hostname.replace(/^www\./, ''); } catch { return 'the page'; } };
export function kindOf(c: Card): Kind {
  if (c.set) return 'set';
  const it = c.its[0];
  if (it.media) return it.media;
  if (it.kind !== 'note') return it.kind === 'image' ? 'picture' : 'link';
  const l = noteOf(it).sum.label;
  return l === 'plain' ? 'text' : l === 'masked' ? 'private' : l === 'image' ? 'mixed' : l;
}
export const groupOf = (k: Kind): Group => (k === 'picture' ? 'Pictures' : k === 'video' ? 'Videos' : k === 'sound' ? 'Sounds' : k === 'link' ? 'Links' : k === 'colour' ? 'Colours' : k === 'set' ? 'Sets' : 'Text');
export const KIND_LABEL: Record<Kind, string> = { picture: 'Picture', video: 'Video', sound: 'Sound', link: 'Link', colour: 'Colour', list: 'List', code: 'Code', text: 'Text', private: 'Private', mixed: 'Note', set: 'Kept together' };
export const coloursIn = (it: Item) => noteOf(it).blocks.flatMap((b) => (b.kind === 'colour' ? b.cols : []));
export const nameOf = (c: Card) => (c.set ? `${c.its.length} clips` : shown(c.its[0], c.its[0].title) || KIND_LABEL[kindOf(c)]);
export function ago(at: number) {
  const m = (Date.now() - at) / 60000;
  return m < 1.5 ? 'Just now' : m < 60 ? `${Math.round(m)} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} ${m < 2160 ? 'day' : 'days'} ago`;
}

/** Which pictures of a save the Shelf may show, and how: blurred for good while it's masked. */
export function Pic({ it, full = false, reveal = false, cors = false, fit = 'object-cover', className = '' }: { it: Item; full?: boolean; /* the same way SoftFoot asks for it, so it is held in memory once */ cors?: boolean; reveal?: boolean; fit?: string; className?: string }) {
  const [gone, setGone] = React.useState(false);
  const src = full && !it.masked ? imgSrc(it) : full && reveal ? imgSrc(it) : thumbSrc(it), veiled = !!it.masked && !reveal;
  if (!src || gone) return <span className={`flex size-full items-center justify-center bg-primary/15 text-highlight ${className}`}><LinkIcon className='size-6' /></span>;
  return <img crossOrigin={cors ? 'anonymous' : undefined} src={src} alt='' draggable={false} onError={() => setGone(true)} className={`size-full ${veiled ? 'scale-125 object-cover blur-2xl' : fit} ${className}`} />;
}

const Dots = () => <span className='font-mono tracking-[.2em]'>••••••••</span>;
function Lines({ b, alone, veiled }: { b: Block; alone: boolean; veiled: boolean }) {
  if (b.kind === 'image') return <NotePicture pic={b} small veiled={veiled} className={`w-full rounded-lg ${alone ? 'h-24' : 'h-12'}`} />;
  if (b.kind === 'head') return <b className='truncate font-semibold text-foreground'><Marked text={b.text} /></b>;
  if (b.kind === 'list') return <span className='flex flex-col gap-1.5'>{b.items.slice(0, alone ? 5 : 2).map((i, n) => <span key={n} className='flex min-w-0 items-center gap-2'><TickBox on={i.done} className='size-4!' /><span className={`truncate ${i.done ? 'line-through opacity-60' : ''}`}><Marked text={i.t} /></span></span>)}</span>;
  if (b.kind === 'dots' || b.kind === 'nums') return <Points b={b} max={alone ? 5 : 2} clip />;
  if (b.kind === 'quote') return <span className={`pd-quote whitespace-pre-line [overflow-wrap:anywhere] ${alone ? 'line-clamp-6' : 'line-clamp-3'}`}><Marked text={b.text} /></span>;
  if (b.kind === 'code') return <span className='block overflow-hidden whitespace-pre font-mono text-[11px] leading-4'><Painted text={b.text.split('\n').slice(0, alone ? 6 : 2).join('\n')} lang={b.lang} /></span>;
  if (b.kind === 'colour') return <span className='flex h-6 gap-1 overflow-hidden rounded-lg'>{b.cols.slice(0, 6).map((c, n) => <i key={n} className='flex-1 rounded-[4px]' style={{ background: cssOf(parseColour(c)!) }} />)}</span>;
  if (b.kind === 'secret') return <span className='flex items-center gap-2'><PadlockIcon className='size-3.5 flex-none' /><Dots /></span>;
  return <span className={`block whitespace-pre-line [overflow-wrap:anywhere] ${alone ? 'line-clamp-7' : 'line-clamp-3'}`}><Marked text={blockText(b, true).replace(/^https?:\/\/(www\.)?/, '')} /></span>;
}

/** What a clip looks like, with nothing to press: on its card, small in a card of several, and in the tray. */
export function Face({ card, small = false, live = false }: { card: Card; small?: boolean; live?: boolean }) {
  const k = kindOf(card), it = card.its[0];
  if (k === 'set') return (
    <span className='grid size-full grid-cols-3 gap-1.5 p-2'>
      {card.its.slice(0, 3).map((x) => <span key={x.id} className='relative overflow-hidden rounded-[10px] bg-[var(--shelf-small,var(--background))]'><Face card={{ id: x.id, at: card.at, its: [x], set: false }} small /></span>)}
    </span>
  );
  if (k === 'sound') return <span className='absolute inset-0 overflow-hidden'><SoundFace it={it} size={small ? 'mini' : 'clip'} live={live} /></span>;
  if (k === 'video' && !it.image) return <span className='absolute inset-0 overflow-hidden pb-8'><BareVideo it={it} mini /></span>;
  if (k === 'picture' || k === 'video' || (k === 'link' && it.image)) return <span className='absolute inset-0 overflow-hidden'><Pic it={it} />{it.masked && <PadlockIcon className='absolute left-1/2 top-[42%] size-5 -translate-1/2 text-white' />}{!it.masked && <Length it={it} className={`absolute left-2.5 top-2.5 ${small ? 'hidden' : ''}`} />}</span>;
  if (k === 'colour') { const cols = coloursIn(it).slice(0, 8); return <span className='absolute inset-0 flex'>{cols.map((c, n) => <i key={n} className='flex-1' style={{ background: cssOf(parseColour(c)!) }} />)}</span>; }
  if (k === 'link') { const h = shown(it, hostOf(it.url)); return small ? <span className='flex size-full items-center justify-center text-sm font-semibold uppercase'>{h[0]}</span> : <span className='absolute left-3 top-3 flex size-9 items-center justify-center rounded-[10px] bg-foreground/10 text-sm font-semibold uppercase'>{h[0]}</span>; }
  const full = noteOf(it).blocks.filter(isFull);
  return <span className={`block overflow-hidden text-left text-muted-foreground ${small ? 'p-1.5 text-[9px] leading-3' : 'h-[146px] px-3 pt-3 text-[13px] leading-[18px]'}`}>
    <span className='flex flex-col gap-2'>{firstPieces(full, small ? 1 : 2).map((b, n) => <Lines key={n} b={b} alone={full.length === 1} veiled={!!it.masked} />)}</span>
  </span>;
}

type Props = {
  card: Card; n: number; fav: boolean; picked: boolean; picking: boolean; hit: boolean; done: string; looked: boolean;
  onCopy: () => void; onPick: (range?: boolean) => void; onLook: () => void; onStar: () => void; onDrop: () => void; onMenu: (x: number, y: number) => void; onDragStart: (e: React.DragEvent) => void; onDragEnd: () => void;
};
export function ClipCard({ card, n, fav, picked, picking, hit, done, looked, onCopy, onPick, onLook, onStar, onDrop, onMenu, onDragStart, onDragEnd }: Props) {
  const k = kindOf(card), it = card.its[0], cols = k === 'colour' ? coloursIn(it) : [], Icon = KIND_ICON[k], detail = detailOf(card), wears = wearsOf(card);
  const name = k === 'link' ? pageName(it) : card.set ? card.its.slice(0, 3).map((x) => nameOf({ id: x.id, at: card.at, its: [x], set: false })).join(', ') : nameOf(card);
  // Words and pages say their name themselves, so under them there is only what it is and when.
  const title = card.set || it.media || it.kind === 'image' || (k === 'link' && it.image) ? name : cols.length ? (cols.length > 1 ? cols.slice(0, 2).map((c) => c.toUpperCase()).join(', ') : it.title && it.title.toUpperCase() !== cols[0].toUpperCase() && !it.title.includes('#') ? shown(it, it.title) : '') : '';
  const said = picking ? '' : done || (hit ? 'Already here' : ''); // while selecting the tick is there, and the tray says it
  const when = said ? <span className='flex flex-none items-center gap-1 font-medium text-foreground'>{done ? <CheckIcon className='size-3.5' /> : <CopyIcon className='size-3.5' />}{said}</span> : <span className='pd-clip-when flex-none'>{ago(card.at)}</span>;
  const key = n < 10 && !picking && !said && <span className='pd-clip-key'>Ctrl {n}</span>;
  return (
    <div data-kyma-still='' data-wears={wears} data-kind={k} data-clip={card.id} data-hit={hit || undefined} data-picked={picked || looked || undefined} data-picking={picking || undefined} data-words={title ? undefined : ''} data-new={Date.now() - card.at < 15000 || undefined} style={{ '--tint': tintOf(card), '--of': KIND_TINT[k], ...(wears === 'colour' ? { '--ink': inkOn(parseColour(cols[0])!) } : {}) } as React.CSSProperties} draggable onContextMenu={(e) => { e.preventDefault(); const r = e.currentTarget.getBoundingClientRect(); if (e.clientX || e.clientY) onMenu(e.clientX, e.clientY); else onMenu(r.left + 16, r.top + 40); }} onDragStart={onDragStart} onDragEnd={onDragEnd} className='pd-clip group/clip'>
      <ShelfFace card={card} live={!picking} />
      <span className='pd-clip-foot pointer-events-none absolute inset-x-(--in) bottom-[calc(var(--in)-2px)] z-[1] flex flex-col gap-0.5 text-xs leading-4 text-muted-foreground'>
        <span className='flex items-center gap-1.5'><Icon className='size-3.5 flex-none text-[var(--kind)]' /><span className='flex-none font-medium text-[var(--kind)]'>{card.set ? 'Together' : k === 'text' ? 'Note' : KIND_LABEL[k]}</span><span className='relative flex min-w-0 flex-1 self-stretch'>{detail && !said && <span className='pd-clip-detail truncate tabular-nums'>{detail}</span>}{key && <span className={`absolute top-0 ${title ? 'right-0' : 'left-0'}`}>{key}</span>}</span>{!title && when}</span>
        {title && <span className='flex items-center gap-2'><span className='min-w-0 flex-1 truncate text-[13px] font-medium leading-[18px] text-foreground'>{title}</span>{when}</span>}
      </span>
      <button type='button' data-go='' aria-label={picking ? `${picked ? 'Unselect' : 'Select'} ${name}` : `Preview ${name}`} aria-pressed={picking ? picked : undefined} aria-expanded={picking ? undefined : looked}
        onClick={(e) => (picking || e.ctrlKey || e.metaKey || e.shiftKey ? onPick(e.shiftKey) : onLook())} className='absolute! inset-0 z-[2] cursor-pointer rounded-[20px] outline-none focus-visible:ring-3 focus-visible:ring-inset focus-visible:ring-ring' />
      {/* The tick stands where the time was, so it never lies on what the card says. */}
      {picking && <span aria-hidden className='pd-clip-tick' data-on={picked || undefined}>{picked && <CheckIcon className='size-3.5' />}</span>}
      {!picking && <NamePill small label={`What to do with ${name}`} className={`absolute! right-2 z-[4] opacity-0 ${title ? 'top-2' : 'bottom-2'} group-focus-within/clip:opacity-100 group-hover/clip:opacity-100`}>
        <Act icon={<CopyIcon />} word='Copy' done={done} aria-label={`Copy ${name}`} title={n < 10 ? `Copy (Ctrl ${n})` : 'Copy'} onClick={onCopy} />
        <PinButton words star on={fav} label={`Pin ${name}`} offLabel={`Unpin ${name}`} title={fav ? tip('Unpin', 'shelfPin') : `${tip('Pin', 'shelfPin')}: it stays for good`} onChange={onStar} />
        <Act icon={<TakeOffIcon />} word='Remove' aria-label={`Remove ${name} from Shelf`} title={`${tip('Take off the Shelf', 'shelfOff')}. It stays in Pandora.`} onClick={onDrop} />
      </NamePill>}
    </div>
  );
}
