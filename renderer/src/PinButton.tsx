// A pin that is pushed in: it lifts, drops and lands with a small ring, and its head fills. Unpinning pops it back out.
// Moves only when pressed here, never when a list is drawn. The movement is in motionPieces.css.
import * as React from 'react';
import { Button } from '@/components/ui/button';
import { Act } from './NamePill';

const NEEDLE = 'M3 21L8 16';
const HEAD = 'M13.2585 18.8714C9.51516 18.0215 5.97844 14.4848 5.12853 10.7415C4.99399 10.1489 4.92672 9.85266 5.12161 9.37197C5.3165 8.89129 5.55457 8.74255 6.03071 8.44509C7.10705 7.77265 8.27254 7.55888 9.48209 7.66586C11.1793 7.81598 12.0279 7.89104 12.4512 7.67048C12.8746 7.44991 13.1622 6.93417 13.7376 5.90269L14.4664 4.59604C14.9465 3.73528 15.1866 3.3049 15.7513 3.10202C16.316 2.89913 16.6558 3.02199 17.3355 3.26771C18.9249 3.84236 20.1576 5.07505 20.7323 6.66449C20.978 7.34417 21.1009 7.68401 20.898 8.2487C20.6951 8.8134 20.2647 9.05346 19.4039 9.53358L18.0672 10.2792C17.0376 10.8534 16.5229 11.1406 16.3024 11.568C16.0819 11.9955 16.162 12.8256 16.3221 14.4859C16.4399 15.7068 16.2369 16.88 15.5555 17.9697C15.2577 18.4458 15.1088 18.6839 14.6283 18.8786C14.1477 19.0733 13.8513 19.006 13.2585 18.8714Z';
const STAR = 'M12.7972 2.90494C13.2554 3.57043 13.9479 4.70769 14.6514 6.04507C15.1942 7.07701 15.4657 7.59298 15.8551 7.86959C16.2444 8.14621 16.812 8.2313 17.9472 8.40149C19.5204 8.63736 20.6806 8.89214 21.3467 9.05516C21.735 9.15017 21.9976 9.50036 21.9976 9.9001C21.9976 10.1262 21.9127 10.344 21.7606 10.5113C21.0637 11.2777 20.3487 12.0836 19.4701 12.961C18.605 13.8249 18.1724 14.2569 18.0253 14.7261C17.8781 15.1954 17.9834 15.7792 18.1939 16.9469C18.3735 17.9433 18.5569 19.1306 18.6921 20.4219C18.7528 21.0024 18.2921 21.5 17.7085 21.5C17.6522 21.5 17.5967 21.4962 17.542 21.4824C17.0502 21.3578 15.919 20.7845 14.1246 19.7243C13.0722 19.1025 12.5461 18.7917 11.9993 18.7917C11.4526 18.7917 10.9265 19.1026 9.87427 19.7244C8.08025 20.7845 6.94977 21.3578 6.45797 21.4824C6.40334 21.4962 6.34784 21.5 6.29148 21.5C5.70788 21.5 5.24716 21.0024 5.30793 20.4219C5.44314 19.1306 5.6265 17.9433 5.80612 16.9469C6.01661 15.7792 6.12186 15.1954 5.97471 14.7261C5.82756 14.2569 5.395 13.8249 4.52987 12.961C3.65132 12.0836 2.93633 11.2777 2.23944 10.5113C2.08729 10.344 2.00244 10.1262 2.00244 9.9001C2.00244 9.50036 2.265 9.15017 2.65328 9.05516C3.31945 8.89214 4.4796 8.63736 6.05284 8.40149C7.18801 8.2313 7.75559 8.14621 8.14498 7.86958C8.53437 7.59295 8.80577 7.07698 9.34859 6.04505C10.0521 4.70768 10.7445 3.57044 11.2026 2.90495C11.3825 2.64364 11.6827 2.5 11.9999 2.5C12.3171 2.5 12.6173 2.64364 12.7972 2.90494Z';
/** Long enough for the pin to land. The list is told after that, so a card never leaves before its pin is in. */
const LANDS = 420;

export function PinButton({ on, onChange, label = 'Pin to the top', offLabel = 'Unpin', star = false, words = false, className = '', ...rest }: {
  on: boolean; onChange: (on: boolean) => void; label?: string; offLabel?: string; /** the Shelf's pins are stars */ star?: boolean; /** it sits in a NamePill and says its name */ words?: boolean;
} & Omit<React.ComponentProps<typeof Button>, 'onChange' | 'onClick' | 'children'>) {
  // What the button shows while the pin is on its way. null: as the save says.
  const [next, setNext] = React.useState<boolean | null>(null);
  const [play, setPlay] = React.useState<'in' | 'out'>();
  const [said, setSaid] = React.useState('');
  React.useEffect(() => { if (!said) return; const t = window.setTimeout(() => setSaid(''), 1400); return () => window.clearTimeout(t); }, [said]);
  const wait = React.useRef<{ t: number; go: () => void } | null>(null);
  const tell = React.useRef(onChange); tell.current = onChange;
  React.useEffect(() => { setNext(null); }, [on]);
  React.useEffect(() => () => { if (wait.current) { window.clearTimeout(wait.current.t); wait.current.go(); } }, []); // gone before it landed: still pinned
  const is = next ?? on;
  const press = () => {
    const to = !is;
    setNext(to); setPlay(to ? 'in' : 'out'); setSaid(to ? 'Pinned' : 'Unpinned');
    if (wait.current) { window.clearTimeout(wait.current.t); wait.current = null; }
    if (to === on) { setNext(null); return; } // pressed twice before it landed
    const go = () => { wait.current = null; tell.current(to); };
    wait.current = { go, t: window.setTimeout(go, to ? LANDS : 180) };
  };
  const all = { ...rest, 'data-play': play, 'data-star': star || undefined, 'aria-pressed': is, 'aria-label': is ? offLabel : label, title: rest.title ?? (is ? offLabel : label), className: `pd-pinner ${className}`, onClick: press };
  const art = (
      <svg aria-hidden viewBox='0 0 24 24' fill='none' stroke='currentColor' strokeWidth='1.5' strokeLinecap='round' strokeLinejoin='round'>
        <ellipse className='pd-pinner-shade' cx='3.4' cy='21.4' rx='3.6' ry='1.3' stroke='none' />
        <circle className='pd-pinner-ring' cx={star ? 12 : 3.4} cy={star ? 12 : 20.8} r={star ? 9 : 5} />
        <g className='pd-pinner-pin'>{!star && <path d={NEEDLE} />}<path className='pd-pinner-head' d={star ? STAR : HEAD} /></g>
      </svg>
  );
  return words ? <Act {...(all as React.ComponentProps<'button'>)} word={is ? 'Unpin' : 'Pin'} done={said}>{art}</Act> : <Button variant='ghost' size='icon' {...all}>{art}</Button>;
}
