// How someone likes to write (Settings, Notes), for every window that shows a note. main keeps it and tells each
// window of a change; localStorage only keeps the first note from being drawn the old way for a moment.
import * as React from 'react';
// @ts-expect-error plain CommonJS file, bundled by Vite (see commonjsOptions in vite.config.mts)
import P from '../../lib/noteprefs.js';

/** A button of the formatting bar. */
export type ToolId = 'b' | 'i' | 'u' | 's' | 'mark' | 'code' | 'link' | 'head' | 'dots' | 'nums' | 'quote' | 'block';
export type First = { under: 'u' | 's'; list: 'dots' | 'nums' | 'list'; head: 'large' | 'medium' | 'small'; block: 'quote' | 'code' | 'block' };
export type NotePrefs = { mark: string; bar: boolean; /** what shows by selected words */ style: 'bar' | 'dial'; /** only the letters that were picked are dressed, not the whole of their words */ exact: boolean; /** every button, in order */ tools: ToolId[]; /** the ones left out */ off: ToolId[]; size: 's' | 'm' | 'l'; font: 'sans' | 'serif' | 'mono'; done: 'bottom' | 'stay' | 'hide'; /** what a plain click on each part of the dial does */ first: First; spell: boolean; /** the line that says an AI app wrote a note */ writer: boolean; /** the saves a note points at, under it */ sources: boolean };
const tidy: (p: unknown) => NotePrefs = P.tidyPrefs;
export const TOOL_IDS: ToolId[] = P.TOOLS;
export const shownTools: (p: NotePrefs) => ToolId[] = P.shownTools;
export const movedTools: (p: NotePrefs, shown: ToolId[]) => ToolId[] = P.movedTools;
const before = () => { try { return JSON.parse(localStorage.getItem('pd-notes') || 'null'); } catch { return null; } };
let now = tidy(before());
const told = new Set<() => void>();
function paint() {
  const h = document.documentElement;
  if (now.mark === 'theme') h.style.removeProperty('--pd-mark'); else h.style.setProperty('--pd-mark', now.mark);
  h.dataset.noteSize = now.size; h.dataset.noteFont = now.font;
}
function be(p: unknown) {
  const next = tidy(p); if (JSON.stringify(next) === JSON.stringify(now)) return;
  now = next; try { localStorage.setItem('pd-notes', JSON.stringify(now)); } catch { /* ignore */ }
  paint(); told.forEach((f) => f());
}
export const notePrefs = () => now;
export const useNotePrefs = () => React.useSyncExternalStore((f) => { told.add(f); return () => { told.delete(f); }; }, () => now);
let keep = 0;
export function setNotePrefs(patch: Partial<NotePrefs>) { be({ ...now, ...patch }); window.clearTimeout(keep); keep = window.setTimeout(() => { window.pandora?.setSetting?.('notes', now).catch(() => {}); }, 150); } // a colour being dragged is many changes
/** A list's items in the order they are kept. */
export const inOrder = <T extends { done: boolean }>(items: T[]): T[] => P.inOrder(items, now.done);
paint();
window.pandora?.getSettings?.().then((s) => { if (s?.notes) be(s.notes); }).catch(() => {});
window.pandora?.onNotes?.(be);
