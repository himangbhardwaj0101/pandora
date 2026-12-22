// The gallery window's frame: a narrow icon strip, the sidebar beside it, and
// the page as a rounded panel that the sidebar folds in and out next to.
import * as React from 'react';
import { Button } from '@/components/ui/button';
import { HeatLogo } from './HeatLogo';
import { SearchIcon, ImageIcon, NoteIcon, FolderIcon, SettingsIcon, SidebarHideIcon, SidebarShowIcon } from './icons';
import { ease } from './motion';
import { isLite } from './theme';

export const STRIP_W = 60;
export const SIDE_W = 240;
const NARROW = '(max-width: 899px)';
const KEY = 'pd-sidebar';

// Whether the sidebar is open. A wide window remembers the choice; a narrow one
// starts closed each time and opens the sidebar over the page.
export function useSidebar() {
  const [narrow, setNarrow] = React.useState(() => matchMedia(NARROW).matches);
  const [wide, setWide] = React.useState(() => { try { return localStorage.getItem(KEY) !== 'closed'; } catch { return true; } });
  const [drawer, setDrawer] = React.useState(false);
  React.useEffect(() => {
    const m = matchMedia(NARROW);
    const on = () => { setNarrow(m.matches); setDrawer(false); };
    m.addEventListener('change', on);
    return () => m.removeEventListener('change', on);
  }, []);
  const open = narrow ? drawer : wide;
  const setOpen = (v: boolean) => {
    if (narrow) { setDrawer(v); return; }
    setWide(v);
    try { localStorage.setItem(KEY, v ? 'open' : 'closed'); } catch { /* ignore */ }
  };
  return { open, setOpen, narrow, left: STRIP_W + (open && !narrow ? SIDE_W : 0) };
}

// Folding lays the page out once, then slides a few whole layers into place:
// the panel's plate, anything marked data-fold='move', and the grid
// (data-fold='scale') as one picture. Nothing is laid out again on the way.
export function useFold(panel: React.RefObject<HTMLElement | null>, left: number) {
  const was = React.useRef(left);
  React.useLayoutEffect(() => {
    const d = was.current - left;
    was.current = left;
    const el = panel.current;
    if (!d || !el || isLite() || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const time = { duration: 220, easing: `cubic-bezier(${ease.join()})` };
    el.querySelectorAll<HTMLElement>('[data-fold]').forEach((n) => {
      if (n.dataset.fold === 'plate') n.animate([{ left: `${d}px` }, { left: '0px' }], time);
      // Opening: what's on the page is already in place, so it only fades up (sliding it in would cut it off at the panel's edge).
      else if (d < 0) n.animate([{ opacity: 0.35 }, { opacity: 1 }], time);
      else if (n.dataset.fold === 'move') n.animate([{ transform: `translateX(${d}px)` }, { transform: 'none' }], time);
      else {
        const w = n.offsetWidth;
        n.animate([{ transform: `scale(${(w - d) / w})`, opacity: 0.6 }, { transform: 'none', opacity: 1 }], time);
      }
    });
  }, [left]); // eslint-disable-line react-hooks/exhaustive-deps
}

export type Place = 'gallery' | 'notes' | 'collections' | 'trash';

function StripButton({ title, on, onClick, children, ...rest }: { title: string; on?: boolean; onClick: () => void; children: React.ReactNode } & Omit<React.ComponentProps<typeof Button>, 'title' | 'onClick'>) {
  return (
    <Button variant='ghost' size='icon' title={title} aria-label={title.replace(/\s+\([^()]+\)$/, '')} aria-current={on ? 'page' : undefined} data-tip-side='right'
      onClick={(e) => { onClick(); if (e.detail) e.currentTarget.blur(); }}
      className={`size-10 ${on ? 'border-foreground/10 bg-sidebar-accent text-foreground' : 'text-sidebar-foreground/65 hover:text-foreground'}`} {...rest}>
      {children}
    </Button>
  );
}

export function Strip({ place, sideOpen, onSearch, onGo, onSettings, onSide }: {
  place: Place; sideOpen: boolean; onSearch: () => void; onGo: (p: Place) => void; onSettings: () => void; onSide: () => void;
}) {
  return (
    <nav aria-label='Pages' style={{ width: STRIP_W }} className='relative z-10 flex h-full flex-none flex-col items-center gap-1 border-r border-sidebar-border bg-sidebar pb-3'>
      <div className='drag flex h-16 w-full flex-none items-center justify-center pt-2'><HeatLogo size={24} /></div>
      <StripButton title='Search (/)' onClick={onSearch}><SearchIcon /></StripButton>
      <StripButton title='Gallery' on={place === 'gallery'} onClick={() => onGo('gallery')}><ImageIcon /></StripButton>
      <StripButton title='Notes' on={place === 'notes'} onClick={() => onGo('notes')}><NoteIcon /></StripButton>
      <StripButton title='Collections' on={place === 'collections'} onClick={() => onGo('collections')}><FolderIcon /></StripButton>
      <span className='drag w-full flex-1' />
      <StripButton title='Settings (Ctrl ,)' onClick={onSettings}><SettingsIcon /></StripButton>
      <StripButton title={sideOpen ? 'Hide sidebar (Ctrl B)' : 'Show sidebar (Ctrl B)'} aria-expanded={sideOpen} aria-controls='pd-sidebar' className='size-10 text-sidebar-foreground/65 hover:text-foreground aria-expanded:bg-transparent aria-expanded:text-sidebar-foreground/65 aria-expanded:hover:bg-muted/50 aria-expanded:hover:text-foreground' onClick={onSide}>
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
