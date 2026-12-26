// What the note page is made of besides plain boxes: a text box that shows highlights while you type, the button that
// makes them, and pictures.
import * as React from 'react';
import { api } from './api';
import { AddIcon, DeleteIcon, HighlightIcon, ImageIcon, PadlockIcon } from './icons';
import { read, retype } from './notes';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';

// ---------- a text box with highlights ----------
type Box = Omit<React.TextareaHTMLAttributes<HTMLTextAreaElement>, 'value' | 'onChange'> & {
  /** the text with its highlight signs; the box itself only ever shows the words */
  raw: string; onRaw: (raw: string, words: string, pos: number) => void; wrap?: string;
};
/** The highlights are drawn behind a see-through text box of exactly the same shape. */
export function MarkedBox({ raw, onRaw, className = '', wrap = '', ...rest }: Box) {
  const { text, marks } = read(raw);
  const ref = React.useRef<HTMLTextAreaElement>(null), at = React.useRef<number | null>(null);
  React.useLayoutEffect(() => { if (at.current !== null) { ref.current?.setSelectionRange(at.current, at.current); at.current = null; } });
  return (
    <span className={`relative block min-w-0 ${wrap}`}>
      <span aria-hidden data-words className={`pd-under ${className}`}><Shades text={text} marks={marks} />{'\n'}</span>
      <textarea ref={ref} data-marked rows={1} value={text} className={`relative ${className}`} {...rest}
        onChange={(e) => {
          const next = retype(raw, e.target.value), pos = e.target.selectionStart, off = e.target.value.length - read(next).text.length;
          if (off > 0) at.current = Math.max(0, pos - off); // ==words== was typed out: the signs go, the highlight stays
          onRaw(next, read(next).text, Math.max(0, pos - off));
        }} />
    </span>
  );
}
function Shades({ text, marks }: { text: string; marks: [number, number][] }) {
  let at = 0;
  return <>{marks.map(([a, b]) => { const pre = text.slice(at, a); at = b; return <React.Fragment key={a}>{pre}<mark className='pd-mark'>{text.slice(a, b)}</mark></React.Fragment>; })}{text.slice(at)}</>;
}

/** Where a spot in shown words is, counted in the note's own words (a link chip shows less than what is written). */
export function wordAt(box: Element, node: Node, offset: number, end = false): number {
  const total = Number((box as HTMLElement).dataset.read || 0);
  if (node === box) return offset ? total : 0;
  const el = (node.nodeType === 3 ? node.parentElement : (node as Element))?.closest<HTMLElement>('[data-o]');
  if (!el || !box.contains(el)) return end ? total : 0;
  const o = Number(el.dataset.o);
  return el.dataset.n ? o + (end ? Number(el.dataset.n) : 0) : o + (node.nodeType === 3 ? offset : offset ? el.textContent!.length : 0);
}

// ---------- the button over selected words ----------
export type Picked = { piece: number; row: number | null; from: number; to: number; x: number; y: number; below: boolean };
/** Which words of the note are selected, and where on the page they are. */
export function pickedIn(root: HTMLElement): Picked | null {
  const el = document.activeElement, range = document.createRange(); let box: HTMLElement | null = null, from = 0, to = 0;
  if (el instanceof HTMLTextAreaElement && 'marked' in el.dataset && root.contains(el)) {
    from = el.selectionStart; to = el.selectionEnd; box = el;
    if (from === to) return null;
    const words = el.parentElement!.querySelector('[data-words]')!, walk = document.createTreeWalker(words, NodeFilter.SHOW_TEXT);
    let n = 0; for (let t = walk.nextNode(); t; t = walk.nextNode()) { const len = t.nodeValue!.length; if (from >= n && from <= n + len) range.setStart(t, from - n); if (to >= n && to <= n + len) { range.setEnd(t, to - n); break; } n += len; }
  } else {
    const s = getSelection(); if (!s || s.isCollapsed || !s.rangeCount) return null;
    const r = s.getRangeAt(0); box = (r.startContainer.nodeType === 3 ? r.startContainer.parentElement : (r.startContainer as Element))?.closest<HTMLElement>('[data-read]') || null;
    if (!box || !root.contains(box)) return null;
    from = wordAt(box, r.startContainer, r.startOffset); to = box.contains(r.endContainer) ? wordAt(box, r.endContainer, r.endOffset, true) : Number(box.dataset.read);
    range.setStart(r.startContainer, r.startOffset); range.setEnd(r.endContainer, r.endOffset);
  }
  const piece = box.closest<HTMLElement>('[data-piece]'), row = box.closest<HTMLElement>('[data-row]'), at = range.getClientRects()[0];
  if (!piece || !at || from >= to) return null;
  const page = root.getBoundingClientRect(), below = at.top - page.top < 48;
  return { piece: Number(piece.dataset.piece), row: row ? Number(row.dataset.row) : null, from, to, below, x: Math.max(0, Math.min(at.left - page.left, page.width - 190)), y: (below ? range.getBoundingClientRect().bottom + 8 : at.top - 46) - page.top };
}
export function HighlightButton({ at, on, onPress }: { at: Picked; on: boolean; onPress: () => void }) {
  return (
    <div className='pd-pop-in absolute z-[7] rounded-full border border-foreground/10 bg-popover p-1 shadow-lg ring-1 ring-black/50' style={{ left: at.x, top: at.y }} onPointerDown={(e) => e.stopPropagation()}>
      <Button variant='ghost' size='sm' className='h-7 rounded-full' title='Ctrl Shift H' onMouseDown={(e) => e.preventDefault()} onClick={onPress}><HighlightIcon data-icon='inline-start' />{on ? 'Remove highlight' : 'Highlight'}</Button>
    </div>
  );
}

// ---------- pictures ----------
export type NotePic = { file: string; alt: string; w: number; h: number };
const EXT: Record<string, string> = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/gif': 'gif', 'image/webp': 'webp', 'image/bmp': 'bmp', 'image/avif': 'avif' };
export const isPicture = (f: File) => f.type.startsWith('image/');
/** Puts a picture's file in the library, with a small one for the cards, and gives back what the note has to remember. */
export async function keepPicture(f: File): Promise<NotePic> {
  if (f.size > 25 * 1024 * 1024) throw new Error('Pictures can be up to 25 MB');
  const ext = EXT[f.type], pic = ext ? await createImageBitmap(f).catch(() => null) : null;
  if (!pic) throw new Error('That file isn’t a picture Pandora can read');
  const { width: w, height: h } = pic; let small: Uint8Array | null = null;
  if (w > 640 || f.size > 400 * 1024) {
    const k = Math.min(1, 640 / w), tall = Math.min(h, w * 2.5), c = new OffscreenCanvas(Math.max(1, Math.round(w * k)), Math.max(1, Math.round(tall * k)));
    c.getContext('2d')!.drawImage(pic, 0, 0, w, tall, 0, 0, c.width, c.height);
    small = new Uint8Array(await (await c.convertToBlob({ type: 'image/webp', quality: 0.84 })).arrayBuffer());
  }
  pic.close();
  const file = await api.addNotePicture(new Uint8Array(await f.arrayBuffer()), ext, small);
  const name = f.name.replace(/\.[a-z0-9]+$/i, '');
  return { file, w, h, alt: /^(image|blob|unknown)?$/i.test(name) ? '' : name };
}
const src = (file: string) => `pandora://note/${file}`;
/** Onto the clipboard as a picture. */
export async function copyPicture(file: string) {
  const pic = await createImageBitmap(await (await fetch(src(file))).blob()), c = new OffscreenCanvas(pic.width, pic.height);
  c.getContext('2d')!.drawImage(pic, 0, 0);
  await navigator.clipboard.write([new ClipboardItem({ 'image/png': await c.convertToBlob({ type: 'image/png' }) })]);
}

/** A picture in a note, wherever a note shows one. While the note is masked, only a blur of it. */
export function NotePicture({ pic, small = false, veiled = false, className = '' }: { pic: { file: string; alt: string }; small?: boolean; veiled?: boolean; className?: string }) {
  const [gone, setGone] = React.useState(false);
  if (gone) return <span className={`flex items-center justify-center gap-2 bg-foreground/[0.06] text-sm text-muted-foreground ${className}`}><ImageIcon className='size-4' />{small ? null : 'This picture’s file is missing'}</span>;
  return (
    <span className={`relative block overflow-hidden ${className}`}>
      <img src={small || veiled ? `pandora://notethumb/${pic.file}` : src(pic.file)} alt={veiled ? 'Hidden picture' : pic.alt || 'Picture'} draggable={false} loading={small ? 'lazy' : undefined} decoding='async' onError={() => setGone(true)} className={`block size-full object-cover object-top ${veiled ? 'scale-125 blur-2xl' : ''}`} />
      {veiled && <span className={`absolute left-1/2 top-1/2 flex -translate-1/2 items-center justify-center rounded-full bg-black/55 text-white ${small ? 'size-7' : 'size-10'}`}><PadlockIcon className={small ? 'size-3.5' : 'size-5'} /></span>}
    </span>
  );
}

/** A picture on the note page: click it to see it large. */
export function PicturePiece({ pic, veiled, small, onShow, onRemove, onUp, onDown, onEnter }: { pic: NotePic; veiled: boolean; small: boolean; onShow: () => void; onRemove: () => void; onUp: () => void; onDown: () => void; onEnter: () => void }) {
  const [open, setOpen] = React.useState(false);
  const w = pic.w || 800, h = pic.h || 600, tall = small ? 200 : 520;
  return (
    <div className='group/pic relative max-w-full' style={{ width: `min(100%, ${w}px, ${Math.round((tall * w) / h)}px)` }}>
      <button type='button' data-first aria-label={veiled ? 'Show hidden picture' : `${pic.alt || 'Picture'}${small ? '' : ', see it large'}`} onClick={() => (veiled ? onShow() : small ? undefined : setOpen(true))}
        onKeyDown={(e) => {
          if (e.key === 'ArrowUp' && !e.altKey) { e.preventDefault(); onUp(); } else if (e.key === 'ArrowDown' && !e.altKey) { e.preventDefault(); onDown(); }
          else if (e.key === 'Backspace' || e.key === 'Delete') { e.preventDefault(); onRemove(); } else if (e.key === 'Enter' && !e.ctrlKey && !e.metaKey && !veiled) { e.preventDefault(); onEnter(); }
        }}
        className={`block w-full overflow-hidden rounded-[20px] border border-foreground/10 outline-none focus-visible:ring-3 focus-visible:ring-ring/50 ${small && !veiled ? 'cursor-default' : 'cursor-zoom-in'}`} style={{ aspectRatio: `${w} / ${h}` }}>
        <NotePicture pic={pic} veiled={veiled} className='size-full' />
      </button>
      <Button variant='secondary' size='icon' aria-label='Delete picture' title='Delete picture' onClick={onRemove} className='absolute right-2 top-2 rounded-full border border-foreground/10 bg-popover opacity-0 transition-opacity hover:bg-secondary focus-visible:opacity-100 group-hover/pic:opacity-100'><DeleteIcon /></Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className='w-fit max-w-[calc(100%-4rem)] sm:max-w-[calc(100%-4rem)] gap-0 overflow-hidden p-2'>
          <DialogTitle className='sr-only'>{pic.alt || 'Picture'}</DialogTitle>
          <img src={src(pic.file)} alt={pic.alt || 'Picture'} className='block max-h-[calc(100vh-7rem)] max-w-full rounded-2xl object-contain' />
        </DialogContent>
      </Dialog>
    </div>
  );
}

/** Where a dragged picture would land: before which piece (null = at the end), and the line that says so. */
export function landing(root: HTMLElement, y: number): { before: number | null; y: number } {
  const all = [...root.querySelectorAll<HTMLElement>('[data-piece]')], top = root.getBoundingClientRect().top;
  const boxes = all.map((el) => ({ id: Number(el.dataset.piece), r: el.getBoundingClientRect() })), hit = boxes.find(({ r }) => y < r.top + r.height / 2), last = boxes[boxes.length - 1];
  return hit ? { before: hit.id, y: hit.r.top - top - 11 } : { before: null, y: (last ? last.r.bottom - top : 0) + 9 };
}
export function LandingLine({ y }: { y: number }) {
  return <div aria-hidden className='pointer-events-none absolute inset-x-[var(--pd-in)] z-[6] flex h-0.5 items-center rounded-full bg-[var(--heat-2)]' style={{ top: y }}><span className='-ml-2.5 flex size-5 flex-none items-center justify-center rounded-full bg-[var(--heat-1)] text-white'><AddIcon className='size-3' /></span></div>;
}
