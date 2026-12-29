// Colours for collections and labels: a small glowing dot (Himang, 2026-12-29), made from one colour.
// Colours are kept as #rrggbb everywhere, so they can be stored, compared and picked.
const clamp = (v: number) => Math.min(1, Math.max(0, v));
/** oklch to #rrggbb. */
export function hexOf(L: number, C: number, H: number) {
  const a = C * Math.cos((H * Math.PI) / 180), b = C * Math.sin((H * Math.PI) / 180);
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3, m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3, s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return '#' + [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s]
    .map((v) => Math.round(clamp(v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055) * 255).toString(16).padStart(2, '0')).join('');
}
/** Where a colour stands on the wheel, in degrees. */
export function angleOf(hex: string) {
  const n = parseInt(hex.slice(1), 16), [r, g, b] = [n >> 16, (n >> 8) & 255, n & 255].map((v) => { const c = v / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459945 * b), m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b), s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return ((Math.atan2(0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s) * 180) / Math.PI + 360) % 360;
}

/** The colours to pick from for a project. */
export const TINTS: [string, string][] = ([['Coral', 25], ['Orange', 50], ['Yellow', 85], ['Lime', 130], ['Green', 160], ['Teal', 195], ['Sky', 230], ['Blue', 265], ['Violet', 300], ['Orchid', 325], ['Pink', 355]] as const).map(([n, h]) => [n, hexOf(0.72, 0.15, h)]);

// Inside a project the colours go round these six steps, so two neighbours never look alike.
const STEPS = [-125, -85, -45, 40, 80, 120];
export const stepped = (hex: string, k: number) => hexOf(0.72, 0.15, angleOf(hex) + STEPS[k % STEPS.length]);

const cache = new Map<string, string>();
/** The dot's gradient. `rim`: the project's colour, so everything in it reads as one family. */
export function glow(hex: string, rim?: string) {
  const key = `${hex}${rim || ''}`, had = cache.get(key); if (had) return had;
  const h = angleOf(hex), out = `radial-gradient(circle, ${hexOf(0.67, 0.23, h)} 18%, ${rim ? hexOf(0.84, 0.14, angleOf(rim)) : hexOf(0.86, 0.14, h + 55)} 72%)`;
  cache.set(key, out); return out;
}
