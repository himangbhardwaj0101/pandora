import './tips';
import { announce } from './announce';
import { useGridKeys } from './gridNav';
useGridKeys();
import { Setup, type SetupBackend } from './setup';
import * as React from 'react';
import { createRoot } from 'react-dom/client';
import { warmUp } from './warm';
import { kymaRing } from './kyma';
import {
  AddIcon, ChevronDownIcon, ChevronLeftIcon, ChevronRightIcon, ArrowUpRightIcon, CheckIcon, CloseIcon,
  DeleteIcon, DownloadIcon, FiltersIcon, ExternalIcon, CopyIcon, FolderIcon,
  GridIcon, LinkIcon, MoreIcon, EditIcon, SearchIcon, SendIcon, UploadIcon,
  PaletteIcon, ThemeIcon, AppsIcon, ImageIcon, TextInIcon, TrendIcon, GlobeIcon, StackIcon,
  NoteIcon, PadlockIcon, ShowIcon, HideIcon,
} from './icons';
import {
  api, collArt, COLOR_SWATCHES, errText, fileExt, imgSrc, relTime, shortDate, sourceOf, SOURCE_META, thumbSrc, videoSrc, UNSORTED,
  type Item, type Library, type UpdateState,
} from './api';
import { Mark } from './Mark';
import { HeatLogo } from './HeatLogo';
import { WindowControls } from './titlebar';
import { Crumbs, GRID_GAP, SIDE_W, STRIP_W, Strip, useSidebar, type Place as PageName } from './shell';
import { HeatTick, HeatCross, HeatSpinner, HeatEmpty, HeatDownload } from './HeatIcons';
import { SourceMark } from './SourceMark';
import { MetalButton } from './components/metal-button';
import { SettingsDialog, type SettingsPage, LibraryMissing, ShortcutsSheet, UpdateBanner, OfflineBanner, Tour, CardMenu, SelectionBar, FolderAsk, UnmaskAsk, RevealAsk, askUnmask, askReveal } from './screens';
import { DropSave, tagOf, type DropRun } from './DropSave';
import { KindPicker, ColourBody, LinkBody, ListBody, MaskedBody, detectKind, colourCodes, linkOf, KIND_LABEL, type NoteKind } from './NoteKinds';
import { CollectionPicker, CollDot } from './CollectionPicker';
import { NoteDialog } from './NoteDialog';
import { describe, kindsIn, shown } from './secrets';
import { Textarea } from '@/components/ui/textarea';
import { SettingsIcon, ZipIcon, FolderOpenIcon2, PlayIcon } from './icons';
import { KeyBand } from './GreekKey';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput } from '@/components/ui/input-group';
import { Badge } from '@/components/ui/badge';
import { Kbd } from '@/components/ui/kbd';
import { Skeleton } from '@/components/ui/skeleton';
import { Spinner } from '@/components/ui/spinner';
import { Separator } from '@/components/ui/separator';
import { Switch } from '@/components/ui/switch';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuLabel, DropdownMenuRadioGroup,
  DropdownMenuRadioItem, DropdownMenuTrigger, DropdownMenuCheckboxItem,
} from '@/components/ui/dropdown-menu';
import { TrashView } from './trash';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/components/ui/empty';
import { AnimatePresence, LayoutGroup, MotionConfig, motion, type Variants } from 'motion/react';
import { spring, soft, quick, slide } from './motion';
import './styles.css';
import './autotitle';
import { Shimmer, Orb } from './kit';

type Browse = 'all' | 'images' | 'links' | 'notes';
const isBrowse = (i: Item, b: Browse) => b === 'all' || (b === 'images' ? i.kind === 'image' : b === 'notes' ? i.kind === 'note' : i.kind === 'link');
type Sort = 'recent' | 'oldest' | 'az' | 'colour';
type Filters = { browse: Browse; coll: string | null; bg: 'any' | 'light' | 'dark'; color: string | null; source: string | null };
type Toast = { kind: 'ok' | 'bad' | 'info'; text: string; sub?: string; action?: string; act?: () => void; ms?: number; icon?: 'download' | 'lock' };
type LiveToast = Toast & { id: number; ms: number };
let toastSeq = 0;

const NO_FILTERS: Filters = { browse: 'all', coll: null, bg: 'any', color: null, source: null };
const SOURCES = ['Pinterest', 'Dribbble', 'Behance', 'X', 'Web', 'Screenshot'];
const CORDER = COLOR_SWATCHES.map(([n]) => n);
const LIGHT_HEX = new Set(['#FFFFFF', '#F2E14C', '#E8C9A0', '#22D3BB', '#8C8C8C']);

// First-run setup talks to the app through this (the design preview passes a pretend one).
const setupBackend: SetupBackend = {
  libraryPath: () => api.getSettings().then((s) => s.libraryPath),
  existing: async () => {
    const l = await api.getLibrary();
    if (!l.items.length) return null;
    const newest = [...l.items].sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
    return { count: l.items.length, collections: l.collections.filter((c) => c !== UNSORTED).length, last: newest[0]?.createdAt || null, covers: newest.slice(0, 5).map(thumbSrc).filter((c): c is string => !!c) };
  },
  changeFolder: () => api.changeLibrary().then((s) => (s ? s.libraryPath : null)),
  freshBox: () => api.freshLibrary(),
  shortcut: () => api.getSettings().then((s) => s.shortcut),
  setShortcut: (acc) => api.setSetting('shortcut', acc).then(() => {}),
  onShortcutPressed: (fn) => api.onShortcutPressed(fn),
  finish: async (o) => {
    const s = await api.getSettings();
    if (s.alwaysOnTop !== o.onTop) await api.setSetting('alwaysOnTop', o.onTop);
    if (s.openAtLogin !== o.login) await api.setSetting('openAtLogin', o.login);
    if (s.widgetCorner !== o.showP) await api.setSetting('widgetCorner', o.showP);
    await api.setSetting('setupDone', true);
  },
  win: (a) => api.win(a),
};

function copyText(text: string) {
  try { navigator.clipboard.writeText(text); return; } catch { /* fall back */ }
  const t = document.createElement('textarea'); t.value = text; document.body.appendChild(t); t.select();
  document.execCommand('copy'); t.remove();
}
function isLight(hex: string) {
  const n = parseInt(hex.slice(1), 16); const r = n >> 16, g = (n >> 8) & 255, b = n & 255;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 150;
}
function memberOf(i: Item, coll: string) { return coll === UNSORTED ? i.collections.length === 0 : i.collections.includes(coll); }

function Gallery() {
  const [lib, setLib] = React.useState<Library>({ collections: [], widgetHidden: [], items: [], lastCollection: '' });
  const [loaded, setLoaded] = React.useState(false);
  const [view, setView] = React.useState<'gallery' | 'collections' | 'trash'>(new URLSearchParams(location.search).get('view') === 'trash' ? 'trash' : 'gallery');
  const [f, setF] = React.useState<Filters>(NO_FILTERS);
  const [q, setQ] = React.useState('');
  const [sort, setSort] = React.useState<Sort>('recent');
  const [sortOpen, setSortOpen] = React.useState(false);
  const [filtersOpen, setFiltersOpen] = React.useState(false);
  const [fGroup, setFGroup] = React.useState<'source' | 'color' | 'bg' | 'coll'>('source');
  const [collapsed, setCollapsed] = React.useState<Record<string, boolean>>({});
  const [collFind, setCollFind] = React.useState<string | null>(null); // the sidebar's own "Filter collections" field, once opened
  const panelRef = React.useRef<HTMLDivElement>(null);
  const side = useSidebar(panelRef);
  const [openId, setOpenId] = React.useState<string | null>(null);
  const [hidden, setHidden] = React.useState<string[]>([]); // deleted, waiting out the undo window
  const [saving, setSaving] = React.useState(0);
  const [fresh, setFresh] = React.useState<string[]>([]);
  const [dragId, setDragId] = React.useState<string | null>(null);
  const [dropTarget, setDropTarget] = React.useState<string | null>(null);
  // a card dropped on a collection flies into the row, then the row bumps
  const dragFrom = React.useRef<{ rect: DOMRect; src: string | null } | null>(null);
  const [fly, setFly] = React.useState<{ key: number; from: DOMRect; to: DOMRect; src: string | null; name: string } | null>(null);
  const [landed, setLanded] = React.useState<string | null>(null);
  // several selected (Ctrl / Shift click), right-click menu, and the screens around the grid
  const [selected, setSelected] = React.useState<string[]>([]);
  const selAnchor = React.useRef<string | null>(null);
  const [ctx, setCtx] = React.useState<{ id: string; x: number; y: number } | null>(null);
  const [settingsOpen, setSettingsOpen] = React.useState(false);
  const [noteOpen, setNoteOpen] = React.useState(false);
  const [keysOpen, setKeysOpen] = React.useState(false);
  const [tourStep, setTourStep] = React.useState<number | null>(null);
  const [update, setUpdate] = React.useState<UpdateState | null>(null);
  const [updateLater, setUpdateLater] = React.useState(''); // "available 1.4.0" / "ready 1.4.0" once Later is pressed
  const [settingsPage, setSettingsPage] = React.useState<SettingsPage | undefined>(undefined);
  const [offline, setOffline] = React.useState(() => typeof navigator !== 'undefined' && navigator.onLine === false);
  const [missing, setMissing] = React.useState<string | null>(null);
  const [setup, setSetup] = React.useState(false); // first-run setup, new installs only
  const [widgetKey, setWidgetKey] = React.useState('Ctrl+Shift+P');
  const [trashDays, setTrashDays] = React.useState(30);
  const tourDone = React.useRef(true); // main says whether this person has used Pandora before
  // the drop-to-save pill (DropSave): what was dropped, how far it's got
  const [drop, setDrop] = React.useState<DropRun | null>(null);
  const dropTimer = React.useRef(0);
  const dropAt = React.useRef(0);
  const dropUrls = React.useRef<string[]>([]);
  const dropIds = React.useRef<string[]>([]);
  const cancelUpload = React.useRef(false);
  const [folderAsk, setFolderAsk] = React.useState<{ name: string; files: File[]; into: string | null } | null>(null);
  const [draft, setDraft] = React.useState('');
  const [toasts, setToasts] = React.useState<LiveToast[]>([]);
  const [fileOver, setFileOver] = React.useState<null | { images: number; others: number; folder: boolean }>(null);
  const [searchOpen, setSearchOpen] = React.useState(false);
  const [searchLeaving, setSearchLeaving] = React.useState(false);
  const [detailsLeaving, setDetailsLeaving] = React.useState(false);
  const toastTimers = React.useRef<Record<number, number>>({});
  const searchRef = React.useRef<HTMLButtonElement>(null);
  const deleteTimers = React.useRef<Record<string, number>>({});

  React.useEffect(() => {
    api.onLibrary(setLib);
    api.getLibrary().then((l) => { setLib(l); setLoaded(true); });
    api.onFocusItem((id) => { if (id === 'settings' || id === 'settings:about') { setSettingsPage(id === 'settings:about' ? 'about' : undefined); setSettingsOpen(true); return; } setView('gallery'); setOpenId(id); });
    api.getSettings?.().then((st) => {
      setMissing(st.libraryMissing); setSetup(st.setupDone === false); setWidgetKey(st.shortcut); setTrashDays(st.trashDays || 30); tourDone.current = !!st.tourDone;
      if (st.shortcutTaken) showToast({ kind: 'bad', text: `${st.shortcut.replace(/\+/g, ' ')} is taken by another app`, sub: 'Pick a new shortcut so the widget opens from anywhere.', action: 'Change', act: () => setSettingsOpen(true), ms: 12000 });
    }).catch(() => {});
    api.onUpdate?.(setUpdate);
    api.getUpdate?.().then(setUpdate).catch(() => {});
    const on = () => setOffline(false), off = () => setOffline(true);
    window.addEventListener('online', on); window.addEventListener('offline', off);
    return () => { window.removeEventListener('online', on); window.removeEventListener('offline', off); };
  }, []);
  // The tour runs once, right after a new person's very first save lands.
  // Anyone who had saves before (an update) never sees it unless they ask.
  const hadItems = React.useRef<boolean | null>(null);
  React.useEffect(() => {
    if (!loaded) return;
    const has = lib.items.length > 0;
    if (hadItems.current === false && has && !tourDone.current) window.setTimeout(() => { sideRef.current.setOpen(true); setTourStep(0); }, 900);
    hadItems.current = has;
  }, [loaded, lib.items.length]);
  const sideRef = React.useRef(side); sideRef.current = side; // the tour points at the sidebar, so it opens it first
  const endTour = () => { setTourStep(null); tourDone.current = true; api.setSetting('tourDone', true).catch(() => {}); };

  // Toasts stack (newest at the bottom, at most three). Each one runs its
  // own timer; ones with an action show it as a line that shrinks.
  const dismiss = (id: number) => {
    window.clearTimeout(toastTimers.current[id]); delete toastTimers.current[id];
    setToasts((ts) => ts.filter((x) => x.id !== id));
  };
  const showToast = (t: Toast) => {
    const id = ++toastSeq; const ms = t.ms ?? 5000;
    announce([t.text, t.sub, t.action && `${t.action} is in the notification`].filter(Boolean).join('. '), t.kind === 'bad');
    const live: LiveToast = { ...t, id, ms, act: t.act && (() => { t.act!(); dismiss(id); }) };
    setToasts((ts) => {
      // the same message again replaces the old one instead of stacking
      const keep = ts.filter((x) => !(x.kind === t.kind && x.text === t.text));
      return [...keep, live].slice(-3);
    });
    toastTimers.current[id] = window.setTimeout(() => dismiss(id), ms);
  };
  // Overlays play their exit animation before they go away.
  const closeDetails = () => { setDetailsLeaving(true); window.setTimeout(() => { setOpenId(null); setDetailsLeaving(false); }, 150); };
  const closeSearch = () => { setSearchLeaving(true); window.setTimeout(() => { setSearchOpen(false); setSearchLeaving(false); }, 150); };

  // Back and forward, like a browser: mouse side buttons, Windows app commands and
  // a two-finger sideways swipe on a touchpad. Back closes an open save first.
  type Place = { view: typeof view; f: Filters };
  const nav = React.useRef<{ back: Place[]; fwd: Place[]; cur: Place; moving: boolean }>({ back: [], fwd: [], cur: { view, f }, moving: false });
  React.useEffect(() => {
    const n = nav.current;
    if (n.cur.view === view && n.cur.f === f) return;
    if (!n.moving) { n.back.push(n.cur); n.back = n.back.slice(-50); n.fwd = []; }
    n.moving = false; n.cur = { view, f };
  }, [view, f]);
  const goRef = React.useRef<(dir: 'back' | 'forward') => void>(() => {});
  goRef.current = (dir) => {
    const n = nav.current;
    if (dir === 'back' && openId) { closeDetails(); return; }
    if (dir === 'back' && searchOpen) { closeSearch(); return; }
    const to = dir === 'back' ? n.back.pop() : n.fwd.pop();
    if (!to) return;
    (dir === 'back' ? n.fwd : n.back).push(n.cur);
    n.moving = true; setView(to.view); setF(to.f);
  };
  React.useEffect(() => {
    api.onNav?.((d) => goRef.current(d));
    const onMouse = (e: MouseEvent) => { if (e.button === 3 || e.button === 4) { e.preventDefault(); goRef.current(e.button === 3 ? 'back' : 'forward'); } };
    let acc = 0, last = 0, cool = 0;
    const onWheel = (e: WheelEvent) => {
      if (Math.abs(e.deltaX) < Math.abs(e.deltaY) * 1.5 || e.ctrlKey) return;
      // leave sideways scrolling to anything that can actually scroll sideways
      for (let el = e.target as HTMLElement | null; el && el !== document.body; el = el.parentElement) if (el.scrollWidth > el.clientWidth + 1 && /(auto|scroll)/.test(getComputedStyle(el).overflowX)) return;
      const now = performance.now();
      if (now - last > 250) acc = 0;
      last = now; if (now < cool) return;
      acc += e.deltaX;
      if (Math.abs(acc) > 160) { goRef.current(acc < 0 ? 'back' : 'forward'); acc = 0; cool = now + 700; }
    };
    window.addEventListener('mouseup', onMouse); window.addEventListener('wheel', onWheel, { passive: true });
    return () => { window.removeEventListener('mouseup', onMouse); window.removeEventListener('wheel', onWheel); };
  }, []);

  const all = React.useMemo(() => lib.items.filter((i) => !hidden.includes(i.id)), [lib.items, hidden]);
  const has = (colour: string) => all.some((i) => i.color === colour);
  const trash = lib.trash || [];
  const nameQ = q.trim().toLowerCase();

  const matches = (i: Item, ...skip: (keyof Filters | 'q' | undefined)[]) =>
    (skip.includes('browse') || isBrowse(i, f.browse)) &&
    (skip.includes('coll') || !f.coll || memberOf(i, f.coll)) &&
    (skip.includes('bg') || f.bg === 'any' || i.tone === f.bg) &&
    (skip.includes('color') || !f.color || i.color === f.color) &&
    (skip.includes('source') || !f.source || sourceOf(i) === f.source) &&
    (skip.includes('q') || !nameQ || searchable(i).includes(nameQ));

  const filtered = all.filter((i) => matches(i));
  const visible = sort === 'oldest' ? [...filtered].reverse()
    : sort === 'az' ? [...filtered].sort((a, b) => (a.title || '').localeCompare(b.title || ''))
    : sort === 'colour' ? [...filtered].sort((a, b) => CORDER.indexOf(a.color || '') - CORDER.indexOf(b.color || ''))
    : filtered;

  const openIdx = openId ? visible.findIndex((i) => i.id === openId) : -1;
  const openItem = openId ? (visible[openIdx] || all.find((i) => i.id === openId) || null) : null;

  // ---------- actions ----------
  const deleteItem = (it: Item) => {
    setHidden((h) => [...h, it.id]);
    if (openId === it.id) setOpenId(null);
    deleteTimers.current[it.id] = window.setTimeout(() => { api.deleteItem(it.id); delete deleteTimers.current[it.id]; }, 5200);
    showToast({ kind: 'info', text: `Deleted “${it.title || 'Untitled'}”`, sub: `Moved to Trash. It stays there for ${trashDays} days.`, action: 'Undo',
      act: () => { window.clearTimeout(deleteTimers.current[it.id]); delete deleteTimers.current[it.id]; setHidden((h) => h.filter((x) => x !== it.id)); } });
  };
  const deleteMany = (ids: string[]) => {
    if (ids.length === 1) { const it = all.find((i) => i.id === ids[0]); if (it) deleteItem(it); setSelected([]); return; }
    setHidden((h) => [...h, ...ids]); setSelected([]);
    const key = ids.join(',');
    deleteTimers.current[key] = window.setTimeout(() => { ids.forEach((id) => api.deleteItem(id)); delete deleteTimers.current[key]; }, 5200);
    showToast({ kind: 'info', text: `Deleted ${ids.length} saves`, sub: `Moved to Trash. It stays there for ${trashDays} days.`, action: 'Undo',
      act: () => { window.clearTimeout(deleteTimers.current[key]); delete deleteTimers.current[key]; setHidden((h) => h.filter((x) => !ids.includes(x))); } });
  };
  // Undo a save straight from its toast: it goes to Trash and can be put back.
  const undoSave = (ids: string[]) => {
    ids.forEach((id) => api.deleteItem(id));
    showToast({ kind: 'info', text: ids.length > 1 ? `Took ${ids.length} out of the box` : 'Took it out of the box', sub: `It’s in Trash for ${trashDays} days.`, action: 'Put back', act: () => { api.restoreFromTrash(ids); } });
  };
  const toggleSel = (id: string, range: boolean) => {
    if (range && selAnchor.current) {
      const a = visible.findIndex((i) => i.id === selAnchor.current), b = visible.findIndex((i) => i.id === id);
      if (a >= 0 && b >= 0) { const span = visible.slice(Math.min(a, b), Math.max(a, b) + 1).map((i) => i.id); setSelected((sel) => [...new Set([...sel, ...span])]); return; }
    }
    selAnchor.current = id;
    setSelected((sel) => (sel.includes(id) ? sel.filter((x) => x !== id) : [...sel, id]));
  };
  const copyOne = async (id: string) => { const r = await api.copyItem(id); showToast({ kind: 'ok', text: r === 'image' ? 'Image copied' : r === 'link' ? 'Link copied' : r === 'text' ? 'Text copied' : 'Nothing to copy', sub: r === 'image' ? 'Paste it into Figma, Slack or anywhere' : undefined, ms: 2600 }); };

  // If the window closes, finish any deletes that were waiting for Undo.
  React.useEffect(() => {
    const flush = () => Object.keys(deleteTimers.current).forEach((key) => key.split(',').forEach((id) => api.deleteItem(id)));
    window.addEventListener('beforeunload', flush);
    return () => window.removeEventListener('beforeunload', flush);
  }, []);

  const addToColl = async (id: string, name: string) => {
    if (name === UNSORTED) { await api.updateItem(id, { collections: [] }); return; }
    await api.setInCollection(id, name, true);
    const it = lib.items.find((i) => i.id === id);
    showToast({ kind: 'ok', text: `Added to ${name}`, sub: it?.title, action: 'Undo', act: () => { api.setInCollection(id, name, false); } });
  };

  const intoColl = f.coll && f.coll !== UNSORTED ? f.coll : null;
  // A save that turns out to hold something private (a password in a note, a key read from a
  // screenshot) gets one toast offering to mask it. Saves already in the box when the window opened don't.
  const seenSensitive = React.useRef(new Set<string>());
  const primed = React.useRef(false);
  React.useEffect(() => {
    if (!loaded) return;
    if (!primed.current) { primed.current = true; all.forEach((i) => seenSensitive.current.add(i.id)); return; }
    for (const i of all) if (i.sensitive?.length && i.masked === undefined && !seenSensitive.current.has(i.id)) { seenSensitive.current.add(i.id); offerMask(i); }
  }, [all, loaded]); // eslint-disable-line react-hooks/exhaustive-deps
  const markFresh = (id: string) => { setFresh((x) => [...x, id]); window.setTimeout(() => setFresh((x) => x.filter((y) => y !== id)), 2600); };
  const quickLink = async (text: string) => {
    setSaving((n) => n + 1);
    try {
      const { item, warning } = await api.quickSaveLink(text, intoColl);
      markFresh(item.id);
      showToast({ kind: 'ok', text: `Saved to ${item.collections[0] || UNSORTED}`, sub: warning || 'Colours are picked out automatically', action: 'Undo', act: () => undoSave([item.id]) });
    } catch (e) {
      showToast({ kind: 'bad', text: 'Couldn\'t save that link', sub: errText(e), action: 'Retry', act: () => { quickLink(text); } });
    } finally { setSaving((n) => n - 1); }
  };
  // Plain text becomes a note. If it looks private, the toast offers to mask it.
  const quickNote = async (text: string, title?: string, masked?: boolean) => {
    setSaving((n) => n + 1);
    try {
      const item = await api.quickSaveText(text, intoColl, title, masked);
      markFresh(item.id);
      seenSensitive.current.add(item.id);
      if (item.sensitive?.length && item.masked === undefined) offerMask(item);
      else showToast({ kind: 'ok', text: `Note saved to ${item.collections[0] || UNSORTED}`, sub: item.masked ? 'Masked: it stays hidden until you show it' : undefined, action: 'Undo', act: () => undoSave([item.id]) });
    } catch (e) {
      showToast({ kind: 'bad', text: 'Couldn\'t save that note', sub: errText(e) });
    } finally { setSaving((n) => n - 1); }
  };
  const offerMask = (it: Item) => showToast({ kind: 'info', icon: 'lock', text: `Looks like ${describe(it.sensitive)}`, sub: `In “${shown({ masked: true }, it.title)}”. Mask it so it stays hidden until you show it?`, action: 'Mask', act: () => { api.updateItem(it.id, { masked: true }); }, ms: 9000 });
  // Saves what's on the clipboard: a picture first, else a link, else text (a note).
  const pasteCopied = async () => {
    const b = await api.clipboardImage().catch(() => null);
    if (b) { quickFile(new File([b], 'image.png', { type: 'image/png' })); return; }
    const r = await api.pasteClipboard().catch(() => null);
    if (r && 'needsLink' in r && r.needsLink) { quickLink(r.needsLink); return; }
    if (r && 'needsText' in r && r.needsText) { quickNote(r.needsText); return; }
    showToast({ kind: 'info', text: 'Nothing to paste yet', sub: 'Copy a picture (Win Shift S), a link or some text first' });
  };
  const quickFile = async (file: File, target: string | null = intoColl) => {
    const bytes = new Uint8Array(await file.arrayBuffer());
    // Same screenshot pasted twice: say so instead of saving a copy.
    const dup = await api.findDuplicateImage(bytes).catch(() => null);
    if (dup) { showToast({ kind: 'info', text: 'Already in your box', sub: `Saved ${relTime(dup.createdAt)}${dup.collections[0] ? ` in ${dup.collections[0]}` : ''}`, action: 'View', act: () => setOpenId(dup.id) }); return; }
    setSaving((n) => n + 1);
    try {
      const item = await api.quickSaveImage(bytes, fileExt(file.type), target);
      markFresh(item.id);
      showToast({ kind: 'ok', text: `Saved to ${item.collections[0] || UNSORTED}`, action: 'Undo', act: () => undoSave([item.id]) });
    } catch (e) {
      showToast({ kind: 'bad', text: 'Couldn\'t save that image', sub: errText(e) });
    } finally { setSaving((n) => n - 1); }
  };

  // ---------- global keys, paste and drop ----------
  React.useEffect(() => {
    const typing = () => { const el = document.activeElement as HTMLElement | null; return !!el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA'); };
    const onKey = (e: KeyboardEvent) => {
      if (setup) return; // first-run setup has the keyboard
      const busy = openId || searchOpen || settingsOpen || noteOpen || keysOpen || tourStep !== null || !!folderAsk;
      if (e.key === '/' && !typing() && !openId) { e.preventDefault(); setView('gallery'); setSearchOpen(true); return; }
      if (e.key === '?' && !typing() && !busy) { e.preventDefault(); setKeysOpen(true); return; }
      if ((e.key === 'n' || e.key === 'N') && !e.ctrlKey && !e.metaKey && !e.altKey && !typing() && !busy && !setup) { e.preventDefault(); setNoteOpen(true); return; }
      if ((e.key === 'b' || e.key === 'B') && e.ctrlKey && !e.shiftKey && !e.altKey && !typing()) { e.preventDefault(); if (!busy) side.setOpen(!side.open); return; }
      if (e.key === ',' && e.ctrlKey) { e.preventDefault(); setSettingsOpen(true); return; }
      if (busy || typing()) return;
      if ((e.key === 'a' || e.key === 'A') && e.ctrlKey && view === 'gallery' && visible.length) { e.preventDefault(); setSelected(visible.map((i) => i.id)); return; }
      if ((e.key === 'Delete' || e.key === 'Backspace') && selected.length) { e.preventDefault(); deleteMany(selected); return; }
      if (e.key === 'Escape') { if (ctx) setCtx(null); else if (side.narrow && side.open) side.setOpen(false); else if (selected.length) setSelected([]); else if (sortOpen) setSortOpen(false); else if (filtersOpen) setFiltersOpen(false); }
    };
    const onPaste = (e: ClipboardEvent) => {
      if (openId || setup) return;
      // A picture is saved wherever focus is (search box included); text only when not typing.
      const img = [...(e.clipboardData?.items || [])].find((i) => i.kind === 'file' && i.type.startsWith('image/'));
      if (img) { e.preventDefault(); const file = img.getAsFile(); if (file) quickFile(file); return; }
      const text = e.clipboardData?.getData('text/plain')?.trim();
      if (typing() || searchOpen) { if (!text) { e.preventDefault(); api.clipboardImage().then((b) => { if (b) quickFile(new File([b], 'image.png', { type: 'image/png' })); }, () => {}); } return; }
      if (text && /^(https?:\/\/|www\.|pin\.it\/)/i.test(text) && !/\s/.test(text)) { e.preventDefault(); quickLink(text); return; }
      if (text) { e.preventDefault(); quickNote(text); return; }
      if (!text) { e.preventDefault(); api.clipboardImage().then((b) => { if (b) quickFile(new File([b], 'image.png', { type: 'image/png' })); }, () => {}); }
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('paste', onPaste);
    return () => { document.removeEventListener('keydown', onKey); document.removeEventListener('paste', onPaste); };
  });

  // ---------- dropping files from the computer or a browser tab ----------
  const MAX = 25 * 1024 * 1024;
  const isImg = (f: File) => f.type.startsWith('image/');
  // Saves a batch one by one: progress card with Cancel, duplicates skipped,
  // non-images listed, cards dropping in as each one lands.
  const saveFiles = async (files: File[], into: string | null, skippedOther: string[] = []) => {
    const imgs = files.filter(isImg);
    const others = [...skippedOther, ...files.filter((f) => !isImg(f)).map((f) => f.name)];
    if (!imgs.length) { showToast({ kind: 'bad', text: 'Pandora saves images only', sub: others.length ? `Skipped ${others.slice(0, 3).join(', ')}${others.length > 3 ? ` and ${others.length - 3} more` : ''}` : undefined }); return; }
    const target = into === UNSORTED ? null : into ?? intoColl;
    let checked = false;
    if (imgs.length === 1 && !others.length) {
      const dup = await api.findDuplicateImage(new Uint8Array(await imgs[0].arrayBuffer())).catch(() => null);
      // Already in the box: the drop pill lands red (Kyma), with View.
      if (dup) { const key = startDrop(imgs, target); landDrop(key, 'Already saved', `Saved ${relTime(dup.createdAt)}${dup.collections[0] ? ` in ${dup.collections[0]}` : ''}`, [dup.id], true); return; }
      checked = true;
    }
    const key = startDrop(imgs, target);
    cancelUpload.current = false;
    let saved = 0, dupes = 0, failed = 0; const ids: string[] = []; let to = target;
    for (let k = 0; k < imgs.length; k++) {
      if (cancelUpload.current) break;
      const f = imgs[k];
      const where = target ? `${target} · ` : '';
      setDrop((d) => d && d.key === key ? { ...d, done: k, sub: f.size > MAX ? `${where}${(f.size / 1048576).toFixed(0)} MB, this one takes a moment` : `${where}${f.name || 'Pasted image'}` } : d);
      // visual tests hold the pill mid-fill to photograph it
      while (k > 0 && (window as { __pdHoldDrop?: boolean }).__pdHoldDrop) await new Promise((r) => window.setTimeout(r, 150));
      try {
        const bytes = new Uint8Array(await f.arrayBuffer());
        if (!checked && await api.findDuplicateImage(bytes)) { dupes++; continue; }
        setSaving((n) => n + 1);
        try { const item = await api.quickSaveImage(bytes, fileExt(f.type), target); markFresh(item.id); ids.push(item.id); to = item.collections[0] || to; saved++; }
        finally { setSaving((n) => n - 1); }
      } catch { failed++; }
    }
    const parts = [dupes && `${dupes} already saved, skipped`, failed && `${failed} couldn't be read`, others.length && `skipped ${others.length} other ${others.length === 1 ? 'file' : 'files'}`].filter(Boolean);
    const stopped = cancelUpload.current ? ' (stopped)' : '';
    if (saved) landDrop(key, saved > 1 ? `${saved} in the box${stopped}` : 'In the box', [to || UNSORTED, ...parts].join(' · '), ids);
    else if (dupes && !failed && !stopped) landDrop(key, `All ${dupes} were already saved`, parts.slice(1).join(' · ') || 'Nothing new went in', [], true);
    else { clearDrop(); showToast({ kind: dupes ? 'info' : 'bad', text: dupes ? `All ${dupes} were already saved` : `Nothing was saved${stopped}`, sub: parts.join(' · ') || undefined }); }
  };
  // The drop pill: starts as soon as something lands, fills as it saves,
  // then says where it went and offers Undo for a few seconds.
  const clearDrop = () => {
    window.clearTimeout(dropTimer.current);
    dropUrls.current.forEach((u) => URL.revokeObjectURL(u)); dropUrls.current = [];
    setDrop(null);
  };
  const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const startDrop = (files: File[], into: string | null, link?: string) => {
    clearDrop();
    // Only the first few become little cards; nothing else is read for this.
    const thumbs = files.slice(0, 3).map((f) => URL.createObjectURL(f));
    dropUrls.current = thumbs;
    const key = Date.now();
    let host = ''; try { host = link ? new URL(link).hostname.replace(/^www\./, '') : ''; } catch { /* not a full link */ }
    setDrop({ key, phase: 'catch', kind: link ? 'link' : 'image', thumbs, tag: link ? 'LINK' : tagOf(files[0]), total: link ? 1 : files.length, done: 0,
      title: 'Into the box…', sub: link ? `Getting the picture from ${host || 'the page'}` : into ? `Going into ${into}` : undefined });
    dropAt.current = performance.now();
    // Taking a while (about a second): say so, in words, instead of leaving the pill silent.
    window.setTimeout(() => setDrop((d) => d && d.key === key && d.phase !== 'done' && d.total === 1 && !calm() ? { ...d, title: 'Still saving…', sub: 'This one is taking a moment' } : d), 1800);
    dropTimer.current = window.setTimeout(() => setDrop((d) => d && d.key === key && d.phase === 'catch' ? { ...d, phase: 'carry' } : d), calm() ? 0 : 380);
    return key;
  };
  const landDrop = async (key: number, title: string, sub: string, ids: string[], dupe = false) => {
    // A fast save still gets its moment: the card lands and the fill gets going first.
    const wait = calm() ? 0 : 900 - (performance.now() - dropAt.current);
    if (wait > 0) await new Promise((r) => window.setTimeout(r, wait));
    window.clearTimeout(dropTimer.current);
    dropIds.current = ids;
    setDrop((d) => d && d.key === key ? { ...d, phase: 'done', done: ids.length, title, sub, dupe } : d);
    dropTimer.current = window.setTimeout(clearDrop, 4600);
  };
  React.useEffect(() => () => { dropUrls.current.forEach((u) => URL.revokeObjectURL(u)); }, []);
  // A link or picture dragged in from a browser.
  const dropLink = async (url: string, into: string | null) => {
    const target = into && into !== UNSORTED ? into : intoColl;
    const key = startDrop([], target, url);
    setSaving((n) => n + 1);
    try {
      const { item, warning } = await api.quickSaveLink(url, target);
      markFresh(item.id);
      landDrop(key, 'In the box', [item.collections[0] || UNSORTED, warning].filter(Boolean).join(' · '), [item.id]);
    } catch (e) {
      clearDrop();
      showToast({ kind: 'bad', text: 'Couldn\'t save that link', sub: errText(e), action: 'Retry', act: () => { dropLink(url, into); } });
    } finally { setSaving((n) => n - 1); }
  };
  // A dropped folder: read the images inside (and in its sub-folders), then ask first.
  const readFolder = (dir: FileSystemDirectoryEntry) => new Promise<File[]>((resolve) => {
    const out: File[] = []; let pending = 0;
    const walk = (d: FileSystemDirectoryEntry) => {
      pending++;
      const reader = d.createReader();
      const next = () => reader.readEntries(async (ents) => {
        if (!ents.length) { if (--pending === 0) resolve(out); return; }
        for (const en of ents) {
          if (en.isDirectory) walk(en as FileSystemDirectoryEntry);
          else await new Promise<void>((r) => (en as FileSystemFileEntry).file((f) => { if (isImg(f)) out.push(f); r(); }, () => r()));
        }
        next();
      }, () => { if (--pending === 0) resolve(out); });
      next();
    };
    walk(dir);
  });
  const takeDrop = async (dt: DataTransfer, into: string | null) => {
    const entries = [...dt.items].map((i) => i.webkitGetAsEntry?.()).filter(Boolean) as FileSystemEntry[];
    const folder = entries.find((en) => en.isDirectory) as FileSystemDirectoryEntry | undefined;
    if (folder) {
      const files = await readFolder(folder);
      if (!files.length) { showToast({ kind: 'bad', text: `No images in “${folder.name}”`, sub: 'Pandora saves images only' }); return; }
      setFolderAsk({ name: folder.name, files, into }); return;
    }
    const files = [...dt.files];
    if (files.length) { saveFiles(files, into); return; }
    // dragged from a browser: prefer the picture itself over the page link
    const html = dt.getData('text/html');
    const img = /<img[^>]+src=["'](https?:[^"']+)["']/i.exec(html)?.[1];
    const url = img || dt.getData('text/uri-list').split('\n').find((l) => l && !l.startsWith('#'))?.trim();
    if (url) dropLink(url, into);
  };
  const onWindowDrop = (e: React.DragEvent) => {
    setFileOver(null);
    if (dragId) return;
    e.preventDefault();
    if (e.dataTransfer.files.length || e.dataTransfer.types.includes('text/uri-list')) kymaRing(e.clientX, e.clientY);
    takeDrop(e.dataTransfer, null);
  };
  const peekDrag = (dt: DataTransfer) => {
    const items = [...dt.items].filter((i) => i.kind === 'file');
    return { images: items.filter((i) => i.type.startsWith('image/')).length, others: items.filter((i) => i.type && !i.type.startsWith('image/')).length, folder: items.some((i) => !i.type) };
  };

  // ---------- derived ----------
  const countColl = (c: string) => all.filter((i) => i.collections.includes(c)).length;
  // What a card can do. The object never changes, so a card is only drawn again when something it shows has changed
  // (folding the sidebar used to redraw every save); each call goes to the newest version.
  const cardDo: CardActions = {
    open: (it, e) => { if (e.ctrlKey || e.metaKey || e.shiftKey || selected.length) toggleSel(it.id, e.shiftKey); else setOpenId(it.id); },
    menu: (it, e) => { e.preventDefault(); let x = e.clientX, y = e.clientY; if (!x && !y) { const r = e.currentTarget.getBoundingClientRect(); x = r.left + 16; y = r.top + 48; } setCtx({ id: it.id, x, y }); },
    copy: (it) => { copyOne(it.id); },
    toggleColl: (it, name, on) => { api.setInCollection(it.id, name, on); },
    count: countColl,
    dragStart: (it, e) => { e.dataTransfer.setData('text/plain', it.title); e.dataTransfer.effectAllowed = 'copy'; dragFrom.current = { rect: e.currentTarget.getBoundingClientRect(), src: thumbSrc(it) }; setDragId(it.id); },
    dragEnd: () => { setDragId(null); setDropTarget(null); },
  };
  const cardNow = React.useRef(cardDo); cardNow.current = cardDo;
  const [cardOn] = React.useState<CardActions>(() => ({
    open: (it, e) => cardNow.current.open(it, e), menu: (it, e) => cardNow.current.menu(it, e), copy: (it) => cardNow.current.copy(it),
    toggleColl: (it, name, on) => cardNow.current.toggleColl(it, name, on), count: (name) => cardNow.current.count(name),
    dragStart: (it, e) => cardNow.current.dragStart(it, e), dragEnd: () => cardNow.current.dragEnd(),
  }));
  const count = (fn: (i: Item) => boolean, skip: keyof Filters) => all.filter((i) => matches(i, skip) && fn(i)).length;
  const collRows = [...lib.collections, UNSORTED].filter((c) => !collFind?.trim() || c.toLowerCase().includes(collFind.trim().toLowerCase()));
  const chips: { label: string; kind?: string; hex?: string; clear: () => void }[] = [];
  if (nameQ) chips.push({ label: `“${q.trim()}”`, kind: 'search', clear: () => setQ('') });
  // Where you are (a collection, or Screenshots / Links / Notes on its own) is in the title and the breadcrumbs, so it isn't a chip.
  if (f.color) chips.push({ label: f.color, hex: (COLOR_SWATCHES.find(([n]) => n === f.color) || [])[1], clear: () => setF({ ...f, color: null }) });
  if (f.browse !== 'all' && f.coll) chips.push({ label: f.browse === 'images' ? 'screenshots only' : f.browse === 'notes' ? 'notes only' : 'links only', clear: () => setF({ ...f, browse: 'all' }) });
  if (f.bg !== 'any') chips.push({ label: f.bg, kind: 'background', clear: () => setF({ ...f, bg: 'any' }) });
  if (f.source) chips.push({ label: f.source, kind: 'from', clear: () => setF({ ...f, source: null }) });
  const clearAll = () => { setF(NO_FILTERS); setQ(''); };
  const clearFilters = () => { setF({ ...NO_FILTERS, coll: f.coll, browse: f.coll ? 'all' : f.browse }); setQ(''); }; // stays on this page
  const activeCount = [f.color, f.source, f.bg !== 'any', f.browse !== 'all', f.coll].filter(Boolean).length;
  const extraCount = [f.color, f.source, f.bg !== 'any', f.browse !== 'all' && f.coll].filter(Boolean).length;
  const here = all.filter((i) => (f.coll ? memberOf(i, f.coll) : isBrowse(i, f.browse))).length;

  const firstRun = loaded && lib.items.length === 0 && saving === 0;
  const emptyColl = !!f.coll && !all.some((i) => memberOf(i, f.coll!)) && saving === 0;
  const noMatch = !firstRun && !emptyColl && visible.length === 0 && saving === 0;

  const heading = f.coll ? f.coll : f.browse === 'images' ? 'Screenshots' : f.browse === 'links' ? 'Links' : f.browse === 'notes' ? 'Notes' : 'All saves';

  const page: PageName = view === 'trash' ? 'trash' : view === 'collections' || f.coll ? 'collections' : f.browse === 'notes' ? 'notes' : 'gallery';
  const goPage = (p: PageName) => {
    if (p === 'collections') { setView('collections'); setF({ ...f, coll: null }); }
    else { setF({ ...NO_FILTERS, browse: p === 'notes' ? 'notes' : 'all' }); setQ(''); setView('gallery'); }
    if (side.narrow) side.setOpen(false);
  };
  const crumbs = page === 'trash' ? { icon: <DeleteIcon />, page: 'Trash' }
    : page === 'notes' ? { icon: <NoteIcon />, page: 'Notes' }
    : page === 'collections' ? { icon: <FolderIcon />, page: 'Collections', onPage: () => goPage('collections'),
      here: view === 'gallery' && f.coll ? <><span aria-hidden className='size-4 flex-none rounded-md' style={{ background: collArt(f.coll) }} /><span className='truncate'>{f.coll}</span></> : undefined }
    : { icon: <ImageIcon />, page: 'Gallery', onPage: () => goPage('gallery'), here: f.browse === 'images' ? 'Screenshots' : f.browse === 'links' ? 'Links' : undefined };

  return (
    <>
    <div
      inert={setup || undefined}
      className='pd-window-in relative flex h-screen overflow-hidden bg-sidebar text-foreground'
      style={{ '--pd-grid': side.cols } as React.CSSProperties}
      onDragOver={(e) => {
        if (dragId) return;
        const types = [...e.dataTransfer.types];
        if (types.includes('Files') || types.includes('text/uri-list')) { e.preventDefault(); if (!fileOver) setFileOver(peekDrag(e.dataTransfer)); }
      }}
      onDragLeave={(e) => { if (!e.relatedTarget || !(e.currentTarget as Node).contains(e.relatedTarget as Node)) setFileOver(null); }}
      onDrop={(e) => { if (setup) { e.preventDefault(); return; } onWindowDrop(e); }}
    >
      <Strip place={page} sideOpen={side.open} onSearch={() => setSearchOpen(true)} onSettings={() => setSettingsOpen(true)} onSide={() => side.setOpen(!side.open)} onGo={goPage} />

      {/* ---------------- sidebar ---------------- */}
      <nav id='pd-sidebar' aria-label='Library' inert={!side.open} style={{ left: STRIP_W, width: SIDE_W }}
        className={`absolute inset-y-0 flex flex-col bg-sidebar text-sidebar-foreground transition-[opacity,translate,visibility] duration-[340ms] [transition-timing-function:var(--pd-fold)] ${side.narrow ? 'z-[9] border-r border-sidebar-border shadow-2xl' : ''} ${side.open ? '' : side.narrow ? 'invisible -translate-x-full' : 'invisible -translate-x-6 opacity-0'}`}>
        <div className='drag flex h-16 flex-none items-center px-5 pt-2 font-heading text-[15px] font-semibold tracking-tight'>Pandora</div>
        <div className='pd-side-list flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-3 pb-6'>
        <Section id='browse' title='Library' collapsed={collapsed} setCollapsed={setCollapsed}>
          {([['all', 'Everything', GridIcon], ['images', 'Screenshots', ImageIcon], ['links', 'Links', LinkIcon]] as [Browse, string, React.ElementType][]).map(([k, label, Icon]) => (
            <SideRow key={k} on={view === 'gallery' && f.browse === k && !(k === 'all' && f.coll)} label={label} icon={<Icon className='size-4 text-muted-foreground' />}
              count={k === 'all' ? all.filter((i) => matches(i, 'browse', 'coll')).length : count((i) => isBrowse(i, k), 'browse')}
              onClick={() => { setF({ ...f, browse: k, coll: k === 'all' ? null : f.coll }); setView('gallery'); side.narrow && side.setOpen(false); }} />
          ))}
          <SideRow on={view === 'trash'} label='Trash' count={trash.length} icon={<DeleteIcon className='size-4 text-muted-foreground' />} onClick={() => { setView('trash'); side.narrow && side.setOpen(false); }} />
        </Section>

        <Section id='colls' title='Collections' collapsed={collapsed} setCollapsed={setCollapsed}
          extra={<span className='flex items-center gap-0.5 text-muted-foreground'>
            <Button variant='ghost' size='icon-xs' className='[&_svg]:size-3.5' aria-label='Filter collections' title='Filter collections' aria-expanded={collFind !== null} onClick={() => { setCollapsed((c) => ({ ...c, colls: false })); setCollFind(collFind === null ? '' : null); }}><SearchIcon /></Button>
            <Button variant='ghost' size='icon-xs' className='[&_svg]:size-3.5' aria-label='New collection' title='New collection' onClick={() => { setView('collections'); window.setTimeout(() => window.dispatchEvent(new Event('pd:new-collection'))); side.narrow && side.setOpen(false); }}><AddIcon /></Button>
          </span>}>
          {collFind !== null && (
            <InputGroup className='pd-section-in mb-1 h-8'>
              <InputGroupAddon><SearchIcon className='size-3.5' /></InputGroupAddon>
              <InputGroupInput autoFocus value={collFind} aria-label='Filter collections' placeholder='Filter collections' onChange={(e) => setCollFind(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); setCollFind(null); } }} />
            </InputGroup>
          )}
          {collRows.map((name) => {
            const tgt = dropTarget === name;
            const on = view === 'gallery' && f.coll === name;
            return (
              <button
                key={name} type='button' title={name} aria-current={on ? 'page' : undefined}
                onClick={() => { setF({ ...f, coll: f.coll === name ? null : name }); setView('gallery'); side.narrow && side.setOpen(false); }}
                onDragOver={(e) => { if (!dragId && !e.dataTransfer.types.includes('Files') && !e.dataTransfer.types.includes('text/uri-list')) return; e.preventDefault(); e.stopPropagation(); e.dataTransfer.dropEffect = 'copy'; if (dropTarget !== name) setDropTarget(name); }}
                onDragLeave={() => { if (dropTarget === name) setDropTarget(null); }}
                onDrop={(e) => {
                  e.preventDefault(); e.stopPropagation(); const id = dragId; setDragId(null); setDropTarget(null); setFileOver(null);
                  // files from the computer go straight into this collection
                  if (!id) { setLanded(name); window.setTimeout(() => setLanded(null), 600); takeDrop(e.dataTransfer, name); return; }
                  if (dragFrom.current && !matchMedia('(prefers-reduced-motion: reduce)').matches) setFly({ key: Date.now(), from: dragFrom.current.rect, to: e.currentTarget.getBoundingClientRect(), src: dragFrom.current.src, name });
                  else { setLanded(name); window.setTimeout(() => setLanded(null), 600); }
                  dragFrom.current = null;
                  addToColl(id, name);
                }}
                className={`flex h-8 items-center gap-2.5 rounded-xl px-2 text-sm outline-none transition-[background-color,color,transform,box-shadow] duration-200 focus-visible:ring-3 focus-visible:ring-ring/50 ${landed === name ? 'pd-land' : ''} ${tgt ? 'pd-row-lit scale-[1.03] bg-primary/20 font-medium ring-2 ring-sidebar-primary' : on ? 'bg-sidebar-accent font-medium' : 'text-sidebar-foreground/65 hover:bg-sidebar-accent/60 hover:text-sidebar-foreground'}`}
              >
                <span aria-hidden className='size-4 flex-none rounded-md' style={{ background: collArt(name) }} />
                <span className='min-w-0 flex-1 truncate text-left'>{name}</span>
                {tgt ? <Badge className='pd-pop-in'>+ Add</Badge>
                  : <span key={all.filter((i) => memberOf(i, name)).length} className='pd-tick text-xs tabular-nums text-muted-foreground'>{all.filter((i) => memberOf(i, name)).length}</span>}
              </button>
            );
          })}
        </Section>

        {f.browse !== 'notes' && (
        <Section id='bg' title='Background' collapsed={collapsed} setCollapsed={setCollapsed}>
          <ToggleGroup aria-label='Background' value={[f.bg]} onValueChange={(v: string[]) => { if (v[0]) { setF({ ...f, bg: v[0] as Filters['bg'] }); setView('gallery'); } }}
            spacing={0} pill='rounded-full bg-background shadow-sm' className='mx-2 mt-1 w-auto rounded-full bg-muted p-0.5'>
            {([['any', 'All'], ['light', 'Light'], ['dark', 'Dark']] as const).map(([k, label]) => (
              <ToggleGroupItem key={k} value={k} size='sm' className='flex-1 rounded-full! aria-pressed:shadow-none'>{label}</ToggleGroupItem>
            ))}
          </ToggleGroup>
        </Section>
        )}

        {f.browse !== 'notes' && (
        <Section id='colour' title='Colour' collapsed={collapsed} setCollapsed={setCollapsed}>
          <div className='grid grid-cols-7 gap-1.5 px-2 pt-1.5'>
            {COLOR_SWATCHES.map(([name, hex]) => (
              // A colour no save has is shown faded and can't be picked (it would only ever show an empty gallery).
              <button key={name} type='button' aria-label={name} title={has(name) ? name : `${name}: no saves`} aria-pressed={f.color === name} disabled={f.color !== name && !has(name)}
                onClick={() => { setF({ ...f, color: f.color === name ? null : name }); setView('gallery'); }}
                className={`flex size-6 items-center justify-center rounded-full ring-1 ring-foreground/10 outline-none focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-default disabled:opacity-25 ${f.color === name ? 'ring-2 ring-foreground ring-offset-2 ring-offset-sidebar' : ''}`}
                style={{ background: hex }}>
                {f.color === name && <CheckIcon className='size-3' style={{ color: LIGHT_HEX.has(hex) ? '#0F0F0F' : '#FFFFFF' }} />}
              </button>
            ))}
          </div>
          {f.color && (
            <Badge variant='secondary' className='mx-2 mt-2.5 h-8 w-auto justify-start gap-2 pl-2.5 pr-1 text-sm'>
              <span className='size-3.5 rounded-full ring-1 ring-foreground/20' style={{ background: (COLOR_SWATCHES.find(([n]) => n === f.color) || [])[1] }} />
              <span className='flex-1'>{f.color}</span>
              <Button variant='ghost' size='icon-xs' aria-label='Clear colour' onClick={() => setF({ ...f, color: null })}><CloseIcon /></Button>
            </Badge>
          )}
        </Section>
        )}

        {f.browse !== 'notes' && (
        <Section id='sources' title='Sources' collapsed={collapsed} setCollapsed={setCollapsed}>
          {SOURCES.map((s) => {
            const n = count((i) => sourceOf(i) === s, 'source');
            if (!n && f.source !== s) return null;
            return <SideRow key={s} toggle on={f.source === s} label={s} count={n} icon={<SourceMark source={s} size={16} />} onClick={() => { setF({ ...f, source: f.source === s ? null : s }); setView('gallery'); }} />;
          })}
        </Section>
        )}

        </div>

        <div className='flex flex-none flex-col gap-2 px-3 pb-3'>
          <section aria-label='Add to Pandora' className='pd-add flex flex-col gap-2 rounded-3xl border border-foreground/10 p-2'>
            {/* Click the card (or Ctrl V anywhere, this field included) to save what you copied; with a link typed in, the click saves that link. */}
            <button type='button' onClick={() => { if (draft.trim()) { quickLink(draft.trim()); setDraft(''); } else pasteCopied(); }} className='flex items-center gap-2.5 rounded-2xl p-1 text-left outline-none transition-colors hover:bg-foreground/5 focus-visible:ring-3 focus-visible:ring-ring/50'>
              <span className='flex size-9 flex-none items-center justify-center rounded-full bg-foreground/10'><UploadIcon className='size-4' /></span>
              <span className='flex min-w-0 flex-col'>
                <span className='truncate text-sm font-medium leading-5'>{saving ? 'Saving…' : intoColl ? `Add to ${intoColl}` : 'Add to Pandora'}</span>
                <span className='text-xs leading-4 text-foreground/70'>Drop images or Ctrl V</span>
              </span>
            </button>
            <InputGroup className='h-8 bg-background/60'>
              <InputGroupAddon><LinkIcon className='size-3.5' /></InputGroupAddon>
              <label htmlFor='add-link' className='sr-only'>Link to save</label>
              <InputGroupInput id='add-link' value={draft} onChange={(e) => setDraft(e.target.value)} placeholder='Paste a link'
                onKeyDown={(e) => { if (e.key === 'Enter' && draft.trim()) { quickLink(draft.trim()); setDraft(''); } }} />
            </InputGroup>
          </section>

          <div data-tour='widget' className='flex items-center gap-1.5 pl-2 pr-1 text-xs text-muted-foreground'>
            <span className='flex-1'>Pyxis</span><Kbd>{widgetKey.replace(/\+/g, ' ')}</Kbd>
            <Button variant='secondary' size='icon-xs' className='size-5 text-muted-foreground' aria-label='Keyboard shortcuts' title='Keyboard shortcuts (?)' onClick={() => setKeysOpen(true)}>?</Button>
          </div>
        </div>
      </nav>
      {side.narrow && <button type='button' aria-label='Close the sidebar' inert={!side.open} onClick={() => side.setOpen(false)} className={`absolute inset-y-0 right-0 z-[8] cursor-default bg-black/45 transition-opacity duration-[340ms] [transition-timing-function:var(--pd-fold)] ${side.open ? '' : 'pointer-events-none opacity-0'}`} style={{ left: STRIP_W }} />}

      {/* ---------------- main ---------------- */}
      <div ref={panelRef} className='relative my-2 mr-2 min-w-0 flex-1' style={{ marginLeft: side.left - STRIP_W }}>
      {/* The panel is drawn in two parts, so its left edge can slide while its corners stay round. */}
      <div aria-hidden className='pd-plate absolute inset-y-0 left-60 right-0 rounded-r-[20px] !border-l-0' />
      <div aria-hidden data-fold='edge' className='pd-plate absolute inset-y-0 left-0 w-[480px] rounded-l-[20px] !border-r-0' />
      <div className='pd-page absolute inset-0 flex flex-col overflow-hidden rounded-[20px]'>
      <header className='drag flex h-14 flex-none items-center gap-3 pr-[136px]'>
        <Crumbs {...crumbs} />
        <InputGroup className='no-drag h-9 w-[420px] min-w-[120px] shrink-[99] has-[[data-pd=search]:focus-visible]:border-ring has-[[data-pd=search]:focus-visible]:ring-3 has-[[data-pd=search]:focus-visible]:ring-ring/50'>
          <InputGroupAddon><SearchIcon /></InputGroupAddon>
          <button type='button' ref={searchRef} onClick={() => setSearchOpen(true)} data-pd='search' aria-label={`Search saves: ${q || 'Search titles, notes, text in screenshots…'}`}
            className={`h-full min-w-0 flex-1 truncate px-1.5 text-left text-sm outline-none ${q ? 'text-foreground' : 'text-muted-foreground'}`}>{q || 'Search titles, notes, text in screenshots…'}</button>
          <InputGroupAddon align='inline-end'>
            {q ? <InputGroupButton size='icon-xs' aria-label='Clear search' onClick={() => setQ('')}><CloseIcon /></InputGroupButton> : <Kbd>/</Kbd>}
          </InputGroupAddon>
        </InputGroup>
      </header>
      <main className='pd-thin flex min-h-0 w-full flex-1 flex-col gap-4 overflow-y-auto overflow-x-hidden pb-10 pr-3.5 pt-5 [scrollbar-gutter:stable] [&>*]:shrink-0'>
        <AnimatePresence initial={false}>
          {update && update.version && (update.phase === 'available' || update.phase === 'ready') && updateLater !== `${update.phase} ${update.version}` && !settingsOpen && (
            <UpdateBanner key='update' u={update} onSee={() => { setSettingsPage('about'); setSettingsOpen(true); }} onRestart={() => api.restartToUpdate()} onLater={() => setUpdateLater(`${update.phase} ${update.version}`)} />
          )}
          {offline && <OfflineBanner key='offline' onClose={() => setOffline(false)} />}
        </AnimatePresence>
        {missing ? (
          <LibraryMissing path={missing} onResolved={() => { setMissing(null); api.getLibrary().then(setLib); }} />
        ) : view === 'trash' ? (
          <TrashView items={trash} days={trashDays} onDays={(d) => { setTrashDays(d); api.setSetting('trashDays', d).catch(() => {}); }} showToast={showToast} />
        ) : view === 'collections' ? (
          <CollectionsView lib={lib} all={all} onOpen={(name) => { setF({ ...NO_FILTERS, coll: name }); setView('gallery'); }} showToast={showToast} />
        ) : (
          <>
            <div className='flex min-h-9 items-center gap-2'>
              <div data-fold='move' className='mr-auto flex min-w-0 items-baseline gap-3'>
                <h1 className='m-0 truncate text-xl font-semibold tracking-tight'>{heading}</h1>
                {!firstRun && (
                  <span className='flex-none text-sm text-muted-foreground'>
                    <span key={visible.length} className='pd-tick tabular-nums'>{visible.length}</span> {chips.length ? `of ${here} saves match` : visible.length === 1 ? 'save' : 'saves'}
                  </span>
                )}
              </div>
              {!firstRun && (
                <>
                  <Button variant={filtersOpen ? 'default' : 'outline'} size='icon-lg' onClick={() => { setFiltersOpen(!filtersOpen); setSortOpen(false); }} aria-label={extraCount ? `Filters, ${extraCount} on` : 'Filters'} title='Filters' aria-expanded={filtersOpen} className='relative rounded-full'>
                    <FiltersIcon />
                    {extraCount > 0 && <Badge aria-hidden className='absolute -right-1.5 -top-1.5 h-4.5 min-w-4.5 px-1 ring-2 ring-background'>{extraCount}</Badge>}
                  </Button>
                  <DropdownMenu open={sortOpen} onOpenChange={(o) => { setSortOpen(o); if (o) setFiltersOpen(false); }}>
                    <DropdownMenuTrigger render={<Button variant='outline' size='lg' className='rounded-full' />}>
                      {{ recent: 'Recent', oldest: 'Oldest', az: 'Title', colour: 'Colour' }[sort]}
                      <ChevronDownIcon data-icon='inline-end' className={`text-muted-foreground transition-transform ${sortOpen ? 'rotate-180' : ''}`} />
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align='end' className='w-56'>
                      <DropdownMenuGroup>
                        <DropdownMenuLabel>Sort by</DropdownMenuLabel>
                        <DropdownMenuRadioGroup value={sort} onValueChange={(v) => setSort(v as Sort)}>
                          {([['recent', 'Recent', 'newest first'], ['oldest', 'Oldest', 'first saved'], ['az', 'Title', 'A–Z'], ['colour', 'Colour', 'grouped']] as [Sort, string, string][]).map(([k, label, hint]) => (
                            <DropdownMenuRadioItem key={k} value={k}>
                              <span className='flex-1'>{label}</span><span className='text-xs text-muted-foreground'>{hint}</span>
                            </DropdownMenuRadioItem>
                          ))}
                        </DropdownMenuRadioGroup>
                      </DropdownMenuGroup>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </>
              )}
            </div>

            {!firstRun && (
              <>
                {chips.length > 0 && (
                <div data-fold='move' className='flex flex-wrap items-center gap-2'>
                  {chips.map((c) => (
                    <Button key={c.label + (c.kind || '')} variant='secondary' size='sm' onClick={c.clear} aria-label={`Remove filter ${c.kind ? `${c.kind} ` : ''}${c.label}`} className='pd-pop-in gap-1.5 rounded-full px-[18px] has-data-[icon=inline-end]:pr-3.5'>
                      {c.hex && <span className='size-3 rounded-full ring-1 ring-foreground/20' style={{ background: c.hex }} />}
                      {c.kind && <span className='text-muted-foreground'>{c.kind} </span>}{c.label}
                      <CloseIcon data-icon='inline-end' className='text-muted-foreground' />
                    </Button>
                  ))}
                  {chips.length > 0 && <Button variant='ghost' size='sm' className='rounded-full' onClick={clearFilters}>Clear all</Button>}
                </div>
                )}

                <AnimatePresence initial={false}>
                {filtersOpen && (
                  <FiltersPanel key='filters' group={fGroup} setGroup={setFGroup} f={f} setF={setF} lib={lib} all={all} matches={matches}
                    summary={activeCount ? `${activeCount} ${activeCount === 1 ? 'filter' : 'filters'} on` : 'No filters on'} onClear={clearAll} onDone={() => setFiltersOpen(false)} />
                )}
                </AnimatePresence>
              </>
            )}

            {(visible.length > 0 || saving > 0) && (
              <Masonry cols={side.cols} left={side.left}
                lead={Array.from({ length: saving }).map((_, k) => (
                  <article key={`s${k}`} className='pd-card pd-heat-ring overflow-hidden rounded-2xl bg-card' style={{ height: LEAD_H }}>
                    <Skeleton className='h-[180px] rounded-none' />
                    <div className='flex flex-col gap-1.5 px-3 pb-3 pt-2.5'>
                      <span className='flex items-center gap-1.5 text-xs text-highlight'><HeatSpinner size={12} /><Shimmer>Pandora is fetching it…</Shimmer></span>
                      <div className='flex gap-1.5'><Skeleton className='h-4 w-[42px]' /><Skeleton className='h-4 w-16' /></div>
                    </div>
                  </article>
                ))}
                items={visible}
                render={(it, k) => (
                  <Card key={it.id} it={it} index={k} fresh={fresh.includes(it.id)} dragging={dragId === it.id}
                    collections={lib.collections} selected={selected.includes(it.id)} selecting={selected.length > 0} on={cardOn} />
                )}
              />
            )}

            {firstRun && <FirstRun />}

            {emptyColl && (
              <Empty data-fold='mid' className='pd-rise border border-border py-20'>
                <EmptyHeader>
                  <EmptyMedia><span aria-hidden className='block size-14 rounded-2xl border border-foreground/10' style={{ background: collArt(f.coll!) }} /></EmptyMedia>
                  <EmptyTitle>Nothing in {f.coll} yet</EmptyTitle>
                  <EmptyDescription>Drag saves onto it in the sidebar, or press <Kbd>Ctrl V</Kbd> while it's open to save straight in.</EmptyDescription>
                </EmptyHeader>
                <EmptyContent><Button variant='outline' size='lg' onClick={clearAll}>Browse all saves</Button></EmptyContent>
              </Empty>
            )}

            {noMatch && (
              <Empty data-fold='mid' className='pd-rise border border-border py-20'>
                <EmptyHeader>
                  <EmptyMedia><HeatEmpty size={56} /></EmptyMedia>
                  <EmptyTitle>Nothing matches these filters</EmptyTitle>
                  <EmptyDescription>Try removing one of them, or clear everything to see all {all.length} saves.</EmptyDescription>
                </EmptyHeader>
                <EmptyContent><Button size='lg' onClick={clearAll}>Clear filters</Button></EmptyContent>
              </Empty>
            )}
          </>
        )}
      </main>
      </div>
      </div>
      {/* After the header: Windows adds up drag areas in page order, so a drag area that comes later covers these buttons. */}
      <WindowControls />

      {openItem && (
        <Details
          it={openItem} lib={lib} all={all} leaving={detailsLeaving}
          pos={openIdx >= 0 ? `${openIdx + 1} of ${visible.length}` : ''}
          onClose={closeDetails}
          onStep={(d) => { if (openIdx < 0 || !visible.length) return; setOpenId(visible[(openIdx + d + visible.length) % visible.length].id); }}
          onOpen={setOpenId} onDelete={() => deleteItem(openItem)} showToast={showToast}
        />
      )}

      {searchOpen && (
        <SearchOverlay
          lib={lib} all={all} initial={q} browse={f.browse} leaving={searchLeaving}
          onClose={closeSearch}
          onApply={(text, browse) => { setQ(text); setF({ ...f, browse }); setView('gallery'); closeSearch(); }}
          onOpenItem={(id) => { closeSearch(); setOpenId(id); }}
          onFilter={(patch) => { setF({ ...NO_FILTERS, ...patch }); setQ(''); setView('gallery'); closeSearch(); }}
        />
      )}

      {fileOver && !dropTarget && (() => {
        const wrong = !fileOver.folder && fileOver.images === 0 && fileOver.others > 0;
        const label = wrong ? 'Pandora saves images only'
          : fileOver.folder ? 'Drop the folder to save its images'
          : fileOver.images > 1 ? `Drop ${fileOver.images} images${fileOver.others ? ` · ${fileOver.others} other ${fileOver.others === 1 ? 'file' : 'files'} skipped` : ''}`
          : 'Drop it in the box';
        return (
          <div className={`pd-fade-in pointer-events-none fixed inset-3 z-[70] flex items-center justify-center rounded-3xl border-2 border-dashed ${wrong ? 'border-destructive/60 bg-destructive/5' : 'pd-heat-field border-[color:var(--heat-2)] bg-background/40'}`}>
            <div className={`flex items-center gap-3 rounded-full bg-popover px-5 py-3 font-heading text-base font-semibold shadow-lg border ${wrong ? 'pd-shake border-destructive/45' : 'border-foreground/10'}`}>
              <span className={`flex size-8 items-center justify-center rounded-full ${wrong ? 'bg-destructive/15' : 'pd-heat'}`}>{wrong ? <HeatCross size={16} /> : <UploadIcon className='size-4' />}</span>
              {label}{!wrong && intoColl ? ` into ${intoColl}` : ''}
              {fileOver.images > 1 && !wrong && <span className='pd-stack ml-1 flex' aria-hidden>{Array.from({ length: Math.min(fileOver.images, 4) }).map((_, k) => <span key={k} className='-ml-3 size-7 rounded-lg bg-muted ring-2 ring-popover first:ml-0' style={{ '--k': k } as React.CSSProperties} />)}</span>}
            </div>
            {!wrong && <span className='absolute bottom-6 text-sm text-muted-foreground'>Drop onto a collection in the sidebar to save straight into it</span>}
          </div>
        );
      })()}

      <AnimatePresence>
        {ctx && (() => { const it = all.find((i) => i.id === ctx.id); return it ? (
          <CardMenu key={ctx.id + ctx.x} it={it} x={ctx.x} y={ctx.y} collections={lib.collections} onClose={() => setCtx(null)}
            onOpen={() => setOpenId(it.id)} onCopy={() => copyOne(it.id)} onToggleColl={(n, on) => api.setInCollection(it.id, n, on)}
            onDownload={async () => { if (await api.downloadItem(it.id)) showToast({ kind: 'ok', text: 'Downloaded', ms: 2200, icon: 'download' }); }}
            onSelect={() => toggleSel(it.id, false)} onDelete={() => deleteItem(it)} />
        ) : null; })()}
      </AnimatePresence>

      <AnimatePresence>
        {selected.length > 0 && !openItem && (
          <SelectionBar key='sel' left={side.left} count={selected.length} total={visible.length} collections={lib.collections}
            allMasked={selected.every((id) => all.find((i) => i.id === id)?.masked)}
            onMask={async () => {
              if (selected.every((id) => all.find((i) => i.id === id)?.masked)) { askUnmask(selected); return; }
              for (const id of selected) await api.updateItem(id, { masked: true });
              showToast({ kind: 'ok', icon: 'lock', text: `Masked ${selected.length} ${selected.length === 1 ? 'save' : 'saves'}`, sub: 'They stay hidden until you choose Show', ms: 2600 });
            }}
            onAll={() => setSelected(visible.map((i) => i.id))} onClear={() => setSelected([])}
            onMove={async (c) => { for (const id of selected) { if (c === UNSORTED) await api.updateItem(id, { collections: [] }); else await api.setInCollection(id, c, true); } showToast({ kind: 'ok', text: `Added ${selected.length} to ${c}`, ms: 3000 }); setSelected([]); }}
            onDownload={async () => { const n = await api.downloadItems(selected); if (n) showToast({ kind: 'ok', text: `Downloaded ${n} ${n === 1 ? 'image' : 'images'}`, ms: 3000, icon: 'download' }); }}
            onDelete={() => deleteMany(selected)} />
        )}
      </AnimatePresence>

      {folderAsk && <FolderAsk name={folderAsk.name} count={folderAsk.files.length} into={folderAsk.into && folderAsk.into !== UNSORTED ? folderAsk.into : intoColl}
        onNo={() => setFolderAsk(null)} onYes={() => { const a = folderAsk; setFolderAsk(null); saveFiles(a.files, a.into); }} />}
      <UnmaskAsk showToast={showToast} />
      <RevealAsk />
      <NoteDialog open={noteOpen} onOpenChange={setNoteOpen} into={intoColl} onSave={(text, title, masked) => { quickNote(text, title || undefined, masked); }} />
      <SettingsDialog open={settingsOpen} page={settingsPage} onOpenChange={(o) => { setSettingsOpen(o); if (!o) setSettingsPage(undefined); }} showToast={showToast} onTour={() => { setView('gallery'); side.setOpen(true); setTourStep(0); }} onChanged={(st) => { setTrashDays(st.trashDays || 30); setWidgetKey(st.shortcut); }} />
      <ShortcutsSheet open={keysOpen} onOpenChange={setKeysOpen} widgetKey={widgetKey} />
      {tourStep !== null && !missing && <Tour step={tourStep} onStep={setTourStep} onDone={endTour} />}

      {fly && (
        <motion.div key={fly.key} aria-hidden className='pointer-events-none fixed z-[90] overflow-hidden bg-card shadow-xl border border-foreground/10'
          initial={{ left: fly.from.left, top: fly.from.top, width: fly.from.width, height: fly.from.height, borderRadius: 18, opacity: 1 }}
          animate={{ left: fly.to.left + 8, top: fly.to.top + 8, width: 16, height: 16, borderRadius: 6, opacity: 0.4 }}
          transition={{ duration: 0.45, ease: [0.5, 0, 0.2, 1] }}
          onAnimationComplete={() => { const n = fly.name; setFly(null); setLanded(n); window.setTimeout(() => setLanded(null), 600); }}>
          {fly.src ? <img src={fly.src} alt='' className='size-full object-cover' /> : <span className='block size-full bg-primary/20' />}
        </motion.div>
      )}

      <ol aria-label='Notifications' data-fold='mid' style={{ '--pd-left': `${side.left}px` } as React.CSSProperties} className='pointer-events-none fixed bottom-7 left-[var(--pd-left)] right-0 z-[80] mx-auto my-0 flex w-max max-w-[calc(100%-var(--pd-left)-48px)] list-none flex-col items-center gap-2 p-0'>
        <AnimatePresence initial={false}>
          {toasts.map((t, k) => <ToastView key={t.id} t={t} depth={toasts.length - 1 - k} onClose={() => dismiss(t.id)} />)}
        </AnimatePresence>
        <AnimatePresence>
          {drop && (
            <DropSave key={drop.key} asLi run={drop}
              onCancel={() => { cancelUpload.current = true; }}
              onUndo={() => { const ids = dropIds.current; clearDrop(); undoSave(ids); }}
              onView={drop.done === 1 ? () => { const id = dropIds.current[0]; clearDrop(); if (id) setOpenId(id); } : undefined} />
          )}
        </AnimatePresence>
      </ol>
    </div>
    {/* First-run setup sits above everything; the app behind it is inert until it closes. */}
    {setup && <Setup backend={setupBackend} onDone={() => { setSetup(false); setView('gallery'); }} />}
    </>
  );
}

// ---------------- small pieces ----------------
function Section({ id, title, extra, children, collapsed, setCollapsed }: {
  id: string; title: string; extra?: React.ReactNode; children: React.ReactNode;
  collapsed: Record<string, boolean>; setCollapsed: React.Dispatch<React.SetStateAction<Record<string, boolean>>>;
}) {
  const open = !collapsed[id];
  return (
    <div className='flex flex-col gap-0.5'>
      <div className='flex items-center'>
        <button type='button' aria-expanded={open} onClick={() => setCollapsed((c) => ({ ...c, [id]: !c[id] }))}
          className='flex h-7 min-w-0 items-center gap-1.5 rounded-full px-2 text-xs font-medium text-muted-foreground outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50'>
          <span>{title}</span>
          <ChevronDownIcon className={`size-3.5 transition-transform ${open ? '' : '-rotate-90'}`} />
        </button>
        <span className='flex-1' />
        {extra}
      </div>
      <div className={`pd-collapse ${open ? '' : 'pd-closed'}`} inert={!open}><div className='flex flex-col gap-0.5'>{children}</div></div>
    </div>
  );
}

function SideRow({ on, label, count, icon, onClick, toggle = false }: { on: boolean; label: string; count: number; icon?: React.ReactNode; onClick: () => void; toggle?: boolean }) {
  // Places (Everything, Trash, a collection) say which one is open; filters (a source) say if they're on.
  return (
    <button type='button' aria-current={!toggle && on ? 'page' : undefined} aria-pressed={toggle ? on : undefined} onClick={onClick}
      className={`flex h-8 items-center gap-2.5 rounded-xl px-2 text-sm outline-none transition-colors focus-visible:ring-3 focus-visible:ring-ring/50 ${on ? 'bg-sidebar-accent font-medium' : 'text-sidebar-foreground/80 hover:bg-sidebar-accent/60 hover:text-sidebar-foreground'}`}>
      {icon}<span className='flex-1 truncate text-left'>{label}</span><span key={count} className='pd-tick text-xs tabular-nums text-muted-foreground'>{count}</span>
    </button>
  );
}

function TypePill({ it }: { it: Item }) {
  return it.kind === 'link'
    ? <Badge className='bg-primary/15 text-highlight'>Link</Badge>
    : it.kind === 'note' ? <Badge variant='secondary'>Note</Badge>
    : <Badge variant='secondary'>Screenshot</Badge>;
}

// What a note's face says in words, in reading order. A card's accessible name carries it too,
// so the visible text is part of the name (WCAG 2.5.3, Label in Name).
function noteWords(it: Item, reveal = false) {
  const body = shown(it, it.text, reveal);
  const title = shown(it, it.title, reveal);
  const first = (body.split('\n').find((l) => l.trim()) || '').trim();
  return ['Note', title && !first.startsWith(title.replace(/…$/, '')) ? title : '', body].filter(Boolean).join(' ').replace(/\s+/g, ' ');
}

// A note's face: its words on paper. While masked, secrets show as dots.
function NoteFace({ it, reveal = false, className = '' }: { it: Item; reveal?: boolean; className?: string }) {
  const body = shown(it, it.text, reveal);
  const title = shown(it, it.title, reveal);
  const first = (body.split('\n').find((l) => l.trim()) || '').trim();
  return (
    <div className={`flex size-full flex-col gap-1.5 overflow-hidden bg-[color-mix(in_oklch,var(--card),var(--foreground)_3%)] p-4 text-left ${className}`}>
      <span className='flex min-w-0 flex-none items-center gap-1.5 whitespace-nowrap text-xs text-muted-foreground'><NoteIcon className='size-3.5 flex-none' />Note{it.masked && !reveal && <PadlockIcon aria-label='Masked' className='size-3 flex-none text-highlight' />}</span>
      {title && !first.startsWith(title.replace(/…$/, '')) && <span className='line-clamp-2 flex-none font-heading text-sm font-semibold leading-5 [overflow-wrap:anywhere]'>{title}</span>}
      {/* Long notes fade out at the bottom of the card. line-clamp marks the cut as intended (no "…", the fade shows it). */}
      <p className='m-0 line-clamp-[99] min-h-0 flex-1 overflow-hidden whitespace-pre-wrap text-sm leading-5 text-foreground/85 [overflow-wrap:anywhere] [mask-image:linear-gradient(to_bottom,black_75%,transparent)]'>{body}</p>
    </div>
  );
}

// A masked picture: blurred, with a lock on top. Shown again only when asked.
function MaskVeil({ onShow, video = false }: { onShow?: () => void; video?: boolean }) {
  return (
    <span className='absolute inset-0 flex items-center justify-center'>
      {onShow
        ? <Button variant='secondary' className='h-9 gap-1.5 rounded-full bg-background/92 px-3.5' onClick={(e) => { e.stopPropagation(); onShow(); }}><ShowIcon data-icon='inline-start' />Show</Button>
        : <span className='flex h-8 items-center gap-1.5 rounded-full bg-background/92 pl-4 pr-5 text-sm font-medium'><PadlockIcon className='size-3.5' />{video ? 'Masked video' : 'Masked'}</span>}
    </span>
  );
}

function Thumb({ it, className = '', full = false, fit = 'cover', reveal = false }: { it: Item; className?: string; full?: boolean; fit?: 'cover' | 'contain'; reveal?: boolean }) {
  const src = full ? imgSrc(it) : thumbSrc(it);
  const [loaded, setLoaded] = React.useState(false);
  if (it.kind === 'note') return <NoteFace it={it} reveal={reveal} className={className} />;
  const veiled = !!it.masked && !reveal;
  if (src && veiled) return (
    <span className='relative block size-full overflow-hidden'>
      <img src={src} alt='' loading='lazy' decoding='async' draggable={false} className={`block size-full scale-110 object-cover blur-2xl ${className}`} />
      <MaskVeil video={it.isVideo} />
    </span>
  );
  if (src) return <img src={src} alt='' loading='lazy' decoding='async' draggable={false} onLoad={() => setLoaded(true)} className={`pd-img-load block size-full ${fit === 'contain' ? 'object-contain' : 'object-cover'} transition-opacity duration-300 ${loaded ? 'pd-loaded' : ''} ${className}`} />;
  return (
    <div className={`flex size-full flex-col items-center justify-center gap-1.5 bg-primary/15 text-highlight ${className}`}>
      <LinkIcon className='size-6' /><span className='max-w-[80%] truncate text-xs'>{it.site || 'Link'}</span>
    </div>
  );
}

// A save is just its picture. Hovering (or tabbing onto) it shows the
// actions on top, Pinterest style: collection top-left, Copy top-right,
// where it came from bottom-left, download bottom-right.
const genericTitle = (t?: string | null) => !t || /^(screenshot|image|untitled|pasted)\b/i.test(t.trim());

interface CardActions {
  open: (it: Item, e: React.MouseEvent) => void; menu: (it: Item, e: React.MouseEvent) => void; copy: (it: Item) => void;
  toggleColl: (it: Item, name: string, on: boolean) => void; count: (name: string) => number;
  dragStart: (it: Item, e: React.DragEvent) => void; dragEnd: () => void;
}
const Card = React.memo(function Card({ it, index, fresh, dragging, collections, selected = false, selecting = false, on }: {
  it: Item; index: number; fresh: boolean; dragging: boolean; collections: string[]; selected?: boolean; selecting?: boolean; on: CardActions;
}) {
  const onOpen = (e: React.MouseEvent) => on.open(it, e);
  const onToggleColl = (name: string, v: boolean) => on.toggleColl(it, name, v);
  // Very wide strips (a thin screenshot of a bar) would make a card too short
  // for its buttons, so cards stop at 2:1 and show the whole strip inside.
  const wide = isWide(it);
  const [menu, setMenu] = React.useState(false);
  const link = it.url || null;
  const host = (() => { try { return link ? new URL(link).hostname.replace(/^www\./, '') : it.site || ''; } catch { return it.site || ''; } })();
  const named = !genericTitle(it.title) && it.kind !== 'note';
  const title = shown(it, it.title);
  const show = selecting ? 'opacity-0 invisible' : menu ? 'opacity-100' : 'opacity-0 group-hover:opacity-100 group-focus-within:opacity-100';
  const chip = 'h-9 gap-2 rounded-full border-0 bg-background/92 pl-[18px] pr-[22px] text-sm font-medium text-foreground hover:bg-background/95';
  return (
    <article draggable onDragStart={(e) => on.dragStart(it, e)} onDragEnd={on.dragEnd} onContextMenu={(e) => on.menu(it, e)}
      style={{ '--d': `${Math.min(index, 14) * 28}ms` } as React.CSSProperties}
      className={`pd-card pd-card-img block size-full min-w-0 ${fresh ? 'pd-card-new' : ''} group relative overflow-hidden rounded-2xl bg-card border transition-[box-shadow] ${selected ? 'border-transparent pd-picked' : fresh ? 'border-transparent pd-heat-ring' : 'border-foreground/10'} ${dragging ? 'opacity-35' : ''}`}>
      <button type='button' data-grid-cell onClick={onOpen} aria-pressed={selecting ? selected : undefined} aria-label={`${selecting ? 'Select' : 'Open'} ${title || 'save'}${it.kind === 'note' ? `, ${noteWords(it)}` : thumbSrc(it) ? '' : `, ${it.site || 'Link'}`}`} title={named ? title : undefined}
        className={`absolute inset-0 block size-full outline-none focus-visible:ring-3 focus-visible:ring-inset focus-visible:ring-ring/50 ${selecting ? 'cursor-pointer' : 'cursor-zoom-in'}`}>
        <motion.div transition={spring} animate={{ scale: selected ? 0.92 : 1, borderRadius: selected ? 12 : 0 }} className={`size-full overflow-hidden ${wide ? 'bg-muted/40' : ''}`}><Thumb it={it} fit={wide ? 'contain' : 'cover'} /></motion.div>
      </button>
      {it.isVideo && !(it.masked) && !selecting && (
        /* The Play button does what it says: a video file plays in the viewer, a video that lives on a site opens that site. */
        <button type='button' aria-label={`Play ${title || 'video'}`} title={link && !it.video ? 'Play on the site' : 'Play'}
          onClick={(e) => { e.stopPropagation(); if (link && !it.video) api.openExternal(link); else onOpen(e); }}
          className='absolute left-1/2 top-1/2 z-[1] flex size-12 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-background/92 text-foreground outline-none ring-1 ring-foreground/15 transition-[transform,background-color] hover:scale-105 hover:bg-background/92 focus-visible:ring-3 focus-visible:ring-ring/50'>
          <PlayIcon className='ml-0.5 size-5' />
        </button>
      )}
      <AnimatePresence>
        {selecting && (
          <motion.span key='sel' aria-hidden initial={{ opacity: 0, scale: 0.6 }} animate={{ opacity: 1, scale: 1, transition: spring }} exit={{ opacity: 0, scale: 0.6, transition: quick }}
            className={`pointer-events-none absolute left-2.5 top-2.5 flex size-6 items-center justify-center rounded-full ring-2 ${selected ? 'pd-heat ring-transparent' : 'bg-background/92 ring-foreground/40'}`}>
            {selected && <HeatTick size={14} on />}
          </motion.span>
        )}
      </AnimatePresence>
      <AnimatePresence>
      {it.text === null && !!it.image && (
        <motion.span key='analysing' exit={{ opacity: 0, transition: { duration: 0.12 } }} className='contents'>
        <Badge variant='secondary' className={`pointer-events-none absolute bottom-2.5 left-2.5 h-7 gap-1.5 bg-background/92 pl-3.5 pr-[18px] transition-opacity ${menu ? 'opacity-0' : 'group-hover:opacity-0'}`}>
          <Spinner className='size-3 text-highlight' />Analysing…
        </Badge>
        </motion.span>
      )}
      </AnimatePresence>
      {fresh && <Badge className={`pd-badge pointer-events-none absolute right-2.5 top-2.5 transition-opacity ${menu ? 'opacity-0' : 'group-hover:opacity-0'}`}>New</Badge>}
      {/* scrim so white controls read on any image */}
      <div aria-hidden className={`pointer-events-none absolute inset-0 bg-gradient-to-b from-black/55 via-black/10 to-black/60 transition-opacity duration-200 ${show}`} />

      <div className={`pointer-events-none absolute inset-x-2.5 top-2.5 flex items-start justify-between gap-2 transition-all duration-200 ${show} ${menu ? '' : '-translate-y-1 group-hover:translate-y-0 group-focus-within:translate-y-0'}`}>
        <CollectionPicker open={menu} onOpenChange={setMenu} applied={it.collections} collections={collections}
          count={on.count} onToggle={onToggleColl}
          onCreate={async (name) => { const n = await api.addCollection(name, true); onToggleColl(n, true); }}
          trigger={<Button variant='ghost' title='Change collections' className={`pointer-events-auto min-w-0 max-w-[60%] justify-start gap-1.5 ${chip}`}>
            {it.collections[0] && <CollDot name={it.collections[0]} />}
            <span className='truncate'>{it.collections[0] || UNSORTED}{it.collections.length > 1 ? ` +${it.collections.length - 1}` : ''}</span>
            <ChevronDownIcon className='size-3.5 flex-none opacity-70' />
          </Button>} />
        <Button className='pointer-events-auto h-9 rounded-full px-3.5 font-semibold' onClick={() => on.copy(it)}>Copy</Button>
      </div>

      <div className={`pointer-events-none absolute inset-x-2.5 bottom-2.5 flex items-end justify-between gap-2 transition-all duration-200 ${show} ${menu ? '' : 'translate-y-1 group-hover:translate-y-0 group-focus-within:translate-y-0'}`}>
        {link ? (
          <Button variant='ghost' className={`pointer-events-auto min-w-0 justify-start gap-1.5 ${chip}`} onClick={() => api.openExternal(link)} title={link}>
            <ArrowUpRightIcon className='size-3.5 flex-none' /><span className='truncate'>{host || 'Visit site'}</span>
          </Button>
        ) : named ? (
          <span className='min-w-0 truncate pb-1 pl-1 text-sm font-medium text-white [text-shadow:0_1px_2px_rgb(0_0_0/60%)]'>{title}</span>
        ) : <span />}
        {it.image && (
          <Button variant='ghost' size='icon' aria-label='Download' className={`pointer-events-auto size-9 flex-none ${chip} px-0`}
            onClick={async () => { await api.downloadItem(it.id); }}><DownloadIcon className='size-4' /></Button>
        )}
      </div>
    </article>
  );
});

function searchable(i: Item) {
  // Notes, note text and words read from pictures are all searchable; while a save is masked, its secrets aren't.
  return [shown(i, i.title), i.site, shown(i, i.url), shown(i, i.text), ...i.collections, ...i.comments.map((c) => shown(i, c.text))].join('\n').toLowerCase();
}

// Masonry that fills left-to-right, newest first, by always adding to the
// shortest column (estimated from each image's shape).
const cardOut = (id: string): Variants => ({
  here: { opacity: 1, transition: { duration: 0 } },
  gone: (ids: Set<string> | undefined) => ids?.has(id)
    // Only changing column: gone at once, still at full opacity. At 0, a card that came straight back
    // (a save landing while the grid moved) could stay invisible and leave a hole.
    ? { opacity: 1, transition: { duration: 0 } }
    : { opacity: 0, transition: { duration: 0.12 } },
});

// The height a card really takes at a given width. Masonry uses it to pick
// the shortest column, so it must match Card's own sizing: wide strips stop
// at 2:1, and every card stays between CARD_MIN and CARD_MAX tall. Guessing
// from the raw image ratio made wide snips look tiny, so they all piled
// into the same columns and left the others short.
const CARD_MIN = 132, CARD_MAX = 420, LEAD_H = 250;
const isWide = (it: Item) => !!(it.width && it.height && it.width / it.height > 2);
function cardHeight(it: Item, w: number) {
  if (it.kind === 'note') { // as tall as its words need, within the usual card limits
    const per = Math.max(10, Math.floor((w - 32) / 7.4));
    const lines = (it.text || '').split('\n').reduce((n, l) => n + Math.max(1, Math.ceil(l.length / per)), 0);
    return Math.round(Math.min(300, Math.max(CARD_MIN + 18, 64 + Math.min(lines, 11) * 20)));
  }
  const r = it.width && it.height ? (isWide(it) ? 0.5 : it.height / it.width) : 0.75;
  return Math.max(CARD_MIN, Math.min(CARD_MAX, w * r));
}

// One card's place. A card that changes column is built again there; `still` (read once, as it's built)
// skips its entrance, so after a save or a delete the gallery stays put instead of fading in from black.
function Place({ still, ...rest }: { still: boolean } & React.ComponentProps<typeof motion.div>) {
  const [stay] = React.useState(still);
  return <motion.div {...rest} className={`min-w-0 ${stay ? 'pd-still' : ''}`} />;
}

function Masonry<T extends Item>({ items, render, lead, cols: n, left }: { items: T[]; render: (it: T, index: number) => React.ReactNode; lead?: React.ReactNode[]; cols: number; left: number }) {
  // Columns are equal and fixed: their width comes from the container, never
  // from what is inside them. Every card gets an exact height from its saved
  // size (cardHeight), so the columns balance exactly, nothing waits for an
  // image to load, and no card can grow wider than its column.
  const ref = React.useRef<HTMLDivElement>(null);
  // Measured from the window's left edge, not the panel's: folding the sidebar moves the panel by a known
  // amount, so the new width is right in the first pass instead of being measured and laid out a second time.
  const [right, setRight] = React.useState(0);
  const at = React.useRef(left); at.current = left;
  React.useLayoutEffect(() => {
    const el = ref.current; if (!el) return;
    const read = (w: number) => setRight(Math.floor(w) + at.current);
    const ro = new ResizeObserver(([e]) => read(e.contentRect.width));
    ro.observe(el); read(el.clientWidth);
    return () => ro.disconnect();
  }, []);
  const shownIds = React.useRef<Set<string>>(new Set()); // what was on screen before this change
  React.useEffect(() => { shownIds.current = new Set(items.map((i) => i.id)); }, [items]);
  const gap = GRID_GAP;
  const colAt = (from: number) => ((right ? right - from : 1100) - gap * (n - 1)) / n;
  const colW = colAt(left);
  // Which column a card goes in is worked out for the open sidebar, so folding never deals the cards again.
  const dealW = colAt(Math.max(left, innerWidth >= 900 ? STRIP_W + SIDE_W : 0));
  const cols: React.ReactNode[][] = Array.from({ length: n }, () => []);
  const h = new Array(n).fill(0);
  const put = (node: React.ReactNode, height: number) => { const c = h.indexOf(Math.min(...h)); cols[c].push(node); h[c] += height + gap; };
  (lead || []).forEach((node) => put(node, LEAD_H));
  items.forEach((it, k) => {
    put(<Place key={it.id} data-fold='card' style={{ height: Math.round(cardHeight(it, colW)) }} still={shownIds.current.has(it.id)} variants={cardOut(it.id)} animate='here' exit='gone'>{render(it, k)}</Place>, Math.round(cardHeight(it, dealW)));
  });
  // A card that only moved to another column just hands over to its twin;
  // a card that left the list (deleted, filtered out) shrinks away.
  const ids = new Set(items.map((i) => i.id));
  return (
    <div ref={ref} className='grid w-full min-w-0 items-start' style={{ gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))`, columnGap: gap }}>
      <LayoutGroup>
        {cols.map((c, k) => <div key={k} className='flex min-w-0 flex-col' style={{ rowGap: gap }}><AnimatePresence mode='popLayout' initial={false} custom={ids}>{c}</AnimatePresence></div>)}
      </LayoutGroup>
    </div>
  );
}

const STOP = new Set(['the', 'and', 'for', 'you', 'your', 'with', 'this', 'that', 'from', 'are', 'all', 'our', 'more', 'get', 'now', 'new', 'can', 'will', 'not', 'has', 'have', 'was', 'its', 'out', 'how', 'per']);

function SearchOverlay({ lib, all, initial, browse, leaving, onClose, onApply, onOpenItem, onFilter }: {
  lib: Library; all: Item[]; initial: string; browse: Browse; leaving: boolean;
  onClose: () => void; onApply: (q: string, browse: Browse) => void; onOpenItem: (id: string) => void; onFilter: (f: Partial<Filters>) => void;
}) {
  const [q, setQ] = React.useState(initial);
  const [type, setType] = React.useState<Browse>(browse);
  // The dialog grows out of the search bar it was opened from.
  const dlg = React.useRef<HTMLDivElement>(null);
  React.useLayoutEffect(() => {
    const bar = document.querySelector('[data-pd="search"]')?.getBoundingClientRect();
    const box = dlg.current?.getBoundingClientRect();
    if (bar && box && dlg.current) dlg.current.style.transformOrigin = `${bar.left + bar.width / 2 - box.left}px ${bar.top - box.top}px`;
  }, []);
  const [recent, setRecent] = React.useState<string[]>(() => { try { return JSON.parse(localStorage.getItem('pd-recent') || '[]'); } catch { return []; } });
  const remember = (text: string) => {
    const t = text.trim(); if (!t) return;
    const next = [t, ...recent.filter((r) => r.toLowerCase() !== t.toLowerCase())].slice(0, 8);
    setRecent(next); try { localStorage.setItem('pd-recent', JSON.stringify(next)); } catch { /* ignore */ }
  };
  const query = q.trim().toLowerCase();
  const pool = all.filter((i) => isBrowse(i, type));
  const hits = query ? pool.filter((i) => searchable(i).includes(query)) : [];
  const why = (i: Item) => {
    if (shown(i, i.title).toLowerCase().includes(query)) return null;
    const line = shown(i, i.text).split('\n').find((l) => l.toLowerCase().includes(query));
    if (line) return { label: i.kind === 'note' ? 'in note' : 'in image', text: line };
    const c = i.collections.find((x) => x.toLowerCase().includes(query)); if (c) return { label: 'collection', text: c };
    const cm = i.comments.map((x) => shown(i, x.text)).find((x) => x.toLowerCase().includes(query)); if (cm) return { label: 'note', text: cm };
    if ((i.site || '').toLowerCase().includes(query) || (i.url || '').toLowerCase().includes(query)) return { label: 'from', text: i.site || i.url || '' };
    return null;
  };
  const collHits = query ? [...lib.collections, UNSORTED].filter((c) => c.toLowerCase().includes(query)) : [];
  const colourHits = query ? COLOR_SWATCHES.filter(([n]) => n.toLowerCase().startsWith(query)) : [];

  // Phrases that show up in your screenshots, most common first.
  const phrases = React.useMemo(() => {
    const m = new Map<string, { label: string; n: number }>();
    for (const i of all) {
      const seen = new Set<string>();
      for (const line of shown(i, i.text).split('\n')) {
        const words = line.split(' ').filter(Boolean);
        if (words.length < 1 || words.length > 4 || line.length < 4 || line.length > 28) continue;
        if (words.length === 1 && (STOP.has(line.toLowerCase()) || line.length < 5)) continue;
        const k = line.toLowerCase();
        if (seen.has(k)) continue; seen.add(k);
        const e = m.get(k); if (e) e.n++; else m.set(k, { label: line, n: 1 });
      }
    }
    return [...m.values()].sort((a, b) => b.n - a.n || a.label.length - b.label.length).slice(0, 12);
  }, [all]);

  const go = () => { remember(q); onApply(q.trim(), type); };
  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.preventDefault(); onClose(); } };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  });

  // ---- layout from the original design: search bar, recent chips, a section
  // list on the left and that section's content on the right ----
  type Sec = 'all' | 'colls' | 'sources' | 'text' | 'theme' | 'colours';
  const [sec, setSec] = React.useState<Sec>('all');
  const [hover, setHover] = React.useState(0);
  const sources = SOURCES.map((s) => ({ s, n: all.filter((i) => sourceOf(i) === s).length })).filter((x) => x.n);
  const colours = COLOR_SWATCHES.map(([n, hex]) => ({ n, hex, c: all.filter((i) => i.color === n).length })).filter((x) => x.c);
  const head = (t: string, extra?: React.ReactNode) => <div className='flex items-center gap-2 pb-3'><span className='flex-1 text-sm text-muted-foreground'>{t}</span>{extra}</div>;
  const navs: [Sec, string, React.ElementType][] = [
    ['all', 'Suggested', TrendIcon], ['colls', 'Collections', StackIcon], ['sources', 'Sources', GlobeIcon],
    ['text', 'Text in screenshot', TextInIcon], ['theme', 'Theme', ThemeIcon], ['colours', 'Colours', PaletteIcon],
  ];
  // List sections: rows with counts, and a preview of two saves on hover.
  type Row = { label: string; count: number; hex?: string; desc: string; pick: () => void; match: (i: Item) => boolean };
  const rows: Row[] = sec === 'colls' ? [...lib.collections, UNSORTED].map((c) => ({ label: c, count: all.filter((i) => memberOf(i, c)).length, desc: `Everything in ${c}.`, pick: () => onFilter({ coll: c }), match: (i: Item) => memberOf(i, c) }))
    : sec === 'sources' ? sources.map(({ s, n }) => ({ label: s, count: n, desc: `Saves that came from ${s}.`, pick: () => onFilter({ source: s }), match: (i: Item) => sourceOf(i) === s }))
    : sec === 'text' ? phrases.map((p) => ({ label: `“${p.label}”`, count: p.n, desc: 'Screenshots where these exact words appear.', pick: () => setQ(p.label), match: (i: Item) => shown(i, i.text).toLowerCase().includes(p.label.toLowerCase()) }))
    : sec === 'theme' ? ([['dark', 'Dark mode', 'Dark backgrounds with light text and UI.'], ['light', 'Light mode', 'Light backgrounds with dark text.']] as const).map(([k, label, desc]) => ({ label, count: all.filter((i) => i.tone === k).length, desc, pick: () => onFilter({ bg: k }), match: (i: Item) => i.tone === k }))
    : sec === 'colours' ? colours.map(({ n, hex, c }) => ({ label: n, hex, count: c, desc: `Saves where ${n.toLowerCase()} is the main colour.`, pick: () => onFilter({ color: n }), match: (i: Item) => i.color === n }))
    : [];
  const cur = rows[hover] || null;
  const curPics = cur ? all.filter(cur.match).slice(0, 2) : [];
  const fan = (c: string) => all.filter((i) => i.collections.includes(c) && i.image).slice(0, 3);
  // Chip rule (one formula): text side = height / 2 + 4 px, a side with an icon or dot = height / 2.
  const chip = 'gap-2 rounded-full px-5 has-data-[icon=inline-start]:pl-4'; // h-8
  const chipLg = 'gap-2 rounded-full px-[22px] has-data-[icon=inline-start]:pl-[18px]'; // h-9

  return (
    <div className='fixed inset-0 z-40 flex items-start justify-center px-6 pb-6 pt-[100px]'>
      <button type='button' aria-label='Close search' onClick={onClose} className={`${leaving ? 'pd-fade-out' : 'pd-fade-in'} absolute inset-0 cursor-default bg-black/45 backdrop-blur-md`} />
      <div className='relative'>
      <motion.div ref={dlg} role='dialog' aria-label='Search Pandora'
        initial={{ opacity: 0, scale: 0.9, y: -12 }} animate={leaving ? { opacity: 0, scale: 0.96, y: -8, transition: quick } : { opacity: 1, scale: 1, y: 0, transition: soft }}
        className={`relative flex h-[min(700px,calc(100vh-124px))] w-[800px] max-w-[calc(100vw-48px)] flex-col overflow-hidden rounded-3xl bg-popover text-popover-foreground shadow-xl border ring-1 ring-black/50 border-foreground/10`}>
        <div className='flex flex-none items-center gap-2 pb-1.5 pl-6 pr-5 pt-4'>
          <label htmlFor='sq' className='sr-only'>Search your saves</label>
          <input id='sq' autoFocus value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') go(); }}
            placeholder='Search titles, notes, text in screenshots…' className='h-10 min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-muted-foreground' />
          <ToggleGroup aria-label='Kind' value={[type]} onValueChange={(v: string[]) => { if (v[0]) setType(v[0] as Browse); }} spacing={0.5} pill='rounded-full bg-muted' className='flex-none'>
            {([['all', 'Everything', GridIcon], ['images', 'Screenshots', ImageIcon], ['links', 'Links', LinkIcon], ['notes', 'Notes', NoteIcon]] as [Browse, string, React.ElementType][]).map(([k, label, Icon]) => (
              <ToggleGroupItem key={k} value={k} size='sm' aria-label={label} title={label} className='size-8 rounded-full! px-0 text-muted-foreground aria-pressed:bg-muted aria-pressed:text-foreground'><Icon className='size-4.5' /></ToggleGroupItem>
            ))}
          </ToggleGroup>
        </div>

        {recent.length > 0 && (
          <div className='flex flex-none items-center gap-2 overflow-x-auto px-6 pb-3.5 pt-2.5 [scrollbar-width:none]'>
            {recent.map((r) => <Button key={r} variant='secondary' size='lg' className={`flex-none ${chipLg}`} onClick={() => setQ(r)}><SearchIcon data-icon='inline-start' />{r}</Button>)}
            <Button variant='ghost' size='lg' className={`flex-none text-muted-foreground ${chipLg}`} onClick={() => { setRecent([]); try { localStorage.removeItem('pd-recent'); } catch { /* ignore */ } }}>Clear</Button>
          </div>
        )}

        <div className='flex min-h-0 flex-1 pl-6 pt-1.5'>
          <nav aria-label='Search sections' className='pd-thin flex w-[216px] flex-none flex-col gap-0.5 overflow-y-auto border-r border-divider pb-4 pr-3 pt-1.5 max-[820px]:w-[176px] [&>*]:flex-none'>
            {navs.map(([k, label, Icon]) => (
              <Button key={k} variant='ghost' size='lg' aria-pressed={!query && sec === k} onClick={() => { setSec(k); setHover(0); setQ(''); }}
                className='h-10 justify-start gap-3 rounded-xl px-3 text-sm text-muted-foreground aria-pressed:bg-muted aria-pressed:text-foreground'>
                <Icon className='size-4' />{label}
              </Button>
            ))}
          </nav>

          <div key={query ? 'q' : sec} className='pd-section-in pd-thin flex min-w-0 flex-1 flex-col gap-6 overflow-y-auto px-5 pb-6 pt-1'>
            {query ? (
              <>
                {(collHits.length > 0 || colourHits.length > 0) && (
                  <div className='flex flex-wrap gap-2 pt-1.5 [&>*]:max-w-full'>
                    {collHits.map((c) => <Button key={c} variant='secondary' className={`${chip} pl-2.5`} onClick={() => onFilter({ coll: c })}><span className='size-5 flex-none rounded-md' style={{ background: collArt(c) }} /><span className='text-muted-foreground'>Collection</span><span className='truncate'>{c}</span></Button>)}
                    {colourHits.map(([n, hex]) => <Button key={n} variant='secondary' className={`${chip} pl-2.5`} onClick={() => onFilter({ color: n })}><span className='size-5 rounded-full' style={{ background: hex }} /><span className='text-muted-foreground'>Colour</span>{n}</Button>)}
                  </div>
                )}
                <section className='pt-1.5'>
                  {head(hits.length ? `${hits.length} ${hits.length === 1 ? 'save' : 'saves'}` : 'No saves match', hits.length > 6 ? <Button variant='link' size='xs' className='text-highlight' onClick={go}>Show all in gallery</Button> : undefined)}
                  {hits.length === 0 ? (
                    <div className='pd-rise flex flex-col items-center gap-3 py-10 text-center'>
                      <HeatEmpty size={52} />
                      <div className='font-heading text-base font-semibold'>Nothing for “{q.trim()}” yet</div>
                      <p className='m-0 max-w-[380px] text-sm leading-5 text-muted-foreground'>Pandora looked in titles, notes, the text inside your screenshots, collections and sites.{type !== 'all' ? ' You are only searching ' + (type === 'images' ? 'screenshots' : type === 'notes' ? 'notes' : 'links') + '.' : ''}</p>
                      <div className='flex flex-wrap justify-center gap-2'>
                        {type !== 'all' && <Button variant='secondary' className={chip} onClick={() => setType('all')}>Search everything</Button>}
                        {q.trim().includes(' ') && <Button variant='secondary' className={chip} onClick={() => setQ(q.trim().split(/\s+/)[0])}>Try “{q.trim().split(/\s+/)[0]}”</Button>}
                        <Button variant='ghost' className={chip} onClick={() => setQ('')}>Clear search</Button>
                      </div>
                    </div>
                  ) : (
                    <div className='pd-fit-grid [--pd-col:150px] [--pd-cols:3]'>
                      {hits.slice(0, 12).map((i) => {
                        const w = why(i);
                        return (
                          <button key={i.id} type='button' onClick={() => { remember(q); onOpenItem(i.id); }} className='flex min-w-0 flex-col gap-1.5 rounded-2xl p-1 text-left outline-none transition-colors hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50'>
                            <span className='block aspect-[4/3] w-full overflow-hidden rounded-xl bg-muted'><Thumb it={i} /></span>
                            <span className='line-clamp-2 px-0.5 text-sm font-medium [overflow-wrap:anywhere]' title={i.title || undefined}>{i.title || 'Untitled'}</span>
                            {w && <span className='truncate px-0.5 text-xs text-muted-foreground'><span className='text-highlight'>{w.label}</span> · {w.text}</span>}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </section>
              </>
            ) : sec !== 'all' ? (
              <section className='flex flex-col gap-0.5 pt-0.5'>
                <div className='px-3 pb-2 pt-1 text-sm text-muted-foreground'>{navs.find((n) => n[0] === sec)![1]}</div>
                {rows.length === 0 && <p className='m-0 px-3 py-6 text-sm text-muted-foreground'>Nothing here yet.</p>}
                {rows.map((r, k) => (
                  <button key={r.label} type='button' onClick={r.pick} onMouseEnter={() => setHover(k)} onFocus={() => setHover(k)}
                    className='relative isolate flex h-10 flex-none items-center gap-3 rounded-xl px-3 text-left text-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/50'>
                    {hover === k && <motion.span layoutId='pd-search-row' transition={spring} aria-hidden className='absolute inset-0 -z-10 rounded-xl bg-muted' />}
                    {r.hex && <span className='size-4 flex-none rounded-full ring-1 ring-foreground/15' style={{ background: r.hex }} />}
                    <span className='min-w-0 flex-1 truncate'>{r.label}</span>
                    <span className='flex-none text-sm tabular-nums text-muted-foreground'>{r.count}</span>
                  </button>
                ))}
              </section>
            ) : (
              <>
                {sources.length > 0 && (
                  <section className='flex flex-wrap gap-2.5 pt-1.5'>
                    {sources.map(({ s, n }) => <SourceChip key={s} source={s} n={n} on={false} onClick={() => onFilter({ source: s })} />)}
                  </section>
                )}
                {lib.collections.length > 0 && (
                  <section>
                    {head('Your collections')}
                    <div className='pd-fit-grid [--pd-col:120px] [--pd-cols:4] [--pd-gap:0.625rem]'>
                      {lib.collections.slice(0, 4).map((c) => {
                        const f3 = fan(c);
                        return (
                          <button key={c} type='button' onClick={() => onFilter({ coll: c })} className='group flex min-w-0 flex-col gap-2 rounded-2xl text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50'>
                            <span className='relative block aspect-square w-full overflow-hidden rounded-2xl bg-muted'>
                              {f3.length === 0 && <span className='absolute inset-[18%] rounded-lg' style={{ background: collArt(c) }} />}
                              {f3[1] && <span className='absolute left-[12%] top-[26%] h-[66%] w-[42%] -rotate-6 overflow-hidden rounded-lg shadow-lg transition-transform group-hover:-rotate-[9deg]'><Thumb it={f3[1]} /></span>}
                              {f3[2] && <span className='absolute right-[12%] top-[26%] h-[66%] w-[42%] rotate-6 overflow-hidden rounded-lg shadow-lg transition-transform group-hover:rotate-[9deg]'><Thumb it={f3[2]} /></span>}
                              {f3[0] && <span className='absolute left-[29%] top-[16%] h-[72%] w-[42%] overflow-hidden rounded-lg shadow-xl'><Thumb it={f3[0]} /></span>}
                            </span>
                            <span className='flex min-w-0 flex-col px-0.5'>
                              <span className='truncate font-heading text-sm font-semibold'>{c}</span>
                              <span className='text-xs text-muted-foreground'>{(() => { const n = all.filter((i) => i.collections.includes(c)).length; return `${n} ${n === 1 ? 'save' : 'saves'}`; })()}</span>
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </section>
                )}
                <section>
                  {head('Browse by')}
                  <div className='pd-fit-grid [--pd-col:130px] [--pd-cols:4] [--pd-gap:0.625rem]'>
                    {([['Screenshots', ImageIcon, () => onApply('', 'images')], ['Links', LinkIcon, () => onApply('', 'links')], ['Light backgrounds', ThemeIcon, () => onFilter({ bg: 'light' })], ['Dark backgrounds', ThemeIcon, () => onFilter({ bg: 'dark' })]] as [string, React.ElementType, () => void][]).map(([label, Icon, act]) => (
                      <button key={label} type='button' onClick={act} className='flex h-[120px] flex-col justify-between rounded-2xl bg-muted p-4 text-left font-heading text-base font-semibold leading-5 outline-none transition-colors hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50'>
                        {label}<Icon className='size-5 text-muted-foreground' />
                      </button>
                    ))}
                  </div>
                </section>
                {phrases.length > 0 && (
                  <section>
                    {head('Text in screenshot')}
                    <div className='flex flex-wrap gap-2'>
                      {phrases.slice(0, 8).map((p) => <Button key={p.label} variant='secondary' size='lg' className={chipLg} onClick={() => setQ(p.label)}>“{p.label}”</Button>)}
                    </div>
                  </section>
                )}
                {colours.length > 0 && (
                  <section>
                    {head('Colours')}
                    <div className='flex flex-wrap gap-2'>
                      {colours.map(({ n, hex }) => <Button key={n} variant='secondary' size='lg' className={`${chipLg} pl-3.5`} onClick={() => onFilter({ color: n })}><span className='size-5 rounded-full ring-1 ring-foreground/15' style={{ background: hex }} />{n}</Button>)}
                    </div>
                  </section>
                )}
              </>
            )}
          </div>
        </div>

        {query && hits.length > 0 && (
          <div className='flex flex-none items-center gap-3 border-t border-divider px-6 py-3'>
            <span className='flex-1 text-sm text-muted-foreground'>Press <Kbd>Enter</Kbd> to filter the gallery by “{q.trim()}”</span>
            <MetalButton onClick={go}>
              Show {hits.length} in gallery
            </MetalButton>
          </div>
        )}
      </motion.div>
      {/* The preview card glides alongside the hovered row and cross-fades its pictures. */}
      <AnimatePresence>
      {!query && sec !== 'all' && cur && curPics.length > 0 && !leaving && (
        <motion.div key={sec} aria-hidden className='pointer-events-none absolute left-[calc(100%+8px)] flex w-[300px] flex-col gap-3 rounded-3xl bg-popover p-3 shadow-xl border ring-1 ring-black/50 border-foreground/10'
          initial={{ opacity: 0, x: -8, top: 118 + (recent.length ? 56 : 0) + hover * 42 }}
          animate={{ opacity: 1, x: 0, top: 118 + (recent.length ? 56 : 0) + hover * 42, transition: soft }}
          exit={{ opacity: 0, x: -6, transition: quick }}>
          <div key={cur.label} className='pd-section-in grid grid-cols-2 gap-2.5'>
            {curPics.map((i) => <span key={i.id} className='block h-28 overflow-hidden rounded-xl bg-muted'><Thumb it={i} /></span>)}
          </div>
          <p key={cur.desc} className='pd-section-in m-0 px-0.5 text-sm leading-5 text-muted-foreground'>{cur.desc}</p>
        </motion.div>
      )}
      </AnimatePresence>
      </div>
    </div>
  );
}

function ToastView({ t, depth, onClose }: { t: LiveToast; depth: number; onClose: () => void }) {
  // Older toasts sit above the newest, a touch smaller and dimmer.
  return (
    <motion.li
      initial={{ opacity: 0, y: 24, scale: 0.94 }} animate={{ opacity: 1 - depth * 0.18, y: 0, scale: 1 - depth * 0.04, transition: spring }}
      exit={{ opacity: 0, transition: { duration: 0.1 } }}
      className={`pointer-events-auto relative flex max-w-full items-center gap-3 overflow-hidden rounded-2xl bg-popover py-2.5 pl-3 pr-2.5 text-popover-foreground shadow-lg border ring-1 ring-black/50 ${t.kind === 'bad' ? 'border-destructive/45' : 'border-foreground/10'}`}>
      {t.action && <span aria-hidden className='pd-timer absolute inset-x-4 bottom-0 h-0.5 origin-left rounded-full bg-foreground/25' style={{ animationDuration: `${t.ms}ms` }} />}
      <span className={`flex size-7 flex-none items-center justify-center rounded-full ${t.kind === 'bad' ? 'bg-destructive/15' : 'bg-muted'}`}>
        {t.icon === 'download' ? <HeatDownload size={16} /> : t.icon === 'lock' ? <PadlockIcon className='size-3.5' /> : t.kind === 'ok' ? <HeatTick size={14} on /> : t.kind === 'bad' ? <HeatCross size={14} /> : <DeleteIcon className='size-3.5' />}
      </span>
      <span className='flex min-w-0 flex-col'>
        <span className='line-clamp-2 text-sm font-semibold [overflow-wrap:anywhere]'>{t.text}</span>
        {t.sub && <span className='line-clamp-2 text-xs text-muted-foreground [overflow-wrap:anywhere]'>{t.sub}</span>}
      </span>
      {t.action && <Button variant='secondary' size='sm' className='rounded-full' onClick={t.act}>{t.action}</Button>}
      <Button variant='ghost' size='icon-sm' className='rounded-full text-muted-foreground' onClick={onClose} aria-label='Dismiss'><CloseIcon /></Button>
    </motion.li>
  );
}

function FirstRun() {
  const steps: [string, React.ReactNode][] = [
    ['Open the widget', <>Press <Kbd>Ctrl Shift P</Kbd> anywhere, or click the P in the corner of your screen.</>],
    ['Snip or copy', <><Kbd>Win Shift S</Kbd> for a screenshot, or copy a Pinterest, Dribbble or Behance link.</>],
    ['Paste and save', <><Kbd>Ctrl V</Kbd>, pick a collection, then <Kbd>Enter</Kbd>. That's it.</>],
  ];
  return (
    <section aria-label='Get started' className='pd-rise flex flex-col items-center gap-6 px-6 pb-10 pt-[72px] text-center'>
      <div className='flex flex-col items-center gap-3'>
        <span className='pd-heat-field relative grid size-40 place-items-center rounded-full'><HeatLogo size={88} /></span>
        <h2 className='m-0 mt-2 max-w-full text-balance text-3xl font-semibold tracking-tight'>Nothing in the box yet</h2>
        <p className='m-0 max-w-[460px] text-sm leading-5.5 text-muted-foreground'>Pandora’s box was really a jar. Fill this one with what catches your eye.</p>
        <KeyBand unit={10} className='mt-1 max-w-[220px] text-foreground/15' />
      </div>
      <ol className='pd-fit-grid m-0 w-full max-w-[860px] list-none p-0 text-left [--pd-col:200px] [--pd-cols:3] [--pd-gap:1rem]'>
        {steps.map(([title, body], k) => (
          <li key={title} className='flex flex-col gap-1.5 rounded-2xl bg-card p-4 border border-foreground/10'>
            <span className='flex size-7 items-center justify-center rounded-full bg-muted text-sm font-semibold'>{k + 1}</span>
            <span className='text-sm font-semibold'>{title}</span>
            <span className='text-sm leading-5 text-muted-foreground'>{body}</span>
          </li>
        ))}
      </ol>
      <MetalButton onClick={() => api.showWidget()} title='Shows the widget in the corner of your screen'>
        Get started
      </MetalButton>
      <p className='m-0 text-sm text-muted-foreground'>Everything is stored as plain files in <span className='text-foreground'>Documents\Pandora</span>, so it's easy to back up.</p>
    </section>
  );
}

// A source as its icon, with how many saves came from it in a bubble on the corner.
function SourceChip({ source, n, on, onClick }: { source: string; n: number; on: boolean; onClick: () => void }) {
  return (
    <button type='button' aria-pressed={on} title={`${source} · ${n}`} onClick={onClick} disabled={!n && !on}
      className={`group/src relative flex w-[76px] flex-col items-center gap-2 rounded-xl pt-2 text-sm font-medium outline-none focus-visible:ring-3 focus-visible:ring-ring/50 ${n ? '' : 'cursor-default opacity-40'}`}>
      <span className='relative'>
        <SourceMark source={source} size={52} className={`rounded-2xl! transition-transform duration-200 group-hover/src:scale-105 ${on ? 'ring-2! ring-foreground! ring-offset-2 ring-offset-card' : ''}`} />
      </span>
      <span className='leading-4'>{source}</span>
      <span className='sr-only'>, </span><span key={n} className={`pd-tick absolute right-1 top-0 flex h-6 min-w-6 items-center justify-center rounded-full px-1.5 text-xs font-semibold tabular-nums ring-[3px] ring-card ${n ? 'bg-secondary text-foreground border border-foreground/20' : 'bg-muted text-muted-foreground'}`}>{n > 99 ? '99+' : n}</span><span className='sr-only'>{n === 1 ? ' save' : ' saves'}</span>
    </button>
  );
}

// ---------------- filters panel ----------------
function FiltersPanel({ group, setGroup, f, setF, lib, all, matches, summary, onClear, onDone }: {
  group: 'source' | 'color' | 'bg' | 'coll'; setGroup: (g: 'source' | 'color' | 'bg' | 'coll') => void; f: Filters; setF: (f: Filters) => void;
  lib: Library; all: Item[]; matches: (i: Item, skip?: keyof Filters) => boolean; summary: string; onClear: () => void; onDone: () => void;
}) {
  const groups: [typeof group, string, React.ElementType, boolean][] = [
    ['source', 'By app', AppsIcon, !!f.source], ['coll', 'By collection', FolderIcon, !!f.coll], ['color', 'By colour', PaletteIcon, !!f.color], ['bg', 'By theme', ThemeIcon, f.bg !== 'any'],
  ];
  const cnt = (on: boolean) => `text-xs ${on ? 'text-primary-foreground/70' : 'text-muted-foreground'}`;
  return (
    <motion.section aria-label='Filters' style={{ transformOrigin: '100% 0%' }}
      initial={{ opacity: 0, scale: 0.97, y: -10 }} animate={{ opacity: 1, scale: 1, y: 0, transition: soft }} exit={{ opacity: 0, scale: 0.98, y: -6, transition: quick }}
      className='flex flex-col overflow-hidden rounded-3xl bg-card border border-foreground/10'>
      <div className='flex min-h-[200px]'>
        <nav aria-label='Filter groups' className='flex w-[200px] flex-none flex-col gap-0.5 border-r border-divider p-1.5 max-[880px]:w-[168px]'>
          {groups.map(([k, label, Icon, on]) => (
            <Button key={k} variant='ghost' size='lg' onClick={() => setGroup(k)} aria-pressed={group === k} className='justify-start rounded-2xl aria-pressed:bg-muted'>
              <Icon data-icon='inline-start' /><span className='flex-1 text-left'>{label}</span>{on && <span className='size-1.5 rounded-full bg-sidebar-primary' />}
            </Button>
          ))}
        </nav>
        <div className='flex min-w-0 flex-1 flex-col gap-3 px-5 py-4'>
          <div className='text-sm text-muted-foreground'>{{ source: 'Where you saved it from', coll: 'Collection', color: 'Dominant colour', bg: 'Theme of the image' }[group]}</div>
          <div key={group} className='pd-chips-in flex flex-wrap gap-2'>
            {group === 'source' && SOURCES.map((s) => {
              const on = f.source === s;
              return (
                <SourceChip key={s} source={s} on={on} n={all.filter((i) => matches(i, 'source') && sourceOf(i) === s).length} onClick={() => setF({ ...f, source: on ? null : s })} />
              );
            })}
            {group === 'coll' && [...lib.collections, UNSORTED].map((c) => {
              const on = f.coll === c;
              const n = all.filter((i) => matches(i, 'coll') && memberOf(i, c)).length;
              return <Button key={c} variant={on ? 'default' : 'secondary'} size='lg' aria-pressed={on} disabled={!on && !n} className='max-w-full rounded-full' onClick={() => setF({ ...f, coll: on ? null : c })}>
                <span className='size-4 flex-none rounded-md' style={{ background: collArt(c) }} /><span className='truncate'>{c}</span><span className={cnt(on)}>{n}</span></Button>;
            })}
            {group === 'color' && COLOR_SWATCHES.map(([n, hex]) => {
              const on = f.color === n;
              const c = all.filter((i) => matches(i, 'color') && i.color === n).length;
              return <Button key={n} variant={on ? 'default' : 'secondary'} size='lg' aria-pressed={on} disabled={!on && !c} className='rounded-full' onClick={() => setF({ ...f, color: on ? null : n })}>
                <span className='size-4 rounded-full ring-1 ring-foreground/20' style={{ background: hex }} />{n}<span className={cnt(on)}>{c}</span></Button>;
            })}
            {group === 'bg' && ([['light', 'Light backgrounds'], ['dark', 'Dark backgrounds']] as const).map(([k, label]) => {
              const on = f.bg === k;
              const n = all.filter((i) => matches(i, 'bg') && i.tone === k).length;
              return <Button key={k} variant={on ? 'default' : 'secondary'} size='lg' aria-pressed={on} disabled={!on && !n} className='rounded-full' onClick={() => setF({ ...f, bg: on ? 'any' : k })}>
                {label}<span className={cnt(on)}>{n}</span></Button>;
            })}
          </div>
        </div>
      </div>
      <div className='flex flex-wrap items-center justify-end gap-2 border-t border-divider py-3 pl-5 pr-3'>
        <span className='min-w-[120px] flex-1 text-sm text-muted-foreground'>{summary}</span>
        <Button variant='ghost' size='lg' className='rounded-full' onClick={onClear}>Clear all</Button>
        <Button size='lg' className='rounded-full' onClick={onDone}>Show <span key={all.filter((i) => matches(i)).length} className='pd-tick inline-block tabular-nums'>{all.filter((i) => matches(i)).length}</span> saves</Button>
      </div>
    </motion.section>
  );
}

// ---------------- details overlay ----------------
function Details({ it, lib, all, pos, leaving, onClose, onStep, onOpen, onDelete, showToast }: {
  it: Item; lib: Library; all: Item[]; pos: string; leaving: boolean; onClose: () => void; onStep: (d: number) => void; onOpen: (id: string) => void;
  onDelete: () => void; showToast: (t: Toast) => void;
}) {
  const [editing, setEditing] = React.useState(false);
  const [titleDraft, setTitleDraft] = React.useState(it.title);
  const [pop, setPop] = React.useState(false);
  // A masked save is shown again only while this panel is on it.
  const [reveal, setReveal] = React.useState(false);
  const [bodyDraft, setBodyDraft] = React.useState(it.text || '');
  const masked = !!it.masked && !reveal;
  const setMasked = (v: boolean) => { if (!v) { askUnmask([it.id]); return; } api.updateItem(it.id, { masked: v }); if (v) setReveal(false); showToast({ kind: 'ok', icon: v ? 'lock' : undefined, text: v ? 'Masked' : 'No longer masked', sub: v ? 'It stays hidden until you choose Show' : undefined, ms: 2400 }); };
  // Showing a masked save asks first, like unmasking does. The reveal itself is temporary: it hides again when you move on.
  // A shown note hides again by itself after 30 seconds.
  const [left, setLeft] = React.useState(0);
  const reveal_ = () => askReveal(() => { setReveal(true); if (it.kind === 'note') setLeft(30); });
  React.useEffect(() => {
    if (it.kind !== 'note' || !reveal || left <= 0) return;
    const t = window.setTimeout(() => { if (left <= 1) setReveal(false); setLeft((n) => Math.max(0, n - 1)); }, 1000);
    return () => window.clearTimeout(t);
  }, [left, reveal, it.kind]);
  const [rawEdit, setRawEdit] = React.useState(false);
  const autoKind: NoteKind = it.kind === 'note' ? detectKind(it.text || '') : 'plain';
  const noteKind: NoteKind = it.noteKind || autoKind;
  const pickKind = (k: NoteKind) => { setRawEdit(false); api.updateItem(it.id, { noteKind: k === autoKind ? null : k }); };
  // The picker hangs off the collection chips, so bring them into view first (the panel may be scrolled).
  const chipsRef = React.useRef<HTMLDivElement>(null);
  const openPicker = () => { chipsRef.current?.scrollIntoView({ block: 'center' }); requestAnimationFrame(() => setPop(true)); };
  const [note, setNote] = React.useState('');
  const [src, setSrc] = React.useState(it.url || '');
  const [copied, setCopied] = React.useState<string | null>(null);
  const copiedTimer = React.useRef<number | undefined>(undefined);
  const listEnd = React.useRef<HTMLDivElement>(null);
  const asideRef = React.useRef<HTMLDivElement>(null);
  // Stepping slides the picture in from the side you asked for.
  const [dir, setDir] = React.useState(1);
  const step = (d: number) => { setDir(d); onStep(d); };
  // Moving to another save keeps the panel open and resets what was being edited.
  React.useEffect(() => {
    setEditing(false); setTitleDraft(it.title); setPop(false); setReveal(false); setLeft(0); setRawEdit(false); setBodyDraft(it.text || ''); setNote(''); setSrc(it.url || ''); setCopied(null);
    asideRef.current?.scrollTo({ top: 0 });
  }, [it.id]); // eslint-disable-line react-hooks/exhaustive-deps

  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = document.activeElement as HTMLElement | null;
      if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA')) return;
      if (pop) return; // the collection picker has the keys while it's open
      if (e.key === 'Escape') onClose();
      // L: change this save's collections, as in Linear
      if ((e.key === 'l' || e.key === 'L') && !e.ctrlKey && !e.metaKey && !e.altKey) { e.preventDefault(); openPicker(); }
      if (e.key === 'ArrowLeft') step(-1);
      if (e.key === 'ArrowRight') step(1);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  });

  const flash = (key: string) => { setCopied(key); window.clearTimeout(copiedTimer.current); copiedTimer.current = window.setTimeout(() => setCopied(null), 1400); };
  const saveTitle = async () => { const v = titleDraft.trim(); if (!v) return; await api.updateItem(it.id, { title: v }); setEditing(false); showToast({ kind: 'ok', text: 'Title updated', ms: 2200 }); };
  const copyImage = async () => { const r = await api.copyItem(it.id); showToast({ kind: 'ok', text: r === 'image' ? 'Image copied' : r === 'link' ? 'Link copied' : r === 'text' ? 'Text copied' : 'Nothing to copy', sub: r === 'image' ? 'Paste it into Figma, Slack or anywhere' : undefined, ms: 2600 }); };
  const saveBody = async () => { if (it.kind !== 'note' || bodyDraft === (it.text || '')) return; if (!bodyDraft.trim()) { setBodyDraft(it.text || ''); return; } await api.updateItem(it.id, { text: bodyDraft }); };
  const link = it.url || '';
  const copyLink = () => { if (!link) return; copyText(link); showToast({ kind: 'ok', text: 'Link copied', ms: 2200 }); };
  const post = async () => { const t = note.trim(); if (!t) return; await api.addComment(it.id, t); setNote(''); setTimeout(() => listEnd.current?.scrollIntoView({ block: 'nearest' }), 50); };

  // Similar saves compare pictures (colour, collection, tone): notes and links with no picture have nothing to compare, so they are never listed.
  const similar = all.filter((v) => v.id !== it.id && v.kind !== 'note' && !!(v.image || v.thumb)).map((v) => ({
    v, s: (v.color && v.color === it.color ? 3 : 0) + (v.collections.some((c) => it.collections.includes(c)) ? 3 : 0) + (v.tone === it.tone ? 1 : 0) + (sourceOf(v) === sourceOf(it) ? 1 : 0),
  })).filter((x) => x.s > 0).sort((a, b) => b.s - a.s).slice(0, 6).map((x) => x.v);

  const createAndAdd = async (name: string) => { try { const n = await api.addCollection(name, true); await api.setInCollection(it.id, n, true); } catch (e) { showToast({ kind: 'bad', text: errText(e) }); } };
  const ratio = it.width && it.height ? `${it.width} / ${it.height}` : '4 / 3';
  // The picture arrives with the panel (no zoom out of the card); stepping to the next save swaps it in place.
  const shape = !it.width || !it.height ? '—' : Math.abs(it.width / it.height - 1) < 0.08 ? 'Square' : it.width > it.height ? `Landscape · ${it.width} × ${it.height}` : `Portrait · ${it.width} × ${it.height}`;

  return (
    <div className='fixed inset-x-0 bottom-0 top-[var(--pd-bar,0px)] z-20 flex items-center justify-center p-6'>
      <button type='button' aria-label='Close preview' onClick={onClose} className={`${leaving ? 'pd-fade-out' : 'pd-fade-in'} absolute inset-0 -top-[var(--pd-bar,0px)] cursor-default bg-black/50 backdrop-blur-sm`} />
      <div className={`${leaving ? 'pd-fade-out' : 'pd-fade-in'} relative flex max-h-full w-full max-w-[1280px] items-stretch justify-center gap-2`}>
        {/* viewer */}
        <div role='dialog' aria-modal='true' aria-label={it.title || 'Save'} className='relative flex min-w-0 max-w-[900px] flex-1 flex-col rounded-3xl bg-popover text-popover-foreground shadow-xl border ring-1 ring-black/50 border-foreground/10'>
          <div className='flex items-center gap-1.5 px-4 pt-4'>
            {it.kind === 'note'
              ? <span aria-hidden className='mr-1 flex size-8 flex-none items-center justify-center rounded-[9px] bg-muted text-foreground ring-1 ring-white/10'><NoteIcon className='size-4.5' /></span>
              : <SourceMark source={sourceOf(it)} size={32} className='mr-1' />}
            <span className='font-heading text-base font-semibold tracking-tight'>{it.kind === 'note' ? 'Note' : sourceOf(it) === 'Web' ? it.site : sourceOf(it)}</span>
            <span className='flex-1' />
            <div className='flex items-center gap-1'>
              <Button variant='ghost' size='icon-lg' className={`rounded-full ${it.masked ? 'text-highlight' : ''}`} aria-pressed={!!it.masked} aria-label={it.masked ? 'Stop masking' : 'Mask this save'} title={it.masked ? 'Stop masking' : 'Mask this save (hide it until you choose Show)'} onClick={() => setMasked(!it.masked)}>{it.masked ? <PadlockIcon /> : <HideIcon />}</Button>
              {it.image && <Button variant='ghost' size='icon-lg' className='rounded-full' aria-label='Copy image' title='Copy image (Ctrl C)' onClick={copyImage}><CopyIcon /></Button>}
              {it.kind === 'note' && <Button variant='ghost' size='icon-lg' className='rounded-full' aria-label='Copy text' title='Copy text (Ctrl C)' onClick={copyImage}><CopyIcon /></Button>}
              <Button variant='ghost' size='icon-lg' className='rounded-full text-destructive hover:bg-destructive/15 hover:text-destructive' aria-label='Delete save' title='Move to Trash' onClick={onDelete}><DeleteIcon /></Button>
              <Button variant='secondary' size='icon-lg' className='ml-2 rounded-full' onClick={onClose} aria-label='Close' title='Close (Esc)'><CloseIcon /></Button>
            </div>
          </div>
          {it.kind === 'note' && !masked && <div className='pt-3'><KindPicker value={noteKind} auto={autoKind} onPick={pickKind} /></div>}
          <div className='relative flex flex-1 items-center justify-center px-4 pb-4 pt-3'>
            <Button variant='secondary' size='icon-lg' onClick={() => step(-1)} aria-label='Previous save' title='Previous save (←)' className='absolute left-[30px] top-1/2 z-[2] size-11 -translate-y-1/2 rounded-full bg-background/92'><ChevronLeftIcon className='size-5' /></Button>
            <Button variant='secondary' size='icon-lg' onClick={() => step(1)} aria-label='Next save' title='Next save (→)' className='absolute right-[30px] top-1/2 z-[2] size-11 -translate-y-1/2 rounded-full bg-background/92'><ChevronRightIcon className='size-5' /></Button>
            {it.kind === 'note' ? (
              /* A note is a sheet of paper that fits its words, not a picture frame. Its kind (plain, link, colour, list) decides how it opens. */
              <div key={it.id} className='pd-section-in relative flex max-h-full w-[min(680px,calc(100%-112px))] max-[860px]:w-[calc(100%-64px)] flex-col overflow-hidden rounded-2xl bg-[color-mix(in_oklch,var(--card),var(--foreground)_3%)]'>
                <div className='min-h-0 flex-1 overflow-y-auto'>
                  {masked ? <MaskedBody title='' text={it.text || ''} />
                    : noteKind === 'colour' && colourCodes(bodyDraft) && !rawEdit ? <ColourBody text={bodyDraft} />
                    : noteKind === 'link' && linkOf(bodyDraft) && !rawEdit ? <LinkBody text={bodyDraft} title={it.title} />
                    : noteKind === 'list' && !rawEdit ? <ListBody text={bodyDraft} onChange={(t) => { setBodyDraft(t); api.updateItem(it.id, { text: t }); }} />
                    : <>
                      {noteKind !== 'plain' && !rawEdit && <p className='m-0 px-6 pt-5 text-sm text-muted-foreground'>{noteKind === 'colour' ? 'No colour code in this note yet.' : 'This note isn’t one link.'} Pick Plain text, or edit it.</p>}
                      <Textarea aria-label='Note' value={bodyDraft} onChange={(e) => setBodyDraft(e.target.value)} onBlur={saveBody} placeholder='Write your note…'
                        className='max-h-[min(560px,calc(100vh-290px))] min-h-[220px] resize-none rounded-none border-0 bg-transparent p-6 text-base leading-6 shadow-none [field-sizing:content] focus-visible:ring-0 md:text-base' />
                    </>}
                </div>
                {(masked || (it.masked && reveal) || (noteKind !== 'plain' && !masked)) && (
                  <div className='flex flex-none flex-wrap items-center gap-x-3 gap-y-2 border-t border-divider px-4 py-3'>
                    {masked ? <>
                      <span className='flex min-w-0 flex-1 items-center gap-1.5 text-sm text-muted-foreground'><PadlockIcon className='size-3.5 flex-none text-highlight' />Masked</span>
                      <Button variant='secondary' className='h-9 flex-none gap-1.5 rounded-full px-3.5' onClick={reveal_}><ShowIcon data-icon='inline-start' />Show for 30 s</Button>
                    </> : it.masked && reveal ? <>
                      <span className='flex flex-1 items-center gap-1.5 text-sm text-muted-foreground'><ShowIcon className='size-3.5' />Hides in {left} s</span>
                      <Button variant='secondary' className='h-9 gap-1.5 rounded-full px-3.5' onClick={() => { setReveal(false); setLeft(0); }}><PadlockIcon data-icon='inline-start' />Hide now</Button>
                    </> : <>
                      <span className='flex-1 text-sm text-muted-foreground'>{KIND_LABEL[noteKind]}</span>
                      <Button variant='ghost' className='h-9 rounded-full px-3.5' onClick={() => { if (rawEdit) saveBody(); setRawEdit(!rawEdit); }}>{rawEdit ? 'Done' : 'Edit text'}</Button>
                    </>}
                  </div>
                )}
              </div>
            ) : (
            <div className='relative max-w-full overflow-hidden rounded-2xl bg-background' style={{ height: 'min(560px, calc(100vh - 220px))', aspectRatio: ratio }}>
              <AnimatePresence initial={false} custom={dir} mode='popLayout'>
                <motion.div key={it.id} custom={dir} variants={slide} initial='initial' animate='animate' exit='exit' className='absolute inset-0'>
                  {masked && (it.image || it.thumb) ? (
                    <div className='relative size-full overflow-hidden'><img src={imgSrc(it) || thumbSrc(it)!} alt='' className='size-full scale-110 object-cover blur-3xl' /><MaskVeil onShow={reveal_} /></div>
                  ) : it.video ? <video src={videoSrc(it)!} poster={imgSrc(it) || undefined} controls autoPlay loop playsInline className='size-full bg-black object-contain' />
                    : it.image ? <img src={imgSrc(it)!} alt={shown(it, it.title, reveal)} className='size-full object-contain' /> : <Thumb it={it} full reveal={reveal} />}
                  {it.isVideo && !it.video && link && !masked && (
                    <button type='button' onClick={() => api.openExternal(link)} className='absolute inset-0 flex flex-col items-center justify-center gap-3 bg-black/25 text-white outline-none transition-colors hover:bg-black/35 focus-visible:bg-black/35'>
                      <span className='flex size-16 items-center justify-center rounded-full bg-background/92 text-foreground ring-1 ring-foreground/15'><PlayIcon className='ml-1 size-7' /></span>
                      <span className='rounded-full bg-background/92 px-3 py-1.5 text-sm font-medium text-foreground'>Play on {sourceOf(it) === 'Web' ? (it.site || 'the site') : sourceOf(it)}</span>
                    </button>
                  )}
                </motion.div>
              </AnimatePresence>
            </div>
            )}
          </div>
          <div className='flex items-center gap-3 px-4 pb-4'>
            <div className='flex min-w-0 flex-1 items-center gap-2 whitespace-nowrap text-sm text-muted-foreground max-[1180px]:invisible'>
              {it.kind === 'note' ? null : it.collections.length ? <><span className='flex-none'>Found in</span><Badge variant='secondary' className='h-7 min-w-0 shrink justify-start rounded-full px-[18px] text-sm text-foreground'><span className='truncate'>{it.collections[0]}</span></Badge>{it.collections.length > 1 && <span className='flex-none'>+{it.collections.length - 1}</span>}</> : <span>Unsorted</span>}
            </div>
            <div className='flex items-center gap-2'>
              {it.image && <Button size='lg' title='Download' onClick={async () => { if (await api.downloadItem(it.id)) showToast({ kind: 'ok', text: 'Downloaded', ms: 2200, icon: 'download' }); }}><span className='max-[960px]:sr-only'>Download</span><DownloadIcon data-icon='inline-end' /></Button>}
              {it.kind !== 'note' && <Button variant='secondary' size='lg' disabled={!link} onClick={() => link && api.openExternal(link)} title={link ? 'Open in browser' : 'Add where it is from to open it in the browser'}><span className='max-[960px]:sr-only'>Open in browser</span><ExternalIcon data-icon='inline-end' /></Button>}
            </div>
            {/* The picture's size is under Shape in the details panel; here only where you are in the set. */}
            <div className='flex min-w-0 flex-1 justify-end whitespace-nowrap text-sm font-medium tabular-nums text-muted-foreground'>{pos}</div>
          </div>
        </div>

        {/* details */}
        <aside aria-label='Details' className='relative w-[clamp(264px,30vw,320px)] flex-none overflow-hidden rounded-3xl bg-popover text-popover-foreground shadow-xl border ring-1 ring-black/50 border-foreground/10'>
          <div key={it.id} ref={asideRef} className='pd-section-in pd-thin absolute inset-0 flex flex-col gap-6 overflow-y-auto px-5 pb-0 pt-4'>
            <div className='flex min-h-9 items-center gap-2'>
              <span className='font-heading text-base font-semibold'>Details</span><span className='flex-1' /><TypePill it={it} />
            </div>

            {editing ? (
              <div className='flex flex-col gap-2'>
                <label htmlFor='rename' className='text-xs text-muted-foreground'>Title</label>
                <Input id='rename' autoFocus value={titleDraft} maxLength={200} onChange={(e) => setTitleDraft(e.target.value)}
                  onKeyDown={(e) => { if (e.key === 'Enter') saveTitle(); if (e.key === 'Escape') { e.stopPropagation(); setEditing(false); setTitleDraft(it.title); } }}
                  className='h-11 text-base font-semibold' />
                <div className='flex items-center gap-1.5'>
                  <span className='flex-1 text-xs text-muted-foreground'>Enter saves · Esc cancels</span>
                  <Button variant='ghost' onClick={() => { setEditing(false); setTitleDraft(it.title); }}>Cancel</Button>
                  <Button disabled={!titleDraft.trim()} onClick={saveTitle}>Save</Button>
                </div>
              </div>
            ) : (
              <div className='flex items-start gap-1.5'>
                <h2 className='pd-clamp3 m-0 min-w-0 flex-1 break-words text-xl font-semibold leading-7 tracking-tight'>{shown(it, it.title, reveal) || 'Untitled'}</h2>
                <Button variant='ghost' size='icon' className='-mt-0.5 rounded-full text-muted-foreground' onClick={() => { setTitleDraft(it.title); setEditing(true); }} aria-label='Rename' title='Rename'><EditIcon /></Button>
              </div>
            )}

            {(!!it.sensitive?.length || it.masked) && (
              <div role='note' className='flex flex-col gap-3 rounded-2xl border border-foreground/10 bg-muted/50 p-3.5'>
                <div className='flex items-start gap-2.5'>
                  <span className='flex size-7 flex-none items-center justify-center rounded-full bg-background text-highlight'><PadlockIcon className='size-3.5' /></span>
                  <div className='flex min-w-0 flex-col gap-0.5'>
                    <span className='text-sm font-semibold'>{it.masked ? 'Masked' : it.masked === false ? 'Kept visible' : 'This looks private'}</span>
                    <span className='text-xs leading-4 text-muted-foreground'>{it.sensitive?.length ? `Looks like ${describe(it.sensitive)}.` : 'You masked this save.'} {it.masked ? (reveal ? (it.kind === 'note' ? 'Shown for 30 seconds, then it hides again.' : 'Shown for now; it hides again when you move on.') : 'Hidden until you choose Show.') : it.masked === false ? '' : 'Mask it so it stays hidden until you choose Show?'}</span>
                  </div>
                </div>
                <div className='flex flex-wrap gap-2'>
                  {it.masked ? <>
                    <Button variant='secondary' size='sm' className='rounded-full' onClick={() => (reveal ? setReveal(false) : reveal_())}>{reveal ? <><HideIcon data-icon='inline-start' />Hide</> : <><ShowIcon data-icon='inline-start' />Show</>}</Button>
                    <Button variant='ghost' size='sm' className='rounded-full' onClick={() => setMasked(false)}>Stop masking</Button>
                  </> : it.masked === false ? (
                    <Button variant='secondary' size='sm' className='rounded-full' onClick={() => setMasked(true)}><PadlockIcon data-icon='inline-start' />Mask it</Button>
                  ) : <>
                    <Button size='sm' className='rounded-full' onClick={() => setMasked(true)}><PadlockIcon data-icon='inline-start' />Mask it</Button>
                    <Button variant='ghost' size='sm' className='rounded-full' onClick={() => api.updateItem(it.id, { masked: false })}>Keep visible</Button>
                  </>}
                </div>
              </div>
            )}

            {it.kind !== 'note' && (
            <div className='flex flex-col gap-2'>
              <div className='text-xs text-muted-foreground'>Source</div>
              {it.kind === 'link' ? (
                <InputGroup className='h-10'>
                  <InputGroupAddon><LinkIcon className='size-3.5 text-highlight' /></InputGroupAddon>
                  <span title={shown(it, link, reveal)} className='min-w-0 flex-1 truncate px-1.5 text-sm'>{shown(it, link, reveal).replace(/^https?:\/\/(www\.)?/, '')}</span>
                  <InputGroupAddon align='inline-end'><InputGroupButton size='icon-xs' aria-label='Copy link' onClick={copyLink}><CopyIcon /></InputGroupButton></InputGroupAddon>
                </InputGroup>
              ) : (
                <InputGroup className='h-10 border-dashed border-input'>
                  <InputGroupAddon><LinkIcon className='size-3.5' /></InputGroupAddon>
                  <InputGroupInput value={src} onChange={(e) => setSrc(e.target.value)} onBlur={() => { if (src.trim() !== (it.url || '')) api.updateItem(it.id, { url: src.trim() }); }}
                    onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }}
                    aria-label='Where this screenshot is from' placeholder='Add where it’s from' />
                  {src.trim() && <InputGroupAddon align='inline-end'><InputGroupButton size='icon-xs' aria-label='Copy link' onClick={() => { copyText(src.trim()); flash('src'); }}>{copied === 'src' ? <CheckIcon /> : <CopyIcon />}</InputGroupButton></InputGroupAddon>}
                </InputGroup>
              )}
            </div>
            )}

            {it.palette.length > 0 && (
              <div className='flex flex-col gap-2.5'>
                <div className='flex items-center'><span className='flex-1 text-xs text-muted-foreground'>Colours</span><span className='text-xs text-muted-foreground'>click to copy</span></div>
                <div className='pd-fit-grid [--pd-col:52px] [--pd-cols:5] [--pd-gap:0.25rem]'>
                  {it.palette.map((hex) => (
                    <button key={hex} type='button' onClick={() => { copyText(hex); flash(hex); }} title={`Copy ${hex}`} aria-label={`Copy ${hex}`} className='flex flex-col items-center gap-1.5 rounded-xl outline-none focus-visible:ring-3 focus-visible:ring-ring/50'>
                      <span className={`flex size-9 items-center justify-center rounded-full ${copied === hex ? 'ring-2 ring-foreground ring-offset-2 ring-offset-popover' : 'ring-1 ring-foreground/15'}`} style={{ background: hex }}>
                        {copied === hex && <CheckIcon className='size-4' style={{ color: isLight(hex) ? '#0F0F0F' : '#FFFFFF' }} />}
                      </span>
                      <span className={`font-mono text-[11px] ${copied === hex ? 'font-semibold text-foreground' : 'text-muted-foreground'}`}>{copied === hex ? 'Copied' : hex}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {it.image && (
              <div className='flex flex-col gap-2.5'>
                <div className='flex items-center gap-1.5'>
                  <span className='text-highlight'><Mark size={12} /></span><span className='flex-1 text-xs text-muted-foreground'>Text in image</span>
                  {!!it.text && !masked && <Button variant='ghost' size='xs' className='-mr-2 text-highlight' onClick={() => { copyText(it.text || ''); showToast({ kind: 'ok', text: 'Text copied', ms: 2000 }); }}>Copy all</Button>}
                </div>
                {it.text === null && !!it.image ? (
                  <div className='flex flex-col gap-1.5'><span className='flex items-center gap-1.5 text-xs text-muted-foreground'><Orb state='searching' size={20} className='-my-1' /><Shimmer>Reading the text…</Shimmer></span><div className='flex gap-1.5'><Skeleton className='h-6 w-20 rounded-full' /><Skeleton className='h-6 w-28 rounded-full' /><Skeleton className='h-6 w-14 rounded-full' /></div></div>
                ) : it.text ? (
                  <div className='flex flex-wrap gap-1.5'>
                    {shown(it, it.text, reveal).split('\n').slice(0, 14).map((line, k) => (
                      <button key={k} type='button' title={`Copy “${line}”`} aria-label={`Copy ${line}`} onClick={() => { copyText(line); flash(`t${k}`); }}
                        className='group/kw flex h-6 max-w-full items-center gap-1.5 rounded-full bg-secondary px-4 text-xs text-secondary-foreground/85 outline-none transition-colors hover:bg-muted hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50'>
                        <span className='truncate'>{line}</span>
                        {copied === `t${k}`
                          ? <CheckIcon className='size-3 flex-none text-success' />
                          : <CopyIcon className='-mr-0.5 size-3 flex-none opacity-0 transition-opacity group-hover/kw:opacity-100 group-focus-visible/kw:opacity-100' />}
                      </button>
                    ))}
                  </div>
                ) : <span className='text-xs text-muted-foreground'>No text found</span>}
              </div>
            )}

            <div className='flex flex-col gap-4 rounded-2xl bg-muted/50 p-4'>
              <div className='grid grid-cols-2 gap-3'>
                <div className='flex flex-col gap-1'><span className='text-xs text-muted-foreground'>Saved on</span><span className='text-sm font-medium'>{shortDate(it.createdAt)}</span></div>
                {it.kind === 'note'
                  ? <div className='flex flex-col gap-1'><span className='text-xs text-muted-foreground'>Length</span><span className='text-sm font-medium'>{(() => { const w = (it.text || '').trim().split(/\s+/).filter(Boolean).length; return `${w} ${w === 1 ? 'word' : 'words'}`; })()}</span></div>
                  : <div className='flex flex-col gap-1'><span className='text-xs text-muted-foreground'>Background</span><span className='text-sm font-medium'>{it.tone ? (it.tone === 'dark' ? 'Dark' : 'Light') : '—'}</span></div>}
              </div>
              {it.kind !== 'note' && <div className='flex flex-col gap-1'><span className='text-xs text-muted-foreground'>Shape</span><span className='text-sm font-medium'>{shape}</span></div>}
              <div className='flex flex-col gap-2'>
                <span className='text-xs text-muted-foreground'>Collections</span>
                <div ref={chipsRef} className='flex flex-wrap items-center gap-1.5'>
                  {it.collections.map((name) => (
                    <button key={name} type='button' title={name} onClick={() => setPop(true)}
                      className='flex h-7 min-w-0 max-w-full items-center gap-2 rounded-full bg-secondary pl-3.5 pr-[18px] text-sm outline-none transition-colors hover:bg-[color-mix(in_oklch,var(--secondary),var(--foreground)_5%)] focus-visible:ring-3 focus-visible:ring-ring/50'>
                      <CollDot name={name} /><span className='min-w-0 truncate'>{name}</span>
                    </button>
                  ))}
                  <CollectionPicker open={pop} onOpenChange={setPop} applied={it.collections} collections={lib.collections}
                    count={(c) => all.filter((v) => v.collections.includes(c)).length}
                    onToggle={(c, on) => api.setInCollection(it.id, c, on)} onCreate={createAndAdd}
                    trigger={it.collections.length
                      ? <Button variant='secondary' size='icon-sm' className='size-7 rounded-full text-muted-foreground' aria-label='Change collections' title='Change collections (L)'><MoreIcon /></Button>
                      : <Button variant='outline' size='sm' className='rounded-full border-dashed text-muted-foreground' title='Add to a collection (L)'><AddIcon data-icon='inline-start' />Add to collection</Button>} />
                </div>
              </div>
            </div>

            {it.kind !== 'note' && similar.length > 0 && (
              <div className='flex flex-col gap-3'>
                <div className='flex items-center gap-1.5'><span className='text-highlight'><Mark size={12} /></span><span className='flex-1 font-heading text-sm font-semibold'>Similar saves</span><span className='text-xs text-muted-foreground'>by colour &amp; collection</span></div>
                <div className='grid grid-cols-3 gap-2'>
                  {similar.map((v) => (
                    <button key={v.id} type='button' onClick={() => onOpen(v.id)} title={v.title} aria-label={`Open ${v.title}`} className='aspect-square overflow-hidden rounded-xl bg-muted outline-none focus-visible:ring-3 focus-visible:ring-ring/50'><Thumb it={v} /></button>
                  ))}
                </div>
              </div>
            )}

            <div className='flex flex-col gap-3'>
              <div className='flex items-center gap-2'><span className='font-heading text-sm font-semibold'>Notes</span><Badge variant='secondary'>{it.comments.length}</Badge></div>
              {it.comments.length ? (
                <div className='flex flex-col gap-2.5'>
                  {it.comments.map((c, k) => (
                    <div key={k} className='flex gap-2.5'>
                      <span aria-hidden className='flex size-7 flex-none items-center justify-center rounded-full bg-primary text-xs font-semibold text-primary-foreground'>Y</span>
                      <div className='flex min-w-0 flex-1 flex-col gap-1 rounded-[6px_16px_16px_16px] bg-muted px-3 py-2.5'>
                        <div className='flex items-baseline gap-1.5'><span className='text-sm font-semibold'>You</span><span className='text-xs text-muted-foreground'>{relTime(c.at)}</span></div>
                        <p className='m-0 whitespace-pre-wrap break-words text-sm leading-5 text-foreground/85'>{shown(it, c.text, reveal)}</p>
                      </div>
                    </div>
                  ))}
                  <div ref={listEnd} />
                </div>
              ) : (
                <div className='flex flex-col items-center gap-1 px-2 py-4 text-center'>
                  <span className='text-sm font-semibold'>No notes yet</span>
                  <span className='text-xs text-muted-foreground'>Leave yourself a note about why you saved this.</span>
                </div>
              )}
            </div>

            <div className='sticky bottom-0 z-[1] -mx-5 mt-auto border-t border-divider bg-popover px-5 py-4'>
              <label htmlFor='note-input' className='sr-only'>Add a note</label>
              <InputGroup className='h-11 rounded-full'>
                <InputGroupInput id='note-input' value={note} onChange={(e) => setNote(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') post(); }} placeholder='Add a note…' className='pl-3.5' />
                <InputGroupAddon align='inline-end'>
                  <InputGroupButton size='icon-sm' variant={note.trim() ? 'default' : 'ghost'} className='rounded-full' onClick={post} aria-label='Add note'><SendIcon /></InputGroupButton>
                </InputGroupAddon>
              </InputGroup>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}

// ---------------- collections ----------------
function CollectionsView({ lib, all, onOpen, showToast }: { lib: Library; all: Item[]; onOpen: (name: string) => void; showToast: (t: Toast) => void }) {
  const [q, setQ] = React.useState('');
  const [menuFor, setMenuFor] = React.useState<string | null>(null);
  const [modal, setModal] = React.useState<{ mode: 'create' | 'edit'; from?: string } | null>(null);
  const [name, setName] = React.useState('');
  const [inWidget, setInWidget] = React.useState(true);
  const [confirm, setConfirm] = React.useState<string | null>(null);
  const [err, setErr] = React.useState('');

  React.useEffect(() => {
    const open = () => { setModal({ mode: 'create' }); setName(''); setInWidget(true); setErr(''); };
    window.addEventListener('pd:new-collection', open);
    return () => window.removeEventListener('pd:new-collection', open);
  }, []);
  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { setMenuFor(null); setModal(null); setConfirm(null); } };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  const countOf = (c: string) => all.filter((i) => memberOf(i, c)).length;
  const saves = (n: number) => (n === 1 ? '1 save' : `${n} saves`);
  const shown = [...lib.collections, UNSORTED].filter((c) => !q.trim() || c.toLowerCase().includes(q.trim().toLowerCase()));

  const submit = async () => {
    const n = name.trim(); if (!n) return;
    try {
      if (modal?.mode === 'edit' && modal.from) {
        if (n !== modal.from) await api.renameCollection(modal.from, n);
        await api.setCollectionInWidget(n, inWidget);
      } else {
        await api.addCollection(n, inWidget);
      }
      setModal(null);
    } catch (e) { setErr(errText(e)); }
  };

  const doDelete = async (c: string) => {
    const ids = all.filter((i) => i.collections.includes(c)).map((i) => i.id);
    const index = lib.collections.indexOf(c);
    const wasInWidget = !lib.widgetHidden.includes(c);
    setConfirm(null);
    const { moved } = await api.deleteCollection(c);
    showToast({ kind: 'info', text: `Deleted “${c}”`, sub: moved ? `${saves(moved)} moved to Unsorted` : ids.length ? 'Its saves are still in your other collections' : 'It was empty', action: 'Undo',
      act: () => { api.restoreCollection(c, ids, index, wasInWidget); }, ms: 6000 });
  };


  const exportAs = async (c: string, as: 'folder' | 'zip') => {
    try {
      const r = await api.exportCollection(c, as);
      if (r.count) showToast({ kind: 'ok', text: `Exported ${r.count} ${r.count === 1 ? 'image' : 'images'} from ${c}`, sub: as === 'zip' ? 'As one .zip file' : 'As a folder of images', icon: 'download', action: 'Show', act: () => r.path && api.revealPath(r.path), ms: 6000 });
    } catch (e) { showToast({ kind: 'bad', text: `Couldn't export ${c}`, sub: errText(e) }); }
  };
  const confirmInfo = confirm ? (() => {
    const n = countOf(confirm); const widget = !lib.widgetHidden.includes(confirm);
    const only = all.filter((i) => i.collections.length === 1 && i.collections[0] === confirm).length;
    return { n, widget, only };
  })() : null;

  return (
    <>
      <div className='flex flex-wrap items-center gap-3'>
        <div data-fold='move' className='mr-auto flex min-w-0 items-baseline gap-3'>
          <h1 className='m-0 text-xl font-semibold tracking-tight'>Collections</h1>
          <span className='text-sm text-muted-foreground'>{lib.collections.length} collections</span>
        </div>
        <label htmlFor='cq' className='sr-only'>Search collections</label>
        <InputGroup className='h-10 w-[320px] max-w-full'>
          <InputGroupAddon><SearchIcon /></InputGroupAddon>
          <InputGroupInput id='cq' value={q} onChange={(e) => setQ(e.target.value)} placeholder='Search collections…' />
        </InputGroup>
        <Button size='lg' className='h-10 rounded-full px-4' onClick={() => { setModal({ mode: 'create' }); setName(''); setInWidget(true); setErr(''); }}>
          <AddIcon data-icon='inline-start' />New collection
        </Button>
      </div>

      <div className='mt-2 grid grid-cols-[repeat(var(--pd-grid),minmax(0,1fr))] gap-x-4 gap-y-6'>
        <AnimatePresence mode='popLayout' initial={false}>
        {shown.map((c) => {
          const n = countOf(c); const virtual = c === UNSORTED; const widget = !virtual && !lib.widgetHidden.includes(c);
          const covers = all.filter((i) => memberOf(i, c) && i.image).slice(0, 4);
          return (
            <motion.div key={c} data-fold='tile'
              initial={{ opacity: 0, scale: 0.92, y: 12 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.88, filter: 'blur(6px)', transition: { duration: 0.22 } }}
              className='group relative flex min-w-0 flex-col gap-3 pd-rise' style={{ animationDelay: `${Math.min(shown.indexOf(c), 12) * 30}ms` }}>
              <button type='button' data-grid-cell onClick={() => onOpen(c)} aria-label={[`Open ${c}`, [widget && 'In widget', n === 0 && 'Empty — drag saves here'].filter(Boolean).join(' ')].filter(Boolean).join(', ')} className='relative h-[240px] overflow-hidden rounded-2xl bg-card border border-foreground/10 outline-none transition-transform duration-300 [transition-timing-function:var(--pd-ease)] hover:-translate-y-1 focus-visible:ring-3 focus-visible:ring-ring/50'>
                <span aria-hidden className='absolute inset-0' style={{ background: collArt(c) }} />
                {covers.length > 0 && (
                  <span aria-hidden className='pd-fan absolute bottom-3 left-3 flex'>
                    {covers.map((v, k) => <span key={v.id} className='-ml-2 size-11 overflow-hidden rounded-xl ring-2 ring-card first:ml-0' style={{ zIndex: 4 - k, '--k': k } as React.CSSProperties}><Thumb it={v} /></span>)}
                  </span>
                )}
                {widget && <Badge variant='secondary' title={'Shows in the widget’s collection list'} className='absolute right-2.5 top-2.5 h-6 gap-1.5 bg-background/92 px-4'><span className='text-highlight'><Mark size={12} /></span>In widget</Badge>}{' '}
                {n === 0 && <Badge variant='secondary' className='absolute left-1/2 top-1/2 h-7 -translate-x-1/2 -translate-y-1/2 bg-background/92 px-[18px]'>Empty — drag saves here</Badge>}
              </button>
              <div className='flex items-start gap-2 px-0.5'>
                <div className='flex min-w-0 flex-1 flex-col gap-0.5'>
                  <span title={c} className='truncate font-heading text-base font-semibold'>{c}</span>
                  <span className='text-sm text-muted-foreground'>{n === 0 ? 'No saves yet' : saves(n)}{virtual ? ' · not in any collection' : ''}</span>
                </div>
                {!virtual && (
                  <DropdownMenu>
                    <DropdownMenuTrigger render={<Button variant='ghost' size='icon' className='-mt-0.5 rounded-full opacity-60 group-hover:opacity-100 aria-expanded:opacity-100' aria-label={`More for ${c}`} />}>
                      <MoreIcon />
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align='end' className='w-56'>
                      <DropdownMenuItem onClick={() => { setModal({ mode: 'edit', from: c }); setName(c); setInWidget(widget); setErr(''); }}><EditIcon />Edit collection</DropdownMenuItem>
                      <DropdownMenuItem onClick={() => api.setCollectionInWidget(c, !widget)}><Mark size={16} />{widget ? 'Remove from widget' : 'Show in widget'}</DropdownMenuItem>
                      <DropdownMenuItem disabled={n === 0} onClick={() => exportAs(c, 'folder')}><FolderOpenIcon2 />Export as folder…</DropdownMenuItem>
                      <DropdownMenuItem disabled={n === 0} onClick={() => exportAs(c, 'zip')}><ZipIcon />Export as .zip…</DropdownMenuItem>
                      <DropdownMenuItem variant='destructive' onClick={() => setConfirm(c)}><DeleteIcon />Delete collection…</DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                )}
              </div>
            </motion.div>
          );
        })}
        </AnimatePresence>
      </div>
      {shown.length === 0 && <div className='py-16 text-center text-sm text-muted-foreground'>No collections match “{q}”.</div>}

      <Dialog open={!!modal} onOpenChange={(o) => { if (!o) setModal(null); }}>
        <DialogContent className='sm:max-w-[480px]'>
          <DialogHeader>
            <DialogTitle className='text-xl font-semibold'>{modal?.mode === 'edit' ? 'Edit collection' : 'New collection'}</DialogTitle>
            <DialogDescription>Collections group your saves. A save can sit in several.</DialogDescription>
          </DialogHeader>
          <div className='flex flex-col gap-4'>
            <div className='flex flex-col gap-2'>
              <label htmlFor='c-name' className='text-sm font-medium'>Name</label>
              <Input id='c-name' autoFocus value={name} maxLength={40} onChange={(e) => { setName(e.target.value); setErr(''); }} onKeyDown={(e) => { if (e.key === 'Enter') submit(); }}
                placeholder='e.g. Dashboards I love' aria-invalid={!!err} className='h-10' />
              {err && <span className='text-sm text-destructive'>{err}</span>}
            </div>
            <div className='flex items-center gap-4'>
              <label htmlFor='c-widget' className='flex flex-1 flex-col gap-1'>
                <span className='text-sm font-medium'>Show in widget</span>
                <span className='text-sm leading-5 text-muted-foreground'>Appears in the widget's collection list, so you can save straight into it.</span>
              </label>
              <Switch id='c-widget' checked={inWidget} onCheckedChange={setInWidget} />
            </div>
          </div>
          <DialogFooter>
            <Button variant='outline' size='lg' onClick={() => setModal(null)}>Cancel</Button>
            <Button size='lg' onClick={submit} disabled={!name.trim()}>{modal?.mode === 'edit' ? 'Save' : 'Create'}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!confirm} onOpenChange={(o) => { if (!o) setConfirm(null); }}>
        <DialogContent showCloseButton={false} role='alertdialog' className='sm:max-w-[440px]'>
          {confirm && confirmInfo && (
            <>
              <DialogHeader className='flex-row items-center gap-3'>
                <span aria-hidden className='size-12 flex-none rounded-2xl border border-foreground/10' style={{ background: collArt(confirm) }} />
                <div className='flex min-w-0 flex-col gap-1.5'>
                  <DialogTitle className='text-xl font-semibold [overflow-wrap:anywhere]'>Delete “{confirm}”?</DialogTitle>
                  <DialogDescription>{confirmInfo.n === 0 ? 'Empty collection' : `${saves(confirmInfo.n)} inside`}</DialogDescription>
                </div>
              </DialogHeader>
              <div className='flex flex-col gap-2.5 rounded-2xl bg-muted/60 px-4 py-3.5 text-sm leading-5'>
                <div className='flex gap-2.5'><CheckIcon className='mt-0.5 size-4 flex-none text-success' /><span>{confirmInfo.n === 0 ? 'Nothing to move — it has no saves.' : confirmInfo.only ? `${saves(confirmInfo.only)} that are only here move to Unsorted.` : 'Its saves are all in other collections too, so nothing moves.'}</span></div>
                <div className='flex gap-2.5'><CheckIcon className='mt-0.5 size-4 flex-none text-success' /><span>No images are deleted.</span></div>
                {confirmInfo.widget && <div className='flex gap-2.5'><span className='mt-0.5 flex-none text-highlight'><Mark size={16} /></span><span>It's removed from the widget's collection list.</span></div>}
              </div>
              <DialogFooter>
                <Button variant='outline' size='lg' onClick={() => setConfirm(null)}>Cancel</Button>
                <Button size='lg' className='bg-destructive text-background hover:bg-destructive/85' onClick={() => doDelete(confirm)}>Delete collection</Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}

warmUp();
createRoot(document.getElementById('root')!).render(<MotionConfig reducedMotion='user'><Gallery /></MotionConfig>);
