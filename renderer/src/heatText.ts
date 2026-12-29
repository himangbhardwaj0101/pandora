// Heat text: a word forms out of heat, letter by letter, then settles into the
// plain text. Pandora's own effect (WebGL2, written from scratch for this app),
// used for a few big moments only: the launch splash word and the first-run
// "Welcome to Pandora".
//
// How it works: the real text stays in the page (so layout, wrapping and screen
// readers are untouched) but is painted transparent while a canvas laid exactly
// over it draws the effect. The canvas copies the text with the same font and
// the same line breaks, so its last frame is the text itself; then the text gets
// its colour back and the canvas goes away.
// No React here, so the splash (which has none) can use it too.
//
// Off by itself (the text just shows) when WebGL2 is missing, with reduced
// motion, or when anything goes wrong.

const VERT = '#version 300 es\nvoid main(){vec2 p=vec2(gl_VertexID<<1&2,gl_VertexID&2);gl_Position=vec4(p*2.-1.,0.,1.);}';
const FRAG = `#version 300 es
precision highp float;
uniform sampler2D uSharp;   // r = the text, full resolution
uniform sampler2D uSoft;    // r = text blurred a little, g = when each letter starts (0..1), b = text blurred a lot
uniform vec2 uRes;
uniform float uT, uTime, uDpr;
uniform vec3 uRamp[6];
uniform int uN;
uniform vec3 uFg;
out vec4 o;
float hash(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float vnoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
  return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y); }
vec3 ramp(float r){
  float x = clamp(r, 0., 1.) * float(uN - 1);
  int i = int(min(floor(x), float(uN - 2)));
  return mix(uRamp[i], uRamp[i + 1], x - float(i));
}
void main(){
  vec2 uv = gl_FragCoord.xy / uRes; uv.y = 1. - uv.y;
  vec2 px = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y) / uDpr;    // css pixels
  float sharp = texture(uSharp, uv).r;
  vec4 s = texture(uSoft, uv);
  float n  = vnoise(px * .07 + vec2(0., uTime * .7));
  float n2 = vnoise(px * .21 - vec2(uTime * 1.1, uTime * .4));
  // each letter gets its own window of the timeline; a ragged, flowing front
  const float W = .46;
  float start = clamp(s.g + (n - .5) * .16 + (uv.y - .5) * .06, 0., 1.) * (1. - W);
  float h = clamp((uT - start) / W, 0., 1.);
  float settle = smoothstep(.2, .95, h);
  // shape: molten blobs that firm up into the letter
  float field = mix(s.r, sharp, settle) + (n2 - .5) * .42 * (1. - settle);
  float thr = mix(.78, .5, smoothstep(0., .6, h));
  float aa = max(fwidth(field), .02 * (1. - settle));
  float a = smoothstep(thr - aa, thr + aa, field) * step(.0001, h);
  a *= 1. - (hash(px + fract(uTime) * 61.) - .5) * .25 * (1. - settle);     // grain
  a = mix(a, sharp, smoothstep(.86, 1., h));                                // last frame = the text itself
  // colour: white-hot as it appears, cooling down the theme's ramp, then the text colour
  float r = 1. - smoothstep(0., .78, h) + sharp * .12 * (1. - h);
  vec3 col = mix(ramp(r), uFg, smoothstep(.72, 1., h));
  // a brief glow round the letters while they're hot
  float g = s.b * smoothstep(0., .12, h) * (1. - smoothstep(.35, .85, h)) * .5;
  vec3 gcol = ramp(.55);
  o = vec4(col * a + gcol * g * (1. - a), a + g * (1. - a));
}`;

export type HeatTextOptions = {
  ramp: string[];        // heat colours, any order (sorted dark to light here)
  duration?: number;     // ms, default 1600
  delay?: number;        // ms before it starts, default 0
  onDone?: () => void;
};

const lum = (hex: string) => { const [r, g, b] = rgb(hex); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
// Any CSS colour (hex, rgb(), oklch() from getComputedStyle) to 0..1 rgb, via a 1 px canvas.
let probe: CanvasRenderingContext2D | null = null;
function rgb(c: string): [number, number, number] {
  probe ||= document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  if (!probe) return [1, 1, 1];
  probe.clearRect(0, 0, 1, 1); probe.fillStyle = '#fff'; probe.fillStyle = c; probe.fillRect(0, 0, 1, 1);
  const d = probe.getImageData(0, 0, 1, 1).data;
  return [d[0] / 255, d[1] / 255, d[2] / 255];
}

let support: boolean | null = null;
/** Can this computer draw WebGL2 at all? Asked once. */
export function hasGl() {
  if (support === null) {
    try { const c = document.createElement('canvas'); const gl = c.getContext('webgl2'); support = !!gl; gl?.getExtension('WEBGL_lose_context')?.loseContext(); }
    catch { support = false; }
  }
  return support;
}
export function heatTextCan() {
  if (document.documentElement.dataset.lite !== undefined) return false; // Light mode: plain text
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return false;
  return hasGl();
}

// Box blur, three passes ≈ gaussian. Works on one channel of a small Float32 image.
function blur(src: Float32Array, w: number, h: number, r: number) {
  let a = src, b = new Float32Array(src.length);
  const pass = (from: Float32Array, to: Float32Array, horiz: boolean) => {
    const len = horiz ? w : h, lines = horiz ? h : w, k = 1 / (2 * r + 1);
    for (let l = 0; l < lines; l++) {
      const at = (i: number) => (horiz ? l * w + i : i * w + l);
      let sum = 0;
      for (let i = -r; i <= r; i++) sum += from[at(Math.min(len - 1, Math.max(0, i)))];
      for (let i = 0; i < len; i++) {
        to[at(i)] = sum * k;
        sum += from[at(Math.min(len - 1, i + r + 1))] - from[at(Math.max(0, i - r))];
      }
    }
  };
  for (let i = 0; i < 3; i++) { pass(a, b, true); pass(b, a, false); }
  return a;
}

// Plays the effect on `el` once. Returns a function that stops it (and shows the text).
export function playHeatText(el: HTMLElement, opts: HeatTextOptions): () => void {
  const done = () => opts.onDone?.();
  if (!heatTextCan()) { done(); return () => {}; }
  const prevColor = el.style.color, prevPos = el.style.position;
  const fg = getComputedStyle(el).color; // the colour the text settles into
  el.style.color = 'transparent';
  let canvas: HTMLCanvasElement | null = null, gl: WebGL2RenderingContext | null = null;
  let raf = 0, stopped = false, timer = 0;
  const cleanup = () => {
    if (stopped) return; stopped = true;
    cancelAnimationFrame(raf); clearTimeout(timer); clearTimeout(safety);
    window.removeEventListener('resize', onResize);
    el.style.color = prevColor; el.style.position = prevPos;
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
    canvas?.remove();
    done();
  };
  // Only a real change of the text's size stops it. Windows sends resize events when a
  // window first shows or moves between 100/125/150 % screens, which used to cut the
  // effect off half way.
  const w0 = el.offsetWidth, h0 = el.offsetHeight;
  const onResize = () => { if (Math.abs(el.offsetWidth - w0) > 1 || Math.abs(el.offsetHeight - h0) > 1) cleanup(); };
  window.addEventListener('resize', onResize);
  // never leave the text invisible, e.g. when frames stop while the window is hidden
  const safety = window.setTimeout(cleanup, (opts.delay ?? 0) + (opts.duration ?? 1600) + 2500);

  const start = () => {
    if (stopped) return;
    try {
      // Everything is measured in the element's own, untransformed space and the canvas
      // lives inside the element, so it moves, scales and fades with it (setup slides its
      // steps in; a canvas fixed to the screen was left behind and looked broken).
      const screenBox = el.getBoundingClientRect();
      const k = screenBox.width ? el.offsetWidth / screenBox.width : 1;
      const local = (q: DOMRect) => ({ left: (q.left - screenBox.left) * k, top: (q.top - screenBox.top) * k, right: (q.right - screenBox.left) * k, bottom: (q.bottom - screenBox.top) * k });
      const box = { left: 0, top: 0, width: el.offsetWidth, height: el.offsetHeight };
      const cs = getComputedStyle(el);
      const size = parseFloat(cs.fontSize) || 16;
      const pad = Math.ceil(size * 0.6);
      const dpr = window.devicePixelRatio || 1;
      const cw = Math.ceil(box.width + pad * 2), ch = Math.ceil(box.height + pad * 2);
      const W = Math.round(cw * dpr), H = Math.round(ch * dpr);
      const ox = box.left - pad, oy = box.top - pad;

      // 1. the text, word by word, exactly where the page put it
      const mask = document.createElement('canvas'); mask.width = W; mask.height = H;
      const m = mask.getContext('2d', { willReadFrequently: true })!;
      m.scale(dpr, dpr);
      m.font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
      (m as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = cs.letterSpacing === 'normal' ? '0px' : cs.letterSpacing;
      m.fillStyle = '#fff'; m.textBaseline = 'alphabetic';
      // 2. when each letter starts: reading order, in a small map
      const S = 4; // the soft map is a quarter of the size
      const sw = Math.max(1, Math.ceil(W / S)), sh = Math.max(1, Math.ceil(H / S));
      const delay = new Float32Array(sw * sh);
      const chars: { left: number; top: number; right: number; bottom: number }[] = [];
      const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      const range = document.createRange();
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        const t = node.textContent || '';
        for (const w of t.matchAll(/\S+/g)) {
          range.setStart(node, w.index!); range.setEnd(node, w.index! + w[0].length);
          const q = range.getClientRects()[0]; if (!q) continue; const r = local(q);
          const asc = m.measureText(w[0]).fontBoundingBoxAscent;
          m.fillText(w[0], r.left - ox, r.top - oy + asc);
        }
        for (let i = 0; i < t.length; i++) {
          if (/\s/.test(t[i])) continue;
          range.setStart(node, i); range.setEnd(node, i + 1);
          const q = range.getClientRects()[0]; if (q) chars.push(local(q));
        }
      }
      if (!chars.length) { cleanup(); return; }
      // group the letters into lines; every pixel takes its time from the nearest
      // letters on its line (smoothly between letter centres), so the front has no seams
      const lines: { top: number; bottom: number; xs: number[]; vs: number[] }[] = [];
      chars.forEach((r, i) => {
        let line = lines[lines.length - 1];
        if (!line || Math.abs(line.top - r.top) > 2) lines.push(line = { top: r.top, bottom: r.bottom, xs: [], vs: [] });
        line.xs.push((r.left + r.right) / 2 - ox); line.vs.push(chars.length > 1 ? i / (chars.length - 1) : 0);
      });
      const bands = lines.map((l, i) => (i ? ((lines[i - 1].bottom + l.top) / 2 - oy) : -Infinity));
      for (let y = 0; y < sh; y++) {
        const cy = (y + 0.5) * S / dpr;
        let li = 0; while (li + 1 < lines.length && cy >= bands[li + 1]) li++;
        const { xs, vs } = lines[li];
        for (let x = 0, k = 0; x < sw; x++) {
          const cx = (x + 0.5) * S / dpr;
          while (k + 1 < xs.length && xs[k + 1] < cx) k++;
          let v: number;
          if (cx <= xs[0]) v = vs[0];
          else if (k + 1 >= xs.length) v = vs[xs.length - 1];
          else v = vs[k] + (vs[k + 1] - vs[k]) * (cx - xs[k]) / Math.max(1e-3, xs[k + 1] - xs[k]);
          delay[y * sw + x] = v;
        }
      }

      const img = m.getImageData(0, 0, W, H).data;
      const sharp = new Uint8Array(W * H);
      for (let i = 0; i < W * H; i++) sharp[i] = img[i * 4 + 3];
      // shrink the text to the small map, then blur it two ways
      const small = new Float32Array(sw * sh);
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) small[Math.min(sh - 1, (y / S) | 0) * sw + Math.min(sw - 1, (x / S) | 0)] += sharp[y * W + x] / (255 * S * S);
      const near = blur(small.slice(), sw, sh, Math.max(1, Math.round(size * 0.07 * dpr / S)));
      const wide = blur(small.slice(), sw, sh, Math.max(1, Math.round(size * 0.28 * dpr / S)));
      const soft = new Uint8Array(sw * sh * 4);
      for (let i = 0; i < sw * sh; i++) {
        // the blur thins the letters out; scale it back so 0.5 sits near the letter edge
        soft[i * 4] = Math.min(255, near[i] * 1.6 * 255);
        soft[i * 4 + 1] = delay[i] * 255;
        soft[i * 4 + 2] = Math.min(255, wide[i] * 2.2 * 255);
        soft[i * 4 + 3] = 255;
      }

      // 3. the canvas over the text
      canvas = document.createElement('canvas');
      canvas.width = W; canvas.height = H;
      canvas.setAttribute('aria-hidden', 'true');
      if (getComputedStyle(el).position === 'static') el.style.position = 'relative';
      Object.assign(canvas.style, { position: 'absolute', left: `${ox}px`, top: `${oy}px`, width: `${cw}px`, height: `${ch}px`, pointerEvents: 'none', zIndex: '2147483000' });
      gl = canvas.getContext('webgl2', { premultipliedAlpha: true, antialias: false });
      if (!gl) { cleanup(); return; }
      const sh_ = (type: number, src: string) => { const s = gl!.createShader(type)!; gl!.shaderSource(s, src); gl!.compileShader(s); if (!gl!.getShaderParameter(s, gl!.COMPILE_STATUS)) throw new Error(gl!.getShaderInfoLog(s) || 'shader'); return s; };
      const prog = gl.createProgram()!;
      gl.attachShader(prog, sh_(gl.VERTEX_SHADER, VERT)); gl.attachShader(prog, sh_(gl.FRAGMENT_SHADER, FRAG));
      gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog) || 'link');
      gl.useProgram(prog);
      const tex = (unit: number, w: number, h: number, fmt: number, ifmt: number, data: Uint8Array) => {
        const t = gl!.createTexture(); gl!.activeTexture(gl!.TEXTURE0 + unit); gl!.bindTexture(gl!.TEXTURE_2D, t);
        gl!.pixelStorei(gl!.UNPACK_ALIGNMENT, 1);
        gl!.texImage2D(gl!.TEXTURE_2D, 0, ifmt, w, h, 0, fmt, gl!.UNSIGNED_BYTE, data);
        gl!.texParameteri(gl!.TEXTURE_2D, gl!.TEXTURE_MIN_FILTER, gl!.LINEAR); gl!.texParameteri(gl!.TEXTURE_2D, gl!.TEXTURE_MAG_FILTER, gl!.LINEAR);
        gl!.texParameteri(gl!.TEXTURE_2D, gl!.TEXTURE_WRAP_S, gl!.CLAMP_TO_EDGE); gl!.texParameteri(gl!.TEXTURE_2D, gl!.TEXTURE_WRAP_T, gl!.CLAMP_TO_EDGE);
      };
      tex(0, W, H, gl.RED, gl.R8, sharp);
      tex(1, sw, sh, gl.RGBA, gl.RGBA8, soft);
      const U = (n: string) => gl!.getUniformLocation(prog, n);
      gl.uniform1i(U('uSharp'), 0); gl.uniform1i(U('uSoft'), 1);
      gl.uniform2f(U('uRes'), W, H); gl.uniform1f(U('uDpr'), dpr);
      const ramp = [...opts.ramp].sort((a, b) => lum(a) - lum(b)).slice(-6);
      if (ramp.length < 2) ramp.unshift(ramp[0] || '#888888');
      gl.uniform3fv(U('uRamp'), new Float32Array(ramp.flatMap(rgb)));
      gl.uniform1i(U('uN'), ramp.length);
      gl.uniform3fv(U('uFg'), new Float32Array(rgb(fg)));
      const uT = U('uT'), uTime = U('uTime');
      gl.viewport(0, 0, W, H);
      el.appendChild(canvas);

      const dur = opts.duration ?? 1600;
      let t0 = 0;
      const frame = (now: number) => {
        if (stopped) return;
        if (!t0) t0 = now;
        const p = Math.min(1, (now - t0) / dur);
        gl!.uniform1f(uT, p); gl!.uniform1f(uTime, (now - t0) / 1000);
        gl!.clearColor(0, 0, 0, 0); gl!.clear(gl!.COLOR_BUFFER_BIT);
        gl!.drawArrays(gl!.TRIANGLES, 0, 3);
        if (p < 1) raf = requestAnimationFrame(frame);
        else raf = requestAnimationFrame(cleanup); // the last frame is the text; hand back to it
      };
      raf = requestAnimationFrame(frame);
    } catch {
      cleanup();
    }
  };
  // wait for the font, so the copy matches the text
  const fontReady = document.fonts?.ready ?? Promise.resolve();
  timer = window.setTimeout(() => { fontReady.then(() => requestAnimationFrame(start), () => cleanup()); }, opts.delay ?? 0);
  return cleanup;
}

// The same idea without WebGL, for small or transparent windows (the launch splash):
// letters arrive one after another, white-hot and blurred, and cool into the text
// colour through the theme's heat ramp. Plain CSS, so it can't glitch on any GPU.
export function playHeatTextCss(el: HTMLElement, opts: HeatTextOptions): () => void {
  const text = el.textContent || '';
  const ramp = [...opts.ramp].sort((a, b) => lum(a) - lum(b));
  const hot = ramp[ramp.length - 1] || '#fff', mid = ramp[Math.floor(ramp.length / 2)] || hot;
  const dur = opts.duration ?? 1300, delay = opts.delay ?? 0;
  const n = Math.max(1, text.length);
  const each = Math.max(260, dur * 0.55), stagger = (dur - each) / Math.max(1, n - 1);
  const fg = getComputedStyle(el).color;
  el.setAttribute('aria-label', text);
  el.textContent = '';
  const spans = [...text].map((ch, i) => {
    const sp = document.createElement('span');
    sp.textContent = ch; sp.setAttribute('aria-hidden', 'true');
    sp.style.display = 'inline-block'; sp.style.whiteSpace = 'pre';
    el.appendChild(sp);
    return sp.animate([
      { opacity: 0, color: hot, filter: 'blur(5px)', transform: 'translateY(2px) scale(1.08)', textShadow: `0 0 10px ${mid}` },
      { opacity: 1, color: hot, filter: 'blur(1.5px)', transform: 'translateY(0) scale(1.02)', textShadow: `0 0 8px ${mid}`, offset: 0.35 },
      { opacity: 1, color: mid, filter: 'blur(0px)', transform: 'none', textShadow: `0 0 4px ${mid}`, offset: 0.65 },
      { opacity: 1, color: fg, filter: 'blur(0px)', transform: 'none', textShadow: '0 0 0 transparent' },
    ], { duration: each, delay: delay + i * stagger, easing: 'cubic-bezier(.2,.7,.2,1)', fill: 'both' });
  });
  let stopped = false;
  const stop = () => { if (stopped) return; stopped = true; spans.forEach((a) => a.cancel()); el.textContent = text; el.removeAttribute('aria-label'); opts.onDone?.(); };
  Promise.all(spans.map((a) => a.finished)).then(stop, stop);
  return stop;
}
