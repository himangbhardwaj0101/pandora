import { MAC, os } from './os';
import { installTips } from './tips';
import { installGlide } from './glide';
import { announce } from './announce';
import { useGridKeys } from './gridNav';
useGridKeys();
import { Setup, type SetupBackend } from './setup';
import * as React from 'react';
import { createRoot } from 'react-dom/client';
import { warmUp } from './warm';
import { kymaRing } from './kyma';
import { AddCard, type AddNews } from './AddCard';
import { collectInto, CollectionLine, CollectionParts, CollectionSwitches, CollMarks, CollSign, moveHint, RenameField, whenCollShown, type Part as CollPart } from './CollectionBar';
import { didNow, GapLine, gapAt, undoIt, useMoves, type Gap } from './Moves';
import { collTreeKeys } from './collTree';
import {
  KeyboardIcon, PinIcon, ShelfIcon, BubbleIcon, StarIcon, TimerIcon, AddIcon, ChevronDownIcon, ArrowUpRightIcon, CheckIcon, CloseIcon, DeleteIcon, FiltersIcon, CopyIcon, FolderIcon, GridIcon, LinkIcon, SearchIcon, UploadIcon, PaletteIcon, ThemeIcon, AppsIcon, ImageIcon, SettingsIcon, TextInIcon, TrendIcon, GlobeIcon, StackIcon, NoteIcon, PadlockIcon, OpenTicksIcon,
} from './icons';
import { helperIs, helperNow, pageOf, useHelper } from './helper';
import { actionOf, hits, said, tip, useKeys } from './keymap';
import { api, applyLibraryUpdate, canHold, chainOf, collDot, currentColl, FROM_AI, showsInside, takes, COLOR_SWATCHES, errText, fileExt, homeOf, infoOf, insideOf, isIn, labelOf, pathOf, relTime, saveOf, sourceOf, takeLibrary, thumbSrc, UNSORTED, type AiEvent, type Clip, type ShelfOwn, type Duplicate, type Item, type Library, type LibraryNotice, type UpdateState } from './api';
import { saidUndone } from './AiSettings';
import { HeatLogo } from './HeatLogo';
import { WindowControls } from './titlebar';
import { Face } from './ShelfClip';
import { BoardsTab, useBoards } from './board/BoardsTab';
import { Crumbs, GRID_GAP, SideEdge, STRIP_W, Strip, useSidebar, type Place as PageName } from './shell';
import { HeatTick, HeatCross, HeatSpinner, NoMatch, HeatDownload } from './HeatIcons';
import { SourceMark } from './SourceMark';
import { MetalButton } from './components/metal-button';
import {
  SettingsView, type ShortcutInfo, LibraryMissing, UpdateBanner, OfflineBanner, Tour, CardMenu, SelectionBar, FolderAsk, UnmaskAsk, RevealAsk, askUnmask,
} from './screens';
import { DropSave, tagOf, type DropRun } from './DropSave';
import { collCount, memberOf, searchable, textIn, Thumb, type Toast } from './pieces';
import { NoteFace, noteHeight, taller, noteWords, KIND_ICON } from './NoteCard';
import { noteOf, openSaveWith } from './notes';
import { NotePage } from './NotePage';
import { PinButton } from './PinButton';
import { IconName, IconRow, Name } from './IconName';
import { PinMark, pinnedFirst, pinSaves } from './pins';
import { Length, MiniPlayer, SoundFace } from './MediaPieces';
import { clock, copiedFiles, dupeOf, fileKind, KEEPS, keeps, keepsType, letGo, saveFile, stopSound, dropFilm, isOn, useLast } from './media';
import { SavePage } from './SavePage';
import { SettingsSide, SETTINGS_PAGES, type SettingsPage, type Spot } from './settingsPages';
import { ShortcutsSheet } from './shortcuts';
import { applyMode, isLight } from './theme';
import { Badges, CustomizeSidebar, Tally, useSidePrefs, type SideItem } from './CustomizeSidebar';
import { CollectionPicker, CollDot, CollFace, CollName, collTip, CollTile } from './CollectionPicker';
import { tipList } from './PickMenu';
import { CollectionCover, CollectionsPage, examplesIn, CollectionTools, SubCollections, useCollections } from './Collections';
import { MaskAskByCard } from './MaskAsk';
import { askAbout, shown, type Part } from './secrets';
import { PlayIcon, SoundIcon, TagIcon, VideoIcon } from './icons';
import { ButtonCount, RemovableTag, Roll, Tags } from './tag';
import { askTags, TagAsk, TagButton, TagCloud } from './TagPieces';
import { cleanTag, tagList, tagsOf, whenTagShown } from './tags';
import { KeyBand } from './GreekKey';
import { Button } from '@/components/ui/button';
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput } from '@/components/ui/input-group';
import { Badge } from '@/components/ui/badge';
import { Kbd } from '@/components/ui/kbd';
import { Skeleton } from '@/components/ui/skeleton';
import { Spinner } from '@/components/ui/spinner';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuLabel, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { TrashView } from './trash';
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/components/ui/empty';
import { AnimatePresence, LayoutGroup, MotionConfig, motion, type Variants } from 'motion/react';
import { spring, soft, quick, slide } from './motion';
import './styles.css';
import './autotitle';
import { Shimmer, Orb } from './kit';

type Browse = 'all' | 'images' | 'videos' | 'sounds' | 'links' | 'notes' | 'recent' | 'shelf' | 'bubble';
const WEEK = 7 * 86400e3;
const isBrowse = (i: Item, b: Browse) => b === 'all' || (b === 'recent' ? Date.now() - Date.parse(i.createdAt) < WEEK : b === 'shelf' || b === 'bubble' ? !!i.via?.[b] : b === 'images' ? i.kind === 'image' && !i.media : b === 'videos' ? i.media === 'video' : b === 'sounds' ? i.media === 'sound' : b === 'notes' ? i.kind === 'note' : i.kind === 'link');
type Sort = 'recent' | 'oldest' | 'az' | 'colour';
type CollSort = Sort | 'own'; // a collection also has an order of its own, and starts with it
const BROWSE_NAME: Record<Browse, string> = { all: 'All saves', images: 'Screenshots', videos: 'Videos', sounds: 'Sounds', links: 'Links', notes: 'Notes', recent: 'Saved this week', shelf: 'Shelf', bubble: 'Bubble' };
const DAY = 86400e3;
// On the Notes page only: what a note is, or (Open ticks) lists with something left to do.
type NoteKind = 'plain' | 'list' | 'open' | 'image' | 'colour' | 'link' | 'code' | 'masked';
const NOTE_KINDS: [NoteKind, string, React.ElementType, string][] = [
  ['plain', 'Plain', KIND_ICON.plain, 'plain notes'], ['list', 'Lists', KIND_ICON.list, 'lists'], ['open', 'Open ticks', OpenTicksIcon, 'open ticks'],
  ['image', 'Pictures', KIND_ICON.image, 'notes with pictures'], ['colour', 'Colours', KIND_ICON.colour, 'colours'], ['link', 'Links', KIND_ICON.link, 'links'], ['code', 'Code', KIND_ICON.code, 'code'], ['masked', 'Masked', KIND_ICON.masked, 'masked notes'],
];
const isNoteKind = (i: Item, k: NoteKind) => {
  if (i.kind !== 'note') return false;
  const { sum } = noteOf(i);
  return k === 'open' ? sum.items > sum.done : k === 'masked' ? !!i.masked : sum.has.includes(k);
};
type Filters = { browse: Browse; note: NoteKind | null; coll: string | null; bg: 'any' | 'light' | 'dark'; color: string | null; source: string | null; /** saves that have all of these */ tags: string[];
  /** the Shelf's page: only what's pinned there */ fav: boolean; /** an open collection: only its boards, or its notes */ part?: CollPart; /** the Shelf's and Bubble's pages: how far back, in days; 0 = all of it */ days: number };
type LiveToast = Toast & { id: number; ms: number };
let toastSeq = 0;

const NO_FILTERS: Filters = { browse: 'all', note: null, coll: null, bg: 'any', color: null, source: null, tags: [], fav: false, days: 1 };
const SOURCES = ['Pinterest', 'Dribbble', 'Behance', 'X', 'Web', 'Screenshot', 'Video', 'Sound'];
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
  shortcut: () => api.getSettings().then((s) => (s.helper === 'mneme' ? s.mnemeShortcut : s.shortcut)),
  helper: () => api.getSettings().then((s) => s.helper),
  setHelper: (h) => api.setSetting('helper', h).then(() => {}),
  setShortcut: async (acc) => { await api.setSetting((await api.getSettings()).helper === 'mneme' ? 'mnemeShortcut' : 'shortcut', acc); },
  setSaveShortcut: (acc) => api.setSetting('saveShortcut', acc).then(() => {}),
  onShortcutPressed: (fn) => api.onShortcutPressed(fn),
  addProject: (spec) => api.addProject(spec).then(() => {}),
  projects: async () => { const l = await api.getLibrary(); return l.collections.filter((c) => l.info?.[c]?.project).map((c) => l.info?.[c]?.name || c); },
  finish: async (o) => {
    const s = await api.getSettings();
    if (s.alwaysOnTop !== o.onTop) await api.setSetting('alwaysOnTop', o.onTop);
    if (s.openAtLogin !== o.login) await api.setSetting('openAtLogin', o.login);
    if (s.widgetCorner !== o.showP) await api.setSetting('widgetCorner', o.showP);
    if (o.skipped) await api.setSetting('saveKeyTold', false); // never saw the step: the gallery says it once
    await api.setSetting('setupDone', true);
  },
  win: (a) => api.win(a),
};

const Board = React.lazy(() => import('./board/Board').then((m) => ({ default: m.Board }))); // only fetched when one is opened
function Gallery() {
  const [lib, setLib] = React.useState<Library>({ collections: [], widgetHidden: [], items: [], lastCollection: '' });
  const [loaded, setLoaded] = React.useState(false);
  const [view, setView] = React.useState<'gallery' | 'collections' | 'trash'>(new URLSearchParams(location.search).get('view') === 'trash' ? 'trash' : 'gallery');
  const [f, setF] = React.useState<Filters>(NO_FILTERS);
  const [q, setQ] = React.useState('');
  const [sort, setSort] = React.useState<Sort>('recent');
  const [inSort, setInSort] = React.useState<CollSort>('own');
  const [sortOpen, setSortOpen] = React.useState(false);
  const [filtersOpen, setFiltersOpen] = React.useState(false);
  const [fGroup, setFGroup] = React.useState<FilterGroup>('source');
  const [collapsed, setCollapsed] = React.useState<Record<string, boolean>>({});
  const [collFind, setCollFind] = React.useState<string | null>(null); // the sidebar's own "Filter collections" field, once opened
  const [tagFind, setTagFind] = React.useState<string | null>(null); // and the one for labels
  const panelRef = React.useRef<HTMLDivElement>(null);
  const [settingsAt, setSettingsAt] = React.useState<SettingsPage | null>(null); // the Settings page, when it's open
  const side = useSidebar(panelRef, !!settingsAt);
  const [openId, setOpenId] = React.useState<string | null>(null);
  const [saving, setSaving] = React.useState(0);
  const [fresh, setFresh] = React.useState<string[]>([]);
  const [dragId, setDragId] = React.useState<string | null>(null);
  const [dropTarget, setDropTarget] = React.useState<string | null>(null);
  const [dropAdds, setDropAdds] = React.useState(false); // Ctrl is down: it goes there as well, instead of moving
  const [gap, setGap] = React.useState<Gap | null>(null); // where it would land in a collection's own order
  const [renaming, setRenaming] = React.useState<string | null>(null), [titling, setTitling] = React.useState(false); // a name being typed over, in the sidebar or as the title
  const [mover, setMover] = React.useState<{ ids: string[]; at: DOMRect; from: string | null } | null>(null); // the M menu for saves in the grid
  const [dragAdds, setDragAdds] = React.useState(false);
  // main collections folded shut in the sidebar
  const [twigs, setTwigs] = React.useState<Record<string, boolean>>(() => { try { return JSON.parse(localStorage.getItem('pd-twigs') || '{}'); } catch { return {}; } });
  React.useEffect(() => { try { localStorage.setItem('pd-twigs', JSON.stringify(twigs)); } catch { /* ignore */ } }, [twigs]);
  // Before 1.5 they were remembered by name.
  React.useEffect(() => {
    if (loaded) setTwigs((t) => (Object.keys(t).every((k) => lib.collections.includes(k)) ? t : Object.fromEntries(Object.entries(t).flatMap(([k, v]) => { const c = lib.collections.includes(k) ? k : lib.collections.find((x) => labelOf(x) === k); return c ? [[c, v]] : []; }))));
  }, [loaded]); // eslint-disable-line react-hooks/exhaustive-deps
  // a card dropped on a collection flies into the row, then the row bumps
  const dragFrom = React.useRef<{ rect: DOMRect; src: string | null } | null>(null);
  const [fly, setFly] = React.useState<{ key: number; from: DOMRect; to: DOMRect; src: string | null; name: string } | null>(null);
  const [landed, setLanded] = React.useState<string | null>(null);
  // several selected (Ctrl / Shift click), right-click menu, and the screens around the grid
  const [selected, setSelected] = React.useState<string[]>([]);
  const selAnchor = React.useRef<string | null>(null);
  const [ctx, setCtx] = React.useState<{ id: string; x: number; y: number } | null>(null);
  const [boardAt, setBoardAt] = React.useState<string | null>(null); // the board that is open
  const [noteNew, setNoteNew] = React.useState(false); // the page for a note that isn't saved yet
  const [rowMenu, setRowMenu] = React.useState<{ name: string; x: number; y: number; open: boolean } | null>(null);
  const [customOpen, setCustomOpen] = React.useState(false);
  const [clips, setClips] = React.useState<Clip[]>([]);
  const [shelf, setShelf] = React.useState<ShelfOwn>({ fav: [], cats: [], sets: [] });
  const [choosing, setChoosing] = React.useState(false); // Select was pressed: a click picks a save
  const [keysOpen, setKeysOpen] = React.useState(false);
  const [tourStep, setTourStep] = React.useState<number | null>(null);
  const [update, setUpdate] = React.useState<UpdateState | null>(null);
  const [updateLater, setUpdateLater] = React.useState(''); // "available 1.4.0" / "ready 1.4.0" once Later is pressed
  const [spot, setSpot] = React.useState<Spot | null>(null);
  const showSettings = (p?: SettingsPage) => { setOpenId(null); setNoteNew(false); setSearchOpen(false); setSpot(null); setSettingsAt(p || 'widget'); if (!p && side.narrow) side.setOpen(true); /* the categories are in there */ };
  const [offline, setOffline] = React.useState(() => typeof navigator !== 'undefined' && navigator.onLine === false);
  const [missing, setMissing] = React.useState<string | null>(null);
  const [setup, setSetup] = React.useState(false); // first-run setup, new installs only
  const kmap = useKeys(), quickKeys = kmap[({ mneme: 'mnemeShortcut', pyxis: 'shortcut', none: 'saveShortcut' } as const)[useHelper()]];
  const [keyInfo, setKeyInfo] = React.useState<ShortcutInfo>({ shortcut: 'Ctrl+Shift+P', copyShortcut: '', saveShortcut: '', mnemeShortcut: 'Ctrl+Alt+Down', helper: helperNow() });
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
  const [toasts, setToasts] = React.useState<LiveToast[]>([]);
  const [fileOver, setFileOver] = React.useState<null | { images: number; others: number; folder: boolean }>(null);
  const [searchOpen, setSearchOpen] = React.useState(false);
  const [searchLeaving, setSearchLeaving] = React.useState(false);
  const toastTimers = React.useRef<Record<number, number>>({});
  const searchRef = React.useRef<HTMLButtonElement>(null);

  const have = React.useRef<Library | null>(null);
  const aiNow = React.useRef<(e: AiEvent) => void>(() => {}), [aiRun, setAiRun] = React.useState<{ name: string; n: number } | null>(null); // a light runs through the collection an AI app put something in
  const pasteNow = React.useRef<() => void>(() => {});
  React.useEffect(() => {
    // Updates arrive as patches; one that can't be applied (out of step) asks for the whole library instead.
    const take = (l: Library) => { have.current = l; setLib(takeLibrary(l)); };
    api.onLibrary((m) => { const next = applyLibraryUpdate(have.current, m); if (next) take(next); else if (have.current) api.getLibrary().then(take); });
    api.getLibrary().then((l) => { take(l); setLoaded(true); });
    // The library file: brought back after damage, or a change that couldn't be written.
    const library = (n: LibraryNotice) => {
      if (n === 'backup') showToast({ kind: 'ok', text: 'Your damaged library file is back', sub: 'Restored from its last good copy. Check that your newest saves are there.', ms: 20000 });
      else if (n === 'nothing') showToast({ kind: 'bad', text: 'Your library file couldn’t be read', sub: 'The damaged file is kept in your library folder. You can restore a backup.', action: 'Restore', act: () => showSettings('library'), ms: 60000 });
      else if (n === 'newer' || n === 'stuck') showToast({ kind: 'bad', text: n === 'newer' ? 'This library is from a newer Pandora' : 'Pandora couldn’t open your library safely', sub: n === 'newer' ? 'Update Pandora to change anything in it.' : 'You can look, but nothing you change is kept. Close Pandora and open it again.', ms: 15000 });
      else if (n) showToast({ kind: 'bad', text: n === 'full' ? 'Your disk is full' : 'Couldn’t write to your library', sub: n === 'full' ? 'Free up some space, and Pandora saves your changes again.' : 'Pandora keeps your changes and tries again with the next one.', ms: 12000 });
    };
    api.onLibraryNotice?.(library); api.libraryNotice?.().then(library).catch(() => {});
    openSaveWith((id) => { const i = saveOf(id); if (!i) { if (have.current?.boards?.some((b) => b.id === id)) { setNoteNew(false); setOpenId(null); setBoardAt(id); } return; } if (i.deletedAt) return; const at = openNow.current; viaNote.current = at && at !== id && saveOf(at)?.kind === 'note' ? { note: at, save: id } : null; setNoteNew(false); setSettingsAt(null); setOpenId(id); });
    api.onFocusItem((id) => { if (id.startsWith('settings')) { showSettings((id.split(':')[1] as SettingsPage) || 'widget'); return; } arrive.current = id === 'note:new' ? { note: true } : { id }; setView('gallery'); if (id === 'note:new') { setOpenId(null); setNoteNew(true); return; } setNoteNew(false); setSettingsAt(null); setOpenId(id); });
    api.getSettings?.().then((st) => {
      setMissing(st.libraryMissing); setSetup(st.setupDone === false); setKeyInfo(st); helperIs(st.helper); setTrashDays(st.trashDays || 30); setDragAdds(st.dragAdds); tourDone.current = !!st.tourDone;
const plain = (k: string) => (MAC ? said(k) : k.replace(/\+/g, ' '));
      if (st.taken.length) showToast({ kind: 'bad', text: `${said(st.keys[st.taken[0]])} is taken by another app`, sub: `Pick other keys for “${actionOf(st.taken[0], st.helper).name}”.`, action: 'Pick another', act: () => showSettings('shortcuts'), ms: 10000 });
      else if (st.saveKeyNew && st.setupDone && !st.libraryMissing) {
        api.setSetting('saveKeyTold', true).catch(() => {});
        showToast({ kind: 'info', icon: 'keys', text: st.copyShortcut ? `New: ${plain(st.copyShortcut)} saves what you selected` : `New: ${plain(st.saveShortcut)} saves what you copied`, sub: st.copyShortcut ? `From any app. ${plain(st.saveShortcut)} saves what you already copied.` : 'From any app, straight into Pandora.', action: 'Change', act: () => showSettings('shortcuts'), ms: 12000 });
      }
    }).catch(() => {});
    api.mneme?.onChange((l, own) => { setClips(l); setShelf(own); });
    api.mneme?.get().then(setClips).catch(() => {}); api.mneme?.own().then(setShelf).catch(() => {});
    api.onHelper?.((h) => { helperIs(h); setKeyInfo((k) => ({ ...k, helper: h })); });
    const offAi = api.ai.onEvent((e) => aiNow.current(e));
    api.onSaveCopied?.(() => pasteNow.current());
    api.onUpdate?.(setUpdate);
    api.getUpdate?.().then(setUpdate).catch(() => {});
    const on = () => setOffline(false), off = () => setOffline(true);
    window.addEventListener('online', on); window.addEventListener('offline', off);
    return () => { offAi(); window.removeEventListener('online', on); window.removeEventListener('offline', off); };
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
  const viaNote = React.useRef<{ note: string; save: string } | null>(null), openNow = React.useRef(openId); openNow.current = openId; // a save opened from a note
  // Overlays play their exit animation before they go away.
  const closePage = () => {
    const id = openId, note = viaNote.current?.save === id ? viaNote.current?.note : null; viaNote.current = null;
    if (note) { setOpenId(note); return; } // back to the note it was opened from
    setOpenId(null); setNoteNew(false);
    // back to the card it was opened from, for the keyboard
    if (id) requestAnimationFrame(() => document.querySelector<HTMLElement>(`[data-save="${id}"]`)?.focus({ preventScroll: true }));
  };
  // On the Shelf's page: only what was kept together in this one. It belongs to the page it was opened on, so going anywhere else leaves it.
  const [inside, setInside] = React.useState<{ id: string; f: Filters } | null>(null), batch = inside && inside.f === f && view === 'gallery' ? inside.id : null;
  // Going anywhere in the sidebar or the strip leaves the open save or note, and Settings.
  const arrive = React.useRef<{ id?: string | null; note?: boolean } | null>(null); // what is open on the page you are being taken to
  const stay = React.useRef(false); // the page behind Settings changed, not the one you're on
  React.useEffect(() => { const next = arrive.current; setOpenId(next?.id ?? null); setNoteNew(!!next?.note); if (!stay.current) setSettingsAt(null); stay.current = false; }, [f, view]);
  React.useEffect(() => { arrive.current = null; });
  React.useEffect(() => { if (openId || noteNew) setSettingsAt(null); }, [openId, noteNew]);
  const closeSearch = () => { setSearchLeaving(true); window.setTimeout(() => { setSearchOpen(false); setSearchLeaving(false); }, 150); };

  // Back and forward, like a browser: mouse side buttons, Windows app commands and
  // a two-finger sideways swipe on a touchpad. Back closes an open save first.
  // Every step is remembered whole: the page, its filters and search, the batch it was narrowed to, the save it was left from and how far it was scrolled.
  type Step = { view: typeof view; f: Filters; q: string; batch: string | null; open?: string | null; top?: number };
  const nav = React.useRef<{ back: Step[]; fwd: Step[]; cur: Step; moving: boolean; last: { dir: string; via: string; at: number } }>({ back: [], fwd: [], cur: { view, f, q, batch }, moving: false, last: { dir: '', via: '', at: 0 } });
  const list = React.useRef<HTMLElement>(null), wasOpen = React.useRef<string | null>(null);
  const alike = (a: Step, b: Step) => a.view === b.view && a.batch === b.batch && a.q === b.q && JSON.stringify(a.f) === JSON.stringify(b.f);
  React.useLayoutEffect(() => {
    const n = nav.current, now: Step = { view, f, q, batch };
    if (n.moving) { // the cards take a moment to find their places
      n.moving = false; n.cur = { ...now, top: n.cur.top };
      const top = n.cur.top || 0, put = () => { if (nav.current.cur.view === view && nav.current.cur.f === f && list.current) list.current.scrollTop = top; };
      put(); requestAnimationFrame(() => { put(); requestAnimationFrame(put); }); return;
    }
    if (alike(n.cur, now)) { n.cur = { ...now, top: n.cur.top }; return; } // the same page once more is no step
    n.back.push({ ...n.cur, open: wasOpen.current }); n.back = n.back.slice(-50); n.fwd = []; n.cur = now;
  }, [view, f, q, batch]);
  React.useLayoutEffect(() => { wasOpen.current = openId; }, [openId]);
  const goRef = React.useRef<(dir: 'back' | 'forward', via?: string) => void>(() => {});
  goRef.current = (dir, via = '') => {
    const n = nav.current, at = performance.now(), l = n.last;
    // Windows can report one press of a mouse's back button twice: as the button, and as "back"
    if (via && l.dir === dir && l.via !== via && at - l.at < 250) return;
    n.last = { dir, via, at };
    if (dir === 'back' && settingsAt) { setSettingsAt(null); return; }
    if (dir === 'back' && (openId || noteNew)) { closePage(); return; }
    if (dir === 'back' && searchOpen) { closeSearch(); return; }
    if (dir === 'back' && boardAt) { setBoardAt(null); return; }
    let to = dir === 'back' ? n.back.pop() : n.fwd.pop();
    while (to && alike(to, n.cur)) to = dir === 'back' ? n.back.pop() : n.fwd.pop();
    if (!to) return;
    (dir === 'back' ? n.fwd : n.back).push({ ...n.cur, open: openId });
    if (dir === 'back' && n.cur.batch && !to.batch) { const id = n.cur.batch; requestAnimationFrame(() => document.querySelector<HTMLElement>(`[data-save="${id}"]`)?.focus({ preventScroll: true })); }
    const open = to.open && have.current?.items.some((i) => i.id === to.open) ? to.open : null;
    n.moving = true; n.cur = to; arrive.current = { id: open }; setOpenId(open);
    setView(to.view); setF(to.f); setQ(to.q); setInside(to.batch ? { id: to.batch, f: to.f } : null);
  };
  /** Out of a batch: back to the page it was opened on, as it was. */
  const closeBatch = () => { const was = nav.current.back.at(-1); if (was && alike(was, { ...nav.current.cur, batch: null })) goRef.current('back'); else setInside(null); };
  React.useEffect(() => {
    api.onNav?.((d) => goRef.current(d, 'windows'));
    const onMouse = (e: MouseEvent) => { if (e.button === 3 || e.button === 4) { e.preventDefault(); goRef.current(e.button === 3 ? 'back' : 'forward', 'button'); } };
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

  const all = lib.items;
  React.useEffect(() => { stopSound((id) => all.some((i) => i.id === id && !i.masked)); dropFilm((id) => all.some((i) => i.id === id && (!i.masked || id === openId))); }, [all]); // deleted or masked while it played
  // Leaving a save, or a page, while its sound or video plays: it plays on in a small player (Himang, 2026-12-29).
  const lastPlayed = useLast(), [mini, setMini] = React.useState<string | null>(null);
  React.useEffect(() => {
    if (lastPlayed && lastPlayed !== openId && all.some((i) => i.id === lastPlayed && i.masked)) { stopSound((id) => id !== lastPlayed); dropFilm((id) => id !== lastPlayed); setMini(null); return; } // a private one stops when you leave it
    setMini((was) => (lastPlayed && lastPlayed !== openId && isOn() ? lastPlayed : was === openId || was !== lastPlayed ? null : was));
  }, [openId, view, f, settingsAt]); // eslint-disable-line react-hooks/exhaustive-deps
  const miniItem = mini && mini === lastPlayed && mini !== openId ? all.find((i) => i.id === mini) : undefined;
  // Get search ready while nothing else is happening, so the first letter typed doesn't have to read 10,000 saves first.
  React.useEffect(() => {
    let k = 0, h = 0;
    const work = (d: IdleDeadline) => { while (k < all.length && d.timeRemaining() > 2) searchable(all[k++]); h = k < all.length ? requestIdleCallback(work) : 0; };
    h = requestIdleCallback(work);
    return () => cancelIdleCallback(h);
  }, [all]);
  const has = (colour: string) => all.some((i) => i.color === colour);
  const trash = lib.trash || [];
  const nameQ = q.trim().toLowerCase();

  // The Shelf's and Bubble's own pages. A collection there shows all of it, whichever way it came in.
  // The page of the one you didn't choose is not there. What belongs to it is kept, and comes back with it.
  const helper = useHelper(), away = (f.browse === 'shelf' || f.browse === 'bubble') && f.browse !== pageOf(helper);
  React.useLayoutEffect(() => { if (!away) return; stay.current = true; setF((x) => ({ ...NO_FILTERS, days: x.days })); }, [away]);
  const box = !away && view === 'gallery' && (f.browse === 'shelf' || f.browse === 'bubble') ? f.browse : null;
  const favs = React.useMemo(() => new Set(shelf.fav.flatMap((id) => clips.find((c) => c.id === id)?.parts || [id])), [shelf.fav, clips]);
  const inBox = (i: Item, b: 'shelf' | 'bubble') => (f.fav ? favs.has(i.id) : !!f.coll || (!!i.via?.[b] && (!f.days || Date.now() - i.via[b]! < f.days * DAY)));

  const matches = (i: Item, ...skip: (keyof Filters | 'q' | undefined)[]) =>
    (skip.includes('browse') || (box ? inBox(i, box) : isBrowse(i, f.browse))) &&
    (skip.includes('note') || !f.note || f.browse !== 'notes' || isNoteKind(i, f.note)) &&
    (skip.includes('coll') || !f.coll || memberOf(i, f.coll)) && (f.part !== 'notes' || skip.includes('coll') || i.kind === 'note') &&
    (skip.includes('bg') || f.bg === 'any' || i.tone === f.bg) &&
    (skip.includes('color') || !f.color || i.color === f.color) &&
    (skip.includes('tags') || f.tags.every((t) => tagsOf(i).includes(t))) &&
    (skip.includes('source') || !f.source || sourceOf(i) === f.source) &&
    (skip.includes('q') || !nameQ || searchable(i).includes(nameQ));

  const inBatch = box === 'shelf' && batch ? shelf.sets.find((s) => s.id === batch) : undefined;
  const filtered = all.filter((i) => matches(i) && (!inBatch || inBatch.parts.includes(i.id)));
  // An open collection has its own order; sorting only changes what you see. What sits in the smaller ones inside it follows after.
  const ownColl = view === 'gallery' && !box && f.browse !== 'notes' && f.coll && f.coll !== UNSORTED && takes(f.coll) ? f.coll : null;
  const [own, setOwn] = React.useState<{ name: string; ids: string[] } | null>(null);
  React.useEffect(() => {
    if (!ownColl) return;
    let gone = false; const read = () => api.collections.order(ownColl).then((ids) => { if (!gone) setOwn({ name: ownColl, ids }); }).catch(() => {});
    void read(); const off = api.onChange((c) => { if (c.type === 'pointers' || c.type === 'collections' || c.type === 'saves') void read(); });
    return () => { gone = true; off(); };
  }, [ownColl]);
  const place = React.useMemo(() => new Map((own && own.name === ownColl ? own.ids : []).map((id, k) => [id, k])), [own, ownColl]);
  const order: CollSort = ownColl ? inSort : sort;
  const at = (i: Item) => place.get(i.id) ?? (i.collections.includes(ownColl!) ? -1 : Infinity); // one that just came in is at the front
  const visible = box ? [...filtered].sort((a, b) => (b.via?.[box] || Date.parse(b.createdAt)) - (a.via?.[box] || Date.parse(a.createdAt))) : pinnedFirst(order === 'own' ? [...filtered].sort((a, b) => { const x = at(a), y = at(b); return x === y ? 0 : x - y; })
    : order === 'oldest' ? [...filtered].reverse()
    : order === 'az' ? [...filtered].sort((a, b) => (a.title || '').localeCompare(b.title || ''))
    : order === 'colour' && f.browse !== 'notes' ? [...filtered].sort((a, b) => CORDER.indexOf(a.color || '') - CORDER.indexOf(b.color || ''))
    : filtered);
  const canOrder = !!ownColl && order === 'own';
  /** Puts saves before another one in the collection's order; null = at the end. */
  const reorder = (ids: string[], before: string | null, said = true) => {
    if (!ownColl || !own) return;
    const its = own.ids.filter((id) => ids.includes(id)); // in the order they stand in
    if (!its.length) { const it = all.find((i) => i.id === ids[0]), home = it?.collections.find((c) => isIn(c, ownColl)); showToast({ kind: 'info', text: home ? `It sits in ${labelOf(home)}` : 'It can’t be moved here', sub: home ? 'Open that one to change its place there.' : undefined }); return; }
    const rest = own.ids.filter((id) => !its.includes(id)), k = before ? rest.indexOf(before) : rest.length; if (k < 0) return;
    const next = [...rest.slice(0, k), ...its, ...rest.slice(k)];
    if (next.every((id, n) => id === own.ids[n])) return;
    setOwn({ name: ownColl, ids: next });
    api.collections.reorder(ownColl, its, before).catch((e) => showToast({ kind: 'bad', text: 'Couldn’t change the order', sub: errText(e) }));
    if (said) announce(`Now ${k + 1} of ${next.length} in ${labelOf(ownColl)}`);
  };
  /** The one after it in the collection's own order, past the ones being moved. */
  const afterIt = (id: string, moving: string[]) => own?.ids.slice(own.ids.indexOf(id) + 1).find((x) => !moving.includes(x)) ?? null;

  // On the Shelf's page, saves that were kept together are one card, where the newest of them would be.
  const tiles = React.useMemo((): (Item & { batch?: Item[] })[] => {
    if (box !== 'shelf' || inBatch || !shelf.sets.length) return visible;
    const of = new Map(shelf.sets.flatMap((s) => s.parts.map((p) => [p, s.id] as const))), its = new Map<string, Item[]>();
    for (const i of visible) { const s = of.get(i.id); if (s) its.set(s, [...(its.get(s) || []), i]); }
    return visible.flatMap((i) => { const s = of.get(i.id), l = s ? its.get(s)! : []; return l.length < 2 ? [i] : l[0] === i ? [{ ...i, id: s!, kind: 'image' as const, media: undefined, width: 7, height: 6, batch: l }] : []; });
  }, [visible, box, inBatch, shelf.sets]);
  const batchOf = (id: string) => tiles.find((t) => t.id === id)?.batch;

  const openIdx = openId ? visible.findIndex((i) => i.id === openId) : -1;
  const openItem = openId ? (visible[openIdx] || all.find((i) => i.id === openId) || null) : null;

  // ---------- actions ----------
  // Gone at once, and one step for Ctrl Z, which puts it back in every collection where it was.
  const deleteItem = (it: Item) => {
    if (openId === it.id) setOpenId(null);
    void api.deleteItems([it.id]).then((did) => showToast({ kind: 'info', text: `Deleted “${shown(it, it.title) || 'Untitled'}”`, sub: `Moved to Trash. It stays there for ${trashDays} days.`, action: 'Undo', act: () => undoIt(did) }), (e) => showToast({ kind: 'bad', text: 'Couldn’t delete that', sub: errText(e) }));
  };
  // Several at once: pictures go as files and words as text, so each app takes the kind it knows.
  const copySaves = async (ids: string[]) => {
    try {
      const r = await api.copyTogether(visible.map((i) => i.id).filter((id) => ids.includes(id))); if (!r) return;
      const n = (k: number, one: string) => (k ? `${k} ${one}${k === 1 ? '' : 's'}` : '');
      showToast({ kind: 'ok', text: `Copied ${[n(r.pictures, 'picture'), n(r.files, 'file'), n(r.words, 'text')].filter(Boolean).join(' and ')}`, sub: (r.pictures || r.files) && r.words ? 'Files paste as files, words as text' : 'Paste them anywhere', ms: 3000 });
    } catch (e) { showToast({ kind: 'bad', text: 'Couldn\'t copy those', sub: errText(e) }); }
  };
  const deleteMany = (ids: string[]) => {
    if (ids.length === 1) { const it = all.find((i) => i.id === ids[0]); if (it) deleteItem(it); setSelected([]); return; }
    setSelected([]);
    void api.deleteItems(ids).then((did) => showToast({ kind: 'info', text: `Deleted ${ids.length} saves`, sub: `Moved to Trash. It stays there for ${trashDays} days.`, action: 'Undo', act: () => undoIt(did) }), (e) => showToast({ kind: 'bad', text: 'Couldn’t delete those', sub: errText(e) }));
  };
  // Undo a save straight from its toast: it goes to Trash and can be put back.
  const undoSave = (ids: string[]) => {
    void api.deleteItems(ids);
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
  // On the Shelf's page, and on the floating Shelf at the same moment.
  const pinOnShelf = async (ids: string[], on: boolean) => {
    for (const id of ids) {
      if (on) { if (!favs.has(id)) await api.mneme.star(id, true); continue; }
      await api.mneme.star(id, false);
      const set = clips.find((c) => c.parts?.includes(id) && shelf.fav.includes(c.id)); if (set) await api.mneme.star(set.id, false);
    }
    showToast({ kind: 'ok', icon: 'pin', text: on ? 'Pinned on your Shelf' : 'Unpinned from your Shelf', sub: on ? 'It stays there until you unpin it.' : undefined, ms: 2600 });
  };
  const pinBatch = async (id: string, its: Item[], on: boolean) => {
    if (on && clips.some((c) => c.id === id)) { await api.mneme.star(id, true); showToast({ kind: 'ok', icon: 'pin', text: 'Pinned on your Shelf', sub: 'It stays there until you unpin it.', ms: 2600 }); return; } // still one card there
    await pinOnShelf(its.map((i) => i.id), on);
  };
  const toggleBatch = (its: Item[]) => { const ids = its.map((i) => i.id); setSelected((sel) => (ids.every((id) => sel.includes(id)) ? sel.filter((x) => !ids.includes(x)) : [...new Set([...sel, ...ids])])); };
  const openBatch = (id: string) => { setInside({ id, f }); window.requestAnimationFrame(() => (document.querySelector('[data-grid-cell]') as HTMLElement | null)?.focus({ preventScroll: true })); };
  const offShelf = async (it: Item) => { await api.mneme.drop(it.id); showToast({ kind: 'ok', text: 'Off your Shelf', sub: 'It’s still in Pandora.', action: 'Undo', act: () => { api.mneme.add(it.id); } }); };
  const copyOne = async (id: string) => { const r = await api.copyItem(id); showToast({ kind: 'ok', text: r === 'image' ? 'Image copied' : r === 'file' ? `${all.find((i) => i.id === id)?.media === 'sound' ? 'Sound' : 'Video'} copied` : r === 'link' ? 'Link copied' : r === 'text' ? 'Text copied' : 'Nothing to copy', sub: r === 'image' ? 'Paste it into Figma, Slack or anywhere' : r === 'file' ? 'Paste it into a folder or a chat' : undefined, ms: 2600 }); };

  const moves = useMoves({ all, showToast });
  /** What a key or a menu works on: what is selected, else the card with the focus. */
  const held = () => { if (selected.length) return selected; const id = (document.activeElement as HTMLElement | null)?.dataset?.save; return id ? [id] : []; };
  const askMove = (ids: string[], at: DOMRect, from: string | null = ownColl) => { if (ids.length) setMover({ ids, at, from }); };
  const moved = React.useMemo(() => { // what the M menu ticks: in all of them, and in only some
    const its = mover ? all.filter((i) => mover.ids.includes(i.id)) : [], any = [...new Set(its.flatMap((i) => i.collections))];
    return { on: any.filter((c) => its.every((i) => i.collections.includes(c))), some: any.filter((c) => !its.every((i) => i.collections.includes(c))) };
  }, [mover, all]);
  const undoLast = async (back: boolean) => {
    const did = await (back ? api.redo() : api.undo()).catch(() => null);
    showToast(did ? { kind: 'info', text: `${back ? 'Done again' : 'Undone'}: ${did.label}`, action: back ? 'Undo' : 'Redo', act: () => { void (back ? api.undo() : api.redo()); }, ms: 4000 } : { kind: 'info', text: back ? 'Nothing to do again' : 'Nothing to undo', ms: 2000 });
  };
  // Collecting stopped by itself: say why.
  const sayStopped = React.useRef((_: { why?: string; name?: string | null }) => {});
  sayStopped.current = ({ why, name }) => { if (why === 'quiet') void api.getSettings().then((s) => showToast({ kind: 'info', text: `Stopped collecting into ${name} after ${s.collectHours} quiet ${s.collectHours === 1 ? 'hour' : 'hours'}.`, ms: 9000 })); else if (why === 'deleted') showToast({ kind: 'info', text: `Stopped collecting into ${name}`, sub: 'It’s in the trash.', ms: 6000 }); };
  React.useEffect(() => api.onChange((c) => { if (c.type === 'current' && c.why) sayStopped.current(c); }), []);

  const intoColl = f.coll && f.coll !== UNSORTED && takes(f.coll) ? f.coll : null;
  // A save that turns out to hold something private (a password in a note, a key read from a screenshot) gets a popover
  // beside its card. Saves already in the box when the window opened don't, and what came in through the Shelf or
  // Bubble was asked about there.
  const [asking, setAsking] = React.useState<{ id: string; ask: Part[] } | null>(null);
  const mine = React.useRef(new Set<string>()), pageNow = React.useRef(false), allNow = React.useRef(all); allNow.current = all;
  const askFor = (id: string) => {
    const it = allNow.current.find((i) => i.id === id), ask = askAbout(it);
    if (it && ask.length && !pageNow.current && (mine.current.has(id) || !it.via)) setAsking((x) => x || { id, ask });
  };
  const seenSensitive = React.useRef(new Set<string>());
  const primed = React.useRef(false);
  React.useEffect(() => {
    if (!loaded) return;
    if (!primed.current) { primed.current = true; all.forEach((i) => seenSensitive.current.add(i.id)); return; }
    for (const i of all) if (i.sensitive?.length && i.masked !== false && !seenSensitive.current.has(i.id)) { seenSensitive.current.add(i.id); const id = i.id; window.setTimeout(() => askFor(id), 900); } // the card has landed by then
  }, [all, loaded]); // eslint-disable-line react-hooks/exhaustive-deps
  const markFresh = (id: string) => { mine.current.add(id); if (box === 'shelf') void api.mneme.add(id); /* saved while on the Shelf's page */ setFresh((x) => [...x, id]); window.setTimeout(() => setFresh((x) => x.filter((y) => y !== id)), 2600); };
  // How a save went is said on the "Add to Pandora" card, or in the corner while the sidebar is folded.
  const [addNews, setAddNews] = React.useState<AddNews | null>(null);
  const addSaid = React.useRef(0);
  const sideNow = React.useRef(side.open); sideNow.current = side.open && !settingsAt;
  const saySave = (news: Omit<AddNews, 'n'>, toast: Toast) => { if (sideNow.current) setAddNews({ ...news, n: ++addSaid.current }); else showToast(toast); };
  const whenSaved = (d: Duplicate) => [new Date(d.createdAt).toLocaleDateString(undefined, { day: 'numeric', month: 'short' }), d.collections[0] && `in ${labelOf(d.collections[0])}`].filter(Boolean).join(', ');
  /** Where it went, with Change and Undo for six seconds. */
  const saidSaved = (item: Item, title: string, sub?: string) => {
    const home = item.collections[0] || UNSORTED, change = (at: DOMRect) => askMove([item.id], at, item.collections[0] || null), undo = () => undoSave([item.id]);
    saySave({ kind: 'added', title: `${title} to ${labelOf(home)}`, sub, undo, change }, { kind: 'ok', text: `${title} to ${labelOf(home)}`, sub, action: 'Undo', act: undo, also: { name: 'Change', act: change }, ms: 6000 });
  };
  const quickLink = async (text: string) => {
    setSaving((n) => n + 1);
    try {
      const { item, warning } = await api.quickSaveLink(text, intoColl);
      markFresh(item.id);
      saidSaved(item, 'Saved', warning || undefined);
    } catch (e) {
      saySave({ kind: 'fail', title: 'Couldn’t save', sub: errText(e), again: () => { quickLink(text); } }, { kind: 'bad', text: 'Couldn\'t save that link', sub: errText(e), action: 'Retry', act: () => { quickLink(text); } });
    } finally { setSaving((n) => n - 1); }
  };
  // Plain text becomes a note.
  const quickNote = async (text: string, title?: string, masked?: boolean) => {
    setSaving((n) => n + 1);
    try {
      const item = await api.quickSaveText(text, intoColl, title, masked);
      markFresh(item.id);
      saidSaved(item, 'Note saved', item.masked ? 'Masked: it stays hidden until you show it' : undefined);
    } catch (e) {
      saySave({ kind: 'fail', title: 'Couldn’t save', sub: errText(e), again: () => { quickNote(text, title, masked); } }, { kind: 'bad', text: 'Couldn\'t save that note', sub: errText(e) });
    } finally { setSaving((n) => n - 1); }
  };
  // Saves what's on the clipboard: a picture first, else a link, else text (a note).
  const pasteCopied = async () => {
    const files = await copiedFiles();
    if (files.length > 1) { saveFiles(files, intoColl); return; }
    if (files.length) { quickFile(files[0]); return; }
    const b = await api.clipboardImage().catch(() => null);
    if (b) { quickFile(new File([b], 'image.png', { type: 'image/png' })); return; }
    const r = await api.pasteClipboard().catch(() => null);
    if (r && 'needsLink' in r && r.needsLink) { quickLink(r.needsLink); return; }
    if (r && 'needsText' in r && r.needsText) { quickNote(r.needsText); return; }
    showToast({ kind: 'info', text: 'Nothing to paste yet', sub: 'Copy a picture (Win Shift S), a link or some text first' });
  };
  const quickFile = async (file: File, target: string | null = intoColl, again = false) => {
    // Same file pasted twice: say so instead of saving a copy.
    let dup: Duplicate | null = null;
    try { dup = again ? null : await dupeOf(file); }
    catch (e) { saySave({ kind: 'fail', title: 'Couldn’t save', sub: errText(e), again: () => { quickFile(file, target, again); } }, { kind: 'bad', text: 'Couldn\'t save that file', sub: errText(e) }); return; }
    if (dup) { saySave({ kind: 'dupe', title: 'Already saved', sub: whenSaved(dup), view: () => setOpenId(dup.id), again: () => { quickFile(file, target, true); } }, { kind: 'info', text: 'Already in your box', sub: `Saved ${relTime(dup.createdAt)}${dup.collections[0] ? ` in ${labelOf(dup.collections[0])}` : ''}`, action: 'View', act: () => setOpenId(dup.id) }); return; }
    setSaving((n) => n + 1);
    try {
      const item = await saveFile(file, target);
      markFresh(item.id);
      saidSaved(item, 'Saved');
    } catch (e) {
      saySave({ kind: 'fail', title: 'Couldn’t save', sub: errText(e), again: () => { quickFile(file, target, again); } }, { kind: 'bad', text: 'Couldn\'t save that file', sub: errText(e) });
    } finally { setSaving((n) => n - 1); }
  };

  // ---------- global keys, paste and drop ----------
  React.useEffect(() => {
    const typing = () => { const el = document.activeElement as HTMLElement | null; return !!el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable); };
    const onKey = (e: KeyboardEvent) => {
      if (setup) return; // first-run setup has the keyboard
      const paged = !!openId || noteNew || !!boardAt;
      const busy = paged || searchOpen || !!settingsAt || customOpen || keysOpen || tourStep !== null || !!folderAsk;
      const does = (id: string) => hits(e, id, typing()), go = (fn: () => void) => { e.preventDefault(); fn(); };
      const stage = !searchOpen && !customOpen && !keysOpen && tourStep === null && !folderAsk && !document.querySelector('[role=dialog],[role=alertdialog],[role=menu],[role=listbox]'); // a page, with nothing in front of it
      if (does('search') && !(busy && !paged && !(settingsAt && !searchOpen))) { go(() => { setView('gallery'); setSearchOpen(true); }); return; }
      if (does('list') && !busy) { go(() => setKeysOpen(true)); return; }
      if (does('note') && !busy) { go(() => setNoteNew(true)); return; }
      if (does('sidebar')) { go(() => { if (paged || settingsAt || !busy) side.setOpen(!side.open); }); return; }
      if (does('settings')) { go(() => { if (settingsAt) setSettingsAt(null); else showSettings(); }); return; }
      if (does('light')) { go(() => applyMode(isLight() ? 'dark' : 'light')); return; }
      if (stage) {
        const to = (['goGallery', 'goNotes', 'goCollections', 'goQuick'] as const).find(does);
        if (to) { const quick = helperNow(); go(() => { setOpenId(null); setNoteNew(false); setSettingsAt(null); if (to !== 'goQuick') goPage(to === 'goGallery' ? 'gallery' : to === 'goNotes' ? 'notes' : 'collections'); else if (quick !== 'none') goPage(quick === 'mneme' ? 'shelf' : 'bubble'); }); return; }
        if (does('collection')) { go(() => colls.make(f.coll && view === 'gallery' && canHold(f.coll) && infoOf(f.coll).project ? f.coll : undefined)); return; }
        if (does('collect')) { go(() => { const now = currentColl(); if (ownColl) void collectInto(now === ownColl ? null : ownColl, showToast); else if (now) void collectInto(null, showToast); else showToast({ kind: 'info', text: 'Open a collection first', sub: 'Then every new save goes into it.' }); }); return; }
        // A note has its own steps back while it is open.
        const k = e.key.toLowerCase(), z = (MAC ? e.metaKey : e.ctrlKey) && !e.altKey && !e.defaultPrevented && !typing() && !noteNew && openItem?.kind !== 'note';
        if (z && (k === 'z' || (k === 'y' && !e.shiftKey && !MAC))) { go(() => { void undoLast(k === 'y' || e.shiftKey); }); return; }
      }
      if (e.key === 'Escape' && settingsAt && !searchOpen && !keysOpen && !document.querySelector('[role=menu],[role=dialog],[role=listbox]')) { e.preventDefault(); setSettingsAt(null); return; }
      if (busy || typing()) return;
      if (does('all') && view === 'gallery' && visible.length) { go(() => setSelected(visible.map((i) => i.id))); return; }
      if (does('choose') && view === 'gallery') { go(() => { if (choosing || selected.length) { setSelected([]); setChoosing(false); } else setChoosing(true); }); return; }
      if (does('copy') && selected.length && !String(getSelection())) { go(() => copySaves(selected)); return; }
      const ids = view === 'gallery' ? held() : [], on = document.activeElement as HTMLElement | null;
      if (does('remove') && ids.length) { go(() => deleteMany(ids)); return; }
      if (does('takeOut') && ids.length && ownColl) { go(() => { void moves.takeOut(ids, ownColl); setSelected([]); }); return; }
      if (does('rename') && ownColl && !ids.length) { go(() => setTitling(true)); return; }
      if (does('collections') && ids.length) { go(() => { const card = document.querySelector(`[data-save="${ids[0]}"]`)?.closest('article')?.getBoundingClientRect(); askMove(ids, card && card.bottom > 60 && card.top < innerHeight - 60 ? new DOMRect(card.x, card.y, card.width, 44) : new DOMRect(innerWidth / 2 - 144, 120, 288, 0)); }); return; }
      if (e.altKey && !e.ctrlKey && !e.shiftKey && !e.metaKey && e.key.startsWith('Arrow') && canOrder && on?.dataset.save && own) {
        go(() => { // Left and Up = one place to the front, Right and Down = one to the back
          const id = on.dataset.save!, list = visible.filter((i) => place.has(i.id)).map((i) => i.id), mv = ids.includes(id) ? ids : [id], back = e.key === 'ArrowLeft' || e.key === 'ArrowUp';
          const rest = list.filter((x) => !mv.includes(x)), first = list.findIndex((x) => mv.includes(x)), k = first + (back ? -1 : 1); if (k < 0 || (!back && first >= rest.length)) return;
          reorder(mv, k < rest.length ? rest[k] : afterIt(rest[rest.length - 1], mv));
          requestAnimationFrame(() => document.querySelector<HTMLElement>(`[data-save="${id}"]`)?.focus());
        }); return;
      }
      if (e.key === 'Escape') { if (ctx) setCtx(null); else if (side.narrow && side.open) side.setOpen(false); else if (selected.length || choosing) { setSelected([]); setChoosing(false); } else if (sortOpen) setSortOpen(false); else if (filtersOpen) setFiltersOpen(false); else if (batch && !openId) closeBatch(); }
    };
    const onPaste = (e: ClipboardEvent) => {
      if (openId || noteNew || boardAt || setup) return;
      // A picture is saved wherever focus is (search box included); text only when not typing.
      const pics = [...(e.clipboardData?.files || [])].filter(keeps);
      if (pics.length > 1) { e.preventDefault(); saveFiles(pics, intoColl); return; }
      if (pics.length) { e.preventDefault(); quickFile(pics[0]); return; }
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
  // Saves a batch one by one: progress card with Cancel, duplicates skipped,
  // non-images listed, cards dropping in as each one lands.
  const saveFiles = async (files: File[], into: string | null, skippedOther: string[] = []) => {
    const imgs = files.filter(keeps);
    const others = [...skippedOther, ...files.filter((f) => !keeps(f)).map((f) => f.name)];
    if (!imgs.length) { showToast({ kind: 'bad', text: KEEPS, sub: others.length ? `Skipped ${others.slice(0, 3).join(', ')}${others.length > 3 ? ` and ${others.length - 3} more` : ''}` : undefined }); return; }
    const target = into === UNSORTED ? null : into ?? intoColl;
    let checked = false;
    if (imgs.length === 1 && !others.length) {
      const dup = await dupeOf(imgs[0]).catch(() => null);
      // Already in the box: the drop pill lands red (Kyma), with View.
      if (dup) { const key = startDrop(imgs, target); landDrop(key, 'Already saved', `Saved ${relTime(dup.createdAt)}${dup.collections[0] ? ` in ${labelOf(dup.collections[0])}` : ''}`, [dup.id], true); return; }
      checked = true;
    }
    const key = startDrop(imgs, target);
    cancelUpload.current = false;
    let saved = 0, dupes = 0, failed = 0, why = ''; const ids: string[] = []; let to = target;
    for (let k = 0; k < imgs.length; k++) {
      const f = imgs[k];
      const where = target ? `${labelOf(target)} · ` : '';
      setDrop((d) => d && d.key === key ? { ...d, done: k, sub: f.size > MAX ? `${where}${(f.size / 1048576).toFixed(0)} MB, this one takes a moment` : `${where}${f.name || 'Pasted file'}` } : d);
      // visual tests hold the pill mid-fill to photograph it
      while (k > 0 && (window as { __pdHoldDrop?: boolean }).__pdHoldDrop) await new Promise((r) => window.setTimeout(r, 150));
      try {
        if (!checked && await dupeOf(f)) { letGo(f); dupes++; continue; }
        setSaving((n) => n + 1);
        try { const item = await saveFile(f, target); markFresh(item.id); ids.push(item.id); to = item.collections[0] || to; saved++; }
        finally { setSaving((n) => n - 1); }
      } catch (e) { failed++; why = errText(e); }
      if (cancelUpload.current) break;
    }
    // The cross takes the whole batch back, the ones already in as well, and only those (Himang, 2026-12-23).
    if (cancelUpload.current) {
      for (const id of ids) await api.deleteItem(id);
      if (ids.length) await api.deleteForever(ids);
      clearDrop(); showToast({ kind: 'info', text: 'Cancelled', sub: 'Nothing was saved', ms: 2600 }); return;
    }
    const parts = [dupes && `${dupes} already saved, skipped`, failed && (imgs.length === 1 ? why : `${failed} couldn't be read`), others.length && `skipped ${others.length} other ${others.length === 1 ? 'file' : 'files'}`].filter(Boolean);
    if (saved) landDrop(key, `${saved > 1 ? `${saved} saved` : 'Saved'} to ${labelOf(to || UNSORTED)}`, parts.join(' · '), ids);
    else if (dupes && !failed) landDrop(key, `All ${dupes} were already saved`, parts.slice(1).join(' · ') || 'Nothing new went in', [], true);
    else { clearDrop(); showToast({ kind: dupes ? 'info' : 'bad', text: dupes ? `All ${dupes} were already saved` : 'Nothing was saved', sub: parts.join(' · ') || undefined }); }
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
    const pics = files.filter((f) => fileKind(f) === 'image'), thumbs = pics.slice(0, 3).map((f) => URL.createObjectURL(f)), what = link || pics.length ? undefined : fileKind(files[0]) as 'video' | 'sound';
    dropUrls.current = thumbs;
    const key = Date.now();
    let host = ''; try { host = link ? new URL(link).hostname.replace(/^www\./, '') : ''; } catch { /* not a full link */ }
    setDrop({ key, what, phase: 'catch', kind: link ? 'link' : 'image', thumbs, tag: link ? 'LINK' : tagOf(files[0]), total: link ? 1 : files.length, done: 0,
      title: 'Into the box…', sub: link ? `Getting the picture from ${host || 'the page'}` : into ? `Going into ${labelOf(into)}` : undefined });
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
    if (sideNow.current) setAddNews({ n: ++addSaid.current, kind: dupe ? 'dupe' : 'added', title: dupe ? 'Already saved' : ids.length > 1 ? `${ids.length} saved` : 'Saved', sub, view: ids.length === 1 ? () => setOpenId(ids[0]) : undefined, calm: true }); // the pill has the wave and the Undo
    dropTimer.current = window.setTimeout(clearDrop, dupe ? 4600 : 6000);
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
      landDrop(key, `Saved to ${labelOf(item.collections[0] || UNSORTED)}`, warning || '', [item.id]);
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
          else await new Promise<void>((r) => (en as FileSystemFileEntry).file((f) => { if (keeps(f)) out.push(f); r(); }, () => r()));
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
      if (!files.length) { showToast({ kind: 'bad', text: `Nothing to save in “${folder.name}”`, sub: KEEPS }); return; }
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
    return { images: items.filter((i) => keepsType(i.type)).length, others: items.filter((i) => i.type && !keepsType(i.type)).length, folder: items.some((i) => !i.type) };
  };

  // ---------- derived ----------
  const countColl = (c: string) => collCount(all, c);
  // What a card can do. The object never changes, so a card is only drawn again when something it shows has changed
  // (folding the sidebar used to redraw every save); each call goes to the newest version.
  const cardDo: CardActions = {
    open: (it, e) => { if (e.ctrlKey || e.metaKey || e.shiftKey || choosing || selected.length) toggleSel(it.id, e.shiftKey); else setOpenId(it.id); },
    menu: (it, e) => { e.preventDefault(); let x = e.clientX, y = e.clientY; if (!x && !y) { const r = e.currentTarget.getBoundingClientRect(); x = r.left + 16; y = r.top + 48; } setCtx({ id: it.id, x, y }); },
    copy: (it) => { copyOne(it.id); },
    pin: (it, to) => { if (box === 'shelf') pinOnShelf([it.id], to); else pinSaves([it], to, showToast); },
    toggleColl: (it, name, on) => { moves.tick([it.id], name, on); },
    count: countColl,
    dragStart: (it, e) => { e.dataTransfer.setData('text/plain', it.title); e.dataTransfer.effectAllowed = 'copyMove'; setDropAdds(false); dragFrom.current = { rect: e.currentTarget.getBoundingClientRect(), src: thumbSrc(it) }; setDragId(it.id); },
    dragEnd: () => { setDragId(null); setDropTarget(null); setGap(null); },
  };
  const cardNow = React.useRef(cardDo); cardNow.current = cardDo;
  const [cardOn] = React.useState<CardActions>(() => ({
    open: (it, e) => cardNow.current.open(it, e), menu: (it, e) => cardNow.current.menu(it, e), copy: (it) => cardNow.current.copy(it), pin: (it, to) => cardNow.current.pin(it, to),
    toggleColl: (it, name, on) => cardNow.current.toggleColl(it, name, on), count: (name) => cardNow.current.count(name),
    dragStart: (it, e) => cardNow.current.dragStart(it, e), dragEnd: () => cardNow.current.dragEnd(),
  }));
  React.useEffect(() => { if (f.coll && infoOf(f.coll).fresh) void api.collections.opened(f.coll); setTitling(false); setGap(null); }, [f.coll]);
  const count = (fn: (i: Item) => boolean, skip: keyof Filters) => all.filter((i) => matches(i, skip) && fn(i)).length;
  const allNotes = React.useMemo(() => all.filter((i) => i.kind === 'note'), [all]);
  const onNotes = view === 'gallery' && f.browse === 'notes';
  const collN = (c: string) => collCount(onNotes ? allNotes : all, c);
  const collRows = [...lib.collections, UNSORTED, ...(f.coll === FROM_AI || collN(FROM_AI) ? [FROM_AI] : [])].filter((c) => !collFind?.trim() || labelOf(c).toLowerCase().includes(collFind.trim().toLowerCase()));
  const stop = f.coll && view === 'gallery' && collRows.includes(f.coll) ? f.coll : collRows[0]; // where Tab enters the list; arrows go on from there
  // Inside a project the list starts folded, since a template brings many; elsewhere it starts open.
  const shutAt = (c: string) => twigs[c] ?? !!infoOf(chainOf(c)[0]).project;
  // The sidebar's rows, as the person arranged them (Customize sidebar).
  const sidePrefs = useSidePrefs(onNotes ? 'notes' : 'gallery');
  const libN = (b: Browse) => (b === 'all' ? all.filter((i) => matches(i, 'browse', 'coll', 'tags')).length : all.filter((i) => matches(i, 'browse', ...(box ? ['coll' as const] : [])) && isBrowse(i, b)).length);
  const libRows: SideItem[] = onNotes
    ? [{ id: 'notes', label: 'All notes', icon: <GridIcon />, n: all.filter((i) => isBrowse(i, 'notes')).length }, ...NOTE_KINDS.map(([k, label, Icon]) => ({ id: k, label, icon: <Icon />, n: count((i) => isNoteKind(i, k), 'note') }))]
    : [{ id: 'all', label: 'Everything', icon: <GridIcon />, n: libN('all') }, { id: 'images', label: 'Screenshots', icon: <ImageIcon />, n: libN('images') }, ...(all.some((i) => i.media === 'video') ? [{ id: 'videos', label: 'Videos', icon: <VideoIcon />, n: libN('videos') }] : []), ...(all.some((i) => i.media === 'sound') ? [{ id: 'sounds', label: 'Sounds', icon: <SoundIcon />, n: libN('sounds') }] : []), { id: 'links', label: 'Links', icon: <LinkIcon />, n: libN('links') },
      { id: 'trash', label: 'Trash', icon: <DeleteIcon />, n: trash.length + (lib.goneCollections?.length || 0) }, { id: 'recent', label: 'Saved this week', icon: <TimerIcon />, n: libN('recent'), off: true }];
  const tags = tagList(onNotes ? allNotes : all, lib.collections), tagged = tags.list.filter((t) => tags.n.get(t) || f.tags.includes(t)); // one only an empty collection has would find nothing
  const tagRows = tagFind?.trim() ? tagged.filter((t) => t.toLowerCase().includes(tagFind.trim().toLowerCase())) : tagged;
  const secRows: SideItem[] = [{ id: 'colls', label: 'Collections', icon: <FolderIcon />, n: lib.collections.length }, { id: 'tags', label: 'Labels', icon: <TagIcon />, n: tagged.length }, ...(onNotes ? [] : [
    { id: 'bg', label: 'Background', icon: <ThemeIcon />, badge: false }, { id: 'colour', label: 'Colour', icon: <PaletteIcon />, badge: false },
    { id: 'sources', label: 'Sources', icon: <GlobeIcon />, n: SOURCES.filter((s) => all.some((i) => sourceOf(i) === s)).length }])];
  const openRow = (id: string) => {
    if (id === 'trash') setView('trash');
    else if (onNotes) setF(id === 'notes' ? { ...NO_FILTERS, browse: 'notes' } : { ...f, note: f.note === id ? null : (id as NoteKind) });
    else { setF({ ...f, browse: id as Browse, coll: id === 'all' || box ? null : f.coll, tags: id === 'all' ? [] : f.tags }); setView('gallery'); }
    if (side.narrow) side.setOpen(false);
  };
  const dragIds = dragId ? (selected.includes(dragId) ? selected : [dragId]) : [];
  /** Dragged from an open collection it moves, from anywhere else it is added; Ctrl adds it as well (Settings can turn that round). */
  const goesFrom = (adds: boolean) => (ownColl && !adds ? ownColl : null);
  const wants = (e: { ctrlKey: boolean; metaKey: boolean }) => (MAC ? e.metaKey : e.ctrlKey) !== dragAdds;
  const openColl = (name: string) => { setF({ ...NO_FILTERS, coll: name }); setView('gallery'); };
  // What an AI app did, said here, with the way to it and the way back. Its collection lights up in its own colour.
  aiNow.current = (e) => {
    if (e.type !== 'did') return;
    const o = e.open, save = o?.save && have.current?.items.find((i) => i.id === o.save), name = o?.collection || (save && save.collections[0]) || null;
    if (name) { const n = Date.now(); setAiRun({ name, n }); window.setTimeout(() => setAiRun((r) => (r?.n === n ? null : r)), 1400); }
    showToast({ kind: 'ok', text: `${e.name} ${e.summary[0].toLowerCase()}${e.summary.slice(1)}`, ms: 9000, action: 'Undo', act: () => void api.ai.undo(e.id).then((r) => showToast(saidUndone(r)), (x) => showToast({ kind: 'bad', text: 'Couldn’t undo that', sub: errText(x) })),
      ...(o && { also: { name: 'Open', act: () => { setSettingsAt(null); setNoteNew(false); if (o.save) { setBoardAt(null); setOpenId(o.save); } else if (o.collection) { setOpenId(null); openColl(o.collection); } else if (o.board) { setOpenId(null); void api.boards.get(o.board).then((b) => { if (b) { openColl(b.board.collection); window.setTimeout(() => setBoardAt(o.board!), 60); } }); } } } }) });
  };
  const colls = useCollections({ lib, all, showToast,
    onRenamed: (from, to) => setF((p) => (p.coll === from ? { ...p, coll: to } : p)),
    onAdded: (name) => setTwigs((t) => ({ ...t, [name]: false })),
    onDeleted: (name) => { if (!f.coll || !isIn(f.coll, name)) return; const up = infoOf(name).parent; setF({ ...f, coll: up ?? null }); if (!up && !onNotes && !box) setView('collections'); } });
  // A tag shows everything that has it, wherever you were (on Notes: every note). Pressed again, or with Ctrl, it joins or leaves the others.
  const openTag = (t: string, more = false) => { const on = f.tags.includes(t); setF({ ...NO_FILTERS, browse: onNotes ? 'notes' : 'all', days: f.days, tags: more || (on && f.tags.length > 1) ? (on ? f.tags.filter((x) => x !== t) : [...f.tags, t]) : on && view === 'gallery' ? [] : [t] }); setQ(''); setView('gallery'); };
  const tagShown = React.useRef(openTag); tagShown.current = (t) => { setOpenId(null); setNoteNew(false); setF({ ...NO_FILTERS, browse: onNotes ? 'notes' : 'all', days: f.days, tags: [t] }); setQ(''); setView('gallery'); };
  React.useEffect(() => whenTagShown((t) => tagShown.current(t)), []);
  const collShown = React.useRef(openColl); collShown.current = (c) => { setOpenId(null); setNoteNew(false); setQ(''); openColl(c); };
  React.useEffect(() => whenCollShown((c) => collShown.current(c)), []);
  // One tag and nothing else is a place, like a collection: its name is the title.
  const inTag = view === 'gallery' && f.tags.length === 1 && !f.coll && !f.note && !box && (f.browse === 'all' || onNotes) ? f.tags[0] : null;
  const inColl = view === 'gallery' && !onNotes && !box && f.coll && f.coll !== UNSORTED ? f.coll : null;
  const boards = useBoards(inColl && !infoOf(inColl).rule ? inColl : null) /* one that fills itself can't have any */, onBoards = !!boards && f.part === 'boards';
  React.useEffect(() => { setBoardAt(null); }, [view, f]);
  const chips: { label: string; kind?: string; hex?: string; clear: () => void }[] = [];
  if (nameQ) chips.push({ label: `“${q.trim()}”`, kind: 'Search', clear: () => setQ('') });
  // Where you are (a collection, or Screenshots / Links / Notes on its own) is in the title and the breadcrumbs, so it isn't a chip.
  if (inBatch) chips.push({ label: `${visible.length} saves`, kind: 'Kept together', clear: closeBatch });
  if (f.color) chips.push({ label: f.color, hex: (COLOR_SWATCHES.find(([n]) => n === f.color) || [])[1], clear: () => setF({ ...f, color: null }) });
  if (f.browse !== 'all' && f.coll && !onNotes && !box) chips.push({ label: BROWSE_NAME[f.browse], clear: () => setF({ ...f, browse: 'all' }) });
  if (f.bg !== 'any') chips.push({ label: f.bg === 'dark' ? 'Dark backgrounds' : 'Light backgrounds', clear: () => setF({ ...f, bg: 'any' }) });
  if (f.source) chips.push({ label: f.source, kind: 'From', clear: () => setF({ ...f, source: null }) });
  if (!inTag) for (const t of f.tags) chips.push({ label: t, kind: 'Label', clear: () => setF({ ...f, tags: f.tags.filter((x) => x !== t) }) });
  const clearAll = () => { setInside(null); setF({ ...NO_FILTERS, browse: onNotes ? 'notes' : box || 'all', days: f.days }); setQ(''); };
  const clearFilters = () => { setInside(null); setF({ ...NO_FILTERS, coll: f.coll, note: f.note, fav: f.fav, days: f.days, browse: onNotes || box || !f.coll ? f.browse : 'all' }); setQ(''); }; // stays on this page
  const extraCount = (inTag ? 0 : f.tags.length) + [f.color, f.source, f.bg !== 'any', f.browse !== 'all' && !onNotes && !box && f.coll].filter(Boolean).length;
  const here = all.filter((i) => (inTag ? tagsOf(i).includes(inTag) && (!onNotes || i.kind === 'note') : onNotes ? isBrowse(i, 'notes') && (!f.coll || memberOf(i, f.coll)) && (!f.note || isNoteKind(i, f.note)) : box ? inBox(i, box) && (!f.coll || memberOf(i, f.coll)) : f.coll ? memberOf(i, f.coll) : isBrowse(i, f.browse))).length;

  pasteNow.current = pasteCopied; // Alt V while this window is in front
  // Opened for the first time: the mark goes, and a link an AI app added gets its picture only now.
  React.useEffect(() => {
    if (!openItem?.unseen) return; void api.ai.seen(openItem.id);
    if (openItem.kind === 'link' && !openItem.image) api.boards.refresh(openItem.id).catch(() => {});
  }, [openItem?.id, openItem?.unseen]); // eslint-disable-line react-hooks/exhaustive-deps
  const boardNow = !!boardAt && !missing; // a board stays as it is under a save opened from it
  const paged = !!openItem || noteNew || !!settingsAt || boardNow; pageNow.current = paged;
  const firstRun = loaded && lib.items.length === 0 && saving === 0 && !onNotes;
  const newLead = (onNotes || (f.part === 'notes' && !!intoColl)) && !chips.length && !inTag; // the card that makes a note
  const emptyColl = !onNotes && !!f.coll && !f.part && !all.some((i) => memberOf(i, f.coll!)) && saving === 0;
  const kindName = NOTE_KINDS.find(([k]) => k === f.note);
  const emptyBox = !!box && !firstRun && !emptyColl && !visible.length && !chips.length && saving === 0;
  const tagRow = tagged.length > 0;
  const noMatch = loaded && !firstRun && !emptyColl && !emptyBox && !newLead && f.part !== 'boards' && visible.length === 0 && saving === 0;

  const heading = inTag ?? (onNotes ? [kindName?.[1], f.coll && labelOf(f.coll)].filter(Boolean).join(' in ') || 'Notes' : box ? BROWSE_NAME[box] : f.coll ? labelOf(f.coll) : BROWSE_NAME[f.browse]);

  const searchHint = onNotes ? 'Search notes…' : 'Search titles, notes, labels, text in screenshots…';
  const page: PageName = settingsAt ? 'settings' : view === 'trash' ? 'trash' : box || (onNotes ? 'notes' : view === 'collections' || f.coll ? 'collections' : 'gallery');
  // The logo: the Gallery with everything in it, whatever was open, searched or filtered.
  const goHome = () => { setOpenId(null); setNoteNew(false); setSettingsAt(null); setSearchOpen(false); setQ(''); setF({ ...NO_FILTERS }); setView('gallery'); };
  const goPage = (p: PageName) => {
    if (p === 'collections') { setView('collections'); setF({ ...f, coll: null }); }
    else { setF({ ...NO_FILTERS, browse: p === 'notes' || p === 'shelf' || p === 'bubble' ? p : 'all', days: f.days }); setQ(''); setView('gallery'); }
    if (side.narrow) side.setOpen(false);
  };
  const crumbs = page === 'trash' ? { icon: <DeleteIcon />, page: 'Trash' }
    : page === 'shelf' || page === 'bubble' ? { icon: page === 'shelf' ? <ShelfIcon /> : <BubbleIcon />, page: BROWSE_NAME[page], onPage: () => (inBatch && !f.coll && !f.fav ? closeBatch() : goPage(page)), here: inBatch ? 'Kept together' : (f.coll && labelOf(f.coll)) || (f.fav ? 'Pinned' : undefined) }
    : page === 'notes' ? { icon: <NoteIcon />, page: 'Notes', onPage: () => goPage('notes'), here: heading === 'Notes' ? undefined : heading }
    : page === 'collections' ? { icon: <FolderIcon />, page: 'Collections', onPage: () => goPage('collections'),
      here: view === 'gallery' && f.coll ? <>{chainOf(f.coll).slice(0, -1).map((up) => <React.Fragment key={up}><button type='button' onClick={() => openColl(up)} className='no-drag min-w-8 max-w-40 shrink-[99] truncate max-[860px]:hidden rounded-full font-normal text-muted-foreground outline-none transition-colors hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50'>{labelOf(up)}</button><span aria-hidden className='text-muted-foreground/50 max-[860px]:hidden'>/</span></React.Fragment>)}<CollTile name={f.coll} /><span className='min-w-0 truncate'>{labelOf(f.coll)}</span></> : undefined }
    : { icon: <ImageIcon />, page: 'Gallery', onPage: () => goPage('gallery'), here: inTag ? <><TagIcon className='size-3.5 text-muted-foreground' /><span className='truncate'>{inTag}</span></> : f.browse === 'all' ? undefined : BROWSE_NAME[f.browse] };

  return (
    <>
    <div
      inert={setup || undefined}
      data-bar={(selected.length > 0 && !paged) || undefined}
      className='pd-window-in relative flex h-screen overflow-clip bg-sidebar text-foreground'
      style={{ '--pd-grid': side.cols } as React.CSSProperties}
      onDragOver={(e) => {
        if (dragId) return;
        if (e.isDefaultPrevented()) { if (fileOver) setFileOver(null); return; } // the note that is open takes it
        const types = [...e.dataTransfer.types];
        if (types.includes('Files') || types.includes('text/uri-list')) { e.preventDefault(); if (!fileOver) setFileOver(peekDrag(e.dataTransfer)); }
      }}
      onDragLeave={(e) => { if (!e.relatedTarget || !(e.currentTarget as Node).contains(e.relatedTarget as Node)) setFileOver(null); }}
      onDrop={(e) => { if (e.isDefaultPrevented()) { setFileOver(null); return; } if (setup) { e.preventDefault(); return; } onWindowDrop(e); }}
    >
      <Strip onHome={goHome} place={page} sideOpen={side.open} onSearch={() => setSearchOpen(true)} onCustomize={() => setCustomOpen(true)} onSettings={() => (settingsAt ? setSettingsAt(null) : showSettings())} onSide={() => side.setOpen(!side.open)} onGo={goPage} />

      {/* ---------------- sidebar ---------------- */}
      <nav id='pd-sidebar' aria-label={settingsAt ? 'Settings' : 'Library'} inert={!side.open} style={{ left: STRIP_W, width: side.width }}
        className={`absolute inset-y-0 flex flex-col bg-sidebar text-sidebar-foreground transition-[opacity,translate,visibility] duration-[340ms] [transition-timing-function:var(--pd-fold)] ${side.narrow ? 'z-[9] border-r border-sidebar-border shadow-2xl' : ''} ${side.open ? '' : side.narrow ? 'invisible -translate-x-full' : 'invisible -translate-x-6 opacity-0'}`}>
        {settingsAt ? <SettingsSide page={settingsAt} onBack={() => setSettingsAt(null)} onPage={(p, at) => { setSpot(at || null); setSettingsAt(p); if (side.narrow) side.setOpen(false); }} /> : <>
        <div className='drag flex h-16 flex-none items-center px-5 pt-2 font-heading text-[15px] font-semibold tracking-tight'>Pandora</div>
        <Badges.Provider value={sidePrefs.badge}>
        <div className='pd-side-list flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-3 pb-6'>
        {sidePrefs.rows(libRows).length > 0 && (
        <Section id={onNotes ? 'kinds' : 'browse'} title={onNotes ? 'Notes' : 'Library'} collapsed={collapsed} setCollapsed={setCollapsed}>
          {sidePrefs.rows(libRows).map((r) => (
            <SideRow key={r.id} label={r.label} count={r.n} icon={<span className='text-muted-foreground [&_svg]:size-4'>{r.icon}</span>} onClick={() => openRow(r.id)}
              on={r.id === 'trash' ? view === 'trash' : onNotes ? (r.id === 'notes' ? !f.note && !f.coll && !inTag : f.note === r.id) : view === 'gallery' && f.browse === r.id && !(r.id === 'all' && (f.coll || inTag))} />
          ))}
        </Section>
        )}

        {sidePrefs.rows(secRows).map((r) => (r.id === 'tags' ? (tagRow ? (
        <Section key='tags' id='tags' title='Labels' collapsed={collapsed} setCollapsed={setCollapsed}
          extra={<span className='flex items-center text-muted-foreground'><FindButton what='labels' on={tagFind !== null} onClick={() => { setCollapsed((c) => ({ ...c, tags: false })); setTagFind(tagFind === null ? '' : null); }} /></span>}>
          {tagFind !== null && <FindField what='labels' value={tagFind} none={!tagRows.length} set={setTagFind} />}
          <TagCloud list={tagRows} finding={!!tagFind?.trim()} n={tags.n} on={view === 'gallery' ? f.tags : []} onTag={(t, more) => { openTag(t, more); if (side.narrow) side.setOpen(false); }} />
        </Section>
        ) : null) : r.id === 'colls' ? (
        <Section key='colls' id='colls' title='Collections' collapsed={collapsed} setCollapsed={setCollapsed}
          extra={<span className='flex items-center gap-0.5 text-muted-foreground'>
            <FindButton what='collections' on={collFind !== null} onClick={() => { setCollapsed((c) => ({ ...c, colls: false })); setCollFind(collFind === null ? '' : null); }} />
            <Button variant='ghost' size='icon-xs' className='[&_svg]:size-3.5' aria-label='New collection' title='New collection' onClick={() => colls.make()}><AddIcon /></Button>
          </span>}>
          {collFind !== null && <FindField what='collections' value={collFind} none={!collRows.length} set={setCollFind} />}
          <div role='tree' aria-label='Collections' className='flex flex-col gap-0.5' onKeyDown={(e) => collTreeKeys(e, { shutAt, fold: (c, to) => setTwigs((t) => ({ ...t, [c]: to })), rename: (c) => { if (hits(e.nativeEvent, 'rename') && lib.collections.includes(c)) { setRenaming(c); return true; } return false; }, remove: (c) => { if (hits(e.nativeEvent, 'remove') && lib.collections.includes(c)) { colls.remove(c); return true; } return false; } })}>
          {collRows.map((name, at) => {
            const tgt = dropTarget === name;
            const on = view === 'gallery' && !box && f.coll === name;
            const finding = !!collFind?.trim(), ups = chainOf(name).slice(0, -1), label = labelOf(name);
            const kids = !finding && insideOf(name).length > 0;
            const shut = shutAt(name);
            if (!finding && ups.some(shutAt) && !(on || (f.coll && view === 'gallery' && isIn(f.coll, name)))) return null; // the open one always shows, with what it sits in
            const gap = !finding && !ups.length && at > 0 && !infoOf(name).project && !!infoOf(chainOf(collRows[at - 1])[0]).project; // after the projects
            return (
              <div key={name} role='none' className={`pd-crow group/row relative flex-none ${gap ? 'mt-3' : ''}`} onContextMenu={(e) => { if (!lib.collections.includes(name)) return; e.preventDefault(); setRowMenu({ name, x: e.clientX, y: e.clientY, open: true }); }}>
              {renaming === name ? <div style={{ paddingLeft: 8 + ups.length * 18 }}><RenameField name={name} className='h-8 w-full rounded-xl px-2 text-sm' showToast={showToast} onDone={(back) => { setRenaming(null); if (back) requestAnimationFrame(() => document.querySelector<HTMLElement>(`[data-row-coll="${CSS.escape(name)}"]`)?.focus()); }} /></div> : <button
                type='button' role='treeitem' data-row-coll={name} aria-level={finding ? 1 : ups.length + 1} aria-expanded={kids ? !shut : undefined} aria-selected={on} tabIndex={name === stop ? 0 : -1} onDoubleClick={() => { if (lib.collections.includes(name)) setRenaming(name); }} {...(kids && shut ? { ...tipList(insideOf(name), collDot, labelOf, 8), 'data-tip-side': 'right' } : { title: pathOf(name) })} aria-current={on ? 'page' : undefined}
                onClick={() => { setF(box ? { ...NO_FILTERS, coll: name } : { ...f, note: null, coll: name, part: f.coll === name ? f.part : undefined }); setView('gallery'); side.narrow && side.setOpen(false); }}
                onDragOver={(e) => { if (!dragId && !e.dataTransfer.types.includes('Files') && !e.dataTransfer.types.includes('text/uri-list')) return; e.preventDefault(); e.stopPropagation(); if (!takes(name)) { e.dataTransfer.dropEffect = 'none'; setDropTarget(null); return; } const adds = wants(e); e.dataTransfer.dropEffect = dragId && goesFrom(adds) ? 'move' : 'copy'; if (dropAdds !== adds) setDropAdds(adds); if (dropTarget !== name) setDropTarget(name); }}
                onDragLeave={() => { if (dropTarget === name) setDropTarget(null); }}
                onDrop={(e) => {
                  e.preventDefault(); e.stopPropagation(); const id = dragId, ids = dragIds, from = goesFrom(wants(e)); setDragId(null); setDropTarget(null); setFileOver(null);
                  // files from the computer go straight into this collection
                  if (!id) { setLanded(name); window.setTimeout(() => setLanded(null), 600); takeDrop(e.dataTransfer, name); return; }
                  if (dragFrom.current && !matchMedia('(prefers-reduced-motion: reduce)').matches) setFly({ key: Date.now(), from: dragFrom.current.rect, to: e.currentTarget.getBoundingClientRect(), src: dragFrom.current.src, name });
                  else { setLanded(name); window.setTimeout(() => setLanded(null), 600); }
                  dragFrom.current = null;
                  void moves.put(ids, name, from); setSelected([]);
                }}
                className={`flex h-8 w-full items-center gap-2.5 rounded-xl pr-2 text-sm outline-none transition-[background-color,color,transform,box-shadow] duration-200 focus-visible:ring-3 focus-visible:ring-ring/50 ${landed === name ? 'pd-land' : ''} ${aiRun?.name === name ? 'pd-ai-run' : ''} ${tgt ? 'pd-row-lit scale-[1.03] bg-primary/20 font-medium ring-2 ring-sidebar-primary' : on ? 'bg-sidebar-accent font-medium' : 'text-sidebar-foreground/65 hover:bg-sidebar-accent/60 hover:text-sidebar-foreground'}`} style={{ paddingLeft: finding ? 8 : 8 + ups.length * 18, ...(aiRun?.name === name ? { '--run': collDot(name) } : undefined) } as React.CSSProperties}
              >
                <CollSign name={name} />
                <span className={`flex min-w-0 flex-1 items-center gap-1.5 text-left ${kids ? 'pr-5' : ''}`}>{finding ? <CollName name={name} /> : <span className='truncate'>{label}</span>}{infoOf(name).pinned && <PinMark className='size-3!' />}<CollMarks name={name} /></span>
                {tgt ? <Badge className='pd-pop-in'>{dragId && goesFrom(dropAdds) && name !== ownColl ? 'Move' : name === UNSORTED && dragId ? 'Move' : '+ Add'}</Badge>
                  : <Tally n={collN(name)} className={!canHold(name) || name === UNSORTED ? '' : 'transition-opacity group-has-focus-visible/row:opacity-0 group-hover/row:opacity-0'} />}
              </button>}
              {kids && !tgt && renaming !== name && <Button variant='ghost' size='icon-xs' aria-hidden tabIndex={-1} className='absolute right-7 top-1 text-muted-foreground aria-expanded:bg-transparent aria-expanded:text-muted-foreground aria-expanded:hover:bg-muted' aria-label={shut ? `Show what’s in ${label}` : `Hide what’s in ${label}`} title={shut ? 'Show what’s inside' : 'Hide what’s inside'} aria-expanded={!shut}
                onClick={() => setTwigs({ ...twigs, [name]: !shut })}><ChevronDownIcon className={`transition-transform ${shut ? '-rotate-90' : ''}`} /></Button>}
              {canHold(name) && name !== UNSORTED && !tgt && renaming !== name && <Button variant='ghost' size='icon-xs' aria-hidden tabIndex={-1} className='absolute right-1 top-1 text-muted-foreground opacity-0 focus-visible:opacity-100 group-has-focus-visible/row:opacity-100 group-hover/row:opacity-100' aria-label={`New ${infoOf(name).project ? 'collection' : 'sub-collection'} in ${label}`} title={infoOf(name).project ? 'New collection in it' : 'New sub-collection'}
                onClick={() => colls.make(name)}><AddIcon /></Button>}
              </div>
            );
          })}
          </div>
        </Section>
        ) : r.id === 'bg' ? (
        <Section key='bg' id='bg' title='Background' collapsed={collapsed} setCollapsed={setCollapsed}>
          <ToggleGroup aria-label='Background' value={[f.bg]} onValueChange={(v: string[]) => { if (v[0]) { setF({ ...f, bg: v[0] as Filters['bg'] }); setView('gallery'); } }}
            spacing={0} pill='rounded-full bg-background shadow-sm' className='mx-2 mt-1 w-auto rounded-full bg-muted p-0.5'>
            {([['any', 'All'], ['light', 'Light'], ['dark', 'Dark']] as const).map(([k, label]) => (
              <ToggleGroupItem key={k} value={k} size='sm' className='flex-1 rounded-full! aria-pressed:shadow-none'>{label}</ToggleGroupItem>
            ))}
          </ToggleGroup>
        </Section>
        ) : r.id === 'colour' ? (
        <Section key='colour' id='colour' title='Colour' collapsed={collapsed} setCollapsed={setCollapsed}>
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
        ) : (
        <Section key='sources' id='sources' title='Sources' collapsed={collapsed} setCollapsed={setCollapsed}>
          {SOURCES.map((s) => {
            const n = count((i) => sourceOf(i) === s, 'source');
            if (!n && f.source !== s) return null;
            return <SideRow key={s} toggle on={f.source === s} label={s} count={n} icon={<SourceMark source={s} size={16} />} onClick={() => { setF({ ...f, source: f.source === s ? null : s }); setView('gallery'); }} />;
          })}
        </Section>
        )))}
        </div>

        </Badges.Provider>
        </>}

        <div className='flex flex-none flex-col gap-2 px-3 pb-3'>
          {!settingsAt && <AddCard into={intoColl || currentColl() ? labelOf((intoColl || currentColl())!) : null} busy={drop && drop.phase !== 'done' ? { done: drop.done, total: drop.total } : saving ? { done: 0, total: 1 } : null} news={addNews} onClose={() => setAddNews(null)} onPaste={pasteCopied} onLink={quickLink} />}

          <div data-tour='widget' className='flex items-center gap-1.5 pl-2 pr-1 text-xs text-muted-foreground'>
            <span className='flex-1'>{keyInfo.helper === 'mneme' ? 'Shelf' : keyInfo.helper === 'none' ? 'Save from any app' : 'Bubble'}</span>{quickKeys && <Kbd>{said(quickKeys)}</Kbd>}
            <Button variant='secondary' size='icon-xs' className='size-5 text-muted-foreground' aria-label='Keyboard shortcuts' title={tip('Keyboard shortcuts', 'list')} onClick={() => setKeysOpen(true)}>?</Button>
          </div>
        </div>
      </nav>
      {side.narrow && <button type='button' aria-label='Close the sidebar' inert={!side.open} onClick={() => side.setOpen(false)} className={`absolute inset-y-0 right-0 z-[8] cursor-default bg-black/45 transition-opacity duration-[340ms] [transition-timing-function:var(--pd-fold)] ${side.open ? '' : 'pointer-events-none opacity-0'}`} style={{ left: STRIP_W }} />}

      <SideEdge side={side} />

      {/* ---------------- main ---------------- */}
      <div ref={panelRef} data-side='panel' className='relative my-2 mr-2 min-w-0 flex-1' style={{ marginLeft: side.left - STRIP_W }}>
      {/* The panel is drawn in two parts, so its left edge can slide while its corners stay round. */}
      <div aria-hidden data-side='plate' style={{ left: side.width }} className='pd-plate absolute inset-y-0 right-0 rounded-r-[20px] !border-l-0' />
      <div aria-hidden data-fold='edge' data-side='lip' style={{ width: side.width * 2 }} className='pd-plate absolute inset-y-0 left-0 rounded-l-[20px] !border-r-0' />
      {/* An open save or note covers the list; the list stays as it was underneath, so going back lands in the same place. */}
      {/* Under a save, a note or Settings the page waits, skipped by the browser: not seen, not reachable, and ready as it was.
          Not `inert` or `visibility`: both are passed down, so every element in every card was worked out again, twice per save opened. */}
      <div data-away={paged || undefined} style={paged ? { contentVisibility: 'hidden' } : undefined} className={`pd-page absolute inset-0 flex flex-col overflow-hidden rounded-[20px] ${paged ? 'opacity-0 pointer-events-none' : ''}`}>
      <header className={`drag flex h-14 flex-none items-center gap-3 ${MAC ? 'pr-6' : 'pr-[136px]'}`}>
        <Crumbs {...crumbs} />
        <InputGroup className='no-drag h-9 w-[420px] min-w-[120px] shrink-[99] has-[[data-pd=search]:focus-visible]:border-ring has-[[data-pd=search]:focus-visible]:ring-3 has-[[data-pd=search]:focus-visible]:ring-ring/50'>
          <InputGroupAddon><SearchIcon /></InputGroupAddon>
          <button type='button' ref={searchRef} onClick={() => setSearchOpen(true)} data-pd='search' aria-label={`Search saves: ${q || searchHint}`}
            className={`h-full min-w-0 flex-1 truncate px-1.5 text-left text-sm outline-none ${q ? 'text-foreground' : 'text-muted-foreground'}`}>{q || searchHint}</button>
          <InputGroupAddon align='inline-end'>
            {q ? <InputGroupButton size='icon-xs' aria-label='Clear search' onClick={() => setQ('')}><CloseIcon /></InputGroupButton> : kmap.search ? <Kbd>{said(kmap.search)}</Kbd> : null}
          </InputGroupAddon>
        </InputGroup>
      </header>
      <main ref={list} onDragOver={(e) => { if (!dragId || !canOrder) return; const g = gapAt(e, dragIds); if (g || (e.target as Element).closest('article')) { e.preventDefault(); e.dataTransfer.dropEffect = 'move'; } if (g?.id !== gap?.id || g?.after !== gap?.after || g?.y !== gap?.y) setGap(g); }}
        onDrop={(e) => { if (!dragId || !canOrder) return; e.preventDefault(); e.stopPropagation(); const g = gap, ids = dragIds; setDragId(null); setGap(null); if (g) reorder(ids, g.after ? afterIt(g.id, ids) : place.has(g.id) ? g.id : null); }} onScroll={(e) => { nav.current.cur.top = e.currentTarget.scrollTop; }} className='pd-thin flex min-h-0 w-full flex-1 flex-col gap-4 overflow-y-auto overflow-x-hidden pb-10 pr-3.5 pt-5 [scrollbar-gutter:stable] [&>*]:shrink-0'>
        <AnimatePresence initial={false}>
          {update && update.version && (update.phase === 'available' || update.phase === 'ready') && updateLater !== `${update.phase} ${update.version}` && !settingsAt && (
            <UpdateBanner key='update' u={update} onSee={() => showSettings('updates')} onRestart={() => api.restartToUpdate()} onLater={() => setUpdateLater(`${update.phase} ${update.version}`)} />
          )}
          {offline && <OfflineBanner key='offline' onClose={() => setOffline(false)} />}
        </AnimatePresence>
        {missing ? (
          <LibraryMissing path={missing} onResolved={() => { setMissing(null); api.getLibrary().then((l) => { have.current = l; setLib(takeLibrary(l)); }); }} />
        ) : view === 'trash' ? (
          <TrashView items={trash} colls={lib.goneCollections} days={trashDays} onDays={(d) => { setTrashDays(d); api.setSetting('trashDays', d).catch(() => {}); }} showToast={showToast} />
        ) : view === 'collections' ? (
          <CollectionsPage lib={lib} all={all} colls={colls} onOpen={openColl} />
        ) : (
          <>
            {inColl && <CollectionCover name={inColl} all={all} />}
            <div className='flex min-h-9 items-center gap-2'>
              <div data-fold='move' className='mr-auto flex min-w-0 items-baseline gap-3'>
                {titling && ownColl ? <h1 className='m-0'><RenameField name={ownColl} className='h-9 w-72 max-w-full rounded-xl px-2 text-xl font-semibold tracking-tight' showToast={showToast} onDone={() => setTitling(false)} /></h1>
                  : <h1 title={ownColl ? tip('Double-click to rename', 'rename') : undefined} onDoubleClick={() => { if (ownColl) setTitling(true); }} className='m-0 truncate text-xl font-semibold tracking-tight'>{heading}</h1>}
                {!firstRun && (
                  <span className='flex-none text-sm text-muted-foreground'>
                    <Roll n={visible.length} /> {chips.length ? `of ${here} ${onNotes ? 'notes' : 'saves'} match` : `${onNotes ? 'note' : 'save'}${visible.length === 1 ? '' : 's'}`}
                  </span>
                )}
              </div>
              {inColl && <CollectionSwitches name={inColl} all={all} showToast={showToast} />}
              {inColl && lib.collections.includes(inColl) && <CollectionTools name={inColl} lib={lib} colls={colls} />}
              {!firstRun && !onBoards && (
                <>
                  <Button variant={filtersOpen ? 'default' : 'outline'} size={extraCount ? 'lg' : 'icon-lg'} onClick={() => { setFiltersOpen(!filtersOpen); setSortOpen(false); }} aria-label={extraCount ? `Filters, ${extraCount} on` : 'Filters'} title='Filters' aria-expanded={filtersOpen} className={`rounded-full ${extraCount ? 'pr-2.5' : ''}`}>
                    <FiltersIcon data-icon={extraCount ? 'inline-start' : undefined} />
                    {extraCount > 0 && <ButtonCount n={extraCount} on={filtersOpen} />}
                  </Button>
                  {box && <Button variant={choosing ? 'default' : 'outline'} size='lg' className='rounded-full' aria-pressed={choosing} disabled={!visible.length && !choosing} title='Pick several, then copy, label or pin them together' onClick={() => { setChoosing(!choosing); setSelected([]); }}>{choosing ? 'Done' : 'Select'}</Button>}
                  {!box && <DropdownMenu open={sortOpen} onOpenChange={(o) => { setSortOpen(o); if (o) setFiltersOpen(false); }}>
                    <DropdownMenuTrigger render={<Button variant='outline' size='lg' className='rounded-full' />}>
                      {{ own: 'Your order', recent: 'Recent', oldest: 'Oldest', az: 'Title', colour: 'Colour' }[onNotes && order === 'colour' ? 'recent' : order]}
                      <ChevronDownIcon data-icon='inline-end' className={`text-muted-foreground transition-transform ${sortOpen ? 'rotate-180' : ''}`} />
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align='end' className='w-56'>
                      <DropdownMenuGroup>
                        <DropdownMenuLabel>Sort by</DropdownMenuLabel>
                        <DropdownMenuRadioGroup value={onNotes && order === 'colour' ? 'recent' : order} onValueChange={(v) => { if (ownColl) setInSort(v as CollSort); else setSort(v as Sort); }}>
                          {([...(ownColl ? [['own', 'Your order', 'drag to change']] : []), ['recent', 'Recent', 'newest first'], ['oldest', 'Oldest', 'first saved'], ['az', 'Title', 'A–Z'], ['colour', 'Colour', 'grouped']] as [CollSort, string, string][]).filter(([k]) => k !== 'colour' || !onNotes).map(([k, label, hint]) => (
                            <DropdownMenuRadioItem key={k} value={k}>
                              <span className='flex-1'>{label}</span><span className='text-xs text-muted-foreground'>{hint}</span>
                            </DropdownMenuRadioItem>
                          ))}
                        </DropdownMenuRadioGroup>
                      </DropdownMenuGroup>
                    </DropdownMenuContent>
                  </DropdownMenu>}
                </>
              )}
            </div>
            {inColl && <CollectionLine name={inColl} />}
            {inColl && !firstRun && <CollectionParts name={inColl} part={f.part || 'saves'} onPart={(p) => { setF({ ...f, part: p === 'saves' ? undefined : p }); setFiltersOpen(false); setSelected([]); }} n={{ saves: countColl(inColl), boards: boards?.length || 0, notes: all.filter((i) => i.kind === 'note' && memberOf(i, inColl)).length }}
              hasInside={insideOf(inColl).length > 0} deep={showsInside(inColl)} onDeep={(on) => { api.setSetting('showSmaller', on).catch((e) => showToast({ kind: 'bad', text: 'Couldn’t change that', sub: errText(e) })); }} />}
            {box && !firstRun && <BoxBar box={box} f={f} setF={setF} shelf={shelf} lib={lib} all={all} pinned={all.filter((i) => favs.has(i.id)).length} />}

            {!firstRun && (
              <>
                <AnimatePresence initial={false}>
                {chips.length > 0 && (
                  <motion.div key='chips' exit={{ height: 0, marginTop: -16, opacity: 0, transition: { duration: 0.24, ease: [0.4, 0, 0.2, 1] } }}>
                    <div data-fold='move' className='flex flex-wrap items-center gap-1.5'>
                      <Tags>
                        {chips.map((c) => (
                          <RemovableTag key={c.label + (c.kind || '')} gap={6} label={`Remove filter ${c.kind ? `${c.kind} ` : ''}${c.label}`} onRemove={c.clear}>
                            {c.hex && <span className='mr-0.5 size-3 flex-none rounded-full ring-1 ring-foreground/20' style={{ background: c.hex }} />}
                            {c.kind && <span className='pd-tag-text flex-none text-muted-foreground'>{c.kind}</span>}<span className='pd-tag-text'>{c.label}</span>
                          </RemovableTag>
                        ))}
                      </Tags>
                      <Button variant='ghost' size='xs' className='rounded-full' onClick={clearFilters}><span className='pd-tag-text'>Clear all</span></Button>
                    </div>
                  </motion.div>
                )}
                </AnimatePresence>

                <AnimatePresence initial={false}>
                {filtersOpen && (
                  <FiltersPanel key='filters' group={fGroup} setGroup={setFGroup} f={f} setF={setF} lib={lib} all={all} matches={matches}
                    summary={extraCount ? `${extraCount} ${extraCount === 1 ? 'filter' : 'filters'} on` : inTag || f.coll || f.note ? `Showing ${inTag || (f.coll && labelOf(f.coll)) || NOTE_KINDS.find(([k]) => k === f.note)?.[1]}` : 'No filters on'} onClear={extraCount ? clearFilters : clearAll} onDone={() => setFiltersOpen(false)} />
                )}
                </AnimatePresence>
              </>
            )}

            {onBoards ? boards && <BoardsTab collection={inColl!} boards={boards} saves={here} onOpen={setBoardAt} toast={showToast} /> : <>
            {inColl && !f.part && <SubCollections name={inColl} lib={lib} all={all} colls={colls} onOpen={openColl} />}

            {(visible.length > 0 || saving > 0 || newLead) && (
              <Masonry cols={side.cols} left={side.left} openLeft={side.narrow ? 0 : STRIP_W + side.width}
                lead={[...(newLead ? [{ h: 150, node: (
                  <button key='new' type='button' data-grid-cell onClick={() => setNoteNew(true)} className='flex size-full flex-col items-center justify-center gap-1 rounded-2xl border border-dashed border-foreground/20 text-sm outline-none transition-colors hover:border-foreground/35 hover:bg-foreground/[.04] focus-visible:ring-3 focus-visible:ring-ring/50'>
                    <span className='mb-1.5 flex size-10 items-center justify-center rounded-full bg-foreground/10'><AddIcon className='size-4' /></span>
                    <span className='font-medium'>New note</span><span className='text-muted-foreground'>or press N</span>
                  </button>
                ) }] : []), ...Array.from({ length: saving }).map((_, k) => ({ h: LEAD_H, node: (
                  <article key={`s${k}`} className='pd-card pd-heat-ring overflow-hidden rounded-2xl bg-card' style={{ height: LEAD_H }}>
                    <Skeleton className='h-[180px] rounded-none' />
                    <div className='flex flex-col gap-1.5 px-3 pb-3 pt-2.5'>
                      <span className='flex items-center gap-1.5 text-xs text-highlight'><HeatSpinner size={12} /><Shimmer>Pandora is fetching it…</Shimmer></span>
                      <div className='flex gap-1.5'><Skeleton className='h-4 w-[42px]' /><Skeleton className='h-4 w-16' /></div>
                    </div>
                  </article>
                ) }))]}
                items={tiles}
                render={(it, k, w) => it.batch ? (
                  <BatchCard key={it.id} its={it.batch} index={k} star={it.batch.every((i) => favs.has(i.id))} selected={it.batch.every((i) => selected.includes(i.id))} selecting={choosing || selected.length > 0}
                    onOpen={(e) => { if (e.ctrlKey || e.metaKey || e.shiftKey || choosing || selected.length) toggleBatch(it.batch!); else openBatch(it.id); }} onMenu={(e) => cardOn.menu(it, e)} onCopy={() => copySaves(it.batch!.map((i) => i.id))} onPin={(to) => pinBatch(it.id, it.batch!, to)} />
                ) : (
                  <Card key={it.id} it={it} index={k} width={it.kind === 'note' ? w : 0} fresh={fresh.includes(it.id)} dragging={dragId === it.id}
                    collections={lib.collections} selected={selected.includes(it.id)} selecting={choosing || selected.length > 0} star={box === 'shelf' ? favs.has(it.id) : undefined} on={cardOn} />
                )}
              />
            )}

            {firstRun && <FirstRun keys={keyInfo} />}

            {emptyColl && !(infoOf(f.coll!).project && insideOf(f.coll!).length) && (
              <Empty data-fold='mid' className='pd-rise border border-border py-20'>
                <EmptyHeader>
                  <EmptyMedia><CollTile name={f.coll!} className='size-12 [&>span]:size-7' /></EmptyMedia>
                  <EmptyTitle>Nothing here yet</EmptyTitle>
                  <EmptyDescription>{examplesIn(f.coll!) && <span className='mb-1 block text-foreground/80'>{examplesIn(f.coll!)}</span>}{ownColl ? 'Drag saves in, or press Collect here.' : f.coll === UNSORTED ? 'Saves that are in no collection show up here.' : 'A save shows up here as soon as it fits the rule.'}</EmptyDescription>
                </EmptyHeader>
                <EmptyContent><Button variant='outline' size='lg' onClick={clearAll}>Browse all saves</Button></EmptyContent>
              </Empty>
            )}

            {emptyBox && (
              <Empty data-fold='mid' className='pd-rise border border-border py-20'>
                <EmptyHeader>
                  <EmptyMedia variant='icon' className='rounded-full'>{f.fav ? <StarIcon /> : box === 'shelf' ? <ShelfIcon /> : <BubbleIcon />}</EmptyMedia>
                  <EmptyTitle>{f.fav ? 'Nothing pinned yet' : `Nothing from ${BROWSE_NAME[box!]} ${f.days === 1 ? 'in the last 24 hours' : f.days ? 'in the last 7 days' : 'yet'}`}</EmptyTitle>
                  <EmptyDescription>{f.fav ? 'Right-click a save here and choose Pin on the Shelf. It stays there until you unpin it.' : box === 'shelf' ? 'What you save with the Shelf shows up here.' : 'What you save with Bubble shows up here.'}</EmptyDescription>
                </EmptyHeader>
                {!f.fav && f.days > 0 && all.some((i) => i.via?.[box!]) && <EmptyContent><Button variant='outline' size='lg' onClick={() => setF({ ...f, days: 0 })}>Show all</Button></EmptyContent>}
              </Empty>
            )}

            {noMatch && (
              <Empty data-fold='mid' className='pd-rise border border-border py-20'>
                <EmptyHeader>
                  <EmptyMedia><NoMatch /></EmptyMedia>
                  <EmptyTitle>Nothing matches these filters</EmptyTitle>
                  <EmptyDescription>Try removing one of them, or clear everything to see all {all.length} saves.</EmptyDescription>
                </EmptyHeader>
                <EmptyContent><Button size='lg' onClick={clearAll}>Clear filters</Button></EmptyContent>
              </Empty>
            )}
            </>}
          </>
        )}
      </main>
      </div>
      {boardNow && (() => { const away = !!openItem || noteNew || !!settingsAt; return (
        <div key={`board ${boardAt}`} data-away={away || undefined} className={`pd-page pd-section-in absolute inset-0 flex flex-col overflow-hidden rounded-[20px] ${away ? 'pointer-events-none opacity-0' : ''}`}>
          <React.Suspense fallback={null}>
            <Board id={boardAt!} asleep={away} toast={showToast} onOpen={setOpenId} onGone={() => setBoardAt(null)} onCollection={() => { setBoardAt(null); goPage('collections'); }}
              headClass={`drag flex h-14 flex-none items-center gap-3 pl-[calc(24px+var(--pd-bleed))] ${MAC ? 'pr-6' : 'pr-[136px]'}`}
              crumbs={(name) => <Crumbs icon={<FolderIcon />} page={f.coll ? labelOf(f.coll) : 'Collections'} onPage={() => setBoardAt(null)} here={name} />} />
          </React.Suspense>
        </div>); })()}
      {settingsAt ? (
        <div key='settings' className='pd-page pd-section-in absolute inset-0 flex flex-col overflow-hidden rounded-[20px]'>
          <header className={`drag flex h-14 flex-none items-center gap-3 ${MAC ? 'pr-6' : 'pr-[136px]'}`}>
            <Crumbs icon={<SettingsIcon />} page='Settings' onPage={() => { setSpot(null); setSettingsAt('widget'); }} here={SETTINGS_PAGES.find((p) => p.id === settingsAt)!.name} />
          </header>
          <SettingsView page={settingsAt} spot={spot} onPage={(p) => { setSpot(null); setSettingsAt(p); }} showToast={showToast} onTour={() => { setSettingsAt(null); setView('gallery'); side.setOpen(true, true); setTourStep(0); }} onChanged={(st) => { setTrashDays(st.trashDays || 30); setDragAdds(st.dragAdds); setKeyInfo(st); }} />
        </div>
      ) : paged && !(boardNow && !openItem && !noteNew) && (
        <div key={openItem?.id && openItem.kind === 'note' ? openItem.id : noteNew ? 'new' : 'save'} className='pd-page pd-section-in absolute inset-0 flex flex-col overflow-hidden rounded-[20px]'>
          {openItem && openItem.kind !== 'note' ? (
            <SavePage it={openItem} lib={lib} all={all} from={viaNote.current?.save === openItem.id ? shown(saveOf(viaNote.current.note)!, saveOf(viaNote.current.note)!.title) : heading === 'All saves' ? 'Gallery' : view === 'collections' ? 'Collections' : view === 'trash' ? 'Trash' : heading}
              pos={openIdx >= 0 ? `${openIdx + 1} of ${visible.length}` : ''}
              onBack={closePage} onStep={(d) => { if (openIdx >= 0) setOpenId(visible[(openIdx + d + visible.length) % visible.length].id); }}
              onOpen={setOpenId} onDelete={() => deleteItem(openItem)} onCopy={() => copyOne(openItem.id)} showToast={showToast} />
          ) : (
            <NotePage it={openItem} into={intoColl} lib={lib} all={all} from={onNotes || noteNew ? 'Notes' : heading === 'All saves' ? 'Gallery' : heading}
              onBack={closePage} onDelete={(it) => { deleteItem(it); setNoteNew(false); }} onCreated={markFresh} showToast={showToast} />
          )}
        </div>
      )}
      </div>
      {/* After the header: Windows adds up drag areas in page order, so a drag area that comes later covers these buttons. */}
      <WindowControls />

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
        const label = wrong ? KEEPS
          : fileOver.folder ? 'Drop the folder to save what is in it'
          : fileOver.images > 1 ? `Drop ${fileOver.images} files${fileOver.others ? ` · ${fileOver.others} other ${fileOver.others === 1 ? 'file' : 'files'} skipped` : ''}`
          : 'Drop it in the box';
        return (
          <div className={`pd-fade-in pointer-events-none fixed inset-3 z-[70] flex items-center justify-center rounded-3xl border-2 border-dashed ${wrong ? 'border-destructive/60 bg-destructive/5' : 'pd-heat-field border-[color:var(--heat-2)] bg-background/40'}`}>
            <div className={`flex items-center gap-3 rounded-full bg-popover px-5 py-3 font-heading text-base font-semibold shadow-lg border ${wrong ? 'pd-shake border-destructive/45' : 'border-foreground/10'}`}>
              <span className={`flex size-8 items-center justify-center rounded-full ${wrong ? 'bg-destructive/15' : 'pd-heat'}`}>{wrong ? <HeatCross size={16} /> : <UploadIcon className='size-4' />}</span>
              {label}{!wrong && intoColl ? ` into ${labelOf(intoColl)}` : ''}
              {fileOver.images > 1 && !wrong && <span className='pd-stack ml-1 flex' aria-hidden>{Array.from({ length: Math.min(fileOver.images, 4) }).map((_, k) => <span key={k} className='-ml-3 size-7 rounded-lg bg-muted ring-2 ring-popover first:ml-0' style={{ '--k': k } as React.CSSProperties} />)}</span>}
            </div>
            {!wrong && <span className='absolute bottom-6 text-sm text-muted-foreground'>Drop onto a collection in the sidebar to save straight into it</span>}
          </div>
        );
      })()}

      <AnimatePresence>
        {ctx && (() => { const its = batchOf(ctx.id), on = !!its?.every((i) => favs.has(i.id)); return its ? (
          <CardMenu key={ctx.id + ctx.x} it={its[0]} many={its} x={ctx.x} y={ctx.y} collections={lib.collections} onClose={() => setCtx(null)}
            onOpen={() => openBatch(ctx.id)} onCopy={() => copySaves(its.map((i) => i.id))} onToggleColl={(n, to) => moves.tick(its.map((i) => i.id), n, to)} onDownload={() => {}}
            onTags={() => askTags(its.map((i) => i.id), new DOMRect(ctx.x, ctx.y, 0, 0))} onSelect={() => toggleBatch(its)} onPin={() => {}} shelf={{ on, pin: () => pinBatch(ctx.id, its, !on) }} onDelete={() => deleteMany(its.map((i) => i.id))} />
        ) : null; })()}
        {ctx && !batchOf(ctx.id) && (() => { const it = all.find((i) => i.id === ctx.id); return it ? (
          <CardMenu key={ctx.id + ctx.x} it={it} x={ctx.x} y={ctx.y} collections={lib.collections} onClose={() => setCtx(null)}
            onOpen={() => setOpenId(it.id)} onCopy={() => copyOne(it.id)} onToggleColl={(n, on) => moves.tick([it.id], n, on)} from={ownColl ? labelOf(ownColl) : undefined} onTakeOut={() => { if (ownColl) void moves.takeOut([it.id], ownColl); }}
            onDownload={async () => { if (await api.downloadItem(it.id)) showToast({ kind: 'ok', text: 'Downloaded', ms: 2200, icon: 'download' }); }}
            onTags={() => askTags([it.id], new DOMRect(ctx.x, ctx.y, 0, 0))} onSelect={() => toggleSel(it.id, false)} onPin={() => pinSaves([it], !it.pinned, showToast)} shelf={box === 'shelf' ? { on: favs.has(it.id), pin: () => pinOnShelf([it.id], !favs.has(it.id)), off: it.via?.shelf ? () => offShelf(it) : undefined } : undefined} onDelete={() => deleteItem(it)} />
        ) : null; })()}
      </AnimatePresence>

      <AnimatePresence>
        {selected.length > 0 && !paged && (
          <SelectionBar key='sel' count={selected.length} total={visible.length} collections={lib.collections}
            allMasked={selected.every((id) => all.find((i) => i.id === id)?.masked)}
            onMask={async () => {
              if (selected.every((id) => all.find((i) => i.id === id)?.masked)) { askUnmask(selected); return; }
              for (const id of selected) await api.updateItem(id, { masked: true });
              showToast({ kind: 'ok', icon: 'lock', text: `Masked ${selected.length} ${selected.length === 1 ? 'save' : 'saves'}`, sub: 'They stay hidden until you choose Show', ms: 2600 });
            }}
            onShelf={box === 'shelf'}
            onTag={(at) => askTags(selected, at, 'top')}
            allPinned={selected.every((id) => (box === 'shelf' ? favs.has(id) : all.find((i) => i.id === id)?.pinned))}
            onPin={() => { if (box === 'shelf') { pinOnShelf(selected, !selected.every((id) => favs.has(id))); setSelected([]); return; } const its = selected.map((id) => all.find((i) => i.id === id)).filter((i): i is Item => !!i); pinSaves(its, its.some((i) => !i.pinned), showToast); setSelected([]); }}
            onAll={() => setSelected(visible.map((i) => i.id))} onClear={() => { setSelected([]); setChoosing(false); }}
            from={ownColl} onMove={(c) => { void moves.put(selected, c, ownColl); setSelected([]); }}
            onCopy={() => copySaves(selected)}
            onDownload={async () => { const n = await api.downloadItems(selected); if (n) showToast({ kind: 'ok', text: `Downloaded ${n} ${n === 1 ? 'file' : 'files'}`, ms: 3000, icon: 'download' }); }}
            onDelete={() => deleteMany(selected)} />
        )}
      </AnimatePresence>

      {miniItem && <MiniPlayer key={miniItem.id} it={miniItem} onOpen={() => { setSettingsAt(null); setSearchOpen(false); setOpenId(miniItem.id); }} onClose={() => { setMini(null); if (miniItem.media === 'video') dropFilm(); else stopSound(); }} />}
      {asking && !paged && (() => { const it = all.find((i) => i.id === asking.id); return it ? <MaskAskByCard key={it.id} it={it} ask={asking.ask} onGone={() => setAsking(null)} /> : null; })()}
      {folderAsk && <FolderAsk name={folderAsk.name} count={folderAsk.files.length} into={((c) => c && labelOf(c))(folderAsk.into && folderAsk.into !== UNSORTED ? folderAsk.into : intoColl)}
        onNo={() => setFolderAsk(null)} onYes={() => { const a = folderAsk; setFolderAsk(null); saveFiles(a.files, a.into); }} />}
      {/* right-click on a collection in the sidebar */}
      <DropdownMenu open={!!rowMenu?.open} onOpenChange={(o) => { if (!o) setRowMenu((m) => m && { ...m, open: false }); }}>
        <DropdownMenuContent className='w-56' anchor={rowMenu ? { getBoundingClientRect: () => new DOMRect(rowMenu.x, rowMenu.y, 0, 0) } : undefined}>{rowMenu && lib.collections.includes(rowMenu.name) && colls.menu(rowMenu.name)}</DropdownMenuContent>
      </DropdownMenu>
      {colls.dialogs}
      {moves.dialog}
      <GapLine gap={dragId ? gap : null} />
      <CollectionPicker open={!!mover} onOpenChange={(o) => { if (!o) { const id = mover?.ids[0]; setMover(null); requestAnimationFrame(() => { if (!document.activeElement || document.activeElement === document.body) document.querySelector<HTMLElement>(`[data-save="${id}"]`)?.focus({ preventScroll: true }); }); } }} spot={mover?.at} applied={moved.on} mixed={moved.some} collections={lib.collections} count={countColl}
        label={mover?.from ? 'Move to' : 'Add to'} hint={mover?.from ? moveHint() : undefined}
        onToggle={(n, on, stay) => { if (!mover) return; if (stay || !on) moves.tick(mover.ids, n, on); else { void moves.put(mover.ids, n, mover.from); setSelected([]); } }}
        onCreate={async (n, up) => { if (!mover) return; const { ids, from } = mover, c = await api.addCollection(n, true, up); void moves.put(ids, c, from); setSelected([]); }} />
      <CustomizeSidebar open={customOpen} onOpenChange={setCustomOpen} scope={onNotes ? 'notes' : 'gallery'} groups={[{ title: onNotes ? 'Notes' : 'Library', items: libRows }, { title: 'Sections', items: secRows }]} prefs={sidePrefs.prefs} onSave={sidePrefs.save} />
      <TagAsk lib={lib} all={all} showToast={showToast} onOpen={(on) => { if (!on && drop) { window.clearTimeout(dropTimer.current); dropTimer.current = window.setTimeout(clearDrop, 2400); } }} />
      <UnmaskAsk showToast={showToast} />
      <RevealAsk />
      <ShortcutsSheet open={keysOpen} onOpenChange={setKeysOpen} helper={keyInfo.helper} onChange={() => { setKeysOpen(false); showSettings('shortcuts'); }} />
      {tourStep !== null && !missing && <Tour step={tourStep} keys={keyInfo} onStep={setTourStep} onDone={endTour} />}

      {fly && (
        <motion.div key={fly.key} aria-hidden className='pointer-events-none fixed z-[90] overflow-hidden bg-card shadow-xl border border-foreground/10'
          initial={{ left: fly.from.left, top: fly.from.top, width: fly.from.width, height: fly.from.height, borderRadius: 18, opacity: 1 }}
          animate={{ left: fly.to.left + 8, top: fly.to.top + 8, width: 16, height: 16, borderRadius: 6, opacity: 0.4 }}
          transition={{ duration: 0.45, ease: [0.5, 0, 0.2, 1] }}
          onAnimationComplete={() => { const n = fly.name; setFly(null); setLanded(n); window.setTimeout(() => setLanded(null), 600); }}>
          {fly.src ? <img src={fly.src} alt='' className='size-full object-cover' /> : <span className='block size-full bg-primary/20' />}
        </motion.div>
      )}

      <ol aria-label='Notifications' className={`pointer-events-none fixed inset-x-0 bottom-7 z-[80] mx-auto my-0 flex w-max max-w-[calc(100%-136px)] list-none flex-col items-center gap-2 p-0 transition-transform duration-300 ease-out ${selected.length || (openItem && openItem.kind !== 'note') ? '-translate-y-16' : ''}`}>
        <AnimatePresence initial={false}>
          {toasts.map((t, k) => <ToastView key={t.id} t={t} depth={toasts.length - 1 - k} onClose={() => dismiss(t.id)} />)}
        </AnimatePresence>
        <AnimatePresence>
          {drop && (
            <DropSave key={drop.key} asLi run={drop}
              onCancel={() => { cancelUpload.current = true; }}
              onUndo={() => { const ids = dropIds.current; clearDrop(); undoSave(ids); }}
              onChange={(at) => { window.clearTimeout(dropTimer.current); dropTimer.current = window.setTimeout(clearDrop, 2400); askMove(dropIds.current, at, all.find((i) => i.id === dropIds.current[0])?.collections[0] || null); }}
              onTag={(at) => { window.clearTimeout(dropTimer.current); askTags(dropIds.current, at, 'top'); }}
              onView={drop.done === 1 ? () => { const id = dropIds.current[0]; clearDrop(); if (id) setOpenId(id); } : undefined} />
          )}
        </AnimatePresence>
      </ol>
    </div>
    {/* First-run setup sits above everything; the app behind it is inert until it closes. */}
    {setup && <Setup backend={setupBackend} onDone={() => { setSetup(false); setView('gallery'); api.getSettings().then(setKeyInfo).catch(() => {}); }} />}
    </>
  );
}

// ---------------- small pieces ----------------
/** The search in a sidebar section's header, and the field it opens. It narrows only the list under it. */
function FindButton({ what, on, onClick }: { what: string; on: boolean; onClick: () => void }) {
  return <Button variant='ghost' size='icon-xs' className='[&_svg]:size-3.5' data-find={what} aria-label={`Filter ${what}`} title={`Filter ${what}`} aria-expanded={on} onClick={onClick}><SearchIcon /></Button>;
}
function FindField({ what, value, none, set }: { what: string; value: string; none: boolean; set: (v: string | null) => void }) {
  return (
    <>
      <InputGroup className='pd-section-in mb-1 h-8'>
        <InputGroupAddon><SearchIcon className='size-3.5' /></InputGroupAddon>
        <InputGroupInput autoFocus value={value} aria-label={`Filter ${what}`} placeholder={`Filter ${what}`} onChange={(e) => set(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); set(null); document.querySelector<HTMLElement>(`[data-find=${what}]`)?.focus(); } }} />
      </InputGroup>
      <span role='status' className={none ? 'px-2 py-1 text-xs text-muted-foreground [overflow-wrap:anywhere]' : 'sr-only'}>{none ? `No ${what} match “${value.trim()}”` : ''}</span>
    </>
  );
}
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

function SideRow({ on, label, count, icon, onClick, toggle = false }: { on: boolean; label: string; count?: number; icon?: React.ReactNode; onClick: () => void; toggle?: boolean }) {
  // Places (Everything, Trash, a collection) say which one is open; filters (a source) say if they're on.
  return (
    <button type='button' aria-current={!toggle && on ? 'page' : undefined} aria-pressed={toggle ? on : undefined} onClick={onClick}
      className={`flex h-8 items-center gap-2.5 rounded-xl px-2 text-sm outline-none transition-colors focus-visible:ring-3 focus-visible:ring-ring/50 ${on ? 'bg-sidebar-accent font-medium' : 'text-sidebar-foreground/80 hover:bg-sidebar-accent/60 hover:text-sidebar-foreground'}`}>
      {icon}<span className='flex-1 truncate text-left'>{label}</span><Tally n={count} />
    </button>
  );
}

// A save is just its picture. Hovering (or tabbing onto) it shows the
// actions on top: collection top-left, Copy top-right,
// where it came from bottom-left, download bottom-right.
const genericTitle = (t?: string | null) => !t || /^(screenshot|image|untitled|pasted)\b/i.test(t.trim());

interface CardActions {
  open: (it: Item, e: React.MouseEvent) => void; menu: (it: Item, e: React.MouseEvent) => void; copy: (it: Item) => void; pin: (it: Item, to: boolean) => void;
  toggleColl: (it: Item, name: string, on: boolean) => void; count: (name: string) => number;
  dragStart: (it: Item, e: React.DragEvent) => void; dragEnd: () => void;
}
const Card = React.memo(function Card({ it, index, width, fresh, dragging, collections, selected = false, selecting = false, star, on }: {
  it: Item; index: number; width: number; fresh: boolean; dragging: boolean; collections: string[]; selected?: boolean; selecting?: boolean; /** on the Shelf's page: pinned there or not */ star?: boolean; on: CardActions;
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
  if (it.media === 'sound') return <SoundCard {...{ it, index, width, fresh, dragging, collections, selected, selecting, star, on }} />;
  if (it.kind === 'note') return <NoteCard {...{ it, index, width, fresh, dragging, collections, selected, selecting, star, on }} />;
  return (
    <article draggable onDragStart={(e) => on.dragStart(it, e)} onDragEnd={on.dragEnd} onContextMenu={(e) => on.menu(it, e)}
      style={{ '--d': `${Math.min(index, 12) * 10}ms` } as React.CSSProperties}
      className={`pd-card pd-card-img block size-full min-w-0 ${fresh ? 'pd-card-new' : ''} group relative overflow-hidden rounded-2xl bg-card border transition-[box-shadow] ${selected ? 'border-transparent pd-picked' : fresh ? 'border-transparent pd-heat-ring' : 'border-foreground/10'} ${dragging ? 'opacity-35' : ''}`}>
      <button type='button' data-grid-cell data-save={it.id} onClick={onOpen} aria-pressed={selecting ? selected : undefined} aria-label={`${selecting ? 'Select' : 'Open'} ${title || 'save'}${thumbSrc(it) ? '' : `, ${it.site || 'Link'}`}${it.masked ? `, ${it.isVideo ? 'Masked video' : 'Masked'}` : ''}`} title={named ? title : undefined}
        className={`absolute inset-0 block size-full outline-none focus-visible:ring-3 focus-visible:ring-inset focus-visible:ring-ring/50 ${selecting ? 'cursor-pointer' : 'cursor-zoom-in'}`}>
        <motion.div transition={spring} animate={{ scale: selected ? 0.92 : 1, borderRadius: selected ? 12 : 0 }} className={`size-full overflow-hidden ${wide ? 'bg-muted/40' : ''}`}><Thumb it={it} fit={wide ? 'contain' : 'cover'} /></motion.div>
      </button>
      {it.isVideo && !it.masked && !it.cant && !selecting && (
        /* The Play button does what it says: a video file plays in the viewer, a video that lives on a site opens that site. */
        <button type='button' aria-label={`Play ${title || 'video'}`} title={link && !it.video ? 'Play on the site' : 'Play'}
          onClick={(e) => { e.stopPropagation(); if (link && !it.video) api.openExternal(link); else onOpen(e); }}
          className='absolute left-1/2 top-1/2 z-[1] flex size-12 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-background/92 text-foreground outline-none ring-1 ring-foreground/15 transition-[transform,background-color] hover:scale-105 hover:bg-background/92 focus-visible:ring-3 focus-visible:ring-ring/50'>
          <PlayIcon className='ml-0.5 size-5' />
        </button>
      )}
      {!it.masked && !selecting && <Length it={it} className={`absolute left-2.5 top-2.5 transition-opacity ${menu ? 'opacity-0' : 'group-hover:opacity-0 group-focus-within:opacity-0'}`} />}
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
      {(fresh || it.unseen) && <Badge className={`pd-badge pointer-events-none absolute right-2.5 top-2.5 transition-opacity ${menu ? 'opacity-0' : 'group-hover:opacity-0'}`}>{fresh ? 'New' : 'From AI'}</Badge>}
      {(star ?? it.pinned) && !selecting && <span className={`pointer-events-none absolute bottom-2.5 right-2.5 flex size-7 items-center justify-center rounded-full bg-background/92 transition-opacity ${menu ? 'opacity-0' : 'group-hover:opacity-0 group-focus-within:opacity-0'}`}>{star ? <StarMark /> : <PinMark />}</span>}
      {/* scrim so white controls read on any image */}
      <div aria-hidden className={`pointer-events-none absolute inset-0 bg-gradient-to-b from-black/55 via-black/10 to-black/60 transition-opacity duration-200 ${show}`} />

      <div className={`pointer-events-none absolute inset-x-2.5 top-2.5 flex items-start justify-between gap-2 transition-[opacity,translate] duration-200 ${show} ${menu ? '' : '-translate-y-1 group-hover:translate-y-0 group-focus-within:translate-y-0'}`}>
        <CollectionPicker open={menu} onOpenChange={setMenu} applied={it.collections} collections={collections}
          count={on.count} onToggle={onToggleColl}
          onCreate={async (name, up) => { const n = await api.addCollection(name, true, up); onToggleColl(n, true); }}
          trigger={<Button variant='ghost' {...(it.collections.some((c) => c !== UNSORTED) ? collTip(it.collections, true) : { title: 'Add collection' })} className={`pointer-events-auto min-w-0 max-w-[60%] shrink justify-start gap-1.5 ${chip}`}>
            <CollFace short names={it.collections} none={<span className='truncate'>{UNSORTED}</span>} />
            <ChevronDownIcon className='size-3.5 flex-none opacity-70' />
          </Button>} />
        <Button className='pointer-events-auto h-9 rounded-full px-3.5 font-semibold' onClick={() => on.copy(it)}>Copy</Button>
      </div>

      <div className={`pointer-events-none absolute inset-x-2.5 bottom-2.5 flex items-end justify-between gap-2 transition-[opacity,translate] duration-200 ${show} ${menu ? '' : 'translate-y-1 group-hover:translate-y-0 group-focus-within:translate-y-0'}`}>
        {link ? (
          <Button variant='ghost' className={`pointer-events-auto min-w-0 shrink justify-start gap-1.5 ${chip}`} onClick={() => api.openExternal(link)} title={link}>
            <ArrowUpRightIcon className='size-3.5 flex-none' /><span className='truncate'>{host || 'Visit site'}</span>
          </Button>
        ) : named ? (
          <span className='min-w-0 truncate pb-1 pl-1 text-sm font-medium text-white [text-shadow:0_1px_2px_rgb(0_0_0/60%)]'>{title}</span>
        ) : <span />}
        <PinButton on={star ?? !!it.pinned} star={star !== undefined} label={star === undefined ? 'Pin to the top' : 'Pin on your Shelf'} className={`pointer-events-auto size-9 flex-none ${chip} px-0`} onChange={(to) => on.pin(it, to)} />
      </div>
    </article>
  );
});

// Saves kept together on the Shelf, as one card: up to four of them side by side, how many there are, and a click shows them all.
function BatchCard({ its, index, star, selected, selecting, onOpen, onMenu, onCopy, onPin }: {
  its: Item[]; index: number; star: boolean; selected: boolean; selecting: boolean; onOpen: (e: React.MouseEvent) => void; onMenu: (e: React.MouseEvent) => void; onCopy: () => void; onPin: (to: boolean) => void;
}) {
  const n = its.length, some = its.slice(0, n > 4 ? 3 : 4), show = selecting ? 'opacity-0 invisible' : 'opacity-0 group-hover:opacity-100 group-focus-within:opacity-100';
  return (
    <article onContextMenu={onMenu} style={{ '--d': `${Math.min(index, 12) * 10}ms` } as React.CSSProperties}
      className={`pd-card pd-batch block size-full min-w-0 group relative overflow-hidden rounded-2xl bg-card border transition-[box-shadow] ${selected ? 'border-transparent pd-picked' : 'border-foreground/10'}`}>
      <motion.div transition={spring} animate={{ scale: selected ? 0.92 : 1 }} className='pointer-events-none flex size-full flex-col gap-2 p-2'>
        <div className='pd-batch-grid min-h-0 flex-1' data-n={Math.min(4, n)}>
          {some.map((i) => <span key={i.id} className='relative min-h-0 min-w-0 overflow-hidden rounded-[10px] bg-foreground/[.06]'>{i.image ? <Thumb it={i} fit='cover' /> : <Face card={{ id: i.id, at: 0, its: [i], set: false }} />}</span>)}
          {n > 4 && <span className='flex items-center justify-center rounded-[10px] bg-foreground/[.06] text-sm font-medium tabular-nums text-muted-foreground'>+{n - 3}</span>}
        </div>
        <span className='flex h-7 flex-none items-center gap-2 px-1.5 text-sm group-focus-within:pr-[72px] group-hover:pr-[72px]'><StackIcon className='size-4 flex-none text-muted-foreground' /><span className='truncate font-medium'>{n} kept together</span></span>
      </motion.div>
      <button type='button' data-grid-cell onClick={onOpen} aria-pressed={selecting ? selected : undefined} aria-label={`${selecting ? 'Select' : 'Open'} ${n} saves kept together`}
        className='absolute inset-0 z-[1] block size-full cursor-pointer rounded-[inherit] outline-none focus-visible:ring-3 focus-visible:ring-inset focus-visible:ring-ring/50' />
      {selecting ? <span aria-hidden className={`pointer-events-none absolute left-3.5 top-3.5 z-[2] flex size-6 items-center justify-center rounded-full ring-2 ${selected ? 'pd-heat ring-transparent' : 'bg-background/92 ring-foreground/40'}`}>{selected && <HeatTick size={14} on />}</span>
        : star && <span className='pointer-events-none absolute bottom-2 right-2 z-[2] flex size-7 items-center justify-center rounded-full bg-background/92 transition-opacity group-hover:opacity-0 group-focus-within:opacity-0'><StarMark /></span>}
      <div className={`absolute bottom-1.5 right-1.5 z-[2] flex items-center gap-1 rounded-full bg-card pl-1 transition-opacity ${show}`}>
        <Button size='icon' variant='ghost' className='size-8 rounded-full' aria-label='Copy all' title='Copy all' onClick={onCopy}><CopyIcon /></Button>
        <PinButton on={star} star label='Pin on your Shelf' className='size-8 flex-none rounded-full px-0' onChange={onPin} />
      </div>
    </article>
  );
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
  if (it.media === 'sound') return 148;
  if (it.kind === 'note') return noteHeight(it, w); // as tall as what it shows
  const r = it.width && it.height ? (isWide(it) ? 0.5 : it.height / it.width) : 0.75;
  return Math.max(CARD_MIN, Math.min(CARD_MAX, w * r));
}

// A sound's card: its shape, its length and a button that plays it right there. The rest of the card opens it.
function SoundCard({ it, index, fresh, dragging, collections, selected, selecting, star, on }: React.ComponentProps<typeof Card> & { selected: boolean; selecting: boolean }) {
  const [menu, setMenu] = React.useState(false);
  const onToggle = (name: string, v: boolean) => on.toggleColl(it, name, v);
  return (
    <article draggable onDragStart={(e) => on.dragStart(it, e)} onDragEnd={on.dragEnd} onContextMenu={(e) => on.menu(it, e)}
      style={{ '--d': `${Math.min(index, 12) * 10}ms` } as React.CSSProperties}
      className={`pd-card block size-full min-w-0 ${fresh ? 'pd-card-new' : ''} group relative overflow-hidden rounded-2xl bg-card border transition-[box-shadow] ${selected ? 'border-transparent pd-picked' : fresh ? 'border-transparent pd-heat-ring' : 'border-foreground/10'} ${dragging ? 'opacity-35' : ''}`}>
      <button type='button' data-grid-cell data-save={it.id} onClick={(e) => on.open(it, e)} aria-pressed={selecting ? selected : undefined} aria-label={`${selecting ? 'Select' : 'Open'} ${shown(it, it.title) || 'sound'}, sound${it.length ? `, ${clock(it.length)}` : ''}`}
        className={`absolute inset-0 block size-full rounded-[inherit] outline-none focus-visible:ring-3 focus-visible:ring-inset focus-visible:ring-ring/50 ${selecting ? 'cursor-pointer' : ''}`} />
      <motion.div transition={spring} animate={{ scale: selected ? 0.92 : 1 }} className='pointer-events-none size-full overflow-hidden rounded-[inherit] [&_button]:pointer-events-auto'><SoundFace it={it} live={!selecting} /></motion.div>
      {selecting ? (
        <motion.span aria-hidden initial={{ opacity: 0, scale: 0.6 }} animate={{ opacity: 1, scale: 1, transition: spring }}
          className={`pointer-events-none absolute right-2.5 top-2.5 z-[4] flex size-6 items-center justify-center rounded-full ring-2 ${selected ? 'pd-heat ring-transparent' : 'bg-background/92 ring-foreground/40'}`}>
          {selected && <HeatTick size={14} on />}
        </motion.span>
      ) : (
        <div className={`absolute right-1.5 top-1.5 z-[4] flex items-center gap-1 rounded-full bg-card pl-2 transition-opacity ${menu ? '' : 'pointer-events-none opacity-0 focus-within:pointer-events-auto focus-within:opacity-100 group-hover:pointer-events-auto group-hover:opacity-100'}`}>
          <CollectionPicker open={menu} onOpenChange={setMenu} applied={it.collections} collections={collections} count={on.count} onToggle={onToggle}
            onCreate={async (name, up) => { const n = await api.addCollection(name, true, up); onToggle(n, true); }}
            trigger={<Button variant='secondary' size='icon-sm' aria-label='Change collections' title='Change collections'><FolderIcon /></Button>} />
          <Button size='icon-sm' variant='secondary' aria-label='Copy sound' title='Copy sound' onClick={() => on.copy(it)}><CopyIcon /></Button>
        </div>
      )}
      {(star ?? it.pinned) && !selecting && <span className='pointer-events-none absolute bottom-2.5 right-2.5 z-[2] flex size-7 items-center justify-center rounded-full bg-background/92'>{star ? <StarMark /> : <PinMark />}</span>}
      {(fresh || it.unseen) && <Badge className='pd-badge pointer-events-none absolute right-2.5 top-2.5 z-[2] transition-opacity group-hover:opacity-0'>{fresh ? 'New' : 'From AI'}</Badge>}
    </article>
  );
}

// A note's card: the note itself, with ticks, Show, Copy and links that work right there. The rest of the card opens it.
function NoteCard({ it, index, width, fresh, dragging, collections, selected, selecting, star, on }: React.ComponentProps<typeof Card> & { selected: boolean; selecting: boolean }) {
  const [menu, setMenu] = React.useState(false);
  const onToggle = (name: string, v: boolean) => on.toggleColl(it, name, v);
  return (
    <article draggable data-star={(star && !selecting) || undefined} onDragStart={(e) => on.dragStart(it, e)} onDragEnd={on.dragEnd} onContextMenu={(e) => on.menu(it, e)}
      style={{ '--d': `${Math.min(index, 12) * 10}ms` } as React.CSSProperties}
      className={`pd-card block size-full min-w-0 ${fresh ? 'pd-card-new' : ''} group relative overflow-hidden rounded-2xl bg-card border transition-[box-shadow] ${selected ? 'border-transparent pd-picked' : fresh ? 'border-transparent pd-heat-ring' : 'border-foreground/10'} ${dragging ? 'opacity-35' : ''}`}>
      <motion.div transition={spring} animate={{ scale: selected ? 0.92 : 1, borderRadius: selected ? 12 : 0 }} className='size-full overflow-hidden'><NoteFace it={star !== undefined && it.pinned ? { ...it, pinned: undefined } : it} width={width} live={!selecting} /></motion.div>
      <button type='button' data-grid-cell data-save={it.id} onClick={(e) => on.open(it, e)} aria-pressed={selecting ? selected : undefined} aria-label={`${selecting ? 'Select' : 'Open'} ${noteWords(it)}`}
        className={`absolute inset-0 z-[1] block size-full rounded-[inherit] outline-none focus-visible:ring-3 focus-visible:ring-inset focus-visible:ring-ring/50 ${selecting ? 'cursor-pointer' : ''}`} />
      {selecting ? (
        <motion.span aria-hidden initial={{ opacity: 0, scale: 0.6 }} animate={{ opacity: 1, scale: 1, transition: spring }}
          className={`pointer-events-none absolute right-2.5 top-2.5 z-[2] flex size-6 items-center justify-center rounded-full ring-2 ${selected ? 'pd-heat ring-transparent' : 'bg-background/92 ring-foreground/40'}`}>
          {selected && <HeatTick size={14} on />}
        </motion.span>
      ) : (
        <div className={`absolute right-1.5 top-1.5 z-[3] flex items-center gap-1 rounded-full bg-[color-mix(in_oklch,var(--card),var(--foreground)_3%)] pl-2 transition-opacity ${menu ? '' : 'pointer-events-none opacity-0 focus-within:pointer-events-auto focus-within:opacity-100 group-hover:pointer-events-auto group-hover:opacity-100'}`}>
          <CollectionPicker open={menu} onOpenChange={setMenu} applied={it.collections} collections={collections} count={on.count} onToggle={onToggle}
            onCreate={async (name, up) => { const n = await api.addCollection(name, true, up); onToggle(n, true); }}
            trigger={<Button variant='secondary' size='icon-sm' aria-label='Change collections' title='Change collections'><FolderIcon /></Button>} />
          <Button size='icon-sm' variant='secondary' aria-label='Copy text' title='Copy text' onClick={() => on.copy(it)}><CopyIcon /></Button>
        </div>
      )}
      {star && !selecting && <span className='pointer-events-none absolute bottom-2.5 right-2.5 z-[2] flex size-7 items-center justify-center rounded-full bg-background/92'><StarMark /></span>}
      {(fresh || it.unseen) && <Badge className='pd-badge pointer-events-none absolute right-2.5 top-2.5 z-[2] transition-opacity group-hover:opacity-0'>{fresh ? 'New' : 'From AI'}</Badge>}
    </article>
  );
}

// One card's place. A card that changes column is built again there; `still` (read once, as it's built)
// skips its entrance, so after a save or a delete the gallery stays put instead of fading in from black.
function Place({ still, ...rest }: { still: boolean } & React.ComponentProps<typeof motion.div>) {
  const [stay] = React.useState(still);
  return <motion.div {...rest} className={`pd-place ${stay ? 'pd-still' : ''}`} />;
}

function Masonry<T extends Item>({ items, render, lead, cols: n, left, openLeft }: { items: T[]; render: (it: T, index: number, width: number) => React.ReactNode; lead?: { node: React.ReactNode; h: number }[]; cols: number; left: number; /** where it would start with the sidebar open */ openLeft: number }) {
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
  // The sidebar's edge was let go: it moved the panel before this heard of it.
  React.useLayoutEffect(() => { if (ref.current) setRight(Math.floor(parseFloat(getComputedStyle(ref.current).width) || ref.current.clientWidth) + left); }, [left]);
  const shownIds = React.useRef<Set<string>>(new Set()); // what was on screen before this change
  React.useEffect(() => { shownIds.current = new Set(items.map((i) => i.id)); }, [items]);
  const gap = GRID_GAP;
  const colAt = (from: number) => ((right ? right - from : 1100) - gap * (n - 1)) / n;
  const colW = colAt(left);
  // Which column a card goes in is worked out for the open sidebar, so folding never deals the cards again.
  const dealW = colAt(Math.max(left, openLeft));
  // Where everything goes: for every column, its cards in order with their top and height.
  const leadH = (lead || []).map((l) => l.h).join();
  const deal = React.useMemo(() => {
    const cols = Array.from({ length: n }, () => ({ full: 0, tops: [] as { k: number; top: number; h: number }[] })); // k below 0 is a lead card
    const dealt = new Array(n).fill(0);
    const put = (k: number, h: number, dealH: number) => { let c = 0; for (let x = 1; x < n; x++) if (dealt[x] < dealt[c]) c = x; cols[c].tops.push({ k, top: cols[c].full, h }); cols[c].full += h + gap; dealt[c] += dealH + gap; };
    const leads = leadH ? leadH.split(',').map(Number) : [];
    leads.forEach((h, k) => put(k - leads.length, h, h));
    items.forEach((it, k) => put(k, Math.round(cardHeight(it, colW)), Math.round(cardHeight(it, dealW))));
    return cols;
  }, [items, n, colW, dealW, gap, leadH]);

  // Every card's place is known, so only the cards near the screen are in the page (a screen above and below).
  // The rest is empty space of the right height: the scrollbar and the layout are as if they were all there. Each card
  // stands at its own place, so one coming or going never moves the others, not even for a frame.
  // The band moves in half-screen steps, so scrolling draws again a few times a second at most.
  // Only a handful is drawn whole. Every card drawn costs again on each page change and each opened save.
  const whole = items.length <= 40;
  const [band, setBand] = React.useState<[number, number]>(() => [0, innerHeight * 2]);
  const drawn = React.useRef(band);
  const measure = React.useRef(() => {});
  measure.current = () => {
    const el = ref.current; if (!el || whole || el.closest('[data-away]')) return; // under another page nothing moves, and asking would lay it all out
    const vh = innerHeight || 800, step = Math.max(200, Math.round(vh / 2)), top = -el.getBoundingClientRect().top;
    const a = Math.floor((top - vh) / step) * step, b = Math.ceil((top + 2 * vh) / step) * step;
    const now = drawn.current;
    if (now[0] === a && now[1] === b) return;
    // Ahead of the screen there is time, so React builds the cards in small pieces between frames.
    // After a jump there's nothing to look at yet: then at once.
    const next = () => setBand([a, b]);
    if (top >= now[0] && top + vh <= now[1]) React.startTransition(next); else next();
  };
  React.useLayoutEffect(() => {
    let raf = 0;
    const soon = () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; measure.current(); }); };
    window.addEventListener('scroll', soon, { passive: true, capture: true });
    window.addEventListener('resize', soon);
    return () => { window.removeEventListener('scroll', soon, { capture: true }); window.removeEventListener('resize', soon); cancelAnimationFrame(raf); };
  }, []);
  // What's above the cards can change too, so every other render measures. New cards from scrolling move nothing.
  React.useLayoutEffect(() => { if (drawn.current !== band) drawn.current = band; else measure.current(); });

  // A card that shows a hidden line in full pushes the ones under it down for as long as it does.
  const [, grown] = React.useReducer((v: number) => v + 1, 0);
  React.useEffect(() => {
    let t = 0; const f = () => { if (ref.current) ref.current.dataset.grow = ''; window.clearTimeout(t); t = window.setTimeout(() => { if (ref.current) delete ref.current.dataset.grow; }, 260); grown(); };
    taller.tell.add(f); return () => { taller.tell.delete(f); window.clearTimeout(t); };
  }, []);
  const real = !taller.by.size ? deal : deal.map(({ full, tops }) => { let more = 0; const next = tops.map((t) => { const px = (t.k >= 0 && taller.by.get(items[t.k].id)) || 0, at = { ...t, top: t.top + more, h: t.h + px }; more += px; return at; }); return { full: full + more, tops: next }; });

  const draw = (k: number, h: number, top: number) => {
    if (k < 0) { const l = lead![lead!.length + k]; return <div key={`lead${lead!.length + k}`} data-fold='card' className='absolute inset-x-0' style={{ top, height: h }}>{l.node}</div>; }
    const it = items[k];
    return <Place key={it.id} data-fold='card' style={{ top, height: h }} still={shownIds.current.has(it.id) || top > innerHeight /* below the screen: nobody sees it arrive */} variants={cardOut(it.id)} animate='here' exit='gone'>{render(it, k, Math.round(colW))}</Place>;
  };
  const cols = real.map(({ full, tops }) => {
    const near = whole ? tops : tops.filter((t) => t.top < band[1] && t.top + t.h > band[0]);
    return { full, nodes: near.map((t) => draw(t.k, t.h, t.top)) };
  });
  // A card that only moved to another column just hands over to its twin;
  // a card that left the list (deleted, filtered out) shrinks away.
  const ids = React.useMemo(() => new Set(items.map((i) => i.id)), [items]);
  return (
    <div ref={ref} className='grid w-full min-w-0 items-start' style={{ gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))`, columnGap: gap }}>
      <LayoutGroup>
        {cols.map((c, k) => <div key={k} className='relative min-w-0' style={{ height: Math.max(0, c.full - gap) }}><AnimatePresence initial={false} custom={ids}>{c.nodes}</AnimatePresence></div>)}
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
  const [type, setType] = React.useState<Browse>(browse === 'recent' || browse === 'shelf' || browse === 'bubble' ? 'all' : browse);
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
  const pool = React.useMemo(() => all.filter((i) => isBrowse(i, type)), [all, type]);
  // The results follow the typing a moment behind, so keys never wait on them.
  const dq = React.useDeferredValue(query);
  const hits = React.useMemo(() => (dq ? pool.filter((i) => searchable(i).includes(dq)) : []), [pool, dq]);
  const why = (i: Item) => {
    if (shown(i, i.title).toLowerCase().includes(dq)) return null;
    const line = shown(i, textIn(i)).split('\n').find((l) => l.toLowerCase().includes(dq));
    if (line) return { label: i.kind === 'note' ? 'in note' : i.media ? 'in its picture' : 'in image', text: line };
    const tg = tagsOf(i).find((x) => `#${x}`.includes(dq)); if (tg) return { label: 'label', text: tg };
    const c = i.collections.find((x) => pathOf(x).toLowerCase().includes(dq)); if (c) return { label: 'collection', text: pathOf(c) };
    const cm = i.comments.map((x) => shown(i, x.text)).find((x) => x.toLowerCase().includes(dq)); if (cm) return { label: 'note', text: cm };
    if ((i.site || '').toLowerCase().includes(dq) || (i.url || '').toLowerCase().includes(dq)) return { label: 'from', text: i.site || i.url || '' };
    return null;
  };
  const collHits = query ? [...lib.collections, UNSORTED].filter((c) => labelOf(c).toLowerCase().includes(query)) : [];
  const tags = tagList(all, lib.collections), findTag = cleanTag(q);
  const tagHits = findTag ? tags.list.filter((t) => t.includes(findTag) && tags.n.get(t)).slice(0, 8) : [];
  const colourHits = query ? COLOR_SWATCHES.filter(([n]) => n.toLowerCase().startsWith(query)) : [];

  // Phrases that show up in your screenshots, most common first.
  const phrases = React.useMemo(() => {
    const m = new Map<string, { label: string; n: number }>();
    for (const i of all) {
      const seen = new Set<string>();
      for (const line of shown(i, textIn(i)).split('\n')) {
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
  const notes = type === 'notes';
  const base = notes ? pool : all; // on Notes, the sections count notes only
  const baseTags = tagList(base, lib.collections);
  const pick = (patch: Partial<Filters>) => onFilter(notes ? { ...patch, browse: 'notes' } : patch);
  type Sec = 'all' | 'kinds' | 'colls' | 'tags' | 'sources' | 'text' | 'theme' | 'colours';
  const [secNow, setSec] = React.useState<Sec>('all');
  const sec: Sec = notes && !['all', 'colls', 'tags'].includes(secNow) ? (secNow === 'kinds' ? 'kinds' : 'all') : !notes && secNow === 'kinds' ? 'all' : secNow;
  const [hover, setHover] = React.useState(0);
  const sources = React.useMemo(() => SOURCES.map((s) => ({ s, n: all.filter((i) => sourceOf(i) === s).length })).filter((x) => x.n), [all]);
  const colours = React.useMemo(() => COLOR_SWATCHES.map(([n, hex]) => ({ n, hex, c: all.filter((i) => i.color === n).length })).filter((x) => x.c), [all]);
  const head = (t: string, extra?: React.ReactNode) => <div className='flex items-center gap-2 pb-3'><span className='flex-1 text-sm text-muted-foreground'>{t}</span>{extra}</div>;
  const kinds = notes ? NOTE_KINDS.map(([k, label, Icon]) => ({ k, label, Icon, n: pool.filter((i) => isNoteKind(i, k)).length })).filter((x) => x.n) : [];
  const navs: [Sec, string, React.ElementType][] = notes ? [['all', 'Suggested', TrendIcon], ['colls', 'Collections', StackIcon], ['tags', 'Labels', TagIcon], ['kinds', 'Kinds', NoteIcon]] : [
    ['all', 'Suggested', TrendIcon], ['colls', 'Collections', StackIcon], ['tags', 'Labels', TagIcon], ['sources', 'Sources', GlobeIcon],
    ['text', 'Text in screenshot', TextInIcon], ['theme', 'Theme', ThemeIcon], ['colours', 'Colours', PaletteIcon],
  ];
  // List sections: rows with counts, and a preview of two saves on hover.
  type Row = { key?: string; label: string; coll?: string; count: number; hex?: string; desc: string; pick: () => void; match: (i: Item) => boolean };
  const rows: Row[] = sec === 'colls' ? [...lib.collections, UNSORTED].filter((c) => !homeOf(c) || !infoOf(chainOf(c)[0]).project || collCount(base, c)).map((c) => ({ key: c, coll: c, label: labelOf(c), count: collCount(base, c), desc: `Everything in ${labelOf(c)}.`, pick: () => pick({ coll: c }), match: (i: Item) => memberOf(i, c) }))
    : sec === 'tags' ? baseTags.list.filter((t) => baseTags.n.get(t)).map((t) => ({ label: t, count: baseTags.n.get(t)!, desc: `Everything labelled ${t}.`, pick: () => pick({ tags: [t] }), match: (i: Item) => tagsOf(i).includes(t) }))
    : sec === 'kinds' ? kinds.map(({ k, label, n }) => ({ label, count: n, desc: '', pick: () => pick({ note: k }), match: (i: Item) => isNoteKind(i, k) }))
    : sec === 'sources' ? sources.map(({ s, n }) => ({ label: s, count: n, desc: `Saves that came from ${s}.`, pick: () => onFilter({ source: s }), match: (i: Item) => sourceOf(i) === s }))
    : sec === 'text' ? phrases.map((p) => ({ label: `“${p.label}”`, count: p.n, desc: 'Screenshots where these exact words appear.', pick: () => setQ(p.label), match: (i: Item) => shown(i, textIn(i)).toLowerCase().includes(p.label.toLowerCase()) }))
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
        <div className='relative z-[1] flex flex-none items-center gap-2 pb-3.5 pl-6 pr-5 pt-4'>
          <SearchIcon className='size-4.5 flex-none text-muted-foreground' />
          <label htmlFor='sq' className='sr-only'>Search your saves</label>
          <input id='sq' autoFocus value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') go(); }}
            placeholder={type === 'notes' ? 'Search notes…' : 'Search titles, notes, labels, text in screenshots…'} className='h-10 min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-muted-foreground' />
          <ToggleGroup aria-label='Kind' value={[type]} onValueChange={(v: string[]) => { if (v[0]) setType(v[0] as Browse); }} spacing={0.5} pill='rounded-full bg-muted' className='flex-none'>
            {([['all', 'Everything', GridIcon], ['images', 'Screenshots', ImageIcon], ...(all.some((i) => i.media === 'video') ? [['videos', 'Videos', VideoIcon]] : []), ...(all.some((i) => i.media === 'sound') ? [['sounds', 'Sounds', SoundIcon]] : []), ['links', 'Links', LinkIcon], ['notes', 'Notes', NoteIcon]] as [Browse, string, React.ElementType][]).map(([k, label, Icon]) => (
              <ToggleGroupItem key={k} value={k} size='sm' aria-label={label} className='pd-named size-8 rounded-full! px-0 text-muted-foreground aria-pressed:bg-muted aria-pressed:text-foreground'><Icon className='size-4.5' /><Name>{label}</Name></ToggleGroupItem>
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
                {(collHits.length > 0 || tagHits.length > 0 || colourHits.length > 0) && (
                  <div className='flex flex-wrap gap-2 pt-1.5 [&>*]:max-w-full'>
                    {tagHits.map((t) => <Button key={`#${t}`} variant='secondary' className={`${chip} pl-3`} onClick={() => pick({ tags: [t] })}><TagIcon data-icon='inline-start' className='text-highlight' /><span className='text-muted-foreground'>Label</span><span className='truncate'>{t}</span></Button>)}
                    {collHits.map((c) => <Button key={c} variant='secondary' className={`${chip} max-w-full`} aria-label={`Collection ${pathOf(c)}`} onClick={() => pick({ coll: c })}><CollDot name={c} className='size-3!' /><CollName name={c} /></Button>)}
                    {colourHits.map(([n, hex]) => <Button key={n} variant='secondary' className={`${chip} pl-2.5`} onClick={() => onFilter({ color: n })}><span className='size-5 rounded-full' style={{ background: hex }} /><span className='text-muted-foreground'>Colour</span>{n}</Button>)}
                  </div>
                )}
                <section className='pt-1.5'>
                  {head(hits.length ? `${hits.length} ${notes ? (hits.length === 1 ? 'note' : 'notes') : hits.length === 1 ? 'save' : 'saves'}` : notes ? 'No notes match' : 'No saves match', hits.length > 6 ? <Button variant='link' size='xs' className='text-highlight' onClick={go}>Show all in {notes ? 'Notes' : 'gallery'}</Button> : undefined)}
                  {hits.length === 0 ? (
                    <div className='pd-rise flex flex-col items-center py-10 text-center'>
                      <NoMatch width={144} />
                      <div className='mt-4 font-heading text-base font-semibold'>Nothing for “{q.trim()}” yet</div>
                      <p className='m-0 mt-1.5 max-w-[380px] text-sm leading-5 text-muted-foreground'>Pandora looked in titles, notes, labels, the text inside your screenshots, collections and sites.{type !== 'all' ? ' You are only searching ' + (type === 'images' ? 'screenshots' : type === 'videos' ? 'videos' : type === 'sounds' ? 'sounds' : type === 'notes' ? 'notes' : 'links') + '.' : ''}</p>
                      <div className='mt-6 flex flex-wrap justify-center gap-2'>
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
                            <span className='line-clamp-2 px-0.5 text-sm font-medium [overflow-wrap:anywhere]' title={shown(i, i.title) || undefined}>{shown(i, i.title) || 'Untitled'}</span>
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
                  <button key={r.key ?? r.label} type='button' onClick={r.pick} onMouseEnter={() => setHover(k)} onFocus={() => setHover(k)}
                    className='relative isolate flex h-10 flex-none items-center gap-3 rounded-xl px-3 text-left text-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/50'>
                    {hover === k && <motion.span layoutId='pd-search-row' transition={spring} aria-hidden className='absolute inset-0 -z-10 rounded-xl bg-muted' />}
                    {r.hex && <span className='size-4 flex-none rounded-full ring-1 ring-foreground/15' style={{ background: r.hex }} />}
                    {r.coll ? <><CollDot name={r.coll} /><CollName name={r.coll} className='flex-1' /></> : <span className='min-w-0 flex-1 truncate'>{r.label}</span>}
                    <span className='flex-none text-sm tabular-nums text-muted-foreground'>{r.count}</span>
                  </button>
                ))}
              </section>
            ) : (
              <>
                {notes && kinds.length > 0 && (
                  <IconRow label='Kinds'>
                    {kinds.map(({ k, label, Icon, n }) => <IconName key={k} name={label} n={n} onClick={() => pick({ note: k })}><span className='flex size-[52px] items-center justify-center rounded-2xl bg-muted'><Icon className='size-5.5' /></span></IconName>)}
                  </IconRow>
                )}
                {!notes && sources.length > 0 && (
                  <IconRow label='Sources'>
                    {sources.map(({ s, n }) => <IconName key={s} name={s} n={n} onClick={() => onFilter({ source: s })}><SourceMark source={s} size={52} className='rounded-2xl!' /></IconName>)}
                  </IconRow>
                )}
                {lib.collections.length > 0 && (
                  <section>
                    {head('Your collections')}
                    <div className='pd-fit-grid [--pd-col:108px] [--pd-cols:4] [--pd-gap:0.625rem]'>
                      {lib.collections.filter((c) => !homeOf(c)).slice(0, 4).map((c) => {
                        const f3 = fan(c);
                        return (
                          <button key={c} type='button' onClick={() => pick({ coll: c })} className='group flex min-w-0 flex-col gap-2 rounded-2xl text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50'>
                            <span className='relative block aspect-square w-full overflow-hidden rounded-2xl bg-muted'>
                              {f3.length === 0 && <span className='absolute inset-0 flex items-center justify-center'><CollDot name={c} className='size-8!' /></span>}
                              {f3[1] && <span className='absolute left-[12%] top-[26%] h-[66%] w-[42%] -rotate-6 overflow-hidden rounded-lg shadow-lg transition-transform group-hover:-rotate-[9deg]'><Thumb it={f3[1]} /></span>}
                              {f3[2] && <span className='absolute right-[12%] top-[26%] h-[66%] w-[42%] rotate-6 overflow-hidden rounded-lg shadow-lg transition-transform group-hover:rotate-[9deg]'><Thumb it={f3[2]} /></span>}
                              {f3[0] && <span className='absolute left-[29%] top-[16%] h-[72%] w-[42%] overflow-hidden rounded-lg shadow-xl'><Thumb it={f3[0]} /></span>}
                            </span>
                            <span className='flex min-w-0 flex-col px-0.5'>
                              <span className='truncate font-heading text-sm font-semibold'>{labelOf(c)}</span>
                              <span className='text-xs text-muted-foreground'>{(() => { const n = collCount(base, c); return `${n} ${notes ? (n === 1 ? 'note' : 'notes') : n === 1 ? 'save' : 'saves'}`; })()}</span>
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </section>
                )}
                {baseTags.list.some((t) => baseTags.n.get(t)) && (
                  <section>
                    {head('Labels')}
                    <div className='flex flex-wrap gap-2'>
                      {baseTags.list.filter((t) => baseTags.n.get(t)).slice(0, 12).map((t) => <TagButton key={t} tag={t} n={baseTags.n.get(t)!} onClick={() => pick({ tags: [t] })} className='h-8! px-3.5! text-[13px]!' />)}
                    </div>
                  </section>
                )}
                {!notes && <section>
                  {head('Browse by')}
                  <div className='pd-fit-grid [--pd-col:124px] [--pd-cols:4] [--pd-gap:0.625rem]'>
                    {([['Screenshots', ImageIcon, () => onApply('', 'images')], ['Links', LinkIcon, () => onApply('', 'links')], ['Light backgrounds', ThemeIcon, () => onFilter({ bg: 'light' })], ['Dark backgrounds', ThemeIcon, () => onFilter({ bg: 'dark' })]] as [string, React.ElementType, () => void][]).map(([label, Icon, act]) => (
                      <button key={label} type='button' onClick={act} className='flex h-[120px] flex-col justify-between rounded-2xl bg-muted p-3.5 text-left font-heading text-[15px] font-semibold leading-5 outline-none transition-colors hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50'>
                        {label}<Icon className='size-5 text-muted-foreground' />
                      </button>
                    ))}
                  </div>
                </section>}
                {!notes && phrases.length > 0 && (
                  <section>
                    {head('Text in screenshot')}
                    <div className='flex flex-wrap gap-2'>
                      {phrases.slice(0, 8).map((p) => <Button key={p.label} variant='secondary' size='lg' className={chipLg} onClick={() => setQ(p.label)}>“{p.label}”</Button>)}
                    </div>
                  </section>
                )}
                {!notes && colours.length > 0 && (
                  <section>
                    {head('Colours')}
                    <IconRow label='Colours' tight>
                      {colours.map(({ n, hex, c }) => <IconName key={n} name={n} n={c} onClick={() => onFilter({ color: n })}><span className='size-9 rounded-full ring-1 ring-foreground/15' style={{ background: hex }} /></IconName>)}
                    </IconRow>
                  </section>
                )}
              </>
            )}
          </div>
        </div>

        {query && hits.length > 0 && (
          <div className='flex flex-none items-center gap-3 border-t border-divider px-6 py-3'>
            <span className='flex-1 text-sm text-muted-foreground'>Press <Kbd>Enter</Kbd> to filter {notes ? 'your notes' : 'the gallery'} by “{q.trim()}”</span>
            <MetalButton onClick={go}>
              Show {hits.length} in {notes ? 'Notes' : 'gallery'}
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
        {t.icon === 'pin' ? <PinIcon className='size-3.5' /> : t.icon === 'download' ? <HeatDownload size={16} /> : t.icon === 'keys' ? <KeyboardIcon className='size-3.5' /> : t.icon === 'lock' ? <PadlockIcon className='size-3.5' /> : t.kind === 'ok' ? <HeatTick size={14} on /> : t.kind === 'bad' ? <HeatCross size={14} /> : <DeleteIcon className='size-3.5' />}
      </span>
      <span className='flex min-w-0 flex-col'>
        <span className='line-clamp-2 text-sm font-semibold [overflow-wrap:anywhere]'>{t.text}</span>
        {t.sub && <span className='line-clamp-2 text-xs text-muted-foreground [overflow-wrap:anywhere]'>{t.sub}</span>}
      </span>
      {t.also && <Button variant='ghost' size='sm' className='rounded-full' onClick={(e) => { t.also!.act(e.currentTarget.getBoundingClientRect()); onClose(); }}>{t.also.name}</Button>}
      {t.action && <Button variant='secondary' size='sm' className='rounded-full' onClick={t.act}>{t.action}</Button>}
      <Button variant='ghost' size='icon-sm' className='rounded-full text-muted-foreground' onClick={onClose} aria-label='Dismiss'><CloseIcon /></Button>
    </motion.li>
  );
}

function FirstRun({ keys }: { keys: ShortcutInfo }) {
  const shelf = keys.helper === 'mneme', say = (k: string) => <Kbd>{said(k)}</Kbd>, name = shelf ? 'Shelf' : 'Bubble';
  const none = keys.helper === 'none', take = keys.copyShortcut;
  const opens = none ? <>{keys.shortcut ? <>{say(keys.shortcut)} opens Pandora from anywhere. </> : null} Search reads the words in your screenshots too.</> : shelf && !keys.mnemeShortcut ? <>Your Shelf is at the top of your screen: point at it to open it.</> : !shelf && !keys.shortcut ? <>Click the P in the corner of your screen.</> : <>{say(shelf ? keys.mnemeShortcut : keys.shortcut)} opens {name} anywhere{shelf ? ', at the top of your screen' : ', or click the P in the corner of your screen'}.</>;
  const steps: [string, React.ReactNode][] = [
    ['Snip or copy', <><Kbd>Win Shift S</Kbd> for a screenshot, or copy a link to any page or picture.</>],
    take ? [`Press ${said(take)}`, <>From any app. What you selected goes straight {none ? 'into this box' : <>into {name} and stays in this box</>}{keys.saveShortcut ? <>. {say(keys.saveShortcut)} saves what you already copied</> : null}.</>]
      : keys.saveShortcut ? [`Press ${said(keys.saveShortcut)}`, <>From any app. What you copied goes straight {none ? 'into this box' : <>into {name} and stays in this box</>}.</>] : ['Paste and save', <>{none ? 'Press' : <>Click {name}, or press</>} <Kbd>Ctrl V</Kbd> right here.</>],
    ['Find it again', opens],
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
      {!none && <MetalButton onClick={() => api.showWidget()} title={shelf ? 'Opens Shelf at the top of your screen' : 'Shows Bubble in the corner of your screen'}>
        Get started
      </MetalButton>}
      <p className='m-0 text-sm text-muted-foreground'>Everything is stored as plain files in <span className='text-foreground'>{os('Documents\\Pandora')}</span>, so it's easy to back up.</p>
    </section>
  );
}

// A source as its icon, its name and how many saves came from it.
function SourceChip({ source, n, on, onClick }: { source: string; n: number; on: boolean; onClick: () => void }) {
  return (
    <button type='button' aria-pressed={on} title={`${source} · ${n}`} onClick={onClick} disabled={!n && !on}
      className={`group/src relative flex min-w-[92px] flex-col items-center gap-2 rounded-xl pt-2 text-sm font-medium outline-none focus-visible:ring-3 focus-visible:ring-ring/50 ${n ? '' : 'cursor-default opacity-40'}`}>
      <span className='relative'>
        <SourceMark source={source} size={52} className={`rounded-2xl! transition-transform duration-200 group-hover/src:scale-105 ${on ? 'ring-2! ring-foreground! ring-offset-2 ring-offset-card' : ''}`} />
      </span>
      <span className='flex items-baseline gap-1.5 whitespace-nowrap leading-4'>{source}<span className='sr-only'>, </span><Roll n={n} className='text-xs text-muted-foreground' /><span className='sr-only'>{n === 1 ? ' save' : ' saves'}</span></span>
    </button>
  );
}

// ---------------- filters panel ----------------
const StarMark = () => <><StarIcon className='size-3.5 flex-none text-highlight [&_path]:fill-current' /><span className='sr-only'>Pinned on the Shelf</span></>;

// Under the title of the Shelf's and Bubble's pages: the Shelf's parts, the same ones as on the floating Shelf, and how far back to look.
function BoxBar({ box, f, setF, shelf, lib, all, pinned }: { box: 'shelf' | 'bubble'; f: Filters; setF: (f: Filters) => void; shelf: ShelfOwn; lib: Library; all: Item[]; pinned: number }) {
  const [open, setOpen] = React.useState(false);
  const recent = !f.fav && !f.coll;
  const go = (p: Partial<Filters>) => setF({ ...f, fav: false, coll: null, ...p });
  const n = (c: string) => collCount(all, c);
  const part = (label: string, on: boolean, act: () => void, icon: React.ReactNode, count?: number) => (
    <Button key={label} variant={on ? 'default' : 'outline'} className='max-w-52 flex-none rounded-full' aria-pressed={on} onClick={act}>
      {icon}<span className='truncate'>{label}</span>{count !== undefined && <span className='tabular-nums opacity-60'>{count}</span>}
    </Button>
  );
  return (
    <div data-fold='move' className='flex flex-wrap items-center gap-x-3 gap-y-2'>
      {box === 'shelf' && (
        <div role='group' aria-label='On your Shelf' className='flex min-w-0 flex-wrap items-center gap-1.5'>
          {part('Recent', recent, () => go({}), <TimerIcon data-icon='inline-start' />)}
          {part('Pinned', f.fav, () => go({ fav: true }), <StarIcon data-icon='inline-start' />, pinned)}
          {shelf.cats.map((c) => part(labelOf(c), f.coll === c, () => go({ coll: c }), <CollDot name={c} />, n(c)))}
          <CollectionPicker bare open={open} onOpenChange={setOpen} label='Find a collection, or name a new one' list='Your collections' applied={shelf.cats} collections={lib.collections} count={n}
            onToggle={(c, on) => { void api.mneme.cats(on ? [...shelf.cats, c] : shelf.cats.filter((o) => o !== c)); if (!on && f.coll === c) go({}); }}
            onCreate={async (name, up) => { const c = await api.addCollection(name, true, up); await api.mneme.cats([...shelf.cats.filter((o) => o !== c), c]); }}
            trigger={<Button variant='ghost' className='flex-none rounded-full text-muted-foreground' title='Choose which collections show on your Shelf, or make one'><AddIcon data-icon='inline-start' />Collection</Button>} />
        </div>
      )}
      {recent && (
        <ToggleGroup aria-label='How far back' value={[String(f.days)]} onValueChange={(v: string[]) => { if (v[0]) setF({ ...f, days: Number(v[0]) }); }}
          spacing={0} pill='rounded-full bg-background shadow-sm' className={`rounded-full bg-muted p-0.5 ${box === 'shelf' ? 'ml-auto' : ''}`}>
          {([['1', '24 hours'], ['7', '7 days'], ['0', 'All']] as const).map(([k, label]) => <ToggleGroupItem key={k} value={k} size='sm' className='rounded-full! px-3 aria-pressed:shadow-none'>{label}</ToggleGroupItem>)}
        </ToggleGroup>
      )}
    </div>
  );
}

type FilterGroup = 'tags' | 'source' | 'color' | 'bg' | 'coll' | 'note';
function FiltersPanel({ group: picked, setGroup, f, setF, lib, all, matches, summary, onClear, onDone }: {
  group: FilterGroup; setGroup: (g: FilterGroup) => void; f: Filters; setF: (f: Filters) => void;
  lib: Library; all: Item[]; matches: (i: Item, skip?: keyof Filters) => boolean; summary: string; onClear: () => void; onDone: () => void;
}) {
  // Notes have no app, main colour or light and dark background to go by.
  const notes = f.browse === 'notes';
  const box = f.browse === 'shelf' || f.browse === 'bubble'; // its tags are above the list already
  const groups: [FilterGroup, string, React.ElementType, boolean][] = notes ? [['note', 'By kind', NoteIcon, !!f.note], ['tags', 'By label', TagIcon, !!f.tags.length], ['coll', 'By collection', FolderIcon, !!f.coll]] : [
    ['source', 'By app', AppsIcon, !!f.source], ['tags', 'By label', TagIcon, !!f.tags.length], ['coll', 'By collection', FolderIcon, !!f.coll], ['color', 'By colour', PaletteIcon, !!f.color], ['bg', 'By theme', ThemeIcon, f.bg !== 'any'],
  ].filter(([k]) => k !== 'coll' || !box) as [FilterGroup, string, React.ElementType, boolean][];
  const group = groups.some(([k]) => k === picked) ? picked : groups[0][0];
  const showing = all.filter((i) => matches(i)).length;
  // Each count is what is left if you add that tag to the ones already on.
  const inTags = group === 'tags' ? all.filter((i) => matches(i)) : [], left = new Map<string, number>();
  for (const i of inTags) for (const t of tagsOf(i)) left.set(t, (left.get(t) || 0) + 1);
  const known = tagList(all, lib.collections), tagRows = known.list.filter((t) => known.n.get(t) || f.tags.includes(t));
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
          <div className='text-sm text-muted-foreground'>{{ source: 'Where you saved it from', tags: tagRows.length ? 'Pick several to narrow it down' : 'Labels', coll: 'Collection', color: 'Dominant colour', bg: 'Theme of the image', note: 'What the note holds' }[group]}</div>
          <div key={group} className='pd-chips-in flex flex-wrap gap-2'>
            {group === 'source' && SOURCES.map((s) => {
              const on = f.source === s;
              if (!on && !all.some((i) => sourceOf(i) === s)) return null; // only where something came from
              return (
                <SourceChip key={s} source={s} on={on} n={all.filter((i) => matches(i, 'source') && sourceOf(i) === s).length} onClick={() => setF({ ...f, source: on ? null : s })} />
              );
            })}
            {group === 'tags' && !tagRows.length && <p className='m-0 text-sm text-muted-foreground'>No labels yet. Open a save and add one in its Details.</p>}
            {group === 'tags' && tagRows.map((t) => {
              const on = f.tags.includes(t), n = left.get(t) || 0;
              return <Button key={t} variant={on ? 'default' : 'secondary'} size='lg' aria-pressed={on} disabled={!on && !n} className='max-w-full rounded-full' onClick={() => setF({ ...f, tags: on ? f.tags.filter((x) => x !== t) : [...f.tags, t] })}>
                <span className='truncate'>{t}</span><Roll n={n} className={cnt(on)} /></Button>;
            })}
            {group === 'note' && NOTE_KINDS.map(([k, label, Icon]) => {
              const on = f.note === k, n = all.filter((i) => matches(i, 'note') && isNoteKind(i, k)).length;
              return <Button key={k} variant={on ? 'default' : 'secondary'} size='lg' aria-pressed={on} disabled={!on && !n} className='rounded-full' onClick={() => setF({ ...f, note: on ? null : k })}>
                <Icon data-icon='inline-start' />{label}<Roll n={n} className={cnt(on)} /></Button>;
            })}
            {group === 'coll' && [...lib.collections, UNSORTED].map((c) => {
              const on = f.coll === c;
              const n = all.filter((i) => matches(i, 'coll') && memberOf(i, c)).length;
              if (!n && !on && homeOf(c) && infoOf(chainOf(c)[0]).project) return null; // a new template would fill the panel with empty ones
              return <Button key={c} variant={on ? 'default' : 'secondary'} size='lg' aria-pressed={on} disabled={!on && !n} className='max-w-full rounded-full' onClick={() => setF({ ...f, coll: on ? null : c })}>
                <CollTile name={c} /><CollName name={c} /><Roll n={n} className={cnt(on)} /></Button>;
            })}
            {group === 'color' && COLOR_SWATCHES.map(([n, hex]) => {
              const on = f.color === n;
              const c = all.filter((i) => matches(i, 'color') && i.color === n).length;
              return <Button key={n} variant={on ? 'default' : 'secondary'} size='lg' aria-pressed={on} disabled={!on && !c} className='rounded-full' onClick={() => setF({ ...f, color: on ? null : n })}>
                <span className='size-4 rounded-full ring-1 ring-foreground/20' style={{ background: hex }} />{n}<Roll n={c} className={cnt(on)} /></Button>;
            })}
            {group === 'bg' && ([['light', 'Light backgrounds'], ['dark', 'Dark backgrounds']] as const).map(([k, label]) => {
              const on = f.bg === k;
              const n = all.filter((i) => matches(i, 'bg') && i.tone === k).length;
              return <Button key={k} variant={on ? 'default' : 'secondary'} size='lg' aria-pressed={on} disabled={!on && !n} className='rounded-full' onClick={() => setF({ ...f, bg: on ? 'any' : k })}>
                {label}<Roll n={n} className={cnt(on)} /></Button>;
            })}
          </div>
        </div>
      </div>
      <div className='flex flex-wrap items-center justify-end gap-2 border-t border-divider py-3 pl-5 pr-3'>
        <span className='min-w-[120px] flex-1 text-sm text-muted-foreground'>{summary}</span>
        <Button variant='ghost' size='lg' className='rounded-full' onClick={onClear}>Clear all</Button>
        <Button size='lg' className='rounded-full' onClick={onDone}>Show <Roll n={showing} /> {notes ? 'note' : 'save'}{showing === 1 ? '' : 's'}</Button>
      </div>
    </motion.section>
  );
}

warmUp();
installTips();
installGlide();
createRoot(document.getElementById('root')!).render(<MotionConfig reducedMotion='user'><Gallery /></MotionConfig>);
