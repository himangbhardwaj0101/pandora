// A board, or a part of it, as a picture of itself: nothing to click. For presenting, export and the small preview.
import * as React from 'react';
import type { BoardData, Placement } from '../api';
import { Arrows } from './Arrows';
import { Face, TEXT, textStyle } from './Face';
import { around, boxOf, readingOrder, type Box } from './shape';

const saveOf = (d: BoardData, r: Placement) => (r.save_id ? d.saves[r.save_id] ?? null : null);
export const boxIn = (d: BoardData, r: Placement): Box => boxOf(r, saveOf(d, r));
export const framesOf = (d: BoardData): Placement[] => readingOrder(d.placements.filter((r) => r.type === 'frame').map((r) => ({ ...boxIn(d, r), r }))).map((b) => b.r);
/** What belongs to a part: a frame with what is in it, these ids, or everything; and the arrows between them. */
export function partOf(d: BoardData, { ids = null, frame = null }: { ids?: string[] | null; frame?: string | null }): Placement[] {
  const some = new Set(frame ? d.placements.filter((r) => r.frame_id === frame).map((r) => r.id) : ids ? d.placements.filter((r) => ids.includes(r.id) || (r.frame_id && ids.includes(r.frame_id))).map((r) => r.id) : d.placements.map((r) => r.id));
  return d.placements.filter((r) => (r.type === 'arrow' ? some.has(r.extra!.from!) && some.has(r.extra!.to!) : some.has(r.id)));
}
/** The area it fills, with room around it. A frame is exactly itself. */
export function areaOf(d: BoardData, rows: Placement[], frame?: Placement | null, room = 40): Box | null {
  if (frame) return boxIn(d, frame);
  const l = rows.filter((r) => r.type !== 'arrow').map((r) => { const b = boxIn(d, r); return r.type === 'frame' ? { ...b, y: b.y - 32, h: b.h + 32 } : b; }); if (!l.length) return null;
  const a = around(l); return { x: a.x - room, y: a.y - room, w: a.w + room * 2, h: a.h + room * 2 };
}

/** zoom: how large it is going to be seen, so the right size of each picture is used. */
export function Still({ d, rows, area, zoom = 1 }: { d: BoardData; rows: Placement[]; area: Box; zoom?: number }) {
  const sorted = [...rows].filter((r) => r.type !== 'arrow').sort((a, b) => (a.type === 'frame' ? 0 : 1) - (b.type === 'frame' ? 0 : 1) || (a.layer < b.layer ? -1 : 1)), at = new Map(sorted.map((r) => [r.id, boxIn(d, r)]));
  return (
    <div className='relative overflow-hidden' style={{ width: area.w, height: area.h }}>
      <div className='absolute left-0 top-0' style={{ transform: `translate(${-area.x}px, ${-area.y}px)` }}>
        {sorted.map((r) => { const b = at.get(r.id)!; return (
          <div key={r.id} className='absolute' style={{ left: b.x, top: b.y, width: r.type === 'text' ? undefined : b.w, height: r.type === 'text' ? undefined : b.h }}>
            {r.type === 'frame' ? <><div className='pd-board-frame size-full rounded-2xl' /><span className='absolute bottom-full left-0 max-w-full truncate px-1 pb-1.5 text-sm font-medium text-muted-foreground'>{r.extra?.name || 'Frame'}</span></>
              : r.type === 'text' ? <div className={TEXT} style={textStyle(r.extra)}>{r.extra?.words}</div>
              : <Face row={r} it={saveOf(d, r)} w={b.w} h={b.h} zoom={zoom} />}
          </div>
        ); })}
        <Arrows rows={rows.filter((r) => r.type === 'arrow')} at={at} />
      </div>
    </div>
  );
}

/** Frame by frame, over everything else. A board without frames is one page. */
export function Present({ d, from, onClose }: { d: BoardData; from?: string | null; onClose: () => void }) {
  const pages = React.useMemo(() => { const f = framesOf(d); return f.length ? f : [null]; }, [d]), [k, setK] = React.useState(() => Math.max(0, pages.findIndex((p) => p?.id === from))), box = React.useRef<HTMLDivElement>(null);
  const [room, setRoom] = React.useState<[number, number]>([innerWidth, innerHeight]), at = Math.min(k, pages.length - 1), frame = pages[at], rows = React.useMemo(() => partOf(d, { frame: frame?.id }), [d, frame]), area = areaOf(d, rows, frame);
  const close = React.useRef(onClose); close.current = onClose;
  React.useEffect(() => {
    const el = box.current!; el.focus(); let was = false;
    void el.requestFullscreen?.().then(() => { was = true; }, () => {});
    const full = () => { if (was && !document.fullscreenElement) close.current(); }, size = () => setRoom([innerWidth, innerHeight]);
    document.addEventListener('fullscreenchange', full); window.addEventListener('resize', size);
    return () => { document.removeEventListener('fullscreenchange', full); window.removeEventListener('resize', size); if (document.fullscreenElement) void document.exitFullscreen().catch(() => {}); };
  }, []);
  const go = (n: number) => setK(Math.max(0, Math.min(pages.length - 1, at + n)));
  const key = (e: React.KeyboardEvent) => {
    e.stopPropagation(); e.nativeEvent.stopPropagation();
    if (['ArrowRight', 'ArrowDown', 'PageDown', ' ', 'Enter'].includes(e.key)) go(1); else if (['ArrowLeft', 'ArrowUp', 'PageUp', 'Backspace'].includes(e.key)) go(-1); else if (e.key === 'Home') setK(0); else if (e.key === 'End') setK(pages.length - 1); else if (e.key === 'Escape') onClose(); else return;
    e.preventDefault();
  };
  const s = area ? Math.min((room[0] - 96) / area.w, (room[1] - 96) / area.h) : 1, name = frame?.extra?.name || (frame ? 'Frame' : d.board.name);
  return (
    <div ref={box} role='dialog' aria-modal aria-label={`Presenting ${d.board.name}`} tabIndex={-1} onKeyDown={key} onClick={(e) => go(e.clientX < innerWidth / 3 ? -1 : 1)} className='no-drag fixed inset-0 z-[120] flex items-center justify-center bg-background outline-none'>
      {area ? <div key={frame?.id || 'all'} className='pd-fade-in' style={{ width: area.w * s, height: area.h * s }}><div style={{ transform: `scale(${s})`, transformOrigin: '0 0' }}><Still d={d} rows={rows} area={area} zoom={s} /></div></div> : <span className='text-muted-foreground'>There is nothing on this board yet.</span>}
      <span role='status' className='absolute bottom-4 left-1/2 flex max-w-[80%] -translate-x-1/2 items-center gap-2 text-xs text-muted-foreground'><span className='truncate'>{name}</span>{pages.length > 1 && <span className='flex-none tabular-nums'>{at + 1} of {pages.length}</span>}</span>
    </div>
  );
}
