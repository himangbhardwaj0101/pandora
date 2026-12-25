// Pandora's key-moment button: metal-fx's liquid metal ring (MIT, Jakub Antalik;
// shader from Paper Shaders, Apache-2.0, see node_modules/metal-fx/NOTICE) around
// a solid pill, in a shade per theme. Replaces the Chromatic Button.
// Without WebGL2 metal-fx throws and takes the whole page with it, so there it is the plain pill. Reduced motion holds one still frame.
import * as React from 'react';
import { MetalFx, PRESETS, setSharedPresetMode, type PresetMode } from 'metal-fx';
import { getTheme, useLite, type ThemeName } from '../theme';
import { hasGl } from '../heatText';
import './metal-button.css';

// Each theme's shade comes from its P logo colours (logoPalettes.ts): the ring is
// tinted with the logo's main colour, the face is a deep shade of it.
type Shade = { tint: string; amount: number; split: number; face: string; text: string };
export const METAL_SHADES: Record<ThemeName, Shade> = {
  default: { tint: '#7735FF', amount: 0.8, split: 0.45, face: '#241069', text: '#F1CBFF' }, // Pithos
  magma: { tint: '#FF6A2C', amount: 0.75, split: 0.4, face: '#3D1608', text: '#FFF3B0' },   // Hephaestus
  jade: { tint: '#0DCF74', amount: 0.75, split: 0.35, face: '#063B28', text: '#E8FFC1' },  // Elpis
  pink: { tint: '#DE4BF3', amount: 0.7, split: 0.4, face: '#4A0757', text: '#FFC9FF' },    // Aphrodite
};
const hex2 = (n: number) => Math.round(n * 255).toString(16).padStart(2, '0');
// The metal's shader is shared by every button on the page, so the shade is set once per theme.
function mode(s: Shade): PresetMode {
  return { ...PRESETS.silver.modes.dark, colorBack: '#00000000', colorTint: s.tint + hex2(s.amount), shiftRed: s.split, shiftBlue: s.split,
    repetition: 1.8, softness: 0.08, distortion: 0.1, contour: 0.4, angle: 90, speed: 1, shaderOpacity: 1 };
}

function useShade(): Shade {
  const [t, setT] = React.useState<ThemeName>(getTheme);
  React.useEffect(() => {
    const on = () => setT(getTheme());
    window.addEventListener('pd-theme', on);
    return () => window.removeEventListener('pd-theme', on);
  }, []);
  const s = METAL_SHADES[t] || METAL_SHADES.default;
  React.useEffect(() => { if (hasGl()) setSharedPresetMode(mode(s)); }, [s]);
  return s;
}
function useReducedMotion() {
  const [r, setR] = React.useState(() => matchMedia('(prefers-reduced-motion: reduce)').matches);
  React.useEffect(() => {
    const m = matchMedia('(prefers-reduced-motion: reduce)');
    const on = () => setR(m.matches);
    m.addEventListener('change', on);
    return () => m.removeEventListener('change', on);
  }, []);
  return r;
}

export function MetalButton({ children, className = '', type = 'button', ...props }: React.ButtonHTMLAttributes<HTMLButtonElement>) {
  const s = useShade();
  const still = useReducedMotion();
  // The metal moves when the button arrives and while the pointer is on it, then holds its frame: in the
  // search window it would otherwise redraw for as long as the results are read.
  const [near, setNear] = React.useState(false), [fresh, setFresh] = React.useState(true);
  React.useEffect(() => { const t = window.setTimeout(() => setFresh(false), 2500); return () => window.clearTimeout(t); }, []);
  // Light mode, or no WebGL2: the same pill in its face colour, no shader.
  if (useLite() || !hasGl()) return <button {...props} type={type} className={`pd-metal-btn ${className}`.trim()} style={{ background: s.face, color: s.text, borderRadius: 999, boxShadow: `inset 0 0 0 1.5px ${s.tint}99` }}>{children}</button>;
  return (
    <MetalFx variant='button' theme='dark' strength={1} glowGain={1} innerShadow ringCssPx={1.5} paused={still || !(fresh || near)}
      onPointerEnter={() => setNear(true)} onPointerLeave={() => setNear(false)} className='pd-metal' style={{ background: s.face, color: s.text, borderRadius: 999 }}>
      <button {...props} type={type} className={`pd-metal-btn ${className}`.trim()} style={{ background: s.face, color: s.text }}>{children}</button>
    </MetalFx>
  );
}
