// The gallery's own window bar. The window is created with frame:false; the bar
// is the drag area and draws its own minimise / maximise / close.
import * as React from 'react';
import { Button } from '@/components/ui/button';
import { HeatLogo } from './HeatLogo';
import { SettingsIcon } from './icons';
import './api';

const q = new URLSearchParams(location.search);
const drag = { WebkitAppRegion: 'drag' } as React.CSSProperties;
const noDrag = { WebkitAppRegion: 'no-drag' } as React.CSSProperties;

// Thin 10px glyphs in the Windows weight, so they sit right next to other apps.
const Glyph = ({ d }: { d: React.ReactNode }) => (
  <svg width='10' height='10' viewBox='0 0 10 10' fill='none' stroke='currentColor' strokeWidth='1' aria-hidden>{d}</svg>
);
const MinG = () => <Glyph d={<path d='M0 5.5h10' />} />;
const MaxG = () => <Glyph d={<rect x='0.5' y='0.5' width='9' height='9' rx='1.5' />} />;
const RestoreG = () => <Glyph d={<><rect x='0.5' y='2.5' width='7' height='7' rx='1.2' /><path d='M2.5 2.5V1.8A1.3 1.3 0 0 1 3.8.5h4.4A1.3 1.3 0 0 1 9.5 1.8v4.4a1.3 1.3 0 0 1-1.3 1.3h-.7' /></>} />;
const CloseG = () => <Glyph d={<path d='M.5.5l9 9M9.5.5l-9 9' />} />;

function Ctl({ label, onClick, danger, hot, children }: { label: string; onClick: () => void; danger?: boolean; hot?: boolean; children: React.ReactNode }) {
  return (
    <button type='button' aria-label={label} title={label} onClick={onClick} style={noDrag}
      data-hot={hot || undefined}
      className={`flex h-full w-[46px] items-center justify-center text-muted-foreground outline-none transition-colors duration-150 focus-visible:bg-foreground/10 ${danger ? 'hover:bg-[#c42b1c] hover:text-white data-[hot]:bg-[#c42b1c] data-[hot]:text-white' : 'hover:bg-foreground/[0.07] hover:text-foreground data-[hot]:bg-foreground/[0.07] data-[hot]:text-foreground'}`}>
      {children}
    </button>
  );
}

export function WindowBar({ onSettings }: { onSettings: () => void }) {
  const w = q.get('wstate') || '';
  const [max, setMax] = React.useState(w === 'max');
  const [focused, setFocused] = React.useState(w !== 'blur');
  React.useEffect(() => {
    const on = () => setFocused(true), off = () => setFocused(false);
    window.addEventListener('focus', on); window.addEventListener('blur', off);
    return () => { window.removeEventListener('focus', on); window.removeEventListener('blur', off); };
  }, []);
  React.useEffect(() => {
    const p = window.pandora; if (!p?.isMaximized) return;
    p.isMaximized().then(setMax); p.onMaximized(setMax);
  }, []);
  const win = (a: 'min' | 'toggle-max' | 'close') => window.pandora?.win?.(a);
  return (
    <header style={drag} onDoubleClick={(e) => { if ((e.target as HTMLElement).closest('button')) return; win('toggle-max'); }}
      className={`fixed inset-x-0 top-0 z-[70] flex h-11 select-none transition-opacity duration-200 ${focused ? '' : '[&_.pd-dim]:opacity-55'}`}>
      <div className='pd-bar-left flex w-[240px] flex-none items-center gap-2.5 border-r border-sidebar-border bg-sidebar pl-5 pr-3.5 text-sidebar-foreground'>
        <span className='pd-dim flex items-center gap-2.5 transition-opacity'><HeatLogo size={22} /><span className='font-heading text-[15px] font-semibold tracking-tight'>Pandora</span></span>
        <span className='flex-1' />
        <Button style={noDrag} variant='ghost' size='icon-sm' className='rounded-full text-muted-foreground' aria-label='Settings' title='Settings (Ctrl ,)' onClick={(e) => { e.currentTarget.blur(); onSettings(); }}><SettingsIcon /></Button>
      </div>
      <div className='pd-dim flex flex-1 justify-end bg-background transition-opacity'>
        <Ctl label='Minimise' hot={w === 'min-hover'} onClick={() => win('min')}><MinG /></Ctl>
        <Ctl label={max ? 'Restore down' : 'Maximise'} hot={w === 'max-hover'} onClick={() => win('toggle-max')}>{max ? <RestoreG /> : <MaxG />}</Ctl>
        <Ctl label='Close' danger hot={w === 'close-hover'} onClick={() => win('close')}><CloseG /></Ctl>
      </div>
    </header>
  );
}
