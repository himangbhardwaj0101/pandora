// The light around the Shelf and "Add to Pandora" (Himang's Figma, 2026-12-22): dull while nobody uses
// it, brighter in use, and a glow that rises from the bottom when something is added.
//
// Cheap on purpose. Each group of lights is drawn once, at half size, into a small canvas; after that it
// is only moved, stretched and faded, which the graphics card does alone. Nothing runs while it rests.
// Colours come from the --lamp-* variables in styles.css (one set per theme, and red for bad news).
export type GlowSize = { w: number; h: number; /** how big the lights are drawn */ u: number; /** how high the glow stands */ H: number };
export type Tone = 'theme' | 'red';
type Part = 'shade' | 'spill' | 'side' | 'base' | 'add';
type Frame = { rise: number; opacity: number; offset?: number; easing?: string };
export type Layer = HTMLCanvasElement & { size: GlowSize; part: Part };

const PAD = 80, Q = 0.5; // room for the blur, and half size: a blur doesn't need more
const calmer = matchMedia('(prefers-reduced-motion: reduce)');
/** No waves and no breathing: Windows asks for less motion, or "Fewer effects" is on. */
export const still = () => calmer.matches || document.documentElement.dataset.lite !== undefined;
export const noMotion = () => calmer.matches;

type Colours = { deep: string; bright: string; soft: string; hot: string; pale: string; shade: string; shadeOpacity: number };
function coloursOf(tone: Tone): Colours {
  const probe = document.createElement('i');
  probe.hidden = true;
  probe.dataset.theme = document.documentElement.dataset.theme || 'default';
  if (tone === 'red') probe.dataset.tone = 'red';
  document.body.append(probe);
  const cs = getComputedStyle(probe), v = (n: string) => cs.getPropertyValue(`--lamp-${n}`).trim();
  const c = { deep: v('deep'), bright: v('bright'), soft: v('soft'), hot: v('hot'), pale: v('pale'), shade: v('shade'), shadeOpacity: parseFloat(v('shade-o')) || 0.6 };
  probe.remove();
  return c;
}

function bake(part: Part, z: GlowSize, c: Colours): Layer {
  const { w, h, u, H } = z;
  const cv = document.createElement('canvas') as Layer, x = cv.getContext('2d')!;
  cv.width = Math.ceil((w + 2 * PAD) * Q); cv.height = Math.ceil((h + 2 * PAD) * Q);
  cv.style.cssText = `position:absolute;display:block;left:${-PAD}px;width:${w + 2 * PAD}px;height:${h + 2 * PAD}px;${part === 'side' ? `top:${-PAD}px;transform-origin:${PAD}px ${PAD}px` : `bottom:${-PAD}px;transform-origin:${PAD}px 100%`}`;
  // One light: a shape far outside the picture, whose blurred shadow falls inside it.
  const spot = (round: boolean, X: number, Y: number, W: number, E: number, colour: string, blur: number, opacity: number) => {
    x.save();
    x.globalAlpha = opacity; x.shadowColor = colour; x.shadowBlur = blur * Q; x.shadowOffsetX = 4000; x.fillStyle = '#000';
    x.beginPath();
    const a = (X + PAD) * Q - 4000, t = (Y + PAD) * Q;
    if (round) x.ellipse(a + (W * Q) / 2, t + (E * Q) / 2, (W * Q) / 2, (E * Q) / 2, 0, 0, 7); else x.rect(a, t, W * Q, E * Q);
    x.fill(); x.restore();
  };
  const y = (f: number) => h - H + f * H;
  if (part === 'side') {
    spot(true, -26 * u, -24 * u, 60 * u, 40 * u, c.bright, 34 * u, 0.55); spot(true, -14 * u, -14 * u, 26 * u, 22 * u, c.soft, 20 * u, 0.6);
    spot(false, -4, 0, 6, h, c.bright, 12 * u, 0.7); spot(false, w - 2, 0, 6, h, c.deep, 12 * u, 0.8);
  } else if (part === 'base') {
    spot(false, -20, h - 7 * u, w + 40, 16 * u, c.deep, 24 * u, 0.85); spot(false, -20, h - 3 * u, w + 40, 9 * u, c.bright, 13 * u, 0.75); spot(false, -10, h - 1.5 * u, w + 20, 5 * u, c.soft, 6 * u, 0.85);
  } else if (part === 'add') {
    spot(true, -0.12 * w, y(0.42), 0.62 * w, 0.95 * H, c.pale, 34 * u, 0.95); spot(true, 0.42 * w, y(0.3), 0.68 * w, 1.05 * H, c.bright, 36 * u, 0.85);
    spot(true, 0.82 * w, y(0.35), 0.34 * w, 0.9 * H, c.pale, 28 * u, 0.9); spot(true, 0.1 * w, y(0.76), 0.6 * w, 0.5 * H, c.soft, 20 * u, 0.85);
    spot(true, 0.52 * w, y(0.8), 0.38 * w, 0.4 * H, c.hot, 18 * u, 0.85); spot(false, -20, h - 5 * u, w + 40, 12 * u, c.hot, 12 * u, 1);
  } else if (part === 'spill') {
    spot(true, 0.02 * w, 0.45 * h, 0.96 * w, 0.55 * h + 12 * u, c.deep, Math.min(64, 60 * u), 0.45); spot(true, 0.08 * w, h - 18 * u, 0.84 * w, 22 * u, c.bright, 26 * u, 0.32);
  } else spot(false, 8, h * 0.3, w - 16, h * 0.7 + 8, c.shade, 36, c.shadeOpacity);
  // What falls outside the shape is gone before the picture ends, or it stops in a straight line there.
  if (part === 'spill' || part === 'shade') for (const [x0, y0, x1, y1] of [[0, h + 2 * PAD, 0, h + PAD], [0, 0, PAD, 0], [w + 2 * PAD, 0, w + PAD, 0]]) {
    const g = x.createLinearGradient(x0 * Q, y0 * Q, x1 * Q, y1 * Q);
    for (let i = 0; i <= 8; i++) { const t = Math.max(0, (i / 8 - 0.06) / 0.94); g.addColorStop(i / 8, `rgb(0 0 0 / ${t * t * (3 - 2 * t)})`); }
    x.save(); x.globalCompositeOperation = 'destination-in'; x.fillStyle = g; x.fillRect(0, 0, cv.width, cv.height); x.restore();
  }
  cv.size = z; cv.part = part;
  return cv;
}

const div = (cls: string) => { const d = document.createElement('div'); d.className = cls; d.setAttribute('aria-hidden', 'true'); return d; };

/** One shape's light. `under` lies behind the shape, `over` on its face, `edge` is its lit rim. */
export class Glow {
  layers: Layer[] = [];
  private shade = div('pd-glow-fill'); private spill = div('pd-glow-fill pd-glow-fade'); private use = div('pd-glow-fill pd-glow-fade');
  private adds: HTMLElement[]; private runs: Animation[] | null = null; private dyed = ''; private was = ''; private later = 0;

  constructor(under: HTMLElement, over: HTMLElement, private edge: HTMLElement, private sizes: GlowSize[], private place: (l: Layer) => void) {
    this.adds = sizes.map(() => { const d = div('pd-glow-fill'); d.style.opacity = '0'; return d; });
    under.replaceChildren(this.shade, this.spill); over.replaceChildren(this.use, ...this.adds);
  }

  /** The shape has another size now: the same lights, moved and stretched to it. */
  fit() { this.layers.forEach((l) => this.place(l)); }

  /** Another colour: its lights fade in over the old ones. */
  dye(tone: Tone) {
    const id = `${tone}/${document.documentElement.dataset.theme}/${document.documentElement.dataset.mode || ''}`;
    if (id === this.dyed) return;
    const first = !this.dyed; this.dyed = id;
    const c = coloursOf(tone);
    const old = [this.shade, this.spill, this.use, ...this.adds].flatMap((p) => [...p.children] as HTMLElement[]);
    const add = (p: HTMLElement, parts: Part[], sizes: GlowSize[]) => {
      const g = div('pd-glow-fill pd-glow-fade');
      for (const z of sizes) for (const n of parts) { const l = bake(n, z, c); this.layers.push(l); this.place(l); g.append(l); }
      if (!first) g.style.opacity = '0';
      p.append(g);
      if (!first) { void g.offsetWidth; g.style.opacity = '1'; }
    };
    add(this.shade, ['shade'], this.sizes); add(this.spill, ['spill'], this.sizes); add(this.use, ['side', 'base'], this.sizes);
    this.adds.forEach((p, i) => add(p, ['add'], [this.sizes[i]]));
    old.forEach((g) => { g.style.opacity = '0'; });
    if (old.length) window.setTimeout(() => { old.forEach((g) => g.remove()); this.layers = this.layers.filter((l) => l.isConnected); }, 320);
  }

  /** The theme or mode changed. After the window's own change, so the two never share a frame. */
  redye(tone: () => Tone) { window.clearTimeout(this.later); this.later = window.setTimeout(() => this.dye(tone()), 320); }

  /** How lit it is: the face, the rim, and the light it throws on what is behind it. 0 to 1. */
  level(face: number, rim: number, around: number) {
    const now = `${face}/${rim}/${around}`;
    if (now === this.was) return;
    this.was = now;
    this.use.style.opacity = String(face); this.edge.style.opacity = String(rim); this.spill.style.opacity = String(around);
  }

  private move(frames: Frame[], o: KeyframeAnimationOptions) {
    const last = this.runs;
    const run = this.adds.map((e, i) => {
      const far = this.sizes[i].H * 0.8, cs = getComputedStyle(e);
      const from = { transform: cs.transform === 'none' ? `translateY(${far}px)` : cs.transform, opacity: cs.opacity };
      return e.animate([from, ...frames.map(({ rise, ...f }) => ({ transform: `translateY(${(1 - rise) * far}px)`, ...f }))], { fill: 'both', easing: 'ease-in-out', ...o, ...(noMotion() ? { duration: 1 } : {}) });
    });
    last?.forEach((a) => a.cancel());
    this.runs = run;
    return run;
  }
  /** The glow sinks away, and nothing is left running. */
  quiet() {
    if (!this.runs) return;
    const run = this.move([{ rise: 0, opacity: 0 }], { duration: 300 });
    run[0].onfinish = () => { if (this.runs === run) { run.forEach((a) => a.cancel()); this.runs = null; } };
  }
  /** Working on it: up a little, down a little, for as long as it takes. */
  breathe(rise = 0.3) {
    const run = this.move([{ rise, opacity: 0.6 }], { duration: noMotion() ? 1 : 420 });
    if (!still()) run[0].onfinish = () => { if (this.runs === run) this.move([{ rise: rise + 0.16, opacity: 0.95 }, { rise, opacity: 0.6 }], { duration: 2600, iterations: Infinity }); };
  }
  /** Something landed: up with the wave, and down as the wave ends. A failure keeps a little of it. */
  flash(kind: 'saved' | 'dupe' | 'fail') {
    const dupe = kind === 'dupe', fail = kind === 'fail';
    const rise = dupe ? 0.6 : 1, opacity = dupe ? 0.55 : 1, duration = dupe ? 1300 : fail ? 2300 : 1800;
    this.level(1, 1, opacity);
    const run = this.move([{ rise, opacity, offset: (dupe ? 350 : 450) / duration, easing: 'linear' }, { rise, opacity, offset: (dupe ? 650 : fail ? 1200 : 950) / duration }, fail ? { rise: 0.35, opacity: 0.55 } : { rise: 0, opacity: 0 }], { duration });
    if (!fail) run[0].onfinish = () => { if (this.runs === run) { run.forEach((a) => a.cancel()); this.runs = null; } };
    return duration;
  }
  stop() { window.clearTimeout(this.later); this.runs?.forEach((a) => a.cancel()); this.runs = null; }
}
