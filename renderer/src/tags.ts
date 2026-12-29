// People read "labels" everywhere; in the code and in pandora.json they are tags.
// Tags say what a save is; collections say where it belongs. A collection can have tags too, and then every save in
// it counts as having them, so there is one list of tags and a tag always finds everything it is about.
// @ts-expect-error plain CommonJS file, bundled by Vite (see commonjsOptions in vite.config.mts)
import T from '../../lib/tags.js';
import { collectionsRev, infoOf, type Item } from './api';

export const TAG_LEN: number = T.TAG_LEN;
export const SAVE_TAGS: number = T.SAVE_TAGS;
export const COLL_TAGS: number = T.COLL_TAGS;
export const cleanTag: (t: string) => string = T.cleanTag;
export const cleanTags: (list: string[], max?: number) => string[] = T.cleanTags;

// Worked out once per save (a changed save arrives as a new object), and again when a collection changes.
const NONE: string[] = [];
const cache = new WeakMap<Item, { rev: number; tags: string[] }>();
/** A save's own tags, then the ones its collections give it. */
export function tagsOf(i: Item): string[] {
  const rev = collectionsRev(), had = cache.get(i);
  if (had && had.rev === rev) return had.tags;
  const more = i.collections.flatMap((c) => infoOf(c).tags || NONE);
  const tags = more.length ? [...new Set([...(i.tags || NONE), ...more])] : i.tags || NONE;
  cache.set(i, { rev, tags });
  return tags;
}
/** The tags a save only has through a collection, and which one. */
export const tagsFromCollections = (i: Item) => tagsOf(i).filter((t) => !i.tags?.includes(t)).map((tag) => ({ tag, from: i.collections.find((c) => infoOf(c).tags?.includes(tag))! }));

export type TagList = { /** the most used first */ list: string[]; n: Map<string, number> };
const lists = new WeakMap<Item[], { rev: number; collections: string[]; out: TagList }>();
/** Every tag there is and how many saves have it, counted once per list of saves. */
export function tagList(all: Item[], collections: string[]): TagList {
  const rev = collectionsRev(), had = lists.get(all);
  if (had && had.rev === rev && had.collections === collections) return had.out;
  const n = new Map<string, number>();
  for (const i of all) for (const t of tagsOf(i)) n.set(t, (n.get(t) || 0) + 1);
  for (const c of collections) for (const t of infoOf(c).tags || NONE) if (!n.has(t)) n.set(t, 0);
  const out = { list: [...n.keys()].sort((a, b) => n.get(b)! - n.get(a)! || a.localeCompare(b)), n };
  lists.set(all, { rev, collections, out });
  return out;
}

// Pressing a tag anywhere shows what has it; the gallery is the one that listens.
let shower: ((tag: string) => void) | null = null;
export const showTag = (tag: string) => shower?.(tag);
export function whenTagShown(fn: (tag: string) => void) { shower = fn; return () => { if (shower === fn) shower = null; }; }
