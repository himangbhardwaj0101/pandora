import * as React from 'react';
import type {} from './api';
// Themes. Default = preset b6AoSqhs4A (mist). Magma = preset b6BRBQM5ac (orange on taupe).
// Jade = preset b69sOHG4Xa (emerald buttons on the default grey).
// Pink = preset b6BkWiRRYo (pink buttons on mauve).
// The choice lives in settings.json; localStorage only keeps the first paint
// from flashing the wrong colours. Every window follows a change at once.
export type ThemeName = 'default' | 'magma' | 'jade' | 'pink';
export const THEMES: { id: ThemeName; name: string; note: string; accent: string }[] = [
  { id: 'default', name: 'Pithos', note: 'Pandora’s jar. Cool grey, lets saves shine.', accent: '#3c26ff' },
  { id: 'jade', name: 'Elpis', note: 'Hope, the last thing in the jar. Green buttons.', accent: '#0f9f6e' },
  { id: 'pink', name: 'Aphrodite', note: 'She gave Pandora her grace. Plum and pink.', accent: '#e11d74' },
  { id: 'magma', name: 'Hephaestus', note: 'The forge that made Pandora. Warm orange.', accent: '#ea580c' },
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
// More contrast (Settings › Look): the theme's third input, see styles.css.
export function getContrast(): boolean {
  try { return localStorage.getItem('pd-contrast') === 'high'; } catch { return false; }
}
function paintContrast(on: boolean) {
  if (on) document.documentElement.dataset.contrast = 'high'; else delete document.documentElement.dataset.contrast;
  try { localStorage.setItem('pd-contrast', on ? 'high' : 'standard'); } catch { /* ignore */ }
}
export function applyContrast(on: boolean) {
  paintContrast(on);
  window.pandora?.setSetting?.('highContrast', on).catch(() => {});
}
// Light mode (low resource): plain fades and spinners instead of the colour wave, metal ring,
// glowing orb and heat text, so no WebGL contexts are made. Off by default.
export function getLite(): boolean {
  try { return localStorage.getItem('pd-lite') === 'on'; } catch { return false; }
}
function paintLite(on: boolean) {
  if (on) document.documentElement.dataset.lite = ''; else delete document.documentElement.dataset.lite;
  try { localStorage.setItem('pd-lite', on ? 'on' : 'off'); } catch { /* ignore */ }
  window.dispatchEvent(new Event('pd-lite'));
}
export function applyLite(on: boolean) {
  paintLite(on);
  window.pandora?.setSetting?.('lite', on).catch(() => {});
}
export function isLite() { return document.documentElement.dataset.lite !== undefined; }
export function useLite() {
  const [v, setV] = React.useState(isLite);
  React.useEffect(() => { const on = () => setV(isLite()); window.addEventListener('pd-lite', on); return () => window.removeEventListener('pd-lite', on); }, []);
  return v;
}
// Light or dark, or whatever Windows is set to. `data-mode` on <html> says which one is showing
// (styles.css, "Light"); `mode` in settings.json is the choice itself. Dark until someone picks.
export type Mode = 'light' | 'dark' | 'system';
const isMode = (m: unknown): m is Mode => m === 'light' || m === 'dark' || m === 'system';
const windowsLight = matchMedia('(prefers-color-scheme: light)');
export function getMode(): Mode { try { const m = localStorage.getItem('pd-mode'); return isMode(m) ? m : 'dark'; } catch { return 'dark'; } }
export function isLight() { return document.documentElement.dataset.mode === 'light'; }
function paintMode(m: Mode) {
  const light = m === 'light' || (m === 'system' && windowsLight.matches);
  const h = document.documentElement;
  h.dataset.mode = light ? 'light' : 'dark'; h.classList.toggle('dark', !light);
  try { localStorage.setItem('pd-mode', m); } catch { /* ignore */ }
  window.dispatchEvent(new CustomEvent('pd-theme', { detail: getTheme() })); // the P, the metal and the rest take their other colours
}
export function applyMode(m: Mode) {
  paintMode(m);
  window.pandora?.setSetting?.('mode', m).catch(() => {});
}
export function useMode() {
  const now = () => `${getMode()} ${isLight()}`;
  const [v, set] = React.useState(now);
  React.useEffect(() => { const on = () => set(now()); window.addEventListener('pd-theme', on); on(); return () => window.removeEventListener('pd-theme', on); }, []);
  return { mode: v.split(' ')[0] as Mode, light: v.endsWith('true') };
}
windowsLight.addEventListener('change', () => { if (getMode() === 'system') paintMode('system'); });
paint(getTheme());
paintMode(getMode());
paintContrast(getContrast());
paintLite(getLite());
if (window.pandora) {
  window.pandora.getSettings?.().then((s) => {
    if (valid(s?.theme) && s.theme !== getTheme()) paint(s.theme);
    if (typeof s?.highContrast === 'boolean' && s.highContrast !== getContrast()) paintContrast(s.highContrast);
    if (isMode(s?.mode) && s.mode !== getMode()) paintMode(s.mode);
    if (typeof s?.lite === 'boolean' && s.lite !== getLite()) paintLite(s.lite);
  }).catch(() => {});
  window.pandora.onTheme?.((t) => { if (valid(t)) paint(t); });
  window.pandora.onMode?.((m) => { if (isMode(m)) paintMode(m); });
  window.pandora.onContrast?.((on) => paintContrast(on));
  window.pandora.onLite?.((on) => paintLite(on));
}
// Looping animations stop while the window is hidden (nothing to see, nothing to spend).
function paintIdle() {
  if (document.hidden) document.documentElement.dataset.idle = ''; else delete document.documentElement.dataset.idle;
}
document.addEventListener('visibilitychange', paintIdle);
paintIdle();
