// Launch splash: a small square that draws the blueprint P (Himang's Grid
// Shaper export, the same one the first-run intro plays) while Pandora loads.
// The 3.7 s loop is cut to 2 s: guides, outline, handles, hatch, then the
// solid P, which holds until the app is ready. Main only shows this window
// when loading takes longer than ~400 ms, and calls finish() the moment the
// app is ready, which fades it out. No React here so it paints at once.
import construct from './assets/p-construct.svg?raw';
import '@fontsource-variable/manrope/wght.css';
import { LOGO_PALETTES, LIGHT_LOGOS } from './logoPalettes';
import { playHeatTextCss } from './heatText';

const asked = new URLSearchParams(location.search);
const theme = asked.get('theme') || 'default', light = asked.get('mode') === 'light';
// Background = the theme's own background (--background in styles.css at standard contrast).
const BG: Record<string, string> = {
  default: 'oklch(0.148 0.004 228.8)', jade: 'oklch(0.148 0.004 228.8)',
  pink: 'oklch(0.145 0.008 326)', magma: 'oklch(0.147 0.004 49.3)',
};
const LIGHT_BG: Record<string, string> = {
  default: 'oklch(0.98 0.0064 288)', jade: 'oklch(0.98 0.0115 162)', pink: 'oklch(0.98 0.0106 348)', magma: 'oklch(0.98 0.0112 60)',
};
const bg = (light ? LIGHT_BG : BG)[theme] || (light ? LIGHT_BG : BG).default;
const palettes = light ? LIGHT_LOGOS : LOGO_PALETTES;
const palette = palettes[theme] || palettes.default;
const ink = palette.faint;
document.getElementById('box')!.style.setProperty('--bg', bg);
if (light) document.documentElement.classList.replace('dark', 'light');

// In the export the P is solid ink at 81.04 % of 3692 ms; play up to there in 2 s.
const SOLID_AT = 2992;
const CUT = 2000;
const svg = construct
  .replace(/viewBox="[^"]*"/, 'viewBox="166.67 166.67 466.66 466.66"')
  .replace(/width="800" height="1000"/, 'width="100%" height="100%"')
  .replace(/<rect x="77.42"[^>]*\/>/, '')
  .replace(/#151413/g, ink)
  .replace(/#B9B4AD/g, light ? '#9a9fa8' : '#737c84')
  .replace(/#FFFFFF/g, bg)
  // drawn small, so the hairlines get heavier to stay crisp
  .replace(/stroke-width="([\d.]+)"/g, (_, w) => `stroke-width="${(+w * 2.2).toFixed(2)}"`);
const host = document.getElementById('p')!;
host.innerHTML = svg;

const anims = () => host.getAnimations({ subtree: true });
const hold = () => anims().forEach((a) => { a.pause(); a.currentTime = SOLID_AT; });
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
if (calm) hold(); // reduced motion: just the solid P, no drawing
else {
  anims().forEach((a) => { a.currentTime = 0; a.playbackRate = SOLID_AT / CUT; a.play(); });
  setTimeout(hold, CUT);
}

// "Pandora" forms out of heat in the theme's logo colours once the square is on
// screen. The splash is a tiny transparent window, where WebGL broke up on some PCs,
// so it uses the plain CSS version of the effect. Reduced motion: the word is just there.
const word = document.getElementById('word')!;
let wordStarted = false;
const startWord = () => {
  if (wordStarted || document.visibilityState !== 'visible') return;
  wordStarted = true;
  word.classList.add('on');
  playHeatTextCss(word, { ramp: palette.colors, delay: 350, duration: 1300 });
};
if (calm) word.classList.add('on');
else { startWord(); document.addEventListener('visibilitychange', startWord); }

// Called by main when the app is ready: fade out (instant with reduced motion).
declare global { interface Window { finish: () => Promise<void> } }
window.finish = () => new Promise<void>((done) => {
  const box = document.getElementById('box')!;
  if (calm) return done();
  box.classList.add('out');
  setTimeout(done, 200);
});
