// The arrows between things. They are drawn by the board itself, from where both ends are right now, so they follow
// while something is dragged, and look the same when presented or exported.
import * as React from 'react';
import type { Placement } from '../api';
import { edgeAt, mid, type Box } from './shape';

type Line = { d: string; x: number; y: number; end: [number, number, number]; start: [number, number, number] };
export function lineOf(a: Box, b: Box, curve: boolean): Line {
  const p = edgeAt(a, mid(b)), q = edgeAt(b, mid(a)), turn = (x: number, y: number) => (Math.atan2(y, x) * 180) / Math.PI;
  if (!curve) { const t = turn(q.x - p.x, q.y - p.y); return { d: `M${p.x} ${p.y}L${q.x} ${q.y}`, x: (p.x + q.x) / 2, y: (p.y + q.y) / 2, end: [q.x, q.y, t], start: [p.x, p.y, t + 180] }; }
  // Bowed to one side, about a fifth of its length.
  const cx = (p.x + q.x) / 2 - (q.y - p.y) * 0.22, cy = (p.y + q.y) / 2 + (q.x - p.x) * 0.22;
  return { d: `M${p.x} ${p.y}Q${cx} ${cy} ${q.x} ${q.y}`, x: (p.x + 2 * cx + q.x) / 4, y: (p.y + 2 * cy + q.y) / 4, end: [q.x, q.y, turn(q.x - cx, q.y - cy)], start: [p.x, p.y, turn(p.x - cx, p.y - cy)] };
}
const Head = ({ at: [x, y, t], c }: { at: [number, number, number]; c: string }) => <path d='M-11 -6.5L0 0L-11 6.5' transform={`translate(${x} ${y}) rotate(${t})`} fill='none' stroke={c} strokeWidth={2.5} strokeLinecap='round' strokeLinejoin='round' />;

export function Arrows({ rows, at, picked = null, editing = null, faded, name, onPick, onEdit, onWords }: {
  rows: Placement[]; at: Map<string, Box>; picked?: string | null; editing?: string | null; faded?: (r: Placement) => boolean; name?: (id: string) => string;
  onPick?: (id: string) => void; onEdit?: (id: string) => void; onWords?: (id: string, words: string) => void;
}) {
  const live = !!onPick;
  return <>
    <svg className='pointer-events-none absolute left-0 top-0 overflow-visible' width='1' height='1' style={{ zIndex: 100000 }}>
      {rows.map((r) => {
        const x = r.extra!, a = at.get(x.from!), b = at.get(x.to!); if (!a || !b) return null;
        const l = lineOf(a, b, !!x.curve), c = x.colour || 'var(--muted-foreground)', on = picked === r.id, ends = x.ends || 'one';
        return (
          <g key={r.id} opacity={faded?.(r) ? 0.15 : 1} {...(live ? { role: 'button', tabIndex: 0, 'aria-pressed': on, 'aria-label': `Arrow from ${name?.(x.from!)} to ${name?.(x.to!)}${x.words ? `, ${x.words}` : ''}`, 'data-arrow': r.id, className: 'pd-board-arrow pointer-events-auto cursor-pointer outline-none', onClick: (e: React.MouseEvent) => { e.stopPropagation(); onPick!(r.id); }, onFocus: () => onPick!(r.id), onDoubleClick: (e: React.MouseEvent) => { e.stopPropagation(); onEdit!(r.id); }, onPointerDown: (e: React.PointerEvent) => e.stopPropagation() } : {})}>
            {live && <path d={l.d} fill='none' stroke='transparent' strokeWidth={18} pointerEvents='stroke' />}
            {on && <path d={l.d} fill='none' stroke='var(--heat-2)' strokeOpacity={0.45} strokeWidth={8} strokeLinecap='round' />}
            <path d={l.d} fill='none' stroke={c} strokeWidth={2.5} strokeLinecap='round' />
            {ends !== 'none' && <Head at={l.end} c={c} />}{ends === 'both' && <Head at={l.start} c={c} />}
          </g>
        );
      })}
    </svg>
    {rows.map((r) => {
      const x = r.extra!, a = at.get(x.from!), b = at.get(x.to!), open = editing === r.id; if (!a || !b || (!x.words && !open)) return null;
      const l = lineOf(a, b, !!x.curve), box = 'absolute w-max max-w-60 -translate-1/2 rounded-full border border-foreground/10 bg-background px-3 py-1 text-center text-sm font-medium';
      return open ? <input key={r.id} autoFocus defaultValue={x.words || ''} maxLength={120} aria-label='Words on the arrow' className={`${box} nodrag nopan pointer-events-auto w-48 outline-none ring-3 ring-ring/50`} style={{ left: l.x, top: l.y, zIndex: 100002 }}
          onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Enter') e.currentTarget.blur(); if (e.key === 'Escape') { e.currentTarget.value = x.words || ''; e.currentTarget.blur(); } }} onBlur={(e) => onWords!(r.id, e.target.value.trim())} />
        : <span key={r.id} onClick={() => onPick?.(r.id)} onDoubleClick={() => onEdit?.(r.id)} className={`${box} pd-board-small [overflow-wrap:anywhere] ${live ? 'pointer-events-auto cursor-pointer' : ''}`} style={{ left: l.x, top: l.y, zIndex: 100001, opacity: faded?.(r) ? 0.15 : 1 }}>{x.words}</span>;
    })}
  </>;
}
