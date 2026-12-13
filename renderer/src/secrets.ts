// The sensitive-text check, shared with main (lib/sensitive.js is the one copy of the rules).
// @ts-expect-error plain CommonJS file, bundled by Vite (see commonjsOptions in vite.config.mts)
import S from '../../lib/sensitive.js';
import type { Item, SecretKind } from './api';

export const maskText: (text: string) => string = S.maskText;
export const kindsIn: (...texts: (string | null | undefined)[]) => SecretKind[] = S.kindsIn;
export const describe: (kinds: SecretKind[] | undefined) => string = S.describe;
/** Text as it should be shown for this save: secrets as dots while it's masked. */
export const shown = (it: Pick<Item, 'masked'>, text: string | null | undefined, reveal = false) => (text && it.masked && !reveal ? maskText(text) : text || '');
/** Where the secrets are in a text: [{ kind, start, end }], sorted. */
export const findSecrets: (text: string) => { kind: SecretKind; start: number; end: number }[] = S.findSecrets;
