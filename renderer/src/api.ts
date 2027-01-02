import type { NotePrefs } from './noteprefs';
import { glow, stepped } from './tint';
// @ts-expect-error plain CommonJS file, bundled by Vite (see commonjsOptions in vite.config.mts)
import R from '../../lib/rules.js';

/** box: the part of the picture it is about, as [left, top, width, height] out of 1 */
export type Comment = { text: string; at: string; box?: [number, number, number, number] };
export type Item = {
  id: string; kind: 'link' | 'image' | 'note'; url: string | null; site: string | null; title: string;
  comments: Comment[]; collections: string[]; image: string | null; thumb: string | null; text: string | null; width: number | null; height: number | null;
  palette: string[]; tone: 'light' | 'dark' | null; color: string | null; createdAt: string;
  video?: string | null; isVideo?: boolean; deletedAt?: string;
  /** a video or sound saved as a file (kind is 'image', and the file is in `video`; see lib/media.js) */ media?: 'video' | 'sound'; length?: number | null; bytes?: number | null;
  /** the sound's shape, 0 to 99 */ wave?: number[]; /** Pandora can't play it */ cant?: boolean;
  /** what looks private in it (set by main); masked: true = hidden behind dots, false = kept visible, absent = not asked */
  /** when it came in through the Shelf or Bubble, if it did */ via?: { shelf?: number; bubble?: number };
  /** its own tags; see tags.ts for the ones it gets from its collections */ tags?: string[];
  sensitive?: SecretKind[]; masked?: boolean; /** ids of the private things left readable in a masked note */ bare?: string[]; /** all of its words are hidden */ whole?: boolean; /** when it was pinned to the top of its list */ pinned?: string;
  /** goes up with every change of the title or the words */ version?: number; /** the AI app that made it, and whose note it still is */ addedBy?: string; /** an AI app added it and nobody opened it yet */ unseen?: boolean; owner?: string; /** what that app was called then */ writer?: string; /** when a note's words last changed */ editedAt?: string;
};
/** What's pinned on the Shelf, and the collections it shows as tags. */
export type ShelfOwn = { fav: string[]; cats: string[]; /** saves kept together, also after the card left the Shelf */ sets: { id: string; parts: string[] }[] };
export type SecretKind = 'password' | 'pin' | 'otp' | 'backup' | 'answer' | 'key' | 'private' | 'hook' | 'licence' | 'seed' | 'card' | 'cvv' | 'bank' | 'aadhaar' | 'pan' | 'ssn' | 'passport' | 'driving' | 'phone' | 'upi' | 'dob' | 'address';
// ---------------- shared by collections, the board, notes and AI apps (docs/library.md) ----------------
/** What is inside a collection for an AI app. On its own collection an empty one follows the one above it. */
export type Access = 'not_shared' | 'shared' | 'private';
/** A collection that fills itself. */
export type Rule = { match: 'all' | 'any'; rules: RuleLine[] };
export type RuleLine =
  | { field: 'kind' | 'label' | 'collection'; is: string } | { field: 'kind' | 'label' | 'collection'; is_not: string }
  | { field: 'words'; contain: string } | { field: 'colour'; near: string } | { field: 'added_by'; is: string }
  | { field: 'saved'; within_days: number } | { field: 'saved'; before: string } | { field: 'saved'; after: string };
/** The collection new saves go into, and until when (null = until it is switched off). */
export type Current = { id: string; until: string | null };
/** One thing in Ctrl Z's list. undo() without an id takes the newest. */
export type Did = { id: number; label: string };
/** What main tells every window, through api.onChange. `by` is 'user' or an AI app's key. */
export type Change =
  | { type: 'pointers'; collectionId: string; saveIds: string[]; by: string }
  | { type: 'collections'; ids: string[]; by: string }
  | { type: 'saves'; ids: string[]; by: string }
  | { type: 'board'; id: string; by: string }
  | { type: 'note'; id: string; version: number; by: string }
  | { type: 'current'; id: string | null; /** it went quiet for too long, or its collection was deleted */ why?: 'quiet' | 'deleted'; name?: string }
  | { type: 'suggestions'; /** the note */ id: string }
  | { type: 'shelf' };
export type CollRow = { id: string; parentId: string | null; name: string; colour: string | null; cover: string | null; access: Access; /** its own choice; null = follows the one above */ ownAccess: Access | null; rule: Rule | null; madeBy: string; /** saves straight in it, and the saves and boards in it or anywhere inside */ count: number; all: number; boards: number };
export type Collections = {
  list(): Promise<CollRow[]>;
  /** Gives back its id. */
  create(name: string, parentId?: string | null, rule?: Rule | null, more?: { /** not in Bubble's list */ hidden?: boolean; info?: { tags?: string[]; cover?: string | null; color?: string } }): Promise<string>;
  update(id: string, patch: { name?: string; colour?: string | null; parentId?: string | null; coverId?: string | null; rule?: Rule }): Promise<void>;
  /** The saves that weren't in it yet. */
  add(id: string, saveIds: string[]): Promise<string[]>;
  move(from: string, to: string, saveIds: string[]): Promise<void>;
  /** Takes them off this collection's boards too. onBoards says how many boards that is. */
  /** only = not out of the smaller ones inside it, which otherwise goes by what it shows. */
  remove(id: string, saveIds: string[], only?: boolean): Promise<void>;
  onBoards(id: string, saveIds: string[], only?: boolean): Promise<number>;
  /** Out of every collection. */
  unsort(saveIds: string[]): Promise<void>;
  /** beforeId null = to the end. */
  reorder(id: string, saveId: string | string[], beforeId: string | null): Promise<void>;
  /** The saves of one collection in its own order. */
  order(id: string): Promise<string[]>;
  delete(id: string): Promise<{ ids: string[]; at: string; saves: number; boards: number; /** for undo() */ did: number | null }>;
  restore(ids: string[], at?: string): Promise<void>;
  purge(ids: string[]): Promise<void>;
  setAccess(id: string, access: Access | null): Promise<void>;
  shareCount(id: string): Promise<{ seen: number; hidden: number; private: number; elsewhere: number }>;
  setCurrent(id: string | null): Promise<Current | null>;
  homesOf(saveId: string): Promise<{ id: string; path: string }[]>;
  opened(id: string): Promise<void>;
};
export type Trashed = Item & { deletedAt: string };
export type CollInfo = { name?: string; /** the template it was made from */ project?: string; parent?: string; tags?: string[]; cover?: string; color?: string; pinned?: string;
  /** its own choice about AI apps; accessOf says what counts */ access?: Access; rule?: Rule; /** the AI app that made it */ madeBy?: string; /** … and nobody opened it yet */ fresh?: boolean };
/** A collection in the trash, with what went along with it. */
export type GoneColl = { id: string; name: string; ids: string[]; at: string; color?: string; saves: number; boards: number };
/** A board, as the lists know it. What is on it: window.pandora.boards. */
export type BoardItem = { id: string; kind: 'board'; title: string; collections: string[]; createdAt: string };
export type ProjectSpec = { name: string; project?: string; color?: string; /** in the first setup: the five Pandora starts with go */ fresh?: boolean; inside: { name: string; color?: string; inside: string[] }[] };
export type Library = { info?: Record<string, CollInfo>; collections: string[]; widgetHidden: string[]; items: Item[]; trash?: Trashed[]; lastCollection: string; boards?: BoardItem[]; goneCollections?: GoneColl[]; current?: Current | null; /** a collection shows what is in the smaller ones inside it */ deep?: boolean; /** only Bubble's window gets this: every tag there is, the most used first */ tags?: string[]; /** in the small windows: the titles of saves their notes point at */ names?: Record<string, string>;
  /** only the Shelf's window gets this: its stars, its collection buttons, and how many saves each has */ shelf?: { fav: string[]; cats: string[]; n: Record<string, number> } };
// What main sends after the first full library: only the saves that changed,
// plus every id in order (see galleryUpdate in main.js).
export type LibraryPatch = { patch: { info?: Record<string, CollInfo>; collections: string[]; widgetHidden: string[]; lastCollection: string; boards?: BoardItem[]; goneCollections?: GoneColl[]; current?: Current | null; /** a collection shows what is in the smaller ones inside it */ deep?: boolean; items: string[]; trash: string[]; changed: (Item | Trashed)[] } };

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
  return { ...old, info: p.info, collections: p.collections, widgetHidden: p.widgetHidden, lastCollection: p.lastCollection, boards: p.boards, goneCollections: p.goneCollections, current: p.current, deep: p.deep, items, trash };
}

/** backup / nothing: a damaged library file, and what Pandora could bring back; full / error: a change couldn't be written. */
export type LibraryNotice = 'backup' | 'nothing' | 'full' | 'error' | /** made by a newer Pandora */ 'newer' | /** couldn't be opened safely: shown, and nothing can be changed */ 'stuck' | null;
export type Duplicate = { id: string; title: string; collections: string[]; createdAt: string };
export type Pending = {
  token: string; kind: 'link' | 'image' | 'note'; url?: string; text?: string; sensitive?: SecretKind[]; site?: string; title?: string; width?: number; height?: number;
  media?: 'video' | 'sound'; length?: number | null; bytes?: number | null; wave?: number[]; cant?: boolean;
  preview: string | null; suggested: string | null; lastCollection: string; warning?: string | null; duplicate?: Duplicate | null;
};

export type Release = { version: string; name: string; date: string | null; notes: string; url: string; installable: boolean };
export type UpdateState = {
  phase: 'idle' | 'checking' | 'none' | 'available' | 'downloading' | 'ready' | 'error';
  current: string; canInstall: boolean; page: string; lastChecked: string | null;
  version?: string | null; date?: string | null; releases?: Release[]; installable?: boolean; url?: string;
  percent?: number; error?: string | null; during?: 'check' | 'download';
};

// ---------------- AI apps (lib/ai) ----------------
export type AiLevel = 'look' | 'add' | 'ask';
export type AiState = { on: boolean; /** saves in no collection are shared */ unsorted: boolean; apps: { key: string; name: string; level: AiLevel; connectedAt: string; lastUsedAt: string | null; /** it runs right now */ here: boolean }[] };
export type AiAct = { n: number; id: string; app: string; name: string; session: string; tool: string; at: string; summary: string; items: string[]; canUndo: boolean; undone: string | null };
type Undone = { done: number; /** left alone, because the user changed them since */ kept: { id: string; title: string }[] };
export type AiEvent = { type: 'did'; id: string; app: string; name: string; summary: string; items: string[]; open: { save?: string; collection?: string; board?: string } | null } | { type: 'apps' } | { type: 'seen'; id: string };
export type Ai = {
  state(): Promise<AiState>; set(p: { on?: boolean; unsorted?: boolean }): Promise<AiState>; level(app: string, level: AiLevel): Promise<AiState>; disconnect(app: string): Promise<AiState>;
  /** The newest first. before: the n of the last one you have. */ activity(o?: { app?: string; before?: number; limit?: number }): Promise<AiAct[]>;
  undo(id: string): Promise<Undone>; undoSession(session: string): Promise<Undone>; /** a save was opened: its mark goes */ seen(saveId: string): Promise<void>;
  setup(): Promise<{ json: string; command: string }>; claude(): Promise<{ file: string; opened: boolean }>; onEvent(fn: (e: AiEvent) => void): () => void;
};
/** What the asking window shows (lib/ai/askwin.js). */
export type AiAsk = { kind: 'connect' | 'saves' | 'download' | 'plain' | 'note'; app: string; title: string; sub?: string; button: string; /** the button when some are unticked: verb, how many, after */ verb?: string; after?: string; keep: string; bad?: boolean; /** ms until it closes */ left: number;
  items?: { id: string; title: string; thumb?: string | null; image?: string | null; kind?: string; colour?: string; sub?: string; address?: string }[]; lines?: string[]; before?: string; renamed?: { before: string; after: string } };

/** What an AI app would like to change in a note. before and after: the note's words; fits false: what it was about is gone. */
export type Suggestion = { id: string; by: string; name: string; at: number; says: string; before: string; after: string; title?: string; fits: boolean };
export type NoteInfo = { id: string; markdown: string; title: string; version: number; /** the AI app that wrote it */ writer: string | null; edited: string | null; suggestions: Suggestion[] };
export type Notes = {
  get(id: string): Promise<NoteInfo | null>;
  create(title: string, markdown: string, collectionId?: string | null): Promise<Item>;
  /** version: the one the page started from. What an AI app changed since then waits as a suggestion. */
  save(id: string, markdown: string, version?: number, title?: string): Promise<Item | null>;
  suggestions(id: string): Promise<Suggestion[]>;
  accept(suggestionId: string): Promise<number | null>; skip(suggestionId: string): Promise<void>;
  typing(id: string, on: boolean): Promise<void>;
};
// ---------------- boards (lib/boards.js) ----------------
/** What is on a board and where. A `save` is only pointed at: everything done to it here is in `extra`. */
export type Placement = { id: string; board_id: string; type: 'save' | 'text' | 'arrow' | 'frame'; save_id: string | null; frame_id: string | null; x: number; y: number; w: number; h: number; layer: string; extra: PlaceExtra | null };
export type PlaceExtra = {
  /** the part that shows, as [left, top, width, height] out of 1 */ crop?: [number, number, number, number]; flip?: boolean; grey?: boolean; /** how much of it shows, 0.1 to 1 */ fade?: number;
  /** a long screenshot, whole */ all?: boolean; mute?: boolean; /** from and to, in seconds */ loop?: [number, number] | true; /** how a colour is written */ code?: 'HEX' | 'RGB' | 'HSL'; /** only a note's title */ folded?: boolean; /** a note somebody made taller or shorter */ tall?: boolean;
  /** of a text, and beside an arrow */ words?: string; size?: 's' | 'm' | 'l' | 'xl'; colour?: string; /** a frame's */ name?: string; /** moves together with the others that have it */ group?: string;
  from?: string; to?: string; curve?: boolean; ends?: 'none' | 'one' | 'both';
};
export type PlacePatch = { id?: string; /** its name inside this call */ ref?: string; type?: Placement['type']; save_id?: string; frame_id?: string | null; x?: number; y?: number; w?: number; h?: number; layer?: 'front' | 'back'; extra?: { [K in keyof PlaceExtra]: PlaceExtra[K] | null } };
export type BoardCard = 'picture' | 'video' | 'sound' | 'link' | 'colour' | 'note';
export type BoardSum = { id: string; name: string; collection: string; createdAt: string; changedAt: string; /** saves on it */ count: number };
export type BoardPeek = BoardSum & { peek: { type: Placement['type']; x: number; y: number; w: number; h: number; card: BoardCard | null; thumb: string | null }[] };
export type BoardData = { board: BoardSum & { view: { x: number; y: number; zoom: number } | null; trashed: boolean }; placements: Placement[]; /** null = no longer in the library */ saves: Record<string, (Item & { deletedAt?: string }) | null>; unplaced: number; undo: number; redo: number };
export type PinMode = 'off' | 'top' | 'through';
export type PinState = { mode: PinMode; visible: number };
export type BoardChange = { type: 'board'; id: string } | { type: 'saves'; ids: string[] } | ({ type: 'pin'; id: string } & PinState);
export type ExportJob = { id: string; ids: string[] | null; frame: string | null; pages: boolean };
export type Boards = {
  /** Without a collection: all of them. */
  list(collection?: string): Promise<BoardPeek[]>;
  get(id: string): Promise<BoardData | null>;
  create(collection: string, o?: { name?: string; /** the newest 300 saves, tidied */ fill?: boolean }): Promise<BoardSum>;
  rename(id: string, name: string): Promise<BoardSum>; trash(id: string, on?: boolean): Promise<void>; view(id: string, v: { x: number; y: number; zoom: number }): Promise<void>;
  /** Changes what is there and adds what isn't, as one undo step. joined: saves that came into the collection with it. */
  place(id: string, list: PlacePatch[]): Promise<{ ids: string[]; joined: string[] }>;
  takeOff(id: string, ids: string[]): Promise<boolean>;
  addText(id: string, p: PlacePatch): Promise<string>; addFrame(id: string, p: PlacePatch): Promise<string>; addArrow(id: string, from: string, to: string, extra?: PlaceExtra): Promise<string | undefined>;
  tidy(id: string, o?: { by?: 'order' | 'colour'; ids?: string[]; frame?: string; sizes?: Record<string, [number, number]> }): Promise<boolean>;
  undo(id: string): Promise<boolean>; redo(id: string): Promise<boolean>; unplaced(id: string): Promise<Item[]>;
  pin(id: string, mode: PinMode, visible?: number): Promise<PinState>; pinned(id: string): Promise<PinState>; /** every board that lets clicks through, back to normal */ unlock(): Promise<number>; locked(): Promise<number>;
  /** null: cancelled. scale: what it became, less than asked for when the board is too large for one picture. */
  export(id: string, o: { as: 'copy' | 'png' | 'pdf'; scale?: number; ids?: string[] | null; frame?: string | null }): Promise<{ path?: string; scale: number } | null>;
  /** Gets a link's picture and title again. */ refresh(saveId: string): Promise<void>;
  job(): Promise<ExportJob | null>; drawn(size: { w: number; h: number }): void; keepMid(file: string, bytes: Uint8Array): Promise<void>;
  onChange(fn: (c: BoardChange) => void): () => void; onLocked(fn: (n: number) => void): () => void;
};

type Api = {
  boards: Boards;
  ai: Ai; ask: { get(): Promise<AiAsk | null>; size(h: number): Promise<void>; /** gives how many ms there are again */ busy(): Promise<number>; /** null = no */ answer(ids: string[] | null): Promise<void> };
  notes: Notes;
  collections: Collections;
  onChange(fn: (c: Change) => void): () => void;
  /** Gives back what was undone or done again, or null when there is nothing. */
  undo(id?: number): Promise<Did | null>; redo(): Promise<Did | null>; /** the newest thing that can be undone */ lastDid(): Promise<Did | null>;
  getLibrary(): Promise<Library>;
  onLibrary(fn: (l: Library | LibraryPatch) => void): void;
  onFocusItem(fn: (id: string) => void): void;
  onTopChanged(fn: (v: boolean) => void): void;
  onWidgetOpen(fn: () => void): void;
  onWidgetBlur(fn: () => void): void;
  pasteLink(text: string): Promise<Pending>;
  pasteImage(bytes: Uint8Array, ext: string, name?: string | null): Promise<Pending>;
  pasteClipboard(): Promise<Pending & { needsLink?: string; needsText?: string }>;
  pasteText(text: string): Promise<Pending>;
  save(token: string, collections: string[], title: string, masked?: boolean, tags?: string[]): Promise<{ item: Item; total: number }>;
  discard(token: string): Promise<void>;
  /** Files copied, for example several in Explorer. A picture has its bytes, a video or sound only where it is. */
  clipboardFiles(): Promise<{ name: string; type: string; path?: string; bytes: Uint8Array<ArrayBuffer> | null }[]>;
  pathOf(file: File): string;
  openMedia(path: string, name: string): Promise<Pending & { src: string; bytes: number }>;
  openMediaBytes(bytes: Uint8Array, name: string): Promise<Pending & { src: string; bytes: number }>;
  readMedia(token: string, details: { width?: number; height?: number; length?: number; wave?: number[]; cant?: boolean }, still: Uint8Array | null): Promise<Partial<Pending>>;
  playing(): void;
  onQuiet(fn: () => void): void;
  /** In the player Windows uses for it. */
  playOutside(id: string): Promise<void>;
  /** Several saves onto the clipboard at once: pictures as files, words as text. */
  copyTogether(ids: string[]): Promise<{ pictures: number; files: number; words: number } | null>;
  clipboardImage(): Promise<Uint8Array<ArrayBuffer> | null>;
  quickSaveImage(bytes: Uint8Array, ext: string, collection: string | null): Promise<Item>;
  quickSaveLink(text: string, collection: string | null): Promise<{ item: Item; warning: string | null }>;
  quickSaveText(text: string, collection: string | null, title?: string, masked?: boolean, /** it is Markdown already */ md?: boolean): Promise<Item>;
  /** A picture for inside a note. Gives back its file's name. small: a little one for the cards. */
  addNotePicture(bytes: Uint8Array, ext: string, small: Uint8Array | null): Promise<string>;
  updateItem(id: string, patch: { title?: string; url?: string; collections?: string[]; text?: string; masked?: boolean; bare?: string[]; pinned?: boolean | string }): Promise<Item>;
  /** Tags on one or several saves. Gives back the tags each changed save had; `set` puts those back. */
  tagItems(ids: string[], change: { add?: string[]; remove?: string[]; set?: Record<string, string[]> }): Promise<Record<string, string[]>>;
  setInCollection(id: string, name: string, on: boolean): Promise<Item>;
  addComment(id: string, text: string, box?: Comment['box'], at?: string): Promise<Item>;
  updateComment(id: string, at: string, patch: { text?: string; box?: Comment['box'] }): Promise<Item | null>;
  deleteComment(id: string, at: string): Promise<Item | null>;
  deleteItem(id: string): Promise<void>;
  /** In one step. Gives back what undo() needs. */
  deleteItems(ids: string[]): Promise<number | null>;
  copyItem(id: string): Promise<'image' | 'link' | 'text' | 'file' | null>;
  downloadItem(id: string): Promise<boolean>;
  revealItem(id: string): Promise<void>;
  openExternal(url: string): Promise<void>;
  /** Gives back its key. parent: the key of what it goes in. */
  addCollection(name: string, inWidget?: boolean, parent?: string): Promise<string>;
  addProject(spec: ProjectSpec): Promise<{ name: string; made: string[]; /** for undo() */ did: number | null }>;
  renameCollection(from: string, to: string): Promise<string>;
  setCollectionInfo(name: string, patch: { [K in keyof CollInfo]: CollInfo[K] | null } & { hidden?: boolean } | { pinned: string | boolean }): Promise<CollInfo | null>;
  addCover(bytes: Uint8Array, ext: string): Promise<string>;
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
  askKeys(id: string, acc: string): Promise<{ wrong?: string; warn?: string; clash?: { id: string; name: string; /** the keys it would get in a swap, '' for none */ gets: string } }>;
  setKeys(changes: Record<string, string>): Promise<Settings>; listenKeys(on: boolean): void;
  getGraphics?(): Promise<{ hardware: boolean; webgl: string; compositing: string } | null>;
  setSetting(key: 'alwaysOnTop' | 'openAtLogin' | ShortcutKey | 'saveKeyTold' | 'helper' | 'mnemeKeep' | 'showSmaller' | 'dragAdds' | 'collectHours' | 'autoBackup' | 'trashDays' | 'theme' | 'mode' | 'highContrast' | 'lite' | 'tourDone' | 'widgetLocked' | 'widgetMini' | 'widgetCorner' | 'autoUpdate' | 'setupDone' | 'notes' | 'maskQuiet', value: boolean | string | number | NotePrefs | SecretKind[]): Promise<Settings>;
  restoreFromTrash(ids: string[]): Promise<number>;
  deleteForever(ids: string[]): Promise<number>;
  win(action: 'min' | 'toggle-max' | 'close'): void;
  isMaximized(): Promise<boolean>;
  onMaximized(fn: (max: boolean) => void): void;
  libraryNotice(): Promise<LibraryNotice>;
  onLibraryNotice(fn: (n: LibraryNotice) => void): void;
  onNav(fn: (dir: 'back' | 'forward') => void): void;
  onTheme(fn: (t: string) => void): void;
  onMode?(fn: (m: string) => void): void;
  onContrast?(fn: (on: boolean) => void): void;
  onLite?(fn: (on: boolean) => void): void;
  onMaskQuiet?(fn: (l: SecretKind[]) => void): void; /** Bubble's window: words read in a picture it saved */ onMaskFound?(fn: (it: Item) => void): void;
  onNotes?(fn: (p: NotePrefs) => void): void;
  onCorner(fn: (on: boolean) => void): void;
  resetWidgetPosition(): Promise<void>;
  openLibraryFolder(): Promise<void>;
  locateLibrary(): Promise<Settings | null>;
  startNewLibrary(): Promise<Settings>;
  changeLibrary(): Promise<Settings | null>;
  freshLibrary(): Promise<string>;
  onShortcutPressed(fn: (which: 'show' | 'save') => void): () => void;
  onSaveCopied(fn: () => void): void; /** Shelf, Bubble or None was just picked */ onHelper?(fn: (h: Helper) => void): void;
  /** Alt C was pressed: whether something new was copied. */
  onWidgetCopied(fn: (ok: boolean) => void): void;
  onWidgetQuick(fn: () => void): void;
  mneme: { get(): Promise<Clip[]>; own(): Promise<ShelfOwn>; add(id: string): Promise<Clip[]>; drop(id: string): Promise<Clip[]>; shape(s: 'rest' | 'full'): boolean; focus(): void; left?(): void;
    clear(ids: string[], on?: boolean): Promise<number>; join(ids: string[]): Promise<string | null>; star(id: string, on: boolean): Promise<Clip[]>; cats(list: string[]): Promise<Clip[]>; peek(): Promise<Peek | null>; wanted(): Promise<boolean>; copy(text: string): Promise<void>; drag(ids: string[]): void;
    grab(): Promise<string | null>; pick(): Promise<string | null>; screen(): Promise<{ src: string; kind: 'text' | 'colour' } | null>; shown(): void; drawn(): void; grabbed(got: [number, number, number, number] | string | null): void; solid(rects: [number, number, number, number][] | null): void; onOver(fn: (on: boolean) => void): void;
    onChange(fn: (l: Clip[], own: ShelfOwn) => void): void; onToggle(fn: () => void): void; onDo(fn: (what: 'grab' | 'colour') => void): void };
  backupLibrary(): Promise<{ path: string; count: number; bytes: number } | null>;
  restoreLibrary(): Promise<{ count: number; keptAt: string | null } | null>;
  downloadItems(ids: string[]): Promise<number>;
  /** Several for somebody else: one zip on the clipboard, or a new folder. `left`: private ones that stayed out. `shown`: the zip couldn't be copied, so its folder is open. Null: cancelled. */
  shareItems(ids: string[], as: 'zip' | 'folder'): Promise<{ count: number; left: number; shown?: boolean } | null>;
  exportCollection(name: string, as: 'folder' | 'zip'): Promise<{ count: number; path?: string }>;
  revealPath(p: string): Promise<void>;
  findDuplicateImage(bytes: Uint8Array): Promise<Duplicate | null>;
  getUpdate(): Promise<UpdateState>;
  checkForUpdates(): Promise<UpdateState>;
  downloadUpdate(): Promise<UpdateState>;
  onUpdate(fn: (st: UpdateState) => void): () => void;
  restartToUpdate(): void;
};
/** The shortcuts that work from any app. An empty saveShortcut is switched off. */
export type ShortcutKey = 'copyShortcut' | 'shortcut' | 'saveShortcut' | 'mnemeShortcut';
/** A save Mneme keeps close, and since when. */
export type Clip = { id: string; at: number; /** several saves kept together as one card */ parts?: string[] };
/** What is on the clipboard, for the Shelf to offer. Private parts are already dots. */
export type Peek = { sig: string; kind: 'image' | 'link' | 'text'; text: string; thumb?: string; secret?: boolean; count?: number };
/** What rests on the screen: Bubble, Shelf, or nothing. */
export type Helper = 'pyxis' | 'mneme' | 'none';
export type Settings = { libraryPath: string; maskQuiet?: SecretKind[]; shortcut: string; canCopy: boolean; copyShortcut: string; saveShortcut: string; mnemeShortcut: string; /** every action's keys, by its id (keymap.ts) */ keys: Record<string, string>; taken: string[]; saveKeyNew: boolean; helper: Helper; mnemeKeep: number; alwaysOnTop: boolean; openAtLogin: boolean; version: string; libraryMissing: string | null; autoBackup: boolean; lastBackup: string | null; backupDir: string;
  showSmaller: boolean; dragAdds: boolean; /** 0 = never */ collectHours: number; trashDays: number; theme: 'default' | 'magma' | 'jade' | 'pink'; mode?: 'light' | 'dark' | 'system'; highContrast?: boolean; lite?: boolean; tourDone: boolean; widgetLocked: boolean; widgetMini: boolean; widgetCorner: boolean; setupDone: boolean; autoUpdate: boolean; /** how someone likes to write (noteprefs.ts) */ notes?: NotePrefs };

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

// What a collection sits in, its tags, its cover and its colour. Kept here so a dot or a cover looks the
// same wherever a collection's name is shown; each window hands over every new library as it arrives.
let info: Record<string, CollInfo> = {};
let infoKey = '{}';
let infoRev = 0; // goes up when anything about a collection changes, for what is remembered per save
let inside = new Map<string, string[]>(); // what sits in each, in the order the lists show it
let known: Library | null = null, byId: Map<string, Item> | null = null;
/** A save by its id, also one in the trash (that one has deletedAt). */
export function saveOf(id: string): Item | undefined {
  if (!byId) { byId = new Map(); for (const i of known?.trash || []) byId.set(i.id, i); for (const i of known?.items || []) byId.set(i.id, i); }
  return byId.get(id);
}
/** A save that is here, or a board: what a chip in a note says. */
export const titleAt = (id: string): string | undefined => known?.boards?.find((b) => b.id === id)?.title ?? known?.names?.[id];
export const savesNow = () => known?.items || [];
let deepOn = false, here: Current | null = null;
/** Does a collection show what is in the smaller ones inside it? A project always does: collections are all it holds. */
export const showsInside = (name: string) => deepOn || !!infoOf(name).project;
/** The collection new saves go into (Collect here). */
export const currentColl = () => here?.id ?? null;
/** Can a save be put in it by hand? Not in one that fills itself. */
export const takes = (name: string) => !infoOf(name).rule;
const READY_INFO: Record<string, CollInfo> = Object.fromEntries((R.READY as { id: string; name: string; rule: Rule }[]).map((r) => [r.id, { name: r.name, rule: r.rule }]));
/** The ready-made one with everything AI apps added. */
export const FROM_AI = 'smart-ai';
/** What an AI app may do with it: its own choice, or the one above it. Private above always wins. */
export function accessOf(name: string): Access { let a: Access = 'not_shared'; for (const c of chainOf(name)) { if (a === 'private') break; a = infoOf(c).access || a; } return a; }

export function takeLibrary(l: Library) {
  known = l; byId = null;
  info = { ...READY_INFO, ...l.info }; deepOn = !!l.deep; here = l.current || null;
  const key = `${deepOn} ${here?.id} ` + JSON.stringify(info) + l.collections.join('\n');
  if (key !== infoKey) {
    infoKey = key; infoRev++; inside = new Map();
    for (const c of l.collections) { const up = info[c]?.parent; if (up) inside.set(up, [...(inside.get(up) || []), c]); }
  }
  return l;
}
export const collectionsRev = () => infoRev;
export const infoOf = (name: string): CollInfo => info[name] || {};

// A collection is known by its id everywhere (item.collections, api calls). Anything on the screen goes through labelOf or pathOf.
export const labelOf = (name: string) => infoOf(name).name || name;
export const insideOf = (name: string): string[] => inside.get(name) || [];
/** From the project down to it. */
export function chainOf(name: string): string[] { const out = [name]; for (let up = infoOf(name).parent; up && out.length < 5; up = infoOf(up).parent) out.unshift(up); return out; }
/** "UI/UX Design - Components - Buttons" */
export const pathOf = (name: string) => chainOf(name).map(labelOf).join(' - ');
/** The same, without its own name. */
export const homeOf = (name: string) => chainOf(name).slice(0, -1).map(labelOf).join(' - ');
export const depthOf = (name: string) => chainOf(name).length - 1;
/** Itself, or somewhere inside it. */
export const isIn = (name: string, top: string) => name === top || chainOf(name).includes(top);
/** Can something be made inside it? */
export const canHold = (name: string) => chainOf(name).length < 5 && !infoOf(name).rule;

export const HUES: [string, string][] = [['Slate', '#8a8fa8'], ['Sand', '#c2a37a'], ['Sage', '#7fa892'], ['Violet', '#9a86c9'], ['Clay', '#b98a8a'], ['Sky', '#7f9fc4'], ['Moss', '#9aa37a'], ['Rose', '#c48aa6']];
// A collection's colour. Without one picked, its name decides, so it stays the same. A sub-collection wears its parent's;
// in a project each has its own, worked out from the project's.
export function collArt(name: string): string {
  if (name === UNSORTED) return '#5c6066';
  const { color, parent } = infoOf(name);
  if (!parent) return color || hueOf(labelOf(name));
  const top = chainOf(name)[0];
  return !infoOf(top).project ? collArt(parent) : color || stepped(collArt(top), insideOf(parent).indexOf(name));
}
/** The dot in front of its name. */
export function collDot(name: string): string {
  if (name === UNSORTED) return collArt(name);
  const top = chainOf(name)[0];
  return glow(collArt(name), top !== name && infoOf(top).project ? collArt(top) : undefined);
}
export const tagDot = (tag: string) => glow(hueOf(tag));
/** The colour a name gets by itself, always the same one. Tags have no other. */
export function hueOf(name: string): string {
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return HUES[h % HUES.length][1];
}

export const COLOR_SWATCHES: [string, string][] = [
  ['Black', '#0A0A0A'], ['White', '#FFFFFF'], ['Grey', '#8C8C8C'], ['Sand', '#E8C9A0'], ['Brown', '#8A5A3B'], ['Red', '#FB3748'], ['Orange', '#FF6B2C'],
  ['Yellow', '#F2E14C'], ['Green', '#1FC16B'], ['Teal', '#22D3BB'], ['Blue', '#335CFF'], ['Navy', '#1E2B6E'], ['Purple', '#7D52F4'], ['Pink', '#FF4FA3']
];

export function sourceOf(item: Item) {
  if (item.media) return item.media === 'video' ? 'Video' : 'Sound';
  if (item.kind === 'image') return 'Screenshot';
  const s = (item.site || '').toLowerCase();
  if (s.includes('pinterest')) return 'Pinterest';
  if (s.includes('dribbble')) return 'Dribbble';
  if (s.includes('behance')) return 'Behance';
  if (s === 'x.com' || s.includes('twitter')) return 'X';
  return 'Web';
}
export const SOURCE_META: Record<string, [string, string]> = {
  Pinterest: ['P', '#E60023'], Dribbble: ['D', '#EA4C89'], Behance: ['Bē', '#1769FF'], X: ['X', '#0A0A0A'], Screenshot: ['✂', '#16804A'], Video: ['V', '#7A4FD0'], Sound: ['S', '#B4497A'], Web: ['W', '#5C5C5C']
};
