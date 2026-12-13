// First use of WebGL (Kyma wave, Metal button, orb) compiles shaders and starts a GPU context, which shows up
// as a hitch the first time. Do that once, quietly, shortly after start while nobody is looking. Light mode skips it.
let done = false;
export function warmUp() {
  if (done || typeof document === 'undefined') return;
  done = true;
  const run = () => {
    if (document.documentElement.dataset.lite !== undefined) return;
    try {
      const c = document.createElement('canvas');
      c.width = c.height = 16;
      const gl = c.getContext('webgl2', { powerPreference: 'low-power', antialias: false }) as WebGL2RenderingContext | null;
      if (!gl) return;
      const sh = (t: number, src: string) => { const s = gl.createShader(t)!; gl.shaderSource(s, src); gl.compileShader(s); return s; };
      const p = gl.createProgram()!;
      gl.attachShader(p, sh(gl.VERTEX_SHADER, '#version 300 es\nin vec2 a;out vec2 v;void main(){v=a;gl_Position=vec4(a,0.,1.);}'));
      gl.attachShader(p, sh(gl.FRAGMENT_SHADER, '#version 300 es\nprecision highp float;in vec2 v;out vec4 o;uniform float t;void main(){o=vec4(.5+.5*sin(v.x*6.+t),.5+.5*cos(v.y*6.-t),.8,1.);}'));
      gl.linkProgram(p); gl.useProgram(p);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    } catch { /* warm-up is best effort */ }
  };
  const ric = (window as unknown as { requestIdleCallback?: (f: () => void, o?: { timeout: number }) => void }).requestIdleCallback;
  setTimeout(() => (ric ? ric(run, { timeout: 4000 }) : run()), 1500);
}
