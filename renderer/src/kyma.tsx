// Kyma (κῦμα, "wave"): the colour wave from distortion-waves (MIT, Jakub
// Antalik), with Grammata, our Greek key glyphs, riding its front.
//
// Used only when something is added (Himang, 2026-12-13): the Pyxis pills
// "In the box", "Already saved" and "Couldn't save", and the gallery's drop
// pill. One motion for every theme (tuned in the Kyma studio and approved):
// the wave takes the theme's P colours and the glyphs its heat; "Already
// saved" (and a failed save) is red in any theme.
//
// <Kyma> wraps a pill's row (`row` keeps the pill's own layout; `className`
// gives the wave an opaque, rounded face) and, when it mounts with `play`, sends one wave across them from the
// thumbnail at the left, once it has finished opening. Reduced motion: the library crossfades (nothing to
// see for a wave into itself) and the glyphs stay off.
//
// Kyma goes BEHIND the controls (Himang, 2026-12-22): buttons, fields and anything marked
// `data-kyma-still` (thumbnails, the round status sign) stay sharp, still and clickable; only the face
// and the words ripple. Two halves: they are left out of the wave's picture (`picture` below) and they
// sit above its canvas on a solid face (styles.css, "Kyma goes behind the controls").
import * as React from 'react';
import { DistortionWave, WaveController, hexToRgb, snapshot, type CaptureRequest, type DistortionWaveHandle, type Palette } from 'distortion-waves';
import { palettesNow } from './logoPalette';
import { isLight, useLite } from './theme';
import { GLYPH, GlyphLayer, runGlyphs, type Glyph } from './grammata';
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';

export type KymaOutcome = 'saved' | 'dupe' | 'fail';

// The final motion ("Himang 2": fast, strong, small), over the package's horizontal defaults.
export const KYMA_STYLE = {
  anticipation: 0.28, travel: 1.36, returnSpeed: 2.75, linger: -0.1, rimFade: 1.52, easeX1: 0.33, easeY1: 1, easeX2: 0.68, easeY2: 1,
  pull: 11.2, inhale: 28, amplitude: 48, aberration: 1, swell: 11.2, blur: 9.8, strength: 1.5, rimStrength: 0.7, rimPulse: 0.4,
  hairlineLinger: 0.32, hairlineFade: 1.44, particleCount: 40, particleFlight: 14, particleLife: 1.12,
};
// Grammata: the Greek key, small and sparse, turned at random, in the theme's heat.
export const KYMA_GLYPH: Glyph = { ...GLYPH, source: 'key', size: 5, spacing: 3.05, density: 0.43, strength: 0.45, opacity: 0.7, ripples: 6, rippleGap: 1, colour: 'accent', rotate: 'random', flicker: 0 };
// Each theme's glyph colour: its brightest heat.
const ACCENT: Record<string, string> = { default: '#D44DFF', magma: '#FFAC32', jade: '#99FF32', pink: '#FF80FF' };
// On white the glyphs need the deep end of the heat instead, or they vanish.
const ACCENT_LIGHT: Record<string, string> = { default: '#7735FF', magma: '#E0125C', jade: '#0B8F57', pink: '#C01FB0' };
// Already saved, or a failed save: red, whatever the theme (Himang, 2026-12-13).
export const KYMA_FAIL = { wave: ['#3B0A12', '#B3132B', '#FF3250', '#FF8A8A', '#FFD1D1'], accent: '#FF5A6E' };

const lum = ([r, g, b]: number[]) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
function paletteOf(hexes: string[]): Palette {
  const cols = hexes.map((h) => hexToRgb(h));
  const bright = [...cols].sort((a, b) => lum(b) - lum(a));
  return { colors: cols, ahead: bright[0], behind: bright[1] || bright[0] };
}
export function kymaColours(outcome: KymaOutcome, theme = document.documentElement.dataset.theme || 'default') {
  if (outcome === 'fail' || outcome === 'dupe') return { palette: paletteOf(KYMA_FAIL.wave), glyph: KYMA_FAIL.accent, list: KYMA_FAIL.wave };
  const wave = (palettesNow()[theme] || palettesNow().default).colors, accent = isLight() ? ACCENT_LIGHT : ACCENT;
  return { palette: paletteOf(wave), glyph: accent[theme] || accent.default, list: wave };
}

// Where a wave starts (Himang, 2026-12-13): the thumbnail at the left (Already saved, drops), the left edge
// (In the box), the top edge (Pyxis paste), or a button anywhere on the page (Tour, empty Trash), given as `sourceEl`.
export type KymaFrom = 'thumb' | 'left' | 'top' | 'button';

// KYMA_STYLE's lengths are written for a phone-sized view (393 × 852) and scaled to the element. The
// package stops shrinking at 0.6, which on a 56 px pill still bends the words by half its height, so
// they doubled and smeared. This is the package's own sum without that stop: bigger elements are unchanged.
const scaleFor = (el: HTMLElement) => Math.min(2.2, Math.sqrt((el.offsetWidth * el.offsetHeight) / (393 * 852))) || 0.6;

// Resolves once `el` has stopped growing, gliding and fading in, with its pictures loaded, so the wave
// bends what is really there. Gives up waiting after `max` ms. Anything marked data-dw-skip is ignored.
function settled(el: HTMLElement, gone: () => boolean, max = 900): Promise<void> {
  // Everything that can still move or clip it, up to the page.
  const chain: HTMLElement[] = [];
  for (let n: HTMLElement | null = el; n && n !== document.body; n = n.parentElement) chain.push(n);
  const look = () => chain.map((n) => { const b = n.getBoundingClientRect(); return [b.x, b.y, b.width, b.height].map((v) => Math.round(v * 2)).join() + getComputedStyle(n).opacity; }).join('|');
  return new Promise((done) => {
    const t0 = performance.now();
    let last = '', still = 0;
    const step = () => {
      if (gone()) return done();
      const now = look();
      still = now === last && [...el.querySelectorAll('img')].every((i) => i.complete) ? still + 1 : 0;
      last = now;
      if (still >= 4 || performance.now() - t0 > max) done(); else requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  });
}

// What stays still while a wave passes. The same list is in styles.css.
const STILL = 'button, input, textarea, [data-kyma-still]';

// Since Chromium changed what a border that isn't there measures, the package leaves "no border" out of its picture
// and everything gets a thick grey one. So each side is said out loud.
const borders = (el: Element) => { const c = getComputedStyle(el); return { 'border-top-width': c.borderTopWidth, 'border-right-width': c.borderRightWidth, 'border-bottom-width': c.borderBottomWidth, 'border-left-width': c.borderLeftWidth }; };

// The package's own picture of the element, minus the controls. They keep their room (opacity, not
// removed), so the words beside them are pictured exactly where they are.
async function picture({ element, width, height, scale, background, ignore }: CaptureRequest & { ignore: (el: Element) => boolean }) {
  const cs = getComputedStyle(element);
  // The element fills the picture from its padding box's corner, square and in full, as the package draws it.
  const root = {
    'border-radius': '0', position: 'absolute', left: `-${cs.borderLeftWidth}`, top: `-${cs.borderTopWidth}`, right: 'auto', bottom: 'auto', margin: '0',
    transform: 'none', translate: 'none', rotate: 'none', scale: 'none', opacity: '1', visibility: 'visible', 'box-sizing': 'border-box',
    width: `${element.offsetWidth}px`, height: `${element.offsetHeight}px`, 'min-width': '0', 'min-height': '0', 'max-width': 'none', 'max-height': 'none',
  };
  const shot = await snapshot(element, { width, height, scale, background, skip: ignore, force: (el) => ({ ...borders(el), ...(el === element ? root : el.matches(STILL) ? { opacity: '0' } : undefined) }) });
  return shot.canvas;
}

// On white the wave goes from pale to deep, like the glow it runs with.
const ON_WHITE: Record<string, string[]> = { default: ['#D9B3FF', '#C95CFF', '#9A4DFF', '#6A2BF0'], magma: ['#FFD28A', '#FF9A3D', '#FF5A6E', '#E3125F'], jade: ['#B9F27A', '#5FE08A', '#0DCF74', '#089A58'], pink: ['#FFC0FB', '#FF8CF5', '#DE4BF3', '#A321BA'], red: ['#FFC2C6', '#FF8088', '#FF3250', '#CC1030'] };

// The same wave for a shape that isn't a pill: the Shelf and "Add to Pandora" (glow.ts draws their light).
// `root` has the solid face, `content` holds the words. It waits for the shape to stop, and calls `onStart` as it
// sets off, so the glow can rise with it. The answer stops it: with `true` (something else is about to
// happen) it fades out at the size it had, so it doesn't stretch along with the shape.
export function kymaOn(root: HTMLElement, content: HTMLElement, { type = 'horizontal', outcome = 'saved', source, soft = 1, onStart, onEnd }:
  { type?: 'horizontal' | 'center'; outcome?: KymaOutcome; source?: () => Element | null; soft?: number; onStart?: () => void; onEnd?: () => void }) {
  let over = false, wave: WaveController | null = null, cv: HTMLCanvasElement | null = null, stopGlyphs: (() => void) | null = null, timer = 0;
  const clear = () => { window.clearTimeout(timer); stopGlyphs?.(); cv?.remove(); wave?.destroy(); wave = null; onEnd?.(); };
  const end = (fade = false) => {
    if (over) return;
    over = true;
    if (!fade || !wave || !cv) { clear(); return; }
    // Copied in the same frame the wave draws in, which is the only moment its pixels can be read.
    requestAnimationFrame(() => {
      const b = root.getBoundingClientRect(), copy = document.createElement('canvas'), x = copy.getContext('2d')!;
      const from = [...root.querySelectorAll<HTMLCanvasElement>(':scope > canvas')].filter((c) => c.width && c.style.display !== 'none');
      copy.width = from[0]?.width || 1; copy.height = from[0]?.height || 1;
      for (const c of from) x.drawImage(c, 0, 0, copy.width, copy.height);
      copy.setAttribute('aria-hidden', 'true');
      copy.style.cssText = `position:absolute;left:50%;bottom:0;margin-left:${-b.width / 2}px;width:${b.width}px;height:${b.height}px;pointer-events:none;z-index:2`;
      clear(); root.append(copy);
      copy.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 140, easing: 'ease-out' }).onfinish = () => copy.remove();
    });
  };
  (async () => {
    await settled(content, () => over);
    if (over) return;
    const white = isLight() ? ON_WHITE[outcome === 'saved' ? document.documentElement.dataset.theme || 'default' : 'red'] : null;
    const c = white ? { palette: { colors: white.map((h) => hexToRgb(h)), ahead: hexToRgb(white[3]), behind: hexToRgb(white[2]) }, glyph: white[3], list: white } : kymaColours(outcome), style = { ...KYMA_STYLE, strength: KYMA_STYLE.strength * soft, rimStrength: KYMA_STYLE.rimStrength * soft, particleCount: Math.round(KYMA_STYLE.particleCount * soft) };
    wave = new WaveController(root, content);
    wave.update({ type, palette: c.palette, waveStyle: style, scale: scaleFor(content), live: true, reducedMotion: 'system', prewarm: false, capture: picture, onFinish: () => end() });
    try { await wave.prepare(); } catch { /* falls back to colour alone */ }
    if (over || !wave) return;
    cv = document.createElement('canvas');
    cv.setAttribute('aria-hidden', 'true'); cv.dataset.dwSkip = '';
    cv.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none;mix-blend-mode:var(--kyma-blend,screen);z-index:2;border-radius:inherit';
    root.append(cv);
    stopGlyphs = runGlyphs(cv, () => wave, { current: { glyph: KYMA_GLYPH, colours: c.list, accent: c.glyph } }, () => false);
    onStart?.();
    wave.play({ source: source?.() });
    timer = window.setTimeout(end, 3000);
  })();
  return end;
}

type KymaProps = { play: boolean; outcome?: KymaOutcome; from?: KymaFrom; sourceEl?: () => Element | null; className: string; row: string; children: React.ReactNode };

export function Kyma(props: KymaProps) {
  const { play, outcome = 'saved', className, row, children } = props;
  // Light mode: no wave, no canvas. The pill just fades in.
  if (useLite()) return <div className={`${className} pd-lite-in`} data-kyma={play ? outcome : undefined}><div className={row}>{children}</div></div>;
  return <KymaWave {...props} />;
}

function KymaWave({ play, outcome = 'saved', from = 'thumb', sourceEl, className, row, children }: KymaProps) {
  const wave = React.useRef<DistortionWaveHandle>(null);
  const [scale, setScale] = React.useState<number>();
  const c = React.useMemo(() => kymaColours(outcome), [outcome]);
  React.useEffect(() => {
    if (!play) return;
    let gone = false;
    (async () => {
      const el = wave.current?.element;
      if (el) {
        await settled(el, () => gone);
        if (gone) return;
        flushSync(() => setScale(scaleFor(el)));
      }
      // picture it first, so the wave starts with its lens
      try { await wave.current?.prepare(); } catch { /* falls back to colour alone */ }
      if (gone) return;
      if (from === 'thumb') wave.current?.play({ source: { x: 8, y: 8, w: 40, h: 40 } });
      else if (from === 'button') { const el = sourceEl?.(); wave.current?.play(el ? { source: el } : undefined); }
      else wave.current?.play(); // the type's own start: the left edge (horizontal), the top edge (vertical)
    })();
    return () => { gone = true; };
  }, [play]);
  return (
    <DistortionWave
      ref={wave}
      type={from === 'top' ? 'vertical' : from === 'button' ? 'center' : 'horizontal'}
      palette={c.palette}
      waveStyle={KYMA_STYLE}
      scale={scale}
      capture={picture}
      live
      reducedMotion='system'
      prewarm={false}
      overlay={play ? <GlyphLayer wave={wave} glyph={KYMA_GLYPH} colours={c.list} accent={c.glyph} reduce='system' /> : null}
      className={className}
      data-kyma={play ? outcome : undefined}
    >
      <div className={row}>{children}</div>
    </DistortionWave>
  );
}

// The ring lies over the whole window, so to pass behind the controls it is cut out around each one
// (a see-through one then shows the page behind it, as in the pills) and around whatever floats above the
// page. Follows them while it runs.
function cutOut(host: HTMLElement) {
  const FLOATS = '[data-drop-phase], [aria-label=Notifications] > li, [data-slot=dialog-content]';
  const CONTROLS = `button, input, textarea, [data-slot=input-group], ${FLOATS}`;
  let list: Element[] = [], at = -Infinity, frame = 0;
  const find = () => {
    const all = [...document.querySelectorAll(CONTROLS)].filter((el) => {
      const r = el.getBoundingClientRect();
      if (r.width < 8 || r.height < 8 || r.bottom < 0 || r.right < 0 || r.top > innerHeight || r.left > innerWidth) return false;
      if (r.height > 64 && !el.matches(FLOATS)) return false; // a whole card that can be clicked is not a button
      const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      return !!top && (el.contains(top) || top.contains(el)) && el.checkVisibility({ opacityProperty: true });
    });
    return all.filter((el) => !all.some((o) => o !== el && o.contains(el)));
  };
  const step = (now: number) => {
    if (now - at > 150) { list = find(); at = now; }
    let d = `M0 0H${innerWidth}V${innerHeight}H0Z`;
    for (const el of list) {
      const b = el.getBoundingClientRect();
      const r = Math.min(parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0, b.width / 2, b.height / 2);
      const a = `a${r} ${r} 0 0 1 `;
      d += `M${b.left + r} ${b.top}h${b.width - 2 * r}${a}${r} ${r}v${b.height - 2 * r}${a}${-r} ${r}h${2 * r - b.width}${a}${-r} ${-r}v${2 * r - b.height}${a}${r} ${-r}Z`;
    }
    host.style.clipPath = `path(evenodd, "${d}")`;
    frame = requestAnimationFrame(step);
  };
  step(performance.now());
  return () => cancelAnimationFrame(frame);
}

// The drop ring: where a picture or link lands, one Kyma ring opens from that point across the
// window. Colour only (capture off): a picture of this empty layer is just the page's black background, and
// the ring painted that over the gallery.
export function kymaRing(x: number, y: number, outcome: KymaOutcome = 'saved') {
  if (document.documentElement.dataset.lite !== undefined || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const host = document.createElement('div');
  host.setAttribute('aria-hidden', 'true');
  host.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:2147483000;';
  document.body.appendChild(host);
  const stop = cutOut(host);
  const c = kymaColours(outcome);
  const Ring = () => {
    const wave = React.useRef<DistortionWaveHandle>(null);
    React.useEffect(() => {
      const t = window.setTimeout(() => wave.current?.play({ source: { x: x - 20, y: y - 20, w: 40, h: 40 } }), 16);
      return () => window.clearTimeout(t);
    }, []);
    return (
      <DistortionWave ref={wave} type='center' palette={c.palette} waveStyle={KYMA_STYLE} capture={false} reducedMotion='system' prewarm={false} className='size-full' style={{ width: '100%', height: '100%' }}>
        <div style={{ width: '100%', height: '100%' }} />
      </DistortionWave>
    );
  };
  const root = createRoot(host);
  root.render(<Ring />);
  window.setTimeout(() => { stop(); root.unmount(); host.remove(); }, 1900);
}
