// "Grab text" from the Shelf: the screen as it was a moment ago, held still. Drag over some words and main
// reads them (grabText in main.js). Esc, a right click or a plain click leaves without taking anything.
import * as React from 'react';
import { createRoot } from 'react-dom/client';
import { api } from './api';
import './theme';
import './styles.css';

type Box = [number, number, number, number];
function Grab() {
  const [src, setSrc] = React.useState<string | null>(null);
  const [box, setBox] = React.useState<Box | null>(null);
  const from = React.useRef<[number, number] | null>(null);
  React.useEffect(() => {
    api.mneme.screen().then(setSrc);
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') api.mneme.grabbed(null); };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, []);
  const to = (e: React.PointerEvent): Box => { const [x, y] = from.current!; return [Math.min(x, e.clientX), Math.min(y, e.clientY), Math.abs(e.clientX - x), Math.abs(e.clientY - y)]; };
  return (
    <main className='fixed inset-0 cursor-crosshair touch-none select-none overflow-hidden' onContextMenu={(e) => { e.preventDefault(); api.mneme.grabbed(null); }}
      onPointerDown={(e) => { if (e.button) return; from.current = [e.clientX, e.clientY]; e.currentTarget.setPointerCapture(e.pointerId); }}
      onPointerMove={(e) => { if (from.current) setBox(to(e)); }}
      onPointerUp={(e) => { if (!from.current) return; const b = to(e); from.current = null; api.mneme.grabbed(b[2] > 7 && b[3] > 5 ? b : null); }}>
      {src && <img src={src} alt='' draggable={false} className='pointer-events-none absolute inset-0 size-full' />}
      {box ? <div className='pointer-events-none absolute rounded-lg border-2 border-white shadow-[0_0_0_9999px_rgb(0_0_0/.45)]' style={{ left: box[0], top: box[1], width: box[2], height: box[3] }} /> : <div className='pointer-events-none absolute inset-0 bg-black/45' />}
      {!box && <p className='pointer-events-none absolute left-1/2 top-6 m-0 flex h-11 -translate-x-1/2 items-center gap-2 rounded-full border border-foreground/12 bg-popover px-5 text-sm font-medium text-popover-foreground'>Drag over the words<span className='font-normal text-muted-foreground'>Esc to leave</span></p>}
    </main>
  );
}
createRoot(document.getElementById('root')!).render(<Grab />);
