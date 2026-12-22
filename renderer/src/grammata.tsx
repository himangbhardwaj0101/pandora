// Grammata: the Greek glyph layer that rides Kyma's front (see kyma.tsx). Our own pattern:
// Greek letters, Greek words written around the ring, or the Greek key.
// A 2D canvas in the wave's overlay reads the wave's live front every frame
// and draws glyphs in a band on it, with fading ripples behind and a dithered
// mask at the edges.
import * as React from 'react';
import type { DistortionWaveHandle } from 'distortion-waves';

export type Glyph = {
  on: boolean;
  source: 'letters' | 'words' | 'key';
  letters: string; // the alphabet to scatter
  words: string; // written around the ring, in order
  letterCase: 'upper' | 'lower' | 'mixed';
  font: 'manrope' | 'geist' | 'serif' | 'mono';
  weight: number;
  size: number; // px of one glyph
  spacing: number; // cell = size × spacing
  density: number; // share of cells that may hold a glyph
  strength: number;
  band: number; // width of the band on the front, × the lens
  softness: number; // mask fray at the band's edges
  ripples: number;
  rippleGap: number;
  colour: 'palette' | 'white' | 'accent' | 'ink';
  opacity: number;
  jitter: number; // px nudge of each glyph, × size
  rotate: 'none' | 'follow' | 'random';
  flicker: number; // letters swapping per second as the wave passes
  blend: 'screen' | 'overlay' | 'normal';
};
export const GREEK_UPPER = 'ΑΒΓΔΕΖΗΘΙΚΛΜΝΞΟΠΡΣΤΥΦΧΨΩ';
export const GLYPH: Glyph = {
  on: true, source: 'letters', letters: GREEK_UPPER, words: 'ΚΥΜΑ · ΠΑΝΔΩΡΑ · ΕΛΠΙΣ · ΠΙΘΟΣ · ', letterCase: 'upper',
  font: 'manrope', weight: 600, size: 11, spacing: 1.5, density: 0.7, strength: 0.6, band: 1, softness: 0.6, ripples: 2, rippleGap: 2.4,
  colour: 'palette', opacity: 0.85, jitter: 0, rotate: 'none', flicker: 6, blend: 'screen',
};
// Ready-made starting points.
export const GLYPH_PRESETS: [string, Partial<Glyph>][] = [
  ['Alphabet', { source: 'letters', letters: GREEK_UPPER, letterCase: 'upper', rotate: 'none', size: 11, spacing: 1.5 }],
  ['Small letters', { source: 'letters', letters: GREEK_UPPER, letterCase: 'lower', font: 'serif', weight: 400, size: 13, spacing: 1.4 }],
  ['Inscription', { source: 'words', words: 'ΚΥΜΑ · ΠΑΝΔΩΡΑ · ΕΛΠΙΣ · ΠΙΘΟΣ · ', rotate: 'follow', size: 12, spacing: 1.15, density: 1, flicker: 0, ripples: 3 }],
  ['Myth', { source: 'words', words: 'ΠΑΝΔΩΡΑ ΑΝΟΙΓΕΙ ΤΟΝ ΠΙΘΟΝ · ΜΕΝΕΙ Η ΕΛΠΙΣ · ', rotate: 'follow', font: 'serif', weight: 500, size: 13, spacing: 1.1, density: 1, flicker: 0 }],
  ['Greek key', { source: 'key', size: 10, spacing: 1, density: 1, rotate: 'follow', ripples: 3 }],
  ['Sigma rain', { source: 'letters', letters: 'ΣΞΨΩ', size: 9, spacing: 1.3, density: 0.9, rotate: 'random', flicker: 14, jitter: 0.25 }],
];

const FONTS: Record<Glyph['font'], string> = {
  manrope: "'Manrope Variable', sans-serif", geist: "'Geist Variable', sans-serif",
  serif: "'Times New Roman', Georgia, serif", mono: "ui-monospace, Consolas, monospace",
};
const pick = <T extends string>(v: unknown, list: readonly T[], d: T): T => (list.includes(v as T) ? (v as T) : d);
export function cleanGlyph(v: unknown): Glyph {
  const g = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>;
  const n = (k: keyof Glyph, lo: number, hi: number) => (typeof g[k] === 'number' && Number.isFinite(g[k] as number) ? Math.min(hi, Math.max(lo, g[k] as number)) : (GLYPH[k] as number));
  const s = (k: 'letters' | 'words') => (typeof g[k] === 'string' && (g[k] as string).trim() ? (g[k] as string).slice(0, 200) : GLYPH[k]);
  return {
    on: g.on === undefined ? GLYPH.on : !!g.on,
    source: pick(g.source, ['letters', 'words', 'key'] as const, GLYPH.source),
    letters: s('letters'), words: s('words'),
    letterCase: pick(g.letterCase, ['upper', 'lower', 'mixed'] as const, GLYPH.letterCase),
    font: pick(g.font, ['manrope', 'geist', 'serif', 'mono'] as const, GLYPH.font),
    weight: n('weight', 200, 800), size: n('size', 5, 48), spacing: n('spacing', 0.8, 4), density: n('density', 0, 1),
    strength: n('strength', 0, 1), band: n('band', 0.2, 4), softness: n('softness', 0, 1), ripples: n('ripples', 0, 6), rippleGap: n('rippleGap', 1, 6),
    colour: pick(g.colour, ['palette', 'white', 'accent', 'ink'] as const, GLYPH.colour), opacity: n('opacity', 0, 1), jitter: n('jitter', 0, 1),
    rotate: pick(g.rotate, ['none', 'follow', 'random'] as const, GLYPH.rotate), flicker: n('flicker', 0, 30),
    blend: pick(g.blend, ['screen', 'overlay', 'normal'] as const, GLYPH.blend),
  };
}
const caseOf = (t: string, c: Glyph['letterCase']) => (c === 'upper' ? t.toLocaleUpperCase('el') : c === 'lower' ? t.toLocaleLowerCase('el') : t);
// Final sigma at the ends of words, as Greek writes it.
const lowerSigma = (t: string) => t.replace(/σ(?=[^\p{L}]|$)/gu, 'ς');
export function glyphChars(g: Glyph): string[] {
  const t = g.source === 'words' ? g.words : g.letters;
  let out = caseOf(t, g.letterCase);
  if (g.letterCase === 'lower') out = lowerSigma(out);
  if (g.letterCase === 'mixed' && g.source === 'letters') out = [...t.toLocaleUpperCase('el')].map((c) => c + c.toLocaleLowerCase('el')).join('');
  const chars = [...out];
  return g.source === 'letters' ? chars.filter((c) => c.trim()) : chars;
}

type FrontLike = { ox: number; oy: number; radius: number; width: number; energy: number };
const hash = (x: number, y: number, z = 0) => { const h = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return h - Math.floor(h); };
// Greek key: four meander tiles on a 5×5 pixel grid that link up across cells.
const KEY_TILES = [
  [[0, 0, 5, 1], [4, 1, 1, 4], [1, 4, 3, 1], [1, 2, 1, 2], [2, 2, 1, 1]],
  [[0, 4, 5, 1], [0, 0, 1, 4], [1, 0, 3, 1], [3, 1, 1, 2], [2, 2, 1, 1]],
  [[0, 2, 5, 1], [2, 0, 1, 2]],
  [[0, 0, 1, 5], [4, 0, 1, 5], [1, 2, 3, 1]],
];

type GlyphNow = { glyph: Glyph; colours: string[]; accent: string };
/** Draws the glyphs on `cv` for as long as the wave has a front. Returns what stops it. */
export function runGlyphs(cv: HTMLCanvasElement, ctrlOf: () => unknown, live: { current: GlyphNow }, still: () => boolean) {
  const c = cv.getContext('2d')!;
  // Each glyph drawn once per colour into a small canvas, then stamped.
  const atlas = new Map<string, HTMLCanvasElement>();
  let atlasKey = '';
  const stamp = (ch: string, col: string, g: Glyph, dpr: number) => {
    const k = `${ch}|${col}`;
    let a = atlas.get(k);
    if (!a) {
      const px = Math.ceil(g.size * 1.6 * dpr);
      a = document.createElement('canvas'); a.width = a.height = px;
      const x = a.getContext('2d')!;
      x.fillStyle = col; x.textAlign = 'center'; x.textBaseline = 'middle';
      x.font = `${g.weight} ${g.size * dpr}px ${FONTS[g.font]}`;
      x.fillText(ch, px / 2, px / 2 + g.size * dpr * 0.04);
      atlas.set(k, a);
    }
    return a;
  };
  let raf = 0, drawn = false;
  const t0 = performance.now();
  const tick = () => {
    raf = requestAnimationFrame(tick);
    const { glyph: g, colours: cols0, accent: acc } = live.current;
    const ctrl = ctrlOf() as unknown as { front?: FrontLike; geom?: { w: number; h: number } } | null;
    const f = ctrl?.front, geo = ctrl?.geom;
    const w = cv.clientWidth, h = cv.clientHeight, dpr = devicePixelRatio || 1;
    if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
    const e = f ? Math.max(0, Math.min(1, f.energy)) : 0;
    if (!f || !geo || !f.width || e < 0.01 || still()) { if (drawn) { c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, cv.width, cv.height); drawn = false; } return; }
    const cols = g.colour === 'white' ? ['#ffffff'] : g.colour === 'accent' ? [acc] : g.colour === 'ink' ? ['oklch(0.925 0.005 214.3)'] : cols0;
    const key = JSON.stringify([g.font, g.weight, g.size, dpr, cols]);
    if (key !== atlasKey) { atlas.clear(); atlasKey = key; }
    const k = geo.w / f.width; // points → CSS pixels
    const ox = f.ox * k, oy = f.oy * k, r = f.radius * k;
    const band = Math.max(10, 70 * k) * g.band * (0.35 + g.softness * 1.3);
    c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, w, h); drawn = true;
    const cell = g.size * g.spacing;
    const chars = g.source === 'key' ? [] : glyphChars(g);
    const step = Math.floor(((performance.now() - t0) / 1000) * g.flicker);
    for (let y = cell / 2; y < h + cell; y += cell) for (let x = cell / 2; x < w + cell; x += cell) {
      const dist = Math.hypot(x - ox, y - oy), d = dist - r;
      let m = Math.exp(-(d * d) / (2 * band * band));
      for (let i = 1; i <= g.ripples; i++) { const dd = d + i * band * g.rippleGap; m = Math.max(m, Math.exp(-(dd * dd) / (2 * (band * 0.45) ** 2)) * (0.6 / i)); }
      m *= e * g.strength;
      if (m < 0.03) continue;
      const n = hash(x, y);
      if (n > g.density) continue;
      // dithered mask: softer edges let fewer cells through, so the pattern frays
      if (hash(y, x, 3) > m * (1.7 - g.softness * 0.7)) continue;
      const theta = Math.atan2(y - oy, x - ox);
      const col = cols[Math.floor(hash(x + 7, y + 3) * cols.length)];
      const jx = (hash(x, y, 9) - 0.5) * g.jitter * g.size * 2, jy = (hash(x, y, 11) - 0.5) * g.jitter * g.size * 2;
      const rot = g.rotate === 'follow' ? theta + Math.PI / 2 : g.rotate === 'random' ? Math.floor(hash(x, y, 5) * 4) * (Math.PI / 2) : 0;
      c.globalAlpha = Math.min(1, m * 1.5) * g.opacity;
      c.save(); c.translate(x + jx, y + jy); if (rot) c.rotate(rot);
      if (g.source === 'key') {
        c.fillStyle = col; const u = g.size / 5;
        const kt = g.rotate === 'follow' ? KEY_TILES[(((Math.floor(((theta + Math.PI) * dist) / cell)) % 2) + 2) % 2] : KEY_TILES[Math.floor(hash(x, y, 2) * KEY_TILES.length)];
        for (const [a, b, cw, ch] of kt) c.fillRect(-g.size / 2 + a * u, -g.size / 2 + b * u, cw * u, ch * u);
      } else if (chars.length) {
        // words read around the ring: the character follows the arc length; letters scatter and flicker
        const idx = g.source === 'words'
          ? (((Math.floor(((theta + Math.PI) * dist) / cell)) % chars.length) + chars.length) % chars.length
          : Math.floor(hash(x, y, step % 997) * chars.length);
        const ch = chars[idx];
        if (ch.trim()) { const a = stamp(ch, col, g, dpr); const s = a.width / dpr; c.drawImage(a, -s / 2, -s / 2, s, s); }
      }
      c.restore();
    }
    c.globalAlpha = 1;
  };
  raf = requestAnimationFrame(tick);
  return () => cancelAnimationFrame(raf);
}

export function GlyphLayer({ wave, glyph, colours, accent = '#D44DFF', reduce }: { wave: React.RefObject<DistortionWaveHandle | null>; glyph: Glyph; colours: string[]; accent?: string; reduce: 'system' | 'always' | 'never' }) {
  const ref = React.useRef<HTMLCanvasElement>(null);
  const live = React.useRef({ glyph, colours, accent }); live.current = { glyph, colours, accent };
  React.useEffect(() => runGlyphs(ref.current!, () => wave.current?.controller, live,
    () => reduce === 'always' || (reduce === 'system' && matchMedia('(prefers-reduced-motion: reduce)').matches)), [wave, reduce]);
  return <canvas ref={ref} aria-hidden='true' className='glyphs' style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none', mixBlendMode: glyph.blend === 'normal' ? 'normal' : glyph.blend }} />;
}
