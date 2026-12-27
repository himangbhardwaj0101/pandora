// The check for private things, shared with main (lib/sensitive.js is the one copy of the rules).
// @ts-expect-error plain CommonJS file, bundled by Vite (see commonjsOptions in vite.config.mts)
import S from '../../lib/sensitive.js';
import type { Item, SecretKind } from './api';

type Opt = { bare?: string[]; sure?: boolean };
/** Something private in a save. Its id stays the same for the same words. */
export type Part = { kind: SecretKind; id: string; value: string };
export const KINDS: Record<SecretKind, { a: string; name: string; many?: string; ask?: boolean; keep?: number }> = S.KINDS;
export const maskText: (text: string, opt?: Opt) => string = S.maskText;
export const describe: (kinds: SecretKind[] | undefined) => string = S.describe;
export const dots: (value: string, kind: SecretKind) => string = S.dots;
export const partsOf: (it: Pick<Item, 'kind' | 'text' | 'title' | 'url' | 'comments'>) => Part[] = S.partsOf;
/** Where the private things are in a text: [{ kind, start, end }], sorted. */
export const findSecrets: (text: string, opt?: Opt) => { kind: SecretKind; start: number; end: number }[] = S.findSecrets;
/** Text as it should be shown for this save: private things as dots while it's masked. */
export const shown = (it: Pick<Item, 'masked'> & Partial<Pick<Item, 'kind' | 'text' | 'bare' | 'whole'>>, text: string | null | undefined, reveal = false) => (!text ? '' : !it.masked || reveal ? text : words(it, text) ? DOTS : maskText(text, { bare: it.bare }));
/** A note that is hidden whole (lib/notes.js) can't show its first line as a title either. */
const DOTS = '••••••••';
const words = (it: Parameters<typeof shown>[0], text: string) => !!it.text && S.isWhole(it) && it.text.includes(text.replace(/…$/, '').trim());

// ---- what Pandora has asked about ----
let quiet: SecretKind[] = [];
const watchers = new Set<() => void>();
const be = (l: SecretKind[] | undefined) => { quiet = l || []; watchers.forEach((f) => f()); };
window.pandora?.getSettings?.().then((s) => be(s?.maskQuiet)).catch(() => {});
window.pandora?.onMaskQuiet?.(be);
/** The kinds Pandora no longer asks about, for Settings and "Don't ask about …". */
export const quietNow = () => quiet;
export const watchQuiet = (f: () => void) => { watchers.add(f); return () => { watchers.delete(f); }; };
export const setQuiet = (kind: SecretKind, on: boolean) => { be(on ? [...new Set([...quiet, kind])] : quiet.filter((k) => k !== kind)); window.pandora?.setSetting?.('maskQuiet', quiet).catch(() => {}); };

const tally = (l: Part[]) => { const n: Partial<Record<SecretKind, number>> = {}; for (const p of l) n[p.kind] = (n[p.kind] || 0) + 1; return n; };
const told = new Map<string, { ids: string[]; n: Partial<Record<SecretKind, number>> }>();
/** Nothing in this save is news any more. */
export const wasAsked = (it: Item) => { const l = partsOf(it); told.set(it.id, { ids: l.map((p) => p.id), n: tally(l) }); };
/** What the popover for this save would be about. Only news: a password that is still being typed is one password. */
export function askAbout(it: Item | null | undefined): Part[] {
  if (!it || it.whole || it.masked === false || !it.sensitive?.length) return [];
  const all = partsOf(it), had = told.get(it.id), n = tally(all);
  return all.filter((p) => !quiet.includes(p.kind) && !had?.ids.includes(p.id) && (n[p.kind] || 0) > (had?.n[p.kind] || 0));
}
