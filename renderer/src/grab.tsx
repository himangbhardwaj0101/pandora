// Taking something from the screen, for the Shelf: the screen as it was a moment ago, held still. Drag over some words
// and main reads them, or click a colour under the magnifier (takeFromScreen in main.js). Esc or a right click leaves
// without taking anything.
import * as React from 'react';
import { createRoot } from 'react-dom/client';
import { api } from './api';
import './theme';
import './styles.css';

type Box = [number, number, number, number];
const leave = () => api.mneme.grabbed(null);
const Hint = ({ children }: { children: React.ReactNode }) => <p className='pointer-events-none absolute left-1/2 top-6 m-0 flex h-11 -translate-x-1/2 items-center gap-2 rounded-full border border-foreground/12 bg-popover px-5 text-sm font-medium text-popover-foreground'>{children}<span className='font-normal text-muted-foreground'>Esc to leave</span></p>;
const painted = () => requestAnimationFrame(() => requestAnimationFrame(() => api.mneme.shown()));

function Words({ src }: { src: string }) {
  const [box, setBox] = React.useState<Box | null>(null);
  const from = React.useRef<[number, number] | null>(null);
  const to = (e: React.PointerEvent): Box => { const [x, y] = from.current!; return [Math.min(x, e.clientX), Math.min(y, e.clientY), Math.abs(e.clientX - x), Math.abs(e.clientY - y)]; };
  return (
    <main className='fixed inset-0 cursor-crosshair touch-none select-none overflow-hidden' onContextMenu={(e) => { e.preventDefault(); leave(); }}
      onPointerDown={(e) => { if (e.button) return; from.current = [e.clientX, e.clientY]; e.currentTarget.setPointerCapture(e.pointerId); }}
      onPointerMove={(e) => { if (from.current) setBox(to(e)); }}
      onPointerUp={(e) => { if (!from.current) return; const b = to(e); from.current = null; api.mneme.grabbed(b[2] > 7 && b[3] > 5 ? b : null); }}>
      <img src={src} alt='' draggable={false} onLoad={painted} className='pointer-events-none absolute inset-0 size-full' />
      {box ? <div className='pointer-events-none absolute rounded-lg border-2 border-white shadow-[0_0_0_9999px_rgb(0_0_0/.45)]' style={{ left: box[0], top: box[1], width: box[2], height: box[3] }} /> : <div className='pointer-events-none absolute inset-0 bg-black/45' />}
      {!box && <Hint>Drag over the words</Hint>}
    </main>
  );
}

const DOTS = 13, DOT = 10, LENS = DOTS * DOT; // how many of the screen's own pixels the magnifier shows, and how big
function Colour({ src }: { src: string }) {
  const pic = React.useRef<CanvasRenderingContext2D | null>(null), lens = React.useRef<HTMLCanvasElement>(null);
  const [at, setAt] = React.useState<{ x: number; y: number; hex: string } | null>(null);
  const load = (e: React.SyntheticEvent<HTMLImageElement>) => {
    const i = e.currentTarget, c = document.createElement('canvas'); c.width = i.naturalWidth; c.height = i.naturalHeight;
    pic.current = c.getContext('2d', { willReadFrequently: true }); pic.current?.drawImage(i, 0, 0); painted();
  };
  const look = (e: React.PointerEvent) => {
    const p = pic.current; if (!p) return null;
    const k = p.canvas.width / innerWidth, x = Math.min(p.canvas.width - 1, Math.floor(e.clientX * k)), y = Math.min(p.canvas.height - 1, Math.floor(e.clientY * k));
    const hex = '#' + [...p.getImageData(x, y, 1, 1).data].slice(0, 3).map((v) => v.toString(16).padStart(2, '0')).join('').toUpperCase();
    const l = lens.current?.getContext('2d');
    if (l) { l.imageSmoothingEnabled = false; l.fillStyle = '#000'; l.fillRect(0, 0, LENS, LENS); l.drawImage(p.canvas, x - (DOTS >> 1), y - (DOTS >> 1), DOTS, DOTS, 0, 0, LENS, LENS); }
    setAt({ x: e.clientX, y: e.clientY, hex });
    return hex;
  };
  const right = !!at && at.x + LENS + 40 > innerWidth, up = !!at && at.y + LENS + 80 > innerHeight;
  return (
    <main className='fixed inset-0 cursor-crosshair touch-none select-none overflow-hidden' onContextMenu={(e) => { e.preventDefault(); leave(); }}
      onPointerMove={look} onPointerDown={(e) => { if (e.button) return; const hex = look(e); if (hex) api.mneme.grabbed(hex); }}>
      <img src={src} alt='' draggable={false} onLoad={load} className='pointer-events-none absolute inset-0 size-full' />
      <div className='pointer-events-none absolute left-0 top-0 flex flex-col items-center gap-2' style={{ visibility: at ? 'visible' : 'hidden', transform: at ? `translate(${at.x + (right ? -LENS - 24 : 20)}px, ${at.y + (up ? -LENS - 64 : 20)}px)` : undefined }}>
        <span className='relative block overflow-hidden rounded-full border-4 bg-black shadow-[0_0_0_1px_rgb(0_0_0/.35),0_8px_24px_rgb(0_0_0/.35)]' style={{ width: LENS, height: LENS, borderColor: at?.hex }}>
          <canvas ref={lens} width={LENS} height={LENS} className='absolute -left-1 -top-1 block' />
          <span className='absolute rounded-[3px] border-2 border-white shadow-[0_0_0_1px_#000]' style={{ left: LENS / 2 - 11, top: LENS / 2 - 11, width: 14, height: 14 }} />
        </span>
        <span className='flex h-8 items-center gap-2 rounded-full border border-foreground/12 bg-popover pl-2 pr-3 font-mono text-xs font-medium text-popover-foreground'><span className='size-4 rounded-full ring-1 ring-foreground/20' style={{ background: at?.hex }} />{at?.hex}</span>
      </div>
      {!at && <Hint>Click a colour</Hint>}
    </main>
  );
}

function Take() {
  const [s, setS] = React.useState<{ src: string; kind: 'text' | 'colour' } | null>(null);
  React.useEffect(() => {
    api.mneme.screen().then(setS);
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') leave(); };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, []);
  return !s ? null : s.kind === 'colour' ? <Colour src={s.src} /> : <Words src={s.src} />;
}
createRoot(document.getElementById('root')!).render(<Take />);
