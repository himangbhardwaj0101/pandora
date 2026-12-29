// The tray under the Shelf's clips: what is selected, lying together, with what can be done with all of it (Himang,
// 2026-12-25: "show the selected things separately, in a gallery or carousel, with bulk copy, bulk delete and bulk
// share"). The Shelf grows by TRAY to make room, so it never lies on a clip, and what is selected stays in it while
// you search or look at another collection.
import { os } from './os';
import * as React from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Button } from '@/components/ui/button';
import { CloseIcon, CopyIcon, DeleteIcon, FolderIcon, LinkIcon, ShareIcon, StackIcon, UndoIcon, ZipIcon } from './icons';
import { noMotion } from './glow';
import { Act, NamePill } from './NamePill';
import { PillRow } from './PillRow';
import { Face, groupOf, kindOf, nameOf, type Card, type Group } from './ShelfClip';

/** How much taller the open Shelf is with it. */
export const TRAY = 68;
export type ShareAs = 'zip' | 'folder' | 'links';

const ONE: Record<Group, [string, string]> = { Pictures: ['picture', 'pictures'], Videos: ['video', 'videos'], Sounds: ['sound', 'sounds'], Links: ['link', 'links'], Colours: ['colour', 'colours'], Text: ['note', 'notes'], Sets: ['set', 'sets'] };
/** "3 pictures, 1 note". */
export function kindsIn(cards: Card[]) {
  const n = new Map<Group, number>();
  for (const c of cards) { const g = groupOf(kindOf(c)); n.set(g, (n.get(g) || 0) + 1); }
  return [...n].map(([g, k]) => `${k} ${ONE[g][k === 1 ? 0 : 1]}`).join(', ');
}

type Props = {
  on: boolean; cards: Card[]; /** how many just went to Trash: only Undo is left */ gone: number; /** what just happened, in place of the kinds */ note: string; copied: boolean; all: boolean;
  onCopy: () => void; onShare: (as: ShareAs) => void; onJoin: () => void; onDelete: () => void; onUndo: () => void; onAll: () => void; onOut: (id: string) => void; onDone: () => void;
  onMenu: (on: boolean) => void; onNear: (on: boolean) => void; onDragStart: (e: React.DragEvent) => void; onDragEnd: () => void;
};
export function ShelfTray(now: Props) {
  // While it leaves it still shows what it had.
  const last = React.useRef(now); if (now.on) last.current = now;
  const p = now.on ? now : last.current, { cards, gone } = p;
  const strip = React.useRef<HTMLSpanElement>(null), had = React.useRef(0);
  const ids = cards.map((c) => c.id).join();
  // The one just picked comes into sight.
  React.useEffect(() => {
    const more = cards.length > had.current; had.current = cards.length;
    if (!more) return;
    const end = () => { const e = strip.current?.querySelector('.pd-pills'); e?.scrollTo({ left: e.scrollWidth, behavior: noMotion() ? 'auto' : 'smooth' }); };
    end(); const t = window.setTimeout(end, 280); return () => window.clearTimeout(t); // once more at its full width
  }, [ids]); // eslint-disable-line react-hooks/exhaustive-deps
  const move = { duration: noMotion() ? 0 : 0.26, ease: [0.22, 1, 0.36, 1] as const };
  const links = cards.some((c) => c.its.some((i) => i.kind === 'link' && i.url && !i.masked));
  return (
    <div role='group' aria-label='Selected clips' data-on={now.on || undefined} data-kyma-still='' inert={!now.on} className='pd-tray' onPointerEnter={() => p.onNear(true)} onPointerLeave={() => p.onNear(false)}>
      {gone ? <>
        <span className='pd-sign-off flex size-9 flex-none items-center justify-center rounded-full'><DeleteIcon className='size-[18px]' /></span>
        <span className='pd-tray-say flex-1'><b>{gone} in Trash</b><span>Changed your mind? Undo brings {gone === 1 ? 'it' : 'them'} back.</span></span>
        <Button className='h-9 rounded-full px-4' title={os('Undo (Ctrl Z)')} onClick={p.onUndo}><UndoIcon />Undo</Button>
      </> : <>
        <span className='pd-tray-say'><b className='tabular-nums'>{cards.length ? `${cards.length} selected` : 'Nothing selected yet'}</b><span title={p.note ? undefined : kindsIn(cards)}>{p.note || (cards.length ? kindsIn(cards) : 'Click the clips you want')}</span></span>
        <span ref={strip} className='flex min-w-0 flex-1' draggable={cards.length > 0} onDragStart={p.onDragStart} onDragEnd={p.onDragEnd}>
          <PillRow watch={ids} toEnd className='pd-tray-row'>
            <AnimatePresence initial={false}>
              {cards.map((c) => (
                <motion.span key={c.id} initial={{ width: 0, opacity: 0 }} animate={{ width: 62, opacity: 1 }} exit={{ width: 0, opacity: 0 }} transition={move} className='pd-tray-slot'>
                  <button type='button' className='pd-tray-bit' aria-label={`Unselect ${nameOf(c)}`} title={nameOf(c)} onClick={() => p.onOut(c.id)}><Face card={c} small /><i aria-hidden><CloseIcon /></i></button>
                </motion.span>))}
            </AnimatePresence>
          </PillRow>
        </span>
        {!p.all && <button type='button' className='pd-pill' title={os('Select everything that is showing (Ctrl A)')} onClick={p.onAll}>Select all</button>}
        {cards.length > 0 && <NamePill label='What to do with all of them'>
          <Act main icon={<CopyIcon />} word='Copy' aria-label='Copy all' done={p.copied ? 'Copied' : ''} title={os('Copy all (Ctrl C). Pictures paste as files, words as text. You can also drag them out together.')} onClick={p.onCopy} />
          <DropdownMenu onOpenChange={p.onMenu}>
            <DropdownMenuTrigger render={<Act icon={<ShareIcon />} word='Share' aria-label='Share all' />} />
            <DropdownMenuContent align='end' className='w-56'>
              <DropdownMenuItem onClick={() => p.onShare('zip')}><ZipIcon />Copy as one zip</DropdownMenuItem>
              <DropdownMenuItem onClick={() => p.onShare('folder')}><FolderIcon />Save to a folder…</DropdownMenuItem>
              {links && <DropdownMenuItem onClick={() => p.onShare('links')}><LinkIcon />Copy only the links</DropdownMenuItem>}
            </DropdownMenuContent>
          </DropdownMenu>
          {cards.length > 1 && <Act icon={<StackIcon />} word='Keep as one' aria-label='Keep as one card' title='Keep them together as one card' onClick={p.onJoin} />}
          <Act icon={<DeleteIcon />} word='Delete' aria-label='Delete all' title='Move all to Trash' onClick={p.onDelete} />
        </NamePill>}
        <Button variant='ghost' size='icon' className='size-9 flex-none rounded-full text-muted-foreground' aria-label='Stop selecting' title='Stop selecting (Esc)' onClick={p.onDone}><CloseIcon /></Button>
      </>}
    </div>
  );
}
