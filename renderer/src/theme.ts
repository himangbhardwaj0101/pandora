import type {} from './api';
// Themes. Default = preset b6AoSqhs4A (mist). Magma = preset b6BRBQM5ac (orange on taupe).
// Jade = preset b69sOHG4Xa (emerald buttons on the default grey).
// Pink = preset b6BkWiRRYo (pink buttons on mauve).
// The choice lives in settings.json; localStorage only keeps the first paint
// from flashing the wrong colours. Every window follows a change at once.
export type ThemeName = 'default' | 'magma' | 'jade' | 'pink';
export const THEMES: { id: ThemeName; name: string; note: string; swatch: string[]; accent: string }[] = [
  { id: 'default', name: 'Pithos', note: 'Pandora’s jar. Cool grey, lets saves shine.', swatch: ['oklch(0.148 0.004 228.8)', 'oklch(0.275 0.011 216.9)', 'oklch(0.925 0.005 214.3)'], accent: '#3c26ff' },
  { id: 'jade', name: 'Elpis', note: 'Hope, the last thing in the jar. Green buttons.', swatch: ['oklch(0.148 0.004 228.8)', 'oklch(0.275 0.011 216.9)', 'oklch(0.432 0.095 166.913)'], accent: '#0f9f6e' },
  { id: 'pink', name: 'Aphrodite', note: 'She gave Pandora her grace. Plum and pink.', swatch: ['oklch(0.145 0.008 326)', 'oklch(0.263 0.024 320.12)', 'oklch(0.459 0.187 3.815)'], accent: '#e11d74' },
  { id: 'magma', name: 'Hephaestus', note: 'The forge that made Pandora. Warm orange.', swatch: ['oklch(0.147 0.004 49.3)', 'oklch(0.268 0.011 36.5)', 'oklch(0.47 0.157 37.304)'], accent: '#ea580c' },
];
const valid = (t: unknown): t is ThemeName => THEMES.some((x) => x.id === t);
export function getTheme(): ThemeName {
  const p = new URLSearchParams(location.search).get('theme');
  if (valid(p)) return p;
  try { const t = localStorage.getItem('pd-theme'); return valid(t) ? t : 'default'; } catch { return 'default'; }
}
function paint(t: ThemeName) {
  document.documentElement.dataset.theme = t;
  try { localStorage.setItem('pd-theme', t); } catch { /* ignore */ }
  window.dispatchEvent(new CustomEvent('pd-theme', { detail: t }));
}
export function applyTheme(t: ThemeName) {
  paint(t);
  window.pandora?.setSetting?.('theme', t).catch(() => {});
}
paint(getTheme());
if (window.pandora) {
  window.pandora.getSettings?.().then((s) => { if (valid(s?.theme) && s.theme !== getTheme()) paint(s.theme); }).catch(() => {});
  window.pandora.onTheme?.((t) => { if (valid(t)) paint(t); });
}

// The Chromatic Button draws in WebGL and needs a hex colour, so each theme
// names its own. Components re-render when the theme changes.
import * as React from 'react';
export function useAccent() {
  const pick = () => (THEMES.find((t) => t.id === getTheme()) || THEMES[0]).accent;
  const [a, setA] = React.useState(pick);
  React.useEffect(() => { const on = () => setA(pick()); window.addEventListener('pd-theme', on); return () => window.removeEventListener('pd-theme', on); }, []);
  return a;
}
