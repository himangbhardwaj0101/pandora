// Small marks in the heat colours of the logo, for key moments only:
// saved (tick), failed or removed (cross). They draw on once, then rest.
import * as React from 'react';

let n = 0;
function useId() { const r = React.useRef(''); if (!r.current) r.current = `pdh${++n}`; return r.current; }

function Heat({ size, children, warm = false }: { size: number; children: (stroke: string) => React.ReactNode; warm?: boolean }) {
  const id = useId();
  return (
    <svg width={size} height={size} viewBox='0 0 24 24' fill='none' aria-hidden>
      <defs>
        <linearGradient id={id} x1='3' y1='3' x2='21' y2='21' gradientUnits='userSpaceOnUse'>
          {warm ? <><stop stopColor='#FF5A6E' /><stop offset='.6' stopColor='#D44DFF' /><stop offset='1' stopColor='#F1CBFF' /></>
            : <><stop stopColor='#7735FF' /><stop offset='.6' stopColor='#D44DFF' /><stop offset='1' stopColor='#F1CBFF' /></>}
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
