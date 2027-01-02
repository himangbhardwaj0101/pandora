// Putting saves into collections and taking them out, the same from a drag, the M menu, a key or a right-click.
// Every one of them is one step that Ctrl Z takes back.
import * as React from 'react';
import { api, errText, isIn, labelOf, takes, UNSORTED, type Item } from './api';
import { RemoveAsk } from './CollectionBar';
import { shown } from './secrets';
import { type Toast } from './pieces';

const saves = (n: number) => `${n} save${n === 1 ? '' : 's'}`;
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
/** The newest thing that can be undone, right after doing it. */
export const didNow = () => api.lastDid().then((d) => d?.id ?? null);
export const undoIt = (id: number | null) => { if (id) void api.undo(id); };

/** It is there already: its card lights up for a moment. */
export function flash(ids: string[]) {
  for (const id of ids.slice(0, 40)) {
    const card = document.querySelector<HTMLElement>(`[data-save="${CSS.escape(id)}"]`)?.closest('article'); if (!card) continue;
    const ring = [{ outline: '3px solid var(--ring)', outlineOffset: '2px' }, { outline: '3px solid transparent', outlineOffset: calm() ? '2px' : '8px' }];
    card.animate(ring, { duration: 900, easing: 'ease-out' });
  }
}

export function useMoves({ all, showToast, onAsk }: { all: Item[]; showToast: (t: Toast) => void; /** while it asks */ onAsk?: (on: boolean) => void }) {
  const now = React.useRef(all); now.current = all;
  const [ask, setAsk] = React.useState<{ n: number; boards: number; go: () => void } | null>(null);
  React.useEffect(() => { if (!ask) return; onAsk?.(true); return () => onAsk?.(false); }, [!!ask]); // eslint-disable-line react-hooks/exhaustive-deps
  const name = (ids: string[]) => { const it = ids.length === 1 && now.current.find((i) => i.id === ids[0]); return it ? shown(it, it.title) || undefined : undefined; };
  const say = async (text: string, ids: string[]) => { const did = await didNow(); showToast({ kind: 'ok', text, sub: name(ids), action: 'Undo', act: () => undoIt(did) }); };
  const bad = (e: unknown) => showToast({ kind: 'bad', text: 'Couldn’t move that', sub: errText(e) });
  // Out of a collection means off its boards as well, so a save that is on one asks first.
  const offBoards = async (from: string, ids: string[], go: () => void, only = false) => { const n = await api.collections.onBoards(from, ids, only).catch(() => 0); if (n) setAsk({ n: ids.length, boards: n, go }); else go(); };

  /** Into a collection: from another one when `from` says which, or as well. */
  const put = async (ids: string[], to: string, from: string | null = null) => {
    if (!ids.length) return;
    if (to !== UNSORTED && !takes(to)) { showToast({ kind: 'info', text: `${labelOf(to)} fills itself`, sub: 'Its rule decides what is in it.' }); return; }
    const its = now.current.filter((i) => ids.includes(i.id)), what = ids.length === 1 ? '' : ` ${saves(ids.length)}`;
    try {
      if (to === UNSORTED) {
        if (!its.some((i) => i.collections.length)) { flash(ids); showToast({ kind: 'info', text: 'Already in Unsorted', ms: 2600 }); return; }
        const boards = (await Promise.all([...new Set(its.flatMap((i) => i.collections))].map((c) => api.collections.onBoards(c, ids, true).catch(() => 0)))).reduce((a, b) => a + b, 0);
        const go = async () => { try { await api.collections.unsort(ids); await say(`Moved${what} to Unsorted`, ids); } catch (e) { bad(e); } };
        if (boards) setAsk({ n: ids.length, boards, go }); else await go(); return;
      }
      const there = its.filter((i) => i.collections.includes(to)).map((i) => i.id);
      if (from && from !== UNSORTED && from !== to && takes(from) && its.some((i) => i.collections.some((c) => c !== to && isIn(c, from)))) {
        await offBoards(from, ids, async () => { try { await api.collections.move(from, to, ids); await say(`Moved${what} to ${labelOf(to)}`, ids); } catch (e) { bad(e); } }); return;
      }
      if (there.length === ids.length) { flash(there); showToast({ kind: 'info', text: `Already in ${labelOf(to)}`, sub: name(ids), ms: 2600 }); return; }
      const added = await api.collections.add(to, ids);
      if (there.length) flash(there);
      await say(`Added${ids.length === 1 ? '' : ` ${saves(added.length)}`} to ${labelOf(to)}`, ids);
    } catch (e) { bad(e); }
  };
  const takeOut = (ids: string[], from: string) => offBoards(from, ids, async () => {
    try { await api.collections.remove(from, ids); await say(`Removed${ids.length === 1 ? '' : ` ${saves(ids.length)}`} from ${labelOf(from)}`, ids); } catch (e) { bad(e); }
  });
  /** A box ticked or unticked in a menu: quietly, since the menu shows it. */
  const tick = (ids: string[], c: string, on: boolean) => { if (on) api.collections.add(c, ids).catch(bad); else void offBoards(c, ids, () => { api.collections.remove(c, ids, true).catch(bad); }, true); };
  const dialog = <RemoveAsk ask={ask} onNo={() => setAsk(null)} onYes={() => { const a = ask; setAsk(null); a?.go(); }} />;
  return { put, takeOut, tick, dialog };
}

/** Where a dragged save would land in the grid: beside the card under the pointer, before or after it. */
export type Gap = { id: string; after: boolean; x: number; y: number; h: number };
export function gapAt(e: React.DragEvent, dragged: string[]): Gap | null {
  const card = (e.target as Element).closest?.('article'), id = card?.querySelector<HTMLElement>('[data-save]')?.dataset.save;
  if (!card || !id || dragged.includes(id)) return null;
  const r = card.getBoundingClientRect(), after = e.clientX > r.left + r.width / 2;
  return { id, after, x: after ? r.right + 8 : r.left - 8, y: r.top, h: r.height };
}
export const GapLine = ({ gap }: { gap: Gap | null }) => (gap ? <span aria-hidden className='pd-heat pointer-events-none fixed z-[60] w-1 rounded-full' style={{ left: gap.x - 2, top: gap.y, height: gap.h }} /> : null);
