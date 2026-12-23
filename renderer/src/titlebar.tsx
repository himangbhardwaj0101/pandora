// The gallery's own minimise / maximise / close. The window is created with
// frame:false; the page header and the top of the sidebar are its drag areas
// (class `drag`), and these three float over the header's right end, above
// any dialog. A Mac window keeps its own three, at the top left (main.js).
import * as React from 'react';
import './api';
import { MAC } from './os';

const q = new URLSearchParams(location.search);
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
      className={`relative flex size-8 items-center justify-center rounded-full text-muted-foreground outline-none transition-colors duration-150 focus-visible:ring-3 focus-visible:ring-ring/50 ${danger ? 'after:[-webkit-app-region:no-drag] after:absolute after:-right-6 after:-top-5 after:bottom-0 after:left-0 hover:bg-[#c42b1c] hover:text-white data-[hot]:bg-[#c42b1c] data-[hot]:text-white' : 'hover:bg-foreground/[0.07] hover:text-foreground data-[hot]:bg-foreground/[0.07] data-[hot]:text-foreground'}`}>
      {children}
    </button>
  );
}

export function WindowControls() {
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
  if (MAC) return null;
  const win = (a: 'min' | 'toggle-max' | 'close') => window.pandora?.win?.(a);
  return (
    <div style={noDrag} className={`fixed right-6 top-5 z-[70] flex select-none gap-1 transition-opacity duration-200 ${focused ? '' : 'opacity-55'}`}>
      <Ctl label='Minimise' hot={w === 'min-hover'} onClick={() => win('min')}><MinG /></Ctl>
      <Ctl label={max ? 'Restore down' : 'Maximise'} hot={w === 'max-hover'} onClick={() => win('toggle-max')}>{max ? <RestoreG /> : <MaxG />}</Ctl>
      {/* its click area reaches the window's corner, so a throw of the mouse still closes */}
      <Ctl label='Close' danger hot={w === 'close-hover'} onClick={() => win('close')}><CloseG /></Ctl>
    </div>
  );
}
