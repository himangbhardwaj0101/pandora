// One clip on the Shelf. A click copies it, Ctrl click selects it, and it can be dragged into any app. What
// is private in a masked save is only ever dots or a blur here.
import * as React from 'react';
import { imgSrc, sourceOf, thumbSrc, type Item } from './api';
import { CheckIcon, CloseIcon, CopyIcon, LinkIcon, PadlockIcon, ShowIcon, StackIcon, StarIcon } from './icons';
import { Button } from '@/components/ui/button';
import { SourceMark } from './SourceMark';
import { BareVideo, Length, SoundFace } from './MediaPieces';
import { Painted, TickBox } from './NoteCard';
import { blockText, cssOf, inkOn, isFull, KIND_NAME, noteOf, parseColour, type Block } from './notes';
import { clock } from './media';
import { shown } from './secrets';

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
  return l === 'plain' ? 'text' : l === 'masked' ? 'private' : l;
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
export function Pic({ it, full = false, reveal = false, fit = 'object-cover', className = '' }: { it: Item; full?: boolean; reveal?: boolean; fit?: string; className?: string }) {
  const [gone, setGone] = React.useState(false);
  const src = full && !it.masked ? imgSrc(it) : full && reveal ? imgSrc(it) : thumbSrc(it), veiled = !!it.masked && !reveal;
  if (!src || gone) return <span className={`flex size-full items-center justify-center bg-primary/15 text-highlight ${className}`}><LinkIcon className='size-6' /></span>;
  return <img src={src} alt='' draggable={false} onError={() => setGone(true)} className={`size-full ${veiled ? 'scale-125 object-cover blur-2xl' : fit} ${className}`} />;
}

const Dots = () => <span className='font-mono tracking-[.2em]'>••••••••</span>;
function Lines({ b, alone }: { b: Block; alone: boolean }) {
  if (b.kind === 'list') return <span className='flex flex-col gap-1.5'>{b.items.slice(0, alone ? 5 : 2).map((i, n) => <span key={n} className='flex min-w-0 items-center gap-2'><TickBox on={i.done} className='size-4!' /><span className={`truncate ${i.done ? 'line-through opacity-60' : ''}`}>{i.t}</span></span>)}</span>;
  if (b.kind === 'code') return <span className='block overflow-hidden whitespace-pre font-mono text-[11px] leading-4'><Painted text={b.text.split('\n').slice(0, alone ? 6 : 2).join('\n')} lang={b.lang} /></span>;
  if (b.kind === 'colour') return <span className='flex h-6 gap-1 overflow-hidden rounded-lg'>{b.cols.slice(0, 6).map((c, n) => <i key={n} className='flex-1 rounded-[4px]' style={{ background: cssOf(parseColour(c)!) }} />)}</span>;
  if (b.kind === 'secret') return <span className='flex items-center gap-2'><PadlockIcon className='size-3.5 flex-none' /><Dots /></span>;
  return <span className={`block whitespace-pre-line [overflow-wrap:anywhere] ${alone ? 'line-clamp-7' : 'line-clamp-3'}`}>{blockText(b, true).replace(/^https?:\/\/(www\.)?/, '')}</span>;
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
    <span className='flex flex-col gap-2'>{full.slice(0, small ? 1 : 2).map((b, n) => <Lines key={n} b={b} alone={full.length === 1} />)}</span>
  </span>;
}

const dark = 'bg-black/90 text-white hover:bg-black hover:text-white';
type Props = {
  card: Card; n: number; fav: boolean; picked: boolean; picking: boolean; hit: boolean; done: string; looked: boolean;
  onCopy: () => void; onPick: (range?: boolean) => void; onLook: () => void; onStar: () => void; onDrop: () => void; onMenu: (x: number, y: number) => void; onDragStart: (e: React.DragEvent) => void; onDragEnd: () => void;
};
export function ClipCard({ card, n, fav, picked, picking, hit, done, looked, onCopy, onPick, onLook, onStar, onDrop, onMenu, onDragStart, onDragEnd }: Props) {
  const k = kindOf(card), it = card.its[0], pic = !!it.image && (k === 'picture' || k === 'video' || k === 'link'), snd = k === 'sound', cols = k === 'colour' ? coloursIn(it) : [];
  const name = nameOf(card);
  const title = pic || it.media || k === 'set' ? name : k === 'link' ? shown(it, hostOf(it.url)) : cols.length === 1 ? cols[0].toUpperCase() : cols.length ? `${cols.length} colours` : '';
  // Something to look at sits in a frame of its own; words get the whole card. Under both: what it is, its name, and when.
  const framed = pic || snd || k === 'video' || k === 'set' || cols.length > 0, link = k === 'link' && !pic, words = !framed && !link;
  const what = it.media && !it.masked && it.length ? `${KIND_LABEL[k]}, ${clock(it.length)}` : card.set ? KIND_LABEL[k] : it.kind === 'note' ? KIND_NAME[noteOf(it).sum.label] : KIND_LABEL[k];
  const when = done ? <span className='flex flex-none items-center gap-1 text-foreground'><CheckIcon className='size-3.5' />{done}</span> : <span className='flex-none'>{ago(card.at)}</span>;
  const key = n < 10 && <span className='flex-none opacity-0 transition-opacity duration-150 group-focus-within/clip:opacity-100 group-hover/clip:opacity-100'>Ctrl {n}</span>;
  return (
    <div data-kyma-still='' data-clip={card.id} data-hit={hit || undefined} data-picked={picked || looked || undefined} draggable onContextMenu={(e) => { e.preventDefault(); const r = e.currentTarget.getBoundingClientRect(); if (e.clientX || e.clientY) onMenu(e.clientX, e.clientY); else onMenu(r.left + 16, r.top + 40); }} onDragStart={onDragStart} onDragEnd={onDragEnd} className='pd-clip group/clip'>
      {framed && <span className='pd-clip-pic'><Face card={card} live={!picking} /></span>}
      {words && <Face card={card} />}
      {link && <span className='absolute inset-x-3 top-3 flex flex-col gap-1 text-[13px] leading-[18px]'>
        <span className='mb-1 flex items-center gap-2 text-xs text-muted-foreground'><SourceMark source={sourceOf(it)} size={20} className='rounded-md!' /><span className='truncate'>{sourceOf(it)}</span></span>
        <b className='line-clamp-2 text-sm font-semibold leading-5'>{name}</b>
        <span className='line-clamp-2 text-xs leading-4 text-muted-foreground [overflow-wrap:anywhere]'>{shown(it, (it.url || '').replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, ''))}</span>
      </span>}
      <span className='pointer-events-none absolute inset-x-3 bottom-2.5 z-[1] flex flex-col gap-0.5 text-xs leading-4 text-muted-foreground'>
        {framed && <span className='flex items-center gap-1.5'><span className='truncate'>{what}</span><span className='ml-auto' />{key}</span>}
        <span className='flex items-center gap-2'>
          {framed ? <span className='min-w-0 flex-1 truncate text-[13px] font-medium leading-[18px] text-foreground'>{title}</span> : <><span className='min-w-0 truncate leading-[18px]'>{link ? 'Link' : what}</span><span className='flex-1' />{key}</>}
          {when}
        </span>
      </span>
      <button type='button' data-go='' aria-label={picking ? `${picked ? 'Unselect' : 'Select'} ${name}` : `Copy ${name}`} aria-pressed={picking ? picked : undefined}
        onClick={(e) => (picking || e.ctrlKey || e.metaKey || e.shiftKey ? onPick(e.shiftKey) : onCopy())} className='absolute! inset-0 z-[2] cursor-pointer rounded-[16px] outline-none focus-visible:ring-3 focus-visible:ring-inset focus-visible:ring-ring' />
      {picking && <span aria-hidden className={`pointer-events-none absolute right-2.5 top-2.5 z-[2] flex size-5 items-center justify-center rounded-full ${picked ? 'bg-foreground text-background' : 'bg-black/55 ring-[1.5px] ring-inset ring-white/85'}`}>{picked && <CheckIcon className='size-3.5' />}</span>}
      {hit && !picked && <span className='absolute left-2.5 top-2.5 z-[2] flex h-7 items-center gap-1.5 rounded-full bg-black/90 pl-2 pr-3 text-xs font-semibold text-white transition-opacity group-hover/clip:opacity-0'><CopyIcon className='size-3.5 text-[var(--glow-bright)]' />Already here</span>}
      {!picking && !framed && <span aria-hidden className={`pointer-events-none absolute inset-x-0 top-0 z-[1] ${link ? 'h-9' : 'h-14'} opacity-0 transition-opacity duration-150 group-focus-within/clip:opacity-100 group-hover/clip:opacity-100`} style={{ background: 'radial-gradient(150px 44px at calc(100% - 52px) 24px, var(--shelf-card, var(--card)) 62%, transparent)' }} />}
      {!picking && <span className='absolute right-2 top-2 z-[4] flex gap-1 opacity-0 transition-opacity duration-150 group-focus-within/clip:opacity-100 group-hover/clip:opacity-100'>
        <Button variant='ghost' size='icon-sm' className={dark} aria-label={`Preview ${name}`} title='Preview (Space)' onClick={onLook}><ShowIcon /></Button>
        <Button variant='ghost' size='icon-sm' className={`${dark} ${fav ? 'text-[var(--glow-bright)]! [&_path]:fill-current' : ''}`} aria-pressed={fav} aria-label={`${fav ? 'Unpin' : 'Pin'} ${name}`} title={fav ? 'Unpin' : 'Pin it: it stays for good'} onClick={onStar}><StarIcon /></Button>
        <Button variant='ghost' size='icon-sm' className={dark} aria-label={`Remove ${name} from Shelf`} title='Remove from Shelf. It stays in Pandora.' onClick={onDrop}><CloseIcon /></Button>
      </span>}
    </div>
  );
}
