// An icon that says its name when you point at it: it lifts a little and the name comes up underneath, while its
// neighbours stay where they are. Keyboard focus does the same. The movement is in motionPieces.css.
import * as React from 'react';

/** A row of them. `tight`: for small ones, such as colours. */
export const IconRow = ({ label, tight, children }: { label: string; tight?: boolean; children: React.ReactNode }) => <div role='group' aria-label={label} data-tight={tight || undefined} className='pd-names'>{children}</div>;

/** `n`: how many saves it stands for; said to screen readers; the list under Sources shows it. */
export function IconName({ name, n, onClick, children }: { name: string; n?: number; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type='button' aria-label={n === undefined ? name : `${name}, ${n} ${n === 1 ? 'save' : 'saves'}`} onClick={onClick} className='pd-name'>
      <span className='pd-name-icon'>{children}</span>
      <Name>{name}</Name>
    </button>
  );
}
/** The name alone, for a control that already is its own button (class pd-named). */
export const Name = ({ children }: { children: React.ReactNode }) => <span aria-hidden className='pd-name-word'>{children}</span>;
