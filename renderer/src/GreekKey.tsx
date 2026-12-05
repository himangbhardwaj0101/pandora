// Pandora's own shapes, taken from the P. Its square spiral is a Greek key
// (meander), so the same line turns up as the selected marker, as a band in
// quiet places, and as the loading spinner. All draw in currentColor.
import * as React from 'react';

// The hook that marks the selected row: the P's stroke turning a corner.
export function KeyNotch({ className = '' }: { className?: string }) {
  return (
    <svg aria-hidden viewBox='0 0 6 16' className={`pointer-events-none absolute left-[3px] top-1/2 h-4 w-1.5 -translate-y-1/2 text-primary ${className}`} fill='none'>
      <path d='M1.25 15 V1.25 H5' stroke='currentColor' strokeWidth='2' strokeLinecap='square' />
    </svg>
  );
}

// A strip of meander, as wide as its box. `unit` is the height in px.
export function KeyBand({ unit = 10, className = '' }: { unit?: number; className?: string }) {
  const id = React.useId().replace(/:/g, '');
  const w = unit * 1.2;
  return (
    <svg aria-hidden className={`block w-full ${className}`} height={unit} fill='none'>
      <defs>
        <pattern id={`k${id}`} width={w} height={unit} patternUnits='userSpaceOnUse'>
          <path d={`M0 ${unit - .6} H${w} M${unit * .15} ${unit - .6} V.6 H${unit * .95} V${unit * .7} H${unit * .45} V${unit * .35} H${unit * .7}`}
            stroke='currentColor' strokeWidth='1.2' strokeLinecap='square' strokeLinejoin='miter' />
        </pattern>
      </defs>
      <rect width='100%' height={unit} fill={`url(#k${id})`} />
    </svg>
  );
}

// The loading spinner: the P's square spiral drawing itself in and out.
export function KeySpinner({ className = '', ...props }: React.ComponentProps<'svg'>) {
  return (
    <svg viewBox='0 0 16 16' fill='none' role='status' aria-label='Loading' data-slot='spinner' className={`pd-key-spin size-4 ${className}`} {...props}>
      <path d='M2 14.5 V2 H14 V14 H6 V6 H10 V10' pathLength={1} stroke='currentColor' strokeWidth='2' strokeLinecap='square' strokeLinejoin='miter' />
    </svg>
  );
}
