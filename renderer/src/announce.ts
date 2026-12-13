// Screen reader announcements (Narrator, NVDA). A live region only speaks when
// its text changes after it is already on the page, so every window keeps two
// hidden regions from the start, and toasts, the drop pill and the widget's
// pills put their words here instead of relying on a region that appears with them.
let regions: { polite: HTMLElement; assertive: HTMLElement } | null = null;
function make(level: 'polite' | 'assertive') {
  const el = document.createElement('div');
  el.setAttribute('aria-live', level);
  el.setAttribute('aria-atomic', 'true');
  if (level === 'assertive') el.setAttribute('role', 'alert');
  el.className = 'sr-only';
  el.dataset.pdAnnounce = level;
  document.body.appendChild(el);
  return el;
}
function ensure() {
  if (!regions || !regions.polite.isConnected) regions = { polite: make('polite'), assertive: make('assertive') };
  return regions;
}
let last = '';
let lastAt = 0;
export function announce(text: string | null | undefined, urgent = false) {
  const t = (text || '').replace(/\s+/g, ' ').trim();
  if (!t) return;
  const now = Date.now();
  if (t === last && now - lastAt < 1500) return; // the same words twice in a row read once
  last = t; lastAt = now;
  const el = ensure()[urgent ? 'assertive' : 'polite'];
  el.textContent = '';
  // A fresh text node on the next frame, so the same message twice is still read.
  window.setTimeout(() => { el.textContent = t; }, 60);
}
if (typeof document !== 'undefined') {
  if (document.body) ensure(); else document.addEventListener('DOMContentLoaded', ensure, { once: true });
}
