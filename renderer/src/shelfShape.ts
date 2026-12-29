// The Shelf is one shape. Every state is a size it goes to, and a spring takes it there, so a change
// halfway carries on from where it is, at the speed it has (Himang, 2026-12-22: "from resting tab and all
// the transitions should be smooth"). React draws what is in it; this moves it and its light, without a
// single React render on the way, and stops completely once it has arrived.
import { Glow, noMotion, type GlowSize, type Layer } from './glow';

export type Size = [w: number, h: number, r: number];
const STIFF = 430, DAMP = 41; // about a third of a second, and it doesn't bounce
const SMALL: GlowSize = { w: 349, h: 60, u: 1, H: 60 }, BIG: GlowSize = { w: 940, h: 278, u: 1.9, H: 170 };

export type ShelfParts = { it: HTMLElement; under: HTMLElement; over: HTMLElement; edge: HTMLElement; desk: HTMLElement };

export class ShelfShape {
  glow: Glow;
  private at: Size = [0, 0, 0]; private speed: Size = [0, 0, 0]; private goal: Size = [0, 0, 0];
  /** The open Shelf's own height, and how much a tray under it adds: what is in it stays at the top while the tray comes out. */
  base = 0; extra = 0;
  private frame = 0; private last = 0; private waiting: (() => void)[] = []; private held = false;

  constructor(private el: ShelfParts) {
    this.glow = new Glow(el.under, el.over, el.edge, [SMALL, BIG], (l) => this.light(l));
  }

  to(size: Size) {
    this.goal = size;
    if (this.held) return;
    if (noMotion() || !this.at[0]) { this.at = [...size]; this.speed = [0, 0, 0]; this.draw(); this.arrive(); return; }
    if (this.frame) return;
    this.last = performance.now();
    this.frame = requestAnimationFrame(this.tick);
  }
  /** Once it has stopped (now, if it has). */
  /** In the hand: it is where the pointer has it. */
  hold(size: Size) { this.held = true; cancelAnimationFrame(this.frame); this.frame = 0; this.at = [...size]; this.speed = [0, 0, 0]; this.draw(); }
  /** Let go, at the speed it had: it carries on to where it belongs. */
  free(speed = 0) { if (!this.held) return; this.held = false; this.speed = [0, speed, 0]; this.to(this.goal); }
  then(fn: () => void) { if (this.frame || this.held) this.waiting.push(fn); else fn(); }
  forget() { this.waiting = []; }
  get height() { return this.at[1]; }

  private tick = (now: number) => {
    let left = Math.min(0.05, Math.max(0, (now - this.last) / 1000));
    this.last = now;
    for (; left > 1e-5; left -= 0.004) {
      const d = Math.min(0.004, left);
      for (const k of [0, 1, 2] as const) { this.speed[k] += (STIFF * (this.goal[k] - this.at[k]) - DAMP * this.speed[k]) * d; this.at[k] += this.speed[k] * d; }
    }
    const moving = [0, 1, 2].some((k) => Math.abs(this.goal[k] - this.at[k]) > 0.25 || Math.abs(this.speed[k]) > 6);
    if (!moving) { this.at = [...this.goal]; this.speed = [0, 0, 0]; }
    this.frame = moving ? requestAnimationFrame(this.tick) : 0;
    this.draw();
    if (!moving) this.arrive();
  };
  private arrive() { const q = this.waiting; this.waiting = []; q.forEach((f) => f()); }

  /** Again, for example after the window changed size around it. */
  draw() {
    const [w, h] = this.at, H = Math.max(1, h), s = this.el.it.style, x = (this.el.desk.clientWidth - w) / 2;
    const r = Math.max(0, Math.min(this.at[2], H, w / 2)), px = devicePixelRatio || 1;
    s.width = `${w}px`; s.height = `${H}px`; s.borderRadius = `0 0 ${r}px ${r}px`;
    s.setProperty('--out', Math.max(0, (H - 60) / 218).toFixed(4)); // how far it is pulled out: the bar on its edge grows with it
    s.setProperty('--sink', `${Math.max(0, Math.min(this.extra, H - this.base))}px`);
    s.transform = `translate(${this.frame ? x : Math.round(x * px) / px}px, 0)`; // at rest on a whole pixel, so words are sharp
    for (const l of this.glow.layers) this.light(l);
  }
  // The small and the big set of lights blend with the height, and stretch to the width.
  private light(l: Layer) {
    const [w, h] = this.at, k = Math.max(0, Math.min(1, (h - 60) / 218)), big = k * k * (3 - 2 * k), o = l.size === BIG ? big : 1 - big;
    l.style.visibility = o < 0.005 ? 'hidden' : '';
    l.style.opacity = String(o);
    l.style.transform = `scale(${(w / l.size.w).toFixed(4)}, ${l.part === 'side' ? (Math.max(1, h) / l.size.h).toFixed(4) : 1})`;
  }
}

/** The preview grows out of the clip it belongs to, and goes back into it, on the same spring. */
export class Lift {
  private p = 0; private v = 0; private goal = 0; private frame = 0; private last = 0;
  constructor(private paint: (p: number, closing: boolean) => void, private ready: () => boolean, private gone: () => void) {}
  to(open: boolean) {
    this.goal = open ? 1 : 0;
    if (noMotion()) { cancelAnimationFrame(this.frame); this.frame = 0; this.p = this.goal; this.v = 0; this.paint(this.p, !open); if (!open) this.gone(); return; }
    if (this.frame) return;
    this.last = performance.now(); this.frame = requestAnimationFrame(this.tick);
  }
  repaint() { if (!this.frame) this.paint(this.p, !this.goal); }
  stop() { cancelAnimationFrame(this.frame); this.frame = 0; }
  private tick = (now: number) => {
    let left = Math.min(0.05, Math.max(0, (now - this.last) / 1000));
    this.last = now;
    const goal = this.goal && !this.p && !this.ready() ? 0 : this.goal; // it waits for the Shelf to be open, so there is a clip to come from
    for (; left > 1e-5; left -= 0.004) { const d = Math.min(0.004, left); this.v += (STIFF * (goal - this.p) - DAMP * this.v) * d; this.p += this.v * d; }
    if (this.p < 0) { this.p = 0; this.v = 0; }
    const moving = Math.abs(this.goal - this.p) > 0.002 || Math.abs(this.v) > 0.02;
    if (!moving) { this.p = this.goal; this.v = 0; }
    this.frame = moving ? requestAnimationFrame(this.tick) : 0;
    this.paint(this.p, !this.goal);
    if (!moving && !this.goal) this.gone();
  };
}
