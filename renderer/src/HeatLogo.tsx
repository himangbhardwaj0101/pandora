// Pandora's animated "heat" logo, the square spiral P: the Form export (Paper
// Shaders heat, Apache-2.0) drawn with WebGL2 from the bundled map, so nothing
// loads from the network. Shows the static P until the first frame (and for good
// if WebGL2 is missing or in Light mode), pauses when off screen, and holds still on the
// fully lit frame for reduced motion. The heat runs through once when the logo appears and
// when the pointer comes to it, then rests on that same frame: a logo that never stopped
// kept the processor and the graphics card busy all day.
import * as React from 'react';
import mapUrl from './assets/heat-map.png';
import { drawHeat, useHeat, wakeHeat } from './heatGl';
import { Mark } from './Mark';
import { useLite } from './theme';
import { palettesNow, useLogoPalette } from './logoPalette';

let mapImg: HTMLImageElement | null = null;
const waiters: ((i: HTMLImageElement) => void)[] = [];
function withMap(done: (i: HTMLImageElement) => void) {
  if (mapImg) return done(mapImg);
  waiters.push(done);
  if (waiters.length > 1) return;
  const im = new Image();
  im.onload = () => { mapImg = im; waiters.splice(0).forEach((f) => f(im)); };
  im.src = mapUrl;
}
// One clock for every logo, so a logo that remounts (the star coming back after
// the menu closes) carries on where it was instead of replaying the dim start.
// It starts on the fully lit frame.
const FULL = 53.0, ROUND = 10; // the heat is back on that frame every 10 (see u_time in heat.glsl.ts)
let clock = FULL, clockAt = 0;
function now(speed: number, calm: boolean) {
  const t = performance.now();
  if (clockAt && !calm) clock += Math.min(0.2, (t - clockAt) / 1000) * speed;
  clockAt = t;
  return calm ? FULL : clock;
}
// When each theme's own motion started. Shared, so a logo that remounts (or a
// second logo of the same theme) carries on instead of replaying it.
const FX_HOLD = 3.6, FX_FADE = 1.4;
const fxStart: Record<string, number> = {};
function fxAmount(key: string, calm: boolean) {
  if (calm) return 0;
  const t = performance.now();
  if (fxStart[key] === undefined) fxStart[key] = t;
  const s = (t - fxStart[key]) / 1000;
  return s < FX_HOLD ? 1 : Math.max(0, 1 - (s - FX_HOLD) / FX_FADE);
}
// Picking a theme plays its motion again. Going light or dark only changes the colours.
let played = '';
if (typeof window !== 'undefined') window.addEventListener('pd-theme', (e) => {
  const t = (e as CustomEvent).detail;
  if (played && played !== t) for (const k of Object.keys(fxStart)) if (k.startsWith('app:')) delete fxStart[k];
  played = t;
});

// `busy` keeps the heat going for as long as the logo is there (it stands in for a spinner).
// `theme` pins the logo to one theme's colours (theme pickers); otherwise it follows the app's theme.
export function HeatLogo({ size = 28, className = '', theme, busy = false, ...over }: { busy?: boolean; size?: number; speed?: number; glow?: number; edge?: number; className?: string; theme?: string }) {
  const ref = React.useRef<HTMLCanvasElement>(null);
  const [live, setLive] = React.useState(false);
  const lite = useLite();
  const appPalette = useLogoPalette();
  const palette = (theme && palettesNow()[theme]) || appPalette;
  const colors = palette.colors.join(',');
  // Each theme opens with its own motion, then settles into the heat.
  const { mode } = palette.motion;
  const speed = over.speed ?? 1.5, glow = over.glow ?? 0.41, edge = over.edge ?? 0.46;
  // A logo pinned to one theme (theme cards) plays its motion each time it appears.
  const pinId = React.useId();
  const name = theme || document.documentElement.dataset.theme || 'default';
  const themeKey = theme ? 'pin:' + pinId : 'app:' + name;
  const drawn = React.useRef(''); // the theme it has played for, once it rests
  React.useEffect(() => {
    const view = ref.current; if (!view) { setLive(false); drawn.current = ''; return; }
    const calm = matchMedia('(prefers-reduced-motion: reduce)');
    const paint = view.getContext('2d'); if (!paint) return;
    const release = useHeat();
    let raf = 0, wait = 0, shown = true, stopped = false, restAt = 0, done = false, quiet = drawn.current === name && !busy;
    const draw = () => {
      const time = now(speed, calm.matches);
      const w = Math.max(2, Math.round((view.clientWidth || size) * Math.min(devicePixelRatio || 1, 2)));
      if (view.width !== w) { view.width = w; view.height = w; }
      drawHeat(paint, w, { colors, mode, glow, edge, time, fx: fxAmount(themeKey, calm.matches) });
      setLive(true);
    };
    // Thirty times a second, whatever the screen can do: asking for every frame of a fast screen costs as much as drawing.
    const next = () => { wait = window.setTimeout(() => { wait = 0; raf = requestAnimationFrame(tick); }, 24); };
    const tick = () => {
      raf = 0;
      if (stopped || !mapImg || !wakeHeat(mapImg)) return;
      const end = !busy && clock >= restAt;
      if (end) clock = restAt;
      try { draw(); } catch { return; /* the last frame stays */ }
      if (end) { done = true; drawn.current = name; } else next();
    };
    // Once it has rested, only the pointer (`again`) starts it: not the window coming back.
    const run = (again = false) => {
      if (stopped || raf || wait || !shown || document.hidden || (done && !again)) return;
      if (!mapImg) { withMap(() => run()); return; }
      if (!wakeHeat(mapImg)) return; // no WebGL2: the static P stays
      clockAt = 0;
      // Only its colours changed, or it came back into view: the same resting frame, drawn once.
      if (quiet) { quiet = false; done = true; draw(); return; }
      restAt = FULL + ROUND * Math.max(1, Math.ceil((clock + ROUND / 4 - FULL) / ROUND));
      done = calm.matches; drawn.current = ''; draw();
      if (!done) next();
    };
    const halt = () => { cancelAnimationFrame(raf); window.clearTimeout(wait); raf = wait = 0; };
    const seen = new IntersectionObserver((es) => { shown = es[es.length - 1].isIntersecting; if (shown) run(); else halt(); });
    seen.observe(view);
    const onVis = () => (document.hidden ? halt() : run());
    document.addEventListener('visibilitychange', onVis);
    const near = view.closest<HTMLElement>('button, a, label') || view.parentElement;
    const onNear = () => run(true);
    near?.addEventListener('pointerenter', onNear);
    run();
    return () => {
      stopped = true; halt(); seen.disconnect(); document.removeEventListener('visibilitychange', onVis); near?.removeEventListener('pointerenter', onNear);
      release();
    };
  }, [size, speed, glow, edge, colors, mode, name, themeKey, busy, lite]);
  return (
    <span className={`relative inline-block flex-none ${className}`} style={{ width: size, height: size }}>
      {/* Before the first frame (or without WebGL2): the full static P. Once live, a faint P stays
          underneath so the logo never disappears during the shader's dim phase. */}
      <span className={`absolute inset-0 grid place-items-center transition-opacity duration-500 ${live ? 'opacity-30 not-dark:opacity-60' : ''}`}>{live ? <Mark size={size} color={palette.faint} pad /> : <Mark size={size} heat={palette.still} />}</span>
      {!lite && <canvas ref={ref} role='img' aria-label='Pandora' className='absolute inset-0 block size-full' />}
    </span>
  );
}
