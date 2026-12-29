// The menu for putting things on a save: collections and tags use the same one, so both behave alike.
// It works the way Linear's labels do (Himang, 2026-12-25, "do it how linear does it"):
//   · one pill opens it, and says the names that fit and how many more ("Serif, Dark +1"). Pointing at it lists all of
//     them at once, and with a name in it a plus stands beside it (Himang, 2026-12-29);
//   · while it is open nothing moves: not the menu, not its search box, not a row. What is ticked goes to the top the
//     next time it opens;
//   · pressing a name (or Enter) picks it and shuts the menu; the box in front of it (or Ctrl Enter) ticks it and stays;
//   · a name that isn't there yet can be made on the spot;
//   · the ones used most come next, then the others, and pointing at one says at once how many saves have it and what it
//     sits in, on a card beside the list (Himang, 2026-12-29).
// Collections: CollectionPicker.tsx. Tags bring their own names, colours and rules for what may be typed.
import * as React from 'react';
import { AddIcon, CheckIcon, FolderIcon, StackIcon } from './icons';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Button } from '@/components/ui/button';
import { Kbd } from '@/components/ui/kbd';

/** What they are called: "collection" and "collections", for everything the menu says. */
export type PickWords = { one: string; many: string };
/** Everything a pill stands for, for the tooltip that shows without waiting (tips.ts). */
export const tipList = (names: string[], art: Art) => (names.length ? { 'data-tip-list': JSON.stringify(names.map((n) => [n, art(n)])) } : {});
const FITS = 22; // two names of this many letters together still fit in Details
export const pillWords = (names: string[]) => { const two = names.length > 1 && names[0].length + names[1].length <= FITS, more = names.length - (two ? 2 : 1); return { said: two ? `${names[0]}, ${names[1]}` : names[0], more: more > 0 ? `+${more}` : '' }; };
type Art = (name: string) => string;
type Box = { x: number; y: number; width: number; height: number };

/** What the pill says first, the way it stands there, then all of the names. */
export const pickLabel = (names: string[], words: PickWords, short = false) => {
  if (!names.length) return undefined;
  const { said, more } = pillWords(names), all = names.join(', ');
  return `${short && names.length > 1 ? `${names.length} ${words.many}: ${all}` : more ? `${said} ${more}. ${all}` : all}. Change ${words.many}`;
};

const Dot = ({ name, art, className = '' }: { name: string; art: Art; className?: string }) =>
  <span aria-hidden className={`flex-none rounded-full ${/size-/.test(className) ? '' : 'size-2.5'} ${className}`} style={{ background: art(name) }} />;

/** What the pill says: nothing yet, or the names that fit and how many more, with their colours overlapping. */
export function PickFace({ names, words, art, none, short = false }: { names: string[]; words: PickWords; art: Art; none: React.ReactNode; /** only the number, where there is little room */ short?: boolean }) {
  if (!names.length) return <>{none}</>;
  const { said, more } = pillWords(names);
  return <>
    <span aria-hidden className='flex flex-none'>{names.slice(0, 3).map((c, n) => <Dot key={c} name={c} art={art} className={n ? '-ml-1' : ''} />)}</span>
    <span className='min-w-0 truncate tabular-nums'>{short && names.length > 1 ? names.length : said}</span>
    {!short && more && <span className='flex-none tabular-nums text-muted-foreground'>{more}</span>}
  </>;
}

/** The pill itself, for Details. Everything else on it (title, onClick) goes to the button. */
export function PickPill({ names, words, art, none, className = '', title, ...props }: { names: string[]; words: PickWords; art: Art; none: string } & React.ComponentProps<typeof Button>) {
  return (
    <Button variant='secondary' aria-label={pickLabel(names, words)} {...tipList(names, art)} title={names.length ? undefined : title} {...props}
      className={`h-8 min-w-0 ${names.length ? 'max-w-[calc(100%-38px)]' : 'max-w-full'} gap-2 rounded-full pl-3.5 pr-4 font-normal ${className}`}>
      <PickFace names={names} words={words} art={art} none={<><AddIcon data-icon='inline-start' className='text-muted-foreground' />{none}</>} />
    </Button>
  );
}

/** Beside a pill that has names in it: the same menu, for one more. */
export function PickPlus({ words, open, onOpenChange, title }: { words: PickWords; open: boolean; onOpenChange: (v: boolean) => void; title?: string }) {
  const was = React.useRef(false); // pressing outside an open menu shuts it first: then this press must not open it again
  return <Button variant='secondary' size='icon' className='size-8 flex-none rounded-full text-muted-foreground hover:text-foreground' aria-label={`Add ${words.one}`} title={title || `Add ${words.one}`} aria-haspopup='dialog' aria-expanded={open}
    onPointerDown={() => { was.current = open; }} onClick={(e) => { onOpenChange(e.detail ? !was.current : !open); }}><AddIcon /></Button>;
}

const Row = React.memo(function Row({ id, k, name, state, hot, art, sub, said, make, onHot, onPick }: {
  id: string; k: number; name: string; state: 'on' | 'off' | 'mixed'; hot: boolean; art: Art; sub: string; /** what its card shows, for a screen reader */ said?: string;
  /** the row that makes a new one: what that is called */
  make?: string;
  onHot: (k: number) => void; onPick: (k: number, stay: boolean) => void;
}) {
  return (
    <div id={`${id}-${k}`} data-row={k} role='option' aria-selected={make ? undefined : state === 'on'} aria-checked={state === 'mixed' ? 'mixed' : undefined}
      onPointerMove={() => { if (!hot) onHot(k); }} onMouseDown={(e) => e.preventDefault()} onClick={(e) => onPick(k, !!(e.target as Element).closest('[data-box]'))}
      className={`flex h-8 flex-none cursor-default items-center gap-2.5 rounded-[10px] px-2.5 text-sm [contain-intrinsic-size:auto_32px] [content-visibility:auto] ${hot ? 'bg-foreground/10' : ''}`}>
      {make ? <>
        <AddIcon className='size-4 flex-none text-muted-foreground' />
        <span className='min-w-0 flex-1 truncate'>Create new {make}: <span className='text-muted-foreground'>“{name}”</span></span>
      </> : <>
        <span aria-hidden data-box='' className='-ml-2.5 -mr-1 flex h-8 flex-none items-center pl-2.5 pr-1'>
          <span className={`flex size-4 items-center justify-center rounded-[5px] ${state !== 'off' ? 'bg-primary text-primary-foreground' : `border border-input ${hot ? 'opacity-100' : 'opacity-0'}`}`}>
            {state === 'on' ? <CheckIcon className='size-3' /> : state === 'mixed' && <span className='h-0.5 w-2 rounded-full bg-current' />}
          </span>
        </span>
        <Dot name={name} art={art} className='size-2' />
        <span className='min-w-0 flex-1 truncate'>{name}{sub && <span className='text-muted-foreground'> in {sub}</span>}</span>
        {said && <span className='sr-only'>, {said}</span>}
      </>}
    </div>
  );
});

const tidy = (s: string) => s.trim();
const nowhere = () => '';
const savesOf = (n: number) => (n === 0 ? 'No saves yet' : n === 1 ? '1 save' : `${n} saves`);
const NONE: string[] = [];

export function PickMenu({ open, onOpenChange, trigger, spot, words, art, applied, mixed = NONE, names, within = nowhere, clean = tidy, count, onToggle, onCreate, align = 'start', side = 'bottom', label: asks, list, keys, clear = 8 }: {
  open: boolean; onOpenChange: (v: boolean) => void;
  /** the element that opens the menu. Without one, `spot` says where it hangs */
  trigger?: React.ReactElement; spot?: Box | null;
  words: PickWords; art: Art;
  /** ticked, and ticked on only some of several saves */
  applied: string[]; mixed?: string[];
  names: string[];
  /** what a name sits inside, said after it */
  within?: (name: string) => string;
  /** what was typed, the way it would be kept; '' when it can't be a name */
  clean?: (typed: string) => string;
  /** how many saves have it */
  count: (name: string) => number;
  onToggle: (name: string, on: boolean) => void;
  onCreate: (name: string) => Promise<void> | void;
  align?: 'start' | 'center' | 'end'; side?: 'top' | 'bottom';
  /** what the box asks for, and the heading over the list, where it isn't about one save */
  label?: string; list?: string;
  /** the shortcut that opens it */
  keys?: string;
  /** how much to keep free at the top of the window, for its own buttons */
  clear?: number;
}) {
  const Many = words.many[0].toUpperCase() + words.many.slice(1);
  const label = asks || `Add ${words.many}`;
  const [q, setQ] = React.useState('');
  const [active, setActive] = React.useState(0);
  const [card, setCard] = React.useState<{ top: number; left: boolean; wide: number } | null>(null), [roomy, setRoomy] = React.useState(true); // is there room for that card
  const listRef = React.useRef<HTMLDivElement>(null);
  const popRef = React.useRef<HTMLDivElement>(null);
  const id = React.useId();
  // The order it opened with. Ticking changes nothing in it, and a name made meanwhile goes last.
  const [order, setOrder] = React.useState<{ top: string[]; often: string[]; rest: string[] }>({ top: [], often: [], rest: [] });
  // Where it opened. From then on it hangs from its own top corner, so nothing moves it: not its button growing, not the
  // page under it changing, not the list getting shorter as you type, which would sink a menu that sits above its button.
  const [kept, setKept] = React.useState<number | null>(null);
  const place = React.useRef<Box | null>(null);
  React.useLayoutEffect(() => {
    if (!open) return;
    const own = new Set([...applied, ...mixed]);
    setQ(''); setActive(0); setKept(null);
    const others = names.filter((c) => !own.has(c)), used = others.map((c) => ({ c, n: count(c) })).filter((x) => x.n > 0).sort((a, b) => b.n - a.n);
    const often = others.length > 2 ? used.slice(0, Math.min(3, Math.floor(others.length / 3))).map((x) => x.c) : [];
    setOrder({ top: names.filter((c) => own.has(c)), often, rest: others.filter((c) => !often.includes(c)) });
    place.current = spot || document.querySelector(`[data-picker="${id}"]`)?.getBoundingClientRect() || null;
    const t = window.setTimeout(() => { const p = popRef.current; const b = p?.parentElement?.getBoundingClientRect(); if (!p || !b) return;
      place.current = { x: b.x, y: b.y, width: b.width, height: 0 }; setKept(p.dataset.side === 'top' ? p.offsetHeight : 440);
    }, 60);
    const shut = () => onOpenChange(false);
    window.addEventListener('resize', shut);
    return () => { window.clearTimeout(t); window.removeEventListener('resize', shut); };
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  const anchor = React.useCallback(() => ({ getBoundingClientRect: () => { const b = place.current; return b ? new DOMRect(b.x, b.y, b.width, b.height) : new DOMRect(); } }), []);

  const typed = clean(q);
  const needle = (typed || q.trim()).toLowerCase();
  const { top, often, rest } = React.useMemo(() => {
    const here = new Set(names); const placed = new Set([...order.top, ...order.often, ...order.rest]);
    const show = (c: string) => here.has(c) && (!needle || c.toLowerCase().includes(needle));
    return { top: order.top.filter(show), often: order.often.filter(show), rest: [...order.rest, ...names.filter((c) => !placed.has(c))].filter(show) };
  }, [names, order, needle]);
  const canCreate = !!typed && !names.some((c) => c.toLowerCase() === needle);
  const rows = [...top, ...often, ...rest];
  const total = rows.length + (canCreate ? 1 : 0);
  const at = Math.min(active, Math.max(0, total - 1));
  React.useEffect(() => { setActive(0); }, [needle]);
  const on = new Set(applied); const some = new Set(mixed);

  const pick = async (k: number, stay: boolean) => {
    const name = rows[k];
    if (name === undefined) {
      if (!canCreate) return;
      if (stay) setQ(''); else onOpenChange(false);
      await onCreate(typed);
      return;
    }
    if (needle && on.has(name) && name.toLowerCase() === needle) { if (stay) setQ(''); else onOpenChange(false); return; } // typed in full and there already
    onToggle(name, !on.has(name));
    if (!stay) onOpenChange(false);
  };
  const latest = React.useRef(pick); latest.current = pick;
  const onPick = React.useCallback((k: number, stay: boolean) => { void latest.current(k, stay); }, []);

  // Keep the active row in view and place the side card next to it.
  React.useLayoutEffect(() => {
    if (!open) return;
    const box = listRef.current; const pop = popRef.current;
    const el = box?.querySelector<HTMLElement>(`[data-row="${at}"]`);
    if (!box || !pop || !el) { setCard(null); return; }
    el.scrollIntoView({ block: 'nearest' });
    const pr = pop.getBoundingClientRect();
    const er = el.getBoundingClientRect();
    // beside the list, on the side with room; in a window as narrow as Bubble there is none, and the row says it instead
    const right = window.innerWidth - pr.right - 16, before = pr.left - 16, left = right < 240 && before > right, wide = Math.min(240, Math.max(right, before));
    setRoomy(wide >= 150);
    setCard(wide < 150 || at >= rows.length ? null : { top: Math.min(Math.max(0, er.top - pr.top - 4), window.innerHeight - pr.top - 92), left, wide });
  }, [open, at, total, needle]); // eslint-disable-line react-hooks/exhaustive-deps

  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setActive((at + 1) % Math.max(1, total)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((at - 1 + total) % Math.max(1, total)); }
    else if (e.key === 'Enter' && !e.nativeEvent.isComposing) { e.preventDefault(); void pick(at, e.ctrlKey || e.metaKey); }
  };

  const row = (name: string, k: number) => <Row key={name} id={id} k={k} name={name} state={on.has(name) ? 'on' : some.has(name) ? 'mixed' : 'off'} hot={k === at} art={art} sub={roomy ? '' : within(name)} said={[roomy && within(name) && `in ${within(name)}`, savesOf(count(name))].filter(Boolean).join(', ')} onHot={setActive} onPick={onPick} />;
  const hovered = open ? rows[at] : undefined, home = hovered && within(hovered);
  const line = <div role='presentation' className='-mx-1 my-1 h-px flex-none bg-divider' />, title = (t: string) => <div className='px-2.5 pb-1 pt-1.5 text-xs text-muted-foreground'>{t}</div>;

  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      {trigger && <PopoverTrigger data-picker={id} render={trigger} />}
      <PopoverContent ref={popRef} aria-label={Many} align={kept ? 'start' : align} side={kept ? 'bottom' : side} sideOffset={kept ? 0 : 6} initialFocus={false}
        style={{ maxHeight: `min(${kept || 440}px, var(--available-height))` }} anchor={kept || !trigger ? anchor : undefined}
        collisionPadding={{ top: clear, right: 8, bottom: 8, left: 8 }} collisionAvoidance={kept ? { side: 'none', align: 'none' } : undefined}
        className='w-72 max-w-[calc(100vw-16px)] gap-0 overflow-visible rounded-2xl p-0'>
        <div className='flex flex-none items-center gap-2 border-b border-divider pl-3.5 pr-2.5'>
          <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={onKey}
            role='combobox' aria-expanded='true' aria-controls={`${id}-list`} aria-activedescendant={total ? `${id}-${at}` : undefined}
            aria-label={label} placeholder={`${label}…`}
            className='h-11 min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground' />
          {keys && <Kbd>{keys}</Kbd>}
        </div>
        <div ref={listRef} id={`${id}-list`} role='listbox' aria-multiselectable='true' aria-label={Many} className='pd-thin flex min-h-0 flex-1 flex-col overflow-y-auto p-1'>
          {top.map(row)}
          {/* a search is one short list, in the same order */}
          {!needle && often.length > 0 && <>{top.length > 0 && line}{title('Frequently used')}</>}
          {often.map((name, k) => row(name, top.length + k))}
          {!needle && rest.length > 0 && <>{top.length + often.length > 0 && line}{title(list || `Your ${words.many}`)}</>}
          {rest.map((name, k) => row(name, top.length + often.length + k))}
          {canCreate && rows.length > 0 && line}
          {canCreate && <Row key=' new' id={id} k={rows.length} name={typed} state='off' hot={at === rows.length} art={art} sub='' make={words.one} onHot={setActive} onPick={onPick} />}
          {total === 0 && <div className='px-2.5 py-2 text-sm text-muted-foreground'>No {words.many} yet. Type a name to make one.</div>}
        </div>
        {hovered && card && (
          <div aria-hidden className={`pointer-events-none absolute rounded-2xl border border-foreground/10 bg-popover p-3 text-sm shadow-lg ring-1 ring-black/50 ${card.left ? 'right-[calc(100%+8px)]' : 'left-[calc(100%+8px)]'}`} style={{ top: card.top, width: card.wide }}>
            <div className='flex min-w-0 items-center gap-2.5'><Dot name={hovered} art={art} className='size-2' /><span className='line-clamp-2 min-w-0 font-medium [overflow-wrap:anywhere]'>{hovered}</span></div>
            <div className='-mx-3 my-2.5 h-px bg-divider' />
            <div className='flex items-center gap-2 text-muted-foreground'>
              <StackIcon className='size-4 flex-none' /><span className='flex-none'>{savesOf(count(hovered))}</span>
              {home && <span className='ml-auto flex min-w-0 items-center gap-1.5 pl-3'><FolderIcon className='size-4 flex-none' /><span className='truncate'>{home}</span></span>}
            </div>
          </div>
        )}
      </PopoverContent>
    </Popover>
  );
}
