// A board's rows as React Flow's nodes and back, and the small sums about boxes.
import type { Node } from '@xyflow/react';
// @ts-expect-error plain CommonJS file, bundled by Vite (see commonjsOptions in vite.config.mts)
import T from '../../../lib/tidy.js';
import type { BoardCard, BoardData, Item, PlacePatch, Placement } from '../api';
import { labelOf } from '../api';
import { shown } from '../secrets';
import { noteHeight } from '../NoteCard';

export const cardOf: (it: Item) => BoardCard = T.cardOf;
export const coloursIn: (it: Item) => string[] = T.coloursIn;
export const isTall: (it: Item) => boolean = T.isTall;
export const readingOrder: <B extends Box>(l: B[]) => B[] = T.readingOrder;
export const around: (l: Box[]) => Box = T.around;
export const FOLDED_NOTE = 48;

export type Box = { x: number; y: number; w: number; h: number };
export type Save = Item & { deletedAt?: string };
export type CardData = { row: Placement; it: Save | null; [k: string]: unknown };
export type BNode = Node<CardData>;

/** As big as it lands. A note is as tall as its words. */
export function firstSize(it: Item): { w: number; h: number } {
  const s = T.firstSize(it) as { w: number; h: number };
  return cardOf(it) === 'note' ? { w: s.w, h: noteHeight(it, s.w) } : s;
}
/** How tall it shows: a note follows its words until somebody gives it a height. */
export function heightOf(r: Placement, it: Save | null): number {
  if (r.type !== 'save' || !it || it.deletedAt || cardOf(it) !== 'note') return r.h;
  return r.extra?.folded ? FOLDED_NOTE : r.extra?.tall ? r.h : Math.round(noteHeight(it, r.w));
}
export const boxOf = (r: Placement, it: Save | null): Box => ({ x: r.x, y: r.y, w: r.w, h: heightOf(r, it) });

const WHAT: Record<BoardCard, string> = { picture: 'Picture', video: 'Video', sound: 'Sound', link: 'Link', colour: 'Colour', note: 'Note' };
export const nameOf = (r: Placement, it: Save | null): string => (r.type === 'frame' ? r.extra?.name || 'Frame' : r.type === 'text' ? r.extra?.words || 'Empty text' : !it ? 'No longer in your library' : shown(it, it.title) || WHAT[cardOf(it)]);
export const whatOf = (r: Placement, it: Save | null): string => (r.type === 'frame' ? 'Frame' : r.type === 'text' ? 'Text' : it ? `${it.masked ? 'Masked ' : ''}${it.masked ? WHAT[cardOf(it)].toLowerCase() : WHAT[cardOf(it)]}` : 'Save');

/** Frames and what is in no frame in reading order, and what is in a frame right behind it: the order Tab goes in. */
export function inOrder(d: BoardData): Placement[] {
  const at = (r: Placement) => ({ ...boxOf(r, r.save_id ? d.saves[r.save_id] : null), r }), real = d.placements.filter((r) => r.type !== 'arrow'), frames = new Set(real.filter((r) => r.type === 'frame').map((r) => r.id));
  const sorted = (l: Placement[]) => readingOrder(l.map(at)).map((b) => b.r);
  return sorted(real.filter((r) => !r.frame_id || !frames.has(r.frame_id))).flatMap((r) => (r.type === 'frame' ? [r, ...sorted(real.filter((x) => x.frame_id === r.id))] : [r]));
}

const kept = new WeakMap<Placement, { it: Save | null; data: CardData }>();
export function toNodes(d: BoardData, picked: Set<string>, had: Map<string, BNode>): BNode[] {
  const order = inOrder(d), rank = new Map([...order].sort((a, b) => (a.layer < b.layer ? -1 : 1)).map((r, k) => [r.id, k])), rows = new Map(order.map((r) => [r.id, r]));
  return order.map((r) => {
    const it = r.save_id ? d.saves[r.save_id] ?? null : null, f = r.frame_id ? rows.get(r.frame_id) : undefined, b = boxOf(r, it), was = had.get(r.id);
    let data = kept.get(r)?.it === it ? kept.get(r)!.data : undefined; if (!data) { data = { row: r, it }; kept.set(r, { it, data }); }
    return {
      id: r.id, type: r.type, data, position: { x: r.x - (f?.x || 0), y: r.y - (f?.y || 0) }, parentId: f?.id,
      // A text is as big as its words, so it is measured instead.
      ...(r.type === 'text' ? { measured: was?.measured ?? { width: r.w, height: r.h } } : { width: b.w, height: b.h, measured: { width: b.w, height: b.h } }),
      zIndex: r.type === 'frame' ? 0 : 1 + (rank.get(r.id) || 0), selected: picked.has(r.id), connectable: false,
      ariaLabel: `${whatOf(r, it)}, ${nameOf(r, it)}${f ? `, in ${nameOf(f, null)}` : ''}`,
    };
  });
}
/** Keeps the row (and so its card) for everything that is the same as before: only what changed is drawn again. */
export function settle(was: BoardData | null, now: BoardData): BoardData {
  if (!was) return now;
  const old = new Map(was.placements.map((r) => [r.id, r])), same = (a: unknown, b: unknown) => a === b || JSON.stringify(a) === JSON.stringify(b);
  for (const k of Object.keys(now.saves)) if (was.saves[k] && same(was.saves[k], now.saves[k])) now.saves[k] = was.saves[k];
  return { ...now, placements: now.placements.map((r) => { const o = old.get(r.id); return o && same(o, r) ? o : r; }) };
}

/** Where everything is right now, on the board itself (a node in a frame counts from the frame). */
export function boxesOf(nodes: BNode[]): Map<string, Box> {
  const by = new Map(nodes.map((n) => [n.id, n])), out = new Map<string, Box>();
  for (const n of nodes) { const p = n.parentId ? by.get(n.parentId) : undefined; out.set(n.id, { x: n.position.x + (p?.position.x || 0), y: n.position.y + (p?.position.y || 0), w: n.width ?? n.measured?.width ?? n.data.row.w, h: n.height ?? n.measured?.height ?? n.data.row.h }); }
  return out;
}
const shared = (a: Box, b: Box) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
/** B8: the frame it is in, when more than half of it is inside one. The smallest, if they lie over each other. */
export function frameFor(b: Box, frames: { id: string; box: Box }[]): string | null {
  return frames.filter((f) => shared(b, f.box) > (b.w * b.h) / 2).sort((x, y) => x.box.w * x.box.h - y.box.w * y.box.h)[0]?.id ?? null;
}
/** What moved or was resized since main last told us, as one change. `settled`: these look for the frame they are in now. */
export function moved(nodes: BNode[], settled: Set<string>): PlacePatch[] {
  const at = boxesOf(nodes), frames = nodes.filter((n) => n.type === 'frame').map((n) => ({ id: n.id, box: at.get(n.id)! })), out: PlacePatch[] = [], differs = (a: number, b: number) => Math.abs(a - b) > 0.02;
  const resized = new Set(frames.filter((f) => { const r = nodes.find((n) => n.id === f.id)!.data.row; return differs(f.box.w, r.w) || differs(f.box.h, r.h); }).map((f) => f.id));
  for (const n of nodes) {
    const { row, it } = n.data, b = at.get(n.id)!, was = boxOf(row, it), p: PlacePatch = { id: n.id };
    if (differs(b.x, was.x) || differs(b.y, was.y)) Object.assign(p, { x: b.x, y: b.y });
    if (n.type !== 'text' && (differs(b.w, was.w) || differs(b.h, was.h))) { Object.assign(p, { w: b.w, h: b.h }); if (it && cardOf(it) === 'note' && !row.extra?.folded && differs(b.h, was.h)) p.extra = { tall: true }; }
    if (n.type !== 'frame' && ((settled.has(n.id) && !(n.parentId && settled.has(n.parentId))) || resized.size)) { const f = frameFor(b, frames); if (f !== (row.frame_id || null)) p.frame_id = f; }
    if (Object.keys(p).length > 1) { if (n.type === 'text') Object.assign(p, { w: b.w, h: b.h }); out.push(p); }
  }
  return out;
}

// ---------- snapping ----------
export type Guide = { x?: number; y?: number; from: number; to: number };
const edges = (b: Box) => [[b.x, b.x + b.w / 2, b.x + b.w], [b.y, b.y + b.h / 2, b.y + b.h]];
/** How far to nudge `b` so an edge or its middle lines up with one of `others`, and the lines to show. `near`: how close counts. */
export function snap(b: Box, others: Box[], near: number): { dx: number; dy: number; guides: Guide[] } {
  const mine = edges(b), best = [near, near], by = [0, 0];
  for (const o of others) { const theirs = edges(o); for (const k of [0, 1]) for (const m of mine[k]) for (const t of theirs[k]) { const d = t - m; if (Math.abs(d) < best[k]) { best[k] = Math.abs(d); by[k] = d; } } }
  const at = { ...b, x: b.x + by[0], y: b.y + by[1] }, now = edges(at), guides: Guide[] = [];
  for (const k of [0, 1]) if (best[k] < near) for (const m of now[k]) {
    const l = others.filter((o) => edges(o)[k].some((t) => Math.abs(t - m) < 0.01)); if (!l.length) continue;
    const a = around([at, ...l]); guides.push(k ? { y: m, from: a.x, to: a.x + a.w } : { x: m, from: a.y, to: a.y + a.h });
  }
  return { dx: by[0], dy: by[1], guides };
}

/** Where the line between two middles leaves a box. */
export function edgeAt(b: Box, to: { x: number; y: number }, gap = 6) {
  const cx = b.x + b.w / 2, cy = b.y + b.h / 2, dx = to.x - cx, dy = to.y - cy, w = b.w / 2 + gap, h = b.h / 2 + gap;
  if (!dx && !dy) return { x: cx, y: cy };
  const k = Math.min(1, 1 / Math.max(Math.abs(dx) / w, Math.abs(dy) / h));
  return { x: cx + dx * k, y: cy + dy * k };
}
export const mid = (b: Box) => ({ x: b.x + b.w / 2, y: b.y + b.h / 2 });
export const overlaps = (a: Box, b: Box) => shared(a, b) > 0;
export const collName = (c: string) => labelOf(c);
