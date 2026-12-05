import type {} from './api';
// Themes. Default = preset b6AoSqhs4A (mist). Magma = preset b6BRBQM5ac (orange on taupe).
// Jade = preset b69sOHG4Xa (emerald buttons on the default grey).
// The choice lives in settings.json; localStorage only keeps the first paint
// from flashing the wrong colours. Every window follows a change at once.
export type ThemeName = 'default' | 'magma' | 'jade';
export const THEMES: { id: ThemeName; name: string; note: string; swatch: string[] }[] = [
  { id: 'default', name: 'Default', note: 'Cool grey. Lets your saves do the talking.', swatch: ['oklch(0.148 0.004 228.8)', 'oklch(0.275 0.011 216.9)', 'oklch(0.925 0.005 214.3)'] },
  { id: 'jade', name: 'Jade', note: 'The same cool grey with green buttons.', swatch: ['oklch(0.148 0.004 228.8)', 'oklch(0.275 0.011 216.9)', 'oklch(0.432 0.095 166.913)'] },
  { id: 'magma', name: 'Magma', note: 'Warm taupe with orange buttons.', swatch: ['oklch(0.147 0.004 49.3)', 'oklch(0.268 0.011 36.5)', 'oklch(0.47 0.157 37.304)'] },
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
