// Everything that puts tags on saves: the field in a save's Details, and the list that opens for one save or several
// (the bar for selected saves, a card's menu, and the message after a save). See tags.ts for what a tag is.
import * as React from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { announce } from './announce';
import { api, errText, type Item, type Library } from './api';
import { AddIcon, CheckIcon, CloseIcon, FolderIcon, MinusIcon, TagIcon } from './icons';
import type { Toast } from './pieces';
import { Roll } from './tag';
import { cleanTag, SAVE_TAGS, showTag, TAG_LEN, tagList, tagsFromCollections } from './tags';
import { Popover, PopoverContent } from '@/components/ui/popover';

const saves = (n: number) => `${n} ${n === 1 ? 'save' : 'saves'}`;
/** The look of a tag, in the theme's own colour. */
export const TAG_TINT = 'bg-[color-mix(in_oklch,var(--sidebar-primary)_17%,transparent)] text-highlight';
const TAG_HOVER = 'hover:bg-[color-mix(in_oklch,var(--sidebar-primary)_27%,transparent)]';

/** A tag you can press to see what has it. `n` is how many do; `on` is the one being shown. */
export function TagButton({ tag, n, on = false, onClick, className = '' }: { tag: string; n?: number; on?: boolean; onClick: (e: React.MouseEvent) => void; className?: string }) {
  return (
    <button type='button' aria-pressed={on} onClick={onClick} title={n === undefined ? tag : `${tag}: ${saves(n)}`}
      className={`flex h-6.5 min-w-0 max-w-full items-center gap-1.5 rounded-full px-2.5 text-xs outline-none transition-colors focus-visible:ring-3 focus-visible:ring-ring/50 ${on ? 'bg-primary font-medium text-primary-foreground' : `${TAG_TINT} ${TAG_HOVER}`} ${className}`}>
      <span className='pd-tag-text'>{tag}</span>{n !== undefined && <Roll n={n} className={`text-[11px] ${on ? 'opacity-70' : 'text-muted-foreground'}`} />}
    </button>
  );
}

// ---------------- in Details ----------------
export function TagField({ it, lib, all, showToast }: { it: Item; lib: Library; all: Item[]; showToast: (t: Toast) => void }) {
  const still = useReducedMotion();
  const [text, setText] = React.useState('');
  const [here, setHere] = React.useState(false);
  const input = React.useRef<HTMLInputElement>(null), box = React.useRef<HTMLDivElement>(null);
  const own = it.tags || [], given = tagsFromCollections(it), { list } = tagList(all, lib.collections);
  const full = own.length >= SAVE_TAGS, find = cleanTag(text);
  const others = list.filter((t) => !own.includes(t) && !given.some((g) => g.tag === t));
  const hints = [...others.filter((t) => t.startsWith(find)), ...others.filter((t) => find && !t.startsWith(find) && t.includes(find))].filter((t) => t !== find).slice(0, 8);
  // The rest of an earlier tag, faint behind what is typed. Tab or the right arrow takes it.
  const rest = find && text === text.trimStart() && !text.startsWith('#') && hints[0]?.startsWith(text.toLowerCase()) ? hints[0].slice(text.length) : '';
  const change = (c: { add?: string[]; remove?: string[] }) => api.tagItems([it.id], c).catch((e) => showToast({ kind: 'bad', text: 'Couldn’t change the tags', sub: errText(e) }));
  const add = (raw: string) => {
    const tags = raw.split(',').map(cleanTag).filter(Boolean); setText('');
    if (tags.length) { void change({ add: tags }); announce(`Added ${tags.join(', ')}`); }
  };
  const remove = (tag: string) => { void change({ remove: [tag] }); announce(`Removed ${tag}`); input.current?.focus({ preventScroll: true }); };
  const out = still ? { opacity: 0, transition: { duration: 0 } } : { width: 0, marginRight: -6, opacity: 0, scale: 0.85, transition: { duration: 0.24, ease: [0.4, 0, 0.2, 1] as const } };
  return (
    <div ref={box} className='flex flex-col gap-2' onFocus={() => setHere(true)} onBlur={(e) => { if (!box.current?.contains(e.relatedTarget)) { setHere(false); if (text.trim()) add(text); } }}>
      <label htmlFor='save-tags' className='text-xs text-muted-foreground'>Tags</label>
      <div className='flex flex-wrap items-center gap-1.5'>
        <AnimatePresence initial={false}>
          {own.map((t) => (
            <motion.span key={t} initial={still ? false : { opacity: 0, scale: 0.6 }} animate={{ opacity: 1, scale: 1, transition: { type: 'spring', bounce: 0.4, visualDuration: 0.25 } }} exit={out}
              className={`flex h-7 min-w-0 max-w-full items-center overflow-hidden rounded-full text-[13px] ${TAG_TINT}`}>
              <button type='button' title={`Show everything tagged ${t}`} onClick={() => showTag(t)} className='flex h-full min-w-0 items-center rounded-l-full pl-3 pr-1 outline-none transition-colors hover:text-foreground focus-visible:ring-3 focus-visible:ring-inset focus-visible:ring-ring/50'><span className='pd-tag-text'>{t}</span></button>
              <button type='button' aria-label={`Remove tag ${t}`} title='Remove' onMouseDown={(e) => e.preventDefault()} onClick={() => remove(t)} className='flex h-full w-6 flex-none items-center justify-center rounded-r-full pr-1 opacity-70 outline-none transition-opacity hover:text-foreground hover:opacity-100 focus-visible:opacity-100 focus-visible:ring-3 focus-visible:ring-inset focus-visible:ring-ring/50'><CloseIcon className='size-3' /></button>
            </motion.span>
          ))}
        </AnimatePresence>
        {given.map(({ tag, from }) => (
          <button key={`from-${tag}`} type='button' title={`From the collection ${from}`} aria-label={`${tag}, from the collection ${from}`} onClick={() => showTag(tag)}
            className='flex h-7 min-w-0 max-w-full items-center gap-1.5 rounded-full border border-foreground/12 pl-2.5 pr-3 text-[13px] text-muted-foreground outline-none transition-colors hover:bg-foreground/8 hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50'>
            <FolderIcon className='size-3 flex-none' /><span className='pd-tag-text'>{tag}</span>
          </button>
        ))}
        {!full && (
          <span className='relative flex h-7 min-w-24 max-w-full items-center rounded-full border border-dashed border-input pl-2.5 pr-3 text-[13px] transition-[border-color,box-shadow] focus-within:border-solid focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/50'>
            <AddIcon className='mr-1.5 size-3 flex-none text-muted-foreground' />
            <span className='relative flex min-w-0 items-center'>
              {rest && <span aria-hidden className='pointer-events-none absolute inset-y-0 left-0 flex items-center whitespace-pre text-muted-foreground/60'><span className='invisible'>{text}</span>{rest}</span>}
              <input ref={input} id='save-tags' value={text} maxLength={TAG_LEN * 4} autoComplete='off' spellCheck={false} placeholder='Add a tag'
                aria-describedby='save-tags-how' onChange={(e) => (e.target.value.includes(',') ? add(e.target.value) : setText(e.target.value))}
                onKeyDown={(e) => {
                  const end = e.currentTarget.selectionStart === text.length;
                  if (e.key === 'Enter') { e.preventDefault(); add(text); }
                  else if (rest && ((e.key === 'Tab' && !e.shiftKey) || (e.key === 'ArrowRight' && end))) { e.preventDefault(); add(text + rest); }
                  else if (e.key === 'Escape' && text) { e.stopPropagation(); setText(''); }
                  else if (e.key === 'Backspace' && !text && own.length) remove(own[own.length - 1]);
                }}
                style={{ width: text ? undefined : 62, minWidth: rest ? `${text.length + rest.length}ch` : 62 }}
                className='relative h-6 max-w-full bg-transparent outline-none [field-sizing:content] placeholder:text-muted-foreground' />
            </span>
          </span>
        )}
      </div>
      <span id='save-tags-how' className='sr-only'>Type a tag and press Enter. Tab finishes one you already use.</span>
      <div className={`pd-collapse ${here && hints.length && !full ? '' : 'pd-closed'}`} inert={!(here && hints.length && !full)}>
        <div role='group' aria-label='Tags you already use' className='flex flex-wrap gap-1.5 p-px'>
          {hints.map((t) => (
            <button key={t} type='button' onMouseDown={(e) => e.preventDefault()} onClick={() => { add(t); input.current?.focus({ preventScroll: true }); }}
              className='flex h-6 min-w-0 max-w-full items-center gap-1 rounded-full bg-foreground/8 pl-2 pr-2.5 text-xs text-muted-foreground outline-none transition-colors hover:bg-foreground/12 hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50'>
              <AddIcon className='size-3 flex-none' /><span className='pd-tag-text'>{t}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

// ---------------- one save or several ----------------
type Ask = { ids: string[]; at: DOMRect; side: 'top' | 'bottom' };
let asker: ((a: Ask) => void) | null = null;
/** Opens the list of tags for these saves, beside `at`. */
export const askTags = (ids: string[], at: DOMRect, side: 'top' | 'bottom' = 'bottom') => { if (ids.length) asker?.({ ids, at, side }); };

export function TagAsk({ lib, all, showToast, onOpen }: { lib: Library; all: Item[]; showToast: (t: Toast) => void; /** while it's open, what it belongs to stays */ onOpen?: (on: boolean) => void }) {
  const [ask, setAsk] = React.useState<Ask | null>(null);
  const [open, setOpen] = React.useState(false);
  const [q, setQ] = React.useState('');
  const [active, setActive] = React.useState(0);
  const [frozen, setFrozen] = React.useState<string[]>([]);
  const was = React.useRef<Record<string, string[]>>({});
  const listRef = React.useRef<HTMLDivElement>(null);
  const uid = React.useId();
  const its = React.useMemo(() => { if (!ask) return []; const want = new Set(ask.ids); return all.filter((i) => want.has(i.id)); }, [ask, all]);
  const { list, n } = tagList(all, lib.collections);
  const has = React.useMemo(() => { const m = new Map<string, number>(); for (const i of its) for (const t of i.tags || []) m.set(t, (m.get(t) || 0) + 1); return m; }, [its]);
  const now = React.useRef({ all }); now.current = { all };
  React.useEffect(() => {
    const f = (a: Ask) => {
      const want = new Set(a.ids), on = new Set(now.current.all.filter((i) => want.has(i.id)).flatMap((i) => i.tags || []));
      was.current = {}; setAsk(a); setQ(''); setActive(0); setFrozen([...on]); setOpen(true); onOpen?.(true);
    };
    asker = f; return () => { if (asker === f) asker = null; };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const close = () => {
    setOpen(false); onOpen?.(false);
    const old = was.current, ids = Object.keys(old); was.current = {};
    if (ask && ask.ids.length > 1 && ids.length) showToast({ kind: 'ok', text: `Changed the tags on ${saves(ids.length)}`, action: 'Undo', act: () => { void api.tagItems(ids, { set: old }); } });
  };
  const find = cleanTag(q), match = (t: string) => !find || t.includes(find);
  const top = frozen.filter(match), rest = list.filter((t) => !frozen.includes(t) && match(t)).slice(0, 60);
  const fresh = !!find && !list.includes(find) && !frozen.includes(find);
  const rows = [...top, ...rest, ...(fresh ? [find] : [])], at = Math.min(active, Math.max(0, rows.length - 1));
  const pick = async (t: string | undefined) => {
    if (!t || !ask) return;
    const on = its.length > 0 && has.get(t) === its.length;
    try {
      const r = await api.tagItems(ask.ids, on ? { remove: [t] } : { add: [t] });
      for (const [id, had] of Object.entries(r)) if (!(id in was.current)) was.current[id] = had;
      if (!list.includes(t)) setFrozen((f) => [t, ...f]);
      announce(`${on ? 'Removed' : 'Added'} ${t}`); setQ('');
    } catch (e) { showToast({ kind: 'bad', text: 'Couldn’t change the tags', sub: errText(e) }); }
  };
  React.useLayoutEffect(() => { listRef.current?.querySelector(`[data-row="${at}"]`)?.scrollIntoView({ block: 'nearest' }); }, [at, open]);
  const row = (t: string, k: number, make = false) => {
    const c = has.get(t) || 0, on = c > 0 && c === its.length, some = c > 0 && !on, hot = k === at;
    return (
      <div key={make ? 'make' : t} id={`${uid}-${k}`} data-row={k} role='option' aria-selected={make ? undefined : on} aria-label={make ? `Make the tag ${t}` : some ? `${t}, on ${c} of ${its.length}` : t}
        onPointerMove={() => { if (!hot) setActive(k); }} onMouseDown={(e) => e.preventDefault()} onClick={() => pick(t)}
        className={`flex h-9 flex-none cursor-default items-center gap-2.5 rounded-xl px-2.5 text-sm ${hot ? 'bg-foreground/10' : ''}`}>
        {make ? <><AddIcon className='size-4 flex-none text-muted-foreground' /><span className='min-w-0 flex-1 truncate'>Make <span className='font-medium'>“{t}”</span></span></> : <>
          <span aria-hidden className={`flex size-4 flex-none items-center justify-center rounded-[5px] transition-opacity ${on || some ? 'bg-primary text-primary-foreground' : `border border-input ${hot ? '' : 'opacity-0'}`}`}>{on ? <CheckIcon className='size-3' /> : some ? <MinusIcon className='size-3' /> : null}</span>
          <span className='min-w-0 flex-1 truncate'>{t}</span><span className='flex-none text-xs tabular-nums text-muted-foreground'>{n.get(t) || ''}</span></>}
      </div>
    );
  };
  return (
    <Popover open={open} onOpenChange={(o) => { if (!o) close(); }}>
      {ask && (
        <PopoverContent aria-label='Tags' align='start' side={ask.side} sideOffset={ask.side === 'top' ? 12 : 6} collisionPadding={8} anchor={{ getBoundingClientRect: () => ask.at }} initialFocus={false}
          className='max-h-[min(400px,var(--available-height))] w-64 max-w-[calc(100vw-16px)] gap-0 overflow-hidden rounded-2xl p-0'>
          <div className='flex flex-none items-center gap-2 border-b border-divider pl-3.5 pr-2.5'>
            <TagIcon className='size-4 flex-none text-muted-foreground' />
            <input autoFocus value={q} maxLength={TAG_LEN * 2} spellCheck={false} onChange={(e) => { setQ(e.target.value); setActive(0); }}
              onKeyDown={(e) => {
                if (e.key === 'ArrowDown') { e.preventDefault(); setActive((at + 1) % Math.max(1, rows.length)); }
                else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((at - 1 + rows.length) % Math.max(1, rows.length)); }
                else if (e.key === 'Enter' || (e.key === ',' && find)) { e.preventDefault(); pick(e.key === ',' ? find : rows.includes(find) && at === 0 ? find : rows[at]); }
              }}
              role='combobox' aria-expanded='true' aria-controls={`${uid}-list`} aria-activedescendant={rows.length ? `${uid}-${at}` : undefined}
              aria-label={its.length > 1 ? `Tag ${its.length} saves` : 'Tag this save'} placeholder={its.length > 1 ? `Tag ${its.length} saves…` : 'Find or make a tag…'}
              className='h-11 min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground' />
          </div>
          <div ref={listRef} id={`${uid}-list`} role='listbox' aria-multiselectable='true' aria-label='Tags' className='pd-thin flex min-h-0 flex-1 flex-col overflow-y-auto p-1'>
            {top.map((t, k) => row(t, k))}
            {top.length > 0 && (rest.length > 0 || fresh) && <div role='presentation' className='-mx-1 my-1 h-px flex-none bg-divider' />}
            {rest.map((t, k) => row(t, top.length + k))}
            {fresh && row(find, rows.length - 1, true)}
            {rows.length === 0 && <div className='px-2.5 py-2 text-sm text-muted-foreground'>No tags yet. Type a word to make one.</div>}
          </div>
        </PopoverContent>
      )}
    </Popover>
  );
}

// ---------------- in the sidebar ----------------
const FEW = 12;
export function TagCloud({ list, n, on, onTag }: { list: string[]; n: Map<string, number>; on: string[]; onTag: (t: string, more: boolean) => void }) {
  const [every, setEvery] = React.useState(false);
  const few = list.slice(0, FEW), shown = every ? list : [...few, ...on.filter((t) => list.includes(t) && !few.includes(t))];
  return (
    <div className='flex flex-wrap gap-1.5 px-2 pt-1.5'>
      {shown.map((t) => <TagButton key={t} tag={t} n={n.get(t) || 0} on={on.includes(t)} onClick={(e) => onTag(t, e.ctrlKey || e.metaKey)} />)}
      {list.length > FEW + 1 && (
        <button type='button' aria-expanded={every} onClick={() => setEvery(!every)} className='h-6.5 rounded-full px-2.5 text-xs text-muted-foreground outline-none transition-colors hover:bg-foreground/8 hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50'>{every ? 'Show fewer' : `All ${list.length}`}</button>
      )}
    </div>
  );
}
