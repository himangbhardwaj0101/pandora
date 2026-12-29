// The dial for selected words (Himang's idea, 29 Dec 2026): the other look of the formatting bar, picked in Settings,
// Notes. A small pill by the words opens into a ring of eight; pointing at one that has choices grows it and lays them
// around it. Everything is there at once, so it has no buttons to add or take out.
//
// React only makes the parts. The ring is moved by hand, one frame at a time and only while something moves, so
// pointing at it never draws the note again.
import { os } from './os';
import * as React from 'react';
import { announce } from './announce';
import { still as calm } from './glow';
import { BoldIcon, DotsIcon, HeadIcon, HighlightIcon, ItalicIcon, LinkIcon, QuoteIcon, UnderlineIcon } from './icons';
import { notePrefs, type First } from './noteprefs';
import type { Picked, Shape } from './NoteParts';
import { TINTS, type BlockKind, type Dress, type Tint } from './notes';

export type HeadSize = 'large' | 'small' | undefined;
export type DialProps = {
  /** where the selected words are; null: it stands open where it is (Settings) */
  at: Picked | null; words: string; shape: BlockKind; size?: HeadSize;
  isOn: (k: Dress, tint?: string) => boolean; onDress: (k: Dress, tint?: string) => void; onShape: (k: Shape, size?: HeadSize) => void; onLink: () => void;
};
type Choice = { n: string; /** a shorter name, for the ring */ s?: string; keys?: string; pre?: string; css?: string; dress?: Dress; tint?: string; shape?: Shape; size?: HeadSize };
type Seg = Choice & { Icon: React.ElementType; /** how wide each choice is, in degrees */ w?: number; of?: Choice[] };
const cap = (t: string) => t[0].toUpperCase() + t.slice(1);
// Clockwise from the top. The ones without choices sit at the top, beside the words, so nothing ever opens over them.
const SEG: Seg[] = [
  { n: 'Bold', Icon: BoldIcon, keys: 'Ctrl B', css: 'font-weight:800', dress: 'b' },
  { n: 'Italic', Icon: ItalicIcon, keys: 'Ctrl I', css: 'font-style:italic', dress: 'i' },
  { n: 'Underline', Icon: UnderlineIcon, w: 42, of: [{ n: 'Underline', s: 'Under', keys: 'Ctrl U', css: 'text-decoration:underline', dress: 'u' }, { n: 'Strikethrough', s: 'Strike', keys: 'Ctrl Shift X', css: 'text-decoration:line-through', dress: 's' }] },
  { n: 'Highlight', Icon: HighlightIcon, w: 19, of: [{ n: 'Yours', dress: 'mark', tint: '' }, ...(Object.keys(TINTS) as Tint[]).map((t): Choice => ({ n: cap(t), dress: 'mark', tint: t }))] },
  { n: 'List', Icon: DotsIcon, w: 36, of: [{ n: 'Bullets', pre: '•', shape: 'dots' }, { n: 'Numbers', pre: '1.', shape: 'nums' }, { n: 'To tick', pre: '☐', shape: 'list' }] },
  { n: 'Heading', Icon: HeadIcon, w: 36, of: [{ n: 'Large', css: 'font-size:26px', shape: 'head', size: 'large' }, { n: 'Medium', css: 'font-size:21px', shape: 'head' }, { n: 'Small', css: 'font-size:16px', shape: 'head', size: 'small' }] },
  { n: 'Blocks', Icon: QuoteIcon, w: 43, of: [{ n: 'Quote', pre: '❘', shape: 'quote' }, { n: 'Code', keys: 'Ctrl E', css: 'font-family:monospace', dress: 'code' }, { n: 'Code block', pre: '{ }', css: 'font-family:monospace;font-size:15px', shape: 'code' }] },
  { n: 'Link', Icon: LinkIcon, keys: 'Ctrl K', css: 'text-decoration:underline;color:var(--highlight)', dress: 'link' },
];
/** Clicking a group itself does what was picked for it in Settings, Notes; for highlights that is your highlight colour. */
const FIRST: Record<string, [keyof First, string[]]> = { Underline: ['under', ['u', 's']], List: ['list', ['dots', 'nums', 'list']], Heading: ['head', ['large', 'medium', 'small']], Blocks: ['block', ['quote', 'code', 'block']] };
const firstOf = (g: Seg) => { const f = FIRST[g.n]; return g.of![f ? f[1].indexOf(notePrefs().first[f[0]]) : 0]; };
const tintOf = (x: Choice) => (x.dress !== 'mark' ? null : x.tint ? TINTS[x.tint as Tint] : 'var(--pd-mark, var(--heat-2))');
const nameOf = (x: Choice) => (x.dress === 'mark' && x.tint === '' ? (notePrefs().mark === 'theme' ? 'Theme' : 'Your colour') : x.n);

// ---------- its shape ----------
const IN = 56, OUT = 104, OUT2 = 140, PAD = 12, EDGE = 154; // the ring's edges (OUT once it has grown), the outer ring's, the plate's margin, and half of it all
const N = SEG.length, STEP = 360 / N, W = [68, 48, 42, 38, 36], R = [OUT, OUT - 1, OUT - 3, OUT - 4, OUT - 5], DEG = 180 / Math.PI;
const turn = (d: number) => ((d % 360) + 540) % 360 - 180;
/** How the ring lies when segment h is pointed at: it stays where it was, grows, and the others make room. */
const lay = (h: number) => SEG.map((_, i) => {
  if (h < 0) return { a: i * STEP, w: STEP, r: OUT - 3 };
  const d = turn((i - h) * STEP) / STEP, k = Math.abs(d); let off = 0; for (let j = 0; j < k; j++) off += W[j] / 2 + W[j + 1] / 2;
  return { a: h * STEP + Math.sign(d) * off, w: W[k], r: R[k] };
});
const layOut = (h: number, s: number) => {
  const g = SEG[h], n = g.of!.length, ws = g.of!.map((_, j) => (s < 0 ? g.w! : j === s ? g.w! * 1.24 : g.w! * (1 - 0.24 / Math.max(1, n - 1)))); let at = h * STEP - ws.reduce((a, b) => a + b) / 2;
  return ws.map((w) => { const a = at + w / 2; at += w; return { a, w }; });
};
class Spring {
  v: number; t: number; d = 0;
  constructor(v: number) { this.v = this.t = v; }
  set(v: number) { this.v = this.t = v; this.d = 0; }
  step(dt: number) {
    if (calm()) { this.v = this.t; this.d = 0; return false; }
    this.d += ((this.t - this.v) * 330 - this.d * 29) * dt; this.v += this.d * dt;
    if (Math.abs(this.t - this.v) < 0.002 * (1 + Math.abs(this.t)) && Math.abs(this.d) < 0.02 * (1 + Math.abs(this.t))) { this.v = this.t; this.d = 0; return false; }
    return true;
  }
}
const P = (r: number, a: number) => { const x = (a - 90) / DEG; return `${(r * Math.cos(x)).toFixed(2)} ${(r * Math.sin(x)).toFixed(2)}`; };
/** A piece of a ring. Its corners are round because it is drawn smaller and given a thick round edge of its own colour. */
function piece(r0: number, r1: number, a: number, w: number, gap = 2.5, c = 6) {
  const i = r0 + c, o = r1 - c, g = (r: number) => Math.max(0.3, w / 2 - ((c + gap) / r) * DEG), A = g(i), B = g(o); if (o <= i) return '';
  return `M${P(i, a - A)}L${P(o, a - B)}A${o} ${o} 0 ${B > 90 ? 1 : 0} 1 ${P(o, a + B)}L${P(i, a + A)}A${i} ${i} 0 ${A > 90 ? 1 : 0} 0 ${P(i, a - A)}Z`;
}
/** The curve a name is written on, the way up that reads best. */
const curve = (r: number, a: number): [string, boolean] => { const f = Math.abs(turn(a)) > 95; return [f ? `M${P(r, a + 89)}A${r} ${r} 0 0 0 ${P(r, a - 89)}` : `M${P(r, a - 89)}A${r} ${r} 0 0 1 ${P(r, a + 89)}`, f]; };

// ---------- its parts ----------
const MOST = Math.max(...SEG.map((s) => s.of?.length || 0));
const Part = ({ id, name, Icon }: { id: string; name?: string; Icon?: React.ElementType }) => (
  <g data-part style={{ display: 'none' }}>
    <path data-p='glow' stroke={`url(#${id.split('.')[0]}.heat)`} strokeWidth={15} fill='none' strokeLinejoin='round' filter={`url(#${id.split('.')[0]}.soft)`} /><path data-p='body' strokeWidth={12} strokeLinejoin='round' /><path data-p='curve' id={id} fill='none' />
    {Icon && <g data-p='icon'><Icon x={-8} y={-8} width={16} height={16} /></g>}
    <text data-p='text' dominantBaseline='central'><textPath data-p='name' href={`#${id}`}>{name || '\u00a0'}</textPath></text><circle data-p='dot' r={1.8} />
  </g>
);
const Ring = React.memo(function Ring({ id }: { id: string }) {
  return (
    <svg data-ring aria-hidden className='pd-dial-ring'>
      <defs>
        <linearGradient id={`${id}.heat`} gradientUnits='userSpaceOnUse' x1={-110} y1={-110} x2={110} y2={110}><stop stopColor='var(--heat-1)' /><stop offset='.5' stopColor='var(--heat-2)' /><stop offset='1' stopColor='var(--heat-3)' /></linearGradient>
        <filter id={`${id}.soft`} x='-30%' y='-30%' width='160%' height='160%'><feGaussianBlur stdDeviation='2.2' /></filter>
      </defs>
      {/* a plate under it all, so the note doesn't show through; it reaches out only where the choices are */}
      <g data-plate><circle data-rim /><path data-rim strokeWidth={22} /><circle /><path strokeWidth={20} /></g>
      <g data-outs>{Array.from({ length: MOST }, (_, j) => <Part key={j} id={`${id}.o${j}`} />)}</g>
      <g data-segs>{SEG.map((s, i) => <Part key={i} id={`${id}.s${i}`} name={s.n} Icon={s.Icon} />)}</g>
    </svg>
  );
});

type Parts = { g: SVGGElement; glow: SVGPathElement; body: SVGPathElement; curve: SVGPathElement; icon: SVGGElement; text: SVGTextElement; name: SVGTextPathElement; dot: SVGCircleElement; long?: number };
const partsIn = (host: HTMLElement, of: string) => [...host.querySelectorAll<SVGGElement>(`${of} > [data-part]`)].map((g) => { const e = { g } as unknown as Parts; g.querySelectorAll<SVGElement>('[data-p]').forEach((x) => { (e as unknown as Record<string, SVGElement>)[x.dataset.p!] = x; }); return e; });
const Tab = () => <kbd className='rounded-[6px] bg-foreground/10 px-1.5 text-[11px] font-medium leading-[18px]'>Tab</kbd>;

/** What moves it. Lives as long as the dial is on the page; `get` gives what the note says now. */
function engine(host: HTMLElement, get: () => DialProps) {
  const one = <T extends Element>(q: string) => host.querySelector<T>(q)!, hub = one<HTMLButtonElement>('[data-hub]'), mid = one<HTMLElement>('[data-mid]'), hit = one<HTMLElement>('[data-hit]'), ring = one<SVGElement>('[data-ring]'), plate = [...one('[data-plate]').children];
  const S = partsIn(host, '[data-segs]'), O = partsIn(host, '[data-outs]');
  const segs = SEG.map((_, i) => ({ a: new Spring(i * STEP), w: new Spring(STEP), r: new Spring(OUT - 3), h: new Spring(0), o: new Spring(0) }));
  const outs = O.map(() => ({ a: new Spring(0), w: new Spring(20), h: new Spring(0), o: new Spring(0) }));
  const stay = !get().at;
  let open = false, hov = -1, sub = -1, outOf = -1, opened = 0, raf = 0, then = 0, leave = 0, wait = 0, px = 0, py = 0, cx = EDGE, cy = EDGE, pillX = EDGE, pillY = EDGE, side = 0, scroll = 0, k = 1, own = 0, key = '', said = '', way = 1;
  let rest: [number, number] | null = null, skip = false, lit: boolean[] = [], litOut: boolean[] = [];

  const on = (x: Choice) => { const p = get(); return x.dress ? p.isOn(x.dress, x.tint) : p.shape === x.shape && (x.shape !== 'head' || p.size === x.size); };
  const relight = () => {
    lit = SEG.map((s) => (s.of ? s.of.some(on) : on(s))); const g = SEG[outOf]; if (!g?.of) return;
    litOut = g.of.map(on); O.forEach((e, j) => { const x = g.of![j]; if (x) e.name.textContent = x.dress === 'mark' ? '' : x.s || x.n; });
  };

  // ---------- where it goes ----------
  /** How far it keeps from the words, measured from a segment that has grown: the bigger the words, the further. */
  const room = (tall: number) => PAD + 4 + tall * 0.7;
  /** Under the words, or over, right or left of them: the first side with room. With none, under them, and the note scrolls up a little. */
  function place() {
    const at = get().at, page = host.offsetParent as HTMLElement | null, box = page?.parentElement; if (!at || !page || !box) return;
    const o = page.getBoundingClientRect(), b = box.getBoundingClientRect(), v = { l: b.left - o.left, t: b.top - o.top, r: b.left - o.left + box.clientWidth, b: b.bottom - o.top };
    k = Math.max(0.7, Math.min(1, (v.b - v.t - 8) / (2 * EDGE))); host.style.setProperty('--k', String(k)); // a little smaller in the Shelf's small window
    const E = EDGE * k, far = OUT2 * k, gap = room(at.tall), low = at.bottom + gap + OUT * k, mid = (x: number, a: number, b: number) => Math.max(a + E, Math.min(x, b - E)), mx = mid(at.mid, v.l, v.r), my = mid(at.top, v.t, v.b);
    const ways: [number, number, boolean][] = [
      [mx, low, low + E <= v.b], [mx, at.top - gap - far, at.top - gap - far - E >= v.t], [at.right + gap + far, my, at.right + gap + far + E <= v.r], [at.left - gap - far, my, at.left - gap - far - E >= v.l]];
    side = Math.max(0, ways.findIndex((x) => x[2])); scroll = ways[side][2] ? 0 : Math.max(0, low + E - v.b); [cx, cy] = ways[side];
    pillX = side === 2 ? at.right + gap + 48 : side === 3 ? at.left - gap - 48 : cx; pillY = side === 0 ? at.bottom + 15 + at.tall * 0.3 : side === 1 ? at.top - 15 - at.tall * 0.3 : at.top + at.tall / 2;
  }
  function put() {
    const go = (e: HTMLElement | SVGElement, x: number, y: number) => { e.style.left = `${x}px`; e.style.top = `${y}px`; };
    go(hub, open ? cx : pillX, open ? cy : pillY); go(hit, cx, cy); go(ring, cx, cy);
  }
  function show(to: boolean) {
    window.clearTimeout(leave); window.clearTimeout(wait);
    open = to; hov = sub = -1; hit.hidden = !to; hub.dataset.open = String(to); hub.setAttribute('aria-expanded', String(to)); put();
    if (to) { if (scroll) host.offsetParent?.parentElement?.scrollBy({ top: scroll, behavior: calm() ? 'auto' : 'smooth' }); relight(); centre(true); }
    run();
  }
  const start = (e?: PointerEvent | MouseEvent) => { if (open) return; rest = e ? [e.clientX, e.clientY] : null; px = py = 0; place(); show(true); };

  // ---------- moving ----------
  function run() {
    const L = lay(hov), has = open && hov >= 0 && !!SEG[hov].of; if (open && !opened) opened = performance.now(); if (!open) opened = 0;
    segs.forEach((g, i) => { g.a.t += turn(L[i].a - g.a.t); g.w.t = L[i].w; g.r.t = L[i].r; g.h.t = i === hov ? 1 : 0; if (!open) g.o.t = 0; });
    if (has) {
      if (outOf !== hov) { outOf = hov; layOut(hov, -1).forEach((x, j) => { outs[j].a.set(hov * STEP + (x.a - hov * STEP) * 0.6); outs[j].w.set(x.w * 0.6); outs[j].o.set(0); outs[j].h.set(0); }); relight(); }
      layOut(hov, sub).forEach((x, j) => { outs[j].a.t = x.a; outs[j].w.t = x.w; outs[j].h.t = j === sub ? 1 : 0; outs[j].o.t = 1; });
    } else outs.forEach((x) => { x.o.t = 0; x.h.t = 0; });
    if (!raf) { then = performance.now(); raf = requestAnimationFrame(tick); }
  }
  function tick(t: number) {
    const dt = Math.min(0.032, Math.max(0.001, (t - then) / 1000)); then = t; let more = false;
    if (open) segs.forEach((g, i) => { if (g.o.t < 1) { if (calm() || t - opened > 40 + i * 26) g.o.t = 1; more = true; } });
    for (let k = 0; k < 2; k++) for (const g of [...segs, ...outs]) for (const s of Object.values(g)) if (s.step(dt / 2)) more = true;
    draw(); raf = more ? requestAnimationFrame(tick) : 0;
  }
  function draw() {
    let most = 0;
    segs.forEach((g, i) => {
      const e = S[i], o = Math.max(0, g.o.v), a = g.a.v - (1 - o) * 50, h = Math.max(0, Math.min(1, g.h.v)), r1 = IN + (g.r.v - IN) * (0.35 + 0.65 * o), r = (IN + r1) / 2; most = Math.max(most, o);
      e.g.style.display = o < 0.01 ? 'none' : ''; if (o < 0.01) return; e.g.style.opacity = String(Math.min(1, o * 1.3)); e.g.style.setProperty('--h', `${h * 100}%`);
      const d = piece(IN, r1, a, g.w.v); e.body.setAttribute('d', d); e.glow.setAttribute('d', d); e.glow.style.opacity = String(h * (sub >= 0 && i === hov ? 0.35 : 1));
      const [c, f] = curve(r, a); e.curve.setAttribute('d', c); if (!e.long) e.long = e.text.getComputedTextLength();
      const len = (r * 178) / DEG, all = 16 + 6 + e.long, ia = a - ((f ? -1 : 1) * h * (all / 2 - 8) / r) * DEG, it = turn(ia);
      e.name.setAttribute('startOffset', String(len / 2 - all / 2 + 22)); e.text.style.opacity = String(Math.max(0, h * 2 - 1));
      e.icon.setAttribute('transform', `translate(${P(r, ia)}) rotate(${h * (f ? it - Math.sign(it || 1) * 180 : it)})`);
      e.g.dataset.lit = String(!!lit[i]); e.dot.setAttribute('transform', `translate(${P(r1 - 6, a)})`); e.dot.style.opacity = String(lit[i] ? 1 - h : 0);
    });
    const G = SEG[outOf]; let wide = 0, lo = 0, hi = 0;
    outs.forEach((g, j) => {
      const e = O[j], x = G?.of?.[j], o = Math.max(0, Math.min(1.1, g.o.v)); if (!x || o < 0.02) { e.g.style.display = 'none'; return; }
      const h = Math.max(0, Math.min(1, g.h.v)), r0 = OUT + 4 - (1 - o) * 16, r1 = OUT2 - (1 - o) * 22 + h * 2, r = (r0 + r1) / 2, d = piece(r0, r1, g.a.v, g.w.v, 2), c = tintOf(x); if (!wide) lo = g.a.v - g.w.v / 2; hi = g.a.v + g.w.v / 2; wide = Math.min(1, o);
      e.g.style.display = ''; e.g.style.opacity = String(Math.min(1, o)); e.g.style.setProperty('--h', `${h * 100}%`);
      e.body.setAttribute('d', d); e.glow.setAttribute('d', d); e.glow.style.opacity = String(h); e.body.style.fill = e.body.style.stroke = c || '';
      if (!c) { e.curve.setAttribute('d', curve(r, g.a.v)[0]); e.name.setAttribute('startOffset', '50%'); e.text.setAttribute('text-anchor', 'middle'); }
      e.g.dataset.lit = String(!!litOut[j]); e.dot.setAttribute('transform', `translate(${P(r, g.a.v)})`); e.dot.setAttribute('r', '3'); e.dot.style.fill = '#111'; e.dot.style.opacity = c && litOut[j] ? '1' : '0';
    });
    const r = (OUT + PAD) * most, d = wide && most > 0.9 ? piece(IN, OUT + PAD + (OUT2 - OUT) * wide, (lo + hi) / 2, hi - lo + (PAD * 2 * DEG) / OUT2, 0, 10) : '';
    plate[0].setAttribute('r', String(Math.max(0, r + 1))); plate[2].setAttribute('r', String(Math.max(0, r))); plate[1].setAttribute('d', d); plate[3].setAttribute('d', d);
  }

  // ---------- the middle: how the words would look ----------
  const chosen = (): Choice | null => { const g = SEG[hov]; return !g ? null : !g.of ? g : sub >= 0 ? g.of[sub] : g.of.find(on) || firstOf(g); };
  function centre(first = false) {
    const g = SEG[hov], x = chosen(), n = get().words.split(/\s+/).filter(Boolean).length, is = !!x && on(x), now = x ? `${hov}/${sub}${nameOf(x)}${is}` : `idle${n}`; if (now === said && !first) return; said = now;
    const d = document.createElement('span'), b = document.createElement('b'), s = document.createElement('small'), c = x && tintOf(x);
    if (!x) { b.textContent = stay ? 'Aa' : String(n); s.textContent = stay ? 'Try it' : n === 1 ? 'word' : 'words'; }
    else { b.style.cssText = x.css || ''; if (x.pre) b.append(`${x.pre} `); if (c) { const m = document.createElement('mark'); m.className = 'pd-mark'; m.style.setProperty('--pd-mark', c.startsWith('var') ? null : c); m.textContent = 'Aa'; b.append(m); } else b.append('Aa'); s.textContent = is ? 'Click to remove' : sub >= 0 || !g.of ? (x.keys && os(x.keys)) || nameOf(x) : nameOf(x); }
    d.append(b, s); const old = mid.lastElementChild; [...mid.children].slice(0, -1).forEach((e) => e.remove()); mid.append(d);
    if (!old) return; if (first || calm()) { old.remove(); return; }
    const o = { duration: 300, easing: 'cubic-bezier(.22,1,.36,1)' };
    old.animate([{}, { transform: `rotate(${way * -48}deg)`, opacity: 0 }], o).onfinish = () => old.remove(); d.animate([{ transform: `rotate(${way * 48}deg)`, opacity: 0 }, {}], o);
  }
  function aim(h: number, s = -1) {
    if (h === hov && s === sub) { run(); return; }
    if (h !== hov) { if (h >= 0 && hov >= 0) way = turn((h - hov) * STEP) > 0 ? 1 : -1; } else way = s > sub ? 1 : -1;
    hov = h; sub = s; centre(); run();
  }
  function point(e: PointerEvent) {
    const o = hit.getBoundingClientRect(); px = (e.clientX - o.left - o.width / 2) / k; py = (e.clientY - o.top - o.height / 2) / k;
    if (rest) { if (Math.hypot(e.clientX - rest[0], e.clientY - rest[1]) < 5) return; rest = null; }
    const r = Math.hypot(px, py), a = Math.atan2(py, px) * DEG + 90; window.clearTimeout(leave);
    if (r > EDGE + 16) { if (hov >= 0) aim(-1); if (!stay) leave = window.setTimeout(() => { if (open) show(false); }, 500); return; }
    if (r < IN - 3) { aim(-1); return; }
    if (hov >= 0 && SEG[hov].of && r > OUT + 1) { const j = layOut(hov, sub).findIndex((x) => Math.abs(turn(a - x.a)) <= x.w / 2); if (j >= 0) { aim(hov, j); return; } }
    let h = hov; for (let k = 0; k < 4; k++) { const n = lay(h).findIndex((x) => Math.abs(turn(a - x.a)) <= x.w / 2 + 0.01); if (n < 0 || n === h) break; h = n; } // where the ring is going, not where it is
    aim(h);
  }
  function use() {
    const x = chosen(), p = get(); if (!x) return;
    own = performance.now(); if (x.dress === 'link') p.onLink(); else if (x.dress) p.onDress(x.dress, x.tint); else p.onShape(x.shape!, x.size);
  }

  // ---------- pointer and keys ----------
  const move = (e: PointerEvent) => { if (open && e.pointerType !== 'touch') point(e); };
  const enter = (e: PointerEvent) => { if (!open && e.pointerType === 'mouse' && !e.buttons) wait = window.setTimeout(() => start(e), 130); };
  const quiet = (e: Event) => { if (!stay) e.preventDefault(); }; // the words stay selected
  const press = (e: PointerEvent) => { if (e.pointerType !== 'touch') return; rest = null; const was = hov; point(e); if (SEG[hov]?.of && sub < 0 && was !== hov) skip = true; }; // the first touch opens a group
  const click = () => { if (skip) { skip = false; return; } rest = null; use(); };
  const onKey = (e: KeyboardEvent) => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.isComposing || (stay && document.activeElement !== hub)) return;
    if (!open) { if (e.key === 'Tab' && !e.shiftKey) { e.preventDefault(); e.stopImmediatePropagation(); start(); aim(0); tell(); } return; }
    const by = e.key === 'ArrowRight' || (e.key === 'Tab' && !stay && !e.shiftKey) ? 1 : e.key === 'ArrowLeft' || (e.key === 'Tab' && !stay) ? -1 : 0, of = SEG[hov]?.of;
    if (!by && !['ArrowUp', 'ArrowDown', 'Enter', 'Escape', ' '].includes(e.key)) return;
    if (stay && e.key === 'Escape') return;
    e.preventDefault(); e.stopImmediatePropagation(); px = py = 0; window.clearTimeout(leave);
    if (by) { if (sub >= 0) aim(hov, (sub + by + of!.length) % of!.length); else aim(hov < 0 ? (by > 0 ? 0 : N - 1) : (hov + by + N) % N); }
    else if (e.key === 'ArrowUp') { if (hov < 0) aim(0); else if (of && sub < 0) aim(hov, Math.max(0, of.findIndex(on))); }
    else if (e.key === 'ArrowDown') aim(sub >= 0 ? hov : -1);
    else if (e.key === 'Escape') { show(false); return; }
    else { use(); return; }
    tell();
  };
  const tell = () => { const g = SEG[hov], x = chosen(); announce(!g || !x ? 'Formatting dial' : sub < 0 && g.of ? `${g.n}, ${g.of.length} choices, up arrow to open` : `${nameOf(x)}${on(x) ? ', on' : ''}`); };
  document.addEventListener('pointermove', move); document.addEventListener('keydown', onKey, true);
  hub.addEventListener('pointerenter', enter); hub.addEventListener('pointerleave', () => window.clearTimeout(wait)); hub.addEventListener('mousedown', quiet); hub.addEventListener('click', (e) => { if (!open) start(e.detail ? e : undefined); });
  hit.addEventListener('mousedown', quiet); hit.addEventListener('pointerdown', press); hit.addEventListener('click', click);

  /** The note changed, or other words were selected. */
  function sync() {
    const at = get().at; if (!at) { if (!open) show(true); relight(); centre(); run(); return; }
    const now = `${at.piece}/${at.row}/${at.from}/${at.to}`, mine = performance.now() - own < 400, other = now !== key; key = now;
    if (!open || (other && !mine)) { place(); if (open) show(false); else { hub.style.transition = 'none'; put(); void hub.offsetWidth; hub.style.transition = ''; } return; }
    const [x, y, s] = [cx, cy, side]; place(); if (s !== 0 || side !== 0 || cy < y + 1) [cx, cy, side] = [x, y, s]; else cx = x; // bigger words push it down, never under it
    put(); relight(); centre(); run();
  }
  return { sync, stop: () => { cancelAnimationFrame(raf); window.clearTimeout(leave); window.clearTimeout(wait); document.removeEventListener('pointermove', move); document.removeEventListener('keydown', onKey, true); } };
}

export function Dial(p: DialProps) {
  const host = React.useRef<HTMLDivElement>(null), now = React.useRef(p), run = React.useRef<ReturnType<typeof engine> | null>(null), id = React.useId().replace(/\W/g, ''); now.current = p;
  React.useLayoutEffect(() => { const e = engine(host.current!, () => now.current); run.current = e; return () => { e.stop(); run.current = null; }; }, []);
  React.useLayoutEffect(() => { run.current?.sync(); });
  return (
    <div ref={host} data-dial className={p.at ? 'pd-dial absolute left-0 top-0 z-[7]' : 'pd-dial relative size-[308px] flex-none'} onPointerDown={(e) => e.stopPropagation()}>
      <Ring id={id} />
      <div data-hit hidden className='pd-dial-hit' />
      <button type='button' data-hub tabIndex={p.at ? -1 : 0} className={`pd-dial-hub ${p.at ? 'pd-dial-in' : ''}`}>
        <span className='sr-only'>{p.at ? 'Style the selected words' : 'Style dial. Use the arrow keys to look around it, and Enter to try one'}</span>
        <span data-pill aria-hidden className='flex items-center gap-1.5 text-[13px] font-medium leading-5'>Style <Tab /></span>
        <span data-mid aria-hidden />
      </button>
    </div>
  );
}
