// A save's collections: their marks, the pill, and the menu that changes them (PickMenu, shared with tags; shortcut M).
// Used by Details, the chip on a card and the Shelf, so collections are changed the same way everywhere.
import * as React from 'react';
import { collDot, homeOf, infoOf, insideOf, labelOf, pathOf, takes, UNSORTED } from './api';
import { keysNow, said, tip } from './keymap';
import { PickFace, PickMenu, PickPill, PickPlus, pickLabel, tipList, type PickWords } from './PickMenu';

const WORDS: PickWords = { one: 'collection', many: 'collections' };
const real = (names: string[]) => names.filter((c) => c !== UNSORTED);
const topOf = (name: string) => !infoOf(name).parent, project = (name: string) => !!infoOf(name).project;
const TREE = { inside: insideOf, top: topOf, project };
const clean = (typed: string) => { const t = typed.trim(); return t.toLowerCase() === UNSORTED.toLowerCase() ? '' : t; };

export function CollDot({ name, className = '' }: { name: string; className?: string }) {
  return <span aria-hidden className={`size-2.5 flex-none rounded-full ${className}`} style={{ background: collDot(name) }} />;
}

// The same dot in the place of an icon, so names stand in line with the rows that have one.
export function CollTile({ name, className = '' }: { name: string; className?: string }) {
  return <span aria-hidden className={`flex size-4 flex-none items-center justify-center ${className}`}><span className='size-3 rounded-full' style={{ background: collDot(name) }} /></span>;
}

/** Its name with where it sits in front of it: "UI/UX Design - Components - Buttons". The name itself always stays readable. */
export function CollName({ name, className = '' }: { name: string; className?: string }) {
  const home = homeOf(name);
  return (
    <span title={pathOf(name)} className={`flex min-w-0 text-left ${className}`}>
      {home && <><span className='min-w-0 truncate opacity-70'>{home}</span><span aria-hidden className='flex-none whitespace-pre opacity-60'> - </span></>}
      <span className={home ? 'max-w-[75%] flex-none truncate' : 'truncate'}>{labelOf(name)}</span>
    </span>
  );
}

/** The collections a save is in, said in one go: the names that fit, with their colours. */
export const CollFace = ({ names, ...props }: { names: string[]; none: React.ReactNode; short?: boolean }) => <PickFace names={real(names)} words={WORDS} art={collDot} say={labelOf} {...props} />;

export const CollPill = ({ names, ...props }: { names: string[] } & Omit<React.ComponentProps<typeof PickPill>, 'names' | 'words' | 'art' | 'none'>) =>
  <PickPill names={real(names)} words={WORDS} art={collDot} say={labelOf} none='Add collection' title={tip('Add collection', 'collections')} {...props} />;
/** The plus beside it, once it has a name in it. */
export const CollPlus = ({ names, ...props }: { names: string[]; open: boolean; onOpenChange: (v: boolean) => void }) => (real(names).length ? <PickPlus words={WORDS} title={tip('Add collection', 'collections')} {...props} /> : null);
/** All of them at once on pointing, for whatever shows only a few. */
export const collTip = (names: string[], short = false) => ({ ...tipList(real(names), collDot, labelOf), 'aria-label': pickLabel(real(names).map(labelOf), WORDS, short) });

export function CollectionPicker({ applied, collections, count, bare = false, ...props }: {
  applied: string[]; collections: string[]; count: (name: string) => number;
  /** in the Shelf: no key */
  bare?: boolean;
} & Pick<React.ComponentProps<typeof PickMenu>, 'open' | 'onOpenChange' | 'trigger' | 'onToggle' | 'onCreate' | 'align' | 'side' | 'label' | 'list' | 'spot' | 'mixed' | 'hint'>) {
  const names = React.useMemo(() => real(collections).filter(takes), [collections]);
  return <PickMenu {...props} words={WORDS} art={collDot} say={labelOf} within={homeOf} tree={TREE} clean={clean} applied={real(applied)} names={names}
    count={count} keys={!bare && keysNow().collections ? said(keysNow().collections) : undefined} clear={bare ? 8 : 52} />;
}
