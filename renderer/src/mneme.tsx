// The Shelf (called Mneme in the code): it hangs from the middle of the screen's top edge and keeps the latest
// copies close. Himang's design, 2026-12-22. It takes Bubble's place when it's the chosen helper (Settings, Quick
// save). Everything on it is in the library too.
//
// It is one shape that changes size (shelfShape.ts): a thin bar at rest, a tab, a message, a tray that collects
// copies, or the open Shelf with a preview under it. Each has its own view, and views cross-fade inside the shape.
// At rest the window is only as big as the bar and nothing runs.
import * as React from 'react';
import { os } from './os';
import { createRoot } from 'react-dom/client';
import { installTips } from './tips';
import { AddIcon, AlertIcon, CheckIcon, CloseIcon, CopyIcon, DeleteIcon, DropIcon, DuplicateIcon, GrabTextIcon, GlobeIcon, GridIcon, ImageIcon, LinkIcon, MoreIcon, NewNoteIcon, PadlockIcon, PaletteIcon, PipetteIcon, SearchIcon, SelectIcon, SettingsIcon, StackIcon, StarIcon, TextInIcon, UploadIcon, VideoIcon } from './icons';
import { hits, said as sayKeys, useKeys } from './keymap';
import { Button } from '@/components/ui/button';
import { SourceMark } from './SourceMark';
import { Kbd } from '@/components/ui/kbd';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuShortcut, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { api, currentColl, errText, labelOf, sourceOf, takeLibrary, type Clip, type Item, type Library, type Pending } from './api';
import { CollectionPicker } from './CollectionPicker';
import { useMoves } from './Moves';
import { glide, installGlide } from './glide';
import { collCount, memberOf, searchable } from './pieces';
import { copyText as noteOut } from './notes';
import { Mark } from './Mark';
import { useLogoPalette } from './logoPalette';
import { ShelfShape, type Size } from './shelfShape';
import { copiedFiles, KEEPS, keeps, stopSound, take } from './media';
import { ClipCard, Face, ago, groupOf, kindOf, type Card, type Group } from './ShelfClip';
import { AnimatePresence, motion } from 'motion/react';
import { GAP, previewHeight, PREVIEW_W, ShelfPreview } from './ShelfPreview';
import { PillRow } from './PillRow';
import { ShelfTray, TRAY, type ShareAs } from './ShelfTray';
import { LOOK_GAP, lookHeight, SavedLook } from './SavedLook';
import { kymaOn } from './kyma';
import { noMotion, still } from './glow';
import { askHeight, MaskAsk } from './MaskAsk';
import { askAbout, type Part } from './secrets';
import { CardMenu, UnmaskAsk } from './screens';
import { announce } from './announce';
import './autotitle';
import './styles.css';

export const KEPT: Record<number, string> = { 0: 'forever', 24: '24 hours', 168: '7 days', 720: '30 days' };
/** "Already there" wears a softer red (Himang, 2026-12-22). 'theme' gives it the theme's own colours. */
const AGAIN: 'red' | 'theme' = 'red';

type Mode = 'bar' | 'tab' | 'collect';
type News = { n: number; /** a colour just picked: shown instead of the tick */ colour?: string; kind: 'saving' | 'saved' | 'dupe' | 'fail' | 'none'; title: string; sub?: string; ids?: string[]; /** Collect here sent it there: Change is offered */ coll?: string; hit?: string; retry?: () => void; /** just put in Trash: Undo brings it back */ back?: string[]; /** just cleared: Undo puts them back */ uncleared?: boolean };
/** Something in the tray, drawn like the clip it will be. */
const notYet = (p: Pending) => ({ id: p.token, kind: p.kind, title: p.title || '', text: p.text, url: p.url, site: p.site, media: p.media, length: p.length, wave: p.wave, image: null, collections: [], createdAt: new Date().toISOString(), masked: p.sensitive?.length ? true : undefined } as unknown as Item);
/** The round buttons at the front: everything, newest first, or one kind. */
type Type = [string, React.ElementType, Group[]];
const SETS: Type = ['Kept together', StackIcon, ['Sets']];
const TYPES: Type[] = [['Text', TextInIcon, ['Text']], ['Links', LinkIcon, ['Links']], ['Pictures', ImageIcon, ['Pictures']], ['Videos and sounds', VideoIcon, ['Videos', 'Sounds']], ['Colours', PaletteIcon, ['Colours']]];
type State = Mode | News['kind'] | 'open';
const SIZE: Record<State, Size> = {
  bar: [148, 4, 4], tab: [349, 60, 26], saving: [300, 60, 26], saved: [333, 60, 26], dupe: [372, 60, 26], fail: [404, 60, 26], none: [349, 60, 26],
  collect: [333, 116, 28], open: [1000, 366, 32],
};
// On a short screen (a laptop at 150%) the open Shelf sits closer together, so a clip's preview still fits under it.
const snug = () => screen.availHeight < 760;
const openH = () => SIZE.open[1] - (snug() ? 42 : 0);
const ASK_SHELF = 344;
const REACH = 14; // px around a small one that still take hold of it (.pd-reach)
const openWidth = () => Math.min(SIZE.open[0], innerWidth - 16);
/** It leaves as a file. */
const isPic = (it: Item) => it.kind === 'image' && !!(it.image || it.media);
/** What a save is when it leaves as text. A masked one leaves as it really is: copying it is on purpose. */
const outText = (it: Item) => (it.kind === 'note' ? noteOut(it.text || '', it.noteKind) : it.kind === 'link' ? it.url || '' : '');

/** The view of now, and the last ones for as long as they fade. */
function Views({ now }: { now: { key: string; w: number; h: number; node: React.ReactNode } | null }) {
  const all = React.useRef(new Map<string, { w: number; h: number; node: React.ReactNode }>());
  const [, kick] = React.useReducer((n: number) => n + 1, 0);
  if (now) all.current.set(now.key, now);
  const key = now?.key;
  React.useEffect(() => {
    const t = window.setTimeout(() => { for (const k of all.current.keys()) if (k !== key) all.current.delete(k); kick(); }, 260);
    return () => window.clearTimeout(t);
  }, [key]);
  return <>{[...all.current].map(([k, v]) => (
    <div key={k} data-view={k} data-on={k === key || undefined} inert={k !== key} className='pd-view pd-lit-words' style={{ '--vw': `${v.w}px`, '--vh': `${v.h}px` } as React.CSSProperties}>{v.node}</div>
  ))}</>;
}

function Sign({ icon: Icon, on = true }: { icon: React.ElementType; on?: boolean }) {
  return <span data-src='' data-kyma-still='' className={`flex size-9 flex-none items-center justify-center rounded-full ${on ? 'pd-sign text-white' : 'pd-sign-off'}`}><Icon className='size-[18px]' /></span>;
}
const Say = ({ b, sub }: { b: string; sub?: string }) => (
  <span className='grid min-w-0 flex-1 text-left'><b className='truncate text-sm font-semibold leading-5'>{b}</b>{sub && <span className='truncate text-xs leading-4 text-muted-foreground'>{sub}</span>}</span>
);
const ROW = 'flex size-full items-center gap-3 px-3.5';

/** One short tip under the name, the next one each time the bar comes down, and another every few seconds while it stays. */
let tipAt = -1;
function Tips({ list }: { list: string[] }) {
  const [at, setAt] = React.useState(() => tipAt + 1);
  React.useEffect(() => { tipAt = at; const t = window.setTimeout(() => setAt(at + 1), 5000); return () => window.clearTimeout(t); }, [at]);
  const tip = list[at % list.length];
  return <span key={tip} className='pd-tip truncate text-xs leading-4 text-muted-foreground'>{tip}</span>;
}

function Shelf() {
  const [lib, setLib] = React.useState<Library>({ collections: [], widgetHidden: [], items: [], lastCollection: '' });
  const [clips, setClips] = React.useState<Clip[]>([]);
  const [mode, setMode] = React.useState<Mode>('bar');
  const [open, setOpen] = React.useState(false);
  const [news, setNews] = React.useState<News | null>(null);
  const [tray, setTray] = React.useState<Pending[]>([]); // what it has collected, none of it saved yet
  const [hov, setHov] = React.useState(false);
  const [pulling, setPulling] = React.useState(false);
  const [hot, setHot] = React.useState(false);
  const [keep, setKeep] = React.useState(24);
  const kmap = useKeys(), keys = { open: sayKeys(kmap.mnemeShortcut), save: sayKeys(kmap.saveShortcut) };
  // the open Shelf
  const [q, setQ] = React.useState('');
  const [view, setView] = React.useState('all'); // all, fav, or a collection's name with # in front
  const [kinds, setKinds] = React.useState<string[]>([]); // of a type, or from an app
  const [picks, setPicks] = React.useState<string[]>([]);
  const [choosing, setChoosing] = React.useState(false); // "Select" is on: a click picks a clip instead of opening it
  const [gone, setGone] = React.useState<{ ids: string[]; picks: string[] } | null>(null); // just put in Trash from the tray
  const [trayNote, setTrayNote] = React.useState(''), noteTimer = React.useRef(0); // what Share just did
  const [hit, setHit] = React.useState('');
  const [ctx, setCtx] = React.useState<{ id: string; x: number; y: number } | null>(null); // the right-click menu
  const [adding, setAdding] = React.useState(false); // the + menu: which collections show, or a new one
  const [took, setTook] = React.useState(''); // what "Copy" just took, in words
  const [done, setDone] = React.useState<Record<string, string>>({});
  const [look, setLook] = React.useState<{ id: string | null; open: boolean; edit?: boolean } | null>(null); // id null: a new note; edit: writing in that one
  const [menus, setMenus] = React.useState(0);
  const [many, setMany] = React.useState(24);
  const [more, setMore] = React.useState(false);
  const [, sized] = React.useReducer((n: number) => n + 1, 0);

  const heat = useLogoPalette().still;

  const desk = React.useRef<HTMLDivElement>(null), it = React.useRef<HTMLElement>(null), under = React.useRef<HTMLDivElement>(null), over = React.useRef<HTMLDivElement>(null), edge = React.useRef<HTMLDivElement>(null);
  const face = React.useRef<HTMLDivElement>(null), words = React.useRef<HTMLDivElement>(null), search = React.useRef<HTMLInputElement>(null), row = React.useRef<HTMLDivElement>(null);
  const shape = React.useRef<ShelfShape | null>(null), endKyma = React.useRef<((fade?: boolean) => void) | null>(null);
  const dwell = React.useRef(0); // someone on their way past, to a browser tab or the screenshot bar, doesn't bring it down
  const timer = React.useRef(0), leaving = React.useRef(0), count = React.useRef(0), full = React.useRef(false), folding = React.useRef(0);
  const pull = React.useRef<{ y: number; h: number; was: boolean; now: boolean; at: number; v: number; last: number; from: Size; hit?: string } | null>(null);
  const busy = React.useRef(false), dragging = React.useRef(false), seen = React.useRef(''), away = React.useRef(false), places = React.useRef(new Map<string, string>());

  const state: State = open ? 'open' : news ? news.kind : mode;
  SIZE.saved = [333, 60, 26];
  SIZE.tab = [392, 60, 26];
  // Something is selected, or was just deleted: the open Shelf is taller, with the tray under the clips.
  const trayUp = open && (picks.length > 0 || choosing || !!gone), room = React.useRef(0); room.current = trayUp ? TRAY : 0;
  const fullH = () => openH() + room.current;
  const s = React.useRef({ state, open, news, mode, hov, tray, look, menus, clips }); s.current = { state, open, news, mode, hov, tray, look, menus, clips };

  const menu = (on: boolean) => setMenus((n) => Math.max(0, n + (on ? 1 : -1)));
  // ---- the window: the bar's own at rest, one big one for everything else
  const grow = () => { window.clearTimeout(folding.current); if (!full.current) { full.current = true; api.mneme.shape('full'); shape.current?.draw(); drawn(); } };
  const settle = () => { if (s.current.state !== 'bar') return; full.current = false; api.mneme.shape('rest'); drawn(); };
  // The window stays out of sight until this page has the new size and has drawn itself in it, however long that takes.
  const drawing = React.useRef(0);
  const drawn = () => {
    cancelAnimationFrame(drawing.current);
    const look = () => { drawing.current = requestAnimationFrame(innerWidth > 200 === full.current ? () => { shape.current?.draw(); drawing.current = requestAnimationFrame(() => api.mneme.drawn()); } : look); };
    look();
  };
  const load = () => {
    api.getSettings().then((x) => setKeep(x.mnemeKeep)).catch(() => {});
    api.mneme.get().then(setClips).catch(() => {});
  };
  const rest = () => { window.clearTimeout(leaving.current); s.current.mode = 'bar'; setMode('bar'); }; // known at once: the mouse may come back before React has drawn it
  // Asked again for as long as someone is there, so it always goes in the end.
  const tuck = (ms: number) => { window.clearTimeout(leaving.current); leaving.current = window.setTimeout(() => { if (s.current.open || s.current.news || s.current.mode === 'collect') return; if (s.current.hov || pull.current) tuck(600); else rest(); }, ms); };
  // Someone came to it, or something is on its way in. It never says what is on the clipboard and never offers to save it
  // (Himang, 2026-12-23): it comes out only when asked.
  const reveal = () => { grow(); window.clearTimeout(leaving.current); if (s.current.mode === 'bar') { s.current.mode = 'tab'; setMode('tab'); } };
  const openShelf = (at?: string) => {
    if (s.current.mode === 'collect') return; // the tray decides first
    window.clearTimeout(timer.current); window.clearTimeout(leaving.current); grow();
    setNews(null); setQ(''); setView('all'); setKinds([]); setPicks([]); setChoosing(false); setGone(null); setMany(24); setMode('tab'); setOpen(true); load(); api.mneme.focus();
    if (at) flashHit(at);
    window.setTimeout(() => search.current?.focus({ preventScroll: true }), 30);
  };
  // Another collection for what Collect here just took: the Shelf opens, with the menu on its card.
  const [changing, setChanging] = React.useState<{ ids: string[]; from: string; at: DOMRect } | null>(null);
  const change = (ids: string[], from: string) => {
    const was = s.current.open; openShelf(ids[0]);
    window.setTimeout(() => { if (!s.current.open) return; const c = words.current?.querySelector(`[data-view=open] [data-clip="${CSS.escape(ids[0])}"]`)?.getBoundingClientRect(); setChanging({ ids, from, at: c ? new DOMRect(c.x, c.y, c.width, 36) : new DOMRect(innerWidth / 2 - 144, 90, 288, 0) }); menu(true); }, was ? 60 : 480);
  };
  const shut = () => {
    if (!s.current.open) return;
    setLook((l) => (l ? { ...l, open: false } : l)); setOpen(false); stopSound(); setNews((n) => (n?.kind === 'saving' ? n : null)); setHit(''); setMenus(0); setCtx(null); setGone(null);
    tuck(900);
  };
  const had = React.useRef(false);
  React.useEffect(() => { if (had.current && !open) api.mneme.left?.(); had.current = open; }, [open]); // on a Mac the app you were in gets the keyboard back
  const flashHit = (id: string) => { setHit(id); window.setTimeout(() => setHit((h) => (h === id ? '' : h)), 4200); };

  const moves = useMoves({ all: lib.items, showToast: (t) => announce([t.text, t.sub].filter(Boolean).join('. ')), onAsk: menu });
  const sayStop = React.useRef((_: string) => {}); sayStop.current = (t) => tell({ kind: 'none', title: t }, 6000);
  React.useEffect(() => api.onChange((c) => { if (c.type === 'current' && c.why === 'quiet') sayStop.current(`Stopped collecting into ${c.name}`); }), []);
  const act = React.useRef({ openShelf, shut, quick: () => {}, reveal, load, hover: (_on: boolean) => {}, keys: (_e: KeyboardEvent) => {}, take: (_what: 'grab' | 'colour') => {} });
  React.useEffect(() => {
    api.onLibrary((l) => { if (!('patch' in l)) setLib(takeLibrary(l)); }); // main always sends this window a whole (small) one
    api.getLibrary().then((l) => setLib(takeLibrary(l)));
    api.mneme.onChange((l) => { setClips(l); api.getSettings().then((x) => setKeep(x.mnemeKeep)).catch(() => {}); });
    api.mneme.onDo((what) => act.current.take(what));
    api.mneme.onToggle(() => (s.current.open ? act.current.shut() : act.current.openShelf()));
    api.mneme.onOver((on) => act.current.hover(on));
    api.onWidgetOpen(() => act.current.openShelf());
    api.onWidgetQuick(() => act.current.quick());
    api.onWidgetCopied((ok) => {
      if (s.current.mode === 'collect') return;
      if (!ok) tell({ kind: 'none', title: 'Nothing selected', sub: 'Select something, then press it again' }, 2600);
    });
    api.onWidgetBlur(() => { if (!dragging.current && !away.current) act.current.shut(); });
    const key = (e: KeyboardEvent) => act.current.keys(e);
    window.addEventListener('keydown', key);
    load();
    return () => window.removeEventListener('keydown', key);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // Clips leave on time, and "5 min ago" keeps up, while it is open. At rest there is no timer.
  React.useEffect(() => { if (!open) return; const t = window.setInterval(load, 60000); return () => window.clearInterval(t); }, [open]);

  act.current.hover = (on) => {
    if (on === s.current.hov) return;
    setHov(on); s.current.hov = on;
    if (on) { window.clearTimeout(leaving.current); if (s.current.state === 'bar' || s.current.mode === 'bar') reveal(); } else if (s.current.mode !== 'collect') tuck(450);
  };

  // ---- one thing in: into the library, and to the front of the Shelf
  const tell = (n: Omit<News, 'n'>, ms = 4800) => {
    window.clearTimeout(timer.current); grow();
    const mine = { ...n, n: n.kind === 'saving' || s.current.news?.kind !== 'saving' ? ++count.current : count.current };
    setNews(mine);
    if (n.kind === 'saving') return mine.n;
    announce([n.title, n.sub].filter(Boolean).join('. '), n.kind === 'fail');
    if (n.kind !== 'fail') leave(mine.n, ms);
    return mine.n;
  };
  const leave = (n: number, ms: number) => {
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      setNews((x) => (x?.n === n ? null : x));
      if (!s.current.open) { setMode('tab'); tuck(s.current.hov ? 1e4 : 60); }
    }, ms);
  };
  // A comment being written under the message holds it there; whatever else there is to say waits its turn.
  const [noting, setNoting] = React.useState(false);
  const dismiss = () => { window.clearTimeout(timer.current); setNews(null); if (!s.current.open) { setMode('tab'); tuck(900); } };
  type Put = { id: string; had: '' | 'pandora' | 'shelf'; at: number };
  const put = async (p: Pending): Promise<Put> => {
    const old = p.duplicate;
    if (old) {
      api.discard(p.token);
      const c = s.current.clips.find((x) => x.id === old.id || x.parts?.includes(old.id));
      if (c) return { id: c.id, had: 'shelf', at: c.at };
      setClips(await api.mneme.add(old.id));
      return { id: old.id, had: 'pandora', at: Date.now() };
    }
    // Something that looks private is saved masked, like everywhere in Pandora.
    const { item } = await api.save(p.token, [], p.title || '');
    const slot = `slot-${count.current}`;
    if (s.current.news?.kind === 'saving' && ![...places.current.values()].includes(slot)) places.current.set(item.id, slot); // it takes the place of its own "Saving…" card
    const at = await api.getLibrary(); setLib(takeLibrary(at));
    if (!item.sensitive?.length) recent.current.set(item.id, Date.now());
    setClips(await api.mneme.add(item.id));
    return { id: item.id, had: '', at: Date.now() };
  };
  const landed = async (r: Put[]) => {
    const news = r.filter((x) => !x.had), was = r[0];
    if (news.length) { const to = currentColl(), where = to ? labelOf(to) : 'Shelf'; tell({ kind: 'saved', title: r.length > 1 ? `${r.length} saved to ${where}` : `Saved to ${where}`, ids: news.map((x) => x.id), coll: to || undefined }, to ? 6000 : undefined); return; }
    setView('all'); setQ(''); setKinds([]); flashHit(was.id);
    tell({ kind: 'dupe', hit: was.id, title: was.had === 'shelf' ? 'Already on Shelf' : 'Already in Pandora', sub: was.had === 'shelf' ? `Added ${ago(was.at).toLowerCase()}` : 'Back on your Shelf' });
  };
  const run = async (fn: () => Promise<Put[] | null>) => {
    if (busy.current) return;
    busy.current = true;
    // Most saves take a blink, so "Saving" only shows when there is something to wait for.
    const slow = window.setTimeout(() => tell({ kind: 'saving', title: 'Saving to Shelf…' }), 120);
    try { const r = await fn(); window.clearTimeout(slow); if (r) await landed(r); }
    catch (e) { window.clearTimeout(slow); tell({ kind: 'fail', title: 'Couldn’t save', sub: errText(e), retry: () => { setNews(null); void run(fn); } }); }
    finally { busy.current = false; }
  };
  /** What is on the clipboard, read and ready, but not saved yet. */
  const copied = async (): Promise<Pending[]> => {
    const many = await copiedFiles();
    if (many.length) { const out: Pending[] = []; for (const f of many) out.push(await take(f)); return out; }
    let r: Pending & { needsLink?: string; needsText?: string };
    try { r = await api.pasteClipboard(); } catch { return []; }
    return [r.needsLink ? await api.pasteLink(r.needsLink) : r.needsText ? await api.pasteText(r.needsText) : r];
  };
  const keepAll = async (list: Pending[]) => { const out: Put[] = []; for (const p of list) out.push(await put(p)); return out; };
  const same = (a: Pending, b: Pending) => a.kind === b.kind && (a.url || '') === (b.url || '') && (a.text || '') === (b.text || '') && a.preview === b.preview && (!a.media || (a.title === b.title && a.bytes === b.bytes));
  /** While it collects: into the tray, once each. */
  const hold = (list: Pending[]) => {
    const held = [...s.current.tray], going = s.current.mode === 'collect';
    for (const p of list) if (going && !held.some((x) => same(x, p))) held.push(p); else api.discard(p.token);
    if (going) { s.current.tray = held; setTray(held); }
  };
  const lookNow = React.useRef<() => void>(() => {});
  const quick = () => {
    if (s.current.mode === 'collect') { lookNow.current(); return; } // it is on its way into the tray already
    void run(async () => {
      const got = await copied();
      if (!got.length) { tell({ kind: 'none', title: 'Nothing copied yet', sub: 'Copy something first' }, 2600); return null; }
      return keepAll(got);
    });
  };
  act.current.quick = quick;
  const drop = (e: React.DragEvent) => {
    e.preventDefault(); setHot(false);
    if (dragging.current) return;
    const all = [...e.dataTransfer.files], files = all.filter(keeps);
    const img = /<img[^>]+src=["'](https?:[^"']+)["']/i.exec(e.dataTransfer.getData('text/html'))?.[1];
    const url = img || (e.dataTransfer.getData('text/uri-list') || '').split('\n').find((l) => l && !l.startsWith('#'))?.trim() || '';
    const text = e.dataTransfer.getData('text/plain').trim();
    void run(async () => {
      const got: Pending[] = [];
      for (const f of files) got.push(await take(f));
      if (!files.length && all.length) throw new Error(KEEPS);
      if (!files.length && (url || text)) got.push(url ? await api.pasteLink(url) : await api.pasteText(text));
      if (s.current.mode === 'collect') { hold(got); setNews(null); return null; }
      return got.length ? keepAll(got) : null;
    });
  };
  const undo = async () => { const ids = news?.ids || []; dismiss(); for (const id of ids) { await api.deleteItem(id); await api.mneme.drop(id); } };

  // A picture is read after it is saved. If something private turns up in it, it's masked, and the Shelf says so.
  const recent = React.useRef(new Map<string, number>());
  React.useEffect(() => {
    const i = lib.items.find((x) => recent.current.has(x.id) && x.sensitive?.length);
    if (!i || noting || news?.kind === 'saving' || state === 'bar') return;
    const late = Date.now() - recent.current.get(i.id)! > 60000;
    recent.current.delete(i.id);
    if (!late && askAbout(i).length && !news?.ids?.includes(i.id)) tell({ kind: 'saved', title: 'Found something private', ids: [i.id] });
  }, [lib.items, state === 'bar', noting]); // eslint-disable-line react-hooks/exhaustive-deps

  // ---- collecting: every copy, until the tick, which keeps them as one card
  // Nothing is saved until then: the cross (or Esc) lets go of all of it (Himang, 2026-12-23).
  const collect = async () => {
    seen.current = (await api.mneme.peek().catch(() => null))?.sig || '';
    s.current.tray = []; setTray([]); setLook(null); setOpen(false); setNews(null); setMode('collect');
  };
  React.useEffect(() => {
    if (mode !== 'collect') return;
    let going = false; const from = Date.now();
    const look = async () => {
      if (going) return;
      if (Date.now() - from > 15 * 60000) { window.clearInterval(t); return; } // forgotten: it stops looking, and keeps what it has until someone decides
      going = true;
      try {
        const p = await api.mneme.peek();
        if (p && p.sig !== seen.current) { seen.current = p.sig; hold(await copied()); }
      } catch { /* something it can't keep: the next copy may be fine */ } finally { going = false; }
    };
    const t = window.setInterval(look, 600); lookNow.current = look;
    return () => { window.clearInterval(t); lookNow.current = () => {}; };
  }, [mode]); // eslint-disable-line react-hooks/exhaustive-deps
  const stopCollect = (keepThem: boolean) => {
    const held = s.current.tray; s.current.tray = []; s.current.mode = 'tab'; setMode('tab'); setTray([]);
    if (!keepThem || !held.length) {
      for (const p of held) api.discard(p.token);
      if (held.length) tell({ kind: 'none', title: 'Cancelled', sub: 'Nothing was saved' }, 2600); else tuck(900);
      return;
    }
    const kept: Put[] = []; // "Try again" goes on where it stopped
    void run(async () => {
      while (kept.length < held.length) kept.push(await put(held[kept.length]));
      if (kept.length < 2) return kept;
      await api.mneme.join(kept.map((x) => x.id));
      tell({ kind: 'saved', title: `${kept.length} kept as one card`, ids: kept.filter((x) => !x.had).map((x) => x.id) });
      return null;
    });
  };

  // ---- the clips
  const by = React.useMemo(() => new Map(lib.items.map((i) => [i.id, i])), [lib.items]);
  const cards = React.useMemo(() => clips.flatMap((c): Card[] => { const its = (c.parts || [c.id]).flatMap((id) => by.get(id) || []); return its.length ? [{ id: c.id, at: c.at, its, set: !!c.parts }] : []; }), [clips, by]);
  const fav = lib.shelf?.fav || [], cats = lib.shelf?.cats || [];
  const single = (i: Item): Card => ({ id: i.id, at: Date.parse(i.createdAt) || 0, its: [i], set: false });
  const base = view === 'all' ? cards : view === 'fav' ? fav.flatMap((id) => cards.find((c) => c.id === id) || (by.has(id) ? single(by.get(id)!) : [])) : lib.items.filter((i) => memberOf(i, view.slice(1))).map(single);
  const find = q.trim().toLowerCase();
  const app = (c: Card) => (c.set || c.its[0].kind === 'note' || c.its[0].media ? '' : sourceOf(c.its[0]));
  const groups = kinds.filter((k) => !k.startsWith('@')), apps = kinds.filter((k) => k.startsWith('@')).map((k) => k.slice(1));
  const list = base.filter((c) => (!groups.length || groups.includes(groupOf(kindOf(c)))) && (!apps.length || apps.includes(app(c))) && (!find || c.its.some((i) => searchable(i).includes(find))));
  const cardOf = (id: string | null) => (id === null ? null : cards.find((c) => c.id === id) || base.find((c) => c.id === id) || (by.has(id) ? single(by.get(id)!) : null));
  const ctxCard = ctx && cardOf(ctx.id);
  React.useEffect(() => { if (!ctx) return; menu(true); return () => menu(false); }, [!!ctx]); // eslint-disable-line react-hooks/exhaustive-deps
  const looked = look ? cardOf(look.id) : null, writing = !!look && (look.id === null || !!look.edit);
  React.useEffect(() => { if (look?.open && look.id !== null && !looked) setLook({ ...look, open: false }); }, [looked, look]);

  // ---- out of the Shelf
  const said = (id: string, t: string) => { setDone((d) => ({ ...d, [id]: t })); window.setTimeout(() => setDone(({ [id]: _, ...d }) => d), 1400); announce(`${t}. Paste it anywhere.`); };
  const putText = async (t: string) => { await api.mneme.copy(t); announce('Copied. Paste it anywhere.'); };
  const copy = async (list: Card[], id = list[0]?.id) => {
    const its = list.flatMap((c) => c.its);
    if (its.length === 1) { if (!(await api.copyItem(its[0].id).catch(() => null))) return; said(id, 'Copied'); return; }
    // Pictures go as files and words as text, together: an app takes the kind it knows.
    const r = await api.copyTogether(its.map((i) => i.id)).catch((e) => { tell({ kind: 'fail', title: 'Couldn’t copy', sub: errText(e), retry: () => { setNews(null); void copy(list, id); } }); return null; });
    if (!r) return;
    for (const c of list) if (r.pictures || r.files || !c.its.every(isPic)) said(c.id, 'Copied');
    const n = (k: number, one: string, more: string) => (k ? `${k} ${k === 1 ? one : more}` : '');
    setTook([n(r.pictures, 'picture', 'pictures'), n(r.files, 'file', 'files'), n(r.words, 'text', 'texts')].filter(Boolean).join(' and ')); window.setTimeout(() => setTook(''), 2600);
  };
  /** To Trash, everywhere, with a way back. */
  const deleteClip = async (c: Card) => {
    const ids = c.its.map((i) => i.id); setPicks((p) => p.filter((x) => x !== c.id)); if (look?.id === c.id) setLook({ id: c.id, open: false });
    for (const id of ids) await api.deleteItem(id);
    tell({ kind: 'none', title: ids.length > 1 ? `${ids.length} in Trash` : 'In Trash', back: ids }, 6000);
  };
  const putBack = async (ids: string[]) => { dismiss(); await api.restoreFromTrash(ids); announce('Back on your Shelf'); };
  const dropClip = async (id: string) => { setPicks((p) => p.filter((x) => x !== id)); if (look?.id === id) setLook({ id, open: false }); setClips(await api.mneme.drop(id)); };
  const lastPick = React.useRef('');
  const pick = (id: string, range = false) => {
    setGone(null);
    const a = list.findIndex((c) => c.id === lastPick.current), b = list.findIndex((c) => c.id === id);
    if (range && a >= 0 && b >= 0 && picks.length) { const run = list.slice(Math.min(a, b), Math.max(a, b) + 1).map((c) => c.id); setPicks((p) => [...p, ...run.filter((x) => !p.includes(x))]); }
    else setPicks((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));
    lastPick.current = id;
  };
  const doneChoosing = () => { setPicks([]); setChoosing(false); };
  // In the order they were picked, also those that the search or another collection hides now.
  const picked = picks.flatMap((id) => cardOf(id) || []), allPicked = list.every((c) => picks.includes(c.id));
  const pickAll = () => { setChoosing(true); setGone(null); setPicks((p) => [...p, ...list.map((c) => c.id).filter((id) => !p.includes(id))]); };
  const joinPicks = async () => { const ids = picked.flatMap((c) => c.its.map((i) => i.id)); doneChoosing(); await api.mneme.join(ids); announce(`${ids.length} kept as one card`); };
  const noted = (t: string) => { window.clearTimeout(noteTimer.current); setTrayNote(t); announce(t); noteTimer.current = window.setTimeout(() => setTrayNote(''), 5000); };
  /** All of it to Trash at once. The tray stays a while with only Undo in it, instead of asking first. */
  const deletePicks = async () => {
    const ids = picked.flatMap((c) => c.its.map((i) => i.id)), was = picks;
    if (!ids.length) return;
    setGone({ ids, picks: was }); setTook(''); doneChoosing(); if (look?.open) setLook({ ...look, open: false });
    try { for (const id of ids) await api.deleteItem(id); announce(`${ids.length} in Trash`); }
    catch (e) { setGone(null); tell({ kind: 'fail', title: 'Couldn’t delete', sub: errText(e), retry: () => { setNews(null); setPicks(was); } }); }
  };
  const undelete = async () => { if (!gone) return; const { ids, picks: was } = gone; await api.restoreFromTrash(ids); setGone(null); setPicks(was); announce('Back on your Shelf, and still selected'); };
  const [nearTray, setNearTray] = React.useState(false);
  React.useEffect(() => { if (!gone || nearTray) return; const t = window.setTimeout(() => setGone(null), 7000); return () => window.clearTimeout(t); }, [gone, nearTray]);
  /** For somebody else. Private saves stay out, and it says so. */
  const share = async (as: ShareAs) => {
    const its = picked.flatMap((c) => c.its), out = (n: number) => (n ? `, ${n} private left out` : '');
    if (as === 'links') { const l = its.filter((i) => i.kind === 'link' && i.url && !i.masked); await api.mneme.copy(l.map((i) => i.url).join('\n')); noted(`${l.length} ${l.length === 1 ? 'link' : 'links'} copied`); return; }
    if (as === 'folder') { away.current = true; shut(); } // or the Shelf would lie over the window that asks where
    try {
      const r = await api.shareItems(its.map((i) => i.id), as);
      if (as === 'folder') { if (r) tell({ kind: 'none', title: r.count ? `${r.count} saved to a folder` : 'Nothing to share', sub: r.left ? `${r.left} private left out` : undefined }, 3600); return; }
      if (r) noted(!r.count ? 'Private saves are not shared' : r.shown ? r.left ? `Zip ready${out(r.left)}` : 'The zip is in the open folder' : r.left ? `Zip copied${out(r.left)}` : 'Zip copied, paste it anywhere');
    } catch (e) { tell({ kind: 'fail', title: 'Couldn’t share', sub: errText(e), retry: () => { setNews(null); void share(as); } }); } finally { away.current = false; }
  };
  const dragOut = (c: Card) => (e: React.DragEvent) => {
    const its = (picks.includes(c.id) ? picked : [c]).flatMap((x) => x.its);
    dragging.current = true;
    if (its.some(isPic)) { e.preventDefault(); api.mneme.drag(its.map((i) => i.id)); window.setTimeout(dragDone, 400); return; }
    const text = its.map(outText).filter(Boolean).join('\n\n');
    e.dataTransfer.effectAllowed = 'copy'; e.dataTransfer.setData('text/plain', text);
    if (its.length === 1 && its[0].kind === 'link' && its[0].url) e.dataTransfer.setData('text/uri-list', its[0].url);
  };
  const dragDone = () => { dragging.current = false; if (!document.hasFocus()) act.current.shut(); };

  // ---- the quick buttons
  const colour = async () => {
    away.current = true; shut();
    try {
      const hex = await api.mneme.pick();
      if (hex) { // copied, kept like any other save, and said (Himang, 2026-12-29: "there is no confirmation in the shelf")
        await api.mneme.copy(hex); setMode('tab'); reveal();
        const r = await put(await api.pasteText(hex));
        tell({ kind: 'saved', title: hex.toUpperCase(), sub: r.had === 'shelf' ? 'Copied, already on Shelf' : 'Copied, saved to Shelf', colour: hex, ids: r.had ? undefined : [r.id] }, 6000);
      }
    } catch (e) { tell({ kind: 'fail', title: 'Couldn’t read the screen', sub: errText(e), retry: () => { setNews(null); void colour(); } }); } finally { away.current = false; }
  };
  const grab = async () => {
    away.current = true; shut();
    try {
      const t = await api.mneme.grab();
      if (t) { await api.mneme.copy(t); setMode('tab'); reveal(); tell({ kind: 'none', title: 'Text copied', sub: keys.save ? `${keys.save} keeps it too` : 'Paste it anywhere' }, 3600); } else if (t === '') tell({ kind: 'none', title: 'No words there', sub: 'Try a little more around them' }, 2600);
    } catch (e) { tell({ kind: 'fail', title: 'Couldn’t read the screen', sub: errText(e), retry: () => { setNews(null); void grab(); } }); } finally { away.current = false; }
  };
  const lookAt = (id: string | null) => {
    setLook({ id, open: true });
    // Only the row moves: scrollIntoView would push the whole Shelf sideways for the last card.
    const r = row.current, c = id && r?.querySelector<HTMLElement>(`[data-clip="${id}"]`);
    if (!r || !c) return;
    const a = r.getBoundingClientRect(), b = c.getBoundingClientRect(), by = b.right > a.right - 60 ? b.right - a.right + 60 : b.left < a.left + 60 ? b.left - a.left - 60 : 0;
    if (by) r.scrollBy({ left: by, behavior: 'smooth' });
  };
  const unlook = () => { setLook((l) => (l ? { ...l, open: false } : l)); search.current?.focus({ preventScroll: true }); };

  act.current.openShelf = openShelf; act.current.shut = shut; act.current.reveal = reveal;
  act.current.take = (what) => { if (!away.current) void (what === 'grab' ? grab() : colour()); }; // their own keys, from any app
  act.current.keys = (e) => {
    if (s.current.state === 'collect' && e.key === 'Escape') { e.preventDefault(); stopCollect(false); return; }
    if (!s.current.open || s.current.menus || e.defaultPrevented) return;
    const el = e.target as HTMLElement, writing = el.tagName === 'TEXTAREA' || (el.tagName === 'INPUT' && !!q), on = (document.activeElement?.closest('[data-clip]') as HTMLElement | null)?.dataset.clip, cmd = e.ctrlKey || e.metaKey;
    if (e.key === 'Escape') {
      e.preventDefault();
      if (document.querySelector('[role=alertdialog]')) (document.querySelector('[role=alertdialog] button') as HTMLElement).click();
      else if (look?.open) unlook(); else if (picks.length || choosing) doneChoosing(); else if (q) setQ(''); else if (kinds.length) setKinds([]); else shut();
      return;
    }
    if (el.tagName === 'TEXTAREA' || el.closest('.pd-note')) return;
    if (cmd && /^[1-9]$/.test(e.key)) { e.preventDefault(); const c = list[+e.key - 1]; if (c) void copy([c]).then(() => window.setTimeout(shut, 260)); return; }
    if (cmd && e.key.toLowerCase() === 'a' && !writing) { e.preventDefault(); pickAll(); return; }
    if (cmd && e.key.toLowerCase() === 'z' && gone && !writing) { e.preventDefault(); void undelete(); return; }
    if (cmd && e.key.toLowerCase() === 'c' && !String(getSelection())) { const c = picked.length ? picked : list.filter((x) => x.id === on); if (c.length) { e.preventDefault(); void copy(c); } return; }
    if (cmd && e.key.toLowerCase() === 'v' && !writing) { e.preventDefault(); quick(); return; }
    const does = (id: string) => hits(e, id, writing);
    const go = [...(row.current?.querySelectorAll<HTMLElement>('[data-go]') || [])], at = go.findIndex((b) => b === document.activeElement);
    if (does('shelfLook') && on) { e.preventDefault(); if (look?.open && look.id === on) unlook(); else lookAt(on); return; }
    if (does('shelfOff') && picks.length) { e.preventDefault(); const ids = picks; doneChoosing(); void api.mneme.clear(ids).then((n) => tell(n ? { kind: 'none', title: `${n} off your Shelf, still in Pandora`, uncleared: true } : { kind: 'none', title: 'Pinned ones stay' }, n ? 7000 : 2600)); return; }
    if (does('shelfOff') && on && at >= 0) { e.preventDefault(); (go[at + 1] || go[at - 1])?.focus(); void dropClip(on); return; }
    if (does('shelfPin') && (on || look?.id)) { e.preventDefault(); const id = on || look!.id!; void api.mneme.star(id, !fav.includes(id)); return; }
    if (does('shelfNote')) { e.preventDefault(); lookAt(null); return; }
    if (does('shelfCollect')) { e.preventDefault(); void collect(); return; }
    if (cmd || e.altKey) return;
    if ((e.key === 'ArrowRight' || e.key === 'ArrowLeft') && !writing) {
      const n = go[at < 0 ? 0 : Math.max(0, Math.min(go.length - 1, at + (e.key === 'ArrowRight' ? 1 : -1)))];
      if (n && !(at < 0 && el.closest('[role=dialog]'))) { e.preventDefault(); n.focus(); if (look?.open) lookAt((n.closest('[data-clip]') as HTMLElement).dataset.clip!); }
    } else if (e.key === 'ArrowDown' && el === search.current) { e.preventDefault(); go[0]?.focus(); }
    else if (e.key === 'ArrowUp' && at >= 0) { e.preventDefault(); search.current?.focus(); }
    else if (e.key.length === 1 && e.key !== ' ' && el.tagName !== 'INPUT' && !el.closest('[role=dialog]')) search.current?.focus(); // typing searches
  };

  // ---- the shape and its light
  React.useLayoutEffect(() => {
    const x = shape.current = new ShelfShape({ it: it.current!, under: under.current!, over: over.current!, edge: edge.current!, desk: desk.current! });
    x.to(SIZE.bar);
    const ro = new ResizeObserver(() => { if (s.current.state === 'open') { x.base = openH(); x.to([openWidth(), fullH(), 32]); } else x.draw(); sized(); });
    ro.observe(desk.current!);
    // Another theme or mode: the same light in its colours.
    const mo = new MutationObserver(() => x.glow.redye(() => (it.current?.dataset.tone === 'red' ? 'red' : 'theme')));
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'data-mode'] });
    return () => { ro.disconnect(); mo.disconnect(); };
  }, []);
  const tone = news && (news.kind === 'fail' || (news.kind === 'dupe' && AGAIN === 'red')) ? 'red' : 'theme';
  React.useLayoutEffect(() => {
    const x = shape.current!, g = x.glow, kind = news?.kind;
    endKyma.current?.(true); endKyma.current = null; x.forget();
    g.dye(tone);
    x.to(state === 'open' ? [openWidth(), fullH(), 32] : SIZE[state]);
    if (state === 'bar') { g.level(0.12, 0.2, 0); g.quiet(); x.then(() => { folding.current = window.setTimeout(settle, 30); }); return; }
    if (kind === 'saving') { g.level(0.8, 0.9, 0.4); g.breathe(); return; }
    if (kind !== 'saved' && kind !== 'dupe' && kind !== 'fail') { g.quiet(); return; } // how lit it is: the next effect
    // Something landed. The shape settles first, then Kyma and the glow start together.
    let gone = false, went = false, late = 0, dim = 0;
    const rise = () => { if (went || gone) return; went = true; const ms = g.flash(kind); dim = window.setTimeout(() => g.level(1, 1, kind === 'fail' ? 0.5 : 0.3), ms - 500); };
    const done = () => { delete it.current!.dataset.waving; };
    x.then(() => {
      if (gone) return;
      if (still() || noMotion()) { rise(); return; }
      late = window.setTimeout(rise, 1900); // whatever happens to the wave, the glow comes
      const card = () => (open ? words.current!.querySelector(kind === 'dupe' ? '.pd-clip[data-hit]' : '.pd-shelf-row .pd-clip') : words.current!.querySelector('[data-on] [data-src]'));
      endKyma.current = kymaOn(face.current!, words.current!, { type: open ? 'center' : 'horizontal', outcome: kind === 'dupe' && AGAIN !== 'red' ? 'saved' : kind, soft: kind === 'dupe' ? 0.65 : 1, source: card,
        onStart: () => { if (!gone) it.current!.dataset.waving = ''; rise(); }, onEnd: done });
    });
    return () => { gone = true; window.clearTimeout(late); window.clearTimeout(dim); };
  }, [state, news?.n, news?.kind]); // eslint-disable-line react-hooks/exhaustive-deps
  // The tray comes out from under the clips, which stay where they are.
  React.useLayoutEffect(() => {
    const x = shape.current!; x.base = openH(); if (trayUp) x.extra = TRAY;
    if (open) x.to([openWidth(), fullH(), 32]);
    if (!trayUp) x.then(() => { if (!room.current) x.extra = 0; });
  }, [trayUp, open]);
  React.useEffect(() => {
    const g = shape.current!.glow;
    // Out for the taking or wide open, it is lit while the cursor is on it and dull once it leaves (Himang, 2026-12-23).
    if (state === 'tab' || (state === 'open' && !news)) { if (hov || hot || menus || pulling) g.level(1, 1, 0.45); else g.level(0.16, 0.25, 0); } else if (state === 'none') g.level(1, 1, 0.45); else if (state === 'collect') g.level(1, 1, 0.4);
  }, [state, hov, hot, news, menus, pulling]);
  // ---- the bar to pull (Himang, 2026-12-23: on the Shelf's own bottom edge, and longer as it's pulled). Pull it down to open the Shelf and push it
  // up to shut it: the shape stays in the hand, and lets go at the speed it had. A click or Enter does the same.
  // "Saved to Shelf" and "Already on Shelf" have it too (Himang, 2026-12-23). Not a message that waits for an answer.
  const handle = (state === 'tab' || state === 'saved' || state === 'dupe' || state === 'none' || (state === 'open' && !look?.open)) && !hot;
  // The whole of a small one can be pulled, from anywhere on it and a little around it (Himang, 2026-12-24: "try to pull the shelf down").
  const small = state === 'bar' || (handle && state !== 'open');
  const [holding, setHolding] = React.useState(false);
  const pulled = React.useRef(false), letGo = React.useRef<(() => void) | null>(null);
  const pullMove = (e: PointerEvent) => {
    const p = pull.current; if (!p) return;
    if (!e.buttons) { pullEnd(); return; } // it was let go where nobody could say so
    const dy = e.clientY - p.y, t = performance.now();
    if (!pulled.current) { if (Math.abs(dy) < 5) return; pulled.current = true; setPulling(true); try { it.current!.setPointerCapture(e.pointerId); } catch { /* it has gone already */ } }
    p.v = p.v * 0.6 + ((e.clientY - p.last) / Math.max(1, t - p.at)) * 400; p.last = e.clientY; p.at = t; // px a second, evened out
    const lo = p.from, far = p.h + dy, h = far > fullH() ? fullH() + (far - fullH()) * 0.12 : Math.max(48, far), k = Math.max(0, Math.min(1, (h - lo[1]) / (fullH() - lo[1]))), out = 1 - (1 - k) ** 2;
    shape.current!.hold([lo[0] + (openWidth() - lo[0]) * out, h, lo[2] + (32 - lo[2]) * k]);
    if (!p.now && k > 0.08) { p.now = true; openShelf(p.hit); }
  };
  const pullEnd = () => {
    const p = pull.current; pull.current = null; letGo.current?.(); letGo.current = null; if (!p) return; setPulling(false); setHolding(false);
    if (s.current.news && !s.current.open) leave(s.current.news.n, 2400); // let go again: the message goes in its own time
    if (!pulled.current) { if (!p.was && !s.current.hov) tuck(900); return; } // a click
    const far = shape.current!.height - p.from[1], k = far / (fullH() - p.from[1]), stay = p.v > 350 || (p.v > -350 && (p.was ? k > 0.75 : far > 56));
    if (!stay && p.now) { s.current.open = true; shut(); } else if (stay && !p.now) openShelf(p.hit);
    requestAnimationFrame(() => requestAnimationFrame(() => shape.current!.free(p.v))); // once React has said where it goes
    if (!stay) tuck(900);
  };
  const pullEnds = React.useRef({ pullMove, pullEnd }); pullEnds.current = { pullMove, pullEnd };
  const onPull = {
    onPointerDown: (e: React.PointerEvent) => {
      pulled.current = false;
      if (e.button || pull.current || !(small || (handle && (e.target as Element).closest('.pd-pull')))) return;
      const open = s.current.open, bar = s.current.state === 'bar';
      pull.current = { y: e.clientY, h: shape.current!.height, was: open, at: performance.now(), v: 0, last: e.clientY, now: open, from: SIZE[open || bar ? 'tab' : s.current.state], hit: s.current.news?.hit };
      if (bar) reveal();
      window.clearTimeout(leaving.current); window.clearTimeout(timer.current); // a message stays for as long as it's held
      // Until it is let go the whole window is there for the mouse, or the pull would fall through to what is behind and the Shelf would fold.
      setHolding(true); api.mneme.solid(null);
      const move = (x: PointerEvent) => pullEnds.current.pullMove(x), end = () => pullEnds.current.pullEnd();
      window.addEventListener('pointermove', move); for (const k of ['pointerup', 'pointercancel']) window.addEventListener(k, end);
      letGo.current = () => { window.removeEventListener('pointermove', move); for (const k of ['pointerup', 'pointercancel']) window.removeEventListener(k, end); };
    },
    // The end of a pull is not a click on whatever is under it. A click beside a small one, but within reach, is one on it.
    onClickCapture: (e: React.MouseEvent) => { if (pulled.current) { pulled.current = false; e.preventDefault(); e.stopPropagation(); } else if ((e.target as Element).classList.contains('pd-reach') && state !== 'bar') openShelf(news?.hit); },
    onDragStart: (e: React.DragEvent) => { if (!s.current.open) e.preventDefault(); },
  };
  // What was just saved, or was already there, under the message.
  const fresh = React.useMemo(() => {
    if (state === 'saved') return (news!.ids || []).flatMap((id) => by.get(id) || []);
    return state === 'dupe' ? (cards.find((c) => c.id === news!.hit)?.its || []) : [];
  }, [state, news, by, cards]);
  // Something private in it: the popover takes that place, one save after the other. With the Shelf open it's under the Shelf.
  const [asking, setAsking] = React.useState<{ it: Item; ask: Part[] } | null>(null);
  React.useEffect(() => {
    if (asking || news?.kind !== 'saved' || look) return;
    for (const id of news.ids || []) { const i = by.get(id), ask = askAbout(i); if (i && ask.length) { window.clearTimeout(timer.current); setNoting(true); setAsking({ it: i, ask }); return; } }
  }, [asking, news, by, look]);
  const asked = () => { setAsking(null); setNoting(false); const more = (news?.ids || []).some((id) => id !== asking?.it.id && askAbout(by.get(id)).length); if (!more) { if (s.current.open) dismiss(); else if (news) leave(news.n, 200); } };
  React.useEffect(() => { if (asking && !(news?.kind === 'saved' && news.ids?.includes(asking.it.id))) { setAsking(null); setNoting(false); } }, [asking, news]);
  const askH = asking ? askHeight(asking.ask, asking.it.kind !== 'note') : 0;
  const freshH = askH || (fresh.length ? lookHeight(fresh, SIZE[state][0]) : 0);
  // Which parts of the big window are there for the mouse. The rest belongs to whatever is behind it.
  React.useEffect(() => {
    if (!full.current) return;
    if (menus || holding) { api.mneme.solid(null); return; }
    const [w, h] = state === 'open' ? [openWidth(), fullH()] : SIZE[state], W = innerWidth, round = small ? REACH : 0, rects: [number, number, number, number][] = [[(W - w) / 2 - round, 0, w + 2 * round, h]];
    if (handle) rects.push(small ? [(W - w) / 2 - round, h, w + 2 * round, freshH ? LOOK_GAP : REACH] : [W / 2 - 100, h, 200, 12]);
    if (askH) rects.push([(W - ASK_SHELF) / 2, h, ASK_SHELF, LOOK_GAP + askH]); else if (freshH) rects.push([(W - w) / 2, h, w, LOOK_GAP + freshH]);
    if (look?.open && open) rects.push([(W - PREVIEW_W) / 2, fullH(), PREVIEW_W, GAP + previewHeight(looked, writing)]);
    api.mneme.solid(rects);
  }, [state, menus, holding, handle, small, look, open, looked, writing, news?.n, freshH, askH, innerWidth, trayUp]); // the window grows a moment after the state changes: measured again then, or clicks fall through
  React.useEffect(() => { document.documentElement.dataset.shelf = state; }, [state]);

  const measure = () => { const r = row.current; if (r) { setMore(r.scrollWidth - r.scrollLeft - r.clientWidth > 24); if (r.scrollLeft + r.clientWidth * 2 > r.scrollWidth && many < list.length) setMany((n) => n + 24); } };
  // Now, and once more when the window has its full size: the row's width isn't final while the Shelf opens.
  React.useLayoutEffect(() => { measure(); const t = window.setTimeout(measure, 500); return () => window.clearTimeout(t); }, [list.length, open, many, innerWidth]); // eslint-disable-line react-hooks/exhaustive-deps
  React.useEffect(() => { row.current?.scrollTo({ left: 0 }); }, [q, view, kinds, news?.n]);
  React.useEffect(() => { if (hit && open) row.current?.querySelector('[data-hit]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }, [hit, open, list.length]);

  // What the small bar can tell, with the person's own keys. Only what is true: each of these is something the Shelf does.
  const tips = [
    keys.save && `${keys.save} saves what you copied`, 'Drag something here to save it', kmap.copyShortcut && `${sayKeys(kmap.copyShortcut)} saves what you selected`,
    'Ctrl click clips to pick several', keys.open && `${keys.open} opens the Shelf`, 'Click a clip to see all of it', 'Ctrl C copies all you picked',
    'Pin a clip and it stays for good', 'Ctrl 1 copies the first clip', 'Drag a clip into any app',
  ].filter((t): t is string => !!t).map(os);

  // ---- what each state shows
  const x = 'rounded-full pd-shelf-ctl';
  let node: React.ReactNode = null;
  if (state === 'tab') node = (
    <div className={`${ROW} relative`}>
      <button type='button' tabIndex={-1} aria-hidden title={keys.open ? `Open Shelf (${keys.open})` : 'Open Shelf'} onClick={() => openShelf()} className='pd-plain absolute inset-0 cursor-pointer rounded-b-[26px] outline-none' />
      <span data-src='' className='pointer-events-none flex size-9 flex-none items-center justify-center'><Mark size={26} heat={heat} /></span>
      {hot ? <><Say b='Drop it here' sub='It goes on your Shelf' /><DropIcon className='pointer-events-none size-[18px] text-muted-foreground' /></>
        : <><span className='pointer-events-none grid min-w-0 flex-1 text-left'><b className='truncate text-sm font-semibold leading-5'>Pandora</b><Tips list={tips} /></span>
          <Button variant='ghost' size='sm' className={`${x} pd-tab-open relative flex-none`} title='Open everything you saved' onClick={() => { api.openGallery(); tuck(300); }}>Open Pandora</Button></>}
    </div>);
  else if (state === 'saving') node = <div className={ROW}><Sign icon={UploadIcon} on={false} /><Say b={news!.title} /></div>;
  else if (state === 'none') node = <div className={ROW}><Sign icon={CopyIcon} on={false} /><Say b={news!.title} sub={news!.sub} /></div>;
  else if (state === 'saved' || state === 'dupe' || state === 'fail') node = (
    <div className={ROW}>
      {news!.colour ? <span data-src='' data-kyma-still='' aria-hidden className='size-9 flex-none rounded-full ring-1 ring-inset ring-foreground/15' style={{ background: news!.colour }} /> : <Sign icon={state === 'saved' ? CheckIcon : state === 'dupe' ? DuplicateIcon : AlertIcon} />}<Say b={news!.title} sub={news!.sub} />
      {state === 'saved' && news!.ids && news!.coll && <Button variant='ghost' className={x} onClick={() => change(news!.ids!, news!.coll!)}>Change</Button>}
      {state === 'saved' && news!.ids && <Button variant='ghost' className={x} onClick={undo}>Undo</Button>}
      {state === 'dupe' && <Button variant='ghost' className={x} onClick={() => openShelf(news!.hit)}>View it</Button>}
      {state === 'fail' && <span className='flex gap-1.5'><Button className='rounded-full' onClick={news!.retry}>Try again</Button><Button variant='ghost' size='icon' className={x} aria-label='Close' onClick={dismiss}><CloseIcon /></Button></span>}
    </div>);
  else if (state === 'collect') node = (
    <div className='flex size-full flex-col gap-2.5 px-3.5 pb-3.5 pt-3'>
      <div className='flex h-8 flex-none items-center gap-1.5'>
        <b className='flex-1 truncate text-sm font-semibold tabular-nums'>{tray.length ? `${tray.length} in this group` : 'New group'}</b>
        <Button variant='ghost' size='icon' className={x} aria-label='Cancel, and save nothing' title='Cancel. Nothing here is saved (Esc)' onClick={() => stopCollect(false)}><CloseIcon /></Button>
        <Button className='rounded-full' disabled={!tray.length} title={tray.length > 1 ? 'Save them as one card' : 'Save it to your Shelf'} onClick={() => stopCollect(true)}>{tray.length > 1 ? `Save ${tray.length}` : 'Save'}</Button>
      </div>
      {/* it says how only until the first thing is in (Himang, 2026-12-29) */}
      <div className='flex h-[46px] justify-start overflow-hidden'>{!tray.length ? <span className='flex min-w-0 items-center gap-1.5 text-[13px] text-muted-foreground'><Kbd>Ctrl C</Kbd><span className='truncate'>or copy anything to add it to this group</span></span> : (tray.length > 4 ? tray.slice(-4) : tray).map((p) => <span key={p.token} data-kyma-still='' className='pd-shelf-bit relative'>{p.preview && !p.sensitive?.length ? <img src={p.preview} alt='' draggable={false} className='absolute inset-0 size-full object-cover' /> : <Face card={single(notYet(p))} small />}</span>)}</div>
    </div>);
  else if (state === 'open') node = openView();

  function openView() {
    const slot = news?.kind === 'saving' || news?.kind === 'fail' ? news : null, shows = list.slice(0, many), appNames = [...new Set(base.map(app).filter(Boolean))];
    const hint = (id: string) => (kmap[id] ? <DropdownMenuShortcut className='tracking-normal'>{sayKeys(kmap[id])}</DropdownMenuShortcut> : null);
    const selecting = picks.length > 0 || choosing, type = [...TYPES, SETS].find(([, , g]) => g.join() === groups.join()), count = (g: Group[]) => base.filter((c) => g.includes(groupOf(kindOf(c)))).length;
    // Clear takes what is showing: all of it, or only the links while links are showing. A collection's page isn't the Shelf's to clear.
    const off = view === 'all' ? list.filter((c) => !fav.includes(c.id)) : [];
    const clearThem = async () => { const n = await api.mneme.clear(off.map((c) => c.id)); tell({ kind: 'none', title: `${n} off your Shelf, still in Pandora`, uncleared: true }, 7000); };
    return (<>
      <div data-snug={snug() || undefined} className='pd-open'>
        <div data-kyma-still='' className='pd-bar flex min-w-0 items-center'>
          <label className='pd-bar-find flex min-w-24 flex-1 items-center text-sm text-muted-foreground' title={`Kept ${KEPT[keep] || 'for a while'}`}>
            <SearchIcon className='size-4 flex-none' /><input ref={search} value={q} onChange={(e) => setQ(e.target.value)} aria-label='Search your clips' placeholder={list.length > 1 || q ? `Search ${q ? '' : `${list.length} clips`}`.trim() : 'Search'} className='min-w-0 flex-1 bg-transparent text-foreground outline-none placeholder:text-muted-foreground' />
            {q && <button type='button' aria-label='Clear the search' onClick={() => { setQ(''); search.current?.focus(); }} className='flex size-5 items-center justify-center rounded-full hover:text-foreground'><CloseIcon className='size-3.5' /></button>}
          </label>
          {took && !selecting ? <span className='flex flex-none items-center gap-1.5 pr-2 text-xs text-muted-foreground'><CheckIcon className='size-3.5' />{took} copied</span>
            : news?.kind === 'saved' && news.ids ? <>{news.coll && <Button variant='ghost' className={`${x} h-9 flex-none`} onClick={() => change(news.ids!, news.coll!)}>Change</Button>}<Button variant='ghost' className={`${x} h-9 flex-none`} onClick={undo}>Undo</Button></>
            : news?.back || news?.uncleared ? <><span className='flex-none text-xs text-muted-foreground'>{news.title}</span><Button variant='ghost' className={`${x} h-9 flex-none`} onClick={() => { if (news.back) void putBack(news.back); else { dismiss(); void api.mneme.clear([], false).then(() => announce('Back on your Shelf')); } }}>Undo</Button></>
            : news && news.kind !== 'saving' && news.kind !== 'fail' ? <span className='flex-none pr-2 text-xs text-muted-foreground'>{news.title}</span>
            : off.length > 0 && !selecting ? <Button variant='ghost' className={`${x} h-9 flex-none text-muted-foreground`} title={`Take ${off.length === cards.length ? 'everything' : 'these'} off your Shelf. Pinned ones stay, and so does all of it in Pandora.`} onClick={clearThem}><DeleteIcon />Clear</Button> : null}
          <Button variant='ghost' className={`${x} pd-bar-open h-9 flex-none`} title='Open everything you saved' onClick={() => { api.openGallery(); shut(); }}><Mark size={16} heat={heat} />Open Pandora</Button>
          <DropdownMenu onOpenChange={menu}>
            <DropdownMenuTrigger render={<Button variant='ghost' size='icon' className='pd-shelf-ctl w-8 flex-none rounded-full text-muted-foreground' aria-label='More' title='More' />}><MoreIcon /></DropdownMenuTrigger>
            <DropdownMenuContent align='end' className='w-60'>
              <DropdownMenuItem onClick={() => lookAt(null)}><NewNoteIcon />New note{hint('shelfNote')}</DropdownMenuItem>
              <DropdownMenuItem onClick={grab}><GrabTextIcon />Copy text from the screen{hint('grabShortcut')}</DropdownMenuItem>
              <DropdownMenuItem onClick={colour}><PipetteIcon />Pick a colour{hint('pickShortcut')}</DropdownMenuItem>
              <DropdownMenuItem onClick={collect}><StackIcon />Collect several copies{hint('shelfCollect')}</DropdownMenuItem>
              {list.length > 1 && <DropdownMenuItem onClick={() => setChoosing(true)}><SelectIcon />Select several clips</DropdownMenuItem>}
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={() => { api.openGallery('settings:widget'); shut(); }}><SettingsIcon />Settings<DropdownMenuShortcut className='tracking-normal'>Kept {KEPT[keep] || 'for a while'}</DropdownMenuShortcut></DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
        <div data-kyma-still='' role='group' aria-label='What to show' className='pd-bar-2 flex min-w-0 items-center'>
          <button type='button' className='pd-pill pd-pill-round' data-on={view === 'fav' ? '' : undefined} aria-pressed={view === 'fav'} aria-label='Pinned' title='Pinned' onClick={() => { setView(view === 'fav' ? 'all' : 'fav'); }}><StarIcon className='size-4' /></button>
          <DropdownMenu onOpenChange={menu}>
            <DropdownMenuTrigger render={<button type='button' className='pd-pill pd-pill-round' aria-label='Show one type' title='Show one type' />}><GridIcon className='size-4' /></DropdownMenuTrigger>
            <DropdownMenuContent align='start' className='w-52'>
              {[...TYPES, SETS].map(([t, Icon, g]) => { const n = count(g); return (n > 0 || groups.join() === g.join()) && <DropdownMenuItem key={t} onClick={() => { setKinds([...g, ...apps.map((o) => `@${o}`)]); }}><Icon />{t}<DropdownMenuShortcut className='tabular-nums tracking-normal'>{n}</DropdownMenuShortcut></DropdownMenuItem>; })}
              {!base.length && <DropdownMenuItem disabled>Nothing here yet</DropdownMenuItem>}
            </DropdownMenuContent>
          </DropdownMenu>
          {(appNames.length > 0 || apps.length > 0) && <DropdownMenu onOpenChange={menu}>
            <DropdownMenuTrigger render={<button type='button' className='pd-pill pd-pill-round' aria-label='Show what came from one app or site' title='Show what came from one app or site' />}><GlobeIcon className='size-4' /></DropdownMenuTrigger>
            <DropdownMenuContent align='start' className='w-52'>
              {appNames.map((a) => <DropdownMenuItem key={a} onClick={() => { setKinds((l) => [...l.filter((o) => !o.startsWith('@')), `@${a}`]); }}><SourceMark source={a} size={16} className='rounded-[5px]!' />{a}<DropdownMenuShortcut className='tabular-nums tracking-normal'>{base.filter((c) => app(c) === a).length}</DropdownMenuShortcut></DropdownMenuItem>)}
            </DropdownMenuContent>
          </DropdownMenu>}
          <PillRow watch={`${cats.join()}|${kinds.join()}|${view}`}>
            {type && <Pill on icon={type[1]} name={type[0]} n={count(type[2])} title='Show every type again' onClick={() => setKinds(apps.map((o) => `@${o}`))} close />}
            {apps.map((a) => <Pill key={a} on name={a} n={base.filter((c) => app(c) === a).length} title='Show everything again, wherever it came from' onClick={() => setKinds(groups)} close />)}
            <Pill name='All' n={cards.length} on={view === 'all' && !kinds.length} onClick={() => { setView('all'); setKinds([]); }} />
            {cats.map((c) => <Pill key={c} name={labelOf(c)} n={collCount(lib.items, c)} on={view === `#${c}`} onClick={() => { setView(view === `#${c}` ? 'all' : `#${c}`); }} />)}
          </PillRow>
          <CollectionPicker bare open={adding} onOpenChange={(on) => { setAdding(on); menu(on); }} label='Find a collection, or name a new one' list='Your collections' applied={cats} collections={lib.collections} count={(c) => collCount(lib.items, c)}
              onToggle={(c, on) => { void api.mneme.cats(on ? [...cats, c] : cats.filter((o) => o !== c)); if (!on && view === `#${c}`) setView('all'); }}
              onCreate={async (name, up) => { const c = await api.addCollection(name, true, up); await api.mneme.cats([...cats.filter((o) => o !== c), c]); }}
              trigger={<button type='button' className='pd-pill pd-pill-round' aria-label='Choose which collections show here' title='Choose which collections show here'><AddIcon className='size-4' /></button>} />
        </div>
        <div ref={row} data-kyma-still='' onScroll={measure} onWheel={glide} data-more={more || undefined} className='pd-shelf-row flex overflow-x-auto'>
          {slot && <Spot key={`slot-${slot.n}`} slot={slot.kind === 'saving'
            ? <span className='pd-slot pd-slot-up flex size-full flex-col items-center justify-center gap-1.5'><Sign icon={UploadIcon} on={false} /><b className='text-sm font-semibold'>Saving…</b></span>
            : <span data-tone='red' className='pd-slot flex size-full flex-col items-center justify-center gap-1 px-3 text-center'><b className='text-sm font-semibold leading-5'>{slot.title}</b><span className='line-clamp-2 text-xs leading-4 text-muted-foreground'>{slot.sub}</span><span className='mt-1.5 flex gap-1.5'><Button className='rounded-full' onClick={slot.retry}>Try again</Button><Button variant='ghost' size='icon' className={x} aria-label='Close' onClick={dismiss}><CloseIcon /></Button></span></span>} />}
          {shows.map((c, n) => <Spot key={places.current.get(c.id) || c.id} card={c} n={n + 1} fav={fav.includes(c.id)} picked={picks.includes(c.id)} picking={choosing || picks.length > 0} hit={hit === c.id} looked={!!look?.open && look.id === c.id} done={done[c.id] || ''}
            onCopy={() => copy([c])} onPick={(range) => pick(c.id, range)} onLook={() => (look?.open && look.id === c.id ? unlook() : lookAt(c.id))} onStar={() => api.mneme.star(c.id, !fav.includes(c.id))} onDrop={() => dropClip(c.id)} onMenu={(x, y) => { window.clearTimeout(timer.current); setCtx({ id: c.id, x, y }); }} onDragStart={dragOut(c)} onDragEnd={dragDone} />)}
          {!list.length && !slot && (find || view !== 'all' || kinds.length > 0) && <div className='flex h-full flex-1 flex-col items-center justify-center gap-0.5 text-center text-sm'>
            <b className='font-semibold'>{find ? 'Nothing found' : view === 'fav' ? 'Nothing pinned yet' : view !== 'all' ? 'Nothing in here yet' : 'Nothing like that'}</b>
            <span className='text-muted-foreground'>{find ? `Nothing here matches “${q.trim()}”.` : view === 'fav' ? 'Pin a clip with its star and it stays for good.' : 'Press the clock to see everything again.'}</span>
          </div>}
          {list.length < 4 && !find && view === 'all' && !kinds.length && <Room empty={!list.length && !slot} save={keys.save} onNote={() => lookAt(null)} onText={grab} onColour={colour} />}
        </div>
      </div>
      <ShelfTray on={trayUp} cards={picked} gone={gone?.ids.length || 0} note={trayNote} copied={!!took} all={allPicked}
        onCopy={() => { setTrayNote(''); void copy(picked); }} onShare={(as) => { void share(as); }} onJoin={joinPicks} onDelete={() => { void deletePicks(); }} onUndo={() => { void undelete(); }} onAll={pickAll} onOut={pick} onDone={doneChoosing}
        onMenu={menu} onNear={setNearTray} onDragStart={(e) => { if (picked.length) dragOut(picked[0])(e); }} onDragEnd={dragDone} />
      </>
    );
  }

  const size = SIZE[state];
  return (
    <div ref={desk} className='pointer-events-none fixed inset-0 overflow-hidden text-foreground' onMouseMove={() => { if (!full.current && !dwell.current) dwell.current = window.setTimeout(() => { void api.mneme.wanted().then((ok) => { dwell.current = 0; if (ok && !full.current) act.current.hover(true); }, () => { dwell.current = 0; }); }, 350); }}>
      <div className='pd-shelf'><AnimatePresence>{asking && !pulling ? <motion.div key={`ask-${asking.it.id}`} className='pd-saved-look pointer-events-auto text-foreground' style={{ top: (open ? fullH() : SIZE[state][1]) + LOOK_GAP, width: ASK_SHELF, marginLeft: -ASK_SHELF / 2 }}
        initial={{ opacity: 0, y: noMotion() ? 0 : -20 }} animate={{ opacity: 1, y: 0, transition: { type: 'spring', stiffness: 380, damping: 32, delay: 0.18 } }} exit={{ opacity: 0, y: noMotion() ? 0 : -14, transition: { duration: 0.16 } }}>
        <MaskAsk it={by.get(asking.it.id) || asking.it} ask={asking.ask} plain={asking.it.kind !== 'note'} onGone={asked} /></motion.div>
        : fresh.length > 0 && !pulling && <SavedLook key={news!.n} its={fresh} w={SIZE[state][0]} onOpen={() => openShelf(state === 'dupe' ? news!.hit : undefined)}
        onNear={() => { if (!noting) leave(news!.n, 4800); }} onBusy={(on) => { setNoting(on); if (on) window.clearTimeout(timer.current); else leave(news!.n, 2600); }} />}</AnimatePresence></div>
      <section ref={it} aria-label='Shelf' data-tone={tone === 'red' ? 'red' : undefined} className='pd-lit pd-shelf pointer-events-auto left-0 top-0'
        {...onPull}
        onDragEnter={(e) => { e.preventDefault(); if (dragging.current) return; setHot(true); act.current.hover(true); }} onDragOver={(e) => { e.preventDefault(); e.dataTransfer.dropEffect = dragging.current ? 'none' : 'copy'; }}
        onDragLeave={(e) => { if (!(e.currentTarget as Node).contains(e.relatedTarget as Node)) { setHot(false); } }} onDrop={drop}>
        {small && <div aria-hidden className='pd-reach' data-short={freshH ? '' : undefined} />}<div ref={under} aria-hidden className='pd-glow-fill' /><div aria-hidden className='pd-shelf-hair' />
        <button type='button' className='pd-pull' data-out={handle || undefined} data-short={news && !open ? '' : undefined} data-kyma-still='' tabIndex={handle ? 0 : -1} aria-label={open ? 'Shut Shelf' : 'Open Shelf'} aria-expanded={open} title={open ? 'Push up to shut it' : `Pull down to open it${keys.open ? ` (${keys.open})` : ''}`} onClick={() => { if (open) shut(); else openShelf(news?.hit); }}><i /></button>
        <div className='pd-lit-clip'><div ref={face} className='pd-lit-face'>
          <div ref={words} className='pd-shelf-words'><Views now={node ? { key: state, w: state === 'open' ? openWidth() : size[0], h: state === 'open' ? openH() : size[1], node } : null} /></div>
          <div ref={over} data-dw-skip='' aria-hidden className='pd-lit-over' />
        </div></div>
        <div ref={edge} aria-hidden className='pd-lit-edge' />
      </section>
      {/* Right click: the Gallery's own menu. "Open" goes to the save in Pandora; the eye on the card is the quick look. */}
      <div className='pointer-events-auto'><AnimatePresence>
        {ctx && open && ctxCard && <CardMenu key={ctx.id + ctx.x} it={ctxCard.its[0]} many={ctxCard.its} x={ctx.x} y={ctx.y} collections={lib.collections} onClose={() => setCtx(null)}
          onOpen={() => { api.openGallery(ctxCard.its[0].id); shut(); }} onCopy={() => { void copy([ctxCard]); }} onToggleColl={(n, on) => { moves.tick(ctxCard.its.map((i) => i.id), n, on); }}
          onDownload={() => { away.current = true; void api.downloadItem(ctxCard.its[0].id).finally(() => { away.current = false; }); }}
          onSelect={() => { setChoosing(true); pick(ctxCard.id); }} onPin={() => {}} onDelete={() => { void deleteClip(ctxCard); }}
          shelf={{ on: fav.includes(ctx.id), pin: () => { void api.mneme.star(ctx.id, !fav.includes(ctx.id)); }, off: () => { void dropClip(ctx.id); }, here: true }} />}
      </AnimatePresence></div>
      <UnmaskAsk showToast={(t) => announce(t.text)} onOpen={menu} />
      {moves.dialog}
      <CollectionPicker bare open={!!changing && open} onOpenChange={(o) => { if (!o && changing) { setChanging(null); menu(false); } }} spot={changing?.at} label='Move to' applied={changing ? [changing.from] : []} collections={lib.collections} count={(c) => collCount(lib.items, c)}
        onToggle={(n, on, stay) => { if (!changing) return; if (stay || !on) moves.tick(changing.ids, n, on); else void api.collections.move(changing.from, n, changing.ids).then(() => announce(`Moved to ${labelOf(n)}`)); }}
        onCreate={async (n, up) => { if (!changing) return; const { ids, from } = changing; await api.collections.move(from, await api.addCollection(n, true, up), ids); announce(`Moved to ${n}`); }} />
      {look && <div className='pd-shelf pointer-events-auto'><ShelfPreview card={looked} note={writing} open={look.open && open} top={fullH()} lib={lib} tick={moves.tick} fav={!!look.id && fav.includes(look.id)}
        source={() => (look.id === null ? null : words.current!.querySelector(`[data-view=open] [data-clip="${CSS.escape(look.id)}"]`))} ready={() => (shape.current?.height || 0) > 250} onGone={() => setLook((l) => (l && !l.open ? null : l))} onClose={unlook} onMenu={menu}
        onAway={(on) => { away.current = on; }} copyText={putText} copyPicture={(i) => { void api.copyItem(i.id); }} copyAll={(c) => { void copy([c], look.id || ''); }}
        onStar={() => look.id && api.mneme.star(look.id, !fav.includes(look.id))} onDrop={() => look.id && dropClip(look.id)} onEdit={(on) => setLook((l) => (l ? { ...l, edit: on } : l))} all={lib.items} count={(c) => collCount(lib.items, c)}
        onMade={(id) => { void api.mneme.add(id).then(setClips); }} onFull={(id) => { api.openGallery(id || 'note:new'); shut(); }}
        onWritten={(id) => { if (look.id !== null) { setLook((l) => (l ? { ...l, edit: false } : l)); return; } unlook(); if (!id) return;
          tell({ kind: 'saved', title: 'Saved to Shelf', ids: [id] }); }} /></div>}
    </div>
  );
}

/** A place in the row: "Saving…" first, and then the clip itself, in the same element. */
/** A named filter with how many clips it holds. A chosen type or app has a cross: pressing it shows everything again. */
function Pill({ name, n, on = false, icon: Icon, close = false, title, onClick }: { name: string; n: number; on?: boolean; icon?: React.ElementType; close?: boolean; title?: string; onClick: () => void }) {
  return <button type='button' className='pd-pill' data-on={on ? '' : undefined} aria-pressed={on} title={title} onClick={onClick}>{Icon && <Icon className='size-4 flex-none' />}<span className='max-w-36 truncate'>{name}</span><span className='pd-pill-n'>{n}</span>{close && <CloseIcon className='-mr-1 size-3.5 flex-none' />}</button>;
}
/** Where there is room left: how to fill it, and the three things the Shelf can fetch by itself. */
function Room({ empty, save, onNote, onText, onColour }: { empty: boolean; save: string; onNote: () => void; onText: () => void; onColour: () => void }) {
  const b = 'h-8 rounded-full pd-shelf-ctl px-3 text-[13px]';
  return (
    <div data-kyma-still='' className='pd-clip pd-room flex flex-col items-center justify-center gap-3.5 px-4 text-center'>
      <span className='flex flex-col gap-1'>
        <b className='font-heading text-[15px] font-semibold leading-5'>{empty ? 'Your Shelf is clear' : 'Room for more'}</b>
        <span className='text-balance text-[13px] leading-[18px] text-muted-foreground'>Drop something here{save ? <>, or copy it anywhere and press <Kbd className='mx-0.5'>{save}</Kbd></> : os(', or copy it and press Ctrl V')}</span>
      </span>
      <span className='flex flex-wrap justify-center gap-1.5'>
        <Button variant='ghost' className={b} onClick={onNote}><NewNoteIcon />New note</Button>
        <Button variant='ghost' className={b} title='Copy text from the screen' onClick={onText}><GrabTextIcon />Copy text</Button>
        <Button variant='ghost' className={b} title='Pick a colour from the screen' onClick={onColour}><PipetteIcon />Pick a colour</Button>
      </span>
    </div>
  );
}

function Spot({ slot, ...p }: { slot: React.ReactNode } | ({ slot?: undefined } & React.ComponentProps<typeof ClipCard>)) {
  return slot ? <div data-kyma-still='' className='pd-clip'>{slot}</div> : ClipCard(p as React.ComponentProps<typeof ClipCard>);
}

installTips('[data-tip-list]'); // only the lists of names: its other tips are the browser's own
installGlide();
createRoot(document.getElementById('root')!).render(<Shelf />);
