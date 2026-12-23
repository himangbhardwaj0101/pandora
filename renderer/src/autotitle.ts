// Cut-off text always has a way to read the rest. When a name ends in "…"
// (Tailwind's truncate, or any text-overflow: ellipsis), hovering it shows the
// full text as a tooltip. Works for every screen, so new code gets it for free.
// Sentences shouldn't be cut at all: they wrap (docs/any-window-size.md).
const MARK = 'data-auto-title';
function cut(el: HTMLElement) { return el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1; }
function ellipsis(from: Element | null): HTMLElement | null {
  for (let e = from as HTMLElement | null, i = 0; e && i < 4; e = e.parentElement, i++) {
    if (e.nodeType === 1 && getComputedStyle(e).textOverflow === 'ellipsis') return e;
  }
  return null;
}
// Cards passing under a resting pointer aren't being read: looking each one up would slow the scroll down.
let scrolled = 0;
document.addEventListener('scroll', () => { scrolled = performance.now(); }, { capture: true, passive: true });
document.addEventListener('pointerover', (ev) => {
  if (performance.now() - scrolled < 120) return;
  const el = ellipsis(ev.target as Element); if (!el) return;
  if (el.hasAttribute('title') && !el.hasAttribute(MARK)) return; // the code already set one
  if (el.closest('[title]:not([' + MARK + '])')) return; // a parent already explains it
  const text = (el.textContent || '').trim();
  if (cut(el) && text) { el.title = text; el.setAttribute(MARK, ''); }
  else if (el.hasAttribute(MARK)) { el.removeAttribute('title'); el.removeAttribute(MARK); }
}, true);
document.documentElement.setAttribute('data-auto-title', '');
