import * as React from 'react';
// The P logo's colours follow the theme (ids: default = Pithos, magma = Hephaestus,
// jade = Elpis, pink = Aphrodite). Each palette is one of Himang's Form
// exports: same shape and motion, only the colours change. `faint` is the
// P that always sits under the animation; `still` is the static P's gradient.
// `motion` gives each theme its own movement (same P, same heat, different character).
export type LogoMotion = { mode: number; speed: number; angle: number; glow: number; edge: number };
export type LogoPalette = { colors: string[]; faint: string; still: string[]; motion: LogoMotion };
// Keyed by theme id (html[data-theme]); an unknown theme gets the default purple.
export const LOGO_PALETTES: Record<string, LogoPalette> = {
  default: { colors: ['#241069', '#7735FF', '#D44DFF', '#F1CBFF'], faint: '#7735FF', still: ['#F1CBFF', '#D44DFF', '#7735FF'],
    // Pithos: the jar, calm. The original motion, a touch slower, breathing.
    motion: { mode: 0, speed: 1.2, angle: 306, glow: 0.41, edge: 0.46 } },
  magma: { colors: ['#422236', '#FFAAAA', '#F7156A', '#FF3250', '#FFAC32', '#FFF3B0'], faint: '#F7156A', still: ['#FFF3B0', '#FFAC32', '#F7156A'],
    // Hephaestus: the forge. Heat from below, fast, flickering, with sparks.
    motion: { mode: 1, speed: 2.4, angle: 340, glow: 0.5, edge: 0.55 } },
  // jade = Elpis (preset b69sOHG4Xa): Himang's green Form export
  jade: { colors: ['#063B28', '#0DCF74', '#99FF32', '#E8FFC1'], faint: '#0DCF74', still: ['#E8FFC1', '#99FF32', '#0DCF74'],
    // Elpis: hope. Light grows up the P, slow and steady.
    motion: { mode: 2, speed: 1.1, angle: 0, glow: 0.45, edge: 0.46 } },
  // pink = Aphrodite (preset b6BkWiRRYo)
  pink: { colors: ['#F482F4', '#870C98', '#DE4BF3', '#FF80FF'], faint: '#DE4BF3', still: ['#FF80FF', '#DE4BF3', '#870C98'],
    // Aphrodite: grace. A soft sheen sweeps across on a slant.
    motion: { mode: 3, speed: 1.4, angle: 45, glow: 0.43, edge: 0.5 } },
};
const current = (): LogoPalette => LOGO_PALETTES[document.documentElement.dataset.theme || 'default'] || LOGO_PALETTES.default;
export function useLogoPalette(): LogoPalette {
  const [p, setP] = React.useState(current);
  React.useEffect(() => {
    const on = () => setP(current());
    window.addEventListener('pd-theme', on); on();
    return () => window.removeEventListener('pd-theme', on);
  }, []);
  return p;
}
