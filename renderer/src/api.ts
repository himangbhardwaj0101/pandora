export type Item = {
  id: string; kind: 'link' | 'image'; url: string | null; site: string | null; title: string; note: string;
  collection: string; image: string | null; width: number | null; height: number | null; createdAt: string;
};
export type Library = { collections: string[]; items: Item[]; lastCollection: string };
export type Pending = {
  token: string; kind: 'link' | 'image'; url?: string; site?: string; title?: string; width?: number; height?: number;
  preview: string | null; suggested: string | null; lastCollection: string; warning?: string | null;
};

type Api = {
  getLibrary(): Promise<Library>;
  onLibrary(fn: (l: Library) => void): void;
  onFocusItem(fn: (id: string) => void): void;
  onTopChanged(fn: (v: boolean) => void): void;
  pasteLink(text: string): Promise<Pending>;
  pasteImage(bytes: Uint8Array, ext: string, name?: string | null): Promise<Pending>;
  pasteClipboard(): Promise<Pending & { needsLink?: string }>;
  save(token: string, collection: string, title: string): Promise<{ item: Item; total: number }>;
  discard(token: string): Promise<void>;
  quickSaveImage(bytes: Uint8Array, ext: string, collection: string): Promise<Item>;
  quickSaveLink(text: string, collection: string | null): Promise<{ item: Item; warning: string | null }>;
  updateItem(id: string, patch: Partial<Pick<Item, 'title' | 'note' | 'collection'>>): Promise<Item>;
  deleteItem(id: string): Promise<void>;
  copyItem(id: string): Promise<'image' | 'link' | null>;
  revealItem(id: string): Promise<void>;
  openExternal(url: string): Promise<void>;
  addCollection(name: string): Promise<string>;
  renameCollection(from: string, to: string): Promise<void>;
  deleteCollection(name: string): Promise<void>;
  hideWidget(): void;
  getOnTop(): Promise<boolean>;
  setOnTop(v: boolean): void;
  openGallery(focusId?: string | null): void;
  info(): Promise<{ shortcut: string; libraryPath: string }>;
};

declare global { interface Window { pandora: Api } }
export const api = window.pandora;

export function errText(e: unknown) {
  return String((e as Error)?.message ?? e).replace(/^Error invoking remote method '[^']+': (Error: )?/, '');
}

export function imgSrc(item: Item) {
  return item.image ? `pandora://img/${encodeURIComponent(item.image)}` : null;
}

export function fileExt(type: string) {
  return (type.split('/')[1] || 'png').replace('jpeg', 'jpg').replace('svg+xml', 'svg');
}

export function relTime(iso: string) {
  const s = (Date.now() - new Date(iso).getTime()) / 1000;
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  if (s < 86400 * 7) return `${Math.floor(s / 86400)}d ago`;
  return new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
}
