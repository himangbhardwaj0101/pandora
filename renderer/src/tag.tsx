// Small labels that move, after Fabric Kit's Badge (fabrickit.org, MIT, © 2026 Aditya Sur;
// licence in assets/licenses/fabric-kit.txt): a count that rolls to its new number, and a
// tag that shrinks away so its neighbours slide over. Its look and timings, in Pandora's
// colours and drawn with what the app already has.
import * as React from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { CloseIcon } from './icons';

const SHAPE = 'inline-flex h-6 items-center gap-1 whitespace-nowrap rounded-full px-2.5 text-xs';
const TAG = `${SHAPE} bg-foreground/8 text-foreground/80`;

/** A number that rolls when it changes: the old one rises out, the new one rises in. Still when it first shows. */
export function Roll({ n, className = '' }: { n: number; className?: string }) {
  const [s, setS] = React.useState<{ n: number; was: number | null; turn: number }>({ n, was: null, turn: 0 });
  if (s.n !== n) setS({ n, was: s.n, turn: s.turn + 1 });
  return (
    <span className={`pd-roll tabular-nums ${className}`}>
      {s.was !== null && <span key={`was${s.turn}`} aria-hidden className='pd-roll-out' onAnimationEnd={() => setS((v) => (v.turn === s.turn ? { ...v, was: null } : v))}>{s.was}</span>}
      <span key={s.turn} className={s.turn ? 'pd-roll-in' : undefined}>{n}</span>
    </span>
  );
}

/** How many are on, inside the button it belongs to. The button's own label says it to screen readers. */
export function ButtonCount({ n, on }: { n: number; on?: boolean }) {
  return <span aria-hidden className={`pd-badge inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full px-[5px] text-[11px] font-semibold leading-none ${on ? 'bg-primary-foreground text-primary' : 'bg-primary text-primary-foreground'}`}><Roll n={n} /></span>;
}

export const Tag = ({ children }: { children: React.ReactNode }) => <span className={TAG}><span className='pd-tag-text'>{children}</span></span>;

/** Tags that can be taken off sit in here, so one that goes can shrink away first. */
export const Tags = ({ children }: { children: React.ReactNode }) => <AnimatePresence initial={false}>{children}</AnimatePresence>;

/** A tag that a click takes off. `gap` is the space between the tags, which closes with it. */
export function RemovableTag({ children, label, gap, onRemove, tint = 'bg-foreground/8 text-foreground/80 hover:bg-foreground/12 hover:text-foreground' }: { children: React.ReactNode; label: string; gap: number; onRemove: () => void; tint?: string }) {
  const still = useReducedMotion();
  const out = still ? { opacity: 0, transition: { duration: 0 } }
    : { width: 0, marginRight: -gap, paddingLeft: 0, paddingRight: 0, opacity: 0, scale: 0.85, transition: { duration: 0.24, ease: [0.4, 0, 0.2, 1] as const } };
  return (
    <motion.button type='button' aria-label={label} title={label}
      initial={still ? false : { opacity: 0, scale: 0.6 }} animate={{ opacity: 1, scale: 1, transition: { type: 'spring', bounce: 0.4, visualDuration: 0.25 } }} exit={out}
      onClick={(e) => {
        // From the keyboard, stay in the row: the next tag (or what follows the tags), else the one before.
        const el = e.currentTarget;
        if (e.detail === 0) ((el.nextElementSibling || el.previousElementSibling) as HTMLElement | null)?.focus();
        onRemove();
      }}
      className={`${SHAPE} group/tag h-6.5 max-w-full overflow-hidden pl-2.5 pr-1.5 outline-none transition-colors focus-visible:ring-3 focus-visible:ring-ring/50 ${tint}`}>
      {children}
      <span className='flex size-4 flex-none items-center justify-center rounded-full text-muted-foreground transition-colors group-hover/tag:text-foreground'><CloseIcon className='size-3' /></span>
    </motion.button>
  );
}
