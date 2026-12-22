import * as React from 'react';
// The P logo's colours follow the theme (ids: default = Pithos, magma = Hephaestus,
// jade = Elpis, pink = Aphrodite). Each palette is one of Himang's Form
// exports: same shape and motion, only the colours change. `faint` is the
// P that always sits under the animation; `still` is the static P's gradient.
import { LOGO_PALETTES, LIGHT_LOGOS, type LogoPalette, type LogoMotion } from './logoPalettes';
export { LOGO_PALETTES, LIGHT_LOGOS, type LogoPalette, type LogoMotion };
// The P's colours for the mode Pandora is in now.
export const palettesNow = (): Record<string, LogoPalette> => (document.documentElement.dataset.mode === 'light' ? LIGHT_LOGOS : LOGO_PALETTES);
const current = (): LogoPalette => palettesNow()[document.documentElement.dataset.theme || 'default'] || palettesNow().default;
export function useLogoPalette(): LogoPalette {
  const [p, setP] = React.useState(current);
  React.useEffect(() => {
    const on = () => setP(current());
    window.addEventListener('pd-theme', on); on();
    return () => window.removeEventListener('pd-theme', on);
  }, []);
  return p;
}
