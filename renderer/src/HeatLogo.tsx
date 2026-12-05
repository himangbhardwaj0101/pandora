// Pandora's animated "heat" logo: the Form export (Paper Shaders heat,
// Apache-2.0) drawn with WebGL2. Shows the static star until the first frame,
// pauses when off screen, and holds still for reduced motion.
import * as React from 'react';
import mapUrl from './assets/heat-map.png';
import { HEAT } from './heat.glsl';
import { Mark } from './Mark';

const VERT = '#version 300 es\nvoid main(){vec2 p=vec2(gl_VertexID<<1&2,gl_VertexID&2);gl_Position=vec4(p*2.-1.,0.,1.);}';
const COLORS = ['#241069', '#7735FF', '#D44DFF', '#F1CBFF'];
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
const FULL = 56.5;
let clock = FULL, clockAt = 0;
function now(speed: number, calm: boolean) {
  const t = performance.now();
  if (clockAt && !calm) clock += Math.min(0.2, (t - clockAt) / 1000) * speed;
  clockAt = t;
  return calm ? FULL : clock;
}
const rgb = (h: string) => [0, 2, 4].map((i) => parseInt(h.slice(1).substr(i, 2), 16) / 255);

export function HeatLogo({ size = 28, speed = 0.75, glow = 0.71, edge = 0.54, className = '' }: { size?: number; speed?: number; glow?: number; edge?: number; className?: string }) {
  const ref = React.useRef<HTMLCanvasElement>(null);
  const [live, setLive] = React.useState(false);
  React.useEffect(() => {
    const view = ref.current; if (!view) return;
    const calm = matchMedia('(prefers-reduced-motion: reduce)');
    let gl: WebGL2RenderingContext | null = null, raf = 0, shown = true, last = 0, stopped = false;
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
      ['u_image', 'u_res', 'u_time', 'u_colors', 'u_angle', 'u_innerGlow', 'u_contour'].forEach((n) => { uni[n] = g.getUniformLocation(prog, n); });
      g.uniform1i(uni.u_image, 0); g.uniform1f(uni.u_angle, 181);
      g.uniform4fv(uni.u_colors, new Float32Array(COLORS.flatMap((c) => [...rgb(c), 1])));
      return true;
    };
    const draw = (at: number) => {
      const g = gl!; last = at; const time = now(speed, calm.matches);
      const w = Math.max(2, Math.round((view.clientWidth || size) * Math.min(devicePixelRatio || 1, 2)));
      if (view.width !== w) { view.width = w; view.height = w; }
      if (buf.width !== w) { buf.width = w; buf.height = w; }
      g.viewport(0, 0, w, w); g.clearColor(0, 0, 0, 0); g.clear(g.COLOR_BUFFER_BIT);
      g.uniform2f(uni.u_res, w, w); g.uniform1f(uni.u_time, time); g.uniform1f(uni.u_innerGlow, glow); g.uniform1f(uni.u_contour, edge);
      g.drawArrays(g.TRIANGLES, 0, 3);
      paint?.clearRect(0, 0, w, w); paint?.drawImage(buf, 0, 0);
      setLive(true);
    };
    const tick = (now: number) => {
      raf = gl && !gl.isContextLost() && !stopped ? requestAnimationFrame(tick) : 0;
      if (raf && now - last > 30) { try { draw(now); } catch { cancelAnimationFrame(raf); raf = 0; } }
    };
    const run = () => {
      if (stopped || raf || !shown || document.hidden) return;
      if (!wake()) { withMap(() => run()); return; }
      last = performance.now(); draw(last);
      if (!calm.matches) raf = requestAnimationFrame(tick);
    };
    const halt = () => { cancelAnimationFrame(raf); raf = 0; };
    const seen = new IntersectionObserver((es) => { shown = es[es.length - 1].isIntersecting; if (shown) run(); else halt(); });
    seen.observe(view);
    const onVis = () => (document.hidden ? halt() : run());
    document.addEventListener('visibilitychange', onVis);
    run();
    return () => {
      stopped = true; halt(); seen.disconnect(); document.removeEventListener('visibilitychange', onVis);
      gl?.getExtension('WEBGL_lose_context')?.loseContext();
    };
  }, [size, speed, glow, edge]);
  return (
    <span className={`relative inline-block flex-none ${className}`} style={{ width: size, height: size }}>
      {/* A faint mark stays underneath once the shader runs, so the logo never looks cut up in its dim phase. */}
      <span className={`absolute inset-[18%] text-[color:var(--heat-1)] transition-opacity duration-500 ${live ? 'opacity-30' : ''}`}><Mark size={Math.round(size * 0.64)} /></span>
      <canvas ref={ref} role='img' aria-label='Pandora' className='absolute inset-0 block size-full' />
    </span>
  );
}
