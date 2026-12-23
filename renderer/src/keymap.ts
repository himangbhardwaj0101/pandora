// The shortcuts as they are now, for whoever listens for one or writes one down. The list is lib/actions.json; what
// was picked lives in main (lib/keys.js), which also decides what is allowed and tells every window of a change.
import * as React from 'react';
import { MAC } from './os';
import LIST from '../../lib/actions.json';
import type { Helper } from './api';

export type Place = 'win' | 'app' | 'save' | 'shelf';
export type Action = { id: string; in: Place; for?: Helper[]; group?: string; name: string; note?: string; keys: string };
export const ACTIONS = LIST as Action[];
export const actionsFor = (h?: Helper) => ACTIONS.filter((a) => !a.for || !h || a.for.includes(h));
export const actionOf = (id: string, h?: Helper) => ACTIONS.find((a) => a.id === id && (!a.for || !h || a.for.includes(h))) || ACTIONS.find((a) => a.id === id)!;

let map: Record<string, string> = Object.fromEntries(ACTIONS.map((a) => [a.id, a.keys]));
const told = new Set<() => void>();
export const keysNow = () => map;
export function keysAre(next?: Record<string, string>) { if (next) { map = next; for (const f of told) f(); } }
/** Follows the shortcuts: a component that writes one down draws itself again when it changes. */
export const useKeys = () => React.useSyncExternalStore((f) => { told.add(f); return () => { told.delete(f); }; }, () => map);
const bridge = (window as unknown as { pandora?: { getSettings?: () => Promise<{ keys?: Record<string, string> }>; onKeys?: (fn: (m: Record<string, string>) => void) => void } }).pandora;
bridge?.onKeys?.(keysAre);
bridge?.getSettings?.().then((s) => keysAre(s.keys)).catch(() => {});

const SAY: Record<string, string> = { Up: '↑', Down: '↓', Left: '←', Right: '→', Delete: 'Del', PageUp: 'Page Up', PageDown: 'Page Down', ...(MAC ? { Ctrl: '⌘', Alt: '⌥', Shift: '⇧', Delete: '⌫', Backspace: '⌫', Enter: 'Return' } : {}) };
/** One cap per key. The arrows are drawn when they stand alone, and named next to other keys. */
export const caps = (acc: string) => { const l = acc.split('+'); return l.map((k) => (!MAC && l.length > 1 && /^(Up|Down|Left|Right)$/.test(k) ? k : SAY[k] || k.replace(/^num/, 'Num '))); };
export const said = (acc: string) => caps(acc).join(' ');
/** "Settings (Ctrl ,)", or only "Settings" when it has no keys. */
export const tip = (text: string, id: string) => (map[id] ? `${text} (${said(map[id])})` : text);

const NAMED: Record<string, string> = { ArrowUp: 'Up', ArrowDown: 'Down', ArrowLeft: 'Left', ArrowRight: 'Right', ' ': 'Space', Delete: 'Delete', Insert: 'Insert', Home: 'Home', End: 'End', PageUp: 'PageUp', PageDown: 'PageDown', Backspace: MAC ? 'Delete' : 'Backspace', Enter: 'Enter' }; // the key above Return on a Mac is Delete
const MARKS: Record<string, string> = { Comma: ',', Period: '.', Slash: '/', Semicolon: ';', Quote: "'", BracketLeft: '[', BracketRight: ']', Backslash: '\\', Minus: '-', Equal: '=', Backquote: '`' };
/** What somebody presses, as it is written: "Ctrl+Alt+Down" (on a Mac, Ctrl is ⌘ and its own Control key isn't used). null while only Ctrl, Alt or Shift is down; '' for a key that can't be used. */
export function pressed(e: KeyboardEvent): string | null {
  if (['Control', 'Shift', 'Alt', 'Meta', 'AltGraph'].includes(e.key)) return null;
  const ctrl = MAC ? e.metaKey : e.ctrlKey, other = MAC ? e.ctrlKey : e.metaKey, cmd = ctrl || e.altKey, digit = /^(Digit|Numpad)(\d)$/.exec(e.code);
  let k = NAMED[e.key] || (/^F\d+$/.test(e.key) ? e.key : ''), shift = e.shiftKey;
  if (!k && digit && (cmd || /^\d$/.test(e.key))) k = digit[1] === 'Numpad' ? `num${digit[2]}` : digit[2];
  if (!k && /^[a-z]$/i.test(e.key)) k = e.key.toUpperCase();
  if (!k && cmd) k = MARKS[e.code] || /^Key([A-Z])$/.exec(e.code)?.[1] || '';
  if (!k && !cmd && /^[!-~]$/.test(e.key) && e.key !== '+') { k = e.key; shift = false; } // "?" is itself, wherever it sits on the keyboard
  return k && !other ? [ctrl && 'Ctrl', e.altKey && 'Alt', shift && 'Shift', k].filter(Boolean).join('+') : '';
}
const strong = (acc: string) => /^(Ctrl|Alt)\+/.test(acc) || /(^|\+)F\d+$/.test(acc);
/** These keys are this action's. While someone types, only ones that type nothing count. */
export function hits(e: KeyboardEvent, id: string, typing = false) {
  const acc = pressed(e);
  if (!acc || (typing && !strong(acc))) return false;
  if (map[id] === acc) return true;
  // Backspace deletes as well, for as long as Delete does and nothing else has it.
  return acc === 'Backspace' && map[id] === 'Delete' && !Object.values(map).includes('Backspace');
}
