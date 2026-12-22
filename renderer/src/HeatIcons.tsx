// Small marks in the heat colours of the logo, for key moments only:
// saved (tick), failed or removed (cross). They draw on once, then rest.
import * as React from 'react';

let n = 0;
function useId() { const r = React.useRef(''); if (!r.current) r.current = `pdh${++n}`; return r.current; }

function Heat({ size, children, warm = false }: { size: number; children: (stroke: string) => React.ReactNode; warm?: boolean }) {
  const id = useId();
  return (
    <svg width={size} height={size} viewBox='0 0 24 24' fill='none' aria-hidden className='pd-heat-mark'>
      <defs>
        <linearGradient id={id} x1='3' y1='3' x2='21' y2='21' gradientUnits='userSpaceOnUse'>
          {/* the current theme's heat, so every tick, cross and spinner follows the theme */}
          <stop style={{ stopColor: warm ? '#FF5A6E' : 'var(--heat-1)' }} /><stop offset='.6' style={{ stopColor: 'var(--heat-2)' }} /><stop offset='1' style={{ stopColor: 'var(--heat-3)' }} />
        </linearGradient>
      </defs>
      {children(`url(#${id})`)}
    </svg>
  );
}

export function HeatTick({ size = 16, on = false }: { size?: number; on?: boolean }) {
  // on: drawn white on a heat disc (for badges); otherwise drawn in heat
  if (on) return (
    <svg width={size} height={size} viewBox='0 0 24 24' fill='none' aria-hidden>
      <path className='pd-draw' d='M5 12.5l4.5 4.5L19 7.5' stroke='#fff' strokeWidth='3.5' strokeLinecap='round' strokeLinejoin='round' />
    </svg>
  );
  return <Heat size={size}>{(s) => <path className='pd-draw' d='M5 12.5l4.5 4.5L19 7.5' stroke={s} strokeWidth='3' strokeLinecap='round' strokeLinejoin='round' />}</Heat>;
}

export function HeatCross({ size = 16 }: { size?: number }) {
  return <Heat size={size} warm>{(s) => <><path className='pd-draw' d='M7 7l10 10' stroke={s} strokeWidth='3' strokeLinecap='round' /><path className='pd-draw' style={{ animationDelay: '120ms' }} d='M17 7L7 17' stroke={s} strokeWidth='3' strokeLinecap='round' /></>}</Heat>;
}

// Spinner: the P's square spiral drawing itself in heat (saving, fetching),
// over a faint full spiral. Rests as the full spiral when animations are reduced.
export function HeatSpinner({ size = 16 }: { size?: number }) {
  return <Heat size={size}>{(s) => <>
    <path d='M4 21 V4 H20 V20 H9 V9 H15 V15' stroke='currentColor' strokeOpacity='.15' strokeWidth='3' strokeLinecap='square' />
    <g className='pd-key-spin'><path d='M4 21 V4 H20 V20 H9 V9 H15 V15' pathLength={1} stroke={s} strokeWidth='3' strokeLinecap='square' /></g>
  </>}</Heat>;
}

export function HeatPlus({ size = 16 }: { size?: number }) {
  return <Heat size={size}>{(s) => <><path className='pd-draw' d='M12 5v14' stroke={s} strokeWidth='3' strokeLinecap='round' /><path className='pd-draw' style={{ animationDelay: '120ms' }} d='M5 12h14' stroke={s} strokeWidth='3' strokeLinecap='round' /></>}</Heat>;
}

export function HeatArrow({ size = 16 }: { size?: number }) {
  return <Heat size={size}>{(s) => <><path className='pd-draw' d='M7 17L17 7' stroke={s} strokeWidth='3' strokeLinecap='round' /><path className='pd-draw' style={{ animationDelay: '140ms' }} d='M9 7h8v8' stroke={s} strokeWidth='3' strokeLinecap='round' strokeLinejoin='round' /></>}</Heat>;
}

export function HeatDownload({ size = 16 }: { size?: number }) {
  return <Heat size={size}>{(s) => <><path className='pd-draw' d='M12 4v11' stroke={s} strokeWidth='3' strokeLinecap='round' /><path className='pd-draw' style={{ animationDelay: '120ms' }} d='M7.5 11l4.5 4.5 4.5-4.5' stroke={s} strokeWidth='3' strokeLinecap='round' strokeLinejoin='round' /><path className='pd-draw' style={{ animationDelay: '240ms' }} d='M5 20h14' stroke={s} strokeWidth='3' strokeLinecap='round' /></>}</Heat>;
}

// Empty-state mark: an open box, drawn on once in heat.
export function HeatEmpty({ size = 48 }: { size?: number }) {
  return <Heat size={size}>{(s) => <>
    <path pathLength={26} className='pd-draw' d='M4 10.5l8 4 8-4V18l-8 3.5L4 18z' stroke={s} strokeWidth='1.6' strokeLinejoin='round' />
    <path pathLength={26} className='pd-draw' style={{ animationDelay: '160ms' }} d='M12 14.5v7' stroke={s} strokeWidth='1.6' />
    <path pathLength={26} className='pd-draw' style={{ animationDelay: '280ms' }} d='M4 10.5l2.5-4.5 8 3.5L12 14.5zM20 10.5l-2.5-4.5-3 3.5' stroke={s} strokeWidth='1.6' strokeLinejoin='round' />
  </>}</Heat>;
}
