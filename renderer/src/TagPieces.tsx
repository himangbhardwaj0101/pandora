// Everything that puts tags on saves: the field in a save's Details, and the list that opens for one save or several
// (the bar for selected saves, a card's menu, and the message after a save). See tags.ts for what a tag is.
import * as React from 'react';
import { announce } from './announce';
import { api, errText, labelOf, tagDot, type Item, type Library } from './api';
import { FolderIcon } from './icons';
import { keysNow, said, tip } from './keymap';
import { PickMenu, PickPill, PickPlus, type PickWords } from './PickMenu';
import type { Toast } from './pieces';
import { Roll } from './tag';
import { cleanTag, SAVE_TAGS, showTag, tagList, tagsFromCollections } from './tags';

const NONE: string[] = [];
const saves = (n: number) => `${n} ${n === 1 ? 'save' : 'saves'}`;
/** The look of a tag, in the theme's own colour. */
export const TAG_TINT = 'bg-[color-mix(in_oklch,var(--sidebar-primary)_17%,transparent)] text-[color-mix(in_oklab,var(--highlight),var(--foreground)_28%)] dark:text-highlight';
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

const WORDS: PickWords = { one: 'label', many: 'labels' };
const failed = (showToast: (t: Toast) => void) => (e: unknown) => showToast({ kind: 'bad', text: 'Couldn’t change the labels', sub: errText(e) });

// ---------------- in Details ----------------
/** One pill that opens the list, like Collections below it. Tags that come from a collection stand beside it. */
export function TagField({ box, open, onOpenChange, it, lib, all, showToast }: { box?: React.Ref<HTMLDivElement>; open: boolean; onOpenChange: (v: boolean) => void; it: Item; lib: Library; all: Item[]; showToast: (t: Toast) => void }) {
  const own = it.tags || NONE, given = tagsFromCollections(it), { list, n } = tagList(all, lib.collections);
  const put = (tag: string, on: boolean) => {
    if (on && own.length >= SAVE_TAGS) { showToast({ kind: 'info', text: `A save can have ${SAVE_TAGS} labels`, sub: 'Take one off first.' }); return; }
    void api.tagItems([it.id], on ? { add: [tag] } : { remove: [tag] }).catch(failed(showToast));
    announce(`${on ? 'Added' : 'Removed'} ${tag}`);
  };
  return (
    <div className='flex flex-col gap-2'>
      <span className='text-xs text-muted-foreground'>Labels</span>
      <div ref={box} className='flex flex-wrap items-center gap-1.5'>
        <PickMenu keys={keysNow().labels ? said(keysNow().labels) : undefined} open={open} onOpenChange={onOpenChange} words={WORDS} art={tagDot} clean={cleanTag} clear={52} applied={own} names={list} count={(t) => n.get(t) || 0}
          onToggle={put} onCreate={(t) => put(t, true)}
          trigger={<PickPill names={own} words={WORDS} art={tagDot} none='Add label' title={tip('Add label', 'labels')} />} />
        {own.length > 0 && <PickPlus words={WORDS} open={open} onOpenChange={onOpenChange} title={tip('Add label', 'labels')} />}
        {given.map(({ tag, from }) => (
          <button key={tag} type='button' title={`From the collection ${labelOf(from)}`} aria-label={`${tag}, from the collection ${labelOf(from)}`} onClick={() => showTag(tag)}
            className='flex h-8 min-w-0 max-w-full items-center gap-1.5 rounded-full border border-foreground/12 pl-3 pr-3.5 text-[13px] text-muted-foreground outline-none transition-colors hover:bg-foreground/8 hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50'>
            <FolderIcon className='size-3 flex-none' /><span className='pd-tag-text'>{tag}</span>
          </button>
        ))}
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
  const was = React.useRef<Record<string, string[]>>({}), busy = React.useRef<Promise<unknown>>(Promise.resolve());
  const its = React.useMemo(() => { if (!ask) return []; const want = new Set(ask.ids); return all.filter((i) => want.has(i.id)); }, [ask, all]);
  const { list, n } = tagList(all, lib.collections);
  const { on, some } = React.useMemo(() => {
    const m = new Map<string, number>(); for (const i of its) for (const t of i.tags || NONE) m.set(t, (m.get(t) || 0) + 1);
    return { on: [...m.keys()].filter((t) => m.get(t) === its.length), some: [...m.keys()].filter((t) => m.get(t)! < its.length) };
  }, [its]);
  React.useEffect(() => {
    const f = (a: Ask) => { was.current = {}; setAsk(a); setOpen(true); onOpen?.(true); };
    asker = f; return () => { if (asker === f) asker = null; };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const close = async () => {
    setOpen(false); onOpen?.(false);
    await new Promise((r) => { window.setTimeout(r); }); await busy.current; // picking a name shuts the menu before the name is written
    const old = was.current, ids = Object.keys(old); was.current = {};
    if (ask && ask.ids.length > 1 && ids.length) showToast({ kind: 'ok', text: `Changed the labels on ${saves(ids.length)}`, action: 'Undo', act: () => { void api.tagItems(ids, { set: old }); } });
  };
  const put = (tag: string, to: boolean) => {
    if (!ask) return;
    busy.current = api.tagItems(ask.ids, to ? { add: [tag] } : { remove: [tag] }).then((r) => {
      for (const [id, had] of Object.entries(r)) if (!(id in was.current)) was.current[id] = had;
      announce(`${to ? 'Added' : 'Removed'} ${tag}`);
    }).catch(failed(showToast));
  };
  return <PickMenu open={open} onOpenChange={(o) => { if (!o) void close(); }} spot={ask?.at} side={ask?.side} words={WORDS} art={tagDot} clean={cleanTag} clear={52}
    applied={on} mixed={some} names={list} count={(t) => n.get(t) || 0} label={its.length > 1 ? `Label ${its.length} saves` : undefined} onToggle={put} onCreate={(t) => put(t, true)} />;
}

// ---------------- in the sidebar ----------------
const FEW = 12;
export function TagCloud({ list, finding, n, on, onTag }: { list: string[]; /** someone typed: every match shows */ finding?: boolean; n: Map<string, number>; on: string[]; onTag: (t: string, more: boolean) => void }) {
  const [every, setEvery] = React.useState(false);
  const few = list.slice(0, FEW), shown = every || finding ? list : [...few, ...on.filter((t) => list.includes(t) && !few.includes(t))];
  return (
    <div className='flex flex-wrap gap-1.5 px-2 pt-1.5'>
      {shown.map((t) => <TagButton key={t} tag={t} n={n.get(t) || 0} on={on.includes(t)} onClick={(e) => onTag(t, e.ctrlKey || e.metaKey)} />)}
      {!finding && list.length > FEW + 1 && (
        <button type='button' aria-expanded={every} onClick={() => setEvery(!every)} className='h-6.5 rounded-full px-2.5 text-xs text-muted-foreground outline-none transition-colors hover:bg-foreground/8 hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50'>{every ? 'Show fewer' : `All ${list.length}`}</button>
      )}
    </div>
  );
}
