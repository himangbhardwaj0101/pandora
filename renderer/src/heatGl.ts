// The heat logo's one shader, shared by every logo in a window. Each logo used to have a WebGL context of
// its own and build its shader again for every change of colour, which on Windows holds the whole window
// still: Settings, Look has six logos. Now the shader is built once and the colours are just numbers.
import { HEAT } from './heat.glsl';

const VERT = '#version 300 es\nvoid main(){vec2 p=vec2(gl_VertexID<<1&2,gl_VertexID&2);gl_Position=vec4(p*2.-1.,0.,1.);}';
export type HeatLook = { colors: string; mode: number; glow: number; edge: number; time: number; fx: number };

let gl: WebGL2RenderingContext | null = null, buf: HTMLCanvasElement | null = null, uni: Record<string, WebGLUniformLocation | null> = {};
let users = 0, leave = 0;
const known = new Map<string, Float32Array>();
const rgb = (h: string) => [0, 2, 4].map((i) => parseInt(h.slice(1).substr(i, 2), 16) / 255);
function coloursOf(list: string) {
  let c = known.get(list);
  if (!c) { const cs = list.split(','); known.set(list, c = new Float32Array([0, 1, 2, 3, 4, 5].flatMap((i) => [...rgb(cs[Math.min(i, cs.length - 1)]), 1]))); }
  return c;
}

/** Ready to draw. False without WebGL2, and the logo stays the still P. */
export function wakeHeat(map: HTMLImageElement): boolean {
  if (gl && !gl.isContextLost()) return true;
  buf = document.createElement('canvas'); buf.width = buf.height = 2;
  const g = gl = buf.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false });
  if (!g) return false;
  const part = (kind: number, src: string) => { const s = g.createShader(kind)!; g.shaderSource(s, src); g.compileShader(s); return s; };
  const prog = g.createProgram()!;
  g.attachShader(prog, part(g.VERTEX_SHADER, VERT)); g.attachShader(prog, part(g.FRAGMENT_SHADER, HEAT)); g.linkProgram(prog);
  if (!g.getProgramParameter(prog, g.LINK_STATUS)) { gl = null; return false; }
  g.useProgram(prog);
  g.bindTexture(g.TEXTURE_2D, g.createTexture());
  g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, map);
  g.generateMipmap(g.TEXTURE_2D);
  g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.LINEAR_MIPMAP_LINEAR);
  g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MAG_FILTER, g.LINEAR);
  g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE);
  g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE);
  uni = {};
  ['u_image', 'u_res', 'u_time', 'u_colors', 'u_colorsCount', 'u_angle', 'u_innerGlow', 'u_contour', 'u_mode', 'u_fx'].forEach((n) => { uni[n] = g.getUniformLocation(prog, n); });
  g.uniform1i(uni.u_image, 0); g.uniform1f(uni.u_angle, 306);
  return true;
}

/** One frame, `w` pixels square, copied onto `paint`. */
export function drawHeat(paint: CanvasRenderingContext2D, w: number, o: HeatLook) {
  const g = gl!, b = buf!;
  if (b.width < w) { b.width = w; b.height = w; } // as big as the biggest logo; the others use its corner
  g.viewport(0, 0, w, w); g.clearColor(0, 0, 0, 0); g.clear(g.COLOR_BUFFER_BIT);
  g.uniform4fv(uni.u_colors, coloursOf(o.colors)); g.uniform1f(uni.u_colorsCount, o.colors.split(',').length); g.uniform1f(uni.u_mode, o.mode);
  g.uniform2f(uni.u_res, w, w); g.uniform1f(uni.u_time, o.time); g.uniform1f(uni.u_innerGlow, o.glow); g.uniform1f(uni.u_contour, o.edge); g.uniform1f(uni.u_fx, o.fx);
  g.drawArrays(g.TRIANGLES, 0, 3);
  paint.clearRect(0, 0, w, w); paint.drawImage(b, 0, b.height - w, w, w, 0, 0, w, w);
}

/** A logo is on the page. The graphics memory goes back a little after the last one has left. */
export function useHeat() {
  users++; window.clearTimeout(leave);
  return () => { if (!--users) leave = window.setTimeout(() => { gl?.getExtension('WEBGL_lose_context')?.loseContext(); gl = null; buf = null; }, 5000); };
}
