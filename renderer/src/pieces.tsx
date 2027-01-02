// Small pieces the gallery, the page a save opens on, and the note page share.
import * as React from 'react';
// @ts-expect-error plain CommonJS file, bundled by Vite
import RULES from '../../lib/rules.js';
import { chainOf, collectionsRev, imgSrc, infoOf, isIn, labelOf, showsInside, thumbSrc, UNSORTED, type Item, type Rule } from './api';
import { ImageIcon, LinkIcon, PadlockIcon, ShowIcon } from './icons';
import { BareVideo, SoundFace } from './MediaPieces';
import { NoteFace } from './NoteCard';
import { plainWords } from './notes';
import { shown } from './secrets';
import { tagsOf } from './tags';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';

export type Toast = { kind: 'ok' | 'bad' | 'info'; text: string; sub?: string; action?: string; act?: () => void; /** a second button in front of it */ also?: { name: string; act: (at: DOMRect) => void }; ms?: number; icon?: 'download' | 'lock' | 'keys' | 'pin' };
export function copyText(text: string) {
  try { navigator.clipboard.writeText(text); return; } catch { /* fall back */ }
  const t = document.createElement('textarea'); t.value = text; document.body.appendChild(t); t.select();
  document.execCommand('copy'); t.remove();
}
export function isLight(hex: string) {
  const n = parseInt(hex.slice(1), 16); const r = n >> 16, g = (n >> 8) & 255, b = n & 255;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 150;
}
/** Is it in there? */
/** For one that fills itself: what its rule says. deep: with the smaller ones inside it (without it, as the switch says). */
export function memberOf(i: Item, coll: string, deep = showsInside(coll)) {
  if (coll === UNSORTED) return i.collections.length === 0;
  const { rule } = infoOf(coll); if (rule) return fits(rule)(i);
  return deep ? i.collections.some((c) => isIn(c, coll)) : i.collections.includes(coll);
}
const tests = new WeakMap<Rule, { rev: number; at: number; test: (i: Item) => boolean }>();
export function fits(rule: Rule) {
  const had = tests.get(rule), rev = collectionsRev(); if (had && had.rev === rev && Date.now() - had.at < 60000) return had.test;
  const test = RULES.ruleTest(rule, { isIn, tagsOf }) as (i: Item) => boolean; tests.set(rule, { rev, at: Date.now(), test }); return test;
}

// How many saves are in each collection, counted once per list of saves (the sidebar, search and
// the collections page all ask, on every render).
const countCache = new WeakMap<Item[], { rev: number; m: Map<string, number> }>();
export function collCount(all: Item[], coll: string) {
  const had = countCache.get(all), rev = collectionsRev();
  let m = had?.rev === rev ? had.m : undefined;
  if (!m) {
    m = new Map();
    for (const i of all) {
      if (!i.collections.length) m.set(UNSORTED, (m.get(UNSORTED) || 0) + 1);
      for (const c of new Set([...i.collections, ...i.collections.flatMap(chainOf).filter(showsInside)])) m.set(c, (m.get(c) || 0) + 1);
    }
    countCache.set(all, { rev, m });
  }
  const { rule } = infoOf(coll);
  if (rule && !m.has(coll)) m.set(coll, all.filter(fits(rule)).length);
  return m.get(coll) || 0;
}

export function TypePill({ it }: { it: Item }) {
  return it.kind === 'link'
    ? <Badge className='bg-primary/15 text-highlight'>Link</Badge>
    : it.kind === 'note' ? <Badge variant='secondary'>Note</Badge>
    : <Badge variant='secondary'>{it.media === 'video' ? 'Video' : it.media ? 'Sound' : 'Screenshot'}</Badge>;
}

// A masked picture: blurred, with a lock on top. Shown again only when asked.
export function MaskVeil({ onShow, video = false }: { onShow?: () => void; video?: boolean }) {
  return (
    <span className='absolute inset-0 flex items-center justify-center'>
      {onShow
        ? <Button variant='secondary' className='h-9 gap-1.5 rounded-full bg-background/92 px-3.5' onClick={(e) => { e.stopPropagation(); onShow(); }}><ShowIcon data-icon='inline-start' />Show</Button>
        : <span className='flex h-8 items-center gap-1.5 rounded-full bg-background/92 pl-4 pr-5 text-sm font-medium'><PadlockIcon className='size-3.5' />{video ? 'Masked video' : 'Masked'}</span>}
    </span>
  );
}

// Pictures this window has shown once: they come back without fading in again (each fade is a layer of its own
// for the graphics card, and a page of cards has dozens).
const seen = new Set<string>();

export function Thumb({ it, className = '', full = false, fit = 'cover', reveal = false }: { it: Item; className?: string; full?: boolean; fit?: 'cover' | 'contain'; reveal?: boolean }) {
  // A missing thumbnail falls back to the full picture; a picture whose file is gone gets a quiet placeholder.
  const [noThumb, setNoThumb] = React.useState(false);
  const [broken, setBroken] = React.useState(false);
  const src = full || noThumb ? imgSrc(it) : thumbSrc(it);
  const [loaded, setLoaded] = React.useState(() => !!src && seen.has(src));
  if (it.kind === 'note') return <NoteFace it={it} className={className} />;
  if (it.media === 'sound') return <SoundFace it={it} size='mini' reveal={reveal} />;
  const veiled = !!it.masked && !reveal;
  if (it.media && (!src || broken)) return <BareVideo it={it} />;
  if (src && veiled) return (
    <span className='relative block size-full overflow-hidden'>
      <img src={src} alt='' loading='lazy' decoding='async' draggable={false} className={`block size-full scale-110 object-cover blur-2xl ${className}`} />
      <MaskVeil video={it.isVideo} />
    </span>
  );
  if (src && broken) return <div className={`flex size-full flex-col items-center justify-center gap-1.5 bg-muted/40 px-3 text-center text-xs text-muted-foreground ${className}`}><ImageIcon className='size-6' />Picture missing</div>;
  if (src) return <img src={src} alt='' loading='lazy' decoding='async' draggable={false} onLoad={() => { seen.add(src); setLoaded(true); }} onError={() => (!full && !noThumb && it.thumb ? setNoThumb(true) : setBroken(true))} className={`pd-img-load block size-full ${fit === 'contain' ? 'object-contain' : 'object-cover'} transition-opacity duration-300 ${loaded ? 'pd-loaded' : ''} ${className}`} />;
  return (
    <div className={`flex size-full flex-col items-center justify-center gap-1.5 bg-primary/15 text-highlight ${className}`}>
      <LinkIcon className='size-6' /><span className='max-w-[80%] truncate text-xs'>{it.site || 'Link'}</span>
    </div>
  );
}

// Built once per save (a changed save arrives as a new object), and again when a collection changes (its tags
// are searched too), so typing doesn't put 10,000 texts together for every letter.
const searchCache = new WeakMap<Item, { rev: number; text: string }>();
/** The words of a save: what was read in a picture, or a note without its signs and picture lines. */
export const textIn = (i: Item) => (i.kind === 'note' && i.text ? plainWords(i.text) : i.text);
export function searchable(i: Item) {
  const rev = collectionsRev(), had = searchCache.get(i);
  if (had && had.rev === rev) return had.text;
  // Notes, note text and words read from pictures are all searchable; while a save is masked, its secrets aren't.
  const text = [shown(i, i.title), i.site, shown(i, i.url), shown(i, textIn(i)), ...i.collections.flatMap(chainOf).map(labelOf), ...tagsOf(i).map((t) => `#${t}`), ...i.comments.map((c) => shown(i, c.text))].join('\n').toLowerCase();
  searchCache.set(i, { rev, text });
  return text;
}

