// Buttons in one pill. The one you point at opens to say its name while the open one closes; pressed, it says what it
// did, with a tick (Himang, 2026-12-24, from a recording, measured frame by frame). Each name takes only the room it
// needs. The movement is in motionPieces.css.
import * as React from 'react';
import { CheckIcon } from './icons';

/** How far inside its edge the button is kept under the mouse. */
const INSIDE = 6;
const px = (v: string) => parseFloat(v) || 0;

/** Opens `act`. Names differ in length, so a closing long one could pull a short one out from under the mouse and open
 *  its neighbour instead: where it will come to rest is worked out first, and the pill shifts by what is missing. */
function open(bar: HTMLElement, act: HTMLElement, mouse?: number) {
  if (act.hasAttribute('data-on')) return;
  let x = 0;
  if (mouse !== undefined) {
    const s = getComputedStyle(bar), box = bar.getBoundingClientRect(), at = px(s.translate), side = px(s.paddingLeft) + px(s.borderLeftWidth), gap = px(s.columnGap);
    const size = (b: Element) => (b.classList.contains('pd-act') ? b.getBoundingClientRect().height + (b === act ? px(act.style.getPropertyValue('--w')) : 0) : b.getBoundingClientRect().width);
    const all = [...bar.children], widths = all.map(size), i = all.indexOf(act);
    const whole = side * 2 + gap * (all.length - 1) + widths.reduce((a, b) => a + b, 0);
    const from = bar.hasAttribute('data-lead') ? (box.left + box.right) / 2 - at - whole / 2 : box.right - at - whole;
    const left = from + side + widths.slice(0, i).reduce((a, b) => a + b + gap, 0), right = left + widths[i];
    x = mouse < left + INSIDE ? mouse - left - INSIDE : mouse > right - INSIDE ? mouse - right + INSIDE : 0;
  }
  close(bar);
  act.setAttribute('data-on', '');
  bar.style.translate = x ? `${x.toFixed(1)}px` : '0px';
}
function close(bar: HTMLElement) {
  bar.querySelector('.pd-act[data-on]')?.removeAttribute('data-on');
  bar.style.translate = '0px';
}

/** `small`: for the cards. `lead`: it stands in the middle of its place, and the first one is open while nobody points at any. */
export const NamePill = ({ label, small, lead, className = '', children }: { label: string; small?: boolean; lead?: boolean; className?: string; children: React.ReactNode }) => {
  const hovered = React.useRef(false);
  const actOf = (e: React.SyntheticEvent) => (e.target as Element).closest<HTMLElement>('.pd-act');
  return (
    <span role='group' aria-label={label} data-small={small || undefined} data-lead={lead || undefined} className={`pd-acts ${className}`}
      onPointerOver={(e) => { if (e.pointerType === 'touch') return; hovered.current = true; const act = actOf(e); if (act) open(e.currentTarget, act, e.clientX); else if ((e.target as Element).closest('.pd-act-more')) close(e.currentTarget); }}
      onPointerLeave={(e) => { hovered.current = false; close(e.currentTarget); }}
      onFocus={(e) => { const act = actOf(e); if (!hovered.current && act?.matches(':focus-visible')) open(e.currentTarget, act); }}
      onBlur={(e) => { if (!hovered.current) close(e.currentTarget); }}>{children}</span>
  );
};

export function Act({ icon, word, done = '', main = false, className = '', children, ...rest }: {
  icon?: React.ReactNode; word: string; /** what it just did */ done?: string; /** open while nobody points at another */ main?: boolean;
} & React.ComponentProps<'button'>) {
  const name = React.useRef<HTMLSpanElement>(null), said = done || word;
  React.useLayoutEffect(() => {
    const fit = () => { const n = name.current; if (n?.offsetWidth) n.closest<HTMLElement>('.pd-act')!.style.setProperty('--w', `${n.offsetWidth}px`); };
    fit();
    void document.fonts?.ready.then(fit);
  }, [said]);
  return (
    <button type='button' {...rest} data-done={done || undefined} data-main={main || undefined} className={`pd-act ${className}`}>
      {children ?? <span className='pd-act-icon'>{icon}<CheckIcon className='pd-act-tick' /></span>}
      <span aria-hidden className='pd-act-word'><span ref={name}>{said}</span></span>
    </button>
  );
}
