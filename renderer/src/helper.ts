// Which one waits on the screen: the Shelf, Bubble, or nothing. Only the chosen one is named, shown or offered
// anywhere, apart from the places where you choose (Himang, 2026-12-23). The window is opened with it, so the
// other one never shows for a moment, and main says so again when it changes.
import * as React from 'react';
import type { Helper } from './api';

let now = (new URLSearchParams(location.search).get('helper') || 'none') as Helper;
const listeners = new Set<() => void>();
export function helperIs(h: Helper) { if (h === now) return; now = h; listeners.forEach((f) => f()); }
const subscribe = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f); }; };
export const helperNow = () => now;
export const useHelper = () => React.useSyncExternalStore(subscribe, () => now);
/** The page that goes with it. */
export const pageOf = (h: Helper): 'shelf' | 'bubble' | null => (h === 'mneme' ? 'shelf' : h === 'pyxis' ? 'bubble' : null);
