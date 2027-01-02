// How boards look and behave, for every board and every window.
import * as React from 'react';
export type BoardPrefs = { snap: boolean; back: 'dots' | 'grid' | 'plain'; films: boolean; scale: 1 | 2 | 3; map: boolean };
const KEY = 'pd-board', FIRST: BoardPrefs = { snap: true, back: 'dots', films: false, scale: 2, map: true };
const read = (): BoardPrefs => { try { return { ...FIRST, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { return FIRST; } };
let now = read(); const told = new Set<() => void>();
window.addEventListener('storage', (e) => { if (e.key === KEY) { now = read(); told.forEach((f) => f()); } });
export const prefsNow = () => now;
export function setPrefs(p: Partial<BoardPrefs>) { now = { ...now, ...p }; try { localStorage.setItem(KEY, JSON.stringify(now)); } catch { /* ignore */ } told.forEach((f) => f()); }
export const usePrefs = () => React.useSyncExternalStore((f) => { told.add(f); return () => { told.delete(f); }; }, () => now);
