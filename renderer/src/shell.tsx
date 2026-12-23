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
export const SIDE_W = 240;
const NARROW = '(max-width: 899px)';
const KEY = 'pd-sidebar';

// How many cards fit side by side. Counted as if the sidebar were open, so folding it only makes the
// cards wider: nothing changes column, and nothing trades places.
export const GRID_GAP = 16;
const MAX_COLS = 7;
function countCols(narrow: boolean) {
  const page = innerWidth - STRIP_W - 8 - 24 - 24; // the panel's right margin, the page's padding, its scrollbar
  const fit = (w: number, least: number) => Math.max(1, Math.min(MAX_COLS, Math.floor((w + GRID_GAP) / (least + GRID_GAP))));
  return narrow ? fit(page, 220) : fit(page - SIDE_W, 200);
}

// Whether the sidebar is open. A wide window remembers the choice; a narrow one
// starts closed each time and opens the sidebar over the page.
export function useSidebar(panel: React.RefObject<HTMLElement | null>) {
  const [narrow, setNarrow] = React.useState(() => matchMedia(NARROW).matches);
  const [wide, setWide] = React.useState(() => { try { return localStorage.getItem(KEY) !== 'closed'; } catch { return true; } });
  const [drawer, setDrawer] = React.useState(false);
  const [cols, setCols] = React.useState(() => countCols(matchMedia(NARROW).matches));
  React.useEffect(() => {
    const m = matchMedia(NARROW);
    const on = () => { setNarrow(m.matches); setDrawer(false); };
    const size = () => setCols(countCols(m.matches));
    m.addEventListener('change', on);
    window.addEventListener('resize', size);
    return () => { m.removeEventListener('change', on); window.removeEventListener('resize', size); };
  }, []);
  const open = narrow ? drawer : wide;
  const left = STRIP_W + (open && !narrow ? SIDE_W : 0);
  const before = useFold(panel, left);
  const setOpen = (v: boolean) => {
    if (narrow) { setDrawer(v); return; }
    if (v !== wide) before();
    setWide(v);
    try { localStorage.setItem(KEY, v ? 'open' : 'closed'); } catch { /* ignore */ }
  };
  return { open, setOpen, narrow, left, cols };
}

// Folding. The page is laid out once, at its new size, and every marked piece then travels from
// where it was on screen to where it belongs, all on one clock and with transforms only:
//   data-fold='edge'  the panel's left part
//   data-fold='move'  keeps its distance from the panel's left edge (titles, chips)
//   data-fold='mid'   keeps its place in the middle (empty pages)
//   data-fold='card'  moves and grows with its column
//   data-fold='slot'  moves, and its width changes with its column (captions, short tiles)
//   data-fold='wide'  a layer as wide as the page, whose left edge slides
// Pressing again halfway starts from where things are at that moment.
const FOLD: KeyframeAnimationOptions = { duration: 340, easing: 'cubic-bezier(.32, .72, 0, 1)' };
function useFold(panel: React.RefObject<HTMLElement | null>, left: number) {
  const from = React.useRef<Map<HTMLElement, DOMRect> | null>(null);
  const running = React.useRef<Animation[]>([]);
  const pieces = () => [...document.querySelectorAll<HTMLElement>('[data-fold]')]; // messages and the selection bar float outside the panel
  const bleed = (on: boolean) => panel.current?.querySelectorAll<HTMLElement>('.pd-page, .pd-page > header, .pd-page > main, .pd-page-body')
    .forEach((n) => { if (on) n.style.setProperty('--pd-bleed', `${SIDE_W}px`); else n.style.removeProperty('--pd-bleed'); });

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
      const zoom = a.width / b.width;
      moves.push([n, { transform: kind === 'card' ? `translate(${x}px, ${a.top - b.top}px) scale(${zoom})` : kind === 'slot' ? `translate(${x}px, ${a.top - b.top}px)` : `translateX(${x}px)`,
        ...(kind === 'slot' ? { width: `${a.width}px` } : {}) }]);
      // A note's height follows its words, not its width: cut to its old height so it can't lie over the card below.
      const over = kind === 'card' ? b.height - a.height / zoom : 0;
      if (over > 2) moves.push([n, { clipPath: `inset(0px 0px ${over}px round 16px)` }]);
    }
    // Opening starts with the page still over the sidebar, so it may draw past the panel's edge until it has moved off it.
    if (opening) bleed(true);
    running.current = moves.map(([n, k]) => n.animate(k.transform
      ? [{ ...k, transformOrigin: '0 0' }, { transform: 'none', transformOrigin: '0 0', ...(k.width ? { width: `${n.getBoundingClientRect().width}px` } : {}) }]
      : [k, { clipPath: 'inset(0px 0px 0px round 16px)' }], FOLD));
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
