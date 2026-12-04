// DESIGN PREVIEW ONLY (branch design/trash, not shipped): the Trash page.
// Deleted saves wait here; restore them or delete them forever. Anything older
// than the chosen 30–90 days is deleted automatically.
import * as React from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { type Item } from './api';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { CheckIcon, ChevronDownIcon, CloseIcon, DeleteIcon, RestoreIcon, TimerIcon, DeleteForeverIcon } from './icons';
import { HeatEmpty } from './HeatIcons';
import { spring, quick, pop } from './motion';

export const TRASH_DAYS = [30, 45, 60, 90];
const DAY = 86400000;
const q = new URLSearchParams(location.search);

export type Trashed = Item & { deletedAt: number };

// sample deletion times for the preview: a spread from today to nearly expired
export function sampleTrash(all: Item[]): Trashed[] {
  const ago = [0, 0, 1, 3, 6, 9, 14, 19, 23, 26, 28, 29];
  return all.slice(0, ago.length).map((it, k) => ({ ...it, deletedAt: Date.now() - ago[k] * DAY - k * 3600000 }));
}

function left(t: Trashed, days: number) { return Math.max(0, Math.ceil((t.deletedAt + days * DAY - Date.now()) / DAY)); }

export function TimerPicker({ days, onPick, open, onOpenChange, compact = false }: { days: number; onPick: (d: number) => void; open?: boolean; onOpenChange?: (o: boolean) => void; compact?: boolean }) {
  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <PopoverTrigger render={<Button variant='outline' className={`rounded-full ${compact ? '' : 'h-10 px-4'}`} />}>
        <TimerIcon data-icon='inline-start' />Delete after {days} days<ChevronDownIcon data-icon='inline-end' className='text-muted-foreground' />
      </PopoverTrigger>
      <PopoverContent align='end' className='w-[300px] p-1.5'>
        <div className='px-2.5 pb-1.5 pt-2'>
          <div className='text-sm font-semibold'>Empty Trash automatically</div>
          <div className='text-xs leading-[18px] text-muted-foreground'>Saves are deleted for good this long after you delete them.</div>
        </div>
        {TRASH_DAYS.map((d) => (
          <button key={d} type='button' onClick={() => onPick(d)}
            className={`flex h-11 w-full items-center gap-3 rounded-xl px-2.5 text-left text-sm outline-none hover:bg-foreground/8 focus-visible:bg-foreground/8 ${d === days ? 'bg-foreground/6' : ''}`}>
            <span className='flex-1'><span className='font-medium'>{d} days</span>{d === 30 && <span className='ml-2 text-xs text-muted-foreground'>Default</span>}</span>
            <span className='text-xs text-muted-foreground'>{d === 30 ? 'About a month' : d === 45 ? '6 weeks' : d === 60 ? '2 months' : '3 months'}</span>
            <span className='w-4'>{d === days && <CheckIcon className='size-4 text-highlight' />}</span>
          </button>
        ))}
      </PopoverContent>
    </Popover>
  );
}

function TrashCard({ t, days, selected, selecting, onSelect, onRestore, onForever, hover }: {
  t: Trashed; days: number; selected: boolean; selecting: boolean; hover: boolean; onSelect: () => void; onRestore: () => void; onForever: () => void;
}) {
  const n = left(t, days);
  const soon = n <= 3;
  const show = hover ? 'opacity-100' : 'opacity-0 group-hover:opacity-100 group-focus-within:opacity-100';
  return (
    <motion.article layout exit={{ opacity: 0, scale: 0.94, transition: quick }} transition={spring}
      className={`group relative aspect-[4/3] overflow-hidden rounded-2xl bg-card ring-1 ${selected ? 'pd-heat-ring ring-0' : 'ring-foreground/10'}`}>
      <button type='button' onClick={onSelect} aria-label={`Select ${t.title || 'save'}`} className='absolute inset-0 outline-none'>
        {t.thumb || t.image ? <img src={`pandora://thumb/${encodeURIComponent(t.thumb || t.image || '')}`} alt='' className='size-full object-cover opacity-55 grayscale-[35%] transition-[opacity,filter] duration-300 group-hover:opacity-80 group-hover:grayscale-0' />
          : <div className='flex size-full items-center justify-center bg-primary/10 text-sm text-muted-foreground'>{t.site || 'Link'}</div>}
      </button>
      <span className={`pointer-events-none absolute left-2.5 top-2.5 flex h-7 items-center gap-1.5 rounded-full px-2.5 text-xs font-medium backdrop-blur-md ${soon ? 'bg-destructive/85 text-background' : 'bg-background/75 text-foreground'}`}>
        <TimerIcon className='size-3.5' />{n === 0 ? 'Deletes today' : n === 1 ? 'Deletes tomorrow' : `${n} days left`}
      </span>
      {selecting && <span aria-hidden className={`absolute right-2.5 top-2.5 flex size-6 items-center justify-center rounded-full ring-2 ${selected ? 'bg-highlight text-background ring-highlight' : 'bg-background/60 ring-foreground/50'}`}>{selected && <CheckIcon className='size-3.5' />}</span>}
      {!selecting && (
        <div className={`absolute inset-x-2.5 bottom-2.5 flex gap-1.5 transition-opacity ${show}`}>
          <Button className='h-9 flex-1 rounded-full' onClick={onRestore}><RestoreIcon data-icon='inline-start' />Restore</Button>
          <Button variant='secondary' size='icon' className='size-9 rounded-full bg-background/85 text-destructive backdrop-blur-md hover:bg-background' aria-label='Delete forever' title='Delete forever' onClick={onForever}><DeleteForeverIcon /></Button>
        </div>
      )}
    </motion.article>
  );
}

export function TrashView({ items, showToast }: { items: Trashed[]; showToast: (t: { kind: 'ok' | 'bad' | 'info'; text: string; sub?: string; action?: string; act?: () => void; ms?: number }) => void }) {
  const state = q.get('tstate') || '';
  const [list, setList] = React.useState<Trashed[]>(state === 'empty' ? [] : items);
  const [days, setDays] = React.useState(Number(q.get('tdays')) || 30);
  const [timerOpen, setTimerOpen] = React.useState(state === 'timer');
  const [selected, setSelected] = React.useState<string[]>(state === 'select' || state === 'confirm-some' ? list.slice(1, 4).map((t) => t.id) : []);
  const [confirm, setConfirm] = React.useState<null | 'all' | 'some' | string>(state === 'confirm' ? 'all' : state === 'confirm-some' ? 'some' : state === 'confirm-one' ? list[2]?.id || null : null);
  const [selectMode, setSelectMode] = React.useState(state === 'select' || state === 'confirm-some' || state === 'select-start');
  const selecting = selectMode || selected.length > 0;
  const endSelect = () => { setSelected([]); setSelectMode(false); };
  const soonest = list.reduce((m, t) => Math.min(m, left(t, days)), Infinity);
  const restore = (ids: string[]) => { setList(list.filter((t) => !ids.includes(t.id))); endSelect(); showToast({ kind: 'ok', text: `Restored ${ids.length} ${ids.length === 1 ? 'save' : 'saves'}`, sub: 'Back in the gallery and their collections', ms: 3000 }); };
  const forever = (ids: string[]) => { setList(list.filter((t) => !ids.includes(t.id))); endSelect(); setConfirm(null); showToast({ kind: 'ok', text: `Deleted ${ids.length} ${ids.length === 1 ? 'save' : 'saves'} forever`, ms: 3000 }); };
  const toConfirm = confirm === 'all' ? list.map((t) => t.id) : confirm === 'some' ? selected : confirm ? [confirm] : [];
  const pick = (d: number) => { setDays(d); setTimerOpen(false); showToast({ kind: 'ok', text: `Trash now empties after ${d} days`, ms: 2600 }); };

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
          <TimerIcon className='size-[18px] flex-none text-muted-foreground' />
          <span className='flex-1 text-muted-foreground'>Deleted saves stay here for <span className='font-medium text-foreground'>{days} days</span>, then they're gone for good. They don't show up in search, collections or the widget.</span>
          {soonest <= 3 && <span className='flex-none font-medium text-destructive'>{soonest === 0 ? 'Some go today' : `Next one goes in ${soonest} ${soonest === 1 ? 'day' : 'days'}`}</span>}
        </div>
      )}

      {list.length ? (
        <motion.div layout className='grid gap-3 [grid-template-columns:repeat(auto-fill,minmax(220px,1fr))]'>
          <AnimatePresence initial={false}>
            {[...list].sort((a, b) => a.deletedAt - b.deletedAt).map((t, k) => (
              <TrashCard key={t.id} t={t} days={days} hover={state === 'hover' && k === 1} selected={selected.includes(t.id)} selecting={selecting}
                onSelect={() => setSelected(selected.includes(t.id) ? selected.filter((x) => x !== t.id) : [...selected, t.id])}
                onRestore={() => restore([t.id])} onForever={() => setConfirm(t.id)} />
            ))}
          </AnimatePresence>
        </motion.div>
      ) : (
        <motion.div variants={pop} initial='initial' animate='animate' className='flex flex-1 flex-col items-center justify-center gap-3 py-24 text-center'>
          <HeatEmpty size={64} />
          <div className='font-heading text-lg font-semibold'>Trash is empty</div>
          <p className='m-0 max-w-[340px] text-sm leading-5 text-muted-foreground'>When you delete a save it waits here for {days} days, so you can change your mind.</p>
        </motion.div>
      )}


      <Dialog open={!!confirm} onOpenChange={(o) => { if (!o) setConfirm(null); }}>
        <DialogContent className='sm:max-w-[440px]'>
          <DialogHeader>
            <span className='mb-1 flex size-11 items-center justify-center rounded-2xl bg-destructive/15 text-destructive'><DeleteIcon className='size-5' /></span>
            <DialogTitle className='text-xl font-semibold'>{confirm === 'all' ? `Empty Trash?` : `Delete ${toConfirm.length === 1 ? 'this save' : `${toConfirm.length} saves`} forever?`}</DialogTitle>
            <DialogDescription>{confirm === 'all' ? `All ${list.length} saves in Trash are deleted from this PC for good, images included. ` : 'The image and its notes are deleted from this PC for good. '}This can't be undone.</DialogDescription>
          </DialogHeader>
          {toConfirm.length > 1 && (
            <div className='flex -space-x-3'>
              {list.filter((t) => toConfirm.includes(t.id)).slice(0, 6).map((t) => (
                <span key={t.id} className='size-12 overflow-hidden rounded-xl ring-2 ring-popover'>{(t.thumb || t.image) && <img src={`pandora://thumb/${encodeURIComponent(t.thumb || t.image || '')}`} alt='' className='size-full object-cover' />}</span>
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
