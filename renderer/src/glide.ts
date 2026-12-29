// A mouse wheel moves things in steps of a hundred pixels or so. Here they glide to where they are going instead.
// A touchpad already sends small steps, so it is left alone. On a Mac everything is: macOS smooths a wheel by itself, and
// there a quick swipe on the touchpad can look just like a wheel.
import { MAC } from './os';

type Way = 'scrollLeft' | 'scrollTop';
type Going = { to: number; at: number; raf: number; last: number };
const going = new WeakMap<Element, Going>();
const still = matchMedia('(prefers-reduced-motion: reduce)');

type Wheel = WheelEvent & { wheelDeltaY?: number };
const stepOf = (n: Wheel, page: number) => (n.deltaMode === 1 ? n.deltaY * 33 : n.deltaMode === 2 ? n.deltaY * page : n.deltaY);
const notched = (n: Wheel, step: number) => !MAC && (n.deltaMode !== 0 || (Math.abs(step) >= 40 && !!n.wheelDeltaY && n.wheelDeltaY % 120 === 0));
const endOf = (el: Element, way: Way) => (way === 'scrollLeft' ? el.scrollWidth - el.clientWidth : el.scrollHeight - el.clientHeight);
const stop = (el: Element) => { const g = going.get(el); if (g) { cancelAnimationFrame(g.raf); going.delete(el); } };

function run(el: Element, way: Way, step: number) {
  const was = going.get(el), g: Going = was || { to: el[way], at: el[way], raf: 0, last: performance.now() };
  g.to = Math.max(0, Math.min(endOf(el, way), g.to + step));
  if (was) return;
  going.set(el, g);
  const move = (now: number) => {
    // Something else moved it. A small shift is the page keeping its place while cards load, so go with it; a jump wins.
    const by = el[way] - g.at;
    if (Math.abs(by) > 2) { if (way === 'scrollLeft' || Math.abs(by) > 200) { going.delete(el); return; } g.at += by; g.to += by; }
    g.to = Math.max(0, Math.min(endOf(el, way), g.to));
    g.at += (g.to - g.at) * (1 - Math.exp(-Math.min(50, Math.max(1, now - g.last)) / 75)); g.last = now;
    if (Math.abs(g.to - g.at) < 0.5) { el[way] = g.to; going.delete(el); return; }
    el[way] = g.at; g.raf = requestAnimationFrame(move);
  };
  g.raf = requestAnimationFrame(move);
}

/** For a sideways row: an ordinary wheel moves it along. */
export function glide(e: React.WheelEvent<HTMLElement>) {
  if (e.deltaX || e.ctrlKey || !e.deltaY) return;
  const el = e.currentTarget, n = e.nativeEvent as Wheel, step = stepOf(n, el.clientWidth);
  if (!notched(n, step) || still.matches) { stop(el); el.scrollLeft += step; return; }
  run(el, 'scrollLeft', step);
}

/** For everything that scrolls up and down in a window: pages, side panels, menus and long fields. */
export function installGlide() {
  let held: Element | null = null, at = 0; // one turn of the wheel stays with what it started on, as Windows does it
  const scrolls = (el: Element) => el.scrollHeight > el.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(el).overflowY);
  window.addEventListener('wheel', (e: Wheel) => {
    if (e.defaultPrevented || !e.cancelable || e.ctrlKey || e.shiftKey || e.deltaX || !e.deltaY) return;
    const now = performance.now(), from = e.target as Element | null;
    if (!notched(e, stepOf(e, innerHeight)) || still.matches) { if (held) stop(held); held = null; return; }
    let el: Element | null = held && now - at < 300 && held.isConnected && from && held.contains(from) ? held : null;
    for (let x = el ? null : from; x; x = x.parentElement) {
      if (!scrolls(x)) continue;
      if (e.deltaY > 0 ? x.scrollTop < endOf(x, 'scrollTop') - 1 : x.scrollTop > 0) { el = x; break; }
      if (getComputedStyle(x).overscrollBehaviorY !== 'auto') return;
    }
    if (!el) return;
    held = el; at = now; e.preventDefault();
    run(el, 'scrollTop', stepOf(e, el.clientHeight));
  }, { passive: false });
  // Taking hold of the scroll bar, clicking or pressing a key ends the glide where it is.
  const letGo = () => { if (held) stop(held); held = null; };
  window.addEventListener('pointerdown', letGo, true); window.addEventListener('keydown', letGo, true);
}
