// A mouse wheel moves a sideways row in steps of a hundred pixels or so. Here it glides to where it is going instead.
// A touchpad already sends small steps, so those are followed at once.
const going = new WeakMap<HTMLElement, { to: number; at: number; raf: number; last: number }>();
const still = matchMedia('(prefers-reduced-motion: reduce)');

export function glide(e: React.WheelEvent<HTMLElement>) {
  if (e.deltaX || e.ctrlKey || !e.deltaY) return;
  const el = e.currentTarget, n = e.nativeEvent as WheelEvent & { wheelDeltaY?: number }, was = going.get(el);
  const step = n.deltaMode === 1 ? n.deltaY * 33 : n.deltaMode === 2 ? n.deltaY * el.clientWidth : n.deltaY;
  const wheel = n.deltaMode !== 0 || (Math.abs(step) >= 40 && !!n.wheelDeltaY && n.wheelDeltaY % 120 === 0);
  if (!wheel || still.matches) { if (was) { cancelAnimationFrame(was.raf); going.delete(el); } el.scrollLeft += step; return; }
  const end = el.scrollWidth - el.clientWidth, g = was || { to: el.scrollLeft, at: el.scrollLeft, raf: 0, last: performance.now() };
  g.to = Math.max(0, Math.min(end, g.to + step));
  if (was) return;
  going.set(el, g);
  const move = (now: number) => {
    if (Math.abs(el.scrollLeft - g.at) > 2) { going.delete(el); return; } // something else moved it: that wins
    g.at += (g.to - g.at) * (1 - Math.exp(-Math.min(50, Math.max(1, now - g.last)) / 75)); g.last = now;
    if (Math.abs(g.to - g.at) < 0.5) { el.scrollLeft = g.to; going.delete(el); return; }
    el.scrollLeft = g.at; g.raf = requestAnimationFrame(move);
  };
  g.raf = requestAnimationFrame(move);
}
