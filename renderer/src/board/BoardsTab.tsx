// The boards of a collection, each as a small picture of itself.
import * as React from 'react';
import { api, errText, labelOf, relTime, type BoardPeek } from '../api';
import { AddIcon, BoardIcon, DeleteIcon, EditIcon, MoreIcon, StackIcon } from '../icons';
import { type Toast } from '../pieces';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { around } from './shape';

/** How many boards a collection has, for its tab; and the list itself. */
export function useBoards(collection: string | null) {
  const [l, setL] = React.useState<BoardPeek[] | null>(null);
  React.useEffect(() => { setL(null); if (!collection) return; let on = true, t = 0; const get = () => void api.boards.list(collection).then((x) => { if (on) setL(x); }, () => {}); get(); const off = api.boards.onChange((c) => { if (c.type !== 'pin') { window.clearTimeout(t); t = window.setTimeout(get, 150); } }); return () => { on = false; window.clearTimeout(t); off(); }; }, [collection]);
  return l;
}
function Peek({ b }: { b: BoardPeek }) {
  if (!b.peek.length) return <span className='grid size-full place-items-center text-muted-foreground/60'><BoardIcon className='size-7' /></span>;
  const a = around(b.peek), room = Math.max(a.w, a.h) * 0.06;
  return <svg aria-hidden className='size-full' viewBox={`${a.x - room} ${a.y - room} ${a.w + room * 2} ${a.h + room * 2}`} preserveAspectRatio='xMidYMid meet'>
    {[...b.peek].sort((p, q) => (p.type === 'frame' ? 0 : 1) - (q.type === 'frame' ? 0 : 1)).map((p, k) => { const r = Math.min(p.w, p.h) * 0.06; return p.type === 'frame' ? <rect key={k} x={p.x} y={p.y} width={p.w} height={p.h} rx={r / 2} fill='var(--foreground)' fillOpacity={0.05} stroke='var(--foreground)' strokeOpacity={0.14} vectorEffect='non-scaling-stroke' /> : p.thumb ? <image key={k} href={`pandora://thumb/${p.thumb}`} x={p.x} y={p.y} width={p.w} height={p.h} preserveAspectRatio='xMidYMin slice' /> : <rect key={k} x={p.x} y={p.y} width={p.w} height={p.h} rx={r} fill='var(--foreground)' fillOpacity={p.type === 'text' ? 0.28 : 0.14} />; })}
  </svg>;
}
export function BoardsTab({ collection, boards, saves, onOpen, toast }: { collection: string; boards: BoardPeek[]; saves: number; onOpen: (id: string) => void; toast: (t: Toast) => void }) {
  const [naming, setNaming] = React.useState<string | null>(null), fail = (e: unknown) => toast({ kind: 'bad', text: 'That didn’t work', sub: errText(e) });
  const make = (fill: boolean) => void api.boards.create(collection, { fill }).then((b) => onOpen(b.id), fail);
  const remove = (b: BoardPeek) => void api.boards.trash(b.id, true).then(() => toast({ kind: 'ok', text: `Deleted ${b.name}`, sub: 'Its saves stay in Pandora', action: 'Undo', act: () => void api.boards.trash(b.id, false) }), fail);
  const buttons = <><Button size='lg' className='rounded-full' onClick={() => make(false)}><AddIcon data-icon='inline-start' />New board</Button>{saves > 0 && <Button size='lg' variant='outline' className='rounded-full' title={saves > 300 ? 'The newest 300 saves, laid out' : 'Every save here, laid out'} onClick={() => make(true)}><StackIcon data-icon='inline-start' />Open as board</Button>}</>;
  if (!boards.length) return <div className='flex flex-1 flex-col items-center justify-center gap-4 pb-16 text-center'><BoardIcon className='size-8 text-muted-foreground' /><div className='flex flex-col gap-1'><h2 className='m-0 text-lg font-semibold'>No boards yet</h2><p className='m-0 max-w-96 text-balance text-sm text-muted-foreground'>Lay out what’s in {labelOf(collection)} side by side: pictures, videos, notes, links and colours.</p></div><div className='flex flex-wrap justify-center gap-2'>{buttons}</div></div>;
  return <>
    <div className='flex flex-wrap gap-2'>{buttons}</div>
    <ul aria-label='Boards' className='m-0 grid list-none gap-4 p-0' style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))' }}>
      {boards.map((b) => <li key={b.id} className='group/board relative'>
        <button type='button' onClick={() => onOpen(b.id)} aria-label={`${b.name}, ${b.count} ${b.count === 1 ? 'save' : 'saves'}`} className='block aspect-[3/2] w-full overflow-hidden rounded-2xl border border-foreground/10 bg-foreground/3 p-3 outline-none transition-colors hover:bg-foreground/6 focus-visible:ring-3 focus-visible:ring-ring/50'><Peek b={b} /></button>
        <div className='flex items-center gap-1 pl-1 pt-2'>
          {naming === b.id ? <input autoFocus defaultValue={b.name} maxLength={80} aria-label='Name of the board' onFocus={(e) => e.target.select()} onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Enter') e.currentTarget.blur(); if (e.key === 'Escape') { e.currentTarget.value = b.name; e.currentTarget.blur(); } }} onBlur={(e) => { const t = e.target.value.trim(); setNaming(null); if (t && t !== b.name) void api.boards.rename(b.id, t).catch(fail); }} className='h-8 min-w-0 flex-1 rounded-full border border-foreground/10 bg-transparent px-3 text-sm font-medium outline-none ring-3 ring-ring/50' />
            : <span className='flex min-w-0 flex-1 flex-col'><span className='truncate text-sm font-medium'>{b.name}</span><span className='truncate text-xs text-muted-foreground'>{b.count} {b.count === 1 ? 'save' : 'saves'}, changed {relTime(b.changedAt)}</span></span>}
          <DropdownMenu><DropdownMenuTrigger render={<Button variant='ghost' size='icon' className='size-8 rounded-full text-muted-foreground' aria-label={`More for ${b.name}`} title='More' />}><MoreIcon /></DropdownMenuTrigger><DropdownMenuContent align='end' className='w-44'><DropdownMenuItem onClick={() => setNaming(b.id)}><EditIcon />Rename</DropdownMenuItem><DropdownMenuSeparator /><DropdownMenuItem variant='destructive' onClick={() => remove(b)}><DeleteIcon />Delete</DropdownMenuItem></DropdownMenuContent></DropdownMenu>
        </div>
      </li>)}
    </ul></>;
}
