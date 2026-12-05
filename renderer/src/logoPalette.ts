import * as React from 'react';
// The P logo's colours follow the theme (ids: default = Pithos, magma = Hephaestus,
// jade = Elpis, pink = Aphrodite). Each palette is one of Himang's Form
// exports: same shape and motion, only the colours change. `faint` is the
// P that always sits under the animation; `still` is the static P's gradient.
import { LOGO_PALETTES, type LogoPalette, type LogoMotion } from './logoPalettes';
export { LOGO_PALETTES, type LogoPalette, type LogoMotion };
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
