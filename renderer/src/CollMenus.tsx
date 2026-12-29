// "Move to": the main collections, and what is inside one in a menu of its own beside it, at every level (Himang,
// 2026-12-29: "this should come in sub menus not in one big ass menu"). Pointing at one with an arrow opens it; pressing
// it picks it, like any other. From the keyboard Enter picks and the arrow keys go in and out.
import * as React from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { insideOf, labelOf, pathOf } from './api';
import { CheckIcon, ChevronRightIcon } from './icons';
import { menu } from './motion';
import { DropdownMenuItem, DropdownMenuSub, DropdownMenuSubContent, DropdownMenuSubTrigger } from '@/components/ui/dropdown-menu';

type Art = (name: string) => React.ReactNode;

/** For the app's own menus. can: which may be picked; one that can't is only there when something in it can. */
export function CollSubs({ names, art, onPick, can = () => true }: { names: string[]; art: Art; onPick: (name: string) => void; can?: (name: string) => boolean }) {
  const some = (c: string): boolean => can(c) || insideOf(c).some(some);
  return <>{names.filter(some).map((c) => {
    const kids = insideOf(c).filter(some), face = <>{art(c)}<span className='min-w-0 flex-1 truncate'>{labelOf(c)}</span></>;
    if (!kids.length) return <DropdownMenuItem key={c} data-coll={c} title={pathOf(c)} onClick={() => onPick(c)}>{face}</DropdownMenuItem>;
    return (
      <DropdownMenuSub key={c} closeParentOnEsc>
        <DropdownMenuSubTrigger data-coll={c} title={pathOf(c)} openOnHover delay={60} onClick={(e) => {
          if (!can(c)) return;
          onPick(c); e.currentTarget.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })); // picked: every level shuts, as after any other item
        }}>{face}</DropdownMenuSubTrigger>
        <DropdownMenuSubContent aria-label={labelOf(c)} className='pd-thin max-h-(--available-height) w-56 overflow-y-auto'><CollSubs names={kids} art={art} onPick={onPick} can={can} /></DropdownMenuSubContent>
      </DropdownMenuSub>
    );
  })}</>;
}

type Pt = { x: number; y: number };
/** Is a point in the triangle between where the mouse was and the near side of the open menu? Then it is on its way there. */
const between = (p: Pt, a: Pt, b: Pt, c: Pt) => { const s = (u: Pt, v: Pt) => (p.x - v.x) * (u.y - v.y) - (u.x - v.x) * (p.y - v.y), d = [s(a, b), s(b, c), s(c, a)]; return !(d.some((x) => x < 0) && d.some((x) => x > 0)); };
const W = 208, EDGE = 8, GAP = 4;
type Spot = { left: number; top: number; h: number; right: boolean };

/** For the right-click menu on a save, which is drawn by hand. It stands inside the row it belongs to (host). */
export function CollFlyouts({ host, names, art, on, onToggle, onOut }: { host: React.RefObject<HTMLElement | null>; names: string[]; art: Art; on: (name: string) => boolean; onToggle: (name: string, on: boolean) => void; /** back to that row, from the keyboard */ onOut: () => void }) {
  const [path, setPath] = React.useState<string[]>([]); // the ones that stand open, from the outside in
  const all = React.useMemo(() => new Set(names), [names]);
  const kids = (c: string) => insideOf(c).filter((x) => all.has(x));
  const levels = [names.filter((c) => !names.some((x) => insideOf(x).includes(c))), ...path.map(kids)];
  const panels = React.useRef<(HTMLDivElement | null)[]>([]), spots = React.useRef<Spot[]>([]), from = React.useRef<Pt>({ x: 0, y: 0 }), wait = React.useRef(0), into = React.useRef(-1);
  React.useEffect(() => () => window.clearTimeout(wait.current), []);
  const row = (k: number, c: string) => panels.current[k]?.querySelector<HTMLElement>(`[data-coll="${CSS.escape(c)}"]`);
  // Each one goes beside the one it came out of, on the side with room, and never past the window's edge.
  React.useLayoutEffect(() => {
    const home = host.current?.getBoundingClientRect(); if (!home) return;
    const wide = document.documentElement.clientWidth, high = window.innerHeight;
    levels.forEach((_, k) => {
      const el = panels.current[k]; if (!el) return;
      const up = spots.current[k - 1], at = k ? row(k - 1, path[k - 1]) : null, h = Math.min(el.scrollHeight + 2, high - 2 * EDGE);
      const l = k ? up.left : home.left, r = k ? up.left + W : home.right, top = k ? up.top + (at ? at.offsetTop - panels.current[k - 1]!.scrollTop : 0) - 4 : home.top - 5;
      const fitsR = r + GAP + W <= wide - EDGE, fitsL = l - GAP - W >= EDGE, right = fitsR && fitsL ? (k ? up.right : true) : fitsR || (!fitsL && wide - r >= l);
      const s = { left: Math.max(EDGE, Math.min(wide - EDGE - W, right ? r + GAP : l - GAP - W)), top: Math.max(EDGE, Math.min(top, high - EDGE - h)), h, right };
      spots.current[k] = s;
      el.style.left = `${s.left - home.left}px`; el.style.top = `${s.top - home.top}px`; el.style.maxHeight = `${high - 2 * EDGE}px`; el.style.transformOrigin = `${right ? 0 : 100}% ${Math.round(Math.max(0, top - s.top))}px`;
    });
    if (into.current >= 0) { panels.current[into.current]?.querySelector<HTMLElement>('[data-coll]')?.focus(); into.current = -1; }
  });
  const point = (k: number, c: string, e: React.PointerEvent) => {
    const p = { x: e.clientX, y: e.clientY }, next = kids(c).length ? [...path.slice(0, k), c] : path.slice(0, k);
    window.clearTimeout(wait.current);
    if (next.length === path.length && next.every((x, i) => x === path[i])) { from.current = p; return; }
    if (path[k] === c) { from.current = p; return; } // the row whose menu is open
    const s = spots.current[k + 1];
    if (path.length > k && s && panels.current[k + 1]) { const x = s.right ? s.left : s.left + W; if (between(p, from.current, { x, y: s.top - 8 }, { x, y: s.top + s.h + 8 })) { wait.current = window.setTimeout(() => setPath(next), 260); return; } }
    from.current = p; setPath(next);
  };
  const keys = (k: number, e: React.KeyboardEvent) => {
    const c = (document.activeElement as HTMLElement | null)?.dataset.coll;
    if (e.key === 'ArrowLeft') { e.preventDefault(); e.stopPropagation(); if (!k) { onOut(); return; } const c = path[k - 1]; setPath(path.slice(0, k - 1)); row(k - 1, c)?.focus(); }
    if (e.key === 'ArrowRight' && c && kids(c).length) { e.preventDefault(); e.stopPropagation(); into.current = k + 1; setPath([...path.slice(0, k), c]); }
  };
  return (
    <AnimatePresence>
      {levels.map((list, k) => (
        <motion.div key={k ? `${k} ${path[k - 1]}` : 'top'} ref={(el) => { if (el) panels.current[k] = el; }} role='menu' aria-label={k ? labelOf(path[k - 1]) : 'Collections'} variants={menu} initial='initial' animate='animate' exit='exit'
          onPointerEnter={() => window.clearTimeout(wait.current)} onScroll={() => { if (path.length > k) setPath(path.slice(0, k)); }} onKeyDown={(e) => { if (panels.current[k]?.contains(e.target as Node)) keys(k, e); }}
          className='pd-thin absolute z-[1] flex w-52 flex-col overflow-y-auto rounded-2xl border border-foreground/10 bg-popover p-1 shadow-xl ring-1 ring-black/50 [&>*]:flex-none'>
          {list.map((c) => {
            const more = kids(c).length > 0, open = path[k] === c;
            return (
              <button key={c} type='button' role='menuitemcheckbox' data-coll={c} aria-checked={on(c)} aria-haspopup={more ? 'menu' : undefined} aria-expanded={more ? open : undefined} title={k ? undefined : pathOf(c)}
                onPointerMove={(e) => point(k, c, e)} onClick={() => onToggle(c, !on(c))}
                className={`flex h-9 w-full items-center gap-2.5 rounded-xl px-2.5 text-sm outline-none hover:bg-foreground/10 focus-visible:bg-foreground/10 ${open ? 'bg-foreground/10' : ''}`}>
                {art(c)}<span className='min-w-0 flex-1 truncate text-left'>{labelOf(c)}</span>{on(c) && <CheckIcon className='size-4 flex-none' />}{more && <ChevronRightIcon className='size-4 flex-none text-muted-foreground' />}
              </button>
            );
          })}
        </motion.div>
      ))}
    </AnimatePresence>
  );
}
