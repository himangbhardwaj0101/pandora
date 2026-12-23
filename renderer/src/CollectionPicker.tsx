// The collection picker on a save, the way Linear does labels: one search box
// ("Change or add collections…", shortcut L), the save's own collections
// ticked at the top, every other collection below, typing a new name offers
// to create it, and the row under the pointer (or the keyboard) shows a small
// card beside the list with how many saves that collection holds.
//
// Used by the details panel and the collection chip on a card, so a save's
// collections are changed the same way everywhere.
import * as React from 'react';
import { collArt, infoOf, UNSORTED } from './api';
import { AddIcon, CheckIcon, FolderIcon, StackIcon } from './icons';
import { keysNow, said } from './keymap';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Kbd } from '@/components/ui/kbd';

export function CollDot({ name, className = '' }: { name: string; className?: string }) {
  return <span aria-hidden className={`size-2.5 flex-none rounded-full ${className}`} style={{ background: collArt(name) }} />;
}

// A collection's mark where there is room for one: its colour with a folder on it.
export function CollTile({ name, className = '' }: { name: string; className?: string }) {
  return <span aria-hidden className={`flex size-4 flex-none items-center justify-center rounded-[5px] text-black/55 ${className}`} style={{ background: collArt(name) }}><FolderIcon className='size-2.5' /></span>;
}

type Row = { kind: 'coll'; name: string; on: boolean } | { kind: 'create'; name: string };

export function CollectionPicker({ open, onOpenChange, trigger, applied, collections, count, onToggle, onCreate, align = 'start', side = 'bottom', label = 'Change or add collections', list, bare = false }: {
  open: boolean; onOpenChange: (v: boolean) => void;
  /** the element that opens the picker (rendered by the popover trigger) */
  trigger: React.ReactElement;
  applied: string[]; collections: string[];
  count: (name: string) => number;
  onToggle: (name: string, on: boolean) => void;
  onCreate: (name: string) => Promise<void> | void;
  align?: 'start' | 'center' | 'end'; side?: 'top' | 'bottom';
  /** what the box asks for, and the heading over the list, where it isn't about one save */
  label?: string; list?: string;
  /** in the Shelf: no card beside the list and no L */
  bare?: boolean;
}) {
  const [q, setQ] = React.useState('');
  const [active, setActive] = React.useState(0);
  const [card, setCard] = React.useState<{ top: number; left: boolean } | null>(null);
  const listRef = React.useRef<HTMLDivElement>(null);
  const popRef = React.useRef<HTMLDivElement>(null);
  const id = React.useId();
  // The order is fixed while the picker is open, so ticking a row doesn't make it jump to the top under the pointer.
  const [frozen, setFrozen] = React.useState<string[]>(applied);
  React.useEffect(() => { if (open) { setQ(''); setActive(0); setFrozen(applied); } }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  const needle = q.trim().toLowerCase();
  const match = (c: string) => !needle || c.toLowerCase().includes(needle);
  const all = collections.filter((c) => c !== UNSORTED);
  const top = all.filter((c) => frozen.includes(c) && match(c));
  const rest = all.filter((c) => !frozen.includes(c) && match(c));
  const canCreate = !!needle && !all.some((c) => c.toLowerCase() === needle) && needle !== UNSORTED.toLowerCase();
  const rows: Row[] = [
    ...top.map((name) => ({ kind: 'coll' as const, name, on: applied.includes(name) })),
    ...rest.map((name) => ({ kind: 'coll' as const, name, on: applied.includes(name) })),
    ...(canCreate ? [{ kind: 'create' as const, name: q.trim() }] : []),
  ];
  const at = Math.min(active, Math.max(0, rows.length - 1));
  React.useEffect(() => { setActive(0); }, [needle]);

  const pick = async (r: Row | undefined) => {
    if (!r) return;
    if (r.kind === 'create') { await onCreate(r.name); setQ(''); return; }
    if (needle && r.on && r.name.toLowerCase() === needle) { setQ(''); return; } // typed in full and there already
    onToggle(r.name, !r.on);
  };

  // Keep the active row in view and place the side card next to it.
  React.useLayoutEffect(() => {
    if (!open) return;
    const list = listRef.current; const pop = popRef.current;
    const el = list?.querySelector<HTMLElement>(`[data-row="${at}"]`);
    if (!list || !pop || !el) { setCard(null); return; }
    el.scrollIntoView({ block: 'nearest' });
    const r = rows[at];
    if (!r || r.kind !== 'coll') { setCard(null); return; }
    const pr = pop.getBoundingClientRect();
    const er = el.getBoundingClientRect();
    setCard({ top: Math.max(0, er.top - pr.top - 4), left: pr.right + 8 + 248 > window.innerWidth - 8 });
  }, [open, at, rows.length, needle]); // eslint-disable-line react-hooks/exhaustive-deps

  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setActive((at + 1) % Math.max(1, rows.length)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((at - 1 + rows.length) % Math.max(1, rows.length)); }
    else if (e.key === 'Enter') { e.preventDefault(); pick(rows[at]); }
  };

  const row = (r: Row, k: number) => {
    const on = r.kind === 'coll' && r.on;
    const hot = k === at;
    return (
      <div key={`${r.kind}-${r.name}`} id={`${id}-${k}`} data-row={k} role='option' aria-selected={r.kind === 'coll' ? on : undefined}
        onPointerMove={() => { if (!hot) setActive(k); }} onMouseDown={(e) => e.preventDefault()} onClick={() => pick(r)}
        className={`flex h-9 cursor-default items-center gap-2.5 rounded-xl px-2.5 text-sm ${hot ? 'bg-foreground/10' : ''}`}>
        {r.kind === 'create' ? <>
          <AddIcon className='size-4 flex-none text-muted-foreground' />
          <span className='min-w-0 flex-1 truncate'>Create <span className='font-medium'>“{r.name}”</span></span>
        </> : <>
          <span aria-hidden className={`flex size-4 flex-none items-center justify-center rounded-[5px] transition-opacity ${on ? 'bg-primary text-primary-foreground' : `border border-input ${hot ? 'opacity-100' : 'opacity-0'}`}`}>
            {on && <CheckIcon className='size-3' />}
          </span>
          <CollDot name={r.name} />
          <span className='min-w-0 flex-1 truncate'>{r.name}{infoOf(r.name).parent && <span className='text-muted-foreground'> in {infoOf(r.name).parent}</span>}</span>
        </>}
      </div>
    );
  };

  const hovered = rows[at]?.kind === 'coll' ? rows[at].name : null;
  const n = hovered ? count(hovered) : 0;

  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <PopoverTrigger render={trigger} />
      <PopoverContent ref={popRef} aria-label='Collections' align={align} side={side} sideOffset={6} initialFocus={false}
        className='max-h-[min(440px,var(--available-height))] w-72 max-w-[calc(100vw-16px)] gap-0 overflow-visible rounded-2xl p-0'>
        <div className='flex flex-none items-center gap-2 border-b border-divider pl-3.5 pr-2.5'>
          <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={onKey}
            role='combobox' aria-expanded='true' aria-controls={`${id}-list`} aria-activedescendant={rows.length ? `${id}-${at}` : undefined}
            aria-label={label} placeholder={`${label}…`}
            className='h-11 min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground' />
          {!bare && keysNow().labels && <Kbd>{said(keysNow().labels)}</Kbd>}
        </div>
        <div ref={listRef} id={`${id}-list`} role='listbox' aria-multiselectable='true' aria-label='Collections' className='pd-thin flex min-h-0 flex-1 flex-col overflow-y-auto p-1'>
          {top.map((_, k) => row(rows[k], k))}
          {top.length > 0 && (rest.length > 0 || canCreate) && <div role='presentation' className='-mx-1 my-1 h-px flex-none bg-divider' />}
          {rest.length > 0 && <div className='px-2.5 pb-1 pt-1.5 text-xs text-muted-foreground'>{top.length ? 'Other collections' : list || 'Collections'}</div>}
          {rest.map((_, k) => row(rows[top.length + k], top.length + k))}
          {canCreate && row(rows[rows.length - 1], rows.length - 1)}
          {rows.length === 0 && <div className='px-2.5 py-2 text-sm text-muted-foreground'>No collections yet. Type a name to make one.</div>}
        </div>
        {hovered && card && !bare && (
          <div aria-hidden className={`pointer-events-none absolute w-60 rounded-2xl border border-foreground/10 bg-popover p-3 text-sm shadow-lg ring-1 ring-black/50 ${card.left ? 'right-[calc(100%+8px)]' : 'left-[calc(100%+8px)]'}`} style={{ top: card.top }}>
            <div className='flex min-w-0 items-center gap-2.5'><CollDot name={hovered} /><span className='min-w-0 truncate font-medium'>{hovered}</span></div>
            <div className='-mx-3 my-2.5 h-px bg-divider' />
            <div className='flex items-center gap-2 text-muted-foreground'><StackIcon className='size-4' /><span>{n === 0 ? 'No saves yet' : n === 1 ? '1 save' : `${n} saves`}</span></div>
          </div>
        )}
      </PopoverContent>
    </Popover>
  );
}
