// Small pieces the gallery, the page a save opens on, and the note page share.
import * as React from 'react';
import { imgSrc, infoOf, thumbSrc, UNSORTED, type Item } from './api';
import { LinkIcon, PadlockIcon, ShowIcon } from './icons';
import { NoteFace } from './NoteCard';
import { shown } from './secrets';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';

export type Toast = { kind: 'ok' | 'bad' | 'info'; text: string; sub?: string; action?: string; act?: () => void; ms?: number; icon?: 'download' | 'lock' | 'keys' | 'pin' };
export function copyText(text: string) {
  try { navigator.clipboard.writeText(text); return; } catch { /* fall back */ }
  const t = document.createElement('textarea'); t.value = text; document.body.appendChild(t); t.select();
  document.execCommand('copy'); t.remove();
}
export function isLight(hex: string) {
  const n = parseInt(hex.slice(1), 16); const r = n >> 16, g = (n >> 8) & 255, b = n & 255;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 150;
}
export function memberOf(i: Item, coll: string) { return coll === UNSORTED ? i.collections.length === 0 : i.collections.includes(coll); }

export function TypePill({ it }: { it: Item }) {
  return it.kind === 'link'
    ? <Badge className='bg-primary/15 text-highlight'>Link</Badge>
    : it.kind === 'note' ? <Badge variant='secondary'>Note</Badge>
    : <Badge variant='secondary'>Screenshot</Badge>;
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

export function Thumb({ it, className = '', full = false, fit = 'cover', reveal = false }: { it: Item; className?: string; full?: boolean; fit?: 'cover' | 'contain'; reveal?: boolean }) {
  const src = full ? imgSrc(it) : thumbSrc(it);
  const [loaded, setLoaded] = React.useState(false);
  if (it.kind === 'note') return <NoteFace it={it} className={className} />;
  const veiled = !!it.masked && !reveal;
  if (src && veiled) return (
    <span className='relative block size-full overflow-hidden'>
      <img src={src} alt='' loading='lazy' decoding='async' draggable={false} className={`block size-full scale-110 object-cover blur-2xl ${className}`} />
      <MaskVeil video={it.isVideo} />
    </span>
  );
  if (src) return <img src={src} alt='' loading='lazy' decoding='async' draggable={false} onLoad={() => setLoaded(true)} className={`pd-img-load block size-full ${fit === 'contain' ? 'object-contain' : 'object-cover'} transition-opacity duration-300 ${loaded ? 'pd-loaded' : ''} ${className}`} />;
  return (
    <div className={`flex size-full flex-col items-center justify-center gap-1.5 bg-primary/15 text-highlight ${className}`}>
      <LinkIcon className='size-6' /><span className='max-w-[80%] truncate text-xs'>{it.site || 'Link'}</span>
    </div>
  );
}

export function searchable(i: Item) {
  // Notes, note text and words read from pictures are all searchable; while a save is masked, its secrets aren't.
  return [shown(i, i.title), i.site, shown(i, i.url), shown(i, i.text), ...i.collections, ...i.collections.flatMap((c) => infoOf(c).tags || []), ...i.comments.map((c) => shown(i, c.text))].join('\n').toLowerCase();
}

