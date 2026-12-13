// "What's new": what changed in this build, in a few plain lines. Patch notes for
// published releases still come from GitHub (updates.tsx); this list is the
// short version that travels with the app and works offline.
import * as React from 'react';
import { Mark } from './Mark';

const NEW: { title: string; lines: string[] }[] = [
  { title: 'Look', lines: [
    'A new way to build themes: every colour is worked out from a few numbers, so each theme feels the same.',
    'More contrast, a switch in Look, for when you want crisper edges.',
    'A quieter sidebar, softer dividers and roomier chips, all on one spacing rule.',
    'Tooltips come after a moment, then instantly as you move from button to button.',
  ] },
  { title: 'Words in the box', lines: [
    'Write a note (press N) or paste any text. Notes are searchable and sit beside your pictures.',
    'Pandora spots passwords, keys and card numbers, and offers to mask them. Unmasking always asks first.',
    'Mask or unmask a whole selection at once.',
  ] },
  { title: 'Saving', lines: [
    'Click the Add to Pandora card to save what you copied, no buttons needed.',
    'Kyma, a colour wave, crosses Pyxis when something is saved. Pyxis pills now shrink back on their own.',
    'Collections open as a picker: search, tick, or make a new one without leaving the save.',
  ] },
  { title: 'Feel', lines: [
    'Metal buttons for the big moments, a smoother menu and tab motion, a counter that spins in About.',
    'Every section of the sidebar starts folded away, so the box stays calm.',
    'Keyboard and screen reader care: every list is reachable, with clear names and focus.',
  ] },
];

export function WhatsNew({ version }: { version: string }) {
  return (
    <section aria-label="What's new" className='flex flex-col gap-3 rounded-2xl border border-border bg-card px-4 py-4'>
      <div className='flex items-center gap-2'>
        <span className='text-highlight'><Mark size={12} /></span>
        <h3 className='m-0 flex-1 font-heading text-sm font-semibold'>What’s new</h3>
        <span className='text-xs text-muted-foreground'>in this build{version ? `, ${version}` : ''}</span>
      </div>
      <div className='pd-thin flex max-h-[260px] flex-col gap-4 overflow-y-auto pr-2'>
        {NEW.map((g) => (
          <div key={g.title} className='flex flex-col gap-1.5'>
            <span className='text-xs font-medium uppercase tracking-wide text-muted-foreground'>{g.title}</span>
            <ul className='m-0 flex flex-col gap-1.5 pl-4 text-sm leading-5 text-foreground/90'>{g.lines.map((l) => <li key={l}>{l}</li>)}</ul>
          </div>
        ))}
      </div>
    </section>
  );
}
