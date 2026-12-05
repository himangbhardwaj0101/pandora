// The P logo's colours (and per-theme motion) per theme, with no React, so the launch splash can use
// them too. useLogoPalette lives in logoPalette.ts.
// `motion` gives each theme its own movement (same P, same heat, different character).
// It plays when the theme first shows (or is picked), then settles into the plain heat.
export type LogoMotion = { mode: number };
export type LogoPalette = { colors: string[]; faint: string; still: string[]; motion: LogoMotion };
// Keyed by theme id (html[data-theme]); an unknown theme gets the default purple.
export const LOGO_PALETTES: Record<string, LogoPalette> = {
  default: { colors: ['#241069', '#7735FF', '#D44DFF', '#F1CBFF'], faint: '#7735FF', still: ['#F1CBFF', '#D44DFF', '#7735FF'],
    // Pithos: the jar, calm. It breathes.
    motion: { mode: 0 } },
  magma: { colors: ['#422236', '#FFAAAA', '#F7156A', '#FF3250', '#FFAC32', '#FFF3B0'], faint: '#F7156A', still: ['#FFF3B0', '#FFAC32', '#F7156A'],
    // Hephaestus: the forge. Flicker and rising embers.
    motion: { mode: 1 } },
  // jade = Elpis (preset b69sOHG4Xa): Himang's green Form export
  jade: { colors: ['#063B28', '#0DCF74', '#99FF32', '#E8FFC1'], faint: '#0DCF74', still: ['#E8FFC1', '#99FF32', '#0DCF74'],
    // Elpis: hope. Light grows up the P.
    motion: { mode: 2 } },
  // pink = Aphrodite (preset b6BkWiRRYo)
  pink: { colors: ['#F482F4', '#870C98', '#DE4BF3', '#FF80FF'], faint: '#DE4BF3', still: ['#FF80FF', '#DE4BF3', '#870C98'],
    // Aphrodite: grace. A soft sheen sweeps across on a slant.
    motion: { mode: 3 } },
};
