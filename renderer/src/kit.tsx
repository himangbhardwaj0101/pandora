// Spinning counter (transitions.dev "Spinning counter", official recipe):
// each digit is a column that spins 3 times and lands, 90 ms after the one
// before it, over 1400 ms cubic-bezier(.16,1,.3,1), with a vertical-only
// motion blur (an SVG feGaussianBlur per column, 3 → 0). Reduced motion: the
// number is simply there. Styles: .pd-reel* in styles.css.
import * as React from 'react';
import { ThinkingOrb } from 'thinking-orbs';
import { Spinner } from '@/components/ui/spinner';
import { useLite } from './theme';

const DIGITS = '0123456789';
const SPINS = 3, DUR = 1400, STAGGER = 90, BLUR = 3, EASE = 'cubic-bezier(0.16, 1, 0.3, 1)';

export function Reel({ value, cell = 30, className = '' }: { value: string; cell?: number; className?: string }) {
  const uid = React.useId().replace(/[^a-zA-Z0-9]/g, '');
  const root = React.useRef<HTMLSpanElement>(null);
  const chars = [...value];
  const cols: number[] = []; // index of each digit column in chars
  chars.forEach((c, i) => { if (DIGITS.includes(c)) cols.push(i); });
  const total = (SPINS + 1) * DIGITS.length + 1;

  React.useLayoutEffect(() => {
    const el = root.current; if (!el) return;
    const strips = [...el.querySelectorAll<HTMLElement>('.pd-reel-strip')];
    const blurs = [...el.querySelectorAll<SVGFEGaussianBlurElement>('feGaussianBlur')];
    const target = (k: number) => -((SPINS * DIGITS.length + DIGITS.indexOf(chars[cols[k]])) * cell);
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduce) {
      strips.forEach((s, k) => { s.style.transition = 'none'; s.style.transform = `translateY(${target(k)}px)`; });
      blurs.forEach((b) => b.setAttribute('stdDeviation', '0 0'));
      return;
    }
    strips.forEach((s) => { s.style.transition = 'none'; s.style.transform = 'translateY(0px)'; });
    blurs.forEach((b) => b.setAttribute('stdDeviation', `0 ${BLUR}`));
    void el.offsetWidth;
    strips.forEach((s, k) => { s.style.transition = `transform ${DUR}ms ${EASE} ${k * STAGGER}ms`; s.style.transform = `translateY(${target(k)}px)`; });
    const t0 = performance.now(), end = (strips.length - 1) * STAGGER + DUR;
    let raf = 0;
    const tick = () => {
      const t = performance.now() - t0;
      blurs.forEach((b, k) => { const local = Math.min(1, Math.max(0, (t - k * STAGGER) / DUR)); b.setAttribute('stdDeviation', `0 ${(BLUR * (1 - local)).toFixed(2)}`); });
      if (t < end + 40) raf = requestAnimationFrame(tick); else blurs.forEach((b) => b.setAttribute('stdDeviation', '0 0'));
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value, cell]); // eslint-disable-line react-hooks/exhaustive-deps

  let k = -1;
  return (
    <span ref={root} role='img' aria-label={value} className={`pd-reel ${className}`} style={{ '--reel-cell': `${cell}px` } as React.CSSProperties}>
      <svg aria-hidden width='0' height='0' style={{ position: 'absolute', width: 0, height: 0, overflow: 'hidden' }}>
        <defs>
          {cols.map((_, i) => (
            <filter key={i} id={`${uid}-b${i}`} x='-20%' y='-150%' width='140%' height='400%'><feGaussianBlur stdDeviation='0 0' /></filter>
          ))}
        </defs>
      </svg>
      {chars.map((c, i) => {
        if (!DIGITS.includes(c)) return <span key={i} aria-hidden className='pd-reel-sep'>{c}</span>;
        k += 1;
        return (
          <span key={i} aria-hidden data-layout-ignore className='pd-reel-col'>
            <span className='pd-reel-strip' style={{ filter: `url(#${uid}-b${k})` }}>
              {Array.from({ length: total }, (_, n) => <span key={n}>{DIGITS[n % 10]}</span>)}
            </span>
          </span>
        );
      })}
    </span>
  );
}

// Shimmer on words while something loads (transitions.dev "Shimmer placeholder
// text": a 400% band of the text colour sweeps across over 2 s, linear).
// The base colour is whatever the parent gives it (usually muted).
export function Shimmer({ children, className = '' }: { children: string; className?: string }) {
  return <span data-text={children} className={`pd-shimmer-text ${className}`}>{children}</span>;
}

// Learn-more chevron (transitions.dev "Learn more hover"): on hover of the
// link or button it sits in, it moves 2 px and its arms open 8°, 350 ms.
export function LearnChevron({ className = 'size-4' }: { className?: string }) {
  return (
    <span aria-hidden data-icon='inline-end' className='pd-learn-chevron'>
      <svg viewBox='0 0 24 24' fill='none' stroke='currentColor' strokeWidth='2' strokeLinecap='round' className={className}>
        <path className='pd-learn-arm pd-learn-top' d='M9 6C9 6 15 10.4189 15 12' /><path className='pd-learn-arm pd-learn-bot' d='M15 12C15 13.5812 9 18 9 18' />
      </svg>
    </span>
  );
}

// The thinking orb (WebGL), or a plain spinner in Light mode.
export function Orb({ size = 20, className = '', state = 'searching' }: { size?: number; className?: string; state?: 'searching' | 'thinking'; }) {
  const lite = useLite();
  if (lite) return <Spinner style={{ width: size * 0.7, height: size * 0.7 }} className={`text-highlight ${className}`} />;
  return <ThinkingOrb state={state as never} theme='dark' size={size as never} className={className} />;
}
