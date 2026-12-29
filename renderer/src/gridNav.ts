// Arrow keys in grids of cards (the gallery, Trash, collections): move to the
// nearest card in that direction on screen. Works on the masonry columns,
// where "down" isn't simply the next card in the list, and on whatever part
// of a long gallery is drawn at the moment. Home/End go to the first/last card.
// Cards opt in with data-grid-cell on their main button.
const SEL = '[data-grid-cell]';

function pick(from: HTMLElement, key: string): HTMLElement | null {
  const grid = from.closest('[data-grid]') || document;
  const cells = [...grid.querySelectorAll<HTMLElement>(SEL)].filter((c) => c.getClientRects().length && !c.closest('[inert],[data-away],[aria-hidden="true"]'));
  if (key === 'Home') return cells[0] || null;
  if (key === 'End') return cells[cells.length - 1] || null;
  const a = from.getBoundingClientRect();
  const ax = a.left + a.width / 2, ay = a.top + a.height / 2;
  let best: HTMLElement | null = null, score = Infinity;
  for (const c of cells) {
    if (c === from) continue;
    const b = c.getBoundingClientRect();
    const bx = b.left + b.width / 2, by = b.top + b.height / 2;
    const dx = bx - ax, dy = by - ay;
    // Must lie in that direction; prefer cards in the same column/row, then the closest.
    let along: number, across: number;
    if (key === 'ArrowRight') { if (b.left < a.right - 4 || dx <= 0) continue; along = dx; across = Math.max(0, Math.abs(dy) - (a.height + b.height) / 2); }
    else if (key === 'ArrowLeft') { if (b.right > a.left + 4 || dx >= 0) continue; along = -dx; across = Math.max(0, Math.abs(dy) - (a.height + b.height) / 2); }
    else if (key === 'ArrowDown') { if (b.top < a.bottom - 4 || dy <= 0) continue; along = dy; across = Math.abs(dx); }
    else { if (b.bottom > a.top + 4 || dy >= 0) continue; along = -dy; across = Math.abs(dx); }
    const s = along + across * 3;
    if (s < score) { score = s; best = c; }
  }
  return best;
}

export function onGridKey(e: KeyboardEvent) {
  if (!['ArrowRight', 'ArrowLeft', 'ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key) || e.altKey || e.ctrlKey || e.metaKey) return;
  const from = (document.activeElement as HTMLElement | null)?.closest<HTMLElement>(SEL);
  if (!from) return;
  const to = pick(from, e.key);
  e.preventDefault();
  if (!to) return;
  to.focus({ preventScroll: true });
  to.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
}

let on = false;
export function useGridKeys() {
  if (on || typeof document === 'undefined') return;
  on = true;
  document.addEventListener('keydown', onGridKey);
}
