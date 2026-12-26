// The sensitive-text check, shared with main (lib/sensitive.js is the one copy of the rules).
// @ts-expect-error plain CommonJS file, bundled by Vite (see commonjsOptions in vite.config.mts)
import S from '../../lib/sensitive.js';
import type { Item, SecretKind } from './api';

export const maskText: (text: string) => string = S.maskText;
export const kindsIn: (...texts: (string | null | undefined)[]) => SecretKind[] = S.kindsIn;
export const describe: (kinds: SecretKind[] | undefined) => string = S.describe;
/** Text as it should be shown for this save: secrets as dots while it's masked. */
export const shown = (it: Pick<Item, 'masked'> & Partial<Pick<Item, 'kind' | 'text'>>, text: string | null | undefined, reveal = false) => (!text ? '' : !it.masked || reveal ? text : words(it, text) ? DOTS : maskText(text));
/** A masked note with nothing recognised in it is hidden whole (lib/notes.js), so its first line can't stand in for a title either. */
const DOTS = '••••••••';
const words = (it: Partial<Pick<Item, 'kind' | 'text'>>, text: string) => it.kind === 'note' && !!it.text && it.text.includes(text.replace(/…$/, '').trim()) && !S.findSecrets(it.text).length;
/** Where the secrets are in a text: [{ kind, start, end }], sorted. */
export const findSecrets: (text: string) => { kind: SecretKind; start: number; end: number }[] = S.findSecrets;
