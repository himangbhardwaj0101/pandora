// A picture that runs to the bottom of its card and goes out of focus where the card's name stands (Himang,
// 2026-12-23: "the blur effects need to be better"). The blur is painted once per picture onto a small canvas and kept,
// so nothing is blurred live while the Shelf moves or scrolls.
import * as React from 'react';
import { thumbSrc, type Item } from './api';

type Soft = { art: HTMLCanvasElement; dark: boolean };
const kept = new Map<string, Soft>(), PAD = 40, KEEP = 40, FROM = 0.38; // nothing is painted above FROM, so only what is below it is kept
const lin = (v: number) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const lum = (r: number, g: number, b: number) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
const contrast = (a: number, b: number) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
export const INK = ['#ffffff', '#14131c'] as const;
const canvas = (w: number, h: number) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d', { willReadFrequently: true })!] as const; };
// Three canvases to work on, the same ones for every picture, and given back once it has been quiet.
let desks: ReturnType<typeof canvas>[] = [], idle = 0;
const desk = (n: number, w: number, h: number) => {
  window.clearTimeout(idle); idle = window.setTimeout(() => { for (const [c] of desks) c.width = c.height = 0; desks = []; }, 3000);
  const [c, x] = desks[n] ||= canvas(w, h);
  c.width = w; c.height = h; // clears it too
  return [c, x] as const;
};
/** Eased, so the eye finds no line where it begins. */
const ramp = (x: CanvasRenderingContext2D, from: number, to: number, paint: (a: number) => string) => {
  const g = x.createLinearGradient(0, from, 0, to);
  for (let i = 0; i <= 12; i++) { const t = i / 12; g.addColorStop(t, paint(t * t * (3 - 2 * t))); }
  return g;
};

function soften(img: HTMLImageElement, w: number, h: number, covered: boolean): Soft {
  const W = w + PAD * 2, H = h + PAD * 2, [from, f] = desk(0, W, H), [whole, x] = desk(1, w, h), y = covered ? 0 : Math.floor(h * FROM);
  // The same crop as the picture under it (object-fit: cover at 50% 28%), with its edges carried on outwards so they don't go thin.
  const k = Math.max(w / img.naturalWidth, h / img.naturalHeight), iw = img.naturalWidth * k, ih = img.naturalHeight * k;
  x.drawImage(img, (w - iw) * 0.5, (h - ih) * 0.28, iw, ih);
  f.drawImage(whole, PAD, PAD);
  // from one row in: the outermost one can be half see-through
  f.drawImage(whole, 0, 1, w, 1, PAD, 0, w, PAD + 1); f.drawImage(whole, 0, h - 2, w, 1, PAD, PAD + h - 1, w, PAD + 1);
  f.drawImage(from, PAD + 1, 0, 1, H, 0, 0, PAD + 1, H); f.drawImage(from, PAD + w - 2, 0, 1, H, PAD + w - 1, 0, PAD + 1, H);
  x.clearRect(0, 0, w, h);
  const [one, o] = desk(2, W, H);
  const layer = (r: number, a: number, b: number) => {
    o.globalCompositeOperation = 'source-over'; o.clearRect(0, 0, W, H);
    o.filter = `blur(${r}px) saturate(1.2)`; o.drawImage(from, 0, 0); o.filter = 'none';
    if (b > 0) { o.globalCompositeOperation = 'destination-in'; o.fillStyle = ramp(o, PAD + a * h, PAD + b * h, (t) => `rgba(0,0,0,${t})`); o.fillRect(0, 0, W, H); }
    x.drawImage(one, -PAD, -PAD);
  };
  if (covered) layer(18, 0, 0); else for (const [r, a, b] of [[1.5, 0.4, 0.54], [3.5, 0.47, 0.62], [7, 0.54, 0.7], [13, 0.6, 0.8]]) layer(r, a, b);
  // What the words will stand on: the lightest and darkest of it decide white or dark ink, and how much shade that needs.
  const top = Math.round(h - 58), d = x.getImageData(0, top, w, h - top).data, l: number[] = [], sum = [0, 0, 0];
  for (let i = 0; i < d.length; i += 28) { l.push(lum(d[i], d[i + 1], d[i + 2])); for (let c = 0; c < 3; c++) sum[c] += d[i + c]; }
  const order = l.map((_, i) => i).sort((p, q) => l[p] - l[q]), at = (q: number) => { const i = order[Math.floor(q * (order.length - 1))] * 28; return [d[i], d[i + 1], d[i + 2]]; };
  const mean = sum.map((v) => v / l.length);
  const need = (ink: number[], tone: number[], worst: number[]) => {
    for (let a = 0.12; a < 0.95; a += 0.03) { const under = worst.map((v, c) => v + (tone[c] - v) * a), text = under.map((v, c) => v + (ink[c] - v) * 0.86); if (contrast(lum(text[0], text[1], text[2]), lum(under[0], under[1], under[2])) >= 4.6) return a; }
    return 0.95;
  };
  const deep = mean.map((v) => v * 0.22), pale = mean.map((v) => 255 - (255 - v) * 0.16);
  const white = need([255, 255, 255], deep, at(0.98)), dark = need([20, 19, 28], pale, at(0.02)), useDark = dark + 0.28 < white;
  const tone = (useDark ? pale : deep).map(Math.round), most = useDark ? dark : white;
  x.fillStyle = ramp(x, h * 0.38, h * 0.76, (t) => `rgba(${tone.join()},${(t * most).toFixed(3)})`); x.fillRect(0, 0, w, h);
  const art = document.createElement('canvas'); art.width = w; art.height = h - y; art.getContext('2d')!.drawImage(whole, 0, -y);
  return { art, dark: useDark };
}

/** Lies over the picture (or stands in for one that is covered), and tells the card which ink its words need. */
export function SoftFoot({ it }: { it: Item }) {
  const el = React.useRef<HTMLCanvasElement>(null), src = thumbSrc(it), covered = !!it.masked;
  React.useLayoutEffect(() => {
    const c = el.current; if (!c || !src) return;
    const box = c.parentElement!, w = box.clientWidth, h = box.clientHeight, key = `${src} ${w} ${h} ${covered}`; let off = false;
    const show = (s: Soft) => { c.width = s.art.width; c.height = s.art.height; c.getContext('2d')!.drawImage(s.art, 0, 0); c.closest<HTMLElement>('.pd-clip')?.style.setProperty('--ink', INK[+s.dark]); };
    const have = kept.get(key); if (have) { show(have); return; }
    const img = new Image(); img.crossOrigin = 'anonymous'; img.src = src;
    img.decode().then(() => { if (off || !w || !h) return; const s = soften(img, w, h, covered); img.src = ''; /* its full-size pixels aren't needed any more */ kept.set(key, s); if (kept.size > KEEP) kept.delete(kept.keys().next().value!); show(s); }).catch(() => { /* the plain picture stays */ });
    return () => { off = true; };
  }, [src, covered]);
  return <canvas ref={el} aria-hidden className='absolute inset-x-0 bottom-0 w-full' style={{ height: covered ? '100%' : `calc(100% - ${FROM * 100}%)` }} />;
}
