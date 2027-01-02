// What a thing on a board looks like. The board, presenting and export all draw it with this, so they can't differ.
import * as React from 'react';
import { api, type PlaceExtra, type Placement } from '../api';
import { AlertIcon, DeleteIcon, ExternalIcon, LinkIcon, PadlockIcon, PlayIcon, RestoreIcon } from '../icons';
import { BareVideo, Length, SoundPill } from '../MediaPieces';
import { hush } from '../media';
import { NoteFace } from '../NoteCard';
import { colourRows, cssOf, inkOn, parseColour, type Rgba } from '../notes';
import { shown } from '../secrets';
import { Button } from '@/components/ui/button';
import { Film, usePlaying } from './Film';
import { usePicture } from './mid';
import { cardOf, coloursIn, isTall, nameOf, type Save } from './shape';

export const TEXT_SIZE = { s: 16, m: 24, l: 40, xl: 72 } as const;
/** The colours for texts and arrows. Nothing = the theme's own. */
export const INKS: [string, string][] = [['Grey', '#8C8C8C'], ['Red', '#FB3748'], ['Orange', '#FF6B2C'], ['Yellow', '#E0B400'], ['Green', '#1FC16B'], ['Blue', '#3D7BFF'], ['Purple', '#9A5CFF'], ['Pink', '#FF4FA3']];

const shell = 'relative block size-full overflow-hidden rounded-xl';
/** Dots, the same for everything that is masked: also when it is exported. */
const Dots = ({ what }: { what: string }) => (
  <span className={`${shell} pd-board-dots flex items-center justify-center bg-card text-muted-foreground`}><span className='flex max-w-full items-center gap-1.5 rounded-full bg-background px-3 py-1.5 text-xs font-medium'><PadlockIcon className='size-3.5 flex-none' /><span className='truncate'>{what}</span></span></span>
);
function Gone({ trashed, live, onRemove, onRestore }: { trashed: boolean; live: boolean; onRemove?: () => void; onRestore?: () => void }) {
  return (
    <span className={`${shell} flex flex-col items-center justify-center gap-2 border border-dashed border-foreground/25 bg-card p-2 text-center text-xs text-muted-foreground`}>
      <span className='text-balance'>{trashed ? 'In the trash' : 'No longer in your library'}</span>
      {live && <Button variant='secondary' size='xs' className='nodrag rounded-full' onClick={(e) => { e.stopPropagation(); (trashed ? onRestore : onRemove)?.(); }}>{trashed ? <RestoreIcon data-icon='inline-start' /> : <DeleteIcon data-icon='inline-start' />}{trashed ? 'Restore' : 'Remove'}</Button>}
    </span>
  );
}

/** Flip, greyscale and fade, which a picture and a video can have. */
const look = (x: PlaceExtra | null): React.CSSProperties => ({ transform: x?.flip ? 'scaleX(-1)' : undefined, filter: x?.grey ? 'grayscale(1)' : undefined, opacity: x?.fade });
/** The whole picture, as large as it must be for its cropped part to fill the card. */
const cropped = (x: PlaceExtra | null): React.CSSProperties => { const [l, t, w, h] = x?.crop || [0, 0, 1, 1]; return { left: `${(-l / w) * 100}%`, top: `${(-t / h) * 100}%`, width: `${100 / w}%`, height: `${100 / h}%` }; };

type Props = { row: Placement; it: Save | null; w: number; h: number; /** how large it is on screen, 1 = its own size */ zoom: number; /** it can be used; without it, it is a picture of itself */ live?: boolean; films?: boolean; onExtra?: (x: PlaceExtra) => void; onAll?: () => void; onRemove?: () => void; onRestore?: () => void; words?: boolean };

function Picture({ row, it, w, h, zoom, live, onAll }: Props & { it: Save }) {
  const x = row.extra, [bad, setBad] = React.useState(false), src = usePicture(it, (w / (x?.crop?.[2] || 1)) * zoom * devicePixelRatio), folded = isTall(it) && !x?.crop && !x?.all;
  React.useEffect(() => setBad(false), [src]);
  if (bad) return <span className={`${shell} flex items-center justify-center bg-muted text-xs text-muted-foreground`}>Picture missing</span>;
  return (
    <span className={`${shell} bg-muted/40`}>
      <span className='absolute inset-0' style={look(x)}>{src && <img src={src} alt='' draggable={false} decoding={live ? 'async' : 'sync'} onError={() => setBad(true)} className={`absolute max-w-none ${folded ? 'inset-x-0 top-0 w-full' : ''}`} style={folded ? undefined : cropped(x)} />}</span>
      {folded && live && h > 120 && <span className='pd-board-small absolute inset-x-0 bottom-0 flex justify-center bg-linear-to-t from-black/60 to-transparent pb-3 pt-10'><Button size='sm' variant='secondary' className='nodrag rounded-full' onClick={(e) => { e.stopPropagation(); onAll?.(); }}>Show all</Button></span>}
    </span>
  );
}
function Video({ row, it, w, zoom, live, films, h }: Props & { it: Save }) {
  const x = row.extra, [bad, setBad] = React.useState(!!it.cant), on = usePlaying(row.id), src = usePicture(it, w * zoom * devicePixelRatio);
  if (bad) return (
    <span className={`${shell} flex flex-col items-center justify-center gap-2.5 bg-card p-3 text-center text-sm`}><AlertIcon className='size-5 text-muted-foreground' /><span className='text-balance'>This PC can’t play this format.</span>
      {live && <Button size='sm' variant='secondary' className='nodrag rounded-full' onClick={(e) => { e.stopPropagation(); hush(); void api.playOutside(it.id).catch(() => {}); }}>Open in video player</Button>}</span>
  );
  return (
    <span className={`${shell} bg-black`}>
      <span className='absolute inset-0' style={look(x)}>
        {src ? <img src={src} alt='' draggable={false} decoding={live ? 'async' : 'sync'} className='absolute max-w-none object-cover' style={cropped(x)} /> : <BareVideo it={it} />}
        {live && <Film id={row.id} it={it} extra={x} silently={!!films} style={cropped(x)} onBad={() => setBad(true)} />}
      </span>
      {!on && <><span aria-hidden className='absolute left-1/2 top-1/2 flex size-11 -translate-1/2 items-center justify-center rounded-full bg-black/70 text-white'><PlayIcon className='ml-0.5 size-5' /></span>{h > 90 && <Length it={it} className='pd-board-small absolute bottom-2 left-2' />}</>}
    </span>
  );
}
function Link({ it, w, zoom }: Props & { it: Save }) {
  const src = usePicture(it, 120 * zoom * devicePixelRatio);
  return (
    <span className={`${shell} flex items-stretch border border-foreground/10 bg-card text-left`}>
      <span className='relative h-full w-24 flex-none bg-primary/15 text-highlight'>{src ? <img src={src} alt='' draggable={false} className='absolute inset-0 size-full object-cover' /> : <LinkIcon className='absolute left-1/2 top-1/2 size-6 -translate-1/2' />}</span>
      {w > 150 && <span className='pd-board-small flex min-w-0 flex-1 flex-col justify-center gap-1 px-3.5'><b className='line-clamp-2 text-sm font-medium leading-5 [overflow-wrap:anywhere]'>{shown(it, it.title) || it.site}</b><span className='flex min-w-0 items-center gap-1 text-xs text-muted-foreground'><span className='truncate'>{it.site}</span><ExternalIcon className='size-3 flex-none' /></span></span>}
    </span>
  );
}
/** "#3366CC" the way this one is written here. */
export const codeOf = (c: string, as: PlaceExtra['code']): string => { const v = parseColour(c); return !v ? c : as === 'RGB' || as === 'HSL' ? colourRows(v).find(([n]) => n === as)?.[1] || c : colourRows(v).find(([n]) => n === 'HEX')?.[1] || c.toUpperCase(); };
function Colour({ row, it, w }: Props & { it: Save }) {
  const l = coloursIn(it).map((c) => [c, parseColour(c)] as [string, Rgba | null]).filter((x): x is [string, Rgba] => !!x[1]);
  return <span className={`${shell} flex ring-1 ring-foreground/10 ring-inset`}>{l.map(([c, v], k) => <span key={k} className={`flex min-w-0 flex-1 items-end font-medium leading-4 ${w / l.length < 84 ? 'px-1.5 py-2 text-[10px]' : 'p-2.5 text-xs'}`} style={{ background: cssOf(v), color: inkOn(v) }}><span className='pd-board-small min-w-0 [overflow-wrap:anywhere]'>{codeOf(c, row.extra?.code)}</span></span>)}</span>;
}

export const Face = React.memo(function Face(p: Props) {
  const { row, it, w, live = false } = p;
  if (!it || it.deletedAt) return <Gone trashed={!!it?.deletedAt} live={live} onRemove={p.onRemove} onRestore={p.onRestore} />;
  const card = cardOf(it);
  if (it.masked && card !== 'note') return <Dots what={`Masked ${card}`} />;
  if (card === 'picture') return <Picture {...p} it={it} />;
  if (card === 'video') return <Video {...p} it={it} />;
  if (card === 'sound') return <span className='pd-board-sound block size-full'><SoundPill it={it} live={live} wide={w > 420} /></span>;
  if (card === 'link') return <Link {...p} it={it} />;
  if (card === 'colour') return <Colour {...p} it={it} />;
  if (row.extra?.folded) return <span className={`${shell} flex items-center border border-foreground/10 bg-card px-4`}><b className='truncate text-sm font-medium'>{nameOf(row, it)}</b></span>;
  return <span className={`${shell} border border-foreground/10 bg-card`}><NoteFace it={it} width={w} live={live} /></span>;
});

/** Words on the board itself. */
export const textStyle = (x: PlaceExtra | null): React.CSSProperties => { const s = TEXT_SIZE[x?.size || 'm']; return { fontSize: s, lineHeight: s < 30 ? 1.4 : 1.15, color: x?.colour || 'var(--foreground)', maxWidth: s * 26 }; };
export const TEXT = 'block w-max whitespace-pre-wrap font-heading font-semibold tracking-[-.01em] [overflow-wrap:anywhere]';
