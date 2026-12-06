// The Trash page. Deleted saves wait here; restore them or delete them forever.
// Anything older than the chosen 30–90 days is deleted automatically (main.js).
import * as React from 'react';
import { KeyBand } from './GreekKey';
import { AnimatePresence, motion } from 'motion/react';
import { api, errText, thumbSrc, type Trashed } from './api';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { CheckIcon, ChevronDownIcon, CloseIcon, DeleteIcon, RestoreIcon, TimerIcon, DeleteForeverIcon } from './icons';
import { HeatEmpty } from './HeatIcons';
import { spring, quick, pop } from './motion';

export const TRASH_DAYS = [30, 45, 60, 90];
const DAY = 86400000;
const at = (t: Trashed) => Date.parse(t.deletedAt) || Date.now();
const HOUR = 3600000;
// Time left before a save in Trash is deleted for good. Under a day it's counted in hours,
// so a save going in 2 hours never reads "tomorrow". The card and the banner share the wording.
const msLeft = (t: Trashed, days: number) => Math.max(0, at(t) + days * DAY - Date.now());
function inTime(ms: number) {
  if (ms < HOUR) return 'under an hour';
  if (ms < DAY - HOUR / 2) { const h = Math.round(ms / HOUR); return `${h} ${h === 1 ? 'hour' : 'hours'}`; }
  const d = Math.max(1, Math.round(ms / DAY)); return `${d} ${d === 1 ? 'day' : 'days'}`;
}

export function TimerPicker({ days, onPick, open, onOpenChange, compact = false }: { days: number; onPick: (d: number) => void; open?: boolean; onOpenChange?: (o: boolean) => void; compact?: boolean }) {
  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <PopoverTrigger render={<Button variant='outline' className={`rounded-full ${compact ? '' : 'h-10 px-4'}`} />}>
        <TimerIcon data-icon='inline-start' />Delete after {days} days<ChevronDownIcon data-icon='inline-end' className='text-muted-foreground' />
      </PopoverTrigger>
      <PopoverContent align='end' className='w-[300px] gap-0 rounded-2xl p-1'>
        <div className='px-2.5 pb-1.5 pt-2'>
          <div className='text-sm font-semibold'>Empty Trash automatically</div>
          <div className='text-xs leading-4.5 text-muted-foreground'>Saves are deleted for good this long after you delete them.</div>
        </div>
        {TRASH_DAYS.map((d) => (
          <button key={d} type='button' onClick={() => onPick(d)}
            className={`flex h-11 w-full items-center gap-3 rounded-xl px-2.5 text-left text-sm outline-none hover:bg-foreground/10 focus-visible:bg-foreground/10 ${d === days ? 'bg-foreground/10' : ''}`}>
            <span className='flex-1'><span className='font-medium'>{d} days</span>{d === 30 && <span className='ml-2 text-xs text-muted-foreground'>Default</span>}</span>
            <span className='text-xs text-muted-foreground'>{d === 30 ? 'About a month' : d === 45 ? '6 weeks' : d === 60 ? '2 months' : '3 months'}</span>
            <span className='w-4'>{d === days && <CheckIcon className='size-4' />}</span>
          </button>
        ))}
      </PopoverContent>
    </Popover>
  );
}

function TrashCard({ t, days, selected, selecting, onSelect, onRestore, onForever }: {
  t: Trashed; days: number; selected: boolean; selecting: boolean; onSelect: () => void; onRestore: () => void; onForever: () => void;
}) {
  const ms = msLeft(t, days);
  const soon = ms < 3.5 * DAY;
  const show = 'opacity-0 group-hover:opacity-100 group-focus-within:opacity-100';
  const src = thumbSrc(t);
  return (
    <motion.article layout exit={{ opacity: 0, scale: 0.94, transition: quick }} transition={spring}
      className={`group relative aspect-[4/3] overflow-hidden rounded-2xl bg-card border ${selected ? 'pd-heat-ring border-transparent' : 'border-foreground/10'}`}>
      <button type='button' onClick={onSelect} aria-label={`Select ${t.title || 'save'}`} className='absolute inset-0 outline-none'>
        {src ? <img src={src} alt='' loading='lazy' decoding='async' className='size-full object-cover opacity-55 grayscale-[35%] transition-[opacity,filter] duration-300 group-hover:opacity-80 group-hover:grayscale-0' />
          : <div className='flex size-full items-center justify-center bg-primary/10 text-sm text-muted-foreground'>{t.site || 'Link'}</div>}
      </button>
      <span className={`pointer-events-none absolute left-2.5 top-2.5 flex h-7 items-center gap-1.5 rounded-full px-2.5 text-xs font-medium backdrop-blur-md ${soon ? 'bg-destructive/85 text-background' : 'bg-background/75 text-foreground'}`}>
        <TimerIcon className='size-3.5' />{ms < DAY - HOUR / 2 ? `Deletes in ${inTime(ms)}` : `${inTime(ms)} left`}
      </span>
      {selecting && <span aria-hidden className={`absolute right-2.5 top-2.5 flex size-6 items-center justify-center rounded-full ring-2 ${selected ? 'pd-heat ring-transparent' : 'bg-background/70 ring-foreground/40 backdrop-blur-sm'}`}>{selected && <CheckIcon className='size-3.5' />}</span>}
      {!selecting && (
        <div className={`absolute inset-x-2.5 bottom-2.5 flex gap-1.5 transition-opacity ${show}`}>
          <Button className='h-9 flex-1 rounded-full' onClick={onRestore}><RestoreIcon data-icon='inline-start' />Restore</Button>
          <Button variant='secondary' size='icon' className='size-9 rounded-full bg-background/85 text-destructive backdrop-blur-md hover:bg-background' aria-label='Delete forever' title='Delete forever' onClick={onForever}><DeleteForeverIcon /></Button>
        </div>
      )}
    </motion.article>
  );
}

type ToastFn = (t: { kind: 'ok' | 'bad' | 'info'; text: string; sub?: string; action?: string; act?: () => void; ms?: number }) => void;
export function TrashView({ items, days, onDays, showToast }: { items: Trashed[]; days: number; onDays: (d: number) => void; showToast: ToastFn }) {
  const [gone, setGone] = React.useState<string[]>([]); // hidden at once while main catches up
  const list = items.filter((t) => !gone.includes(t.id));
  // A big Trash (a tenth of a 10,000-save library) is drawn a page at a time:
  // the next cards are added as you scroll near the end.
  const sorted = React.useMemo(() => [...list].sort((a, b) => at(a) - at(b)), [items, gone]); // eslint-disable-line react-hooks/exhaustive-deps
  const [limit, setLimit] = React.useState(120);
  const more = React.useRef<HTMLDivElement>(null);
  React.useEffect(() => {
    const el = more.current; if (!el) return;
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) setLimit((l) => l + 120); }, { rootMargin: '1500px' });
    io.observe(el); return () => io.disconnect();
  }, [limit, list.length > limit]); // eslint-disable-line react-hooks/exhaustive-deps
  const [timerOpen, setTimerOpen] = React.useState(false);
  const [selected, setSelected] = React.useState<string[]>([]);
  const [confirm, setConfirm] = React.useState<null | 'all' | 'some' | string>(null);
  const [selectMode, setSelectMode] = React.useState(false);
  React.useEffect(() => { setSelected((s) => s.filter((id) => items.some((t) => t.id === id))); }, [items]);
  const selecting = selectMode || selected.length > 0;
  const endSelect = () => { setSelected([]); setSelectMode(false); };
  const soonest = list.reduce((m, t) => Math.min(m, msLeft(t, days)), Infinity);
  const plural = (n: number) => `${n} ${n === 1 ? 'save' : 'saves'}`;
  const restore = async (ids: string[]) => {
    setGone((g) => [...g, ...ids]); endSelect();
    try { await api.restoreFromTrash(ids); showToast({ kind: 'ok', text: `Restored ${plural(ids.length)}`, sub: 'Back in the gallery and their collections', ms: 3000 }); }
    catch (e) { setGone((g) => g.filter((x) => !ids.includes(x))); showToast({ kind: 'bad', text: 'Couldn\'t restore', sub: errText(e) }); }
  };
  const forever = async (ids: string[]) => {
    setGone((g) => [...g, ...ids]); endSelect(); setConfirm(null);
    try { await api.deleteForever(ids); showToast({ kind: 'ok', text: `Deleted ${plural(ids.length)} forever`, ms: 3000 }); }
    catch (e) { setGone((g) => g.filter((x) => !ids.includes(x))); showToast({ kind: 'bad', text: 'Couldn\'t delete', sub: errText(e) }); }
  };
  const toConfirm = confirm === 'all' ? list.map((t) => t.id) : confirm === 'some' ? selected : confirm ? [confirm] : [];
  const pick = (d: number) => { onDays(d); setTimerOpen(false); showToast({ kind: 'ok', text: `Trash now empties after ${d} days`, ms: 2600 }); };

  return (
    <>
      <AnimatePresence mode='wait' initial={false}>
        {selecting ? (
          <motion.div key='sel' role='toolbar' aria-label={`${selected.length} selected`} initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0, transition: spring }} exit={{ opacity: 0, y: -6, transition: quick }}
            className='flex flex-wrap items-center gap-2'>
            <Button variant='ghost' size='icon' className='size-10 rounded-full text-muted-foreground' aria-label='Stop selecting' onClick={endSelect}><CloseIcon /></Button>
            <div className='mr-auto flex min-w-0 items-baseline gap-3'>
              <h1 className='m-0 text-xl font-semibold tracking-tight tabular-nums'>{selected.length ? `${selected.length} selected` : 'Select saves'}</h1>
              <span className='text-sm text-muted-foreground'>{selected.length ? `of ${list.length} in Trash` : 'Click the ones you want back, or want gone'}</span>
            </div>
            <Button variant='ghost' className='h-10 rounded-full px-4 text-muted-foreground' onClick={() => setSelected(selected.length === list.length ? [] : list.map((t) => t.id))}>{selected.length === list.length ? 'Select none' : `Select all ${list.length}`}</Button>
            <Button className='h-10 rounded-full px-4' disabled={!selected.length} onClick={() => restore(selected)}><RestoreIcon data-icon='inline-start' />Restore{selected.length ? ` ${selected.length}` : ''}</Button>
            <Button className='h-10 rounded-full bg-destructive px-4 text-background hover:bg-destructive/85' disabled={!selected.length} onClick={() => setConfirm('some')}><DeleteForeverIcon data-icon='inline-start' />Delete forever</Button>
          </motion.div>
        ) : (
          <motion.div key='head' initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0, transition: spring }} exit={{ opacity: 0, y: 6, transition: quick }} className='flex flex-wrap items-center gap-3'>
            <div className='mr-auto flex min-w-0 items-baseline gap-3'>
              <h1 className='m-0 text-xl font-semibold tracking-tight'>Trash</h1>
              <span className='text-sm text-muted-foreground'>{list.length ? `${list.length} ${list.length === 1 ? 'save' : 'saves'}` : 'Nothing here'}</span>
            </div>
            <Button variant='outline' className='h-10 rounded-full px-4' disabled={!list.length} onClick={() => setSelectMode(true)}><CheckIcon data-icon='inline-start' />Select</Button>
            <TimerPicker days={days} onPick={pick} open={timerOpen} onOpenChange={setTimerOpen} />
            <Button variant='outline' className='h-10 rounded-full px-4 text-destructive hover:text-destructive' disabled={!list.length} onClick={() => setConfirm('all')}><DeleteForeverIcon data-icon='inline-start' />Empty Trash</Button>
          </motion.div>
        )}
      </AnimatePresence>

      {list.length > 0 && (
        <div className='flex items-center gap-3 rounded-2xl bg-muted/60 px-4 py-3 text-sm'>
          <TimerIcon className='size-4 flex-none text-muted-foreground' />
          <span className='flex-1 text-muted-foreground'>Deleted saves stay here for <span className='font-medium text-foreground'>{days} days</span>, then they're gone for good. They don't show up in search, collections or the widget.</span>
          {soonest < 3.5 * DAY && <span className='flex-none font-medium text-destructive'>Next one goes in {inTime(soonest)}</span>}
        </div>
      )}

      {list.length ? (
        <motion.div layout className='grid gap-4 [grid-template-columns:repeat(auto-fill,minmax(220px,1fr))]'>
          <AnimatePresence initial={false}>
            {sorted.slice(0, limit).map((t) => (
              <TrashCard key={t.id} t={t} days={days} selected={selected.includes(t.id)} selecting={selecting}
                onSelect={() => setSelected(selected.includes(t.id) ? selected.filter((x) => x !== t.id) : [...selected, t.id])}
                onRestore={() => restore([t.id])} onForever={() => setConfirm(t.id)} />
            ))}
          </AnimatePresence>
        </motion.div>
      ) : null}
      {list.length > limit && <div ref={more} aria-hidden className='h-px' />}
      {list.length ? null : (
        <motion.div variants={pop} initial='initial' animate='animate' className='flex flex-1 flex-col items-center justify-center gap-3 py-24 text-center'>
          <HeatEmpty size={64} />
          <div className='font-heading text-lg font-semibold'>Nothing waiting in Trash</div>
          <p className='m-0 text-sm leading-5 text-muted-foreground'>Like hope in the jar, deleted saves wait here {days} days.</p>
          <KeyBand unit={8} className='mt-1 max-w-[160px] text-foreground/15' />
        </motion.div>
      )}


      <Dialog open={!!confirm} onOpenChange={(o) => { if (!o) setConfirm(null); }}>
        <DialogContent className='[&>[data-slot=dialog-close]]:top-7.5 sm:max-w-[440px]'>
          <DialogHeader>
            <span className='mb-1 flex size-12 items-center justify-center rounded-2xl bg-destructive/15 text-destructive'><DeleteIcon className='size-6' /></span>
            <DialogTitle className='text-xl font-semibold'>{confirm === 'all' ? `Empty Trash?` : `Delete ${toConfirm.length === 1 ? 'this save' : `${toConfirm.length} saves`} forever?`}</DialogTitle>
            <DialogDescription>{confirm === 'all' ? `All ${list.length} saves in Trash are deleted from this PC for good, images included. ` : 'The image and its notes are deleted from this PC for good. '}This can't be undone.</DialogDescription>
          </DialogHeader>
          {toConfirm.length > 1 && (
            <div className='flex -space-x-3'>
              {list.filter((t) => toConfirm.includes(t.id)).slice(0, 6).map((t) => (
                <span key={t.id} className='size-12 overflow-hidden rounded-xl ring-2 ring-popover'>{thumbSrc(t) && <img src={thumbSrc(t) || ''} alt='' className='size-full object-cover' />}</span>
              ))}
              {toConfirm.length > 6 && <span className='flex size-12 items-center justify-center rounded-xl bg-muted text-sm font-medium ring-2 ring-popover'>+{toConfirm.length - 6}</span>}
            </div>
          )}
          <DialogFooter>
            <Button variant='outline' size='lg' onClick={() => setConfirm(null)}>Cancel</Button>
            <Button size='lg' className='bg-destructive text-background hover:bg-destructive/85' onClick={() => forever(toConfirm)}>{confirm === 'all' ? 'Empty Trash' : 'Delete forever'}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
