import * as React from 'react';

// Pandora's mark, the square spiral P, as a flat shape: a 6x6 grid of strokes
// with every corner rounded by half a stroke. It sits in a 7x7 box (half a
// stroke of air around it) when `pad` is on (default with `heat`), so it lines up with HeatLogo;
// plain marks fill their box so small sizes (12, 18, 24) land on whole pixels.
// `heat` fills it with the logo's bright frame colours instead of one colour.
export const MARK_PATH = 'M0 0.5A0.5 0.5 0 0 1 0.5 0L5.5 0A0.5 0.5 0 0 1 6 0.5L6 5.5A0.5 0.5 0 0 1 5.5 6A0.5 0.5 0 0 1 5 5.5A0.5 0.5 0 0 0 4.5 5L3.5 5A0.5 0.5 0 0 0 3 5.5A0.5 0.5 0 0 1 2.5 6A0.5 0.5 0 0 1 2 5.5L2 2.5A0.5 0.5 0 0 1 2.5 2L3.5 2A0.5 0.5 0 0 1 4 2.5A0.5 0.5 0 0 1 3.5 3A0.5 0.5 0 0 0 3 3.5A0.5 0.5 0 0 0 3.5 4L4.5 4A0.5 0.5 0 0 0 5 3.5L5 1.5A0.5 0.5 0 0 0 4.5 1L1.5 1A0.5 0.5 0 0 0 1 1.5L1 5.5A0.5 0.5 0 0 1 0.5 6A0.5 0.5 0 0 1 0 5.5Z';

export function Mark({ size = 20, color = 'currentColor', heat = false, pad = heat }: { size?: number; color?: string; heat?: boolean; pad?: boolean }) {
  const id = 'pd-mark-' + React.useId().replace(/[^a-zA-Z0-9_-]/g, '');
  return (
    <svg width={size} height={size} viewBox={pad ? '-0.5 -0.5 7 7' : '0 0 6 6'} aria-hidden='true'>
      {heat && (
        <defs>
          <linearGradient id={id} x1='0' y1='0' x2='1' y2='1'>
            <stop offset='0' stopColor='#F1CBFF' /><stop offset='.45' stopColor='#D44DFF' /><stop offset='1' stopColor='#7735FF' />
          </linearGradient>
        </defs>
      )}
      <path d={MARK_PATH} fill={heat ? `url(#${id})` : color} />
    </svg>
  );
}
