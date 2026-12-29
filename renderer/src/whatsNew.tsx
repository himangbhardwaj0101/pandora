// "What's new": what changed in this build, in a few plain lines. Patch notes for
// published releases still come from GitHub (updates.tsx); this list is the
// short version that travels with the app and works offline.
import * as React from 'react';
import { Mark } from './Mark';

const NEW: { title: string; lines: string[] }[] = [
  { title: 'A new Gallery', lines: [
    'Your saves come first now: bigger pictures, calmer cards, and a sidebar that folds down to its icons.',
    'Pin what matters, right from its card, and it stays at the top.',
    'Search looks through titles, notes and the words inside pictures, and the filters sit right beside it: app, collection, colour, light or dark.',
    'Select several saves and copy them together. Pictures, videos and sounds paste as files, words as text.',
  ] },
  { title: 'The Shelf', lines: [
    'A drawer at the top of your screen with your latest copies. Pull it down, drop things on it, or drag them out into any app.',
    'Search your clips, or show only your pins, one type, one app or one collection.',
    'Select several clips and they gather in a tray: copy, share or delete them together, with Undo.',
    'Click a clip to see all of it. Copy it with its Copy button, or with Ctrl and its number.',
    'It picks a colour from anywhere and keeps it, grabs the words out of a picture, and collects several copies into one card, saved only when you say so.',
    'Right-click a clip for everything the Gallery’s menu does: open, move, mask, select, delete.',
    'When you save something, a small preview of it shows for a moment under the message. You can add a comment to it there.',
    'It comes out only when you ask for it, never on its own.',
    'The one you use has a page at the top of the sidebar: what you saved with it lately, and on the Shelf’s, your pins.',
    'Pyxis is now called Bubble, and it’s still here. Pick Bubble, Shelf or neither in Settings, Quick save.',
  ] },
  { title: 'Private things', lines: [
    'Passwords, codes, cards, bank and ID numbers are masked the moment you save them, and a small popover asks if you’d like to keep it that way.',
    'For phone numbers, addresses, dates of birth and UPI IDs it asks first. Settings, Notes turns each of those off.',
    'Your PC does all of the checking. Nothing is sent anywhere.',
  ] },
  { title: 'One key to know', lines: [
    'Copy with Ctrl C as always, then press Alt V to save it: to your Shelf or Bubble, or straight into Pandora.',
    'Settings, Shortcuts has every key in Pandora. Click one and press your own. There’s one that copies and saves in a single press, if you give it keys.',
  ] },
  { title: 'Videos and sounds', lines: [
    'Drop them in, or copy them and press Alt V. Videos can be up to 200 MB, sounds up to 100 MB.',
    'They play right in Pandora, one at a time: on a sound’s own card, on the Shelf, or opened large, where you can change a sound’s speed.',
  ] },
  { title: 'Notes', lines: [
    'Notes have a page of their own. Press / to add a subheading, a picture, a list, a colour or code, and drag the pieces into order. Select words to make them bold, highlight or link them, and choose the bar’s buttons, the highlight colour and the font in Settings, Notes.',
    'There’s a dial too, if you’d rather. Pick it in Settings, Notes, and a small pill by the words opens into a ring with everything in it: a colour for each highlight, three heading sizes, lists and more.',
  ] },
  { title: 'Labels, collections and Settings', lines: [
    'Label saves in their Details, several at once, or while you save with Bubble. Type a new name and it’s made on the spot. Press a label in the sidebar to see everything that has it.',
    'An open save has one bar under the picture. Point at a button and it says its name.',
    'Start from a template: say what you collect, and a project with collections and sub-collections is ready to fill. Change what comes along, and the colours.',
    'Every collection is a folder with your newest saves on its papers, and search says where each one sits, like “UI/UX Design - Components - Buttons”.',
    'Collections have their own page, and you can make a new one wherever you pick one. The menu stays put while you tick several. Give it any colour you like.',
    'Settings is a full page now, sorted by what you came to change.',
  ] },
  { title: 'Light mode', lines: [
    'All four themes have a light side. Pull the cord in Settings, Theme, or let Pandora match Windows.',
  ] },
  { title: 'Safe and quick', lines: [
    'If your library file is ever damaged, Pandora puts it aside, opens the last good copy and tells you.',
    'Things that look private stay dots on the Shelf too, until you ask to see them.',
    'Big boxes open quickly, even with 10,000 saves, and Pandora rests when you do.',
  ] },
];

export function WhatsNew({ version }: { version: string }) {
  return (
    <section aria-label="What's new" className='flex flex-col gap-3 rounded-2xl border border-border bg-card px-4 py-4'>
      <div className='flex items-center gap-2'>
        <span className='text-highlight'><Mark size={12} /></span>
        <h2 className='m-0 flex-1 font-heading text-sm font-semibold'>What’s new</h2>
        <span className='text-xs text-muted-foreground'>in this build{version ? `, ${version}` : ''}</span>
      </div>
      <div role='region' aria-label='What is new, in full' className='pd-thin flex flex-col gap-4 rounded-md pr-2 outline-none focus-visible:ring-3 focus-visible:ring-ring/50'>
        {NEW.map((g) => (
          <div key={g.title} className='flex flex-col gap-1.5'>
            <h3 className='m-0 text-[13px] font-medium text-muted-foreground'>{g.title}</h3>
            <ul className='m-0 flex flex-col gap-1.5 pl-4 text-sm leading-5 text-foreground/90'>{g.lines.map((l) => <li key={l}>{l}</li>)}</ul>
          </div>
        ))}
      </div>
    </section>
  );
}
