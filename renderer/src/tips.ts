// Tooltips, the Linear way, for every `title` in the window.
//
// - The first tooltip waits 1.2 s, so it never gets in the way of someone who
//   knows where they're going.
// - Once one has shown, moving onto another control shows its tooltip at once:
//   the person is learning what each thing does. A short pause off any control
//   (WARM) and the next one waits 1.2 s again.
// - A shortcut at the end of a title, in brackets, is drawn as keys:
//   'Settings (Ctrl ,)', 'Change collections (L)', 'Go to inbox (G then I)'.
// - A title that only repeats text you can already read in full shows nothing;
//   it appears only when that text is cut off with "…".
// - What an element stands for (data-tip-list: the names behind "Serif +2") shows without any wait, on pointing and on
//   reaching it with the keyboard (Himang, 2026-12-29: "dont add any delay for the hover interaction").
//
// The native title is kept on the element (so screen readers and focus still
// have it) and only lifted off while the pointer is over it, so Windows' own
// yellow tooltip never shows as well. Not in the widget: its window is only as
// big as the P, so a tooltip there would be clipped. The Shelf has only the lists.
const FIRST = 1200;
const WARM = 600;
const GAP = 8;
const EDGE = 8;

let tip: HTMLDivElement | null = null;
let target: HTMLElement | null = null;
let text = '';
let which = '[title], [data-pd-tip], [data-tip-list]';
let timer = 0;
let open = false;
let lastHide = 0;
let quiet = false; // pressed or scrolled: stay hidden until the pointer moves to another control

const KEYS = /^(?:ctrl|shift|alt|win|esc|enter|tab|delete|del|space|backspace|then|[a-z0-9]|[,./?;'[\]\\`=+\-←→↑↓]|f\d{1,2})$/i;

export function splitShortcut(s: string): { label: string; keys: string[] | null } {
  const m = /^(.*\S)\s+\(([^()]+)\)$/.exec(s.trim());
  if (!m) return { label: s, keys: null };
  const keys = m[2].trim().split(/\s+/);
  return keys.length && keys.every((k) => KEYS.test(k)) ? { label: m[1], keys } : { label: s, keys: null };
}

function el() {
  if (tip) return tip;
  tip = document.createElement('div');
  tip.setAttribute('aria-hidden', 'true');
  tip.className = 'pd-tip pointer-events-none fixed left-0 top-0 z-[2147483647] flex w-max max-w-[min(320px,calc(100vw-16px))] items-center gap-2 rounded-[10px] border border-foreground/10 bg-popover px-2.5 py-1.5 text-[13px] leading-[18px] text-popover-foreground shadow-lg ring-1 ring-black/50';
  tip.hidden = true;
  document.body.appendChild(tip);
  return tip;
}

/** Names with their colours, one under the other. */
function fillList(node: HTMLDivElement, list: [string, string][]) {
  node.className = node.className.replace('items-center gap-2', 'flex-col gap-1.5');
  for (const [name, art] of list) {
    const row = document.createElement('span'), dot = document.createElement('span'), l = document.createElement('span');
    row.className = 'flex min-w-0 items-center gap-2'; dot.className = 'size-2.5 flex-none rounded-full'; dot.style.background = art || 'transparent';
    l.className = `min-w-0 [overflow-wrap:anywhere] ${art ? '' : 'text-muted-foreground'}`; l.textContent = name; row.append(dot, l); node.appendChild(row);
  }
}
const LIST = 'list:';
function fill(node: HTMLDivElement, s: string) {
  node.replaceChildren();
  if (s.startsWith(LIST)) { fillList(node, JSON.parse(s.slice(LIST.length))); return; }
  node.className = node.className.replace('flex-col gap-1.5', 'items-center gap-2');
  const { label, keys } = splitShortcut(s);
  const l = document.createElement('span');
  l.className = 'min-w-0 [overflow-wrap:anywhere]';
  l.textContent = label;
  node.appendChild(l);
  if (!keys) return;
  const g = document.createElement('span');
  g.className = 'flex flex-none items-center gap-1';
  for (const k of keys) {
    const b = document.createElement('span');
    if (k.toLowerCase() === 'then') { b.className = 'px-0.5 text-[12px] text-muted-foreground'; b.textContent = 'then'; }
    else { b.className = 'inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-[5px] bg-foreground/10 px-[6px] text-[11px] font-medium text-muted-foreground'; b.textContent = k; }
    g.appendChild(b);
  }
  node.appendChild(g);
}

function place(node: HTMLDivElement, t: HTMLElement) {
  const r = t.getBoundingClientRect();
  const w = node.offsetWidth, h = node.offsetHeight;
  const vw = document.documentElement.clientWidth, vh = document.documentElement.clientHeight;
  // data-tip-side='right': beside the control, for a column of icons (a tooltip below would cover the next one).
  if (t.dataset.tipSide === 'right' && r.right + GAP + w <= vw - EDGE) {
    node.style.transform = `translate(${Math.round(r.right + GAP)}px, ${Math.round(Math.min(Math.max(EDGE, r.top + r.height / 2 - h / 2), vh - EDGE - h))}px)`;
    return;
  }
  let top = r.bottom + GAP;
  if (top + h > vh - EDGE) top = Math.max(EDGE, r.top - GAP - h);
  const left = Math.min(Math.max(EDGE, r.left + r.width / 2 - w / 2), vw - EDGE - w);
  node.style.transform = `translate(${Math.round(left)}px, ${Math.round(top)}px)`;
}

// Text that's fully visible already doesn't need a tooltip repeating it.
function needed(t: HTMLElement, s: string) {
  if (s.startsWith(LIST)) return true;
  if (splitShortcut(s).keys) return true;
  const own = (t.innerText || '').replace(/\s+/g, ' ').trim();
  if (!own || own !== s.replace(/\s+/g, ' ').trim()) return true;
  const boxes = [t, ...Array.from(t.querySelectorAll<HTMLElement>('*')).slice(0, 24)];
  return boxes.some((b) => b.scrollWidth > b.clientWidth + 1 || b.scrollHeight > b.clientHeight + 1);
}

function show() {
  if (!target || !text || quiet || !target.isConnected) return;
  if (!needed(target, text)) return;
  const node = el();
  const warm = open || performance.now() - lastHide < WARM;
  fill(node, text);
  node.hidden = false;
  place(node, target);
  node.classList.remove('pd-tip-in');
  const list = text.startsWith(LIST); node.style.animation = list ? 'none' : ''; // there at once, no fade either
  if (!warm && !list) { void node.offsetWidth; node.classList.add('pd-tip-in'); }
  open = true;
}

function hide() {
  window.clearTimeout(timer);
  if (open) lastHide = performance.now();
  open = false;
  if (tip) tip.hidden = true;
}

function lift(t: HTMLElement) {
  if (t.dataset.tipList) return LIST + t.dataset.tipList;
  const s = t.getAttribute('title');
  if (s) { t.dataset.pdTip = s; t.removeAttribute('title'); }
  return t.dataset.pdTip || '';
}

function restore(t: HTMLElement | null) {
  if (!t) return;
  const s = t.dataset.pdTip;
  delete t.dataset.pdTip;
  // React may have set a new title while it was hovered; that one wins.
  if (s && !t.hasAttribute('title')) t.setAttribute('title', s);
}

function leave() {
  hide();
  restore(target);
  target = null;
  text = '';
  quiet = false;
}

function onOver(e: PointerEvent) {
  if (e.pointerType === 'touch') return;
  const t = (e.target as Element | null)?.closest?.<HTMLElement>(which) || null;
  if (t === target) return;
  const wasOpen = open;
  hide();
  if (wasOpen) lastHide = performance.now();
  restore(target);
  quiet = false;
  target = t;
  text = t ? lift(t) : '';
  if (!t || !text) return;
  if (text.startsWith(LIST)) { show(); return; }
  const warm = wasOpen || performance.now() - lastHide < WARM;
  timer = window.setTimeout(show, warm ? 0 : FIRST);
}

function onOut(e: PointerEvent) {
  if (!target) return;
  const to = e.relatedTarget as Node | null;
  if (to && target.contains(to)) return;
  if (!to) leave(); // left the window
}

function hush() {
  if (!target) return;
  hide();
  quiet = true;
}

// The keyboard reaches a list: the same, at once, until it moves on.
function onFocus(e: FocusEvent) {
  const t = (e.target as Element | null)?.closest?.<HTMLElement>('[data-tip-list]');
  if (!t || !t.matches(':focus-visible')) return;
  leave(); target = t; text = lift(t); show();
}
function onBlur() { if (target?.dataset.tipList && !target.matches(':hover')) leave(); }

export function installTips(only?: string) {
  if (only) which = only;
  if ((window as unknown as { __pdTips?: boolean }).__pdTips) return;
  (window as unknown as { __pdTips?: boolean }).__pdTips = true;
  document.addEventListener('pointerover', onOver, true);
  document.addEventListener('pointerout', onOut, true);
  document.addEventListener('pointerdown', hush, true);
  document.addEventListener('keydown', hush, true);
  document.addEventListener('wheel', hush, { capture: true, passive: true });
  document.addEventListener('scroll', hush, true);
  document.addEventListener('focusin', onFocus);
  document.addEventListener('focusout', onBlur);
  window.addEventListener('blur', leave);
}
