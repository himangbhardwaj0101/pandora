// Comments on a save: about all of it, or about a part of the picture marked with a box.
// The boxes lie over the picture (CommentLayer) and the words are listed in Details
// (CommentList); both read the same state, so pointing at one lights the other.
import * as React from 'react';
import { api, errText, relTime, type Comment, type Item } from './api';
import { ArrowUpIcon, DeleteIcon, EditIcon, HideIcon, ShowIcon } from './icons';
import { shown } from './secrets';
import type { Toast } from './pieces';
import { Button } from '@/components/ui/button';

type Box = [number, number, number, number]; // left, top, width, height, out of 1
export type Comments = ReturnType<typeof useComments>;
const LEAST = 0.02;

export function useComments(it: Item, { can, reveal, showToast }: { can: boolean; reveal: boolean; showToast: (t: Toast) => void }) {
  const [mode, setMode] = React.useState(false); // drawing a box
  const [draft, setDraft] = React.useState<Box | null>(null); // drawn, being written about
  const [sel, setSel] = React.useState<string | null>(null);
  const [edit, setEdit] = React.useState<string | null>(null);
  const [hot, setHot] = React.useState<string | null>(null);
  const [hidden, setHidden] = React.useState(false);
  React.useEffect(() => { setMode(false); setDraft(null); setSel(null); setEdit(null); setHot(null); }, [it.id]);
  React.useEffect(() => { if (!can) { setMode(false); setDraft(null); setSel(null); } }, [can]);
  const fail = (e: unknown) => showToast({ kind: 'bad', text: 'Couldn’t save that comment', sub: errText(e) });
  const boxed = it.comments.filter((c) => c.box);

  return {
    it, can, reveal, mode, draft, sel, edit, hot, hidden, boxed, setDraft, setSel: (at: string | null) => { setSel(at); setEdit(null); setDraft(null); if (at) setMode(false); }, setEdit, setHot, setHidden, setMode,
    toggle: () => { if (!can) return; setMode(!mode); setDraft(null); setSel(null); setEdit(null); setHidden(false); },
    // Esc backs out one step at a time; false when there was nothing to back out of.
    back: () => { if (edit) { setEdit(null); return true; } if (draft) { setDraft(null); return true; } if (mode) { setMode(false); return true; } if (sel) { setSel(null); return true; } return false; },
    numberOf: (c: Comment) => boxed.indexOf(c) + 1,
    add: async (text: string, box?: Box) => { try { const r = await api.addComment(it.id, text, box); setDraft(null); setMode(false); if (box) setSel(r.comments[r.comments.length - 1].at); } catch (e) { fail(e); } },
    save: async (at: string, text: string) => { try { await api.updateComment(it.id, at, { text }); setEdit(null); } catch (e) { fail(e); } },
    move: (at: string, box: Box) => { api.updateComment(it.id, at, { box }).catch(fail); },
    remove: async (c: Comment) => {
      setSel(null); setEdit(null); setHot(null);
      try { await api.deleteComment(it.id, c.at); } catch (e) { fail(e); return; }
      showToast({ kind: 'info', text: 'Comment deleted', action: 'Undo', act: () => { api.addComment(it.id, c.text, c.box, c.at); }, ms: 6000 });
    },
  };
}

// The words, while they are being written. Enter saves, Shift Enter starts a new line.
function Write({ text = '', label, onSave, onCancel }: { text?: string; label: string; onSave: (t: string) => void; onCancel: () => void }) {
  const [v, setV] = React.useState(text);
  const ref = React.useRef<HTMLTextAreaElement>(null);
  React.useEffect(() => { const el = ref.current; if (!el) return; el.focus({ preventScroll: true }); el.setSelectionRange(el.value.length, el.value.length); }, []);
  const save = () => { const t = v.trim(); if (!t) return; if (t === text) onCancel(); else onSave(t); };
  return (
    <>
      <textarea ref={ref} rows={1} value={v} maxLength={2000} aria-label={label} placeholder='Say something about this part' onChange={(e) => setV(e.target.value)}
        onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); save(); } if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); e.nativeEvent.stopPropagation(); onCancel(); } }}
        className='pd-thin block max-h-32 w-full resize-none bg-transparent pr-2 text-sm leading-5 outline-none [field-sizing:content] placeholder:text-muted-foreground' />
      <div className='mt-1.5 flex h-8 items-center gap-2'>
        <span className='flex-1 text-xs text-muted-foreground'>Enter to save, Esc to cancel</span>
        <Button size='icon-sm' className='rounded-full' variant={v.trim() ? 'default' : 'secondary'} disabled={!v.trim()} aria-label='Save comment' title='Save' onClick={save}><ArrowUpIcon /></Button>
      </div>
    </>
  );
}

function Foot({ c, cm }: { c: Comment; cm: Comments }) {
  const b = 'size-7 rounded-full text-muted-foreground hover:text-foreground';
  return (
    <div className='mt-1 flex h-8 items-center gap-0.5'>
      <span className='flex-1 text-xs text-muted-foreground'>{relTime(c.at)}</span>
      {(!cm.it.masked || cm.reveal) && <Button variant='ghost' size='icon-sm' className={b} aria-label='Edit comment' title='Edit' onClick={() => { cm.setHot(null); cm.setEdit(c.at); }}><EditIcon /></Button>}
      <Button variant='ghost' size='icon-sm' className={b} aria-label='Delete comment' title='Delete' onClick={() => cm.remove(c)}><DeleteIcon /></Button>
    </div>
  );
}

const Num = ({ n, className = '' }: { n: number; className?: string }) => <span aria-hidden className={`flex h-[22px] min-w-[22px] flex-none items-center justify-center rounded-full bg-[var(--heat-1)] px-1.5 text-xs font-semibold leading-none tabular-nums text-white ${className}`}>{n}</span>;

type Grip = 'move' | 'new' | 'nw' | 'ne' | 'sw' | 'se';
// Where a box ends up when the pointer has gone (dx, dy) from where it was pressed.
function drag(b: Box, grip: Grip, dx: number, dy: number): Box {
  const in1 = (n: number) => Math.min(1, Math.max(0, n));
  if (grip === 'move') return [Math.min(1 - b[2], Math.max(0, b[0] + dx)), Math.min(1 - b[3], Math.max(0, b[1] + dy)), b[2], b[3]];
  // the corner that stays, and the one that follows the pointer
  const w = grip === 'nw' || grip === 'sw', n = grip === 'nw' || grip === 'ne';
  const fx = w ? b[0] + b[2] : b[0], fy = n ? b[1] + b[3] : b[1];
  const x = in1((w ? b[0] : b[0] + b[2]) + dx), y = in1((n ? b[1] : b[1] + b[3]) + dy);
  return [Math.min(fx, x), Math.min(fy, y), Math.abs(x - fx), Math.abs(y - fy)];
}

// Lies exactly over the picture.
export function CommentLayer({ cm }: { cm: Comments }) {
  const root = React.useRef<HTMLDivElement>(null);
  const [live, setLive] = React.useState<{ at: string | null; box: Box } | null>(null); // a box under the pointer
  const [size, setSize] = React.useState<[number, number]>([0, 0]);
  React.useLayoutEffect(() => {
    const el = root.current; if (!el) return;
    const ro = new ResizeObserver(() => setSize([el.clientWidth, el.clientHeight])); ro.observe(el); setSize([el.clientWidth, el.clientHeight]);
    return () => ro.disconnect();
  }, []);
  React.useEffect(() => { setLive(null); }, [cm.it.comments]);
  if (!cm.can) return <div ref={root} hidden />;

  const start = (e: React.PointerEvent, at: string | null, from: Box, grip: Grip) => {
    if (e.button !== 0) return;
    e.preventDefault(); e.stopPropagation();
    const r = root.current!.getBoundingClientRect(), x0 = e.clientX, y0 = e.clientY;
    let box = from, moved = false;
    const go = (ev: PointerEvent) => {
      if (!moved && Math.hypot(ev.clientX - x0, ev.clientY - y0) < 4) return;
      moved = true; box = drag(from, grip, (ev.clientX - x0) / r.width, (ev.clientY - y0) / r.height); setLive({ at, box });
    };
    const end = () => {
      window.removeEventListener('pointermove', go); window.removeEventListener('pointerup', end); window.removeEventListener('pointercancel', end);
      const kept = !!at && moved && box[2] >= LEAST && box[3] >= LEAST;
      if (!kept) setLive(null); // a moved box stays put until the library answers
      if (grip === 'new') {
        // a plain click marks a small square around the spot
        if (!moved) { const w = Math.min(1, 96 / r.width), h = Math.min(1, 96 / r.height); box = drag([from[0] - w / 2, from[1] - h / 2, w, h], 'move', 0, 0); }
        if (box[2] >= LEAST && box[3] >= LEAST) cm.setDraft(box);
      } else if (!moved) { if (at) cm.setSel(cm.sel === at && grip === 'move' ? null : at); }
      else if (kept) cm.move(at!, box);
      else if (!at && box[2] >= LEAST && box[3] >= LEAST) cm.setDraft(box);
    };
    window.addEventListener('pointermove', go); window.addEventListener('pointerup', end); window.addEventListener('pointercancel', end);
  };
  const draw = (e: React.PointerEvent) => {
    if (!cm.mode || cm.draft) return;
    const r = root.current!.getBoundingClientRect();
    start(e, null, [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height, 0, 0], 'new');
  };

  const picked = cm.boxed.find((c) => c.at === cm.sel);
  const boxOf = (c: Comment) => (live && live.at === c.at ? live.box : (c.box as Box));
  const fresh = live && live.at === null ? live.box : cm.draft;
  const focus = fresh ?? (picked ? boxOf(picked) : null);
  const pc = (n: number) => `${n * 100}%`;
  const place = (b: Box) => ({ left: pc(b[0]), top: pc(b[1]), width: pc(b[2]), height: pc(b[3]) });
  // The words sit above their box, else below it, else beside it: over the picture's edge if need be, never off the page.
  const W = 300;
  const pop = focus && !live && (() => {
    const top = focus[1] * size[1], bottom = (focus[1] + focus[3]) * size[1];
    const r = root.current!.getBoundingClientRect(), page = root.current!.closest('.pd-page-body')!.firstElementChild!.getBoundingClientRect();
    const west = page.left - r.left + 12, east = page.right - r.left - 12, north = page.top - r.top + 12, south = page.bottom - r.top - 12;
    const bl = focus[0] * size[0], br = (focus[0] + focus[2]) * size[0];
    const left = Math.max(west, Math.min(Math.max(0, bl), Math.max(0, size[0] - W), east - W));
    return top - north > 110 ? { left, bottom: size[1] - top + 12 } : south - bottom > 110 ? { left, top: bottom + 12 }
      : east - br > W ? { left: br + 14, top: Math.max(north, top) } : bl - west > W ? { left: bl - W - 14, top: Math.max(north, top) } : { left: left + 12, bottom: size[1] - bottom + 12 };
  })();
  const Corners = ({ at, box }: { at: string | null; box: Box }) => <>{(['nw', 'ne', 'sw', 'se'] as const).map((g) => (
    <span key={g} data-corner={g} onPointerDown={(e) => start(e, at, box, g)} className={`pointer-events-auto absolute flex size-5 touch-none items-center justify-center ${g[0] === 'n' ? '-top-2.5' : '-bottom-2.5'} ${g[1] === 'w' ? '-left-2.5' : '-right-2.5'} ${g === 'nw' || g === 'se' ? 'cursor-nwse-resize' : 'cursor-nesw-resize'}`}>
      {(g !== 'nw' || at === null) && <span className='size-2.5 rounded-full bg-white shadow-[0_0_0_1.5px_var(--heat-1),0_1px_4px_rgb(0_0_0/.4)]' />}
    </span>
  ))}</>;
  const lit = 'shadow-[0_0_0_2px_#fff,0_0_0_3.5px_var(--heat-1),0_8px_28px_rgb(0_0_0/.35)]';

  return (
    <div ref={root} data-comments onPointerDown={draw} className={`absolute inset-0 z-[3] rounded-2xl ${cm.mode && !cm.draft ? 'cursor-crosshair touch-none shadow-[0_0_0_1.5px_var(--heat-2),0_0_0_6px_color-mix(in_oklch,var(--heat-2)_16%,transparent)]' : 'pointer-events-none'}`}>
      {focus && <span aria-hidden className='pd-fade-in absolute inset-0 overflow-hidden rounded-2xl'><span className='absolute rounded-xl shadow-[0_0_0_4000px_rgb(0_0_0/.42)]' style={place(focus)} /></span>}
      {!cm.hidden && cm.boxed.map((c) => {
        const on = cm.sel === c.at, hot = on || cm.hot === c.at, b = boxOf(c);
        return (
          <div key={c.at} className={`absolute transition-opacity duration-150 ${focus && !on ? 'opacity-35' : ''}`} style={{ ...place(b), zIndex: hot ? 2 : 1 }} onMouseEnter={() => cm.setHot(c.at)} onMouseLeave={() => cm.setHot(null)}>
            <button type='button' aria-label={`Comment ${cm.numberOf(c)}: ${shown(cm.it, c.text, cm.reveal)}`} aria-pressed={on} onPointerDown={(e) => { if (!cm.mode) start(e, c.at, b, 'move'); }}
              onClick={(e) => { if (e.detail === 0) cm.setSel(on ? null : c.at); }}
              onKeyDown={(e) => { const d = ({ ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] } as Record<string, number[]>)[e.key]; if (!d || !on) return; e.preventDefault(); cm.move(c.at, drag(b, 'move', d[0] * 0.01, d[1] * 0.01)); }}
              className={`absolute inset-0 size-full touch-none rounded-xl outline-none transition-shadow focus-visible:ring-3 focus-visible:ring-ring/50 ${cm.mode ? '' : 'pointer-events-auto'} ${on ? 'cursor-move' : 'cursor-pointer'} ${hot ? lit : 'shadow-[0_0_0_1.5px_rgb(255_255_255/.62),0_0_0_2.5px_rgb(0_0_0/.28),inset_0_0_0_1px_rgb(0_0_0/.18)]'}`} />
            <Num n={cm.numberOf(c)} className='pointer-events-none absolute left-0 top-0 -translate-x-1/2 -translate-y-1/2 shadow-[0_0_0_2px_#fff,0_2px_8px_rgb(0_0_0/.4)]' />
            {on && !cm.mode && <Corners at={c.at} box={b} />}
          </div>
        );
      })}
      {fresh && <div className={`absolute z-[3] rounded-xl ${lit}`} style={place(fresh)}>{!live && <><span onPointerDown={(e) => start(e, null, fresh, 'move')} className='pointer-events-auto absolute inset-0 cursor-move touch-none' /><Corners at={null} box={fresh} /></>}</div>}
      {pop && (cm.draft || picked) && (
        <div key={cm.draft ? 'new' : picked!.at} role='group' data-comment-pop aria-label={cm.draft ? 'New comment' : `Comment ${cm.numberOf(picked!)}`} onPointerDown={(e) => e.stopPropagation()} style={{ ...pop, width: W }}
          className='pd-fade-in pointer-events-auto absolute z-[4] cursor-auto rounded-[22px] border border-foreground/10 bg-popover pb-2 pl-4 pr-2 pt-3.5 shadow-xl ring-1 ring-black/50'>
          {cm.draft ? <Write label='Comment on this part' onSave={(t) => cm.add(t, cm.draft!)} onCancel={() => cm.back()} />
            : cm.edit === picked!.at ? <Write label='Edit comment' text={picked!.text} onSave={(t) => cm.save(picked!.at, t)} onCancel={() => cm.setEdit(null)} />
            : <><p className='pd-thin m-0 max-h-32 overflow-y-auto whitespace-pre-wrap pr-3 text-sm leading-5 [overflow-wrap:anywhere]'>{shown(cm.it, picked!.text, cm.reveal)}</p><Foot c={picked!} cm={cm} /></>}
        </div>
      )}
    </div>
  );
}

export function CommentList({ cm }: { cm: Comments }) {
  const { it } = cm;
  const list = React.useRef<HTMLDivElement>(null);
  // Picking a box brings its words into view.
  React.useEffect(() => { if (cm.sel) list.current?.querySelector(`[data-at="${cm.sel}"]`)?.scrollIntoView({ block: 'nearest' }); }, [cm.sel]);
  return (
    <div ref={list} className='flex flex-col gap-2.5'>
      <div className='flex h-6 items-center gap-1'>
        <span className='flex-1 text-xs text-muted-foreground'>Comments</span>
        {it.comments.length > 0 && <span className='text-xs tabular-nums text-muted-foreground'>{it.comments.length}</span>}
        {cm.can && cm.boxed.length > 0 && <Button variant='ghost' size='icon-xs' className='-mr-1 rounded-full text-muted-foreground' aria-label={cm.hidden ? 'Show boxes on the picture' : 'Hide boxes on the picture'} title={cm.hidden ? 'Show boxes on the picture' : 'Hide boxes on the picture'} onClick={() => { cm.setSel(null); cm.setHidden(!cm.hidden); }}>{cm.hidden ? <HideIcon /> : <ShowIcon />}</Button>}
      </div>
      {it.comments.map((c) => {
        const n = cm.numberOf(c), on = cm.sel === c.at, words = shown(it, c.text, cm.reveal);
        // written in the picture's own bubble while its box is picked
        const writing = cm.edit === c.at && !(on && cm.can);
        return (
          <div key={c.at} data-at={c.at} data-comment onMouseEnter={() => n && cm.setHot(c.at)} onMouseLeave={() => cm.setHot(null)}
            className={`scroll-mb-24 scroll-mt-4 rounded-2xl border pb-1 pl-3.5 pr-1.5 pt-3 transition-colors ${on ? 'border-[color-mix(in_oklch,var(--heat-2)_45%,transparent)]' : 'border-transparent'} ${on || cm.hot === c.at ? 'bg-muted' : 'bg-muted/50'}`}>
            {writing ? <Write label='Edit comment' text={c.text} onSave={(t) => cm.save(c.at, t)} onCancel={() => cm.setEdit(null)} /> : <>
              {n > 0 && cm.can
                ? <button type='button' title='Show on the picture' aria-pressed={on} onClick={() => { cm.setHidden(false); cm.setSel(on ? null : c.at); }} className='flex w-full gap-2.5 rounded-lg pr-2 text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50'><span className='sr-only'>Comment on the picture</span><Num n={n} className='-mt-px' /><span className='min-w-0 whitespace-pre-wrap text-sm leading-5 [overflow-wrap:anywhere]'>{words}</span></button>
                : <p className='m-0 whitespace-pre-wrap pr-2 text-sm leading-5 [overflow-wrap:anywhere]'>{words}</p>}
              <Foot c={c} cm={cm} />
            </>}
          </div>
        );
      })}
      {it.comments.length === 0 && <p className='m-0 text-sm leading-5 text-muted-foreground'>{cm.can ? <>None yet. Press <kbd className='font-sans text-foreground'>C</kbd> and drag over a part of the picture, or write one below.</> : 'None yet. Write one below.'}</p>}
    </div>
  );
}
