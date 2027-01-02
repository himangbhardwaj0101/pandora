// The Trash page. Deleted saves wait here; restore them or delete them forever.
// Anything older than the chosen 30–90 days is deleted automatically (main.js).
import * as React from 'react';
import { os } from './os';
import { KeyBand } from './GreekKey';
import { AnimatePresence, motion } from 'motion/react';
import { api, errText, thumbSrc, type GoneColl, type Trashed } from './api';
import { didNow, undoIt } from './Moves';
import { shown } from './secrets';
import { plainWords } from './notes';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { BoardIcon, CheckIcon, ChevronDownIcon, CloseIcon, DeleteIcon, RestoreIcon, TimerIcon, DeleteForeverIcon } from './icons';
import { HeatEmpty } from './HeatIcons';
import { spring, quick, pop } from './motion';
import { Kyma } from './kyma';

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
      <PopoverTrigger render={<Button variant='outline' className={`rounded-full ${compact ? '' : 'h-9'}`} />}>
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

function TrashCard({ t, order, days, selected, selecting, onSelect, onRestore, onForever }: {
  t: Trashed; order: string; days: number; selected: boolean; selecting: boolean; onSelect: () => void; onRestore: () => void; onForever: () => void;
}) {
  const ms = msLeft(t, days);
  const soon = ms < 3.5 * DAY;
  const show = 'opacity-0 group-hover:opacity-100 group-focus-within:opacity-100';
  const src = thumbSrc(t);
  return (
    <motion.article data-fold='card' layout layoutDependency={order} exit={{ opacity: 0, scale: 0.94, transition: quick }} transition={spring}
      className={`group relative aspect-[4/3] overflow-hidden rounded-2xl bg-card border ${selected ? 'pd-heat-ring border-transparent' : 'border-foreground/10'}`}>
      <button type='button' data-grid-cell onClick={onSelect} aria-pressed={selected} aria-label={`Select ${shown(t, t.title) || 'save'}${src || t.kind === 'note' ? '' : `, ${(t.kind as string) === 'board' ? 'Board' : t.site || 'Link'}`}`} className='absolute inset-0 rounded-[inherit] outline-none focus-visible:ring-3 focus-visible:ring-inset focus-visible:ring-ring/50'>
        {t.kind === 'note' ? <div className='flex size-full flex-col gap-1.5 overflow-hidden p-4 pt-12 text-left opacity-70 transition-opacity group-hover:opacity-100'><span className='line-clamp-5 whitespace-pre-wrap text-sm leading-5 text-foreground/85 [overflow-wrap:anywhere]'>{shown(t, plainWords(t.text || '')) || shown(t, t.title)}</span></div>
          : src ? <img src={src} alt='' loading='lazy' decoding='async' className={`size-full object-cover opacity-55 grayscale-[35%] transition-[opacity,filter] duration-300 group-hover:opacity-80 group-hover:grayscale-0 ${t.masked ? 'scale-110 blur-2xl' : ''}`} />
          : <div className='flex size-full items-center justify-center bg-primary/10 text-sm text-muted-foreground'>{(t.kind as string) === 'board' ? <span className='flex max-w-[85%] flex-col items-center gap-2 pt-6 text-center'><BoardIcon className='size-5' /><span className='line-clamp-2'>{t.title}</span></span> : t.site || 'Link'}</div>}
      </button>
      <span className={`pointer-events-none absolute left-2.5 top-2.5 flex h-7 items-center gap-1.5 rounded-full px-3.5 text-xs font-medium ${soon ? 'bg-destructive/85 not-dark:bg-destructive/95 text-background' : 'bg-background/92 text-foreground'}`}>
        <TimerIcon className='size-3.5' />{ms < DAY - HOUR / 2 ? `Deletes in ${inTime(ms)}` : `${inTime(ms)} left`}
      </span>
      {selecting && <span aria-hidden className={`absolute right-2.5 top-2.5 flex size-6 items-center justify-center rounded-full ring-2 ${selected ? 'pd-heat ring-transparent' : 'bg-background/92 ring-foreground/40'}`}>{selected && <CheckIcon className='size-3.5' />}</span>}
      {!selecting && (
        <div className={`absolute inset-x-2.5 bottom-2.5 flex gap-1.5 transition-opacity ${show}`}>
          <Button className='h-9 flex-1 rounded-full' onClick={onRestore}><RestoreIcon data-icon='inline-start' />Restore</Button>
          <Button variant='secondary' size='icon' className='size-9 rounded-full bg-background/92 text-destructive hover:bg-background' aria-label='Delete forever' title='Delete forever' onClick={onForever}><DeleteForeverIcon /></Button>
        </div>
      )}
    </motion.article>
  );
}

type ToastFn = (t: { kind: 'ok' | 'bad' | 'info'; text: string; sub?: string; action?: string; act?: () => void; ms?: number }) => void;
/** A deleted collection: it comes back with the smaller ones in it, its boards and its order. */
function GoneRow({ c, days, showToast }: { c: GoneColl; days: number; showToast: ToastFn }) {
  const [sure, setSure] = React.useState(false), left = Math.max(0, Date.parse(c.at) + days * DAY - Date.now()), n = (k: number, w: string) => k && `${k} ${w}${k === 1 ? '' : 's'}`;
  const back = async () => { try { await api.collections.restore([c.id]); const did = await didNow(); showToast({ kind: 'ok', text: `Restored ${c.name}`, sub: 'With its saves, its order and its boards.', action: 'Undo', act: () => undoIt(did), ms: 5000 }); } catch (e) { showToast({ kind: 'bad', text: 'Couldn\'t restore', sub: errText(e) }); } };
  const gone = async () => { setSure(false); try { await api.collections.purge([c.id]); showToast({ kind: 'ok', text: `Deleted ${c.name} forever`, ms: 3000 }); } catch (e) { showToast({ kind: 'bad', text: 'Couldn\'t delete', sub: errText(e) }); } };
  return (
    <div className='flex min-h-16 items-center gap-3 rounded-2xl border border-foreground/10 bg-card py-2.5 pl-4 pr-2.5'>
      <span aria-hidden className='size-3 flex-none rounded-full' style={{ background: c.color || 'var(--muted-foreground)' }} />
      <span className='flex min-w-0 flex-1 flex-col'><span title={c.name} className='truncate text-sm font-medium'>{c.name}</span>
        <span className='truncate text-xs text-muted-foreground'>{[n(c.ids.length - 1, 'collection') && `${n(c.ids.length - 1, 'collection')} in it`, n(c.saves, 'save'), n(c.boards, 'board'), `${inTime(left)} left`].filter(Boolean).join(' · ')}</span></span>
      <Button className='h-9 flex-none rounded-full' aria-label={`Restore ${c.name}`} onClick={back}><RestoreIcon data-icon='inline-start' />Restore</Button>
      <Button variant='ghost' size='icon' className='size-9 flex-none rounded-full text-destructive' aria-label={`Delete ${c.name} forever`} title='Delete forever' onClick={() => setSure(true)}><DeleteForeverIcon /></Button>
      <Dialog open={sure} onOpenChange={setSure}>
        <DialogContent showCloseButton={false} role='alertdialog' className='sm:max-w-[420px]'>
          <DialogHeader><DialogTitle className='text-xl font-semibold [overflow-wrap:anywhere]'>Delete {c.name} forever?</DialogTitle>
            <DialogDescription>{c.boards ? 'Its boards go too. ' : ''}Your saves stay in your library. This can’t be undone.</DialogDescription></DialogHeader>
          <DialogFooter><Button variant='outline' size='lg' onClick={() => setSure(false)}>Cancel</Button><Button size='lg' className='bg-destructive text-background hover:bg-destructive/85' onClick={gone}>Delete forever</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export function TrashView({ items, colls = [], days, onDays, showToast }: { items: Trashed[]; /** deleted collections, each with what went with it */ colls?: GoneColl[]; days: number; onDays: (d: number) => void; showToast: ToastFn }) {
  const [gone, setGone] = React.useState<string[]>([]); // hidden at once while main catches up
  const list = items.filter((t) => !gone.includes(t.id));
  // A big Trash (a tenth of a 10,000-save library) is drawn a page at a time: more cards are added as you scroll near the end.
  const sorted = React.useMemo(() => items.filter((t) => !gone.includes(t.id)).sort((a, b) => at(a) - at(b)), [items, gone]);
  const [limit, setLimit] = React.useState(120);
  const more = React.useRef<HTMLDivElement>(null);
  React.useEffect(() => {
    const el = more.current; if (!el) return;
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) setLimit((l) => l + 120); }, { rootMargin: '1500px' });
    io.observe(el); return () => io.disconnect();
  }, [limit, sorted.length > limit]); // eslint-disable-line react-hooks/exhaustive-deps
  const order = list.map((t) => t.id).join(); // cards glide only when this changes; the sidebar's fold moves them itself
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
  const [waveOn, setWaveOn] = React.useState(false); // Trash was just emptied: Kyma crosses the empty page
  React.useEffect(() => { if (list.length) setWaveOn(false); }, [list.length]);
  const iconRef = React.useRef<HTMLDivElement>(null);
  const forever = async (ids: string[]) => {
    if (confirm === 'all') setWaveOn(true);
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
            <Button variant='ghost' size='icon' className='size-9 rounded-full text-muted-foreground' aria-label='Stop selecting' onClick={endSelect}><CloseIcon /></Button>
            <div data-fold='move' className='mr-auto flex min-w-0 items-baseline gap-3'>
              <h1 className='m-0 text-xl font-semibold tracking-tight tabular-nums'>{selected.length ? `${selected.length} selected` : 'Select saves'}</h1>
              <span className='truncate text-sm text-muted-foreground max-[760px]:hidden'>{selected.length ? `of ${list.length} in Trash` : 'Click the ones you want back, or want gone'}</span>
            </div>
            <div className='ml-auto flex items-center gap-2'>
              <Button variant='ghost' className='h-9 rounded-full text-muted-foreground' onClick={() => setSelected(selected.length === list.length ? [] : list.map((t) => t.id))}>{selected.length === list.length ? 'Select none' : `Select all ${list.length}`}</Button>
              <Button className='h-9 rounded-full' disabled={!selected.length} onClick={() => restore(selected)}><RestoreIcon data-icon='inline-start' />Restore{selected.length ? ` ${selected.length}` : ''}</Button>
              <Button className='h-10 rounded-full bg-destructive px-4 text-background hover:bg-destructive/85' disabled={!selected.length} onClick={() => setConfirm('some')}><DeleteForeverIcon data-icon='inline-start' />Delete forever</Button>
            </div>
          </motion.div>
        ) : (
          <motion.div key='head' initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0, transition: spring }} exit={{ opacity: 0, y: 6, transition: quick }} className='flex flex-wrap items-center gap-3'>
            <div data-fold='move' className='mr-auto flex min-w-0 items-baseline gap-3'>
              <h1 className='m-0 text-xl font-semibold tracking-tight'>Trash</h1>
              <span className='text-sm text-muted-foreground'>{[list.length && plural(list.length), colls.length && `${colls.length} ${colls.length === 1 ? 'collection' : 'collections'}`].filter(Boolean).join(' and ') || 'Nothing here'}</span>
            </div>
            <Button variant='outline' className='h-9 rounded-full' disabled={!list.length} onClick={() => setSelectMode(true)}><CheckIcon data-icon='inline-start' />Select</Button>
            <TimerPicker days={days} onPick={pick} open={timerOpen} onOpenChange={setTimerOpen} />
            <Button variant='outline' className='h-9 rounded-full text-destructive hover:text-destructive' disabled={!list.length} onClick={() => setConfirm('all')}><DeleteForeverIcon data-icon='inline-start' />Empty Trash</Button>
          </motion.div>
        )}
      </AnimatePresence>

      {list.length > 0 && (
        <div data-fold='move' className='flex items-center gap-3 rounded-2xl bg-muted/60 px-4 py-3 text-sm'>
          <TimerIcon className='size-4 flex-none text-muted-foreground' />
          <span className='flex-1 text-muted-foreground'>Deleted saves stay here for <span className='font-medium text-foreground'>{days} days</span>, then they're gone for good. They don't show up in search or collections.</span>
          {soonest < 3.5 * DAY && <span className='flex-none font-medium text-destructive'>Next one goes in {inTime(soonest)}</span>}
        </div>
      )}

      {colls.length > 0 && !selecting && (
        <section aria-label='Deleted collections' className='grid gap-3 [grid-template-columns:repeat(auto-fill,minmax(min(100%,340px),1fr))]'>
          {colls.map((c) => <GoneRow key={`${c.id} ${c.at}`} c={c} days={days} showToast={showToast} />)}
        </section>
      )}

      {list.length ? (
        <motion.div layout layoutDependency={order} className='grid gap-4 [grid-template-columns:repeat(var(--pd-grid),minmax(0,1fr))]'>
          <AnimatePresence initial={false}>
            {sorted.slice(0, limit).map((t) => (
              <TrashCard key={t.id} order={order} t={t} days={days} selected={selected.includes(t.id)} selecting={selecting}
                onSelect={() => setSelected(selected.includes(t.id) ? selected.filter((x) => x !== t.id) : [...selected, t.id])}
                onRestore={() => restore([t.id])} onForever={() => setConfirm(t.id)} />
            ))}
          </AnimatePresence>
        </motion.div>
      ) : null}
      {list.length > limit && <div ref={more} aria-hidden className='h-px flex-none' />}
      {list.length || colls.length ? null : (
        (() => {
          const inner = (<>
            <div ref={iconRef}><HeatEmpty size={64} /></div>
            <div className='font-heading text-lg font-semibold'>Nothing waiting in Trash</div>
            <p className='m-0 text-sm -mt-1.5 leading-5 text-muted-foreground'>Like hope in the jar, deleted saves wait here {days} days.</p>
            <KeyBand unit={8} className='mt-1 max-w-[160px] text-foreground/15' />
          </>);
          const rowCls = 'flex w-full flex-1 flex-col items-center justify-center gap-3 py-24 text-center';
          return waveOn
            ? <Kyma play from='button' sourceEl={() => iconRef.current} outcome='saved' className='flex flex-1 flex-col rounded-3xl bg-background' row={rowCls}>{inner}</Kyma>
            : <motion.div variants={pop} initial='initial' animate='animate' className={rowCls}>{inner}</motion.div>;
        })()
      )}


      <Dialog open={!!confirm} onOpenChange={(o) => { if (!o) setConfirm(null); }}>
        <DialogContent className='[&>[data-slot=dialog-close]]:top-7.5 sm:max-w-[440px]'>
          <DialogHeader>
            <span className='mb-1 flex size-12 items-center justify-center rounded-2xl bg-destructive/15 text-destructive'><DeleteIcon className='size-6' /></span>
            <DialogTitle className='text-xl font-semibold'>{confirm === 'all' ? `Empty Trash?` : `Delete ${toConfirm.length === 1 ? 'this save' : `${toConfirm.length} saves`} forever?`}</DialogTitle>
            <DialogDescription>{confirm === 'all' ? `All ${list.length} saves in Trash are deleted from ${os('this PC')} for good, images included. ` : toConfirm.length === 1 ? os('The image and its notes are deleted from this PC for good. ') : 'Their images and notes are deleted from this PC for good. '}This can't be undone.</DialogDescription>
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
