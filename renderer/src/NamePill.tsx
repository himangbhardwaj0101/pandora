// Buttons in one pill. The one you point at opens to say its name and the others make room; pressed, it says what it
// did, with a tick (Himang, 2026-12-24, from a recording). Every open button is as wide as the next, so the pill keeps
// its width and a button never slides out from under the mouse. The movement is in motionPieces.css.
import * as React from 'react';
import { CheckIcon } from './icons';

/** `small`: for the cards. `lead`: the first one is open while nobody points at any, so the pill never changes its width. */
export const NamePill = ({ label, small, lead, className = '', children }: { label: string; small?: boolean; lead?: boolean; className?: string; children: React.ReactNode }) => (
  <span role='group' aria-label={label} data-small={small || undefined} data-lead={lead || undefined} style={{ '--n': React.Children.toArray(children).length } as React.CSSProperties} className={`pd-acts ${className}`}>{children}</span>
);

export function Act({ icon, word, done = '', main = false, className = '', children, ...rest }: {
  icon?: React.ReactNode; word: string; /** what it just did */ done?: string; /** open while nobody points at another */ main?: boolean;
} & React.ComponentProps<'button'>) {
  return (
    <button type='button' {...rest} data-done={done || undefined} data-main={main || undefined} className={`pd-act ${className}`}>
      {children ?? (done ? <CheckIcon className='pd-act-tick' /> : icon)}
      <span aria-hidden className='pd-act-word'><span>{done || word}</span></span>
    </button>
  );
}
