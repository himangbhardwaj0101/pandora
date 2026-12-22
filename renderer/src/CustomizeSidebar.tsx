// Customize sidebar: which rows show, in what order, and how their counts look.
// One choice for the gallery's sidebar and one for the notes'. Remembered on
// this PC, like the folded sidebar.
import * as React from 'react';
import { Reorder, useDragControls } from 'motion/react';
import { ChevronDownIcon, CloseIcon, GripIcon } from './icons';
import { Button } from '@/components/ui/button';
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { DropdownMenu, DropdownMenuContent, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { announce } from './announce';
import { spring } from './motion';

export type Show = 'always' | 'badged' | 'hide';
export type BadgeStyle = 'count' | 'dot' | 'none';
export type Scope = 'gallery' | 'notes';
/** A row the sidebar can show. `badge` false: it never has a count, so it can't wait for one. */
export type SideItem = { id: string; label: string; icon: React.ReactNode; n?: number; badge?: boolean; off?: boolean };
export type SideGroup = { title: string; items: SideItem[] };
type Prefs = { badge: BadgeStyle; order: string[]; show: Record<string, Show> };

const KEY = 'pd-side-rows';
const EMPTY: Prefs = { badge: 'count', order: [], show: {} };
function read(): Record<Scope, Prefs> {
  try { const d = JSON.parse(localStorage.getItem(KEY) || '{}'); return { gallery: { ...EMPTY, ...d.gallery }, notes: { ...EMPTY, ...d.notes } }; } catch { return { gallery: EMPTY, notes: EMPTY }; }
}
const showOf = (p: Prefs, it: SideItem): Show => p.show[it.id] || (it.off ? 'hide' : 'always');
// Anything the saved order doesn't know (a row added by an update) keeps its usual place at the end.
const sorted = (p: Prefs, items: SideItem[]) => [...items].sort((a, b) => { const at = (x: SideItem) => { const i = p.order.indexOf(x.id); return i < 0 ? 1000 + items.indexOf(x) : i; }; return at(a) - at(b); });

export function useSidePrefs(scope: Scope) {
  const [all, setAll] = React.useState(read);
  const prefs = all[scope];
  return {
    prefs, badge: prefs.badge,
    /** The rows to draw, in order. */
    rows: (items: SideItem[]) => sorted(prefs, items).filter((it) => { const s = showOf(prefs, it); return s === 'always' || (s === 'badged' && !!it.n); }),
    save: (p: Prefs) => { const next = { ...all, [scope]: p }; setAll(next); try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* ignore */ } },
  };
}

/** A row's count, the way the person wants counts to look. */
export const Badges = React.createContext<BadgeStyle>('count');
export function Tally({ n, className = '' }: { n?: number; className?: string }) {
  const style = React.useContext(Badges);
  if (n === undefined || style === 'none') return null;
  if (style === 'dot') return n ? <span className={`flex w-3 flex-none justify-center ${className}`}><span className='size-1.5 rounded-full bg-muted-foreground/70' /><span className='sr-only'>{n}</span></span> : null;
  return <span key={n} className={`pd-tick text-xs tabular-nums text-muted-foreground ${className}`}>{n}</span>;
}

const NAME: Record<Show, string> = { always: 'Always show', badged: 'Show when badged', hide: 'Don’t show' };

export function CustomizeSidebar({ open, onOpenChange, scope, groups, prefs, onSave }: {
  open: boolean; onOpenChange: (o: boolean) => void; scope: Scope; groups: SideGroup[]; prefs: Prefs; onSave: (p: Prefs) => void;
}) {
  const [p, setP] = React.useState(prefs);
  React.useEffect(() => { if (open) setP(prefs); }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  const lists = groups.map((g) => ({ ...g, items: sorted(p, g.items) }));
  const setOrder = (title: string, ids: string[]) => setP((was) => ({ ...was, order: groups.flatMap((g) => (g.title === title ? ids : sorted(was, g.items).map((i) => i.id))) }));
  const shift = (g: SideGroup, id: string, by: number) => {
    const ids = g.items.map((i) => i.id), at = ids.indexOf(id), to = at + by;
    if (to < 0 || to >= ids.length) return;
    ids.splice(at, 1); ids.splice(to, 0, id); setOrder(g.title, ids);
    announce(`${g.items[at].label}, ${to + 1} of ${ids.length}`);
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent showCloseButton={false} className='flex max-h-[calc(100vh-var(--pd-bar,0px)-48px)] flex-col gap-0 overflow-hidden p-0 sm:max-w-[min(500px,calc(100%-2rem))]'>
        <header className='flex flex-none items-start gap-3 px-6 pb-3 pt-5'>
          <div className='flex min-w-0 flex-1 flex-col gap-0.5'>
            <DialogTitle className='font-heading text-lg font-semibold leading-7 tracking-tight'>Customize sidebar</DialogTitle>
            <DialogDescription>For {scope === 'notes' ? 'notes' : 'the gallery'}. Choose what shows and drag to reorder.</DialogDescription>
          </div>
          <DialogClose render={<Button variant='ghost' size='icon' className='-mr-2 rounded-full text-muted-foreground' aria-label='Close' title='Close (Esc)' />}><CloseIcon /></DialogClose>
        </header>
        <div className='pd-thin flex min-h-0 flex-col gap-3 overflow-y-auto px-3 pb-4'>
          {lists.map((g) => (
            <section key={g.title} aria-label={g.title} className='flex flex-col gap-0.5'>
              <h3 className='m-0 px-3 py-1 text-[13px] font-medium leading-5 text-muted-foreground'>{g.title}</h3>
              <Reorder.Group axis='y' values={g.items.map((i) => i.id)} onReorder={(ids: string[]) => setOrder(g.title, ids)} className='m-0 flex list-none flex-col p-0'>
                {g.items.map((it) => <Row key={it.id} it={it} show={showOf(p, it)} badge={p.badge} onShow={(s) => setP((was) => ({ ...was, show: { ...was.show, [it.id]: s } }))} onShift={(by) => shift(g, it.id, by)} />)}
              </Reorder.Group>
            </section>
          ))}
          <div className='flex items-center gap-3 px-3 pt-1'>
            <span className='flex min-w-0 flex-1 flex-col'><span className='text-sm font-medium leading-5'>Badge style</span><span className='text-[13px] leading-[18px] text-muted-foreground'>How counts show on every row</span></span>
            <ToggleGroup aria-label='Badge style' value={[p.badge]} onValueChange={(v: string[]) => { if (v[0]) setP({ ...p, badge: v[0] as BadgeStyle }); }} spacing={0} pill='rounded-full bg-background shadow-sm' className='w-auto flex-none rounded-full bg-muted p-0.5'>
              {([['count', 'Count'], ['dot', 'Dot'], ['none', 'None']] as const).map(([k, label]) => <ToggleGroupItem key={k} value={k} size='sm' className='rounded-full! px-4 aria-pressed:shadow-none'>{label}</ToggleGroupItem>)}
            </ToggleGroup>
          </div>
        </div>
        <footer className='flex flex-none items-center gap-2 border-t border-divider px-5 py-3.5'>
          <Button variant='outline' size='lg' className='rounded-full' onClick={() => setP(EMPTY)}>Reset</Button>
          <span className='flex-1' />
          <Button variant='outline' size='lg' className='rounded-full' onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button size='lg' className='rounded-full' onClick={() => { onSave(p); onOpenChange(false); }}>Done</Button>
        </footer>
      </DialogContent>
    </Dialog>
  );
}

function Row({ it, show, badge, onShow, onShift }: { it: SideItem; show: Show; badge: BadgeStyle; onShow: (s: Show) => void; onShift: (by: number) => void }) {
  const drag = useDragControls();
  const choices: Show[] = it.badge === false ? ['always', 'hide'] : ['always', 'badged', 'hide'];
  return (
    <Reorder.Item value={it.id} dragListener={false} dragControls={drag} transition={spring} whileDrag={{ zIndex: 1 }}
      className='relative flex h-10 items-center gap-2 rounded-xl pl-1 pr-3 transition-colors hover:bg-foreground/[.05] data-[dragging=true]:bg-muted'>
      <button type='button' aria-label={`Move ${it.label}. Use the up and down arrow keys.`} title='Drag to reorder' onPointerDown={(e) => drag.start(e)}
        onKeyDown={(e) => { if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); onShift(e.key === 'ArrowUp' ? -1 : 1); } }}
        className='flex size-8 flex-none cursor-grab touch-none items-center justify-center rounded-lg text-muted-foreground outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 active:cursor-grabbing [&_svg]:size-4'><GripIcon /></button>
      <span className={`flex min-w-0 flex-1 items-center gap-2.5 text-sm ${show === 'hide' ? 'text-muted-foreground/70' : ''} [&_svg]:size-4 [&_svg]:flex-none`}>{it.icon}<span className='truncate'>{it.label}</span></span>
      {show !== 'hide' && <Badges.Provider value={badge}><Tally n={it.n} /></Badges.Provider>}
      <DropdownMenu>
        <DropdownMenuTrigger render={<Button variant='secondary' size='sm' className='w-[176px] flex-none justify-between rounded-full pl-3.5 pr-2.5 font-normal text-muted-foreground aria-expanded:text-foreground' aria-label={`${it.label}: ${NAME[show]}`} />}>{NAME[show]}<ChevronDownIcon data-icon='inline-end' /></DropdownMenuTrigger>
        <DropdownMenuContent align='end' className='w-48'>
          <DropdownMenuRadioGroup value={show} onValueChange={(v) => onShow(v as Show)}>
            {choices.map((s) => <DropdownMenuRadioItem key={s} value={s} closeOnClick>{NAME[s]}</DropdownMenuRadioItem>)}
          </DropdownMenuRadioGroup>
        </DropdownMenuContent>
      </DropdownMenu>
    </Reorder.Item>
  );
}
