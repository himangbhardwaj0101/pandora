// The gallery window's frame: a narrow icon strip, the sidebar beside it, and
// the page as a rounded panel that the sidebar folds in and out next to.
import * as React from 'react';
import { MAC } from './os';
import { Button } from '@/components/ui/button';
import { HeatLogo } from './HeatLogo';
import { SearchIcon, CustomizeIcon, ImageIcon, NoteIcon, FolderIcon, SettingsIcon, SidebarHideIcon, SidebarShowIcon, SunIcon, MoonIcon, ShelfIcon, BubbleIcon } from './icons';
import { tip, useKeys } from './keymap';
import { pageOf, useHelper } from './helper';
import { isLite, applyMode, useMode } from './theme';

export const STRIP_W = MAC ? 72 : 60; // the Mac's own window buttons sit at its top (main.js), so there it is a little wider
/** The sidebar beside it: how wide it starts, and how narrow it can be made with every word of Pandora's own still whole. */
export const SIDE_W = 240;
const SIDE_LEAST = 208, SIDE_MOST = 400, WIDTH_KEY = 'pd-sidebar-width';
/** The page keeps the larger part of a small window. In a narrow one the sidebar lies over the page. */
const mostOf = (narrow: boolean) => Math.min(SIDE_MOST, narrow ? innerWidth - STRIP_W - 80 : Math.floor((innerWidth - STRIP_W - 28) / 3));
const fitSide = (w: number, narrow: boolean) => Math.round(Math.max(SIDE_LEAST, Math.min(w, Math.max(SIDE_LEAST, mostOf(narrow)))));
/** The narrowest it can be right now: no name in it is cut that fits at the usual width. Asked once, when someone takes hold of the edge. */
function leastNow() {
  const nav = document.getElementById('pd-sidebar'); if (!nav) return SIDE_LEAST;
  const was = nav.style.width, cut = (el: HTMLElement) => el.scrollWidth - el.clientWidth; nav.style.width = `${SIDE_W}px`;
  const whole = [...nav.querySelectorAll<HTMLElement>('.truncate')].filter((el) => el.offsetParent && cut(el) <= 0);
  nav.style.width = `${SIDE_LEAST}px`;
  const over = Math.max(0, ...whole.map(cut));
  nav.style.width = was;
  return Math.min(SIDE_W, SIDE_LEAST + over);
}
const NARROW = '(max-width: 899px)';
const KEY = 'pd-sidebar';

// How many cards fit side by side. Counted as if the sidebar were open, so folding it only makes the
// cards wider: nothing changes column, and nothing trades places.
export const GRID_GAP = 16;
const MAX_COLS = 7;
function countCols(narrow: boolean, side: number) {
  const page = innerWidth - STRIP_W - 8 - 24 - 24; // the panel's right margin, the page's padding, its scrollbar
  const fit = (w: number, least: number) => Math.max(1, Math.min(MAX_COLS, Math.floor((w + GRID_GAP) / (least + GRID_GAP))));
  return narrow ? fit(page, 220) : fit(page - side, 200);
}

// Whether the sidebar is open. A wide window remembers the choice; a narrow one
// starts closed each time and opens the sidebar over the page.
// Settings always opens with it, folded before or not; folding it there lasts for that visit (Himang, 2026-12-29:
// "when going into settings, the sidebar should be open always, even it was collapsed earlier").
export function useSidebar(panel: React.RefObject<HTMLElement | null>, inSettings: boolean) {
  const [narrow, setNarrow] = React.useState(() => matchMedia(NARROW).matches);
  const [wide, setWide] = React.useState(() => { try { return localStorage.getItem(KEY) !== 'closed'; } catch { return true; } });
  const [drawer, setDrawer] = React.useState(false), [visit, setVisit] = React.useState(true);
  React.useEffect(() => { if (!inSettings) setVisit(true); }, [inSettings]);
  const [want, setWant] = React.useState(() => { try { return Number(localStorage.getItem(WIDTH_KEY)) || SIDE_W; } catch { return SIDE_W; } });
  const [, sized] = React.useReducer((n: number) => n + 1, 0);
  const width = fitSide(want, narrow), cols = countCols(narrow, width);
  React.useEffect(() => {
    const m = matchMedia(NARROW);
    const on = () => { setNarrow(m.matches); setDrawer(false); };
    m.addEventListener('change', on);
    window.addEventListener('resize', sized);
    return () => { m.removeEventListener('change', on); window.removeEventListener('resize', sized); };
  }, []);
  const beside = inSettings ? visit : wide, open = narrow ? drawer : beside;
  const left = STRIP_W + (open && !narrow ? width : 0);
  const before = useFold(panel, left, width);
  /** `gallery`: said in Settings, but meant for the page behind it */
  const setOpen = (v: boolean, gallery = false) => {
    if (narrow) { setDrawer(v); return; }
    if (v !== beside) before();
    if (inSettings && !gallery) { setVisit(v); return; }
    setWide(v);
    try { localStorage.setItem(KEY, v ? 'open' : 'closed'); } catch { /* ignore */ }
  };
  /** `keep` once the hand lets go: it is that wide next time too. */
  const setWidth = (w: number, keep = true) => { setWant(w); if (keep) try { localStorage.setItem(WIDTH_KEY, String(Math.round(w))); } catch { /* ignore */ } };
  return { open, setOpen, narrow, left, cols, width, setWidth };
}

// The sidebar's edge (Himang, 2026-12-29: "give user the ability to shift the size of the sidebar themselves, but have a
// minimum point where not text breaks, if the user pushes beyond that, collapse the bar"). Pointing at it lights a line.
// Dragging makes the sidebar wider or narrower; pushed well past the narrowest it folds, like its button does, and comes
// back as wide as it was. Folded, the same edge pulls it out again. With the keyboard: arrows, Home, End, and Enter folds.
const PUSH = 48;
/** While it is dragged only the few pieces that stand by its width are moved, straight in the page; the window hears of the
    new width once, when the hand lets go. So the cards follow without all of it being drawn again for every pixel, and they
    keep their columns until then. */
function moveSide(w: number, narrow: boolean) {
  const put = (sel: string, k: 'width' | 'left' | 'marginLeft', px: number) => { const el = document.querySelector<HTMLElement>(sel); if (el) el.style[k] = `${px}px`; };
  put('#pd-sidebar', 'width', w); put('.pd-side-edge', 'left', STRIP_W + w);
  put('[data-side=plate]', 'left', w); put('[data-side=lip]', 'width', w * 2);
  if (!narrow) put('[data-side=panel]', 'marginLeft', w);
}
export function SideEdge({ side }: { side: ReturnType<typeof useSidebar> }) {
  const now = React.useRef(side); now.current = side;
  const [held, setHeld] = React.useState(false), end = React.useRef<(() => void) | null>(null);
  React.useEffect(() => () => end.current?.(), []);
  const { open, narrow, width } = side;
  if (narrow && !open) return null;
  const press = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId);
    const el = e.currentTarget, from = e.clientX, was = now.current.width, start = now.current.open ? was : 0, least = leastNow();
    let raf = 0, x = from, moved = false, last = was;
    const draw = () => {
      raf = 0; const s = now.current, w = start + x - from;
      if (w < least - PUSH) { if (s.open) { s.setWidth(last, false); s.setOpen(false); if (s.narrow) end.current?.(); } return; }
      if (!s.open) { s.setOpen(true); last = was; return; }
      const next = Math.max(least, fitSide(w, s.narrow)); if (next !== last) moveSide(last = next, s.narrow);
    };
    const move = (ev: PointerEvent) => { x = ev.clientX; if (!moved && Math.abs(x - from) < 3) return; moved = true; if (!raf) raf = requestAnimationFrame(draw); };
    const stop = () => {
      el.removeEventListener('pointermove', move); el.removeEventListener('lostpointercapture', stop); end.current = null;
      if (raf) { cancelAnimationFrame(raf); draw(); }
      setHeld(false); if (moved) now.current.setWidth(now.current.open ? last : was);
    };
    el.addEventListener('pointermove', move); el.addEventListener('lostpointercapture', stop); end.current = stop; setHeld(true);
  };
  const key = (e: React.KeyboardEvent) => {
    const s = now.current, step = e.shiftKey ? 48 : 16, least = s.open ? leastNow() : 0;
    if (e.key === 'Enter' || e.key === ' ') s.setOpen(!s.open);
    else if (e.key === 'ArrowRight') { if (s.open) s.setWidth(fitSide(s.width + step, s.narrow)); else s.setOpen(true); }
    else if (e.key === 'ArrowLeft') { if (!s.open) return; if (s.width <= least) s.setOpen(false); else s.setWidth(Math.max(least, s.width - step)); }
    else if (e.key === 'Home' && s.open) s.setWidth(least);
    else if (e.key === 'End' && s.open) s.setWidth(fitSide(SIDE_MOST, s.narrow));
    else return;
    e.preventDefault(); e.stopPropagation();
  };
  return <div role='separator' aria-orientation='vertical' aria-label='Sidebar width' aria-controls='pd-sidebar' aria-valuemin={0} aria-valuemax={fitSide(SIDE_MOST, narrow)} aria-valuenow={open ? width : 0} aria-valuetext={open ? `${width} pixels` : 'Folded'}
    tabIndex={0} title={open ? 'Drag to change the width' : 'Drag to show the sidebar'} data-tip-side='right' data-held={held || undefined} onPointerDown={press} onKeyDown={key} onDoubleClick={() => { if (open) side.setWidth(SIDE_W); }}
    className='pd-side-edge no-drag' style={{ left: STRIP_W + (open ? width : 0) }} />;
}

// Folding. The page is laid out once, at its new size, and every marked piece then travels from
// where it was on screen to where it belongs, all on one clock:
//   data-fold='edge'  the panel's left part
//   data-fold='move'  keeps its distance from the panel's left edge (titles, chips)
//   data-fold='mid'   keeps its place in the middle (empty pages)
//   data-fold='card'  moves, and takes the size its column has at that moment
//   data-fold='slot'  moves, and its width changes with its column (captions, short tiles)
//   data-fold='wide'  a layer as wide as the page, whose left edge slides
// Pressing again halfway starts from where things are at that moment.
const FOLD: KeyframeAnimationOptions = { duration: 340, easing: 'cubic-bezier(.32, .72, 0, 1)' };
function useFold(panel: React.RefObject<HTMLElement | null>, left: number, width: number) {
  const from = React.useRef<Map<HTMLElement, DOMRect> | null>(null);
  const running = React.useRef<Animation[]>([]);
  const pieces = () => [...document.querySelectorAll<HTMLElement>('[data-fold]')]; // messages and the selection bar float outside the panel
  const bleed = (on: boolean) => panel.current?.querySelectorAll<HTMLElement>('.pd-page, .pd-page > header, .pd-page > main, .pd-page-body')
    .forEach((n) => { if (on) n.style.setProperty('--pd-bleed', `${width}px`); else n.style.removeProperty('--pd-bleed'); });

  React.useLayoutEffect(() => {
    const was = from.current; from.current = null;
    const el = panel.current;
    running.current.forEach((a) => a.cancel()); running.current = [];
    bleed(false);
    if (!was || !el) return;
    const seen = (r: DOMRect) => r.bottom > -40 && r.top < innerHeight + 40;

    // Scrolled down, cards of another size would push the page up or down: hold on to the first card in view.
    const page = el.querySelector('main');
    if (page && page.scrollTop > 0) {
      const top = page.getBoundingClientRect().top;
      const held = [...was].filter(([n, r]) => (n.dataset.fold === 'card' || n.dataset.fold === 'slot') && r.top >= top).sort((a, b) => a[1].top - b[1].top)[0];
      if (held) page.scrollTop += held[0].getBoundingClientRect().top - held[1].top;
    }

    const moves: [HTMLElement, Keyframe][] = [];
    const wide: [HTMLElement, number][] = [];
    let opening = false;
    for (const n of pieces()) {
      const a = was.get(n); if (!a) continue;
      const b = n.getBoundingClientRect();
      if (!a.width || !b.width || (!seen(a) && !seen(b)) || n.closest('[data-away]')) continue;
      const kind = n.dataset.fold;
      if (kind === 'edge') opening = b.left > a.left;
      if (kind === 'wide') { wide.push([n, a.left - b.left]); continue; }
      const x = kind === 'mid' ? (a.left + a.right - b.left - b.right) / 2 : a.left - b.left;
      // A card gets its real size on the way, like while the edge is dragged. Stretched, its words would jump to another size at once.
      const sized = kind === 'card' || kind === 'slot';
      moves.push([n, { transform: sized ? `translate(${x}px, ${a.top - b.top}px)` : `translateX(${x}px)`, ...(sized ? { width: `${a.width}px` } : {}), ...(kind === 'card' ? { height: `${a.height}px` } : {}) }]);
    }
    // Opening starts with the page still over the sidebar, so it may draw past the panel's edge until it has moved off it.
    if (opening) bleed(true);
    const ends = moves.map(([n, k]) => (k.width ? n.getBoundingClientRect() : null)); // all read before the first of them moves
    // The graphics card would run the ones that only move by itself, a frame or two ahead of the ones that change size, and
    // the cards would trail behind the panel. A property it can't do (outline-offset, nothing to see) keeps them together.
    running.current = moves.map(([n, k], i) => n.animate([{ ...k, outlineOffset: '0px' }, { transform: 'none', outlineOffset: '1px', ...(k.width ? { width: `${ends[i]!.width}px` } : {}), ...(k.height ? { height: `${ends[i]!.height}px` } : {}) }], FOLD));
    for (const [n, x] of wide) running.current.push(n.animate([{ left: `${x}px` }, { left: '0px' }], FOLD));
    const last = running.current[0];
    if (last) last.onfinish = () => bleed(false);
  }, [left]); // eslint-disable-line react-hooks/exhaustive-deps

  // Called just before the sidebar changes, while everything is still where the eye last saw it.
  return () => {
    if (isLite() || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    from.current = new Map(pieces().map((n) => [n, n.getBoundingClientRect()]));
  };
}

export type Place = 'shelf' | 'bubble' | 'gallery' | 'notes' | 'collections' | 'trash' | 'settings';

// In a short window the buttons are a little smaller, so all of them still fit.
const SIZE = 'size-10 [@media(max-height:579px)]:size-8';

function StripButton({ title, on, onClick, children, ...rest }: { title: string; on?: boolean; onClick: () => void; children: React.ReactNode } & Omit<React.ComponentProps<typeof Button>, 'title' | 'onClick'>) {
  return (
    <Button variant='ghost' size='icon' title={title} aria-label={title.replace(/\s+\([^()]+\)$/, '')} aria-current={on ? 'page' : undefined} data-tip-side='right'
      onClick={(e) => { onClick(); if (e.detail) e.currentTarget.blur(); }}
      className={`${SIZE} ${on ? 'border-foreground/10 bg-sidebar-accent text-foreground' : 'text-sidebar-foreground/65 hover:text-foreground'}`} {...rest}>
      {children}
    </Button>
  );
}

export function Strip({ place, sideOpen, onHome, onSearch, onGo, onSettings, onCustomize, onSide }: {
  place: Place; sideOpen: boolean; onHome: () => void; onSearch: () => void; onGo: (p: Place) => void; onSettings: () => void; onCustomize: () => void; onSide: () => void;
}) {
  useKeys(); // its tips name them
  const { light } = useMode(), quick = pageOf(useHelper()); // the one you chose, never both
  return (
    <nav aria-label='Pages' style={{ width: STRIP_W }} className='relative z-10 flex h-full flex-none flex-col items-center gap-1 border-r border-sidebar-border bg-sidebar pb-3'>
      <div className={`drag flex w-full flex-none items-center justify-center ${MAC ? 'h-[84px] pt-8' : 'h-16 pt-2'}`}>
        <button type='button' title='Everything' aria-label='Pandora, show everything' data-tip-side='right' onClick={(e) => { onHome(); if (e.detail) e.currentTarget.blur(); }}
          className='no-drag grid size-10 cursor-pointer place-items-center rounded-full outline-none transition-colors hover:bg-muted/50 focus-visible:ring-3 focus-visible:ring-ring/50'><HeatLogo size={24} /></button>
      </div>
      {quick && <>
        <StripButton title={quick === 'shelf' ? 'Shelf' : 'Bubble'} on={place === quick} onClick={() => onGo(quick)}>{quick === 'shelf' ? <ShelfIcon /> : <BubbleIcon />}</StripButton>
        <span aria-hidden className='my-1 h-px w-6 flex-none bg-sidebar-border' />
      </>}
      <StripButton title={tip('Search', 'search')} onClick={onSearch}><SearchIcon /></StripButton>
      <StripButton title='Gallery' on={place === 'gallery'} onClick={() => onGo('gallery')}><ImageIcon /></StripButton>
      <StripButton title='Notes' on={place === 'notes'} onClick={() => onGo('notes')}><NoteIcon /></StripButton>
      <StripButton title='Collections' on={place === 'collections'} onClick={() => onGo('collections')}><FolderIcon /></StripButton>
      <span className='drag w-full flex-1' />
      <StripButton title={light ? 'Switch to dark' : 'Switch to light'} onClick={() => applyMode(light ? 'dark' : 'light')}>{light ? <MoonIcon /> : <SunIcon />}</StripButton>
      <StripButton title='Customize sidebar' onClick={onCustomize}><CustomizeIcon /></StripButton>
      <StripButton title={tip('Settings', 'settings')} on={place === 'settings'} onClick={onSettings}><SettingsIcon /></StripButton>
      <StripButton title={tip(sideOpen ? 'Hide sidebar' : 'Show sidebar', 'sidebar')} aria-expanded={sideOpen} aria-controls='pd-sidebar' className={`${SIZE} text-sidebar-foreground/65 hover:text-foreground aria-expanded:bg-transparent aria-expanded:text-sidebar-foreground/65 aria-expanded:hover:bg-muted/50 aria-expanded:hover:text-foreground`} onClick={onSide}>
        {sideOpen ? <SidebarHideIcon /> : <SidebarShowIcon />}
      </StripButton>
    </nav>
  );
}

// Where you are, at the top left of the page. The first part goes back up.
export function Crumbs({ icon, page, onPage, here }: { icon: React.ReactNode; page: string; onPage?: () => void; here?: React.ReactNode }) {
  return (
    <nav aria-label='You are here' data-fold='move' className='flex min-w-0 flex-auto items-center gap-2 text-sm [&_svg]:size-4 [&_svg]:flex-none'>
      {here ? (
        <>
          <button type='button' onClick={onPage} className='no-drag -ml-2.5 flex h-8 flex-none items-center gap-2 rounded-full px-2.5 text-muted-foreground outline-none transition-colors hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50'>{icon}{page}</button>
          <span aria-hidden className='-ml-2.5 text-muted-foreground/50'>/</span>
          <span aria-current='page' className='flex min-w-0 items-center gap-2 font-medium'>{here}</span>
        </>
      ) : <span aria-current='page' className='flex items-center gap-2 font-medium'><span className='contents text-muted-foreground'>{icon}</span>{page}</span>}
    </nav>
  );
}
