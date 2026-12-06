export type Comment = { text: string; at: string };
export type Item = {
  id: string; kind: 'link' | 'image'; url: string | null; site: string | null; title: string;
  comments: Comment[]; collections: string[]; image: string | null; thumb: string | null; text: string | null; width: number | null; height: number | null;
  palette: string[]; tone: 'light' | 'dark' | null; color: string | null; createdAt: string;
  video?: string | null; isVideo?: boolean; deletedAt?: string;
};
export type Trashed = Item & { deletedAt: string };
export type Library = { collections: string[]; widgetHidden: string[]; items: Item[]; trash?: Trashed[]; lastCollection: string };
// What main sends after the first full library: only the saves that changed,
// plus every id in order (see galleryUpdate in main.js).
export type LibraryPatch = { patch: { collections: string[]; widgetHidden: string[]; lastCollection: string; items: string[]; trash: string[]; changed: (Item | Trashed)[] } };

// Applies a patch to the library the window has. Saves that didn't change keep
// the same object, so everything cached per save stays valid. Returns null if
// the patch can't be applied (no library yet, or a save it doesn't know).
export function applyLibraryUpdate(old: Library | null, m: Library | LibraryPatch): Library | null {
  if (!('patch' in m)) return m;
  if (!old) return null;
  const p = m.patch;
  const by = new Map<string, Item | Trashed>();
  for (const i of old.items) by.set(i.id, i);
  for (const i of old.trash || []) by.set(i.id, i);
  for (const i of p.changed) by.set(i.id, i);
  const items: Item[] = [], trash: Trashed[] = [];
  for (const id of p.items) { const i = by.get(id); if (!i) return null; items.push(i as Item); }
  for (const id of p.trash) { const i = by.get(id); if (!i) return null; trash.push(i as Trashed); }
  return { ...old, collections: p.collections, widgetHidden: p.widgetHidden, lastCollection: p.lastCollection, items, trash };
}

export type Duplicate = { id: string; title: string; collections: string[]; createdAt: string };
export type Pending = {
  token: string; kind: 'link' | 'image'; url?: string; site?: string; title?: string; width?: number; height?: number;
  preview: string | null; suggested: string | null; lastCollection: string; warning?: string | null; duplicate?: Duplicate | null;
};

export type Release = { version: string; name: string; date: string | null; notes: string; url: string; installable: boolean };
export type UpdateState = {
  phase: 'idle' | 'checking' | 'none' | 'available' | 'downloading' | 'ready' | 'error';
  current: string; canInstall: boolean; page: string; lastChecked: string | null;
  version?: string | null; date?: string | null; releases?: Release[]; installable?: boolean; url?: string;
  percent?: number; error?: string | null; during?: 'check' | 'download';
};

type Api = {
  getLibrary(): Promise<Library>;
  onLibrary(fn: (l: Library | LibraryPatch) => void): void;
  onFocusItem(fn: (id: string) => void): void;
  onTopChanged(fn: (v: boolean) => void): void;
  onWidgetOpen(fn: () => void): void;
  onWidgetBlur(fn: () => void): void;
  pasteLink(text: string): Promise<Pending>;
  pasteImage(bytes: Uint8Array, ext: string, name?: string | null): Promise<Pending>;
  pasteClipboard(): Promise<Pending & { needsLink?: string }>;
  save(token: string, collections: string[], title: string): Promise<{ item: Item; total: number }>;
  discard(token: string): Promise<void>;
  quickSaveImage(bytes: Uint8Array, ext: string, collection: string | null): Promise<Item>;
  quickSaveLink(text: string, collection: string | null): Promise<{ item: Item; warning: string | null }>;
  updateItem(id: string, patch: { title?: string; url?: string; collections?: string[] }): Promise<Item>;
  setInCollection(id: string, name: string, on: boolean): Promise<Item>;
  addComment(id: string, text: string): Promise<Item>;
  deleteItem(id: string): Promise<void>;
  copyItem(id: string): Promise<'image' | 'link' | null>;
  downloadItem(id: string): Promise<boolean>;
  revealItem(id: string): Promise<void>;
  openExternal(url: string): Promise<void>;
  addCollection(name: string, inWidget?: boolean): Promise<string>;
  renameCollection(from: string, to: string): Promise<void>;
  deleteCollection(name: string): Promise<{ moved: number }>;
  restoreCollection(name: string, ids: string[], index: number, inWidget: boolean): Promise<void>;
  setCollectionInWidget(name: string, show: boolean): Promise<void>;
  hideWidget(): void;
  showWidget(): void;
  sizeWidget(w: number, h: number): void;
  growWidget(w: number, h: number): boolean;
  moveStart(): void;
  moveBy(dx: number, dy: number): void;
  moveEnd(): void;
  widgetMenu(): void;
  quit(): void;
  getOnTop(): Promise<boolean>;
  setOnTop(v: boolean): void;
  openGallery(focusId?: string | null): void;
  info(): Promise<{ shortcut: string; libraryPath: string }>;

  getSettings(): Promise<Settings>;
  setSetting(key: 'alwaysOnTop' | 'openAtLogin' | 'shortcut' | 'autoBackup' | 'trashDays' | 'theme' | 'tourDone' | 'widgetLocked' | 'widgetMini' | 'widgetCorner' | 'autoUpdate' | 'setupDone', value: boolean | string | number): Promise<Settings>;
  restoreFromTrash(ids: string[]): Promise<number>;
  deleteForever(ids: string[]): Promise<number>;
  win(action: 'min' | 'toggle-max' | 'close'): void;
  isMaximized(): Promise<boolean>;
  onMaximized(fn: (max: boolean) => void): void;
  onNav(fn: (dir: 'back' | 'forward') => void): void;
  onTheme(fn: (t: string) => void): void;
  onCorner(fn: (on: boolean) => void): void;
  resetWidgetPosition(): Promise<void>;
  openLibraryFolder(): Promise<void>;
  locateLibrary(): Promise<Settings | null>;
  startNewLibrary(): Promise<Settings>;
  changeLibrary(): Promise<Settings | null>;
  freshLibrary(): Promise<string>;
  onShortcutPressed(fn: () => void): () => void;
  backupLibrary(): Promise<{ path: string; count: number; bytes: number } | null>;
  restoreLibrary(): Promise<{ count: number; keptAt: string | null } | null>;
  downloadItems(ids: string[]): Promise<number>;
  exportCollection(name: string, as: 'folder' | 'zip'): Promise<{ count: number; path?: string }>;
  revealPath(p: string): Promise<void>;
  findDuplicateImage(bytes: Uint8Array): Promise<Duplicate | null>;
  getUpdate(): Promise<UpdateState>;
  checkForUpdates(): Promise<UpdateState>;
  downloadUpdate(): Promise<UpdateState>;
  onUpdate(fn: (st: UpdateState) => void): () => void;
  restartToUpdate(): void;
};
export type Settings = { libraryPath: string; shortcut: string; alwaysOnTop: boolean; openAtLogin: boolean; version: string; libraryMissing: string | null; autoBackup: boolean; lastBackup: string | null; backupDir: string;
  trashDays: number; theme: 'default' | 'magma' | 'jade' | 'pink'; tourDone: boolean; widgetLocked: boolean; widgetMini: boolean; widgetCorner: boolean; setupDone: boolean; shortcutTaken: boolean; autoUpdate: boolean };

declare global { interface Window { pandora: Api } }
export const api = window.pandora;

export const UNSORTED = 'Unsorted';

export function errText(e: unknown) {
  return String((e as Error)?.message ?? e).replace(/^Error invoking remote method '[^']+': (Error: )?/, '');
}

export function imgSrc(item: Item) {
  return item.image ? `pandora://img/${encodeURIComponent(item.image)}` : null;
}

export function videoSrc(item: Item) {
  return item.video ? `pandora://img/${encodeURIComponent(item.video)}` : null;
}

export function thumbSrc(item: Item) {
  return item.thumb ? `pandora://thumb/${encodeURIComponent(item.thumb)}` : imgSrc(item);
}

export function fileExt(type: string) {
  return (type.split('/')[1] || 'png').replace('jpeg', 'jpg').replace('svg+xml', 'svg');
}

export function relTime(iso: string) {
  const s = (Date.now() - new Date(iso).getTime()) / 1000;
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  if (s < 86400 * 2) return 'yesterday';
  if (s < 86400 * 7) return `${Math.floor(s / 86400)} days ago`;
  return shortDate(iso);
}

export function shortDate(iso: string) {
  return new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
}

// Deterministic abstract cover art for a collection, so every collection gets
// its own look without needing a picture.
const ARTS = [
  'radial-gradient(circle at 28% 32%, #97BAFF 0 18%, transparent 18.5%), radial-gradient(circle at 70% 72%, #335CFF 0 34%, transparent 34.5%), linear-gradient(160deg, #1C2433, #0E1422)',
  'radial-gradient(circle at 75% 25%, #335CFF 0 20%, transparent 20.5%), repeating-linear-gradient(90deg, rgba(51,92,255,0.18) 0 18px, transparent 18px 36px), linear-gradient(180deg, #EBF1FF, #FFFFFF)',
  'conic-gradient(from 90deg at 50% 60%, #171717 0 25%, #F2E14C 0 50%, #FF6B2C 0 75%, #F2E14C 0)',
  'radial-gradient(circle at 50% 110%, #2F4A3A 0 45%, transparent 45.5%), radial-gradient(circle at 20% 20%, #E8C9A0 0 22%, transparent 22.5%), linear-gradient(135deg, #C9D6C2, #A9BFA0)',
  'radial-gradient(ellipse at 30% 80%, #FFFFFF 0 16%, transparent 16.5%), radial-gradient(circle at 80% 30%, #FFB38A 0 26%, transparent 26.5%), linear-gradient(200deg, #FF6B2C, #FB3748)',
  'radial-gradient(circle at 65% 65%, #97BAFF 0 6%, transparent 6.5%), radial-gradient(circle at 40% 40%, #3B5B8F 0 14%, #1E2B45 30%, transparent 31%), linear-gradient(180deg, #1E2B45, #0B1120)',
  'repeating-radial-gradient(circle at 30% 70%, #FF4FA3 0 6px, #120B1F 6px 18px)',
  'radial-gradient(circle at 25% 75%, #1FC16B 0 22%, transparent 22.5%), radial-gradient(circle at 72% 30%, #F2E14C 0 16%, transparent 16.5%), linear-gradient(135deg, #F7F7F7, #E3EBDF)',
  'radial-gradient(circle at 30% 30%, #7D52F4 0 20%, transparent 20.5%), radial-gradient(circle at 70% 70%, #22D3BB 0 28%, transparent 28.5%), linear-gradient(135deg, #1C1C1C, #262626)',
  'radial-gradient(circle at 50% 50%, #F2E14C 0 24%, transparent 24.5%), linear-gradient(135deg, #335CFF, #1E2B6E)'
];
export function collArt(name: string) {
  if (name === UNSORTED) return 'linear-gradient(135deg, #4A4A4A, #333333)';
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return ARTS[h % ARTS.length];
}

export const COLOR_SWATCHES: [string, string][] = [
  ['Black', '#0A0A0A'], ['White', '#FFFFFF'], ['Grey', '#8C8C8C'], ['Sand', '#E8C9A0'], ['Brown', '#8A5A3B'], ['Red', '#FB3748'], ['Orange', '#FF6B2C'],
  ['Yellow', '#F2E14C'], ['Green', '#1FC16B'], ['Teal', '#22D3BB'], ['Blue', '#335CFF'], ['Navy', '#1E2B6E'], ['Purple', '#7D52F4'], ['Pink', '#FF4FA3']
];

export function sourceOf(item: Item) {
  if (item.kind === 'image') return 'Screenshot';
  const s = (item.site || '').toLowerCase();
  if (s.includes('pinterest')) return 'Pinterest';
  if (s.includes('dribbble')) return 'Dribbble';
  if (s.includes('behance')) return 'Behance';
  if (s === 'x.com' || s.includes('twitter')) return 'X';
  return 'Web';
}
export const SOURCE_META: Record<string, [string, string]> = {
  Pinterest: ['P', '#E60023'], Dribbble: ['D', '#EA4C89'], Behance: ['Bē', '#1769FF'], X: ['X', '#0A0A0A'], Screenshot: ['✂', '#16804A'], Web: ['W', '#5C5C5C']
};
