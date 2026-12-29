/*! Marble, from Fabric Kit (github.com/inkspireadi/fabric-kit), changed for Pandora: it lets go of everything when it
 * goes, stops when the window is hidden, stands still with reduced motion, and takes its colours from the theme.
 *
 * MIT License
 *
 * Copyright (c) 2026 Aditya Sur
 *
 * Permission is hereby granted, free of charge, to any person obtaining a copy
 * of this software and associated documentation files (the "Software"), to deal
 * in the Software without restriction, including without limitation the rights
 * to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
 * copies of the Software, and to permit persons to whom the Software is
 * furnished to do so, subject to the following conditions:
 *
 * The above copyright notice and this permission notice shall be included in all
 * copies or substantial portions of the Software.
 *
 * THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
 * IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
 * FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
 * AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
 * LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
 * OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
 * SOFTWARE.
 */
/*
 * marble-engine.js — a clear glass marble on a page of text. The text is the
 * page's own (real, selectable); the marble is ray-traced over it in WebGL:
 * each pixel of the ball refracts into the glass, out through the far side and
 * down onto the table, so the words under it come up magnified (about 2×) and
 * bent round its edge. The glass is clear: nothing inside it, no tint. It
 * reflects a dark studio (a window up to the left, its bars showing, a bare
 * bulb's glint, a strip light low on the right) and the table round it, and
 * casts a soft shadow with the bright spot a glass ball focuses into it. The
 * lamps are at real places in the room, so the highlights slide over the
 * glass as it rolls. It sounds like one too: a click off the edges, a soft
 * rumble as it rolls.
 *
 * Drag it and let go to throw it; it rolls, slows, and bounces off the edges.
 *
 *   const m = new Marble(root, { size: 140 });
 *   m.set({ size });  m.push(vx, vy);  m.destroy();
 */

const IOR = [1.3575, 1.36, 1.3625];         // red, green, blue: a little dispersion at the edge (a soft glass: about 2× through the middle)
// The room's lamps, as directions from the middle of the page and a page's size away (y is down the page):
// near enough that the ball's place on the page changes how it catches them.
const LAMP = norm([-0.45, -0.55, 0.7]);   // the light that casts the shadow: up and to the left
const WINDOW = norm([-0.5, -0.62, 0.62]); // the window it reflects (a little lower, so it sits out towards the rim)
const BULB = norm([-0.08, -0.62, 0.78]);  // a bare bulb: the glint
const STRIP = norm([0.84, 0.42, 0.26]);   // a strip light, low on the right
const FRICTION = 150;                     // rolling resistance, px/s²
const DRAG = 0.4;                         // and a little more the faster it goes, 1/s
const REST = [0.86, 0.62];               // where it lies to begin with, out of the way of the words
const BOUNCE = 0.52;                      // speed kept off an edge

function norm(v) { const l = Math.hypot(...v); return v.map(x => x / l); }
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

const VS = `#version 300 es
in vec2 a;
uniform vec4 u_box;     // the quad: x, y, w, h in css px
uniform vec2 u_size;    // the root, css px
out vec2 v_p;
void main() {
  v_p = u_box.xy + a * u_box.zw;
  gl_Position = vec4(v_p / u_size * vec2(2.0, -2.0) + vec2(-1.0, 1.0), 0.0, 1.0);
}`;

const FS = `#version 300 es
precision highp float;
in vec2 v_p;
out vec4 o;
uniform sampler2D u_page;   // the text's coverage, drawn white on black
uniform vec2 u_size;        // css px
uniform float u_fade;       // px the text fades over at the top and bottom
uniform vec3 u_c;           // the ball's centre (x, y down the page, z up off it = radius)
uniform float u_r;
uniform vec3 u_L;           // towards the lamp that casts the shadow, from the ball
uniform vec3 u_mid;         // the middle of the page (css px; z 0)
uniform vec3 u_win, u_bulb, u_strip;   // where the room's lamps are (css px, z up off the page)
uniform vec3 u_bg, u_ink, u_lens;   // the table, its text, the text seen through the glass (linear)
uniform float u_lt;         // 1 on a light page
uniform float u_px;         // css px per device pixel
uniform float u_a;          // opacity (fades in)

float ink(vec2 p) {
  float on = step(0.0, p.x) * step(0.0, p.y) * step(p.x, u_size.x) * step(p.y, u_size.y);
  float f = clamp(p.y / u_fade, 0.0, 1.0) * clamp((u_size.y - p.y) / u_fade, 0.0, 1.0);
  return texture(u_page, p / u_size).r * on * f;
}

// where a ray from the glass lands on the table (rays going up land nowhere)
vec2 land(vec3 p, vec3 d) { return p.xy + d.xy * (p.z / max(-d.z, 1e-3)); }

float rbox(vec2 q, vec2 b, float r) { return length(max(abs(q) - b + r, 0.0)) - r; }

// a flat lamp at c, facing the middle of the page: where the ray p + d·t meets it, in its own px (z: 1 if it does)
vec3 panel(vec3 c, vec3 p, vec3 d) {
  vec3 n = normalize(u_mid - c);
  float dn = dot(d, n);
  float t = dot(c - p, n) / min(dn, -1e-4);
  vec3 h = p + d * t, U = normalize(cross(n, vec3(0.0, 0.0, 1.0))), V = cross(U, n);
  return vec3(dot(h - c, U), dot(h - c, V), step(dn, -1e-4) * step(0.0, t));
}

// The room the ball reflects, seen from p on the glass along d: dark (bright on a light page), with lamps at
// real places in it (a window up to the left, a bare bulb, a strip low on the right). They're near enough
// that where the ball is changes where they land on it: roll it and its highlights slide over the glass.
vec3 env(vec3 p, vec3 d) {
  float up = smoothstep(-0.1, 1.0, d.z);
  vec3 c = mix(mix(vec3(0.004), vec3(0.022), up), mix(vec3(0.42), vec3(0.9), up), u_lt);
  // a window of four panes: its bars show in the reflection, as a real window's do
  vec3 w = panel(u_win, p, d);
  vec2 q = w.xy / length(u_win - u_mid);
  float kb = rbox(q, vec2(0.3, 0.2), 0.05);
  float bars = smoothstep(0.012, 0.022, abs(q.x)) * smoothstep(0.012, 0.022, abs(q.y));
  float key = (1.0 - smoothstep(-0.02, 0.02, kb)) * bars * w.z;
  c += vec3(1.0, 0.985, 0.96) * (key * mix(30.0, 10.0, u_lt) + exp(-max(kb, 0.0) * 7.0) * w.z * mix(0.45, 0.15, u_lt));
  // a bare bulb off to one side: a hard pin-point glint
  float b = dot(d, normalize(u_bulb - p));
  c += vec3(1.0, 0.97, 0.92) * (smoothstep(0.99955, 0.99992, b) * 60.0 + smoothstep(0.985, 1.0, b) * mix(1.2, 0.3, u_lt));
  // a tall strip light low on the right
  vec3 sp = panel(u_strip, p, d);
  vec2 sq = sp.xy / length(u_strip - u_mid);
  float strip = (1.0 - smoothstep(-0.02, 0.03, rbox(sq, vec2(0.035, 0.5), 0.035))) * sp.z;
  c += vec3(0.88, 0.92, 1.0) * strip * mix(9.0, 1.5, u_lt);
  return c;
}

// the table in the ball's shadow: x how dark, y the caustic it focuses
vec2 shade(vec2 p) {
  vec3 d = u_c - vec3(p, 0.0);
  float t = dot(d, u_L);
  float m = length(d - u_L * t) / u_r;
  float soft = 0.05 + 0.1 * t / u_r;
  float occ = (1.0 - smoothstep(1.0 - soft, 1.0 + soft, m)) * step(0.0, t);
  float f = ${(IOR[1] / (2 * (IOR[1] - 1))).toFixed(3)} * u_r;                                // a ball lens's focus, from its centre
  float spread = max(0.2, abs(t - f) / f + 0.08);
  float caus = occ * exp(-(m * m) / (spread * spread)) / (spread * spread);
  float rr = length(p - u_c.xy) / u_r;
  float ao = 0.55 * exp(-max(rr - 0.92, 0.0) * 7.0);   // dark where it sits
  // (where it focuses the light, the shadow isn't dark at all)
  return vec2(max(occ * mix(0.5, 0.16, u_lt) * (1.0 - clamp(caus * 0.12, 0.0, 1.0)), ao * mix(0.8, 0.3, u_lt)), caus);
}

vec3 tone(vec3 c) {   // highlights roll off; the rest is left alone
  vec3 k = 0.82 + 0.18 * (1.0 - exp(-(c - 0.82) / 0.18));
  return mix(c, k, step(0.82, c));
}

void main() {
  vec2 p = v_p;
  vec3 C = u_c;
  float R = u_r;
  vec2 dp = p - C.xy;
  float r = length(dp);

  // ---- the table round the ball: its shadow, and the light it focuses
  vec2 sh = shade(p);
  float ca = clamp(sh.y * mix(0.03, 0.0, u_lt), 0.0, 0.42);
  float dark = sh.x;
  vec4 under = vec4(vec3(1.0, 0.96, 0.88) * ca, 1.0 - (1.0 - dark) * (1.0 - ca));

  // ---- the ball
  // (worked out for every pixel of the quad, so the texture lookups stay in uniform control flow)
  float cover = clamp((R - r) / u_px + 0.5, 0.0, 1.0);
  vec4 ball;
  {
    vec2 rp = dp * min(1.0, (R - 0.02) / max(r, 1e-4));
    vec3 P = vec3(C.xy + rp, C.z + sqrt(max(R * R - dot(rp, rp), 0.0)));
    vec3 N = (P - C) / R;
    vec3 I = vec3(0.0, 0.0, -1.0);
    float F = 0.04 + 0.96 * pow(1.0 - clamp(N.z, 0.0, 1.0), 5.0);

    // reflected: the room, or (low on the ball) the table round it
    vec3 Rf = reflect(I, N);
    vec2 rl = land(P, Rf);
    vec3 tab = mix(u_bg, u_ink, ink(rl)) * (1.0 - shade(rl).x);
    vec3 refl = mix(env(P, Rf), tab, smoothstep(0.02, -0.06, Rf.z));

    // refracted, one path per colour: in, across, out, and down onto the page. Clear glass: nothing in it,
    // nothing tinting it, so all it shows is the page, bigger and bent
    vec3 thru;
    for (int k = 0; k < 3; k++) {
      float n = k == 0 ? ${IOR[0]} : k == 1 ? ${IOR[1]} : ${IOR[2]};
      vec3 T1 = refract(I, N, 1.0 / n);
      vec3 P2 = P + T1 * (-2.0 * dot(T1, P - C));
      vec3 T2 = refract(T1, -(P2 - C) / R, n);
      vec2 at = land(P2, T2);
      // Where the glass stretches the page hard one way (the ring where the picture folds over, and rays that
      // leave nearly level), the words smear into streaks whose colours split wide apart. Glass that bent
      // would blur them anyway: they fade out there.
      vec2 jx = dFdx(at), jy = dFdy(at);
      float squeeze = abs(jx.x * jy.y - jx.y * jy.x) / max(length(vec4(jx, jy)), 1e-5) / u_px;
      float w = ink(at) * smoothstep(0.07, 0.2, squeeze) * smoothstep(-0.06, -0.32, T2.z);
      thru[k] = mix(u_bg, u_lens, w)[k];
    }

    vec3 col = thru * (1.0 - F) + refl * F;
    // the very edge, a hair's width: light on a dark page, a soft grey on a light one, so the ball has an outline
    float edge = smoothstep(R - 1.6 * u_px, R - 0.2 * u_px, r);
    col = mix(col, mix(vec3(0.16), u_bg * 0.6, u_lt), edge * 0.8);
    col = pow(tone(col), vec3(1.0 / 2.2));
    ball = vec4(col, 1.0);
  }

  o = mix(under, ball, cover) * u_a;
}`;

/** @param {string} s @returns {[number, number, number]} an sRGB colour in 0–1 */
function parse(s, g) {
  g.clearRect(0, 0, 1, 1);
  g.fillStyle = "#000"; g.fillStyle = s;
  g.fillRect(0, 0, 1, 1);
  const d = g.getImageData(0, 0, 1, 1).data;
  return [d[0] / 255, d[1] / 255, d[2] / 255];
}
const lin = c => c.map(x => Math.pow(x, 2.2));

export class Marble {
  /**
   * @param {HTMLElement} root  the .mbl element: holds `.mbl-text`, `canvas.mbl-canvas` and the `.mbl-ball` handle
   * @param {{ size?: number, sound?: boolean }} [options]  size: the marble's width, px · sound: a click off the edges and
   *   a rumble as it rolls (from the first time it's touched: browsers only play sound after a gesture)
   */
  constructor(root, { size = 140, sound = true } = {}) {
    this.root = root;
    this.text = /** @type {HTMLElement} */ (root.querySelector(".mbl-text"));
    this.cv = /** @type {HTMLCanvasElement} */ (root.querySelector(".mbl-canvas"));
    this.ball = /** @type {HTMLElement} */ (root.querySelector(".mbl-ball"));
    this.reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
    this.size = size;
    this.sound = new Sound(sound);
    this.rolled = 0;
    this.w = 0; this.h = 0; this.d = 1;
    this.x = 0; this.y = 0; this.vx = 0; this.vy = 0;
    this.placed = false; this.shown = 0; this.started = false;
    /** @type {{ id: number, dx: number, dy: number, tx: number, ty: number } | null} */
    this.drag = null;
    this.raf = 0; this.last = 0; this.visible = false; this.dirty = true;
    this.frame = this.frame.bind(this);
    this.ac = new AbortController();
    const on = { signal: this.ac.signal };

    this.pc = document.createElement("canvas");
    this.pg = /** @type {CanvasRenderingContext2D} */ (this.pc.getContext("2d", { willReadFrequently: true }));

    this.gl = /** @type {WebGL2RenderingContext | null} */ (this.cv.getContext("webgl2", { alpha: true, premultipliedAlpha: true, antialias: false }));
    if (!this.gl || this.gl.isContextLost()) { this.gl = null; root.setAttribute("data-fallback", ""); }
    else this.#programs();

    this.#wire();
    this.ro = new ResizeObserver(() => this.#resize());
    this.ro.observe(root);
    this.mo = new MutationObserver(() => { this.dirty = true; this.#kick(); });
    this.mo.observe(this.text, { childList: true, characterData: true, subtree: true });
    this.io = new IntersectionObserver(([e]) => {
      this.visible = e.isIntersecting;
      if (!this.visible && this.started) this.#rest();
      if (this.visible) { this.#start(); this.#kick(); }
    }, { threshold: 0.25 });
    this.io.observe(root);
    this.themes = new MutationObserver(recs => { if (recs.length) { this.colours = null; this.#kick(); } });
    this.themes.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme", "data-mode", "class", "style"] });
    const fonts = () => { this.dirty = true; this.#kick(); };
    document.fonts?.addEventListener?.("loadingdone", fonts, on);
    document.addEventListener("visibilitychange", () => { if (document.hidden) this.#rest(); }, on);
    document.fonts?.ready.then(() => !this.dead && fonts());
    this.cv.addEventListener("webglcontextlost", e => e.preventDefault(), on);
    this.cv.addEventListener("webglcontextrestored", () => { this.#programs(); this.dirty = true; this.#kick(); }, on);
    this.#resize();
  }

  /** @param {{ size?: number, sound?: boolean }} o */
  set({ size, sound } = {}) {
    if (size != null && size !== this.size) { this.size = size; this.#keepIn(); this.#kick(); }
    if (sound != null) this.sound.on = sound;
  }

  /** Give it a push, px/s. */
  push(vx, vy) { this.vx += vx; this.vy += vy; this.#kick(); }

  destroy() {
    this.dead = true;
    cancelAnimationFrame(this.raf);
    this.ro?.disconnect(); this.mo?.disconnect(); this.io?.disconnect(); this.themes?.disconnect();
    this.sound.destroy();
    this.ac.abort();
    this.gl?.getExtension("WEBGL_lose_context")?.loseContext();
  }

  /** Stop where it is, and be quiet. */
  #rest() { cancelAnimationFrame(this.raf); this.raf = 0; this.vx = this.vy = 0; this.drag = null; this.root.removeAttribute("data-dragging"); this.sound.sleep(); }

  // in a narrow note it lies under the words, not on them
  #restY() { return this.w < 620 ? this.h - this.radius - 12 : this.h * REST[1]; }

  get radius() { return Math.max(12, Math.min(this.size / 2, Math.min(this.w, this.h) * 0.22)); }

  // ---------------------------------------------------------------- set up

  #programs() {
    const gl = /** @type {WebGL2RenderingContext} */ (this.gl);
    const p = gl.createProgram();
    for (const [type, src] of [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, FS]]) {
      const s = /** @type {WebGLShader} */ (gl.createShader(type));
      gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(s));
      gl.attachShader(p, s);
    }
    gl.bindAttribLocation(p, 0, "a");
    gl.linkProgram(p);
    this.prog = p;
    /** @type {Record<string, WebGLUniformLocation | null>} */
    this.u = {};
    for (const n of ["u_box", "u_size", "u_page", "u_fade", "u_c", "u_r", "u_L", "u_mid", "u_win", "u_bulb", "u_strip", "u_bg", "u_ink", "u_lens", "u_lt", "u_px", "u_a"]) this.u[n] = gl.getUniformLocation(p, n);
    const b = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, b);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    this.tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const an = gl.getExtension("EXT_texture_filter_anisotropic");
    if (an) gl.texParameterf(gl.TEXTURE_2D, an.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, gl.getParameter(an.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  }

  #wire() {
    const el = this.ball, on = { signal: this.ac.signal };
    const local = e => {
      const r = this.root.getBoundingClientRect(), k = this.root.offsetWidth / (r.width || 1);
      return [(e.clientX - r.left) * k, (e.clientY - r.top) * k];
    };
    const up = (/** @type {PointerEvent | null} */ e) => {
      if (!this.drag || (e && e.pointerId !== this.drag.id)) return;
      if (e) try { el.releasePointerCapture(e.pointerId); } catch { /* not held */ }
      this.drag = null;
      this.root.removeAttribute("data-dragging");
      const s = Math.hypot(this.vx, this.vy), max = 2600;
      if (s > max) { this.vx *= max / s; this.vy *= max / s; }
      this.#kick();
    };
    el.addEventListener("pointerdown", e => {
      if (e.button !== 0 || this.drag) return;
      e.preventDefault();
      e.stopPropagation();   // (it's the marble's, not a swipe of whatever it sits in)
      try { el.setPointerCapture(e.pointerId); } catch { /* the pointer's already gone */ }
      this.touched = true;
      this.sound.wake();
      this.sound.hit(260, this.radius, 0.25);   // a light tick, picking it up
      const [px, py] = local(e);
      this.drag = { id: e.pointerId, dx: this.x - px, dy: this.y - py, tx: this.x, ty: this.y };
      this.root.setAttribute("data-dragging", "");
      this.#kick();
    });
    // Moves and the let-go are listened for on the whole window, not just the marble: if anything takes the
    // pointer from it (or the button comes up outside the window) the marble still lets go.
    window.addEventListener("pointermove", e => {
      if (!this.drag || e.pointerId !== this.drag.id) return;
      if (e.pointerType === "mouse" && e.buttons === 0) { up(e); return; }   // the button's up, though no one said so
      const [px, py] = local(e);
      this.drag.tx = px + this.drag.dx; this.drag.ty = py + this.drag.dy;
      this.#kick();
    }, on);
    window.addEventListener("pointerup", up, { ...on, capture: true });
    window.addEventListener("pointercancel", up, { ...on, capture: true });
    el.addEventListener("lostpointercapture", up);
    window.addEventListener("blur", () => up(null), on);
    el.addEventListener("keydown", e => {
      const k = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
      if (!k) return;
      e.preventDefault();
      this.touched = true;
      this.sound.wake();
      if (this.reduce.matches) { this.x += k[0] * 24; this.y += k[1] * 24; this.#keepIn(); this.#kick(); return; }
      this.push(k[0] * 320, k[1] * 320);
    });
  }

  #resize() {
    const w = this.root.clientWidth, h = this.root.clientHeight;
    if (!w || !h) return;
    const d = Math.min(2, devicePixelRatio || 1);
    const was = [this.w, this.h];
    this.w = w; this.h = h; this.d = d;
    this.cv.width = Math.round(w * d); this.cv.height = Math.round(h * d);
    if (this.placed && was[0]) { this.x *= w / was[0]; this.y *= h / was[1]; }
    if (this.started && !this.touched) { this.x = w * REST[0]; this.y = this.#restY(); this.vx = this.vy = 0; }   // nobody moved it: it stays out of the way
    this.#keepIn();
    this.dirty = true;
    this.#kick();
  }

  // where it rests to begin with, and the first time it's seen, a roll in to there
  #start() {
    if (this.started || !this.w) return;
    this.started = true;
    const R = this.radius;
    const rx = this.w * REST[0], ry = this.#restY();
    if (this.reduce.matches) { this.x = rx; this.y = ry; this.shown = 1; this.placed = true; return; }
    const dist = Math.min(this.w * 0.34, rx - R - 8);
    this.x = rx - dist; this.y = ry + dist * 0.12; this.placed = true;
    const v = launch(dist * Math.hypot(1, 0.12));
    this.vx = v / Math.hypot(1, 0.12); this.vy = -v * 0.12 / Math.hypot(1, 0.12);
  }

  #keepIn() {
    if (!this.placed) { this.x = this.w * REST[0]; this.y = this.#restY(); }
    const R = this.radius;
    this.x = clamp(this.x, R, Math.max(R, this.w - R));
    this.y = clamp(this.y, R, Math.max(R, this.h - R));
  }

  #kick() {
    if (this.raf || this.dead) return;
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.frame);
  }

  frame(now) {
    this.raf = 0;
    const dt = Math.min(1 / 30, Math.max(0, (now - this.last) / 1000));
    this.last = now;
    if (!this.started && this.visible) this.#start();
    const moving = this.#step(dt);
    this.#place();
    if (this.gl && this.started) this.#draw();
    if (moving || (this.drag && !this.reduce.matches) || this.shown < 1) this.raf = requestAnimationFrame(this.frame);
  }

  /** @returns {boolean} still moving */
  #step(dt) {
    const R = this.radius;
    if (this.reduce.matches) {
      if (this.drag) { this.x = this.drag.tx; this.y = this.drag.ty; this.#keepIn(); }
      this.vx = this.vy = 0; this.shown = 1; return false;
    }
    if (this.started) this.shown = Math.min(1, this.shown + dt / 0.35);
    if (this.drag) {
      // it follows the hand on a stiff spring, so it has some weight to it
      const k = 520, c = 2 * Math.sqrt(k) * 0.92;
      const tx = clamp(this.drag.tx, R, this.w - R), ty = clamp(this.drag.ty, R, this.h - R);
      this.vx += (k * (tx - this.x) - c * this.vx) * dt;
      this.vy += (k * (ty - this.y) - c * this.vy) * dt;
    } else {
      const s = Math.hypot(this.vx, this.vy);
      if (s > 0) {
        const ns = Math.max(0, s - FRICTION * dt) * Math.exp(-DRAG * dt);
        this.vx *= ns / s; this.vy *= ns / s;
      }
    }
    const ox = this.x, oy = this.y;
    this.x += this.vx * dt; this.y += this.vy * dt;
    // the edges: invisible walls it knocks off, with a click as hard as it hits
    let hit = 0;
    if (this.x < R) { this.x = R; hit = Math.max(hit, -this.vx); this.vx = Math.abs(this.vx) * BOUNCE; }
    if (this.x > this.w - R) { this.x = this.w - R; hit = Math.max(hit, this.vx); this.vx = -Math.abs(this.vx) * BOUNCE; }
    if (this.y < R) { this.y = R; hit = Math.max(hit, -this.vy); this.vy = Math.abs(this.vy) * BOUNCE; }
    if (this.y > this.h - R) { this.y = this.h - R; hit = Math.max(hit, this.vy); this.vy = -Math.abs(this.vy) * BOUNCE; }
    if (hit > 0) this.sound.hit(hit, R);
    // and the rumble of rolling, as fast as it's going
    const moved = Math.hypot(this.x - ox, this.y - oy);
    this.rolled += moved;
    this.sound.roll(dt > 0 ? moved / dt : 0, this.rolled, R);
    const moving = Math.hypot(this.vx, this.vy) > 1.5;
    if (!moving && !this.drag) { this.vx = this.vy = 0; this.sound.sleep(1500); }
    return moving;
  }

  // the handle you grab sits over the ball
  #place() {
    const R = this.radius;
    this.ball.style.width = this.ball.style.height = `${R * 2}px`;
    this.ball.style.transform = `translate(${this.x - R}px, ${this.y - R}px)`;
  }

  // ---------------------------------------------------------------- the page's text, as a texture

  #paint() {
    const gl = /** @type {WebGL2RenderingContext} */ (this.gl);
    const W = this.w, H = this.h;
    const max = Math.min(4096, gl.getParameter(gl.MAX_TEXTURE_SIZE));
    // sharp enough to be magnified: three of its pixels to each of the page's, within reason
    const s = Math.min(3, max / W, max / H, Math.sqrt(10e6 / (W * H)));
    const pc = this.pc, g = this.pg;
    pc.width = Math.max(1, Math.round(W * s)); pc.height = Math.max(1, Math.round(H * s));
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = "#000"; g.fillRect(0, 0, pc.width, pc.height);
    g.setTransform(s, 0, 0, s, 0, 0);
    g.fillStyle = "#fff"; g.textBaseline = "alphabetic";
    const box = this.root.getBoundingClientRect(), k = this.root.offsetWidth / (box.width || 1);
    const walk = document.createTreeWalker(this.text, NodeFilter.SHOW_TEXT);
    const range = document.createRange();
    /** @type {Map<Element, { font: string, spacing: string, ascent: number } | null>} */
    const styles = new Map();
    for (let n = walk.nextNode(); n; n = walk.nextNode()) {
      const el = n.parentElement;
      if (!el) continue;
      if (!styles.has(el)) {
        const cs = getComputedStyle(el);
        if (cs.visibility === "hidden" || cs.display === "none") { styles.set(el, null); continue; }
        const font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
        g.font = font;
        const spacing = cs.letterSpacing === "normal" ? "0px" : cs.letterSpacing;
        styles.set(el, { font, spacing, ascent: g.measureText("Hg").fontBoundingBoxAscent });
      }
      const st = styles.get(el);
      if (!st) continue;
      g.font = st.font;
      if ("letterSpacing" in g) g.letterSpacing = st.spacing;
      const str = n.textContent ?? "";
      for (const m of str.matchAll(/\S+/g)) {
        const i = m.index ?? 0;
        range.setStart(n, i); range.setEnd(n, i + m[0].length);
        const rects = range.getClientRects();
        if (!rects.length || rects[0].top - box.top > H / k) continue;   // below the frame
        if (rects.length === 1) {
          const r = rects[0];
          g.fillText(m[0], (r.left - box.left) * k, (r.top - box.top) * k + st.ascent);
        } else {
          // broken across lines: a letter at a time
          for (let j = 0; j < m[0].length; j++) {
            range.setStart(n, i + j); range.setEnd(n, i + j + 1);
            const r = range.getBoundingClientRect();
            if (r.width) g.fillText(m[0][j], (r.left - box.left) * k, (r.top - box.top) * k + st.ascent);
          }
        }
      }
    }
    range.detach?.();
    gl.bindTexture(gl.TEXTURE_2D, this.tex);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, gl.RED, gl.UNSIGNED_BYTE, pc);
    gl.generateMipmap(gl.TEXTURE_2D);
    pc.width = pc.height = 1;   // (the texture has it now)
    // the fade at the top and bottom, the same as the text's mask
    this.fade = parseFloat(getComputedStyle(this.root).getPropertyValue("--mbl-fade")) || 0.0001;
    this.dirty = false;
  }

  #colours() {
    const cs = getComputedStyle(this.root), g = this.pg;
    this.pc.width = this.pc.height = 1;
    const bg = parse(cs.backgroundColor, g);
    this.colours = {
      bg: lin(bg),
      ink: lin(parse(getComputedStyle(this.text).color, g)),
      lens: lin(parse(getComputedStyle(this.ball).color, g)),
      light: bg[0] * 0.3 + bg[1] * 0.59 + bg[2] * 0.11 > 0.5 ? 1 : 0,
    };
  }

  #draw() {
    const gl = /** @type {WebGL2RenderingContext} */ (this.gl), u = this.u;
    if (!this.colours) this.#colours();
    if (this.dirty) this.#paint();
    const C = this.colours, R = this.radius;
    gl.viewport(0, 0, this.cv.width, this.cv.height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.useProgram(this.prog);
    // just round the ball and its shadow
    const S = Math.max(this.w, this.h), mx = this.w / 2, my = this.h / 2;
    const at = v => [mx + v[0] * S, my + v[1] * S, v[2] * S];
    const lamp = at(LAMP), L = norm([lamp[0] - this.x, lamp[1] - this.y, lamp[2] - R]);
    // the ball, and its shadow: an ellipse round where its centre's shadow falls, longer the lower the lamp
    const sx = this.x - L[0] / L[2] * R, sy = this.y - L[1] / L[2] * R, sr = R / L[2] + R * 0.8;
    const x0 = Math.min(this.x - R * 1.4, sx - sr), y0 = Math.min(this.y - R * 1.4, sy - sr);
    const x1 = Math.max(this.x + R * 1.4, sx + sr), y1 = Math.max(this.y + R * 1.4, sy + sr);
    gl.uniform4f(u.u_box, x0, y0, x1 - x0, y1 - y0);
    gl.uniform2f(u.u_size, this.w, this.h);
    gl.uniform1i(u.u_page, 0);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.tex);
    gl.uniform1f(u.u_fade, this.fade);
    gl.uniform3f(u.u_c, this.x, this.y, R);
    gl.uniform1f(u.u_r, R);
    gl.uniform3f(u.u_L, L[0], L[1], L[2]);
    gl.uniform3f(u.u_mid, mx, my, 0);
    gl.uniform3fv(u.u_win, at(WINDOW)); gl.uniform3fv(u.u_bulb, at(BULB)); gl.uniform3fv(u.u_strip, at(STRIP));
    gl.uniform3fv(u.u_bg, C.bg); gl.uniform3fv(u.u_ink, C.ink); gl.uniform3fv(u.u_lens, C.lens);
    gl.uniform1f(u.u_lt, C.light);
    gl.uniform1f(u.u_px, 1 / this.d);
    gl.uniform1f(u.u_a, this.reduce.matches ? 1 : 1 - Math.pow(1 - this.shown, 3));
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }
}

/** How fast to set off to roll `dist` px and stop there (friction and drag as in #step). */
function launch(dist) {
  let lo = 0, hi = 4000;
  for (let i = 0; i < 40; i++) {
    const v = (lo + hi) / 2;
    // distance rolled from v: dv/dt = -FRICTION - DRAG v
    const s = v / DRAG - FRICTION / (DRAG * DRAG) * Math.log(1 + DRAG * v / FRICTION);
    if (s < dist) lo = v; else hi = v;
  }
  return lo;
}

/**
 * The marble's sounds, made as they're needed (no files): a glassy click off
 * an edge, louder and brighter the harder it hits, and the low rumble of glass
 * rolling on a hard table, rising with its speed.
 */
class Sound {
  /** @param {boolean} on */
  constructor(on) {
    this.on = on;
    /** @type {AudioContext | null} */
    this.ctx = null;
    this.last = 0;
  }

  /** Make the context, on a gesture (browsers won't start one without). */
  wake() {
    clearTimeout(this.nap);
    if (!this.on) return;
    if (this.ctx) { if (this.ctx.state === "suspended") this.ctx.resume().catch(() => {}); return; }
    const AC = window.AudioContext || /** @type {any} */ (window).webkitAudioContext;
    if (!AC) return;
    const ctx = this.ctx = /** @type {AudioContext} */ (new AC());
    // everything through a gentle limiter, so a hard throw never clips
    const lim = ctx.createDynamicsCompressor();
    lim.threshold.value = -14; lim.knee.value = 8; lim.ratio.value = 6; lim.attack.value = 0.002; lim.release.value = 0.12;
    this.out = ctx.createGain(); this.out.gain.value = 0.8;
    this.out.connect(lim).connect(ctx.destination);
    // noise, pink-ish: the stuff of the rumble and the knock
    const n = ctx.sampleRate * 2, buf = ctx.createBuffer(1, n, ctx.sampleRate), d = buf.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < n; i++) {
      const w = Math.random() * 2 - 1;
      b0 = 0.99765 * b0 + w * 0.099; b1 = 0.963 * b1 + w * 0.2965; b2 = 0.57 * b2 + w * 1.0527;
      d[i] = (b0 + b1 + b2 + w * 0.1848) * 0.2;
    }
    this.noise = buf;
    // rolling: a darker noise (brown: no hiss in it), through two soft low-passes that open a little with
    // speed, and a high-pass to keep the boom out. A hush, not a scrape.
    const m = ctx.sampleRate * 3, dark = ctx.createBuffer(1, m, ctx.sampleRate), e = dark.getChannelData(0);
    let last = 0;
    for (let i = 0; i < m; i++) { last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02; e[i] = last * 3.5; }
    const src = ctx.createBufferSource();
    src.buffer = dark; src.loop = true;
    this.lp = ctx.createBiquadFilter(); this.lp.type = "lowpass"; this.lp.frequency.value = 200; this.lp.Q.value = 0.5;
    const lp2 = ctx.createBiquadFilter(); lp2.type = "lowpass"; lp2.frequency.value = 900; lp2.Q.value = 0.5;
    const hp = ctx.createBiquadFilter(); hp.type = "highpass"; hp.frequency.value = 70; hp.Q.value = 0.5;
    this.rollGain = ctx.createGain(); this.rollGain.gain.value = 0;
    src.connect(hp).connect(this.lp).connect(lp2).connect(this.rollGain).connect(this.out);
    src.start();
  }

  /**
   * @param {number} speed px/s  @param {number} rolled px rolled so far (the table's grain under it)  @param {number} R radius, px
   */
  roll(speed, rolled, R) {
    const ctx = this.ctx;
    if (!ctx || !this.rollGain || !this.lp) return;
    const t = ctx.currentTime;
    const v = this.on ? clamp(speed / 1600, 0, 1) : 0;
    // the grain of the table: a slight flutter that goes by as fast as it rolls
    const g = 0.9 + 0.1 * Math.sin(rolled / 7.3) * Math.sin(rolled / 3.1 + 1.7);
    // quiet when it's slow (a drag barely whispers), fuller as it speeds up; eased, never jumping
    this.rollGain.gain.setTargetAtTime(0.3 * Math.pow(v, 1.3) * g, t, 0.06);
    this.lp.frequency.setTargetAtTime((150 + 450 * v) * Math.sqrt(70 / R), t, 0.08);
  }

  /**
   * A click off an edge. @param {number} speed px/s into it  @param {number} R radius, px  @param {number} [scale] how loud, 0–1
   */
  hit(speed, R, scale = 1) {
    const ctx = this.ctx;
    if (!ctx || !this.on || !this.out || !this.noise) return;
    const v = clamp((speed - 40) / 1300, 0, 1);
    if (v <= 0) return;
    const t = ctx.currentTime;
    if (t - this.last < 0.03) return;   // (one click per knock)
    this.last = t;
    const amp = 0.8 * Math.pow(v, 0.9) * scale;
    const f0 = (1750 + Math.random() * 220) * Math.sqrt(70 / R);
    const tone = (f, a, d, type = "sine") => {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = /** @type {OscillatorType} */ (type); o.frequency.value = f;
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(a, t + 0.0015);
      g.gain.exponentialRampToValueAtTime(1e-4, t + d);
      o.connect(g).connect(/** @type {GainNode} */ (this.out));
      o.start(t); o.stop(t + d + 0.02);
    };
    // the glass: a few inharmonic partials, the high ones dying first
    tone(f0, amp, 0.16 + 0.1 * v);
    tone(f0 * 2.76, amp * 0.42, 0.09);
    tone(f0 * 5.4, amp * 0.22 * (0.5 + v), 0.05);
    tone(f0 * 8.93, amp * 0.1 * v, 0.03);
    // the knock: weight underneath it, and the tick of contact on top
    tone(190 * Math.sqrt(70 / R), amp * 0.5, 0.07);
    const src = ctx.createBufferSource(), bp = ctx.createBiquadFilter(), g = ctx.createGain();
    src.buffer = this.noise;
    bp.type = "bandpass"; bp.frequency.value = 4200; bp.Q.value = 0.8;
    g.gain.setValueAtTime(amp * 0.9, t);
    g.gain.exponentialRampToValueAtTime(1e-4, t + 0.012);
    src.connect(bp).connect(g).connect(this.out);
    src.start(t, Math.random() * 1.5, 0.03);
  }

  /** No sound for a while: let the sound card rest. */
  sleep(ms = 0) { clearTimeout(this.nap); if (this.ctx) { this.rollGain?.gain.setTargetAtTime(0, this.ctx.currentTime, 0.03); this.nap = setTimeout(() => this.ctx?.suspend().catch(() => {}), ms + 150); } }

  destroy() { clearTimeout(this.nap); this.ctx?.close().catch(() => {}); this.ctx = null; }
}
