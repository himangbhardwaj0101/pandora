// Pandora's animated "heat" logo, the square spiral P: the Form export (Paper
// Shaders heat, Apache-2.0) drawn with WebGL2 from the bundled map, so nothing
// loads from the network. Shows the static P until the first frame (and for good
// if WebGL2 is missing or in Light mode), pauses when off screen, and holds still on the
// fully lit frame for reduced motion. The heat runs through once when the logo appears and
// when the pointer comes to it, then rests on that same frame: a logo that never stopped
// kept the processor and the graphics card busy all day.
import * as React from 'react';
import mapUrl from './assets/heat-map.png';
import { HEAT } from './heat.glsl';
import { Mark } from './Mark';
import { useLite } from './theme';
import { palettesNow, useLogoPalette } from './logoPalette';

const VERT = '#version 300 es\nvoid main(){vec2 p=vec2(gl_VertexID<<1&2,gl_VertexID&2);gl_Position=vec4(p*2.-1.,0.,1.);}';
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
// Picking a theme plays its motion again.
if (typeof window !== 'undefined') window.addEventListener('pd-theme', () => { for (const k of Object.keys(fxStart)) if (k.startsWith('app:')) delete fxStart[k]; });
const rgb = (h: string) => [0, 2, 4].map((i) => parseInt(h.slice(1).substr(i, 2), 16) / 255);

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
  const themeKey = theme ? 'pin:' + pinId : 'app:' + colors;
  React.useEffect(() => {
    const view = ref.current; if (!view) { setLive(false); return; }
    const calm = matchMedia('(prefers-reduced-motion: reduce)');
    let gl: WebGL2RenderingContext | null = null, raf = 0, shown = true, last = 0, stopped = false, restAt = 0;
    let uni: Record<string, WebGLUniformLocation | null> = {};
    const buf = document.createElement('canvas');
    const paint = view.getContext('2d');
    const wake = () => {
      if (gl && !gl.isContextLost()) return true;
      if (!mapImg) return false;
      gl = buf.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false });
      if (!gl) return false;
      const g = gl;
      const part = (kind: number, src: string) => { const s = g.createShader(kind)!; g.shaderSource(s, src); g.compileShader(s); return s; };
      const prog = g.createProgram()!;
      g.attachShader(prog, part(g.VERTEX_SHADER, VERT)); g.attachShader(prog, part(g.FRAGMENT_SHADER, HEAT)); g.linkProgram(prog);
      if (!g.getProgramParameter(prog, g.LINK_STATUS)) { gl = null; return false; }
      g.useProgram(prog);
      g.bindTexture(g.TEXTURE_2D, g.createTexture());
      g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, mapImg);
      g.generateMipmap(g.TEXTURE_2D);
      g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.LINEAR_MIPMAP_LINEAR);
      g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MAG_FILTER, g.LINEAR);
      g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE);
      g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE);
      uni = {};
      ['u_image', 'u_res', 'u_time', 'u_colors', 'u_colorsCount', 'u_angle', 'u_innerGlow', 'u_contour', 'u_mode', 'u_fx'].forEach((n) => { uni[n] = g.getUniformLocation(prog, n); });
      g.uniform1i(uni.u_image, 0); g.uniform1f(uni.u_angle, 306); g.uniform1f(uni.u_mode, mode);
      const cs = colors.split(','); g.uniform1f(uni.u_colorsCount, cs.length);
      g.uniform4fv(uni.u_colors, new Float32Array([0, 1, 2, 3, 4, 5].flatMap((i) => [...rgb(cs[Math.min(i, cs.length - 1)]), 1])));
      return true;
    };
    const draw = (at: number) => {
      const g = gl!; last = at; const time = now(speed, calm.matches);
      const w = Math.max(2, Math.round((view.clientWidth || size) * Math.min(devicePixelRatio || 1, 2)));
      if (view.width !== w) { view.width = w; view.height = w; }
      if (buf.width !== w) { buf.width = w; buf.height = w; }
      g.viewport(0, 0, w, w); g.clearColor(0, 0, 0, 0); g.clear(g.COLOR_BUFFER_BIT);
      g.uniform2f(uni.u_res, w, w); g.uniform1f(uni.u_time, time); g.uniform1f(uni.u_innerGlow, glow); g.uniform1f(uni.u_contour, edge); g.uniform1f(uni.u_fx, fxAmount(themeKey, calm.matches));
      g.drawArrays(g.TRIANGLES, 0, 3);
      paint?.clearRect(0, 0, w, w); paint?.drawImage(buf, 0, 0);
      setLive(true);
    };
    const tick = (now: number) => {
      if (!busy && clock >= restAt) { clock = restAt; try { draw(now); } catch { /* the last frame stays */ } raf = 0; return; }
      raf = gl && !gl.isContextLost() && !stopped ? requestAnimationFrame(tick) : 0;
      if (raf && now - last > 30) { try { draw(now); } catch { cancelAnimationFrame(raf); raf = 0; } }
    };
    const run = () => {
      if (stopped || raf || !shown || document.hidden) return;
      if (!wake()) { if (!mapImg) withMap(() => run()); return; } // no WebGL2: the static P stays
      restAt = FULL + ROUND * Math.max(1, Math.ceil((clock + ROUND / 4 - FULL) / ROUND));
      last = performance.now(); clockAt = 0; draw(last);
      if (!calm.matches) raf = requestAnimationFrame(tick);
    };
    const halt = () => { cancelAnimationFrame(raf); raf = 0; };
    const seen = new IntersectionObserver((es) => { shown = es[es.length - 1].isIntersecting; if (shown) run(); else halt(); });
    seen.observe(view);
    const onVis = () => (document.hidden ? halt() : run());
    document.addEventListener('visibilitychange', onVis);
    const near = view.closest<HTMLElement>('button, a, label') || view.parentElement;
    const onNear = () => run();
    near?.addEventListener('pointerenter', onNear);
    run();
    return () => {
      stopped = true; halt(); seen.disconnect(); document.removeEventListener('visibilitychange', onVis); near?.removeEventListener('pointerenter', onNear);
      gl?.getExtension('WEBGL_lose_context')?.loseContext();
    };
  }, [size, speed, glow, edge, colors, mode, themeKey, busy, lite]);
  return (
    <span className={`relative inline-block flex-none ${className}`} style={{ width: size, height: size }}>
      {/* Before the first frame (or without WebGL2): the full static P. Once live, a faint P stays
          underneath so the logo never disappears during the shader's dim phase. */}
      <span className={`absolute inset-0 grid place-items-center transition-opacity duration-500 ${live ? 'opacity-30 not-dark:opacity-60' : ''}`}>{live ? <Mark size={size} color={palette.faint} pad /> : <Mark size={size} heat={palette.still} />}</span>
      {!lite && <canvas ref={ref} role='img' aria-label='Pandora' className='absolute inset-0 block size-full' />}
    </span>
  );
}
