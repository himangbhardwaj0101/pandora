// Beside the canvas: what isn't placed yet, and the board as a plain list.
import * as React from 'react';
import { api, type BoardData, type Item } from '../api';
import { AddIcon, CloseIcon } from '../icons';
import { Thumb } from '../pieces';
import { shown } from '../secrets';
import { Button } from '@/components/ui/button';
import { cardOf, inOrder, nameOf, whatOf } from './shape';

export const DRAG = 'application/x-pandora-saves';
const STEP = 60;
export function Panel({ d, tab, setTab, onClose, onPlace, onGo, picked }: { d: BoardData; tab: 'left' | 'outline'; setTab: (t: 'left' | 'outline') => void; onClose: () => void; onPlace: (its: Item[]) => void; onGo: (id: string) => void; picked: Set<string> }) {
  const [its, setIts] = React.useState<Item[] | null>(null), [most, setMost] = React.useState(STEP);
  React.useEffect(() => { let on = true; void api.boards.unplaced(d.board.id).then((l) => { if (on) setIts(l); }, () => {}); return () => { on = false; }; }, [d]);
  const Tab = ({ id, children }: { id: 'left' | 'outline'; children: React.ReactNode }) => <button type='button' role='tab' aria-selected={tab === id} onClick={() => setTab(id)} className={`h-8 rounded-full px-3 text-sm font-medium outline-none transition-colors focus-visible:ring-3 focus-visible:ring-ring/50 ${tab === id ? 'bg-foreground/10 text-foreground' : 'text-muted-foreground hover:text-foreground'}`}>{children}</button>;
  const order = inOrder(d);
  return (
    <aside aria-label='Beside the board' className='flex w-64 flex-none flex-col border-l border-divider'>
      <div className='flex h-12 flex-none items-center gap-1 px-3' role='tablist'><Tab id='left'>Unplaced{its?.length ? <span className='ml-1.5 font-normal tabular-nums text-muted-foreground'>{its.length}</span> : null}</Tab><Tab id='outline'>Outline</Tab><Button variant='ghost' size='icon' className='ml-auto size-8 rounded-full text-muted-foreground' aria-label='Close the panel' title='Close' onClick={onClose}><CloseIcon /></Button></div>
      {tab === 'left' ? (
        <div className='pd-thin min-h-0 flex-1 overflow-y-auto px-3 pb-3'>
          {its && !its.length && <p className='px-1 pt-2 text-pretty text-sm text-muted-foreground'>Everything in this collection is on the board.</p>}
          <div className='grid grid-cols-2 gap-2'>
            {its?.slice(0, most).map((it) => { const name = shown(it, it.title) || whatOf({ type: 'save' } as never, it); return (
              <button key={it.id} type='button' draggable title={name} aria-label={`Put ${name} on the board`} onClick={() => onPlace([it])} onDragStart={(e) => { e.dataTransfer.setData(DRAG, JSON.stringify([it.id])); e.dataTransfer.effectAllowed = 'copy'; }}
                className='group/left relative flex h-20 cursor-grab flex-col overflow-hidden rounded-xl border border-foreground/10 bg-card text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50 active:cursor-grabbing'>
                {cardOf(it) === 'note' || cardOf(it) === 'sound' || (cardOf(it) === 'link' && !it.thumb) ? <span className='flex min-h-0 flex-1 flex-col justify-between p-2.5'><span className='text-[11px] leading-4 text-muted-foreground'>{whatOf({ type: 'save' } as never, it)}</span><span className='line-clamp-2 text-xs font-medium leading-4 [overflow-wrap:anywhere]'>{name}</span></span> : <Thumb it={it} />}
                <span aria-hidden className='absolute right-1.5 top-1.5 grid size-6 place-items-center rounded-full bg-background/90 opacity-0 transition-opacity group-hover/left:opacity-100 group-focus-visible/left:opacity-100'><AddIcon className='size-3.5' /></span>
              </button>
            ); })}
          </div>
          {its && its.length > most && <Button variant='ghost' size='sm' className='mt-2 w-full rounded-full' onClick={() => setMost(most + STEP * 2)}>Show more</Button>}
        </div>
      ) : (
        <ul aria-label='Everything on the board' className='pd-thin m-0 min-h-0 flex-1 list-none overflow-y-auto p-0 px-2 pb-3'>
          {!order.length && <li className='px-2 pt-2 text-sm text-muted-foreground'>Nothing here yet.</li>}
          {order.map((r) => { const it = r.save_id ? d.saves[r.save_id] ?? null : null; return <li key={r.id}><button type='button' aria-current={picked.has(r.id) || undefined} onClick={() => onGo(r.id)} className={`flex min-h-8 w-full items-baseline gap-2 rounded-xl px-2 py-1.5 text-left text-sm outline-none hover:bg-foreground/8 focus-visible:ring-3 focus-visible:ring-ring/50 ${r.frame_id ? 'pl-6' : ''} ${picked.has(r.id) ? 'bg-foreground/10' : ''}`}><span className={`min-w-0 flex-1 truncate ${r.type === 'frame' ? 'font-semibold' : ''}`}>{nameOf(r, it)}</span><span className='flex-none text-xs text-muted-foreground'>{whatOf(r, it)}</span></button></li>; })}
        </ul>
      )}
    </aside>
  );
}
