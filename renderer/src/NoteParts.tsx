// What the note page is made of besides plain boxes: words in bold, highlights and links, a text box that shows them while
// you type, the bar over selected words, and pictures.
import { os } from './os';
import * as React from 'react';
import { api } from './api';
import { AddIcon, BoldIcon, CodeBlockIcon, CodeIcon, DeleteIcon, DotsIcon, ExternalIcon, HeadIcon, HighlightIcon, ImageIcon, ItalicIcon, LinkIcon, NumsIcon, PadlockIcon, QuoteIcon, StrikeIcon, UnderlineIcon, UnlinkIcon } from './icons';
import { bare, bitsOf, canOpen, cssOf, cut, layers, nameOf, openSave, saveAt, linkAt, linkOf, retype, TINTS, toBare, toggleMark, type Bit, type BlockKind, type Mark, type Tint } from './notes';
import { findSaves, SaveList } from './NoteSaves';
import { shownTools, useNotePrefs, type ToolId } from './noteprefs';
import { lettersOf, onFonts, placeBold } from './realBold';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';

// ---------- dressed words ----------
type Leaf = (text: string, from: number, bare: boolean, bold: boolean) => React.ReactNode;
/** Bold words cut into letters, for `useBold` to place. */
export const letters = (t: string) => lettersOf(t).map((x, k) => (x.one ? <span key={k} data-l>{x.t}</span> : <span key={k} className='pd-b-thick'>{x.t}</span>));
/** Keeps the bold letters under `ref` where the plain ones stand (realBold.ts). `text`: what is drawn there. */
export function useBold(ref: React.RefObject<HTMLElement | null>, text: string) {
  const { size, font } = useNotePrefs();
  React.useLayoutEffect(() => { placeBold(ref.current); }, [text, size, font]);
  React.useEffect(() => { const f = () => placeBold(ref.current), stop = onFonts(f); window.addEventListener('resize', f); return () => { stop(); window.removeEventListener('resize', f); }; }, []);
}
/** Words in bold, highlighted, linked and so on. `leaf` draws the words themselves (`bare`: they stand in code or a link). Links open only where `live`. */
export function Dressed({ raw, live = false, leaf = (t) => t }: { raw: string; live?: boolean; leaf?: Leaf }) {
  const { text, marks } = layers(raw);
  const draw = (from: number, to: number, own: Mark[], bare: boolean, bold: boolean): React.ReactNode => {
    const out: React.ReactNode[] = []; let at = from;
    const words = (z: number) => { if (z > at) out.push(<React.Fragment key={at}>{leaf(text.slice(at, z), at, bare, bold)}</React.Fragment>); };
    for (let k = 0; k < own.length;) {
      const [a, b, kind, url] = own[k]; let j = k + 1; while (j < own.length && own[j][0] < b) j++;
      words(a); out.push(<Dress key={`${a}${kind}`} kind={kind} url={live || kind === 'mark' ? url : undefined}>{draw(a, b, own.slice(k + 1, j), bare || kind === 'code' || kind === 'link' || kind === 'save', bold || kind === 'b')}</Dress>);
      at = b; k = j;
    }
    words(to); return out;
  };
  return <>{draw(0, text.length, marks, false, false)}</>;
}
function Dress({ kind, url, children }: { kind: Mark[2]; url?: string; children: React.ReactNode }) {
  if (kind === 'mark') return <mark className='pd-mark' style={url ? { '--pd-mark': TINTS[url as Tint] } as React.CSSProperties : undefined}>{children}</mark>;
  if (kind === 'b') return <b className='pd-b'>{children}</b>;
  if (kind === 'i') return <em>{children}</em>;
  if (kind === 'u') return <u>{children}</u>;
  if (kind === 's') return <s>{children}</s>;
  if (kind === 'code') return <code className='pd-code-word'>{children}</code>;
  if (kind === 'save') return url && canOpen(url) ? <a href={`#${url}`} title='Open this save' className='pd-save-word' onClick={(e) => { e.preventDefault(); e.stopPropagation(); openSave(url); }}>{children}</a>
    : <span className='pd-save-word' data-gone={url ? '' : undefined} title={url ? 'Not in Pandora any more, or in the trash' : undefined}>{children}</span>;
  return url ? <a href={url} title={url} className='pd-link-word' onClick={(e) => { e.preventDefault(); e.stopPropagation(); api.openExternal(url); }}>{children}</a> : <span className='pd-link-word'>{children}</span>;
}

/** Links and colours in the words of an open note. They only get a colour, never another size, so reading and writing look the same and nothing moves on a click. */
function Bits({ text, from, bare, bold, live }: { text: string; from: number; bare: boolean; bold: boolean; live: boolean }) {
  const say = (t: string) => (bold ? letters(t) : t); let at = from;
  return <>{(bare ? [{ t: text } as Bit] : bitsOf(text)).map((b, k) => {
    const pos = live ? { 'data-o': at } : {}; at += b.t.length;
    if (b.hex) return <span key={k} {...pos} className='pd-hue-word' style={{ '--hue': cssOf(b.hex) } as React.CSSProperties}>{say(b.t)}</span>;
    if (b.url && live) return <a key={k} {...pos} href={b.url} title={b.url} className='pd-link-word' onClick={(e) => { e.preventDefault(); e.stopPropagation(); api.openExternal(b.url!); }}>{say(b.t)}</a>;
    return b.url || live ? <span key={k} {...pos} className={b.url ? 'pd-link-word' : undefined}>{say(b.t)}</span> : <React.Fragment key={k}>{say(b.t)}</React.Fragment>;
  })}</>;
}
/** The address written at a place in the words, or null. */
function addressAt(text: string, pos: number) { let at = 0; for (const b of bitsOf(text)) { const z = at + b.t.length; if (b.url && pos >= at && pos <= z) return b.url; at = z; } return null; }
/** The words of an open note, to read (live: its links open) or drawn under the box they are written in. */
export const Inked = ({ raw, live = false }: { raw: string; live?: boolean }) => <Dressed raw={raw} live={live} leaf={(t, from, bare, bold) => <Bits text={t} from={from} bare={bare} bold={bold} live={live} />} />;

// ---------- a text box with dressed words ----------
type Box = Omit<React.TextareaHTMLAttributes<HTMLTextAreaElement>, 'value' | 'onChange'> & {
  /** the text with its signs; the box itself only ever holds the words */
  raw: string; onRaw: (raw: string, words: string, pos: number) => void; wrap?: string;
};
/** The words are drawn, dressed, over a see-through text box of exactly the same shape (`wrap` never has padding: the drawing would miss it). So nothing here may move a letter: bold ones are placed one by one (realBold.ts). */
export function MarkedBox({ raw, onRaw, className = '', wrap = '', onPaste, onClick, onKeyDown, onBlur, ...rest }: Box) {
  // [[ opens a list of saves; the one picked becomes a chip that shows its title.
  const [find, setFind] = React.useState<{ at: number; word: string; n: number; x: number; y: number } | null>(null), hits = find ? findSaves(find.word) : [];
  const putSave = (id: string) => { if (!find) return; at.current = find.at + nameOf(id).length; setFind(null); const next = `${cut(raw, 0, find.at)}[[${id}]]${cut(raw, find.at + 2 + find.word.length)}`; onRaw(next, bare(next), at.current); ref.current?.focus({ preventScroll: true }); };
  const text = bare(raw), { spell } = useNotePrefs();
  const ref = React.useRef<HTMLTextAreaElement>(null), at = React.useRef<number | null>(null), drawn = React.useRef<HTMLSpanElement>(null);
  useBold(drawn, raw);
  React.useLayoutEffect(() => { if (at.current !== null) { ref.current?.setSelectionRange(at.current, at.current); at.current = null; } });
  return (
    <span className={`relative block min-w-0 ${wrap}`}>
      <span ref={drawn} aria-hidden data-words className={`pd-under ${className}`}><Inked raw={raw} />{'\n'}</span>
      <textarea ref={ref} data-marked rows={1} spellCheck={spell} value={text} className={`relative ${className}`} {...rest}
        onClick={(e) => { const at = e.currentTarget.selectionStart, url = (e.ctrlKey || e.metaKey) && (linkAt(raw, at) || addressAt(text, at)); if (url) api.openExternal(url); else if (e.ctrlKey || e.metaKey) { const id = saveAt(raw, at); if (id && canOpen(id)) openSave(id); } onClick?.(e); }}
        onBlur={(e) => { setFind(null); onBlur?.(e); }}
        onKeyDown={(e) => {
          if (find && hits.length && !e.nativeEvent.isComposing) {
            if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); setFind({ ...find, n: (find.n + (e.key === 'ArrowDown' ? 1 : -1) + hits.length) % hits.length }); return; }
            if (e.key === 'Enter' || e.key === 'Tab') { e.preventDefault(); putSave(hits[find.n].id); return; }
          }
          if (find && e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); setFind(null); return; }
          onKeyDown?.(e);
        }}
        onPaste={(e) => {
          // A link pasted over words goes behind them.
          const f = e.currentTarget, url = linkOf(e.clipboardData.getData('text/plain')), a = f.selectionStart, z = f.selectionEnd;
          if (url && z > a && !linkOf(text.slice(a, z))) { const next = toggleMark(raw, a, z, 'link', url); if (next !== raw) { e.preventDefault(); at.current = z; onRaw(next, text, z); return; } }
          onPaste?.(e);
        }}
        onChange={(e) => {
          const said = e.target.value, next = retype(raw, said), words = bare(next); let pos = e.target.selectionStart;
          if (words !== said) { // what stands after the cursor stays after it; part of a chip takes all of it along
            const tail = said.slice(pos); let same = 0; while (same < pos && words[same] === said[same]) same++;
            pos = words.endsWith(tail) ? words.length - tail.length : raw.includes('[[') ? same : Math.min(words.length, toBare(said, pos)); at.current = pos;
          } // **words** was typed out: the signs go, the bold stays
          onRaw(next, words, pos);
          const pre = words.slice(0, pos), open = /\[\[([^[\]\n]{0,60})$/.exec(pre);
          if (open && findSaves(open[1]).length) { const c = caretAt(e.target); setFind({ at: pos - open[0].length, word: open[1], n: 0, x: Math.max(0, Math.min(c.x, e.target.offsetWidth - 304)), y: c.y + 4 }); } else if (find) setFind(null);
        }} />
      {find && hits.length > 0 && <SaveList saves={hits} n={Math.min(find.n, hits.length - 1)} onAt={(n) => setFind({ ...find, n })} onPick={putSave} style={{ left: find.x, top: find.y }} className='absolute z-[7]' />}
    </span>
  );
}

/** Where the caret sits in a text box, so a list can open under it. */
export function caretAt(el: HTMLTextAreaElement, pos = el.selectionStart) {
  const m = document.createElement('div'), c = getComputedStyle(el), end = document.createElement('span');
  m.style.cssText = `position:absolute;visibility:hidden;left:0;top:0;white-space:pre-wrap;overflow-wrap:break-word;width:${el.offsetWidth}px;font:${c.font};line-height:${c.lineHeight};letter-spacing:${c.letterSpacing}`;
  m.textContent = el.value.slice(0, pos); end.textContent = '|'; m.appendChild(end); el.parentElement!.appendChild(m);
  const r = { x: end.offsetLeft, y: end.offsetTop + end.offsetHeight }; m.remove(); return r;
}

/** Where a spot in shown words is, counted in the note's own words (a link chip shows less than what is written). */
export function wordAt(box: Element, node: Node, offset: number, end = false): number {
  const total = Number((box as HTMLElement).dataset.read || 0);
  if (node === box) return offset ? total : 0;
  const el = (node.nodeType === 3 ? node.parentElement : (node as Element))?.closest<HTMLElement>('[data-o]');
  if (!el || !box.contains(el)) return end ? total : 0;
  const o = Number(el.dataset.o);
  if (node.nodeType === 3 && !el.dataset.n) { const r = document.createRange(); r.setStart(el, 0); r.setEnd(node, offset); return o + r.toString().length; } // bold words are many letters
  return el.dataset.n ? o + (end ? Number(el.dataset.n) : 0) : o + (offset ? el.textContent!.length : 0);
}

// ---------- the bar over selected words ----------
export type Picked = { piece: number; row: number | null; from: number; to: number; /** where they start, and their upper and lower edge */ x: number; top: number; bottom: number; /** their sides, and the middle of their last line */ left: number; right: number; mid: number; /** how tall their letters are */ tall: number };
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
  const piece = box.closest<HTMLElement>('[data-piece]'), row = box.closest<HTMLElement>('[data-row]'), rects = [...range.getClientRects()], at = rects[0];
  if (!piece || !at || from >= to) return null;
  const page = root.getBoundingClientRect(), all = range.getBoundingClientRect(), low = rects.filter((r) => r.width > 0 && r.bottom > all.bottom - 6);
  const mid = low.length ? (Math.min(...low.map((r) => r.left)) + Math.max(...low.map((r) => r.right))) / 2 : at.left;
  return { piece: Number(piece.dataset.piece), row: row ? Number(row.dataset.row) : null, from, to, x: at.left - page.left, top: at.top - page.top, bottom: all.bottom - page.top, left: all.left - page.left, right: all.right - page.left, mid: mid - page.left, tall: Math.max(...rects.map((r) => r.height)) };
}
const GAP = 6; // between the bar and the words
export type Shape = Extract<BlockKind, 'head' | 'dots' | 'nums' | 'list' | 'quote' | 'code'>;
type Tool = { name: string; keys: string; Icon: React.ElementType; /** what it does to the words, or to the whole piece */ dress?: Mark[2]; shape?: Shape };
export const TOOLS: Record<ToolId, Tool> = {
  b: { name: 'Bold', keys: 'Ctrl B', Icon: BoldIcon, dress: 'b' }, i: { name: 'Italic', keys: 'Ctrl I', Icon: ItalicIcon, dress: 'i' }, u: { name: 'Underline', keys: 'Ctrl U', Icon: UnderlineIcon, dress: 'u' }, s: { name: 'Strikethrough', keys: 'Ctrl Shift X', Icon: StrikeIcon, dress: 's' },
  mark: { name: 'Highlight', keys: 'Ctrl Shift H', Icon: HighlightIcon, dress: 'mark' }, code: { name: 'Code', keys: 'Ctrl E', Icon: CodeIcon, dress: 'code' }, link: { name: 'Link', keys: 'Ctrl K', Icon: LinkIcon, dress: 'link' },
  head: { name: 'Heading', keys: 'Ctrl Shift 2', Icon: HeadIcon, shape: 'head' }, dots: { name: 'Bulleted list', keys: 'Ctrl Shift 8', Icon: DotsIcon, shape: 'dots' }, nums: { name: 'Numbered list', keys: 'Ctrl Shift 7', Icon: NumsIcon, shape: 'nums' },
  quote: { name: 'Quote', keys: 'Ctrl Shift 9', Icon: QuoteIcon, shape: 'quote' }, block: { name: 'Code block', keys: 'Ctrl Shift 6', Icon: CodeBlockIcon, shape: 'code' },
};
/** The bar's look, also worn by the one in Settings, Notes. */
export const BAR = 'flex max-w-full flex-wrap items-center rounded-[21px] border border-foreground/10 bg-popover p-1 shadow-lg ring-1 ring-black/50';
export const BAR_BUTTON = 'flex size-8 flex-none items-center justify-center rounded-full outline-none transition-colors focus-visible:ring-3 focus-visible:ring-ring/50';
export const BarLine = () => <span aria-hidden className='mx-1 h-4 w-px flex-none bg-foreground/10' />;
/** Which button has the thin line before it: where words end and pieces begin (or the other way round). None once someone mixes them. */
export function lineBefore(ids: ToolId[]): ToolId | null {
  const turns = ids.filter((id, k) => k > 0 && !TOOLS[id].dress !== !TOOLS[ids[k - 1]].dress);
  return turns.length === 1 ? turns[0] : null;
}
/** Does a box on the page cover anything written there? */
function covers(root: HTMLElement, left: number, top: number, w: number, h: number): boolean {
  const page = root.getBoundingClientRect(), x = page.left + left, y = page.top + top, range = document.createRange();
  const hit = (r: DOMRect) => r.width > 0 && r.left < x + w && r.right > x && r.top < y + h - 2 && r.bottom > y + 2;
  return [...root.querySelectorAll<HTMLElement>('[data-words], [data-read], [aria-label=Title], .pd-code, [data-first]:not(textarea)')].some((el) => {
    if (!hit(el.getBoundingClientRect())) return false;
    if (!('words' in el.dataset || 'read' in el.dataset)) return true;
    range.selectNodeContents(el); return [...range.getClientRects()].some(hit); // only the words themselves, not the empty end of a line
  });
}
/** Everything that can be done to the words that are selected. `linking`: the bar is a field for a link instead. */
export function FormatBar({ at, isOn, shape, url, linking, onDress, onShape, onLinking, onLink }: {
  at: Picked; isOn: (k: Mark[2]) => boolean; shape: BlockKind; url: string | null; linking: boolean;
  onDress: (k: Mark[2]) => void; onShape: (k: Shape) => void; onLinking: (on: boolean) => void; onLink: (url: string | null) => void;
}) {
  const ref = React.useRef<HTMLDivElement>(null), [left, setLeft] = React.useState(0), [below, setBelow] = React.useState(false);
  const fit = (el: HTMLElement, page: HTMLElement) => Math.max(0, Math.min(at.x, page.clientWidth - el.offsetWidth));
  React.useLayoutEffect(() => { const el = ref.current, page = el?.offsetParent as HTMLElement | null; if (el && page) setLeft(fit(el, page)); }, [at.x, linking]);
  // Over the words, or under them when that hides nothing and over them would.
  React.useLayoutEffect(() => {
    const el = ref.current, page = el?.offsetParent as HTMLElement | null; if (!el || !page) return;
    const w = el.offsetWidth, h = el.offsetHeight, x = fit(el, page), room = page.parentElement!.getBoundingClientRect().bottom - page.getBoundingClientRect().top - at.bottom;
    setBelow(at.top < h + GAP || (room > h + GAP * 2 && covers(page, x, at.top - GAP - h, w, h) && !covers(page, x, at.bottom + GAP, w, h)));
  }, [at.x, at.top, at.bottom]);
  const ids = shownTools(useNotePrefs()), line = lineBefore(ids);
  return (
    <div ref={ref} className='absolute z-[7] w-max max-w-full' style={{ left, top: below ? at.bottom + GAP : at.top - GAP, transform: below ? undefined : 'translateY(-100%)' }} onPointerDown={(e) => e.stopPropagation()}>
      <div role='toolbar' aria-label='Format the selected words' className={`pd-pop-in ${BAR}`}>
        {linking ? <LinkField url={url} onLink={onLink} onBack={() => onLinking(false)} /> : <>
          {ids.map((id) => {
            const { name, keys, Icon, dress, shape: to } = TOOLS[id], on = dress ? isOn(dress) : shape === to;
            return <React.Fragment key={id}>{line === id && <BarLine />}<button type='button' aria-label={name} aria-pressed={on} title={keys ? os(`${name} (${keys})`) : name} data-tool={id} onMouseDown={(e) => e.preventDefault()}
              onClick={() => (dress === 'link' ? onLinking(true) : dress ? onDress(dress) : onShape(to!))} className={`${BAR_BUTTON} ${on ? 'bg-foreground/15 text-foreground' : 'text-muted-foreground hover:bg-foreground/10 hover:text-foreground'}`}><Icon className='size-4' /></button></React.Fragment>;
          })}
        </>}
      </div>
    </div>
  );
}
function LinkField({ url, onLink, onBack }: { url: string | null; onLink: (url: string | null) => void; onBack: () => void }) {
  const [v, setV] = React.useState(url || ''), [bad, setBad] = React.useState(false);
  const t = v.trim(), good = linkOf(t) || (/^mailto:\S+@\S+$/i.test(t) ? t : /^[^\s@/]+@[^\s@]+\.[a-z]{2,}$/i.test(t) ? `mailto:${t}` : /^[\w-]+(\.[\w-]+)+(?:[/?#]\S*)?$/.test(t) ? `https://${t}` : null);
  const go = () => { if (good) onLink(good); else if (!t && url) onLink(null); else setBad(true); };
  return (
    <span className='flex h-8 w-[340px] max-w-full items-center gap-1 pl-2.5'>
      <LinkIcon className='size-4 flex-none text-muted-foreground' />
      <input autoFocus type='text' spellCheck={false} aria-label='Link address' aria-invalid={bad || undefined} placeholder='Paste or type a link' value={v} onChange={(e) => { setV(e.target.value); setBad(false); }}
        onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Enter') { e.preventDefault(); go(); } else if (e.key === 'Escape') { e.preventDefault(); onBack(); } }} className='min-w-0 flex-1 px-1 text-sm' />
      {bad && <span role='alert' className='flex-none text-xs text-destructive'>Not a link yet</span>}
      {url && t === url && <>
        <Button variant='ghost' size='icon-sm' className='rounded-full' aria-label='Open the link' title='Open' onClick={() => api.openExternal(url)}><ExternalIcon /></Button>
        <Button variant='ghost' size='icon-sm' className='rounded-full' aria-label='Remove the link' title='Remove the link' onClick={() => onLink(null)}><UnlinkIcon /></Button>
      </>}
      {t !== (url || '') && <Button size='sm' className='h-7 rounded-full px-3' onClick={go}>Save</Button>}
    </span>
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
  return hit ? { before: hit.id, y: hit.r.top - top - 8 } : { before: null, y: (last ? last.r.bottom - top : 0) + 9 };
}
export function LandingLine({ y }: { y: number }) {
  return <div aria-hidden className='pointer-events-none absolute inset-x-[var(--pd-in)] z-[6] flex h-0.5 items-center rounded-full bg-[var(--heat-2)]' style={{ top: y }}><span className='-ml-2.5 flex size-5 flex-none items-center justify-center rounded-full bg-[var(--heat-1)] text-white'><AddIcon className='size-3' /></span></div>;
}
