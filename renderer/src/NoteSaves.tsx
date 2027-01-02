// Where a note meets the rest of Pandora: a save shown in it, the list to pick one from, a link as a card, and what stands
// around the words: who wrote them, the saves they point at, and what an AI app would like to change.
import * as React from 'react';
import { api, collDot, labelOf, relTime, saveOf, savesNow, sourceOf, UNSORTED, type Item, type NoteInfo, type Suggestion } from './api';
import { CheckIcon, DeleteIcon, ExternalIcon, ImageIcon, LinkIcon, NoteIcon, PadlockIcon, RestoreIcon, SearchIcon, SoundIcon, SpinnerIcon, VideoIcon } from './icons';
import { canOpen, nameOf, openSave, plainWords } from './notes';
import { Thumb } from './pieces';
import { shown } from './secrets';
import { Button } from '@/components/ui/button';

const iconOf = (it: Item | undefined) => (!it || it.deletedAt ? DeleteIcon : it.masked ? PadlockIcon : it.kind === 'note' ? NoteIcon : it.kind === 'link' ? LinkIcon : it.media === 'video' ? VideoIcon : it.media === 'sound' ? SoundIcon : ImageIcon);
const kindOf = (it: Item) => (it.kind === 'note' ? 'Note' : it.kind === 'link' ? it.site || sourceOf(it) : sourceOf(it));
/** A save, as small as a stamp: its picture, or what kind it is. */
export function Stamp({ id, className = '' }: { id: string; className?: string }) {
  const it = saveOf(id), Icon = iconOf(it);
  return <span aria-hidden className={`flex flex-none items-center justify-center overflow-hidden rounded-[10px] border border-foreground/10 bg-foreground/[0.06] text-muted-foreground ${className}`}>
    {it && !it.deletedAt && !it.masked && it.image ? <Thumb it={it} className='size-full' /> : <Icon className='size-4' />}</span>;
}

// ---------- picking one ----------
/** The saves whose title has these words, the newest first; without words the newest ones. */
export function findSaves(word: string, most = 6): Item[] {
  const all = word.toLowerCase().split(/\s+/).filter(Boolean), out: Item[] = [];
  for (const it of savesNow()) { const t = shown(it, it.title).toLowerCase(); if (all.every((w) => t.includes(w))) out.push(it); }
  return out.sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1)).slice(0, most);
}
export function SaveList({ saves, n, onAt, onPick, style, className = '' }: { saves: Item[]; n: number; onAt: (n: number) => void; onPick: (id: string) => void; style?: React.CSSProperties; className?: string }) {
  return (
    <div role='listbox' aria-label='Saves' style={style} className={`pd-pop-in flex w-[300px] max-w-full flex-col rounded-2xl border border-foreground/10 bg-popover p-1 font-sans text-sm font-normal leading-5 tracking-normal text-popover-foreground shadow-lg ring-1 ring-black/50 ${className}`}>
      {saves.map((it, k) => (
        <button key={it.id} type='button' role='option' aria-selected={k === n} onMouseDown={(e) => e.preventDefault()} onMouseEnter={() => onAt(k)} onClick={() => onPick(it.id)}
          className={`flex h-11 min-w-0 items-center gap-2.5 rounded-xl px-1.5 pr-3 text-left ${k === n ? 'bg-foreground/10' : ''}`}>
          <Stamp id={it.id} className='size-8' /><span className='min-w-0 flex-1 truncate'>{shown(it, it.title) || 'Untitled'}</span><span className='max-w-24 flex-none truncate text-xs text-muted-foreground'>{kindOf(it)}</span>
        </button>))}
    </div>
  );
}
/** A place in the note that waits for a save. */
function SaveChoose({ onPick, onEmpty, onUp, onDown }: { onPick: (id: string) => void; onEmpty: () => void; onUp: () => void; onDown: () => void }) {
  const [word, setWord] = React.useState(''), [n, setN] = React.useState(0), saves = findSaves(word);
  return (
    <div className='relative flex flex-col items-start gap-1.5'>
      <label className='flex h-11 w-full items-center gap-2.5 rounded-full border border-foreground/10 bg-background px-4 focus-within:border-foreground/25'>
        <SearchIcon className='size-4 flex-none text-muted-foreground' />
        <input data-first type='text' spellCheck={false} aria-label='Find a save' placeholder='Find a save by its title' value={word} onChange={(e) => { setWord(e.target.value); setN(0); }} className='text-[15px]'
          onKeyDown={(e) => {
            if (e.nativeEvent.isComposing) return;
            if (e.key === 'Enter') { e.preventDefault(); if (saves[n]) onPick(saves[n].id); }
            else if (e.key === 'ArrowDown') { e.preventDefault(); if (n + 1 < saves.length) setN(n + 1); else onDown(); }
            else if (e.key === 'ArrowUp') { e.preventDefault(); if (n) setN(n - 1); else onUp(); }
            else if (e.key === 'Escape' || (e.key === 'Backspace' && !word)) { e.preventDefault(); e.stopPropagation(); onEmpty(); }
          }} />
      </label>
      {saves.length ? <SaveList saves={saves} n={n} onAt={setN} onPick={onPick} /> : <span className='pl-4 text-xs text-muted-foreground'>No save has that in its title.</span>}
    </div>
  );
}

// ---------- a save in the note ----------
type Move = { onRemove: () => void; onUp: () => void; onDown: () => void; onEnter: () => void };
const moves = (m: Move) => (e: React.KeyboardEvent) => {
  if (e.target !== e.currentTarget || e.altKey) return;
  if (e.key === 'ArrowUp') { e.preventDefault(); m.onUp(); } else if (e.key === 'ArrowDown') { e.preventDefault(); m.onDown(); }
  else if (e.key === 'Backspace' || e.key === 'Delete') { e.preventDefault(); m.onRemove(); }
};
const CARD = 'flex min-w-0 max-w-full overflow-hidden rounded-[20px] border border-foreground/10 bg-foreground/[0.03] text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50';
export function SaveBlock({ id, small, onPick, onEmpty, ...m }: Move & { id: string; small: boolean; onPick: (id: string) => void; onEmpty: () => void }) {
  const it = saveOf(id);
  if (!id) return <SaveChoose onPick={onPick} onEmpty={onEmpty} onUp={m.onUp} onDown={m.onDown} />;
  if (!canOpen(id)) return ( // N5: the note only points at it, so the words stay and this says where it went
    <div data-first tabIndex={0} role='group' aria-label={it ? `${nameOf(id)}, in the trash` : 'A save that isn’t here any more'} onKeyDown={moves(m)} className={`${CARD} w-[440px] items-center gap-3 border-dashed p-2.5`}>
      <Stamp id={id} className='size-10' />
      <span className='flex min-w-0 flex-1 flex-col text-sm leading-5'><span className='truncate text-foreground/80'>{nameOf(id)}</span>{it && <span className='text-xs text-muted-foreground'>In the trash</span>}</span>
      {it && <Button variant='secondary' size='sm' className='rounded-full' onClick={() => api.restoreFromTrash([id])}><RestoreIcon data-icon='inline-start' />Restore</Button>}
    </div>
  );
  const pic = !!it?.image && !it.media && !it.masked && !small, w = it?.width || 4, h = it?.height || 3;
  return (
    <button type='button' data-first aria-label={`Open ${nameOf(id)}`} onClick={() => openSave(id)} onKeyDown={moves(m)} className={`${CARD} transition-colors hover:bg-foreground/[0.06] ${pic ? 'flex-col' : 'w-[440px] items-center gap-3 p-2.5'}`}
      style={pic ? { width: `min(100%, 440px, ${Math.max(220, Math.round((300 * w) / h))}px)` } : undefined}>
      {pic ? <span className='block w-full overflow-hidden' style={{ aspectRatio: `${w} / ${Math.min(h, w * 1.2)}` }}><Thumb it={it!} full className='size-full' /></span> : <Stamp id={id} className='size-12 rounded-[12px]' />}
      <span className={`flex min-w-0 flex-col text-sm leading-5 ${pic ? 'w-full px-3.5 py-2.5' : 'flex-1'}`}><span className='truncate font-medium'>{nameOf(id)}</span>{it && <span className='truncate text-xs text-muted-foreground'>{kindOf(it)}</span>}</span>
    </button>
  );
}
/** The same on a card, where it is only a line. */
export const SaveLine = ({ id }: { id: string }) => <span className='flex min-w-0 items-center gap-2.5'><Stamp id={id} className='size-9' /><span className='min-w-0 truncate font-medium'>{nameOf(id)}</span></span>;

// ---------- a link that stands alone ----------
const seen = new Map<string, { title: string; preview: string | null } | 'bad'>();
/** Nothing is fetched from the web before someone asks for it. */
export function LinkCard({ url, ...m }: Move & { url: string }) {
  const [got, setGot] = React.useState(() => seen.get(url)), [busy, setBusy] = React.useState(false);
  const site = url.replace(/^https?:\/\/(www\.)?/, ''), host = site.split(/[/?#]/)[0], had = savesNow().find((i) => i.url === url && !i.masked), known = got && got !== 'bad' ? got : null;
  const look = async () => {
    setBusy(true);
    let r: { title: string; preview: string | null } | 'bad' = 'bad';
    try { const p = await api.pasteLink(url); void api.discard(p.token); if (p.title || p.preview) r = { title: p.title || host, preview: p.preview }; } catch { /* stays a plain link */ }
    seen.set(url, r); setGot(r); setBusy(false);
  };
  return (
    <div className={`${CARD} w-[440px] items-center gap-3 p-2.5`}>
      {had ? <Stamp id={had.id} className='size-12 rounded-[12px]' /> : known?.preview ? <img src={known.preview} alt='' className='size-12 flex-none rounded-[12px] border border-foreground/10 object-cover' /> : <span aria-hidden className='flex size-12 flex-none items-center justify-center rounded-[12px] border border-foreground/10 bg-foreground/[0.06] text-muted-foreground'><LinkIcon className='size-4' /></span>}
      <button type='button' data-first title={url} aria-label={`Open ${had?.title || known?.title || site}`} onClick={() => api.openExternal(url)} onKeyDown={moves(m)} className='flex min-w-0 flex-1 flex-col rounded-lg text-left text-sm leading-5 outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50'>
        <span className='w-full truncate font-medium'>{had?.title || known?.title || host}</span><span className='w-full truncate text-xs text-muted-foreground'>{got === 'bad' ? 'This page has nothing to show here' : site}</span>
      </button>
      {!had && !got && <Button variant='secondary' size='sm' className='flex-none rounded-full' disabled={busy} onClick={look}>{busy && <SpinnerIcon data-icon='inline-start' className='animate-spin' />}Preview</Button>}
      <Button variant='ghost' size='icon' className='flex-none rounded-full text-muted-foreground' aria-label='Open the link' title='Open the link' onClick={() => api.openExternal(url)}><ExternalIcon /></Button>
    </div>
  );
}

// ---------- around the words ----------
/** Who wrote it and what waits for it, kept up to date. */
export function useNoteInfo(id: string | null, version: number | undefined): NoteInfo | null {
  const [info, setInfo] = React.useState<NoteInfo | null>(null);
  React.useEffect(() => {
    if (!id) return;
    let on = true; const ask = () => { api.notes.get(id).then((i) => { if (on) setInfo(i); }, () => {}); };
    ask(); const stop = api.onChange((c) => { if (c.type === 'suggestions' && c.id === id) ask(); });
    return () => { on = false; stop(); };
  }, [id, version]);
  return info;
}
/** Under the title: the collections it is in, who wrote it, when its words last changed. */
export function TopLine({ it, info, writer }: { it: Item; info: NoteInfo | null; writer: boolean }) {
  const colls = it.collections.filter((c) => c !== UNSORTED), by = writer && info?.writer;
  return (
    <div className='-mt-2 mb-6 flex min-h-5 flex-wrap items-center gap-x-4 gap-y-1 text-[13px] leading-5 text-muted-foreground'>
      {colls.length > 0 && <span className='flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1'>{colls.map((c) => <span key={c} className='flex min-w-0 items-center gap-1.5'><span aria-hidden className='size-2 flex-none rounded-full' style={{ background: collDot(c) }} /><span className='truncate'>{labelOf(c)}</span></span>)}</span>}
      {by && <span>{it.owner ? `Written by ${by}` : `Written by ${by}, edited by you`}</span>}
      <span>{it.editedAt ? `Edited ${relTime(it.editedAt)}` : `Added ${relTime(it.createdAt)}`}</span>
    </div>
  );
}
/** Every save the note points at, once each. */
export function Sources({ ids }: { ids: string[] }) {
  if (!ids.length) return null;
  return (
    <section aria-label='Sources' className='mb-6 mt-4 flex flex-none flex-col gap-2.5 border-t border-divider pt-5'>
      <h2 className='m-0 text-sm font-medium text-muted-foreground'>Sources</h2>
      <ul className='m-0 flex list-none flex-wrap gap-2 p-0'>{ids.map((id) => { const open = canOpen(id), gone = saveOf(id); return (
        <li key={id} className='min-w-0 max-w-full'><button type='button' disabled={!open} title={open ? 'Open this save' : undefined} onClick={() => openSave(id)} className='flex h-11 max-w-[260px] items-center gap-2.5 rounded-full border border-foreground/10 bg-foreground/[0.03] pl-1.5 pr-4 text-sm outline-none transition-colors enabled:hover:bg-foreground/[0.07] disabled:text-muted-foreground focus-visible:ring-3 focus-visible:ring-ring/50'>
          <Stamp id={id} className='size-8 rounded-full' /><span className='truncate'>{nameOf(id)}</span>{!open && gone && <span className='flex-none text-xs'>In the trash</span>}</button></li>); })}</ul>
    </section>
  );
}

// ---------- what an AI app would like to change ----------
type Line = { t: string; as: 'same' | 'gone' | 'new' };
/** Two versions of a note, line by line. */
export function compare(before: string, after: string): Line[] {
  const a = before.split('\n').filter((l) => l.trim()), b = after.split('\n').filter((l) => l.trim());
  let s = 0; while (s < a.length && s < b.length && a[s] === b[s]) s++;
  let z = 0; while (z < a.length - s && z < b.length - s && a[a.length - 1 - z] === b[b.length - 1 - z]) z++;
  const x = a.slice(s, a.length - z), y = b.slice(s, b.length - z), as = (l: string[], k: Line['as']) => l.map((t) => ({ t, as: k }));
  let mid: Line[] = [];
  if (x.length * y.length > 250000) mid = [...as(x, 'gone'), ...as(y, 'new')];
  else {
    const n = Array.from({ length: x.length + 1 }, () => new Uint16Array(y.length + 1));
    for (let i = x.length - 1; i >= 0; i--) for (let j = y.length - 1; j >= 0; j--) n[i][j] = x[i] === y[j] ? n[i + 1][j + 1] + 1 : Math.max(n[i + 1][j], n[i][j + 1]);
    let i = 0, j = 0;
    while (i < x.length || j < y.length) {
      if (i < x.length && j < y.length && x[i] === y[j]) { mid.push({ t: x[i++], as: 'same' }); j++; }
      else if (j >= y.length || (i < x.length && n[i + 1][j] >= n[i][j + 1])) mid.push({ t: x[i++], as: 'gone' });
      else mid.push({ t: y[j++], as: 'new' });
    }
  }
  return [...as(a.slice(0, s), 'same'), ...mid, ...as(a.slice(a.length - z), 'same')];
}
const said = (l: string) => plainWords(l).replace(/^(\s*)- \[ \] /, '$1☐ ').replace(/^(\s*)- \[[xX]\] /, '$1☑ ').replace(/^(\s*)- /, '$1• ');
/** Before and after in one: what goes is struck out, what comes is marked. Long stretches that stay are left out. */
export function Changes({ before, after }: { before: string; after: string }) {
  const all = compare(before, after), near = (k: number) => all.slice(Math.max(0, k - 1), k + 2).some((l) => l.as !== 'same');
  let skipped = false;
  return (
    <div role='group' aria-label='Before and after' className='pd-thin max-h-72 overflow-y-auto rounded-[14px] border border-foreground/10 bg-background py-2 text-sm leading-6'>
      {all.map((l, k) => {
        if (!near(k)) { const first = !skipped; skipped = true; return first ? <div key={k} aria-hidden className='px-3.5 text-muted-foreground'>…</div> : null; }
        skipped = false;
        return <div key={k} className={`flex gap-2.5 whitespace-pre-wrap px-3.5 [overflow-wrap:anywhere] ${l.as === 'gone' ? 'bg-destructive/10 text-muted-foreground' : l.as === 'new' ? 'bg-[color-mix(in_oklch,var(--heat-1)_16%,transparent)]' : 'text-muted-foreground'}`}>
          <span aria-hidden className='w-3 flex-none text-center'>{l.as === 'gone' ? '−' : l.as === 'new' ? '+' : ''}</span>{l.as === 'gone' ? <del className='min-w-0'>{said(l.t)}</del> : l.as === 'new' ? <ins className='min-w-0 no-underline'>{said(l.t)}</ins> : <span className='min-w-0'>{said(l.t)}</span>}</div>;
      })}
    </div>
  );
}
export function Suggested({ s, onAccept, onSkip }: { s: Suggestion; onAccept: () => void; onSkip: () => void }) {
  const [open, setOpen] = React.useState(false);
  return (
    <section aria-label={`A suggestion from ${s.name}`} className='pd-pop-in flex flex-col gap-3 rounded-[20px] border border-foreground/10 bg-card p-3 pl-4'>
      <div className='flex flex-wrap items-center gap-x-3 gap-y-2'>
        <span className='flex min-w-[200px] flex-1 flex-col text-sm leading-5'><span>{s.name} suggests {s.says}</span>{!s.fits && <span className='text-xs text-muted-foreground'>The part it was about isn’t in the note any more.</span>}</span>
        <span className='flex flex-none items-center gap-1.5'>
          {s.fits && <Button variant='ghost' size='sm' className='rounded-full' aria-expanded={open} onClick={() => setOpen(!open)}>{open ? 'Hide changes' : 'See changes'}</Button>}
          <Button variant='secondary' size='sm' className='rounded-full' onClick={onSkip}>Skip</Button>
          {s.fits && <Button size='sm' className='rounded-full' onClick={onAccept}><CheckIcon data-icon='inline-start' />Accept</Button>}
        </span>
      </div>
      {open && s.fits && <>{s.title && <span className='text-sm'>New title: <b className='font-semibold'>{s.title}</b></span>}<Changes before={s.before} after={s.after} /></>}
    </section>
  );
}
