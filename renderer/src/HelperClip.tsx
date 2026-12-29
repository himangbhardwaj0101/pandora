// The choices for Quick save: Bubble, Shelf or None, each with a short film of the real app.
// Used by Settings and by the first-run setup, so both always show the same three.
import * as React from 'react';
import { os } from './os';
import { useLite, useMode } from './theme';
import type { Helper } from './api';

export const HELPERS: { id: Helper; name: string; note: string; film: string }[] = [
  { id: 'pyxis', name: 'Bubble', note: 'A small round button in the corner. Drop or paste, pick a collection, done.', film: 'A picture is dragged onto Bubble, in the corner of the screen, and saved.' },
  { id: 'mneme', name: 'Shelf', note: 'A drawer at the top of your screen that keeps your latest clips close. Pull it down when you need it.', film: 'Shelf is pulled down from the top of the screen by the bar on its edge, and a picture is dropped on it.' },
  { id: 'none', name: 'None', note: os('Nothing on your screen. Copy something, press Alt V, and it’s in the box.'), film: 'Words are copied in another app and saved with one press.' },
];

// clips/<id>-<dark|light>.webm is the film, the .webp beside it is the picture it rests on.
const FILES: Record<string, string> = import.meta.glob('./assets/clips/*.{webm,webp}', { eager: true, query: '?url', import: 'default' });
const file = (id: Helper, light: boolean, ext: string) => FILES[`./assets/clips/${id}-${light ? 'light' : 'dark'}.${ext}`];
const calm = matchMedia('(prefers-reduced-motion: reduce)');

// Silent. Plays twice when it comes into view and again when the card is pointed at, then rests on its picture, so an
// open Settings page isn't decoding film all day. With "Fewer effects" or reduced motion only the picture is there.
export function HelperClip({ id, className = '', again }: { id: Helper; className?: string; /** counts up to play it once more */ again?: number }) {
  const { light } = useMode(), lite = useLite();
  const ref = React.useRef<HTMLVideoElement>(null), left = React.useRef(0), seen = React.useRef(false);
  const [on, setOn] = React.useState(false);
  const still = file(id, light, 'webp'), film = lite || calm.matches ? undefined : file(id, light, 'webm');
  const play = (n: number) => { const v = ref.current; if (!v || document.hidden) return; left.current = Math.max(left.current, n); if (v.paused) { v.currentTime = 0; v.play().then(() => setOn(true), () => {}); } };
  React.useEffect(() => {
    const v = ref.current; if (!v) return;
    setOn(false); left.current = 0;
    const look = () => { if (seen.current && !document.hidden) play(2); else { v.pause(); left.current = 0; setOn(false); } };
    const io = new IntersectionObserver(([e]) => { seen.current = e.isIntersecting; look(); }, { threshold: 0.6 });
    io.observe(v); document.addEventListener('visibilitychange', look);
    return () => { io.disconnect(); document.removeEventListener('visibilitychange', look); };
  }, [film]);
  React.useEffect(() => { if (again) play(1); }, [again]);
  return (
    <span className={`relative block aspect-[8/5] w-full overflow-hidden rounded-xl border border-foreground/10 bg-background ${className}`}>
      {still && <img src={still} alt={HELPERS.find((h) => h.id === id)!.film} className='absolute inset-0 size-full object-cover' />}
      {film && <video ref={ref} src={film} muted playsInline preload='metadata' aria-hidden tabIndex={-1}
        onEnded={() => { if (--left.current > 0) { ref.current!.currentTime = 0; void ref.current!.play(); } else setOn(false); }}
        className={`absolute inset-0 size-full object-cover transition-opacity duration-300 ${on ? '' : 'opacity-0'}`} />}
    </span>
  );
}

export function HelperCards({ value, onPick, className = '' }: { value: Helper; onPick: (h: Helper) => void; className?: string }) {
  const [again, setAgain] = React.useState<Partial<Record<Helper, number>>>({});
  return (
    <div role='radiogroup' aria-label='Quick save helper' className={`pd-fit-grid w-full gap-3 [--pd-col:200px] [--pd-cols:3] ${className}`}>
      {HELPERS.map((h) => (
        <button key={h.id} type='button' role='radio' aria-checked={value === h.id} onClick={() => onPick(h.id)} onPointerEnter={() => setAgain((a) => ({ ...a, [h.id]: (a[h.id] || 0) + 1 }))}
          className={`flex min-w-0 flex-col gap-3 rounded-[20px] border p-2 pb-3.5 text-left outline-none transition-[border-color,background-color] duration-200 focus-visible:ring-3 focus-visible:ring-ring/50 ${value === h.id ? 'border-foreground/70 bg-accent' : 'border-foreground/10 hover:bg-accent/60'}`}>
          <HelperClip id={h.id} again={again[h.id]} />
          <span className='flex min-w-0 flex-col gap-0.5 px-2'>
            <span className='text-sm font-semibold leading-5'>{h.name}</span>
            <span className='text-pretty text-[13px] leading-[18px] text-muted-foreground'>{h.note}</span>
          </span>
        </button>
      ))}
    </div>
  );
}
