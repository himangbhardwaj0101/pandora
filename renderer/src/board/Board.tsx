// A board: a collection's saves on an endless canvas. Main keeps what is where (lib/boards.js) and every open copy of the
// board draws that; here is only what the hand does. The rules (B1 to B17) are in docs/board.md.
import * as React from 'react';
import { flushSync } from 'react-dom';
import { Background, BackgroundVariant, MiniMap, ReactFlow, ReactFlowProvider, SelectionMode, ViewportPortal, useReactFlow, useViewportStore, type NodeChangeset } from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { announce } from '../announce';
import { api, errText, labelOf, type BoardData, type Item, type PinState, type PlaceExtra, type PlacePatch } from '../api';
import { AddIcon, ArrowToolIcon, BoardIcon, ChevronDownIcon, ChevronRightIcon, CloseIcon, CommentIcon, DownloadIcon, FitIcon, FrameToolIcon, MinusIcon, OutlineIcon, PinIcon, PointerIcon, PresentIcon, RedoIcon, SearchIcon, SettingsIcon, StackIcon, TagIcon, TextToolIcon, TidyIcon, UndoIcon, UnpinIcon } from '../icons';
import { caps } from '../keymap';
import { copiedFiles, dupeOf, keeps, letGo, saveFile, stopSound, toggleSound } from '../media';
import { copyText, searchable, type Toast } from '../pieces';
import { askTags } from '../TagPieces';
import { isLite } from '../theme';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuCheckboxItem, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuLabel, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuSeparator, DropdownMenuShortcut, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Arrows } from './Arrows';
import { codeOf } from './Face';
import { flip, frameOf, stopAll } from './Film';
import { ActsContext, EditingContext, FAR, nodeTypes, type Acts } from './nodes';
import { DRAG, Panel } from './Panel';
import { prefsNow, setPrefs, usePrefs } from './prefs';
import { around, boxesOf, cardOf, coloursIn, firstSize, frameFor, mid, moved, nameOf, overlaps, settle, snap, toNodes, type BNode, type Box, type Guide } from './shape';
import { framesOf, Present } from './Still';
import { ArrowBar, BAR, Crop, ItemBar, Line, Slide, Tool, type BarActs } from './tools';

const keysOf = (s: string) => caps(s).join(' ');
type ToolId = 'select' | 'frame' | 'text' | 'arrow' | 'comment' | 'labels';
const TOOLS: [ToolId, string, string, React.ElementType][] = [['select', 'Select', 'V', PointerIcon], ['frame', 'Frame', 'F', FrameToolIcon], ['text', 'Text', 'T', TextToolIcon], ['arrow', 'Arrow', 'A', ArrowToolIcon], ['comment', 'Comment', 'C', CommentIcon], ['labels', 'Labels', 'L', TagIcon]];
const SNAP = 8, MANY = 100, WAIT = 300;
const calm = () => isLite() || matchMedia('(prefers-reduced-motion: reduce)').matches;
const typing = () => { const e = document.activeElement as HTMLElement | null; return !!e && (/^(INPUT|TEXTAREA)$/.test(e.tagName) ? (e as HTMLInputElement).type !== 'range' : e.isContentEditable); };
const inFront = () => !!document.querySelector('[role=dialog],[role=alertdialog],[role=menu],[role=listbox]');

export type BoardProps = { id: string; /** on its own, on top of other apps */ pinned?: boolean; /** a save opened from it is in front: no keys */ asleep?: boolean; /** the way back, in the page's header */ crumbs?: (here: React.ReactNode) => React.ReactNode; headClass?: string; onOpen?: (save: string) => void; onGone?: () => void; /** "Open a collection", on an empty board */ onCollection?: () => void; toast: (t: Toast) => void };
export const Board = (p: BoardProps) => <ReactFlowProvider key={p.id}><Canvas {...p} /></ReactFlowProvider>;

function Canvas({ id, pinned = false, asleep = false, crumbs, headClass = '', onOpen, onGone, onCollection, toast }: BoardProps) {
  const flow = useReactFlow<BNode>(), root = React.useRef<HTMLDivElement>(null), prefs = usePrefs();
  const [d, setD] = React.useState<BoardData | null>(null), [nodes, setNodes] = React.useState<BNode[]>([]), [gone, setGone] = React.useState(false);
  const [tool, setTool] = React.useState<ToolId>('select'), [arrow, setArrow] = React.useState<string | null>(null), [editing, setEditing] = React.useState<string | null>(null);
  const [guides, setGuides] = React.useState<Guide[]>([]), [cropping, setCropping] = React.useState<string | null>(null), [presenting, setPresenting] = React.useState<{ from?: string } | null>(null);
  const [panel, setPanel] = React.useState<'left' | 'outline' | null>(null), [find, setFind] = React.useState<string | null>(null), [hit, setHit] = React.useState(0), [pin, setPin] = React.useState<PinState>({ mode: 'off', visible: 1 });
  const [remark, setRemark] = React.useState<{ id: string; at: DOMRect } | null>(null), [busy, setBusy] = React.useState('');
  const far = useViewportStore((s) => s.transform[2] < FAR);
  const now = React.useRef({ d, nodes, arrow, tool }); now.current = { d, nodes, arrow, tool };
  const say = React.useRef({ toast, onOpen, onGone }); say.current = { toast, onOpen, onGone };
  const fail = (e: unknown) => say.current.toast({ kind: 'bad', text: 'That didn’t work', sub: errText(e) });

  // ---------- what main says ----------
  // While something is held, news waits; and an answer that was asked for before our last change is asked for again.
  const then = React.useRef<(() => void) | null>(null), held = React.useRef(false), late = React.useRef(false), turn = React.useRef(0), want = React.useRef<string[] | null>(null), asking = React.useRef(false);
  const load = React.useCallback(async () => {
    if (held.current || asking.current) { late.current = true; return; }
    asking.current = true; late.current = false; const t = turn.current; let b: BoardData | null = null;
    try { b = await api.boards.get(id); } catch { /* as if it is gone */ } finally { asking.current = false; }
    if (!b || b.board.trashed) { setGone(true); say.current.onGone?.(); return; }
    if (t !== turn.current || held.current || late.current) { late.current = true; if (!held.current) void load(); return; }
    setGone(false);
    const next = settle(now.current.d, b), pick = want.current; want.current = null;
    const after = then.current; then.current = null; if (after) requestAnimationFrame(() => requestAnimationFrame(after));
    setD(next); setNodes((l) => toNodes(next, new Set(pick || l.filter((n) => n.selected).map((n) => n.id)), new Map(l.map((n) => [n.id, n]))));
    if (now.current.arrow && !next.placements.some((r) => r.id === now.current.arrow)) setArrow(null);
  }, [id]);
  const release = () => { held.current = false; if (late.current) void load(); };
  React.useEffect(() => {
    let t = 0; void load(); void api.boards.pinned(id).then(setPin);
    const off = api.boards.onChange((c) => { if (c.type === 'pin') { if (c.id === id) setPin({ mode: c.mode, visible: c.visible }); } else if (c.type === 'saves') { if (c.ids.every((x) => x === id)) return; window.clearTimeout(t); t = window.setTimeout(() => void load(), 120); } else if (c.id === id) void load(); });
    return () => { off(); window.clearTimeout(t); stopAll(); stopSound(); };
  }, [id, load]);
  /** One change, one undo step. `pick`: what is selected once it is there (the new things, when left out and something was added). */
  const change = React.useCallback(async <T,>(run: () => Promise<T>, pick?: (r: T) => string[]): Promise<T | null> => {
    turn.current++;
    try { const r = await run(); if (pick) { want.current = pick(r); void load(); } return r; } catch (e) { fail(e); void load(); return null; }
  }, [load]);
  const place = (l: PlacePatch[], pick?: (r: { ids: string[]; joined: string[] }) => string[]) => change(() => api.boards.place(id, l), pick);
  const isPicked = React.useMemo(() => new Set(nodes.filter((n) => n.selected).map((n) => n.id)), [nodes]);
  const pick = (ids: string[]) => { setArrow(null); setNodes((l) => l.map((n) => (!!n.selected === ids.includes(n.id) ? n : { ...n, selected: ids.includes(n.id) }))); };
  const at = React.useMemo(() => boxesOf(nodes), [nodes]);

  // ---------- where it looks ----------
  const began = React.useRef(false), ready = nodes.length > 0;
  React.useEffect(() => {
    if (began.current || !d) return; began.current = true;
    if (!pinned && d.board.view) void flow.setViewport(d.board.view); else if (d.placements.length) requestAnimationFrame(() => void flow.fitView({ padding: 0.12, maxZoom: 1 }));
  }, [d, ready]); // eslint-disable-line react-hooks/exhaustive-deps
  const looked = React.useRef(0);
  const keepView = () => { if (pinned) return; window.clearTimeout(looked.current); looked.current = window.setTimeout(() => void api.boards.view(id, flow.getViewport()), WAIT); };
  const fit = (ids?: string[], most = 1) => void flow.fitView({ padding: '64px', maxZoom: most, duration: calm() ? 0 : 240, ...(ids ? { nodes: ids.map((x) => ({ id: x })) } : {}) });
  const centre = () => { const r = root.current!.getBoundingClientRect(); return flow.screenToFlowPosition({ x: r.left + r.width / 2, y: r.top + r.height / 2 }, { snapToGrid: false }); };
  const lost = useViewportStore((s) => { if (!at.size || !s.width) return false; const [x, y, z] = s.transform, seen = { x: -x / z, y: -y / z, w: s.width / z, h: s.height / z }; for (const b of at.values()) if (overlaps(b, seen)) return false; return true; });

  // ---------- moving ----------
  const others = React.useRef<Box[] | null>(null), free = React.useRef(false), settled = React.useRef(new Set<string>());
  const take = (held_: BNode[]) => {
    held.current = true; const go = new Set(held_.map((n) => n.id)), boxes = boxesOf(now.current.nodes), v = flow.getViewport(), r = root.current!.getBoundingClientRect(), seen = { x: -v.x / v.zoom, y: -v.y / v.zoom, w: r.width / v.zoom, h: r.height / v.zoom };
    settled.current = go; others.current = now.current.nodes.filter((n) => !go.has(n.id) && !(n.parentId && go.has(n.parentId))).map((n) => boxes.get(n.id)!).filter((b) => overlaps(b, seen));
  };
  const drop = () => requestAnimationFrame(() => { others.current = null; setGuides([]); keep(settled.current); });
  /** Tells main where everything is now, if anything moved. */
  const keep = (look: Set<string>) => { const l = moved(now.current.nodes, look); if (l.length) void place(l); else turn.current++; release(); };
  const onNodesChange = React.useCallback((changes: NodeChangeset<BNode>) => {
    const moving = others.current && [...changes].filter((c): c is Extract<typeof c, { type: 'position' }> => c.type === 'position' && !!c.position);
    if (moving && moving.length) {
      const l = now.current.nodes, by = new Map(l.map((n) => [n.id, n])), boxes = boxesOf(l), abs = (c: (typeof moving)[number]): Box => { const n = by.get(c.id)!, p = n.parentId ? boxes.get(n.parentId)! : { x: 0, y: 0 }, b = boxes.get(c.id)!; return { ...b, x: p.x + c.position!.x, y: p.y + c.position!.y }; };
      const real = moving.filter((c) => by.has(c.id));
      if (real.length) {
        const s = prefsNow().snap && !free.current ? snap(around(real.map(abs)), others.current!, SNAP / flow.getZoom()) : { dx: 0, dy: 0, guides: [] };
        for (const c of real) c.position = { x: c.position!.x + s.dx, y: c.position!.y + s.dy };
        setGuides(s.guides);
      }
    }
    if ([...changes].some((c) => c.type === 'select' && c.selected)) setArrow(null);
    setNodes((l) => changes.applyTo(l));
  }, [flow]);
  // Nudging with the keyboard: it moves at once, and is one change when the keys rest (B14).
  const nudged = React.useRef(0);
  const nudge = (f: (n: BNode) => BNode) => {
    const ids = now.current.nodes.filter((n) => n.selected); if (!ids.length) return;
    held.current = true; const go = new Set(ids.map((n) => n.id));
    setNodes((l) => l.map((n) => (go.has(n.id) && !(n.parentId && go.has(n.parentId)) ? f(n) : n)));
    window.clearTimeout(nudged.current); nudged.current = window.setTimeout(() => { nudged.current = 0; keep(go); }, WAIT);
  };
  /** Whatever still waits goes first, so an undo right after a nudge takes back the nudge. */
  const first = () => { if (nudged.current) { window.clearTimeout(nudged.current); nudged.current = 0; keep(new Set(now.current.nodes.filter((n) => n.selected).map((n) => n.id))); } };

  const acts = React.useRef<Acts>(null!);
  acts.current = {
    extra: (x, e) => void place([{ id: x, extra: e as PlacePatch['extra'] }]), size: (x, w, h, e) => void place([{ id: x, w, h, extra: e }]), off: (l) => takeOff(l), restore: (s) => void api.restoreFromTrash([s]).catch(fail),
    edited: (x, words) => {
      setEditing(null); const n = now.current.nodes.find((k) => k.id === x), row = n?.data.row; if (!n || !row) return;
      if (row.type === 'frame') { if ((row.extra?.name || '') !== words) void place([{ id: x, extra: { name: words || null } }]); }
      else if (row.type === 'text') { if (!words) { takeOff([x]); return; } if (words !== row.extra?.words) void place([{ id: x, extra: { words } }]); }
      else if (n.data.it && words !== null && words !== n.data.it.text) void api.updateItem(n.data.it.id, { text: words }).catch(fail); // B10: the same note everywhere
      root.current?.querySelector<HTMLElement>(`.react-flow__node[data-id="${x}"]`)?.focus({ preventScroll: true });
    },
    resizing: (on) => { if (on) held.current = true; else requestAnimationFrame(() => keep(new Set())); },
  };
  const steady = React.useMemo<Acts>(() => ({ extra: (...a) => acts.current.extra(...a), size: (...a) => acts.current.size(...a), off: (...a) => acts.current.off(...a), restore: (...a) => acts.current.restore(...a), edited: (...a) => acts.current.edited(...a), resizing: (...a) => acts.current.resizing(...a) }), []);

  // ---------- doing things ----------
  const takeOff = (ids: string[]) => { if (ids.length) void change(() => api.boards.takeOff(id, ids)).then(() => announce(ids.length === 1 ? 'Taken off the board' : `${ids.length} taken off the board`)); };
  const undo = async (again = false) => { first(); const ok = await change(() => (again ? api.boards.redo(id) : api.boards.undo(id))); announce(ok ? (again ? 'Done again' : 'Undone') : 'Nothing to undo'); };
  const tidy = (o: { by?: 'order' | 'colour'; ids?: string[]; frame?: string } = {}) => { first(); const sizes = Object.fromEntries([...boxesOf(now.current.nodes)].map(([k, b]) => [k, [b.w, b.h] as [number, number]])); void change(() => api.boards.tidy(id, { ...o, sizes })).then((ok) => { if (ok) { announce('Tidied'); if (!o.ids && !o.frame) then.current = () => fit(); } }); };
  /** Saves onto the board, side by side around a point. */
  const put = async (its: Item[], p = centre(), by: 'point' | 'room' = 'point') => {
    if (!its.length) return;
    const row: Box[] = []; let x = 0; for (const it of its.slice(0, 300)) { const s = firstSize(it); row.push({ x, y: 0, ...s }); x += s.w + 16; }
    const a = around(row), frames = framesOfNow(); let left = p.x - a.w / 2, top = p.y - a.h / 2;
    // Clicked in from Unplaced: beside what is already there instead of on top of it.
    if (by === 'room') { const taken = [...boxesOf(now.current.nodes).entries()].filter(([k]) => !frames.some((f) => f.id === k)).map(([, b]) => b); for (let k = 0; k < 200 && taken.some((b) => overlaps({ x: left - 8, y: top - 8, w: a.w + 16, h: a.h + 16 }, b)); k++) { const hit = taken.find((b) => overlaps({ x: left - 8, y: top - 8, w: a.w + 16, h: a.h + 16 }, b))!; left = hit.x + hit.w + 16; if (left > p.x + 1400) { left = p.x - a.w / 2; top += a.h + 16; } } }
    const r = await place(row.map((b, k) => { const box = { ...b, x: left + b.x, y: top + b.y }; return { type: 'save' as const, save_id: its[k].id, ...box, frame_id: frameFor(box, frames) }; }), (v) => v.ids);
    if (r?.joined.length) say.current.toast({ kind: 'ok', text: r.joined.length === 1 ? `Added to ${labelOf(now.current.d!.board.collection)} too` : `Added ${r.joined.length} to ${labelOf(now.current.d!.board.collection)} too`, action: 'Undo', act: () => void undo() });
  };
  const framesOfNow = () => { const b = boxesOf(now.current.nodes); return now.current.nodes.filter((n) => n.type === 'frame').map((n) => ({ id: n.id, box: b.get(n.id)! })); };
  /** Files, a link or words from outside: into the collection first (B3), then onto the board. */
  const bring = async (files: File[], words = '', p = centre()) => {
    const coll = now.current.d!.board.collection, good = files.filter(keeps), its: Item[] = []; let bad = files.length - good.length;
    try {
      for (const [k, f] of good.entries()) { setBusy(good.length > 1 ? `Saving ${k + 1} of ${good.length}` : 'Saving'); try { const dup = await dupeOf(f); if (dup) { letGo(f); its.push({ id: dup.id } as Item); } else its.push(await saveFile(f, coll)); } catch { bad++; } }
      const t = words.trim();
      if (!files.length && t) { setBusy('Saving'); its.push(/^(https?:\/\/|www\.)\S+$/i.test(t) ? (await api.quickSaveLink(t, coll)).item : await api.quickSaveText(t, coll)); }
      const whole = await Promise.all(its.map(async (i) => (i.kind ? i : (await api.getLibrary()).items.find((x) => x.id === i.id) || i)));
      await put(whole.filter((i) => i.kind), p);
      if (bad) say.current.toast({ kind: 'bad', text: bad === 1 ? 'One file couldn’t be saved' : `${bad} files couldn’t be saved`, sub: 'Pandora saves pictures, videos, sounds, links and text' });
    } catch (e) { fail(e); } finally { setBusy(''); }
  };
  const paste = async () => { const files = await copiedFiles(); if (files.length) return bring(files); const b = await api.clipboardImage().catch(() => null); if (b) return bring([new File([b], 'image.png', { type: 'image/png' })]); const t = await navigator.clipboard.readText().catch(() => ''); if (t.trim()) return bring([], t); };
  const picked = nodes.filter((n) => n.selected), rows = picked.map((n) => n.data.row), its = picked.map((n) => n.data.it);
  const duplicate = () => {
    const ids = new Set(rows.flatMap((r) => [r.id, ...(r.type === 'frame' ? d!.placements.filter((x) => x.frame_id === r.id).map((x) => x.id) : [])])); if (!ids.size) return;
    const groups = new Map<string, string>(), fresh = (g?: string) => { if (!g) return g; if (!groups.has(g)) groups.set(g, `g${Date.now().toString(36)}${groups.size}`); return groups.get(g); };
    const some = d!.placements.filter((r) => ids.has(r.id)), arrows = d!.placements.filter((r) => r.type === 'arrow' && ids.has(r.extra!.from!) && ids.has(r.extra!.to!)), by = 24;
    some.sort((a, b) => (a.type === 'frame' ? 0 : 1) - (b.type === 'frame' ? 0 : 1) || (a.layer < b.layer ? -1 : 1));
    void place([...some.map((r) => ({ type: r.type, ref: r.id, save_id: r.save_id || undefined, frame_id: r.frame_id, x: r.x + by, y: r.y + by, w: r.w, h: r.h, extra: r.extra ? { ...r.extra, group: fresh(r.extra.group) } : undefined })), ...arrows.map((r) => ({ type: r.type, extra: { ...r.extra! } }))], (v) => v.ids.slice(0, some.length).filter((_, k) => rows.some((r) => r.id === some[k].id)));
  };
  const group = () => { if (rows.length < 2) return; const g = rows[0].extra?.group, off = !!g && rows.every((r) => r.extra?.group === g), name = `g${Date.now().toString(36)}`; void place(rows.map((r) => ({ id: r.id, extra: { group: off ? null : name } }))); announce(off ? 'Ungrouped' : 'Grouped'); };
  const join = (a: string, b: string) => void change(() => api.boards.addArrow(id, a, b), (x) => (x ? [] : [])).then((x) => { if (x) { setTool('select'); pick([]); setArrow(x); } });
  const copyPicture = async (o: { ids?: string[] | null; frame?: string | null } = {}) => { first(); setBusy('Copying'); try { const r = await api.boards.export(id, { as: 'copy', ...o }); if (r) say.current.toast({ kind: 'ok', text: 'Copied as a picture', ms: 2200 }); } catch (e) { fail(e); } finally { setBusy(''); } };
  const save = async (as: 'png' | 'pdf', scale: number, o: { ids?: string[] | null; frame?: string | null } = {}) => {
    first(); setBusy('Exporting');
    try { const r = await api.boards.export(id, { as, scale, ...o }); if (r) say.current.toast({ kind: 'ok', text: 'Exported', sub: r.scale < scale - 0.01 && as === 'png' ? `The board is too large for ${scale}×, so it is at ${r.scale.toFixed(1)}×` : r.path?.split(/[\\/]/).pop(), icon: 'download', action: 'Show', act: () => void api.revealPath(r.path!) }); } catch (e) { fail(e); } finally { setBusy(''); }
  };
  const some = () => (picked.length ? picked.map((n) => n.id) : null);
  const bar: BarActs = {
    set: (x, e) => void place([{ id: x, extra: Object.fromEntries(Object.entries(e).map(([k, v]) => [k, v === undefined ? null : v])) as PlacePatch['extra'] }]), place: (l) => void place(l), crop: setCropping, edit: setEditing, open: (it) => say.current.onOpen?.(it.id),
    frameOf: async (row, it) => { try { const b = await frameOf(row.id, it); if (!b) throw new Error('Pandora can’t play this one'); const s = await api.quickSaveImage(b, 'png', d!.board.collection), z = at.get(row.id)!; await place([{ type: 'save', save_id: s.id, x: z.x + z.w + 16, y: z.y, w: z.w, h: (z.w * (s.height || 9)) / (s.width || 16), frame_id: row.frame_id }], (v) => v.ids); say.current.toast({ kind: 'ok', text: 'Saved this frame as a picture', ms: 2600 }); } catch (e) { fail(e); } },
    // The codes become one save, so the palette is in the library too.
    palette: async (row, it) => { try { const s = await api.quickSaveText(it.palette.join('\n'), d!.board.collection), z = at.get(row.id)!; await place([{ type: 'save', save_id: s.id, x: z.x, y: z.y + z.h + 16, ...firstSize(s), frame_id: row.frame_id }], (v) => v.ids); } catch (e) { fail(e); } },
    copyWords: (it) => { copyText(it.text || ''); say.current.toast({ kind: 'ok', text: 'Copied the words in the picture', ms: 2200 }); }, copyColour: (row, it) => { const c = coloursIn(it).map((x) => codeOf(x, row.extra?.code)).join('\n'); copyText(c); say.current.toast({ kind: 'ok', text: `Copied ${c.split('\n').length > 1 ? `${c.split('\n').length} colours` : c}`, ms: 2200 }); },
    refresh: async (it) => { setBusy('Fetching the preview'); try { await api.boards.refresh(it.id); } catch (e) { fail(e); } finally { setBusy(''); } },
    duplicate, group, off: () => takeOff(rows.map((r) => r.id)), tidy, picture: () => void copyPicture({ ids: some() }), present: (f) => setPresenting({ from: f }), exportFrame: (f) => void save('png', prefsNow().scale, { frame: f }), joinTwo: () => join(rows[0].id, rows[1].id),
  };
  const doubled = (n: BNode) => {
    const { row, it } = n.data; if (row.type !== 'save') { setEditing(n.id); return; } if (!it || it.deletedAt) return;
    const card = cardOf(it);
    if (it.masked) { say.current.onOpen?.(it.id); return; }
    if (card === 'picture') say.current.onOpen?.(it.id); else if (card === 'video') { if (!it.cant) flip(n.id); } else if (card === 'sound') toggleSound(it); else if (card === 'link') void api.openExternal(it.url!); else if (card === 'colour') bar.copyColour(row, it); else { if (row.extra?.folded) bar.set(n.id, { folded: undefined }); setEditing(n.id); }
  };
  /** Comment and Labels: for what is selected, or else for the next save that is clicked. */
  const about = (what: 'comment' | 'labels', n: BNode[]) => {
    const saves = n.filter((x) => x.data.it && !x.data.it.deletedAt); if (!saves.length) return false;
    const r = root.current!.querySelector(`.react-flow__node[data-id="${saves[0].id}"]`)?.getBoundingClientRect() || new DOMRect(innerWidth / 2, innerHeight / 2, 0, 0);
    if (what === 'labels') askTags([...new Set(saves.map((x) => x.data.it!.id))], r); else setRemark({ id: saves[0].data.it!.id, at: r });
    setTool('select'); return true;
  };
  const choose = (t: ToolId) => { if (t === 'arrow' && picked.length === 2) { join(picked[0].id, picked[1].id); return; } if ((t === 'comment' || t === 'labels') && about(t, picked)) return; setTool(t); if (t !== 'select') pick([]); };

  // ---------- find ----------
  const hits = React.useMemo(() => { const q = (find || '').trim().toLowerCase(); if (!q) return []; return nodes.filter((n) => { const { row, it } = n.data; return (row.type === 'save' ? (it ? searchable(it) : '') : nameOf(row, it).toLowerCase()).includes(q); }).map((n) => n.id); }, [find, nodes]);
  const jump = (k: number) => { if (!hits.length) return; const n = ((k % hits.length) + hits.length) % hits.length; setHit(n); fit([hits[n]]); const x = nodes.find((m) => m.id === hits[n])!; announce(`${n + 1} of ${hits.length}: ${nameOf(x.data.row, x.data.it)}`); };
  React.useEffect(() => { setHit(-1); }, [find]);
  const finding = !!find?.trim();
  const drawn = React.useMemo(() => (finding ? nodes.map((n) => ({ ...n, className: hits.includes(n.id) ? `pd-found ${hits[hit] === n.id ? 'pd-found-now' : ''}` : '' })) : nodes), [nodes, finding, hits, hit]);

  // ---------- keys ----------
  const onKey = React.useRef<(e: KeyboardEvent) => void>(() => {});
  onKey.current = (e) => {
    free.current = e.ctrlKey || e.metaKey;
    if (asleep || presenting || cropping || !d) return;
    const c = e.ctrlKey || e.metaKey, k = e.key.toLowerCase(), code = e.code, go = (fn: () => void) => { e.preventDefault(); e.stopPropagation(); fn(); };
    if (inFront()) return;
    if (c && !e.altKey && !e.shiftKey && k === 'f') return go(() => { const i = root.current?.querySelector<HTMLInputElement>('[data-find-board]'); if (i) i.select(); else flushSync(() => setFind('')); });
    if (typing()) return;
    const on = document.activeElement?.closest<HTMLElement>('.react-flow__node')?.dataset.id, far_ = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (c && e.altKey && code === 'KeyT') return go(() => tidy(picked.length > 1 ? { ids: picked.map((n) => n.id) } : {}));
    if (c && e.shiftKey && k === 'c') return go(() => void copyPicture({ ids: some() }));
    if (c && !e.altKey && k === 'z') return go(() => void undo(e.shiftKey)); if (c && k === 'y') return go(() => void undo(true));
    if (c && !e.altKey && !e.shiftKey) {
      if (k === 'g') return go(group); if (k === 'd') return go(duplicate); if (k === 'a') return go(() => pick(nodes.map((n) => n.id)));
      if (k === 'c' && picked.length && !String(getSelection())) return go(() => void api.copyTogether([...new Set(rows.map((r) => r.save_id).filter((x): x is string => !!x))]).then((r) => { if (r) say.current.toast({ kind: 'ok', text: 'Copied', ms: 1800 }); }, fail));
      return;
    }
    if (c) return;
    if (e.shiftKey && code === 'Digit1') return go(() => fit()); if (e.shiftKey && code === 'Digit2') return go(() => { if (picked.length) fit(picked.map((n) => n.id), 2); });
    if (far_ && picked.length && !(document.activeElement as HTMLElement)?.closest('[role=toolbar],[role=slider]')) {
      const s = e.shiftKey ? 10 : 1;
      // With Alt the lower right corner moves instead. Pictures and videos keep their shape.
      if (e.altKey) return go(() => nudge((n) => { if (n.type === 'text' || n.data.row.extra?.folded) return n; const w = n.width!, h = n.height!, card = n.data.it && cardOf(n.data.it), m = (e.shiftKey ? 50 : 10) * (far_[0] || far_[1]); if (card === 'picture' || card === 'video') { const nw = Math.max(40, w + m); return { ...n, width: nw, height: (h * nw) / w }; } return { ...n, width: Math.max(n.type === 'frame' ? 160 : 80, w + (far_[0] ? m : 0)), height: Math.max(n.type === 'frame' ? 120 : 48, h + (far_[1] ? m : 0)) }; }));
      return go(() => nudge((n) => ({ ...n, position: { x: n.position.x + far_[0] * s, y: n.position.y + far_[1] * s } })));
    }
    if (e.altKey) return;
    if (k === 'delete' || k === 'backspace') { if (arrow) return go(() => takeOff([arrow])); if (picked.length) return go(() => takeOff(picked.map((n) => n.id))); return; }
    if (k === 'escape') { if (tool !== 'select' || arrow || picked.length || find !== null) return go(() => { if (tool !== 'select') setTool('select'); else if (find !== null) setFind(null); else { setArrow(null); pick([]); } }); return; }
    if ((k === 'enter' || e.key === ' ') && on && document.activeElement?.classList.contains('react-flow__node')) return go(() => { if (k === 'enter' && isPicked.has(on)) { const n = nodes.find((x) => x.id === on); if (n) doubled(n); } else pick(e.shiftKey ? [...isPicked, on] : [on]); });
    if (arrow && k === 'enter') return go(() => setEditing(arrow));
    if (e.key === ']' || e.key === '[') { if (picked.length) go(() => bar.place(rows.map((r) => ({ id: r.id, layer: e.key === ']' ? 'front' as const : 'back' as const })))); return; }
    const t = !e.shiftKey && TOOLS.find(([, , key]) => key.toLowerCase() === k); if (t) return go(() => choose(t[0]));
  };
  React.useEffect(() => {
    const down = (e: KeyboardEvent) => onKey.current(e), up = (e: KeyboardEvent) => { free.current = e.ctrlKey || e.metaKey; };
    const pasted = (e: ClipboardEvent) => { if (away.current || typing() || inFront()) return; e.preventDefault(); e.stopPropagation(); const f = [...(e.clipboardData?.files || [])], t = e.clipboardData?.getData('text/plain') || ''; if (f.length > 0) void bringRef.current(f); else if (t.trim()) void bringRef.current([], t); else void pasteRef.current(); };
    document.addEventListener('keydown', down, true); document.addEventListener('keyup', up, true); document.addEventListener('paste', pasted, true);
    return () => { document.removeEventListener('keydown', down, true); document.removeEventListener('keyup', up, true); document.removeEventListener('paste', pasted, true); };
  }, []);
  const away = React.useRef(asleep); away.current = asleep;
  const bringRef = React.useRef(bring), pasteRef = React.useRef(paste); bringRef.current = bring; pasteRef.current = paste;

  // ---------- the other tools draw on a sheet over the canvas ----------
  const [draft, setDraft] = React.useState<{ a: { x: number; y: number }; b: { x: number; y: number }; over: string | null } | null>(null);
  const under = (p: { x: number; y: number }, frames = true) => { const l = now.current.nodes.filter((n) => { const b = at.get(n.id)!; return p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h && (frames || n.type !== 'frame'); }); return l.sort((m, n) => (n.zIndex || 0) - (m.zIndex || 0))[0] || null; };
  const sheet = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    const a = flow.screenToFlowPosition({ x: e.clientX, y: e.clientY }), el = e.currentTarget, start = under(a); e.preventDefault(); (document.activeElement as HTMLElement | null)?.blur?.();
    if (tool === 'text') { void addText(a); return; }
    if (tool === 'comment' || tool === 'labels') { const n = under(a, false); if (n && !about(tool, [n])) announce('Only saves can have those'); return; }
    if (tool === 'arrow' && !start) return;
    el.setPointerCapture(e.pointerId); let b = a;
    const move = (ev: PointerEvent) => { b = flow.screenToFlowPosition({ x: ev.clientX, y: ev.clientY }); const o = tool === 'arrow' ? under(b) : null; setDraft({ a, b, over: o && o.id !== start?.id ? o.id : null }); };
    const stop = () => {
      el.removeEventListener('pointermove', move); el.removeEventListener('pointerup', stop); el.removeEventListener('pointercancel', stop); setDraft(null);
      if (tool === 'arrow') { const o = under(b); if (o && start && o.id !== start.id) join(start.id, o.id); return; }
      const w = Math.abs(b.x - a.x), h = Math.abs(b.y - a.y); void addFrame(w > 40 && h > 40 ? { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w, h } : { x: a.x - 480, y: a.y - 320, w: 960, h: 640 });
    };
    setDraft({ a, b: a, over: null }); el.addEventListener('pointermove', move); el.addEventListener('pointerup', stop); el.addEventListener('pointercancel', stop);
  };
  const addFrame = async (f: Box) => {
    setTool('select'); const inside = nodes.filter((n) => n.type !== 'frame' && frameFor(at.get(n.id)!, [{ id: 'f', box: f }])).map((n) => ({ id: n.id, frame_id: 'f' }));
    const r = await place([{ type: 'frame', ref: 'f', ...f }, ...inside], (v) => v.ids.slice(0, 1)); if (r) setEditing(r.ids[0]);
  };
  const addText = async (p: { x: number; y: number }) => { setTool('select'); const r = await place([{ type: 'text', x: p.x, y: p.y - 16, w: 20, h: 34, extra: { words: '' }, frame_id: frameFor({ x: p.x, y: p.y, w: 1, h: 1 }, framesOfNow()) }], (v) => v.ids); if (r) setEditing(r.ids[0]); };
  const [over, setOver] = React.useState(false);

  if (gone) return <div className='flex size-full flex-col'><header className={headClass}>{crumbs?.('Board')}</header><div className='flex flex-1 items-center justify-center text-sm text-muted-foreground'>This board is in the trash.</div></div>;
  const arrows = d?.placements.filter((r) => r.type === 'arrow') || [], arrowRow = arrows.find((r) => r.id === arrow), crop = cropping && nodes.find((n) => n.id === cropping), nameFor = (x: string) => { const n = nodes.find((k) => k.id === x); return n ? nameOf(n.data.row, n.data.it) : ''; };
  const frames = d ? framesOf(d).length : 0, film = nodes.length > MANY, arrowMid = arrowRow && at.get(arrowRow.extra!.from!) && at.get(arrowRow.extra!.to!) ? ((a, b) => ({ x: (mid(a).x + mid(b).x) / 2, y: (mid(a).y + mid(b).y) / 2 }))(at.get(arrowRow.extra!.from!)!, at.get(arrowRow.extra!.to!)!) : null;
  const top = 'h-8 rounded-full px-2.5 text-sm';

  return (
    <div className='flex size-full min-h-0 flex-col'>
      {!pinned && <header className={headClass}>
        {crumbs?.(<BoardName name={d?.board.name || ''} onName={(n) => void api.boards.rename(id, n).catch(fail)} />)}
        <div className='no-drag flex flex-none items-center gap-0.5'>
          {busy && <span role='status' className='pr-2 text-xs text-muted-foreground'>{busy}…</span>}
          <Tool title={`Undo (${keysOf('Ctrl+Z')})`} disabled={!d?.undo} onClick={() => void undo()}><UndoIcon /></Tool><Tool title={`Redo (${keysOf('Ctrl+Shift+Z')})`} disabled={!d?.redo} onClick={() => void undo(true)}><RedoIcon /></Tool>
          <Tool title={`Find on this board (${keysOf('Ctrl+F')})`} on={find !== null} onClick={() => setFind(find === null ? '' : null)}><SearchIcon /></Tool>
          <DropdownMenu><DropdownMenuTrigger render={<Button variant='ghost' size='icon' title='Tidy' aria-label='Tidy' disabled={!nodes.length} className='size-8 rounded-full text-foreground/80' />}><TidyIcon /></DropdownMenuTrigger>
            <DropdownMenuContent align='end' className='w-60'><DropdownMenuItem onClick={() => tidy()}><TidyIcon />Tidy<DropdownMenuShortcut>{keysOf('Ctrl+Alt+T')}</DropdownMenuShortcut></DropdownMenuItem><DropdownMenuItem onClick={() => tidy({ by: 'colour' })}><span className='size-4 rounded-full' style={{ background: 'conic-gradient(#FB3748,#F2E14C,#1FC16B,#335CFF,#FF4FA3,#FB3748)' }} />Tidy by colour</DropdownMenuItem></DropdownMenuContent></DropdownMenu>
          <PinMenu pin={pin} onPin={(m, v) => void api.boards.pin(id, m, v).then(setPin).catch(fail)} />
          <Tool title='Present' disabled={!nodes.length} onClick={() => { first(); setPresenting({}); }}><PresentIcon /></Tool>
          <DropdownMenu><DropdownMenuTrigger render={<Button variant='ghost' size='icon' title='Export' aria-label='Export' disabled={!nodes.length || !!busy} className='size-8 rounded-full text-foreground/80' />}><DownloadIcon /></DropdownMenuTrigger>
            <DropdownMenuContent align='end' className='w-64'><DropdownMenuGroup><DropdownMenuLabel>{picked.length ? `${picked.length} selected` : 'The whole board'}</DropdownMenuLabel>
              <DropdownMenuItem onClick={() => void copyPicture({ ids: some() })}>Copy as picture<DropdownMenuShortcut>{keysOf('Ctrl+Shift+C')}</DropdownMenuShortcut></DropdownMenuItem>
              {([1, 2, 3] as const).map((s) => <DropdownMenuItem key={s} onClick={() => { setPrefs({ scale: s }); void save('png', s, { ids: some() }); }}>PNG, {s}×{prefs.scale === s && <DropdownMenuShortcut>last used</DropdownMenuShortcut>}</DropdownMenuItem>)}</DropdownMenuGroup>
              <DropdownMenuSeparator /><DropdownMenuItem onClick={() => void save('pdf', 1)}>PDF<DropdownMenuShortcut>{frames ? `${frames} ${frames === 1 ? 'page' : 'pages'}` : 'one page'}</DropdownMenuShortcut></DropdownMenuItem></DropdownMenuContent></DropdownMenu>
          <DropdownMenu><DropdownMenuTrigger render={<Button variant='ghost' size='icon' title='View' aria-label='View' className='size-8 rounded-full text-foreground/80' />}><SettingsIcon /></DropdownMenuTrigger>
            <DropdownMenuContent align='end' className='w-64'>
              <DropdownMenuCheckboxItem checked={prefs.snap} onCheckedChange={(v) => setPrefs({ snap: !!v })}>Snap to other items</DropdownMenuCheckboxItem><DropdownMenuCheckboxItem checked={prefs.films} onCheckedChange={(v) => setPrefs({ films: !!v })}>Play silent videos when visible</DropdownMenuCheckboxItem><DropdownMenuCheckboxItem checked={prefs.map} onCheckedChange={(v) => setPrefs({ map: !!v })}>Small map</DropdownMenuCheckboxItem>
              <DropdownMenuSeparator /><DropdownMenuGroup><DropdownMenuLabel>Background</DropdownMenuLabel><DropdownMenuRadioGroup value={prefs.back} onValueChange={(v) => setPrefs({ back: v as typeof prefs.back })}><DropdownMenuRadioItem value='dots'>Dots</DropdownMenuRadioItem><DropdownMenuRadioItem value='grid'>Grid</DropdownMenuRadioItem><DropdownMenuRadioItem value='plain'>Plain</DropdownMenuRadioItem></DropdownMenuRadioGroup></DropdownMenuGroup></DropdownMenuContent></DropdownMenu>
          <Line />
          <Button variant='ghost' aria-pressed={panel === 'outline'} title='Outline' aria-label='Outline' size='icon' onClick={() => setPanel(panel === 'outline' ? null : 'outline')} className={`size-8 rounded-full ${panel === 'outline' ? 'bg-foreground/15' : 'text-foreground/80'}`}><OutlineIcon /></Button>
          <Button variant={panel === 'left' ? 'secondary' : 'outline'} aria-pressed={panel === 'left'} onClick={() => setPanel(panel === 'left' ? null : 'left')} className={`${top} ml-1`}><StackIcon data-icon='inline-start' /><span className='max-[1100px]:sr-only'>Unplaced</span>{d?.unplaced ? <span className='tabular-nums text-muted-foreground'>{d.unplaced}</span> : null}</Button>
        </div>
      </header>}
      <div className={`flex min-h-0 flex-1 ${pinned ? '' : 'pd-page-body border-t border-divider'}`}>
        <div ref={root} data-far={far || undefined} data-finding={finding || undefined} data-tool={tool} className='pd-board relative min-w-0 flex-1'
          onDragOver={(e) => { if (![...e.dataTransfer.types].some((t) => [DRAG, 'Files', 'text/uri-list', 'text/plain'].includes(t))) return; e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; setOver(true); }} onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver(false); }}
          onDrop={(e) => { e.preventDefault(); setOver(false); const p = flow.screenToFlowPosition({ x: e.clientX, y: e.clientY }), ours = e.dataTransfer.getData(DRAG); if (ours) { const ids = JSON.parse(ours) as string[]; void api.boards.unplaced(id).then((l) => put(l.filter((i) => ids.includes(i.id)), p)); return; } const files = [...e.dataTransfer.files]; void bring(files, files.length ? '' : e.dataTransfer.getData('text/uri-list').split('\n')[0] || e.dataTransfer.getData('text/plain'), p); }}
          // A group is taken as one: the others are selected before the drag begins.
          onPointerDownCapture={(e) => { free.current = e.ctrlKey || e.metaKey; const x = (e.target as HTMLElement).closest<HTMLElement>('.react-flow__node')?.dataset.id, n = x && nodes.find((k) => k.id === x), g = n && n.data.row.extra?.group; if (!g || n.selected || (e.target as HTMLElement).closest('.nodrag')) return; const mates = nodes.filter((k) => k.data.row.extra?.group === g).map((k) => k.id); flushSync(() => pick(e.shiftKey ? [...isPicked, ...mates] : mates)); }}>
          <ActsContext.Provider value={steady}><EditingContext.Provider value={editing}>
            <ReactFlow<BNode> nodes={drawn} edges={[]} nodeTypes={nodeTypes} onNodesChange={onNodesChange}
              onNodeDragStart={(_e, _n, l) => take(l)} onNodeDragStop={drop} onSelectionDragStart={(_e, l) => take(l)} onSelectionDragStop={drop} onNodeDoubleClick={(_e, n) => doubled(n)} onPaneClick={() => { setArrow(null); }} onMoveEnd={keepView}
              onNodeClick={(e, n) => { const g = n.data.row.extra?.group; if (g && !e.shiftKey) pick(nodes.filter((k) => k.data.row.extra?.group === g).map((k) => k.id)); }}
              onlyRenderVisibleElements={film} minZoom={0.05} maxZoom={4} panOnScroll panOnDrag={[1]} selectionOnDrag selectionMode={SelectionMode.Partial} panActivationKeyCode='Space' zoomActivationKeyCode={['Control', 'Meta']} selectionKeyCode={null} multiSelectionKeyCode='Shift' deleteKeyCode={null} zoomOnDoubleClick={false}
              nodesConnectable={false} disableKeyboardA11y autoPanOnNodeFocus elevateNodesOnSelect={false} zIndexMode='manual' nodeDragThreshold={3} forceColorMode={document.documentElement.dataset.mode === 'light' ? 'light' : 'dark'} attributionPosition='bottom-right' nodesDraggable={tool === 'select'}>
              {prefs.back !== 'plain' && !far && <Background variant={prefs.back === 'grid' ? BackgroundVariant.Lines : BackgroundVariant.Dots} gap={24} size={prefs.back === 'grid' ? undefined : 1.5} />}
              {prefs.map && !pinned && nodes.length > 0 && <MiniMap pannable zoomable width={168} height={108} ariaLabel='Small map of the board' nodeBorderRadius={12} nodeColor={(n) => (n.type === 'frame' ? 'color-mix(in oklch, var(--foreground), transparent 92%)' : 'color-mix(in oklch, var(--foreground), transparent 62%)')} />}
              <ViewportPortal>
                <Arrows rows={arrows} at={at} picked={arrow} editing={editing} name={nameFor} faded={finding ? () => true : undefined} onPick={(x) => { pick([]); setArrow(x); }} onEdit={setEditing} onWords={(x, w) => { setEditing(null); if (w !== (arrows.find((r) => r.id === x)?.extra?.words || '')) bar.set(x, { words: w || undefined }); }} />
                {guides.map((g, k) => <Guideline key={k} g={g} />)}
                {draft && (tool === 'frame' ? <span className='absolute rounded-2xl border-2 border-dashed border-[color:var(--heat-2)]' style={{ left: Math.min(draft.a.x, draft.b.x), top: Math.min(draft.a.y, draft.b.y), width: Math.abs(draft.b.x - draft.a.x), height: Math.abs(draft.b.y - draft.a.y) }} />
                  : <svg className='absolute left-0 top-0 overflow-visible' width='1' height='1' style={{ zIndex: 100003 }}>{draft.over && ((b) => <rect x={b.x - 4} y={b.y - 4} width={b.w + 8} height={b.h + 8} rx={16} fill='none' stroke='var(--heat-2)' strokeWidth={3} />)(at.get(draft.over)!)}<line x1={draft.a.x} y1={draft.a.y} x2={draft.b.x} y2={draft.b.y} stroke='var(--heat-2)' strokeWidth={2.5} strokeDasharray='2 7' strokeLinecap='round' /></svg>)}
              </ViewportPortal>
              {picked.length > 0 && !editing && !draft && guides.length === 0 && tool === 'select' && <Spot box={around(picked.map((n) => at.get(n.id)!))} gap={picked.some((n) => n.type === 'frame') ? 40 : 14}><ItemBar rows={rows} its={its} acts={bar} /></Spot>}
              {arrowRow && arrowMid && !editing && <Spot box={{ ...arrowMid, w: 0, h: 0 }} gap={26}><ArrowBar row={arrowRow} set={(x) => bar.set(arrowRow.id, x)} onWords={() => setEditing(arrowRow.id)} onOff={() => takeOff([arrowRow.id])} /></Spot>}
            </ReactFlow>
          </EditingContext.Provider></ActsContext.Provider>

          {tool !== 'select' && <div onPointerDown={sheet} className={`absolute inset-0 z-[5] touch-none ${tool === 'text' ? 'cursor-text' : tool === 'comment' || tool === 'labels' ? 'cursor-pointer' : 'cursor-crosshair'}`} />}
          {tool !== 'select' && <span role='status' className='pointer-events-none absolute left-1/2 top-3 z-[6] -translate-x-1/2 whitespace-nowrap rounded-full border border-foreground/10 bg-popover px-3.5 py-1.5 text-xs shadow-lg'>{{ frame: 'Drag a frame, or click for a large one', text: 'Click where the words go', arrow: 'Drag from one thing to another', comment: 'Click a save to comment on it', labels: 'Click a save to label it', select: '' }[tool]}</span>}
          {over && <div className='pointer-events-none absolute inset-2 z-[6] rounded-2xl border-2 border-dashed border-[color:var(--heat-2)]' />}
          {d && !d.placements.length && tool === 'select' && <div className='pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-4 p-6 text-center'><BoardIcon className='size-8 text-muted-foreground' /><p className='m-0 max-w-80 text-balance text-sm text-muted-foreground'>Drag something in, paste, or start from a collection.</p>{d.unplaced ? <Button variant='secondary' className='pointer-events-auto rounded-full' onClick={() => setPanel('left')}>Show what’s in {labelOf(d.board.collection)}</Button> : onCollection && <Button variant='secondary' className='pointer-events-auto rounded-full' onClick={onCollection}>Open a collection</Button>}</div>}
          {lost && !pinned && <Button variant='secondary' className='absolute left-1/2 top-4 z-[4] -translate-x-1/2 rounded-full shadow-lg' onClick={() => fit()}>Back to your items</Button>}

          {find !== null && <div role='search' className={`${BAR} absolute right-4 top-4 z-[7] pl-3.5`}>
            <SearchIcon className='size-4 flex-none text-muted-foreground' /><input data-find-board autoFocus value={find} onChange={(e) => setFind(e.target.value)} placeholder='Find on this board' aria-label='Find on this board' className='h-8 w-44 bg-transparent px-1.5 text-sm outline-none' onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); jump(hit + (e.shiftKey ? -1 : 1)); } if (e.key === 'Escape') { e.stopPropagation(); setFind(null); } }} />
            {finding && <span role='status' className='px-1 text-xs tabular-nums text-muted-foreground'>{hits.length ? `${Math.max(0, hit) + (hit < 0 ? 0 : 1)} of ${hits.length}` : 'No match'}</span>}
            <Tool title='Next (Enter)' disabled={!hits.length} onClick={() => jump(hit + 1)}><ChevronDownIcon /></Tool><Tool title='Close (Esc)' onClick={() => setFind(null)}><CloseIcon /></Tool>
          </div>}

          {!pinned && <div role='toolbar' aria-label='Tools' className={`${BAR} absolute bottom-4 left-1/2 z-[7] -translate-x-1/2`}>{TOOLS.map(([t, name, key, Icon]) => <Tool key={t} title={`${name} (${key})`} on={tool === t} onClick={() => choose(t)}><Icon /></Tool>)}</div>}
          <ZoomBar fit={() => fit()} small={pinned} />
        </div>
        {panel && d && !pinned && <Panel d={d} tab={panel} setTab={setPanel} picked={isPicked} onClose={() => setPanel(null)} onPlace={(l) => void put(l, centre(), 'room')} onGo={(x) => { pick([x]); fit([x]); }} />}
      </div>

      {crop && crop.data.it && <Crop it={crop.data.it} now={crop.data.row.extra?.crop} onClose={() => setCropping(null)} onDone={(c) => { setCropping(null); const r = crop.data.row, i = crop.data.it!, was = r.extra?.crop || [0, 0, 1, 1], b = at.get(r.id)!, whole = { w: b.w / was[2], h: ((b.w / was[2]) * (i.height || 3)) / (i.width || 4) }, p = c || [0, 0, 1, 1]; void place([{ id: r.id, w: whole.w * p[2], h: whole.h * p[3], x: b.x + (p[0] - was[0]) * whole.w, y: b.y + (p[1] - was[1]) * whole.h, extra: { crop: c, all: null } }]); }} />}
      {presenting && d && <Present d={d} from={presenting.from} onClose={() => setPresenting(null)} />}
      {remark && <Remark at={remark.at} onClose={() => setRemark(null)} onSay={(t) => { void api.addComment(remark.id, t).then(() => say.current.toast({ kind: 'ok', text: 'Comment added', ms: 2200 }), fail); setRemark(null); }} />}
    </div>
  );
}

const Guideline = ({ g }: { g: Guide }) => { const z = useViewportStore((s) => s.transform[2]), t = 1 / z; return <span className='pointer-events-none absolute bg-[var(--heat-2)]' style={{ zIndex: 100004, ...(g.x !== undefined ? { left: g.x - t / 2, top: g.from, width: t, height: g.to - g.from } : { top: g.y! - t / 2, left: g.from, height: t, width: g.to - g.from }) }} />; };
/** Buttons for what is selected: above it, below it when there is no room, and always in sight. They stay the same size. */
function Spot({ box, gap, children }: { box: Box; gap: number; children: React.ReactNode }) {
  const [x, y, z] = useViewportStore((s) => s.transform), W = useViewportStore((s) => s.width), H = useViewportStore((s) => s.height), ref = React.useRef<HTMLDivElement>(null), [size, setSize] = React.useState({ w: 0, h: 42 });
  React.useLayoutEffect(() => { const e = ref.current!; if (e.offsetWidth !== size.w || e.offsetHeight !== size.h) setSize({ w: e.offsetWidth, h: e.offsetHeight }); });
  const top = box.y * z + y, low = (box.y + box.h) * z + y, up = top - gap - size.h, down = low + 14, floor = H - size.h - 72; // the tools are below that
  const away = low < 0 || top > H || (box.x + box.w) * z + x < 0 || box.x * z + x > W;
  return <div ref={ref} className='nopan absolute left-0 top-0 z-[8] w-max' style={{ visibility: size.w && !away ? undefined : 'hidden', transform: `translate(${Math.round(Math.max(12, Math.min(W - size.w - 12, (box.x + box.w / 2) * z + x - size.w / 2)))}px, ${Math.round(up >= 8 ? Math.min(up, floor) : down <= floor ? down : 8)}px)` }}>{children}</div>;
}
function ZoomBar({ fit, small }: { fit: () => void; small: boolean }) {
  const flow = useReactFlow(), z = useViewportStore((s) => Math.round(s.transform[2] * 100)), o = { duration: calm() ? 0 : 160 };
  return <div role='toolbar' aria-label='Zoom' className={`${BAR} absolute bottom-4 left-4 z-[7] ${small ? 'opacity-0 transition-opacity focus-within:opacity-100 group-hover/pin:opacity-100' : ''}`}><Tool title='Zoom out' disabled={z <= 5} onClick={() => void flow.zoomOut(o)}><MinusIcon /></Tool><button type='button' title='Back to 100%' aria-label={`${z}%. Back to 100%`} onClick={() => void flow.zoomTo(1, o)} className='h-8 w-12 rounded-full text-center text-xs tabular-nums outline-none hover:bg-foreground/10 focus-visible:ring-3 focus-visible:ring-ring/50'>{z}%</button><Tool title='Zoom in' disabled={z >= 400} onClick={() => void flow.zoomIn(o)}><AddIcon /></Tool><Tool title='Fit everything (Shift 1)' onClick={fit}><FitIcon /></Tool></div>;
}
function BoardName({ name, onName }: { name: string; onName: (n: string) => void }) {
  const [on, setOn] = React.useState(false), over = React.useRef(false);
  const done = (t: string) => { if (over.current) return; over.current = true; setOn(false); if (t.trim() && t.trim() !== name) onName(t.trim()); };
  return on ? <input autoFocus defaultValue={name} maxLength={80} aria-label='Name of the board' onFocus={(e) => e.target.select()} onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Enter') done(e.currentTarget.value); if (e.key === 'Escape') done(name); }} onBlur={(e) => done(e.target.value)} className='no-drag h-8 w-56 min-w-0 rounded-full border border-foreground/10 bg-transparent px-3 text-sm font-medium outline-none ring-3 ring-ring/50' />
    : <button type='button' title='Rename' onClick={() => { over.current = false; setOn(true); }} className='no-drag h-8 min-w-0 truncate rounded-full px-1.5 text-sm font-medium outline-none hover:bg-foreground/8 focus-visible:ring-3 focus-visible:ring-ring/50'>{name}</button>;
}
export function PinMenu({ pin, onPin, compact = false }: { pin: PinState; onPin: (m: PinState['mode'], visible?: number) => void; compact?: boolean }) {
  const on = pin.mode !== 'off', choice = ([['off', 'Not pinned', 'Only here in Pandora'], ['top', 'On top', 'Stays in front of other apps'], ['through', 'Click-through', 'Clicks go to the app underneath']] as const).filter(([m]) => !compact || m !== 'off');
  return <Popover><PopoverTrigger render={<Button variant='ghost' size='icon' title='Pin on top' aria-label='Pin on top' className={`size-8 rounded-full ${on && !compact ? 'bg-foreground/15' : 'text-foreground/80'}`} />}>{on && !compact ? <UnpinIcon /> : <PinIcon />}</PopoverTrigger>
    <PopoverContent align='end' className='w-72 gap-1 rounded-2xl p-1'>
      <div role='radiogroup' aria-label='Pin on top'>{choice.map(([m, name, sub]) => <button key={m} type='button' role='radio' aria-checked={pin.mode === m} onClick={() => onPin(m, pin.visible)} className='flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left outline-none hover:bg-foreground/10 focus-visible:bg-foreground/10'><span className={`grid size-4 flex-none place-items-center rounded-full border ${pin.mode === m ? 'border-primary bg-primary' : 'border-foreground/30'}`}>{pin.mode === m && <span className='size-1.5 rounded-full bg-primary-foreground' />}</span><span className='flex flex-col'><span className='text-sm'>{name}</span><span className='text-xs text-muted-foreground'>{sub}</span></span></button>)}</div>
      {on && <div className='px-2.5 pb-2 pt-1'><Slide label='Visible' value={Math.round(pin.visible * 100)} min={20} max={100} step={5} say={(v) => `${v}%`} onLive={(v) => onPin(pin.mode, v / 100)} onDone={(v) => onPin(pin.mode, v / 100)} /></div>}
      <p className='m-0 border-t border-divider px-2.5 py-2 text-pretty text-xs text-muted-foreground'>To get out of click-through, press {keysOf('Ctrl+Alt+U')} anywhere, or click Bubble or “Unlock the board” in the tray.</p>
    </PopoverContent></Popover>;
}
function Remark({ at, onClose, onSay }: { at: DOMRect; onClose: () => void; onSay: (t: string) => void }) {
  return <Popover open onOpenChange={(o) => { if (!o) onClose(); }}><PopoverContent anchor={{ getBoundingClientRect: () => at }} className='w-80 rounded-2xl p-2'><form className='flex items-center gap-2' onSubmit={(e) => { e.preventDefault(); const t = String(new FormData(e.currentTarget).get('t') || '').trim(); if (t) onSay(t); }}><input name='t' autoFocus autoComplete='off' maxLength={2000} placeholder='Add a comment' aria-label='Comment' className='h-9 min-w-0 flex-1 rounded-full bg-foreground/6 px-3.5 text-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/50' /><Button type='submit' size='icon' className='size-9 rounded-full' aria-label='Save the comment'><ChevronRightIcon /></Button></form></PopoverContent></Popover>;
}
