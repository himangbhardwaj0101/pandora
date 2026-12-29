// A save's collections: their marks, the pill, and the menu that changes them (PickMenu, shared with tags; shortcut M).
// Used by Details, the chip on a card and the Shelf, so collections are changed the same way everywhere.
import * as React from 'react';
import { collArt, infoOf, UNSORTED } from './api';
import { FolderIcon } from './icons';
import { keysNow, said, tip } from './keymap';
import { PickFace, PickMenu, PickPill, PickPlus, pickLabel, tipList, type PickWords } from './PickMenu';

const WORDS: PickWords = { one: 'collection', many: 'collections', add: 'Add to a collection' };
const real = (names: string[]) => names.filter((c) => c !== UNSORTED);
const parentOf = (name: string) => infoOf(name).parent || '';
const clean = (typed: string) => { const t = typed.trim(); return t.toLowerCase() === UNSORTED.toLowerCase() ? '' : t; };

export function CollDot({ name, className = '' }: { name: string; className?: string }) {
  return <span aria-hidden className={`size-2.5 flex-none rounded-full ${className}`} style={{ background: collArt(name) }} />;
}

// A collection's mark where there is room for one: its colour with a folder on it.
export function CollTile({ name, className = '' }: { name: string; className?: string }) {
  return <span aria-hidden className={`flex size-4 flex-none items-center justify-center rounded-[5px] text-black/55 ${className}`} style={{ background: collArt(name) }}><FolderIcon className='size-2.5' /></span>;
}

/** The collections a save is in, said in one go: the names that fit, with their colours. */
export const CollFace = ({ names, ...props }: { names: string[]; none: React.ReactNode; short?: boolean }) => <PickFace names={real(names)} words={WORDS} art={collArt} {...props} />;

export const CollPill = ({ names, ...props }: { names: string[] } & Omit<React.ComponentProps<typeof PickPill>, 'names' | 'words' | 'art' | 'none'>) =>
  <PickPill names={real(names)} words={WORDS} art={collArt} none='Add collection' title={tip('Add collection', 'collections')} {...props} />;
/** The plus beside it, once it has a name in it. */
export const CollPlus = ({ names, ...props }: { names: string[]; open: boolean; onOpenChange: (v: boolean) => void }) => (real(names).length ? <PickPlus words={WORDS} title={tip('Add collection', 'collections')} {...props} /> : null);
/** All of them at once on pointing, for whatever shows only a few. */
export const collTip = (names: string[], short = false) => ({ ...tipList(real(names), collArt), 'aria-label': pickLabel(real(names), WORDS, short) });

export function CollectionPicker({ applied, collections, count, bare = false, ...props }: {
  applied: string[]; collections: string[]; count: (name: string) => number;
  /** in the Shelf: no card beside the list and no key */
  bare?: boolean;
} & Pick<React.ComponentProps<typeof PickMenu>, 'open' | 'onOpenChange' | 'trigger' | 'onToggle' | 'onCreate' | 'align' | 'side' | 'label' | 'list'>) {
  const names = React.useMemo(() => real(collections), [collections]);
  return <PickMenu {...props} words={WORDS} art={collArt} within={parentOf} clean={clean} applied={real(applied)} names={names}
    count={bare ? undefined : count} keys={!bare && keysNow().collections ? said(keysNow().collections) : undefined} clear={bare ? 8 : 52} />;
}
