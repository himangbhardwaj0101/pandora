// The menu for putting things on a save: collections and tags use the same one, so both behave alike.
// It works the way Linear's labels do (Himang, 2026-12-25, "do it how linear does it"):
//   · one pill opens it, and says the names that fit and how many more ("Serif, Dark +1"). Pointing at it lists all of
//     them at once, and with a name in it a plus stands beside it (Himang, 2026-12-29);
//   · while it is open nothing moves: not the menu, not its search box, not a row. What is ticked goes to the top the
//     next time it opens;
//   · pressing a name (or Enter) picks it and shuts the menu; the box in front of it (or Ctrl Enter) ticks it and stays;
//   · a name that isn't there yet can be made on the spot;
//   · the ones used most come next, then the others, and pointing at one shows at once what is inside it, how many saves
//     have it and what it sits in, on a card beside the list (Himang, 2026-12-29). The card never only repeats the name.
// Collections: CollectionPicker.tsx. Tags bring their own names, colours and rules for what may be typed.
import * as React from 'react';
import { AddIcon, CheckIcon, ChevronDownIcon, FolderIcon, StackIcon } from './icons';
import { canHold } from './api';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Button } from '@/components/ui/button';
import { Kbd } from '@/components/ui/kbd';

/** What they are called: "collection" and "collections", for everything the menu says. */
export type PickWords = { one: string; many: string };
/** Everything a pill stands for, for the tooltip that shows without waiting (tips.ts). */
export const tipList = (names: string[], art: Art, say: Say = same, most = Infinity) => {
  const [shown, more] = fits(names, most);
  return names.length ? { 'data-tip-list': JSON.stringify([...shown.map((n) => [say(n), art(n)]), ...(more ? [[`${more} more`, '']] : [])]) } : {};
};
/** The ones there is room for, and how many that leaves. "1 more" takes the place of a name, so it is never said for one. */
const fits = (names: string[], most: number): [string[], number] => (names.length <= most ? [names, 0] : [names.slice(0, most - 1), names.length - most + 1]);
type Say = (name: string) => string;
const same: Say = (name) => name;
/** Names that sit inside each other: what is in one, which stand on their own, and which of those are projects. */
export type PickTree = { inside: (name: string) => string[]; top: (name: string) => boolean; project: (name: string) => boolean };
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
export function PickFace({ names, words, art, say = same, none, short = false }: { names: string[]; words: PickWords; art: Art; say?: Say; none: React.ReactNode; /** only the number, where there is little room */ short?: boolean }) {
  if (!names.length) return <>{none}</>;
  const { said, more } = pillWords(names.map(say));
  return <>
    <span aria-hidden className='flex flex-none'>{names.slice(0, 3).map((c, n) => <Dot key={c} name={c} art={art} className={n ? '-ml-1' : ''} />)}</span>
    <span className='min-w-0 truncate tabular-nums'>{short && names.length > 1 ? names.length : said}</span>
    {!short && more && <span className='flex-none tabular-nums text-muted-foreground'>{more}</span>}
  </>;
}

/** The pill itself, for Details. Everything else on it (title, onClick) goes to the button. */
export function PickPill({ names, words, art, say = same, none, className = '', title, ...props }: { names: string[]; words: PickWords; art: Art; say?: Say; none: string } & React.ComponentProps<typeof Button>) {
  return (
    <Button variant='secondary' aria-label={pickLabel(names.map(say), words)} {...tipList(names, art, say)} title={names.length ? undefined : title} {...props}
      className={`h-8 min-w-0 ${names.length ? 'max-w-[calc(100%-38px)]' : 'max-w-full'} gap-2 rounded-full pl-3.5 pr-4 font-normal ${className}`}>
      <PickFace names={names} words={words} art={art} say={say} none={<><AddIcon data-icon='inline-start' className='text-muted-foreground' />{none}</>} />
    </Button>
  );
}

/** Beside a pill that has names in it: the same menu, for one more. */
export function PickPlus({ words, open, onOpenChange, title }: { words: PickWords; open: boolean; onOpenChange: (v: boolean) => void; title?: string }) {
  const was = React.useRef(false); // pressing outside an open menu shuts it first: then this press must not open it again
  return <Button variant='secondary' size='icon' className='size-8 flex-none rounded-full text-muted-foreground hover:text-foreground' aria-label={`Add ${words.one}`} title={title || `Add ${words.one}`} aria-haspopup='dialog' aria-expanded={open}
    onPointerDown={() => { was.current = open; }} onClick={(e) => { onOpenChange(e.detail ? !was.current : !open); }}><AddIcon /></Button>;
}

const Row = React.memo(function Row({ id, k, name, label, before, deep = 0, open, state, hot, art, sub, said, make, onHot, onPick, onOpen }: {
  id: string; k: number; name: string; /** what it is called on the screen */ label: string; /** where it sits, said in front of it */ before?: string; /** how far in it stands */ deep?: number;
  /** something is in it: is that showing? */ open?: boolean; onOpen?: (name: string) => void; state: 'on' | 'off' | 'mixed'; hot: boolean; art: Art; sub: string; /** what its card shows, for a screen reader */ said?: string;
  /** the row that makes a new one: what that is called */
  make?: string;
  onHot: (k: number) => void; onPick: (k: number, stay: boolean) => void;
}) {
  return (
    <div id={`${id}-${k}`} data-row={k} role='option' aria-selected={make ? undefined : state === 'on'} aria-checked={state === 'mixed' ? 'mixed' : undefined} style={deep ? { paddingLeft: 10 + deep * 18 } : undefined}
      onPointerMove={() => { if (!hot) onHot(k); }} onMouseDown={(e) => e.preventDefault()} onClick={(e) => { const at = e.target as Element; if (at.closest('[data-unfold]')) onOpen?.(name); else onPick(k, !!at.closest('[data-box]')); }}
      className={`flex h-8 flex-none cursor-default items-center gap-2.5 rounded-[10px] px-2.5 text-sm [contain-intrinsic-size:auto_32px] [content-visibility:auto] ${hot ? 'bg-foreground/10' : ''}`}>
      {make ? <>
        <AddIcon className='size-4 flex-none text-muted-foreground' />
        <span className='min-w-0 flex-1 truncate'>Create new {make}: <span className='text-muted-foreground'>“{label}”</span></span>
      </> : <>
        <span aria-hidden data-box='' className='-ml-2.5 -mr-1 flex h-8 flex-none items-center pl-2.5 pr-1'>
          <span className={`flex size-4 items-center justify-center rounded-[5px] ${state !== 'off' ? 'bg-primary text-primary-foreground' : `border border-input ${hot ? 'opacity-100' : 'opacity-0'}`}`}>
            {state === 'on' ? <CheckIcon className='size-3' /> : state === 'mixed' && <span className='h-0.5 w-2 rounded-full bg-current' />}
          </span>
        </span>
        <Dot name={name} art={art} />
        <span className='flex min-w-0 flex-1'>{before && <span className='min-w-0 flex-[0_1_auto] truncate whitespace-pre text-muted-foreground'>{before}</span>}{before && <span className='flex-none whitespace-pre text-muted-foreground'> - </span>}<span data-name='' className={before ? 'max-w-[75%] flex-none truncate' : 'min-w-0 truncate'}>{label}{sub && <span className='text-muted-foreground'> in {sub}</span>}</span></span>
        {said && <span className='sr-only'>, {said}</span>}
        {open !== undefined && <span aria-hidden data-unfold='' className='-my-1 -mr-2 flex h-8 w-8 flex-none items-center justify-center text-muted-foreground hover:text-foreground'><ChevronDownIcon className={`size-3.5 transition-transform duration-200 ${open ? '' : '-rotate-90'}`} /></span>}
      </>}
    </div>
  );
});

const tidy = (s: string) => s.trim();
const nowhere = () => '';
const savesOf = (n: number) => (n === 0 ? 'No saves yet' : n === 1 ? '1 save' : `${n} saves`);
const NONE: string[] = [];
let lastOpened: string[] = [];

export function PickMenu({ open, onOpenChange, trigger, spot, words, art, say = same, applied, mixed = NONE, names, within = nowhere, tree, clean = tidy, count, onToggle, onCreate, align = 'start', side = 'bottom', label: asks, list, keys, hint, clear = 8 }: {
  open: boolean; onOpenChange: (v: boolean) => void;
  /** the element that opens the menu. Without one, `spot` says where it hangs */
  trigger?: React.ReactElement; spot?: Box | null;
  words: PickWords; art: Art; /** what a name is called on the screen */ say?: Say;
  /** they can sit inside each other: the list opens like folders */ tree?: PickTree;
  /** ticked, and ticked on only some of several saves */
  applied: string[]; mixed?: string[];
  names: string[];
  /** what a name sits inside, said after it */
  within?: (name: string) => string;
  /** what was typed, the way it would be kept; '' when it can't be a name */
  clean?: (typed: string) => string;
  /** how many saves have it */
  count: (name: string) => number;
  onToggle: (name: string, on: boolean, /** ticked in its box, or with Ctrl Enter */ stay: boolean) => void;
  /** a line at the foot, where Enter and Ctrl Enter do different things */ hint?: string;
  /** inside: what it goes in, when the menu offers that */
  onCreate: (name: string, inside?: string) => Promise<void> | void;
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
  const [opened, setOpened] = React.useState<string[]>(lastOpened); // the ones whose insides show, the last one opened at the end; the next menu starts with them
  const openIt = React.useCallback((name: string) => setOpened((o) => (lastOpened = o.includes(name) ? o.filter((x) => x !== name) : [...o, name])), []);
  const [card, setCard] = React.useState<{ top: number; left: boolean; wide: number; /** its name, when the row cuts it off */ named: boolean; /** how many of its insides fit */ most: number } | null>(null), [roomy, setRoomy] = React.useState(true); // is there room for that card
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
    setQ(''); setActive(0); setKept(null); setOpened(lastOpened);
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
    const show = (c: string) => here.has(c) && (!needle || say(c).toLowerCase().includes(needle));
    return { top: order.top.filter(show), often: order.often.filter(show), rest: [...order.rest, ...names.filter((c) => !placed.has(c))].filter(show) };
  }, [names, order, needle]);
  // As folders: projects first, then the others, and what is inside an open one under it. Something ticked with nothing
  // in it stands at the top already, so it isn't said twice.
  const grown = React.useMemo(() => {
    if (!tree || needle) return null;
    const here = new Set(names), up = new Set([...order.top, ...order.often]), out: { name: string; deep: number; open?: boolean }[] = [];
    // what opening it would show: something that stands at the top already, with nothing in it, is not shown again
    const shows = (name: string): string[] => tree.inside(name).filter((c) => here.has(c) && (!up.has(c) || shows(c).length > 0));
    const walk = (name: string, deep: number) => {
      const kids = shows(name);
      if (up.has(name) && !kids.length) return;
      const open = kids.length ? opened.includes(name) : undefined;
      out.push({ name, deep, open }); if (open) kids.forEach((c) => walk(c, deep + 1));
    };
    const tops = names.filter(tree.top);
    tops.filter(tree.project).forEach((c) => walk(c, 0)); const projects = out.length;
    tops.filter((c) => !tree.project(c)).forEach((c) => walk(c, 0));
    return { list: out, projects };
  }, [tree, needle, names, order, opened]);
  const own = (c: string) => say(c).toLowerCase() === needle && (!tree || tree.top(c));
  // A new one: in the one that was opened last, when it can hold it, and on its own.
  const home = tree && [...opened].reverse().find((c) => names.includes(c) && canHold(c) && !tree.inside(c).some((k) => say(k).toLowerCase() === needle));
  const makes: (string | undefined)[] = typed ? [...(home ? [home] : []), ...(names.some(own) ? [] : [undefined])] : [];
  const tail = grown ? grown.list : rest.map((name) => ({ name, deep: 0, open: undefined as boolean | undefined }));
  const rows = [...top, ...often, ...tail.map((r) => r.name)];
  const total = rows.length + makes.length;
  const at = Math.min(active, Math.max(0, total - 1));
  React.useEffect(() => { setActive(0); }, [needle]);
  const on = new Set(applied); const some = new Set(mixed);

  const pick = async (k: number, stay: boolean) => {
    const name = rows[k];
    if (name === undefined) {
      const to = makes[k - rows.length]; if (!makes.length) return;
      if (stay) setQ(''); else onOpenChange(false);
      await onCreate(typed, to);
      return;
    }
    if (needle && on.has(name) && say(name).toLowerCase() === needle) { if (stay) setQ(''); else onOpenChange(false); return; } // typed in full and there already
    onToggle(name, !on.has(name), stay);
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
    if (wide < 150 || at >= rows.length) { setCard(null); return; }
    const cut = el.querySelector('[data-name]'), named = !!cut && cut.scrollWidth > cut.clientWidth + 1;
    const kids = tree?.inside(rows[at]).length || 0, most = Math.max(2, Math.min(8, Math.floor((window.innerHeight - 160) / 28)));
    const tall = 72 + (named ? 62 : 0) + (kids ? Math.min(kids, most) * 28 + 13 : 0); // the most it can be
    setCard({ top: Math.max(8 - pr.top, Math.min(Math.max(0, er.top - pr.top - 4), window.innerHeight - pr.top - tall - 8)), left, wide, named, most });
  }, [open, at, total, needle]); // eslint-disable-line react-hooks/exhaustive-deps

  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setActive((at + 1) % Math.max(1, total)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((at - 1 + total) % Math.max(1, total)); }
    else if (grown && (e.key === 'ArrowRight' || e.key === 'ArrowLeft') && !q) {
      const r = tail[at - top.length - often.length]; if (!r) return;
      if (e.key === 'ArrowRight') { if (r.open === false) { e.preventDefault(); openIt(r.name); } return; }
      let j = tail.indexOf(r); if (!r.open) while (j >= 0 && tail[j].deep >= r.deep) j--; // out of it: to the one it sits in
      if (j >= 0 && tail[j].open) { e.preventDefault(); setActive(top.length + often.length + j); openIt(tail[j].name); }
    }
    else if (e.key === 'Enter' && !e.nativeEvent.isComposing) { e.preventDefault(); void pick(at, e.ctrlKey || e.metaKey); }
  };

  const row = (name: string, k: number, deep = 0, open?: boolean) => <Row key={`${k < top.length + often.length ? '^' : ''}${name}`} id={id} k={k} name={name} label={say(name)} before={needle && tree ? within(name) : undefined} deep={deep} open={open} onOpen={openIt} state={on.has(name) ? 'on' : some.has(name) ? 'mixed' : 'off'} hot={k === at} art={art} sub={roomy || (needle && tree) || deep ? '' : within(name)} said={[roomy && !(needle && tree) && within(name) && `in ${within(name)}`, savesOf(count(name)), open !== undefined && `${tree!.inside(name).length} inside, ${open ? 'shown' : 'hidden, right arrow to show'}`].filter(Boolean).join(', ')} onHot={setActive} onPick={onPick} />;
  const hovered = open ? rows[at] : undefined, where = hovered && (within(hovered) || (tree?.project(hovered) ? 'Project' : ''));
  const kids = (hovered && tree?.inside(hovered)) || [], [shown, more] = fits(kids, card?.most ?? 8), rule = <div className='-mx-3 my-2.5 h-px bg-divider' />;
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
          {top.map((name, k) => row(name, k))}
          {/* a search is one short list, in the same order */}
          {!needle && often.length > 0 && <>{top.length > 0 && line}{title('Frequently used')}</>}
          {often.map((name, k) => row(name, top.length + k))}
          {grown && grown.projects > 0 && <>{top.length + often.length > 0 && line}{title('Projects')}</>}
          {tail.map((r, k) => <React.Fragment key={r.name}>
            {!needle && k === (grown?.projects ?? 0) && <>{top.length + often.length + k > 0 && line}{title(list || `Your ${words.many}`)}</>}
            {row(r.name, top.length + often.length + k, r.deep, r.open)}
          </React.Fragment>)}
          {makes.length > 0 && rows.length > 0 && line}
          {makes.map((to, k) => <Row key={` new${to || ''}`} id={id} k={rows.length + k} name={typed} label={typed} state='off' hot={at === rows.length + k} art={art} sub='' make={to ? `in ${say(to)}` : words.one} onHot={setActive} onPick={onPick} />)}
          {total === 0 && <div className='px-2.5 py-2 text-sm text-muted-foreground'>No {words.many} yet. Type a name to make one.</div>}
        </div>
        {hint && <p className='m-0 flex-none border-t border-divider px-3.5 py-2 text-xs text-muted-foreground'>{hint}</p>}
        {hovered && card && (
          <div aria-hidden className={`pointer-events-none absolute rounded-2xl border border-foreground/10 bg-popover p-3 text-sm shadow-lg ring-1 ring-black/50 ${card.left ? 'right-[calc(100%+8px)]' : 'left-[calc(100%+8px)]'}`} style={{ top: card.top, maxWidth: card.wide, width: kids.length || card.named ? card.wide : 'max-content' }}>
            {card.named && <><div className='flex min-w-0 items-center gap-2.5'><Dot name={hovered} art={art} /><span className='line-clamp-2 min-w-0 font-medium [overflow-wrap:anywhere]'>{say(hovered)}</span></div>{rule}</>}
            {kids.length > 0 && <><div className='flex flex-col gap-2'>
              {shown.map((c) => <div key={c} className='flex min-w-0 items-center gap-2.5'><Dot name={c} art={art} /><span className='min-w-0 truncate'>{say(c)}</span></div>)}
              {more > 0 && <div className='pl-5 text-muted-foreground'>{more} more</div>}
            </div>{rule}</>}
            <div className='flex flex-wrap items-center gap-x-4 gap-y-1.5 text-muted-foreground'>
              <span className='flex flex-none items-center gap-2'><StackIcon className='size-4 flex-none' />{savesOf(count(hovered))}</span>
              {where && <span className='flex min-w-0 items-center gap-2'><FolderIcon className='size-4 flex-none' /><span className='truncate'>{where}</span></span>}
            </div>
          </div>
        )}
      </PopoverContent>
    </Popover>
  );
}
