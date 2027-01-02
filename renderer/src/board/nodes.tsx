// The three things that can stand on a board as React Flow draws them: a save, a text and a frame.
import * as React from 'react';
import { NodeResizer, useViewportStore, type NodeProps, type NodeTypes } from '@xyflow/react';
import { api, type Item, type PlaceExtra } from '../api';
import { Face, TEXT, textStyle } from './Face';
import { usePrefs } from './prefs';
import { cardOf, FOLDED_NOTE, type BNode } from './shape';

/** What a card can ask of its board. It never changes, so no card is drawn again because of it. */
export type Acts = {
  extra(id: string, x: PlaceExtra | { [K in keyof PlaceExtra]: null }): void; size(id: string, w: number, h: number, x?: PlaceExtra): void; off(ids: string[]): void; restore(save: string): void;
  edited(id: string, words: string | null): void; resizing(on: boolean): void;
};
export const ActsContext = React.createContext<Acts>(null!);
export const EditingContext = React.createContext<string | null>(null);
/** Too far away to read: only pictures and frame titles are worth drawing (docs 3.4). */
export const FAR = 0.25;
export const useZoom = () => useViewportStore((s) => s.transform[2]);
/** In steps, so a card isn't drawn again for every bit of a pinch. */
const useSteps = () => useViewportStore((s) => 2 ** (Math.ceil(Math.log2(s.transform[2]) * 2 - 0.01) / 2));

const Handles = ({ id, keep, minW = 40, minH = 40, on }: { id: string; keep: boolean; minW?: number; minH?: number; on: boolean }) => {
  const acts = React.useContext(ActsContext);
  return <NodeResizer nodeId={id} isVisible={on} keepAspectRatio={keep} minWidth={minW} minHeight={minH} lineClassName='pd-board-edge' handleClassName='pd-board-corner' onResizeStart={() => acts.resizing(true)} onResizeEnd={() => acts.resizing(false)} />;
};

function NoteEdit({ it, onDone }: { it: Item; onDone: (words: string | null) => void }) {
  const ref = React.useRef<HTMLTextAreaElement>(null), gone = React.useRef(false), done = (t: string | null) => { if (gone.current) return; gone.current = true; onDone(t); };
  React.useEffect(() => { const t = ref.current!; t.focus(); t.setSelectionRange(t.value.length, t.value.length); }, []);
  return <textarea ref={ref} defaultValue={it.text || ''} aria-label='Note' className='nodrag nopan nowheel pd-thin size-full resize-none rounded-xl border border-foreground/10 bg-card p-4 text-sm leading-5 outline-none ring-3 ring-ring/50'
    onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Escape') { e.preventDefault(); done(ref.current!.value); } }} onBlur={() => done(ref.current!.value)} />;
}
const SaveNode = React.memo(function SaveNode({ id, data, selected, width, height }: NodeProps<BNode>) {
  const { row, it } = data, acts = React.useContext(ActsContext), editing = React.useContext(EditingContext) === id, zoom = useSteps(), { films } = usePrefs(), card = it && !it.deletedAt ? cardOf(it) : null;
  const w = width ?? row.w, h = height ?? row.h;
  return <>
    <Handles id={id} on={!!selected && !editing && !row.extra?.folded} keep={card === 'picture' || card === 'video'} minW={card === 'note' ? 180 : card === 'link' ? 200 : card === 'sound' ? 200 : 40} minH={card === 'note' ? FOLDED_NOTE : card === 'link' ? 72 : card === 'sound' ? 52 : 40} />
    <div data-card={card || 'gone'} className='pd-board-card size-full'>
      {editing && it ? <NoteEdit it={it} onDone={(t) => acts.edited(id, t)} /> : <Face row={row} it={it} w={w} h={h} zoom={zoom} live films={films} onRemove={() => acts.off([id])} onRestore={() => it && acts.restore(it.id)}
        onAll={() => it && acts.size(id, w, Math.round((w * it.height!) / it.width!), { all: true })} />}
    </div>
  </>;
});

function TextNode({ id, data }: NodeProps<BNode>) {
  const x = data.row.extra, acts = React.useContext(ActsContext), editing = React.useContext(EditingContext) === id, ref = React.useRef<HTMLDivElement>(null), over = React.useRef(false);
  React.useEffect(() => { if (!editing) return; over.current = false; const e = ref.current!; e.textContent = x?.words || ''; e.focus(); const s = getSelection()!; s.selectAllChildren(e); s.collapseToEnd(); }, [editing]); // eslint-disable-line react-hooks/exhaustive-deps
  const done = (t: string) => { if (over.current) return; over.current = true; acts.edited(id, t.trimEnd()); };
  return editing
    ? <div key='edit' ref={ref} contentEditable='plaintext-only' suppressContentEditableWarning role='textbox' aria-label='Text' aria-multiline className={`nodrag nopan ${TEXT} min-w-4 rounded-md outline-none ring-3 ring-ring/50`} style={textStyle(x)}
        onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Escape' || (e.key === 'Enter' && (e.ctrlKey || e.metaKey))) { e.preventDefault(); done(e.currentTarget.innerText); } }} onBlur={(e) => done(e.currentTarget.innerText)} />
    : <div key='show' className={TEXT} style={textStyle(x)}>{x?.words || ' '}</div>;
}

function FrameNode({ id, data, selected }: NodeProps<BNode>) {
  const acts = React.useContext(ActsContext), editing = React.useContext(EditingContext) === id, zoom = useZoom(), name = data.row.extra?.name || 'Frame', over = React.useRef(false);
  React.useEffect(() => { over.current = false; }, [editing]);
  const done = (t: string) => { if (!over.current) { over.current = true; acts.edited(id, t.trim()); } };
  return <>
    <Handles id={id} on={!!selected} keep={false} minW={160} minH={120} />
    <div className='pd-board-frame size-full rounded-2xl' data-on={selected || undefined} />
    {/* The title stays as large as it is on screen, however far away the board is. */}
    <div className='absolute bottom-full left-0 origin-bottom-left pb-1.5' style={{ transform: `scale(${1 / zoom})`, maxWidth: (data.row.w || 200) * zoom }}>
      {editing ? <input autoFocus defaultValue={data.row.extra?.name || ''} placeholder='Frame' maxLength={60} aria-label='Name of the frame' onFocus={(e) => e.target.select()} className='nodrag nopan h-7 w-52 rounded-full border border-foreground/10 bg-popover px-3 text-sm font-medium outline-none ring-3 ring-ring/50'
        onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Enter') done(e.currentTarget.value); if (e.key === 'Escape') done(data.row.extra?.name || ''); }} onBlur={(e) => done(e.target.value)} />
        : <span className='block max-w-full truncate px-1 text-sm font-medium text-muted-foreground'>{name}</span>}
    </div>
  </>;
}
export const nodeTypes: NodeTypes = { save: SaveNode as never, text: TextNode as never, frame: FrameNode as never };
