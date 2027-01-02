// The drop-to-save moment. Something dropped into Pandora (on the gallery, a
// collection in the sidebar, or the P widget) lands as a little file card that
// falls into a pill. The pill gulps it, fills with heat as it saves, then
// settles to "In the box" with a few embers rising off the card.
//
// One look everywhere: the gallery shows it floating above the toasts, the
// widget shows it inside its own morphing frame (`bare`).
//
// Light on purpose: one pill, transforms and opacity only, nothing that
// depends on how many saves the library holds. Reduced motion: no fall, no
// gulp, no embers, the fill just steps.
import * as React from 'react';
import { motion, useReducedMotion, type Transition } from 'motion/react';
import { Button } from '@/components/ui/button';
import { HeatTick } from './HeatIcons';
import { announce } from './announce';
import { FolderIcon, LinkIcon, SoundIcon, TagIcon, UndoIcon, ArrowUpRightIcon, VideoIcon } from './icons';
import { spring, soft, quick, ease } from './motion';
import { Kyma } from './kyma';

export type DropPhase = 'catch' | 'carry' | 'done';
export type DropRun = {
  key: number;
  phase: DropPhase;
  kind: 'image' | 'link';
  thumbs: string[];   // up to 3 pictures of what was dropped (object URLs)
  what?: 'video' | 'sound'; // no picture to show: a sign instead
  tag: string;        // PNG, JPG, GIF, WEBP or LINK, shown on the card
  total: number;      // how many are going in
  done: number;       // how many are in so far
  title: string;      // "Into the box…", "In the box", "12 in the box"
  sub?: string;       // where it's going, or what was skipped
  dupe?: boolean;     // nothing new: it was already in the box (red wave)
};

// What a dropped file is called on its little card.
export function tagOf(f: { type?: string; name?: string }) {
  const t = (/^image\//.test(f.type || '') ? f.type!.split('/')[1] : '') || (f.name || '').split('.').pop() || '';
  const up = t.replace('jpeg', 'jpg').replace('svg+xml', 'svg').toUpperCase();
  return up.length > 4 ? up.slice(0, 4) : up || 'IMG';
}

// Embers that rise off the card when it's in. Fixed offsets so every run looks the same.
const EMBERS = [[-10, -26, 0.9], [2, -34, 0.7], [12, -22, 1], [-2, -18, 0.6], [16, -30, 0.75], [-14, -16, 0.65]] as const;

export function DropSave({ run, bare = false, asLi = false, onCancel, onUndo, onTag, onChange, onView }: {
  run: DropRun; bare?: boolean; asLi?: boolean;
  onCancel?: () => void; onUndo?: () => void; /** opens the tags beside the button */ onTag?: (at: DOMRect) => void; /** another collection */ onChange?: (at: DOMRect) => void; onView?: () => void;
}) {
  const reduce = useReducedMotion();
  const done = run.phase === 'done';
  const many = run.total > 1;
  // How full the pill is. One file: creeps towards most of the way, then fills when it's in.
  const p = done ? 1 : run.phase === 'catch' ? 0 : many ? Math.max(0.08, run.done / run.total) : 0.82;
  const fillT: Transition = reduce ? { duration: 0 }
    : done ? { duration: 0.32, ease }
    : many ? soft
    : { duration: 2.6, ease: [0.1, 0.7, 0.3, 1] };
  const back = Math.min(run.total, 3) - 1; // cards peeking out behind the first one

  // Read out when it starts and when it's in (not every file along the way).
  React.useEffect(() => { if (run.phase !== 'carry') announce([run.title, run.sub].filter(Boolean).join('. ')); }, [run.phase, run.key]); // eslint-disable-line react-hooks/exhaustive-deps
  const Root = asLi ? motion.li : motion.div;
  return (
    <Root
      data-drop-phase={run.phase}
      initial={bare || reduce ? { opacity: 0 } : { opacity: 0, y: 18, scale: 0.92 }}
      animate={reduce || bare ? { opacity: 1 } : { opacity: 1, y: 0, scale: 1, transition: spring }}
      exit={{ opacity: 0, y: bare || reduce ? 0 : 10, scale: bare || reduce ? 1 : 0.97, transition: quick }}
      className={bare
        ? 'relative flex h-14 w-[min(392px,100vw)] items-center gap-2.5 pl-2 pr-2'
        : `pointer-events-auto relative h-14 w-[min(360px,calc(100vw-288px))] min-w-[248px] rounded-full border bg-popover text-popover-foreground shadow-xl ring-1 ring-black/40 transition-[border-color] duration-300 ${done ? (run.dupe ? 'border-destructive/50' : 'border-[color-mix(in_oklch,var(--heat-2)_60%,transparent)]') : 'border-foreground/10'}`}
    >
      {(() => { const body = (<>
      {/* the fill: slides in from the left (a transform, so it stays cheap) */}
      <span aria-hidden className='pointer-events-none absolute inset-0 overflow-hidden rounded-[inherit]'>
        <motion.span
          className='absolute inset-0'
          style={{ background: 'linear-gradient(90deg, color-mix(in oklch, var(--heat-1) 24%, transparent), color-mix(in oklch, var(--heat-2) 30%, transparent))' }}
          initial={{ x: '-100%' }}
          animate={{ x: `${(p - 1) * 100}%`, opacity: done ? (reduce ? 0.5 : [1, 1, 0.45]) : 1 }}
          transition={done && !reduce ? { x: fillT, opacity: { duration: 1.1, times: [0, 0.35, 1] } } : fillT}
        >
          {/* bright leading edge while it's still filling */}
          {!done && <span className='absolute inset-y-2 right-0 w-0.5 rounded-full' style={{ background: 'var(--heat)' }} />}
        </motion.span>
      </span>

      {/* the dropped thing, as a little file card */}
      <span data-kyma-still='' className='relative z-[1] flex size-10 flex-none items-center justify-center rounded-full'>
        {Array.from({ length: back }).map((_, k) => (
          <motion.span key={k} aria-hidden
            className='absolute h-10 w-8 rounded-lg bg-muted ring-1 ring-foreground/15'
            initial={reduce ? false : { opacity: 0, y: -30, rotate: 0 }}
            animate={{ opacity: done ? 0 : 1, y: 0, rotate: k ? 7 : -7, x: k ? 3 : -3, transition: reduce ? { duration: 0 } : { ...spring, delay: 0.05 * (k + 1) } }} />
        ))}
        <motion.span
          className='relative flex h-10 w-8 items-center justify-center overflow-hidden rounded-lg bg-muted shadow-sm ring-1 ring-foreground/15'
          initial={reduce ? { opacity: 0 } : { opacity: 0, y: -40, rotate: -14, scale: 1.12 }}
          animate={done
            ? { opacity: 1, y: 0, rotate: 0, scale: 1, width: 40, borderRadius: 20 }
            : { opacity: 1, y: 0, rotate: 0, scale: 1, width: 32, borderRadius: 8 }}
          transition={reduce ? { duration: 0 } : spring}
        >
          {run.thumbs[0]
            ? <img src={run.thumbs[0]} alt='' draggable={false} className='size-full object-cover' />
            : run.what === 'sound' ? <SoundIcon className='size-4 text-muted-foreground' /> : run.what === 'video' ? <VideoIcon className='size-4 text-muted-foreground' /> : <LinkIcon className='size-4 text-muted-foreground' />}
          <motion.span
            className='absolute bottom-0.5 left-0.5 rounded-[3px] bg-foreground px-[3px] text-[7px] font-bold leading-[10px] tracking-wide text-background'
            animate={{ opacity: done ? 0 : 1 }} transition={quick}>{run.tag}</motion.span>
        </motion.span>
        {done && !run.dupe && (
          <span className='pd-badge pd-heat absolute -bottom-0.5 -right-0.5 flex size-4 items-center justify-center rounded-full ring-2 ring-card'>
            <HeatTick size={10} on />
          </span>
        )}
        {done && !run.dupe && !reduce && EMBERS.map(([x, y, s], k) => (
          <motion.span key={`${run.key}-${k}`} aria-hidden data-dw-skip=''
            className='pd-heat pointer-events-none absolute left-1/2 top-1/2 size-1.5 rounded-full'
            initial={{ opacity: 0, x: 0, y: 0, scale: s }}
            animate={{ opacity: [0, 1, 0], x, y, scale: s * 0.4 }}
            transition={{ duration: 0.9, delay: 0.08 + k * 0.035, ease: 'easeOut' }} />
        ))}
      </span>

      {/* words */}
      <span className='relative z-[1] flex min-w-0 flex-1 flex-col'>
        <span className='flex min-w-0 items-baseline gap-1.5'>
          <span key={run.title} className={`truncate text-sm font-semibold ${reduce ? '' : 'pd-tick'}`}>{run.title}</span>
          {many && !done && <span className='flex-none text-xs tabular-nums text-muted-foreground'><span key={run.done} className={reduce ? '' : 'pd-tick'}>{Math.min(run.done + 1, run.total)}</span> of {run.total}</span>}
        </span>
        {run.sub && <span className='truncate text-xs text-muted-foreground' title={run.sub}>{run.sub}</span>}
      </span>

      {/* actions */}
      {!done && many && onCancel && (
        <Button variant='ghost' size='lg' className='relative z-[1] rounded-full px-3' onClick={onCancel}>Cancel</Button>
      )}
      {done && !run.dupe && onUndo && (
        <Button variant='ghost' size='icon-lg' className='relative z-[1] rounded-full text-muted-foreground hover:text-foreground' aria-label={run.done > 1 ? 'Undo, take these out' : 'Undo, take it out'} title='Undo' onClick={onUndo}><UndoIcon /></Button>
      )}
      {done && !run.dupe && onChange && (
        <Button variant='ghost' size='icon-lg' className='relative z-[1] -ml-1.5 rounded-full text-muted-foreground hover:text-foreground' aria-label='Change the collection' title='Change the collection' onClick={(e) => onChange(e.currentTarget.getBoundingClientRect())}><FolderIcon /></Button>
      )}
      {done && !run.dupe && onTag && (
        <Button variant='ghost' size='icon-lg' className='relative z-[1] -ml-1.5 rounded-full text-muted-foreground hover:text-foreground' aria-label={run.done > 1 ? 'Label these' : 'Label it'} title='Add labels' onClick={(e) => onTag(e.currentTarget.getBoundingClientRect())}><TagIcon /></Button>
      )}
      {done && onView && (
        <Button variant='secondary' size='icon-lg' className='relative z-[1] rounded-full' aria-label='View in Pandora' onClick={onView}><ArrowUpRightIcon /></Button>
      )}
      </>);
      // the gallery's pill: Kyma crosses it once the drop is in (the widget's
      // bare pill hands over to its own "In the box" pill, which has Kyma too)
      return bare ? body : (
        <Kyma play={done} outcome={run.dupe ? 'dupe' : 'saved'} className='size-full rounded-[inherit] bg-popover' row='relative flex h-full items-center gap-2.5 rounded-full pl-2 pr-2'>{body}</Kyma>
      ); })()}
    </Root>
  );
}
