// The collections in the sidebar are a tree for the keyboard and for screen readers: up and down go along the rows,
// right opens one or goes into it, left closes it or goes out to what it sits in.
import type * as React from 'react';
import { infoOf, insideOf } from './api';

export function collTreeKeys(e: React.KeyboardEvent<HTMLElement>, on: { shutAt: (c: string) => boolean; fold: (c: string, shut: boolean) => void; rename: (c: string) => boolean; remove: (c: string) => boolean }) {
  const here = (e.target as HTMLElement).closest<HTMLElement>('[data-row-coll]'); if (!here) return;
  const c = here.dataset.rowColl!, rows = [...e.currentTarget.querySelectorAll<HTMLElement>('[data-row-coll]')], k = rows.indexOf(here);
  const to = (r?: HTMLElement) => { r?.focus(); }, row = (name?: string) => rows.find((r) => r.dataset.rowColl === name);
  const kids = insideOf(c).length > 0 && here.hasAttribute('aria-expanded'), shut = on.shutAt(c);
  if (e.altKey || e.metaKey || (e.ctrlKey && e.key !== 'Delete')) return;
  if (e.key === 'ArrowDown') to(rows[k + 1]);
  else if (e.key === 'ArrowUp') to(rows[k - 1]);
  else if (e.key === 'Home') to(rows[0]);
  else if (e.key === 'End') to(rows.at(-1));
  else if (e.key === 'ArrowRight') { if (kids && shut) on.fold(c, false); else if (kids) to(rows[k + 1]); }
  else if (e.key === 'ArrowLeft') { if (kids && !shut) on.fold(c, true); else to(row(infoOf(c).parent)); }
  else if (!on.rename(c) && !on.remove(c)) return;
  e.preventDefault(); e.stopPropagation();
}
