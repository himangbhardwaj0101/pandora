// Themes (design). Default = preset b6AoSqhs4A (mist). Magma = preset b6BRBQM5ac (orange on taupe).
// In the real build this lives in settings.json and every window listens for a change.
export type ThemeName = 'default' | 'magma';
export const THEMES: { id: ThemeName; name: string; note: string; swatch: string[] }[] = [
  { id: 'default', name: 'Default', note: 'Cool grey. Lets your saves do the talking.', swatch: ['oklch(0.148 0.004 228.8)', 'oklch(0.275 0.011 216.9)', 'oklch(0.925 0.005 214.3)'] },
  { id: 'magma', name: 'Magma', note: 'Warm taupe with orange buttons.', swatch: ['oklch(0.147 0.004 49.3)', 'oklch(0.268 0.011 36.5)', 'oklch(0.47 0.157 37.304)'] },
];
export function getTheme(): ThemeName {
  const p = new URLSearchParams(location.search).get('theme');
  if (p === 'magma' || p === 'default') return p;
  try { return (localStorage.getItem('pd-theme') as ThemeName) || 'default'; } catch { return 'default'; }
}
export function applyTheme(t: ThemeName) {
  document.documentElement.dataset.theme = t;
  try { localStorage.setItem('pd-theme', t); } catch { /* preview only */ }
}
applyTheme(getTheme());
