// The little something in the Shelf's corner (shelfPal.ts), in the bar itself and on the cards that choose it in Settings.
import * as React from 'react';
import { useLogoPalette } from './logoPalette';
import { createPal, type Pal, type PalKind, type PalMood } from './shelfPal';

export type PalPick = PalKind | 'off';
const PICKS: [PalPick, string, string][] = [
  ['eyes', 'Eyes', 'They follow your mouse'], ['words', 'Moody box', 'It mutters'], ['box', 'Little box', 'It gulps things down'],
  ['flame', 'Flame', 'It grows as you save'], ['time', 'Time', 'Just the clock'], ['off', 'Off', 'An empty corner'],
];

/** `ate`: a number that goes up with every save. It follows the mouse by itself while it is awake. */
function PalView({ kind, mood, today, ate = 0 }: { kind: PalKind; mood: PalMood; today: number; ate?: number }) {
  const host = React.useRef<HTMLSpanElement>(null), pal = React.useRef<Pal | null>(null), heat = useLogoPalette().still;
  const last = React.useRef(ate), now = React.useRef(today); now.current = today;
  React.useEffect(() => { const p = pal.current = createPal(host.current!, kind, now.current); return () => { pal.current = null; p.destroy(); }; }, [kind]);
  React.useEffect(() => { pal.current?.count(today); }, [today]);
  React.useEffect(() => {
    pal.current?.mood(mood);
    if (mood === 'away') return;
    const look = (e: MouseEvent) => pal.current?.look(e.clientX, e.clientY);
    window.addEventListener('mousemove', look); window.addEventListener('dragover', look);
    return () => { window.removeEventListener('mousemove', look); window.removeEventListener('dragover', look); };
  }, [mood, kind]);
  React.useEffect(() => { if (ate > last.current) pal.current?.ate(now.current); last.current = ate; }, [ate]);
  return <span ref={host} data-kyma-still='' className='flex' style={{ '--h1': heat[0], '--h2': heat[1], '--h3': heat[2] } as React.CSSProperties} />;
}

/** In the bar. It is only on the page while the bar is out, and a moment longer to fade. */
export function ShelfPal({ on, ...pal }: { on: boolean } & React.ComponentProps<typeof PalView>) {
  const [here, setHere] = React.useState(on);
  React.useEffect(() => { if (on) { setHere(true); return; } const t = window.setTimeout(() => setHere(false), 200); return () => window.clearTimeout(t); }, [on]);
  return on || here ? <span aria-hidden className='pd-pal-spot' data-on={on || undefined}><PalView {...pal} /></span> : null;
}

/** Settings: each one asleep on a piece of the bar, awake while you point at it. */
export function PalCards({ value, onPick }: { value: PalPick; onPick: (v: PalPick) => void }) {
  const [over, setOver] = React.useState<PalPick | ''>('');
  return (
    <div role='radiogroup' aria-label='In the corner of the Shelf' className='grid grid-cols-2 gap-2 p-4 pt-0 sm:grid-cols-3'>
      {PICKS.map(([id, name, note]) => (
        <button key={id} type='button' role='radio' aria-checked={value === id} onClick={() => onPick(id)} onPointerEnter={() => setOver(id)} onPointerLeave={() => setOver('')} onFocus={() => setOver(id)} onBlur={() => setOver('')}
          className='pd-pal-card flex min-w-0 flex-col gap-2.5 rounded-2xl border border-foreground/10 p-2 pb-3 text-left outline-none transition-colors hover:bg-muted/50 focus-visible:ring-3 focus-visible:ring-ring/50 aria-checked:border-primary'>
          <span aria-hidden className='flex h-16 items-center justify-center rounded-xl bg-background'>{id !== 'off' && <PalView kind={id} mood={over === id ? 'here' : 'away'} today={4} />}</span>
          <span className='grid min-w-0 px-1.5'><b className='truncate text-sm font-medium leading-5'>{name}</b><span className='text-xs leading-4 text-muted-foreground'>{note}</span></span>
        </button>
      ))}
    </div>
  );
}
