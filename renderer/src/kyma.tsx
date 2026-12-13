// Kyma (κῦμα, "wave"): the colour wave from distortion-waves (MIT, Jakub
// Antalik), with Grammata, our Greek key glyphs, riding its front.
//
// Used only when something is added (Himang, 2026-12-13): the Pyxis pills
// "In the box", "Already saved" and "Couldn't save", and the gallery's drop
// pill. One motion for every theme (tuned in the Kyma studio and approved):
// the wave takes the theme's P colours and the glyphs its heat; "Already
// saved" (and a failed save) is red in any theme.
//
// <Kyma> wraps a pill's row (`row` keeps the pill's own layout; `className`
// gives the wave an opaque, rounded face) and, when it mounts with `play`, sends one wave across them from the
// thumbnail at the left. Reduced motion: the library crossfades (nothing to
// see for a wave into itself) and the glyphs stay off.
import * as React from 'react';
import { DistortionWave, hexToRgb, type DistortionWaveHandle, type Palette } from 'distortion-waves';
import { LOGO_PALETTES } from './logoPalettes';
import { useLite } from './theme';
import { GLYPH, GlyphLayer, type Glyph } from './grammata';

export type KymaOutcome = 'saved' | 'dupe' | 'fail';

// The approved motion ("more relaxed"), over the package's horizontal defaults.
export const KYMA_STYLE = {
  anticipation: 0.7, travel: 3.4, returnSpeed: 1.1, linger: -0.1, rimFade: 3.8, easeX1: 0.33, easeY1: 1, easeX2: 0.68, easeY2: 1,
  pull: 16, inhale: 40, amplitude: 24, aberration: 0.5, swell: 16, blur: 14, strength: 0.75, rimStrength: 0.7, rimPulse: 0.4,
  hairlineLinger: 0.8, hairlineFade: 3.6, particleCount: 40, particleFlight: 20, particleLife: 2.8,
};
// Grammata: the Greek key, small and sparse, turned at random, in the theme's heat.
export const KYMA_GLYPH: Glyph = { ...GLYPH, source: 'key', size: 5, spacing: 3.05, density: 0.43, strength: 0.45, opacity: 0.7, ripples: 6, rippleGap: 1, colour: 'accent', rotate: 'random', flicker: 0 };
// Each theme's glyph colour: its brightest heat.
const ACCENT: Record<string, string> = { default: '#D44DFF', magma: '#FFAC32', jade: '#99FF32', pink: '#FF80FF' };
// Already saved, or a failed save: red, whatever the theme (Himang, 2026-12-13).
export const KYMA_FAIL = { wave: ['#3B0A12', '#B3132B', '#FF3250', '#FF8A8A', '#FFD1D1'], accent: '#FF5A6E' };

const lum = ([r, g, b]: number[]) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
function paletteOf(hexes: string[]): Palette {
  const cols = hexes.map((h) => hexToRgb(h));
  const bright = [...cols].sort((a, b) => lum(b) - lum(a));
  return { colors: cols, ahead: bright[0], behind: bright[1] || bright[0] };
}
export function kymaColours(outcome: KymaOutcome, theme = document.documentElement.dataset.theme || 'default') {
  if (outcome === 'fail' || outcome === 'dupe') return { palette: paletteOf(KYMA_FAIL.wave), glyph: KYMA_FAIL.accent, list: KYMA_FAIL.wave };
  const wave = (LOGO_PALETTES[theme] || LOGO_PALETTES.default).colors;
  return { palette: paletteOf(wave), glyph: ACCENT[theme] || ACCENT.default, list: wave };
}

export function Kyma({ play, outcome = 'saved', className, row, children }: { play: boolean; outcome?: KymaOutcome; className: string; row: string; children: React.ReactNode }) {
  // Light mode: no wave, no canvas. The pill just fades in.
  if (useLite()) return <div className={`${className} pd-lite-in`} data-kyma={play ? outcome : undefined}><div className={row}>{children}</div></div>;
  const wave = React.useRef<DistortionWaveHandle>(null);
  const c = React.useMemo(() => kymaColours(outcome), [outcome]);
  React.useEffect(() => {
    if (!play) return;
    let gone = false;
    // picture the pill first, so the wave starts with its lens
    const t = window.setTimeout(async () => {
      try { await wave.current?.prepare(); } catch { /* falls back to colour alone */ }
      if (!gone) wave.current?.play({ source: { x: 8, y: 8, w: 40, h: 40 } });
    }, 60);
    return () => { gone = true; window.clearTimeout(t); };
  }, [play]);
  return (
    <DistortionWave
      ref={wave}
      type='horizontal'
      palette={c.palette}
      waveStyle={KYMA_STYLE}
      live
      reducedMotion='system'
      prewarm={false}
      overlay={play ? <GlyphLayer wave={wave} glyph={KYMA_GLYPH} colours={c.list} accent={c.glyph} reduce='system' /> : null}
      className={className}
      data-kyma={play ? outcome : undefined}
    >
      <div className={row}>{children}</div>
    </DistortionWave>
  );
}
