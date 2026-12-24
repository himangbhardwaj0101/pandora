// Pick any colour: a field, hue, see-through (where it is wanted), the screen's own colours, codes and ready ones.
// Nothing is loaded for it and nothing runs while it is still. The movement is in motionPieces.css.
import * as React from 'react';
import { ColorPickerIcon } from '@hugeicons/core-free-icons';
import { HugeiconsIcon } from '@hugeicons/react';
import { Button } from '@/components/ui/button';
import { cssOf, parseColour, type Rgba } from './notes';

type Hsva = [number, number, number, number]; // 0-360, 0-1, 0-1, 0-1
const clamp = (n: number, a = 0, b = 1) => Math.min(b, Math.max(a, n));
const toHsv = ([r, g, b, a]: Rgba, h0 = 0, s0 = 0): Hsva => {
  const R = r / 255, G = g / 255, B = b / 255, v = Math.max(R, G, B), d = v - Math.min(R, G, B);
  if (!d) return [h0, v ? 0 : s0, v, a]; // greys keep the hue you were on
  const h = v === R ? ((G - B) / d) % 6 : v === G ? (B - R) / d + 2 : (R - G) / d + 4;
  return [(h * 60 + 360) % 360, d / v, v, a];
};
const toRgb = ([h, s, v, a]: Hsva): Rgba => {
  const f = (n: number) => { const k = (n + h / 60) % 6; return Math.round(255 * (v - v * s * Math.max(0, Math.min(k, 4 - k, 1)))); };
  return [f(5), f(3), f(1), a];
};
const toHsl = ([h, s, v]: Hsva): [number, number, number] => { const l = v * (1 - s / 2); return [Math.round(h) % 360, Math.round(100 * (l && l < 1 ? (v - l) / Math.min(l, 1 - l) : 0)), Math.round(l * 100)]; };
const two = (n: number) => Math.round(n).toString(16).padStart(2, '0').toUpperCase();
const hexOf = (c: Rgba) => `#${two(c[0])}${two(c[1])}${two(c[2])}${c[3] < 1 ? two(c[3] * 255) : ''}`;
const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

const WAYS = ['HEX', 'RGB', 'HSL'] as const;
type Way = (typeof WAYS)[number];

/** Follow the pointer over an element from press to release, as parts of its width and height. */
const follow = (go: (x: number, y: number) => void) => ({
  onPointerDown: (e: React.PointerEvent<HTMLElement>) => { if (e.button) return; const el = e.currentTarget; el.setPointerCapture(e.pointerId); el.dataset.held = ''; at(e, go); },
  onPointerMove: (e: React.PointerEvent<HTMLElement>) => { if (e.currentTarget.hasPointerCapture(e.pointerId)) at(e, go); },
  onLostPointerCapture: (e: React.PointerEvent<HTMLElement>) => { delete e.currentTarget.dataset.held; },
});
const at = (e: React.PointerEvent<HTMLElement>, go: (x: number, y: number) => void) => { const r = e.currentTarget.getBoundingClientRect(); go(clamp((e.clientX - r.left) / r.width), clamp((e.clientY - r.top) / r.height)); };

function Slide({ label, value, max, step, text, className, style, onValue }: { label: string; value: number; max: number; step: number; text: string; className: string; style?: React.CSSProperties; onValue: (n: number) => void }) {
  return (
    <div role='slider' tabIndex={0} aria-label={label} aria-valuemin={0} aria-valuemax={max} aria-valuenow={Math.round(value)} aria-valuetext={text} className={`pd-cp-slide ${className}`} style={{ ...style, '--x': value / max } as React.CSSProperties}
      {...follow((x) => onValue(x * max))}
      onKeyDown={(e) => {
        const by = e.shiftKey ? step * 10 : step, d = e.key === 'ArrowRight' || e.key === 'ArrowUp' ? by : e.key === 'ArrowLeft' || e.key === 'ArrowDown' ? -by : 0;
        const to = e.key === 'Home' ? 0 : e.key === 'End' ? max : d ? clamp(value + d, 0, max) : null;
        if (to !== null) { e.preventDefault(); e.stopPropagation(); onValue(to); }
      }}><i className='pd-cp-thumb' /></div>
  );
}

export function ColourPick({ value, onValue, ready = [], alpha = false, fromScreen }: {
  value: string; onValue: (hex: string) => void; ready?: [string, string][]; alpha?: boolean;
  /** Pick a colour from anywhere on the screen; null when it was called off. */
  fromScreen?: () => Promise<string | null>;
}) {
  const [c, setC] = React.useState<Hsva>(() => toHsv(parseColour(value) ?? [119, 53, 255, 1]));
  const [way, setWay] = React.useState<Way>('HEX');
  const [draft, setDraft] = React.useState<string | null>(null);
  const rgb = toRgb(c), hex = hexOf(rgb);
  const told = React.useRef(value);
  // Changed from outside: follow it, but not our own words coming back.
  React.useEffect(() => { if (same(value, told.current)) return; told.current = value; const v = parseColour(value); if (v) setC((o) => toHsv(v, o[0], o[1])); }, [value]);
  // While a colour is being dragged only the picker follows. Whoever asked for the colour hears it once the hand
  // rests or lets go, so a whole window isn't drawn again for every pixel.
  const tell = React.useRef(onValue); tell.current = onValue;
  const wait = React.useRef(0);
  const say = () => { window.clearTimeout(wait.current); wait.current = 0; tell.current(told.current); };
  React.useEffect(() => () => { if (wait.current) say(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const put = (n: Hsva) => { setC(n); const h = hexOf(toRgb(n)); if (!same(h, told.current)) { told.current = h; window.clearTimeout(wait.current); wait.current = window.setTimeout(say, 90); } };
  const take = (s: string) => { const v = parseColour(s); if (v) put(toHsv(alpha ? v : [v[0], v[1], v[2], 1], c[0], c[1])); return !!v; };
  const [h, s, v, a] = c;
  const nums: [string, number, number][] = way === 'RGB' ? [['Red', rgb[0], 255], ['Green', rgb[1], 255], ['Blue', rgb[2], 255]] : (([x, y, z]) => [['Hue', x, 359], ['Saturation', y, 100], ['Lightness', z, 100]] as [string, number, number][])(toHsl(c));
  const setNum = (i: number, raw: string) => {
    const n = clamp(Math.round(Number(raw)) || 0, 0, nums[i][2]), t = nums.map(([, x], k) => (k === i ? n : x));
    if (way === 'RGB') put(toHsv([t[0], t[1], t[2], a], h, s));
    else { const S = t[1] / 100, L = t[2] / 100, V = L + S * Math.min(L, 1 - L); put([t[0], V ? 2 * (1 - L / V) : 0, V, a]); }
  };
  const next = WAYS[(WAYS.indexOf(way) + 1) % WAYS.length];
  return (
    <div className='pd-cp' onPointerUp={() => { if (wait.current) say(); }} style={{ '--hue': `hsl(${h} 100% 50%)`, '--now': cssOf(rgb), '--full': `rgb(${rgb[0]} ${rgb[1]} ${rgb[2]})` } as React.CSSProperties}>
      <div role='slider' tabIndex={0} aria-label='Colour' aria-valuenow={Math.round(s * 100)} aria-valuemin={0} aria-valuemax={100} aria-valuetext={`Saturation ${Math.round(s * 100)}%, brightness ${Math.round(v * 100)}%`} className='pd-cp-field' style={{ '--x': s, '--y': 1 - v } as React.CSSProperties}
        {...follow((x, y) => put([h, x, 1 - y, a]))}
        onKeyDown={(e) => {
          const by = e.shiftKey ? 0.1 : 0.01, dx = e.key === 'ArrowRight' ? by : e.key === 'ArrowLeft' ? -by : 0, dy = e.key === 'ArrowUp' ? by : e.key === 'ArrowDown' ? -by : 0;
          if (dx || dy) { e.preventDefault(); e.stopPropagation(); put([h, clamp(s + dx), clamp(v + dy), a]); }
        }}><i className='pd-cp-thumb' /></div>
      <div className='flex items-center gap-3'>
        {fromScreen && <Button variant='secondary' size='icon' className='flex-none rounded-full' aria-label='Pick from the screen' title='Pick a colour from anywhere on the screen' onClick={() => { void fromScreen().then((got) => { if (got) take(got); }); }}><HugeiconsIcon icon={ColorPickerIcon} className='size-4' strokeWidth={1.8} /></Button>}
        <div className='flex min-w-0 flex-1 flex-col gap-3'>
          <Slide label='Hue' value={h} max={359.9} step={1} text={`${Math.round(h)} degrees`} className='pd-cp-hue' onValue={(n) => put([n, s, v, a])} />
          {alpha && <Slide label='Opacity' value={a * 100} max={100} step={1} text={`${Math.round(a * 100)}%`} className='pd-cp-alpha' onValue={(n) => put([h, s, v, Math.round(n) / 100])} />}
        </div>
      </div>
      <div className='flex items-center gap-1.5'>
        <button type='button' className='pd-cp-way' aria-label={`${way}, switch to ${next}`} title={`Switch to ${next}`} onClick={() => { setWay(next); setDraft(null); }}><span key={way}>{way}</span></button>
        {way === 'HEX'
          ? <label className='pd-cp-code'><i aria-hidden className='pd-cp-now' /><input type='text' spellCheck={false} aria-label='Colour code' value={draft ?? hex} onFocus={(e) => e.target.select()} onChange={(e) => { setDraft(e.target.value); take(e.target.value.replace(/^(?=[0-9a-f]{6}([0-9a-f]{2})?$)/i, '#')); }} onBlur={() => setDraft(null)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); e.currentTarget.select(); setDraft(null); } }} /></label>
          : nums.map(([t, n], i) => <label key={way + t} className='pd-cp-code pd-cp-num'><input type='text' inputMode='numeric' aria-label={t} value={n} onFocus={(e) => e.target.select()} onChange={(e) => setNum(i, e.target.value.replace(/\D/g, ''))} onKeyDown={(e) => { const d = e.key === 'ArrowUp' ? 1 : e.key === 'ArrowDown' ? -1 : 0; if (d) { e.preventDefault(); setNum(i, String(n + d * (e.shiftKey ? 10 : 1))); } else if (e.key === 'Enter') e.preventDefault(); }} /></label>)}
      </div>
      {ready.length > 0 && <div role='group' aria-label='Ready colours' className='flex justify-between px-0.5'>
        {ready.map(([t, x]) => <button key={x} type='button' aria-label={t} title={t} aria-pressed={same(x, hex)} className='pd-cp-ready' style={{ '--c': x } as React.CSSProperties} onClick={() => take(x)} />)}
      </div>}
    </div>
  );
}
