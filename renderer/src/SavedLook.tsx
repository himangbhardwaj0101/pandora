// What was just saved, small, right under "Saved to Shelf" (Himang, 2026-12-23). It comes out from behind the message
// once that has settled, and leaves with it. Private things look the way they do on their card: dots, or a blur.
import * as React from 'react';
import { motion } from 'motion/react';
import type { Item } from './api';
import { noMotion } from './glow';
import { Face, hostOf, KIND_LABEL, kindOf, nameOf, Pic, type Card } from './ShelfClip';
import { QuickComment } from './QuickComment';
import { shown } from './secrets';

const PAD = 8, NAME = 32, SAY = 44, TOP = 60;
export const LOOK_GAP = 10;
/** How tall it is, without measuring: the Shelf tells Windows which part of the screen it covers. */
export function lookHeight(its: Item[], w: number) {
  return PAD * 2 + bodyHeight(its, w - PAD * 2) + (named(its) ? NAME : 0) + SAY;
}
const kind = (it: Item) => kindOf(card(it));
const card = (it: Item): Card => ({ id: it.id, at: 0, its: [it], set: false });
const framed = (it: Item) => !!it.image && ['picture', 'video', 'link'].includes(kind(it));
const named = (its: Item[]) => its.length === 1 && (framed(its[0]) || ['video', 'sound', 'link'].includes(kind(its[0])));
function bodyHeight(its: Item[], w: number) {
  if (its.length > 1) return 84;
  const [it] = its;
  if (framed(it)) return Math.round(Math.max(96, Math.min(200, it.width && it.height ? (w * it.height) / it.width : 176))); // its own shape, within reason
  const k = kind(it), text = it.text || '', rows = text.split('\n'), lines = rows.reduce((n, l) => n + Math.max(1, Math.ceil(l.length / 40)), 0);
  if (it.masked || k === 'private') return k === 'sound' ? 112 : 24 + 18 * Math.min(4, rows.length); // a hidden line is one row of dots
  return k === 'colour' ? 72 : k === 'link' ? 60 : k === 'sound' ? 112 : k === 'text' ? 24 + 18 * Math.min(4, lines) : 112;
}

export function SavedLook({ its: all, w, onOpen, onNear, onBusy }: { its: Item[]; w: number; onOpen: () => void; onNear: () => void; onBusy: (on: boolean) => void }) {
  // Text that looks private turns up in a picture only after it's saved: covered from then on, whatever is decided.
  const its = all.map((i) => (i.sensitive?.length && i.masked === undefined ? { ...i, masked: true } : i)), [it] = its;
  const off = noMotion() ? { opacity: 0 } : { opacity: 0, y: -28, scale: 0.96 };
  return (
    <motion.div data-saved-look='' onPointerMove={onNear} className='pd-saved-look pointer-events-auto text-foreground' style={{ top: TOP + LOOK_GAP, width: w, height: lookHeight(all, w), marginLeft: -w / 2, padding: PAD }}
      initial={off} animate={{ opacity: 1, y: 0, scale: 1, transition: { type: 'spring', stiffness: 380, damping: 32, delay: 0.22, opacity: { duration: 0.18, delay: 0.22 } } }}
      exit={{ ...off, transition: { duration: 0.16, ease: 'easeIn' } }}>
      <button type='button' tabIndex={-1} aria-hidden title='See it on your Shelf' onClick={onOpen} className='block w-full cursor-pointer text-left outline-none'>
      {its.length > 1
        ? <span className='grid gap-1.5' style={{ gridTemplateColumns: `repeat(${Math.min(4, its.length)}, minmax(0, 1fr))` }}>{its.slice(0, its.length > 4 ? 3 : 4).map((x) => <span key={x.id} className='pd-saved-tile h-[84px]'><Face card={card(x)} small /></span>)}
          {its.length > 4 && <span className='pd-saved-tile flex h-[84px] items-center justify-center text-sm font-semibold tabular-nums text-muted-foreground'>+{its.length - 3}</span>}</span>
        : <span className='pd-saved-tile' style={{ height: bodyHeight(all, w - PAD * 2) }}>{kind(it) === 'link' && !it.image
          ? <span className='flex size-full items-center gap-3 px-3 text-sm font-medium'><span className='flex size-9 flex-none items-center justify-center rounded-[10px] bg-foreground/10 font-semibold uppercase'>{shown(it, hostOf(it.url))[0]}</span><span className='truncate'>{shown(it, hostOf(it.url))}</span></span>
          : kind(it) === 'picture' && !it.masked ? <Pic it={it} fit='object-cover object-top' /> : <Face card={card(it)} />}</span>}
      {named(all) && <span className='flex h-8 items-end gap-2 px-1.5 text-xs leading-5'><span className='min-w-0 flex-1 truncate font-medium'>{nameOf(card(it))}</span><span className='flex-none text-muted-foreground'>{KIND_LABEL[kind(it)]}</span></span>}
      </button>
      <QuickComment its={all} onBusy={onBusy} />
    </motion.div>
  );
}
