// What a note's words are: plain text, one link, colour codes, or a list. Pandora picks from the words
// (detectKind) and the person can change it (item.noteKind). Each kind has its own way of opening:
// colours show HEX / RGB / HSL / OKLCH rows to copy, a link gets an Open button, a list gets ticks,
// progress and drag to reorder. A list is stored as plain "- [ ] text" lines, so the note stays plain text.
import * as React from 'react';
import { Reorder, useDragControls } from 'motion/react';
import { Button } from '@/components/ui/button';
import { api } from './api';
import { AddIcon, CheckIcon, CopyIcon, ExternalIcon, LinkIcon, PaletteIcon, PadlockIcon, TextInIcon } from './icons';
import { findSecrets } from './secrets';

export type NoteKind = 'plain' | 'link' | 'colour' | 'list';
export const KIND_LABEL: Record<NoteKind, string> = { plain: 'Plain text', link: 'Link', colour: 'Colour', list: 'List' };

// ---------- colour ----------
type Rgba = [number, number, number, number];
const clamp = (n: number, a = 0, b = 255) => Math.min(b, Math.max(a, n));
function parseOne(raw: string): Rgba | null {
  const s = raw.trim();
  let m = /^#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.exec(s);
  if (m) {
    let h = m[1]; if (h.length <= 4) h = h.split('').map((c) => c + c).join('');
    return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16), h.length === 8 ? parseInt(h.slice(6, 8), 16) / 255 : 1];
  }
  m = /^rgba?\(\s*(\d{1,3})[\s,]+(\d{1,3})[\s,]+(\d{1,3})(?:[\s,/]+([\d.]+%?))?\s*\)$/i.exec(s);
  if (m) return [clamp(+m[1]), clamp(+m[2]), clamp(+m[3]), m[4] ? (m[4].endsWith('%') ? parseFloat(m[4]) / 100 : +m[4]) : 1];
  m = /^hsla?\(\s*([\d.]+)(?:deg)?[\s,]+([\d.]+)%[\s,]+([\d.]+)%(?:[\s,/]+([\d.]+%?))?\s*\)$/i.exec(s);
  if (m) {
    const h = ((+m[1] % 360) + 360) % 360, sat = clamp(+m[2], 0, 100) / 100, l = clamp(+m[3], 0, 100) / 100;
    const k = (n: number) => (n + h / 30) % 12, a = sat * Math.min(l, 1 - l);
    const f = (n: number) => Math.round(255 * (l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)))));
    return [f(0), f(8), f(4), m[4] ? (m[4].endsWith('%') ? parseFloat(m[4]) / 100 : +m[4]) : 1];
  }
  m = /^(\d{1,3})\s+(\d{1,3})\s+(\d{1,3})$/.exec(s);
  if (m && +m[1] < 256 && +m[2] < 256 && +m[3] < 256) return [+m[1], +m[2], +m[3], 1];
  return null;
}
/** Every colour code in a note, if the note is nothing but colour codes (one per line, or separated by commas / spaces). */
export function colourCodes(text: string): Rgba[] | null {
  const t = text.trim();
  if (!t || t.length > 400) return null;
  const parts: string[] = [];
  for (const line of t.split(/\n+/)) {
    const l = line.trim();
    if (!l) continue;
    if (parseOne(l)) { parts.push(l); continue; }
    const toks = l.match(/#[0-9a-f]{3,8}\b|(?:rgba?|hsla?)\([^)]*\)/gi);
    if (!toks) return null;
    if (l.replace(/#[0-9a-f]{3,8}\b|(?:rgba?|hsla?)\([^)]*\)|[\s,;]+/gi, '')) return null;
    parts.push(...toks);
  }
  const out = parts.map(parseOne);
  return out.length && out.every(Boolean) ? (out as Rgba[]) : null;
}
const hex2 = (n: number) => Math.round(n).toString(16).padStart(2, '0').toUpperCase();
export function colourRows([r, g, b, a]: Rgba): [string, string][] {
  const alpha = a < 1 ? ` / ${+a.toFixed(2)}` : '';
  // HSL
  const R = r / 255, G = g / 255, B = b / 255, mx = Math.max(R, G, B), mn = Math.min(R, G, B), d = mx - mn, l = (mx + mn) / 2;
  const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
  let h = 0;
  if (d) h = mx === R ? ((G - B) / d) % 6 : mx === G ? (B - R) / d + 2 : (R - G) / d + 4;
  h = Math.round(((h * 60) + 360) % 360);
  // OKLCH
  const lin = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  const lr = lin(R), lg = lin(G), lb = lin(B);
  const l_ = Math.cbrt(0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb);
  const m_ = Math.cbrt(0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb);
  const s_ = Math.cbrt(0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb);
  const L = 0.2104542553 * l_ + 0.793617785 * m_ - 0.0040720468 * s_;
  const A = 1.9779984951 * l_ - 2.428592205 * m_ + 0.4505937099 * s_;
  const Bk = 0.0259040371 * l_ + 0.7827717662 * m_ - 0.808675766 * s_;
  const C = Math.hypot(A, Bk), H = C < 0.0004 ? 0 : ((Math.atan2(Bk, A) * 180) / Math.PI + 360) % 360;
  return [
    ['HEX', `#${hex2(r)}${hex2(g)}${hex2(b)}${a < 1 ? hex2(a * 255) : ''}`],
    ['RGB', `${Math.round(r)} ${Math.round(g)} ${Math.round(b)}${alpha}`],
    ['HSL', `${h}° ${Math.round(s * 100)}% ${Math.round(l * 100)}%${alpha}`],
    ['OKLCH', `${L.toFixed(2)} ${C.toFixed(2)} ${Math.round(H)}${alpha}`],
  ];
}

// ---------- link ----------
const URL_RE = /^(?:https?:\/\/|www\.)[^\s]+$/i;
export const linkOf = (text: string): string | null => { const t = text.trim(); return t && !/\s/.test(t) && URL_RE.test(t) ? (/^www\./i.test(t) ? `https://${t}` : t) : null; };

// ---------- list ----------
const ITEM_RE = /^\s*(?:[-*•]\s+(?:\[[ xX]\]\s*)?|\[[ xX]\]\s+|\d+[.)]\s+)/;
export type ListItem = { id: number; done: boolean; text: string };
export function parseList(text: string): { title: string; items: ListItem[] } | null {
  const lines = text.split('\n').filter((l) => l.trim());
  if (lines.length < 2) return null;
  const hasTitle = !ITEM_RE.test(lines[0]);
  const rest = hasTitle ? lines.slice(1) : lines;
  const marked = rest.filter((l) => ITEM_RE.test(l)).length;
  if (rest.length < 2 || marked < Math.ceil(rest.length * 0.6)) return null;
  return {
    title: hasTitle ? lines[0].trim() : '',
    items: rest.map((l, i) => ({ id: i, done: /^\s*(?:[-*•]\s+)?\[[xX]\]/.test(l), text: l.replace(ITEM_RE, '').trim() })),
  };
}
export const listText = (title: string, items: ListItem[]) => [title, ...items.map((i) => `- [${i.done ? 'x' : ' '}] ${i.text}`)].filter((l, k) => k > 0 || l).join('\n');

export function detectKind(text: string): NoteKind {
  if (linkOf(text)) return 'link';
  if (colourCodes(text)) return 'colour';
  if (parseList(text)) return 'list';
  return 'plain';
}

const KIND_ICON = { plain: TextInIcon, link: LinkIcon, colour: PaletteIcon, list: CheckIcon } as const;

/** The row of kinds under the note's header: Pandora's pick is marked; choosing another one is remembered. */
export function KindPicker({ value, auto, onPick }: { value: NoteKind; auto: NoteKind; onPick: (k: NoteKind) => void }) {
  return (
    <div className='flex flex-wrap items-center gap-2 px-4'>
      <span className='text-xs text-muted-foreground'>Kind</span>
      <div role='radiogroup' aria-label='Kind of note' className='flex items-center gap-0.5 rounded-full bg-muted/60 p-0.5'>
        {(['plain', 'link', 'colour', 'list'] as NoteKind[]).map((k) => {
          const Icon = KIND_ICON[k];
          return (
            <button key={k} type='button' role='radio' aria-checked={value === k} onClick={() => onPick(k)}
              className={`inline-flex h-7 items-center gap-1.5 rounded-full px-3 text-[13px] outline-none transition-colors focus-visible:ring-3 focus-visible:ring-ring/50 ${value === k ? 'bg-secondary text-foreground' : 'text-muted-foreground hover:text-foreground'}`}>
              <Icon className='size-3.5' />{KIND_LABEL[k]}
            </button>
          );
        })}
      </div>
      <span className='text-xs text-muted-foreground'>{value === auto ? 'Pandora picked this from the words.' : 'Your choice.'}</span>
    </div>
  );
}

function useCopied() {
  const [k, setK] = React.useState<string | null>(null);
  const t = React.useRef<number | undefined>(undefined);
  const copy = (key: string, text: string) => { navigator.clipboard?.writeText(text).catch(() => {}); setK(key); window.clearTimeout(t.current); t.current = window.setTimeout(() => setK(null), 1400); };
  return [k, copy] as const;
}

export function ColourBody({ text }: { text: string }) {
  const codes = colourCodes(text) || [];
  const [i, setI] = React.useState(0);
  const [copied, copy] = useCopied();
  const c = codes[Math.min(i, codes.length - 1)];
  if (!c) return null;
  const rows = colourRows(c);
  const css = `rgb(${c[0]} ${c[1]} ${c[2]} / ${c[3]})`;
  const light = (0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2]) > 160;
  return (
    <div className='flex flex-col gap-3 p-4'>
      <div className='relative flex h-[220px] items-end rounded-2xl ring-1 ring-foreground/10' style={{ background: css }}>
        <span className={`m-4 font-mono text-2xl font-medium ${light ? 'text-black' : 'text-white'}`}>{rows[0][1]}</span>
      </div>
      {codes.length > 1 && (
        <div className='flex flex-wrap gap-2' role='group' aria-label='Colours in this note'>
          {codes.map((cc, k) => <button key={k} type='button' aria-label={`Colour ${k + 1}`} aria-pressed={k === i} onClick={() => setI(k)} className={`size-8 rounded-lg ring-1 ring-foreground/15 outline-none focus-visible:ring-3 focus-visible:ring-ring/50 ${k === i ? 'ring-2 ring-foreground' : ''}`} style={{ background: `rgb(${cc[0]} ${cc[1]} ${cc[2]} / ${cc[3]})` }} />)}
        </div>
      )}
      <div className='flex flex-col rounded-2xl bg-foreground/[0.035] p-1.5'>
        {rows.map(([name, value]) => (
          <button key={name} type='button' onClick={() => copy(name, value)} aria-label={`Copy ${name} ${value}`}
            className='flex h-11 items-center gap-2.5 rounded-xl px-2.5 text-left outline-none transition-colors hover:bg-foreground/5 focus-visible:ring-3 focus-visible:ring-ring/50'>
            <span className='w-14 flex-none text-xs text-muted-foreground'>{name}</span>
            <span className='min-w-0 flex-1 truncate font-mono text-sm'>{value}</span>
            {copied === name ? <span className='flex items-center gap-1 text-xs text-success'><CheckIcon className='size-3.5' />Copied</span> : <CopyIcon className='size-4 text-muted-foreground' />}
          </button>
        ))}
      </div>
    </div>
  );
}

export function LinkBody({ text, title }: { text: string; title: string }) {
  const url = linkOf(text) || '';
  const [copied, copy] = useCopied();
  let host = '';
  try { host = new URL(url).hostname.replace(/^www\./, ''); } catch { /* not a full link */ }
  return (
    <div className='flex flex-col gap-3 p-6'>
      <span className='font-heading text-xl font-semibold leading-7 [overflow-wrap:anywhere]'>{title && title !== url ? title : host || 'Link'}</span>
      <span className='font-mono text-sm text-muted-foreground [overflow-wrap:anywhere]'>{url}</span>
      <div className='mt-2 flex flex-wrap gap-2'>
        <Button className='rounded-full' onClick={() => api.openExternal(url)}>Open link<ExternalIcon data-icon='inline-end' /></Button>
        <Button variant='secondary' className='rounded-full' onClick={() => copy('url', url)}>{copied === 'url' ? <><CheckIcon data-icon='inline-start' />Copied</> : <><CopyIcon data-icon='inline-start' />Copy</>}</Button>
      </div>
    </div>
  );
}

function Row({ item, onTick, onText, onRemove, onDrop }: { item: ListItem; onTick: () => void; onText: (t: string) => void; onRemove: () => void; onDrop: () => void }) {
  const controls = useDragControls();
  const [draft, setDraft] = React.useState(item.text);
  React.useEffect(() => setDraft(item.text), [item.text]);
  return (
    <Reorder.Item value={item} dragListener={false} dragControls={controls} onDragEnd={onDrop} whileDrag={{ scale: 1.02, rotate: -1, boxShadow: '0 16px 32px rgb(0 0 0 / .5)', zIndex: 2 }}
      className='group/li relative flex h-[42px] list-none items-center gap-2.5 rounded-xl bg-transparent px-2.5'>
      <span aria-hidden onPointerDown={(e) => controls.start(e)} title='Drag to reorder' className='flex size-5 flex-none cursor-grab touch-none items-center justify-center text-muted-foreground active:cursor-grabbing'>
        <svg width='14' height='14' viewBox='0 0 24 24' fill='currentColor'><circle cx='9' cy='6' r='1.4' /><circle cx='9' cy='12' r='1.4' /><circle cx='9' cy='18' r='1.4' /><circle cx='15' cy='6' r='1.4' /><circle cx='15' cy='12' r='1.4' /><circle cx='15' cy='18' r='1.4' /></svg>
      </span>
      <button type='button' role='checkbox' aria-checked={item.done} aria-label={`${item.text}, ${item.done ? 'done' : 'not done'}`} onClick={onTick}
        className={`flex size-[18px] flex-none items-center justify-center rounded-md border-[1.5px] outline-none transition-colors focus-visible:ring-3 focus-visible:ring-ring/50 ${item.done ? 'border-primary bg-primary text-primary-foreground' : 'border-foreground/30'}`}>
        {item.done && <CheckIcon className='size-3' />}
      </button>
      <input value={draft} aria-label='Item' onChange={(e) => setDraft(e.target.value)} onBlur={() => draft.trim() ? draft !== item.text && onText(draft.trim()) : onRemove()}
        onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }}
        className={`min-w-0 flex-1 bg-transparent text-[15px] outline-none ${item.done ? 'text-muted-foreground line-through' : ''}`} />
    </Reorder.Item>
  );
}

export function ListBody({ text, onChange }: { text: string; onChange: (t: string) => void }) {
  // chosen as a list by hand: every line is an item even without markers
  const parsed = React.useMemo(() => parseList(text) || { title: '', items: text.split('\n').filter((l) => l.trim()).map((l, i) => ({ id: i, done: false, text: l.replace(ITEM_RE, '').trim() })) }, [text]);
  const [items, setItems] = React.useState<ListItem[]>(parsed.items);
  const [add, setAdd] = React.useState('');
  const title = parsed.title;
  const itemsRef = React.useRef(items); itemsRef.current = items;
  // follow the saved text when it changes from outside (another save opened, an undo)
  React.useEffect(() => { if (listText(title, itemsRef.current) !== listText(title, parsed.items)) setItems(parsed.items); }, [text]); // eslint-disable-line react-hooks/exhaustive-deps
  const save = (next: ListItem[]) => { setItems(next); onChange(listText(title, next)); };
  const done = items.filter((i) => i.done).length;
  const nextId = () => Math.max(-1, ...items.map((i) => i.id)) + 1;
  return (
    <div className='flex flex-col gap-3 p-4'>
      <div className='flex items-baseline gap-2 px-1'>
        {title && <span className='font-heading text-lg font-semibold'>{title}</span>}
        <span className='text-sm text-muted-foreground'>{done} of {items.length} done</span>
      </div>
      <div role='progressbar' aria-label='Progress' aria-valuemin={0} aria-valuemax={items.length} aria-valuenow={done} className='h-1 rounded-full bg-secondary'>
        <div className='h-1 rounded-full bg-highlight transition-[width] duration-300' style={{ width: `${items.length ? (done / items.length) * 100 : 0}%` }} />
      </div>
      <Reorder.Group axis='y' values={items} onReorder={setItems} className='m-0 flex flex-col gap-0.5 p-0'>
        {items.map((it) => (
          <Row key={it.id} item={it}
            onTick={() => save(items.map((x) => (x.id === it.id ? { ...x, done: !x.done } : x)))}
            onText={(t) => save(items.map((x) => (x.id === it.id ? { ...x, text: t } : x)))}
            onRemove={() => save(items.filter((x) => x.id !== it.id))}
            onDrop={() => onChange(listText(title, itemsRef.current))} />
        ))}
      </Reorder.Group>
      <form className='flex h-[42px] items-center gap-2.5 rounded-xl px-2.5 text-muted-foreground' onSubmit={(e) => { e.preventDefault(); if (add.trim()) { save([...items, { id: nextId(), done: false, text: add.trim() }]); setAdd(''); } }}>
        <AddIcon className='size-4' />
        <input value={add} onChange={(e) => setAdd(e.target.value)} placeholder='Add an item' aria-label='Add an item' className='min-w-0 flex-1 bg-transparent text-[15px] text-foreground outline-none placeholder:text-muted-foreground' />
      </form>
    </div>
  );
}

/** A masked note: its words, with only each secret swapped for a "Hidden · N characters" chip. */
export function MaskedBody({ title, text }: { title: string; text: string }) {
  const parts: React.ReactNode[] = [];
  let at = 0;
  findSecrets(text).forEach((s, k) => {
    if (s.start > at) parts.push(text.slice(at, s.start));
    parts.push(
      <span key={k} className='mx-0.5 inline-flex h-7 items-center gap-1.5 rounded-lg border border-dashed border-foreground/15 bg-foreground/[0.06] px-2.5 align-middle text-xs text-muted-foreground'>
        <PadlockIcon className='size-3' />Hidden · {s.end - s.start} characters
      </span>,
    );
    at = s.end;
  });
  if (at < text.length) parts.push(text.slice(at));
  return (
    <div className='flex flex-col gap-3 p-6'>
      {title && <span className='font-heading text-xl font-semibold leading-7 [overflow-wrap:anywhere]'>{title}</span>}
      <div className='whitespace-pre-wrap text-[15px] leading-7 text-foreground/85 [overflow-wrap:anywhere]'>{parts}</div>
    </div>
  );
}

