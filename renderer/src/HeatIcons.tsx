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

// Nothing matches: a row of saves with a gap where the one looked for would stand, and the glass held over it.
export function NoMatch({ width = 176 }: { width?: number }) {
  const id = useId(), heat = `url(#${id})`;
  return (
    <svg width={width} height={width * 0.625} viewBox='0 0 176 110' fill='none' aria-hidden className='text-foreground'>
      <defs>
        <linearGradient id={id} x1='58' y1='14' x2='130' y2='104' gradientUnits='userSpaceOnUse'><stop style={{ stopColor: 'var(--heat-1)' }} /><stop offset='.6' style={{ stopColor: 'var(--heat-2)' }} /><stop offset='1' style={{ stopColor: 'var(--heat-3)' }} /></linearGradient>
        <radialGradient id={`${id}g`} cx='0' cy='0' r='1' gradientUnits='userSpaceOnUse' gradientTransform='matrix(70 0 0 17 88 92)'><stop stopOpacity='.4' style={{ stopColor: 'var(--heat-2)' }} /><stop offset='1' stopOpacity='0' style={{ stopColor: 'var(--heat-2)' }} /></radialGradient>
      </defs>
      <ellipse cx='88' cy='92' rx='70' ry='17' fill={`url(#${id}g)`} />
      <g stroke='currentColor' strokeOpacity='.16' strokeWidth='1.5' strokeLinecap='round'>
        <g transform='rotate(-9 36 60)'>
          <rect x='10' y='28' width='50' height='62' rx='11' className='fill-card' />
          <rect x='16' y='34' width='38' height='30' rx='7' fill='currentColor' fillOpacity='.09' stroke='none' /><circle cx='26' cy='43' r='3.5' fill='currentColor' fillOpacity='.2' stroke='none' /><path d='M18 62l11-10 7 6 6-5 10 9' strokeLinejoin='round' />
          <path d='M18 73h24M18 81h14' strokeWidth='3' />
        </g>
        <g transform='rotate(9 140 60)'>
          <rect x='116' y='28' width='50' height='62' rx='11' className='fill-card' />
          <path d='M125 41h20M125 50h32M125 59h28M125 68h32M125 77h16' strokeWidth='3' />
        </g>
      </g>
      <rect x='61' y='14' width='54' height='68' rx='13' className='fill-background' stroke={heat} strokeWidth='2' strokeLinecap='round' strokeDasharray='5 6' />
      <g className='pd-rise' style={{ animationDelay: '120ms' }}>
        <circle cx='99' cy='66' r='18' className='fill-popover' stroke={heat} strokeWidth='4' />
        <path d='M112.5 79.5L124 91' stroke={heat} strokeWidth='7' strokeLinecap='round' />
        <path d='M88 65a11.5 11.5 0 0 1 8-10' stroke='currentColor' strokeOpacity='.35' strokeWidth='2.5' strokeLinecap='round' />
      </g>
    </svg>
  );
}
