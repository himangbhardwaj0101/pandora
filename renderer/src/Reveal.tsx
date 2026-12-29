// Hidden words that show and hide: each dot bursts into its letter from the left, and the letters fold back into dots
// from the right. The number of dots never gives away the length. The movement is in motionPieces.css.
import * as React from 'react';

const DOTS = 8;
/** Only the first letters move; a long secret would keep you waiting. */
const MOVES = 28;
const IN = 26, OUT = 11, TAKES = 320;

export function RevealText({ value, on, className = '' }: { value: string; on: boolean; className?: string }) {
  const [step, setStep] = React.useState<'hidden' | 'in' | 'shown' | 'out'>(on ? 'shown' : 'hidden');
  const was = React.useRef(on);
  const letters = React.useMemo(() => Array.from(value), [value]);
  const n = Math.min(letters.length, MOVES);
  React.useLayoutEffect(() => {
    if (was.current === on) return;
    was.current = on;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) { setStep(on ? 'shown' : 'hidden'); return; }
    setStep(on ? 'in' : 'out');
    const t = window.setTimeout(() => setStep(on ? 'shown' : 'hidden'), n * (on ? IN : OUT) + (on ? TAKES : 170));
    return () => window.clearTimeout(t);
  }, [on, n]);
  if (step === 'hidden') return <span className={`${className} pd-reveal`}><span className='sr-only'>Hidden</span><Dots /></span>;
  if (step === 'shown') return <span className={className}>{value}</span>; // plain words again, so they select and wrap as words
  const gap = step === 'in' ? IN : OUT;
  return (
    <span className={`${className} pd-reveal`} data-step={step}>
      {on && <span className='sr-only'>{value}</span>}
      <span aria-hidden>{letters.map((l, i) => {
        const k = step === 'in' ? Math.min(i, n) : Math.max(0, n - 1 - i);
        return /\s/.test(l) ? l : <span key={i} className='pd-reveal-l' style={{ '--w': `${k * gap}ms` } as React.CSSProperties}>{l}</span>;
      })}</span>
      <span aria-hidden className='pd-reveal-over'><Dots gap={gap} back={step === 'out'} /></span>
    </span>
  );
}
const Dots = ({ gap = 0, back = false }: { gap?: number; back?: boolean }) => <span className='pd-reveal-dots'>{Array.from({ length: DOTS }, (_, i) => <i key={i} style={{ '--w': `${(back ? DOTS - 1 - i : i) * gap}ms` } as React.CSSProperties} />)}</span>;

/** An eye that shuts, lashes and all, when what it stands for is hidden. */
export const Eye = ({ open, className = 'size-4' }: { open: boolean; className?: string }) => (
  <svg aria-hidden data-open={open || undefined} className={`pd-eye ${className}`} viewBox='0 0 24 24' fill='none' stroke='currentColor' strokeWidth='1.5' strokeLinecap='round' strokeLinejoin='round'>
    <g className='pd-eye-open'><path d='M21.544 11.045C21.848 11.4713 22 11.6845 22 12C22 12.3155 21.848 12.5287 21.544 12.955C20.1779 14.8706 16.6892 19 12 19C7.31078 19 3.8221 14.8706 2.45604 12.955C2.15201 12.5287 2 12.3155 2 12C2 11.6845 2.15201 11.4713 2.45604 11.045C3.8221 9.12944 7.31078 5 12 5C16.6892 5 20.1779 9.12944 21.544 11.045Z' /><circle cx='12' cy='12' r='3' /></g>
    <g className='pd-eye-shut'><path d='M2.5 10.5C4.5 13.2 7.8 15.5 12 15.5C16.2 15.5 19.5 13.2 21.5 10.5' /><path d='M12 15.5V19M6.6 14L4.8 16.8M17.4 14L19.2 16.8' /></g>
  </svg>
);
