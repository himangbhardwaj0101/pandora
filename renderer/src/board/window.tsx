// A board in a window of its own: pinned on top of other apps (?pin=id), or drawn out of sight to become a picture or a
// PDF (?export=1, see lib/boardwin.js).
import '../theme';
import * as React from 'react';
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import { MotionConfig } from 'motion/react';
import { api, type BoardData, type ExportJob, type PinState, type Placement } from '../api';
import { CloseIcon } from '../icons';
import type { Toast } from '../pieces';
import { installTips } from '../tips';
import { Button } from '@/components/ui/button';
import { Board, PinMenu } from './Board';
import { areaOf, framesOf, partOf, Still } from './Still';
import type { Box } from './shape';
import '../styles.css';

const q = new URLSearchParams(location.search), pinId = q.get('pin');

function Pinned({ id }: { id: string }) {
  const [pin, setPin] = React.useState<PinState>({ mode: 'top', visible: 1 }), [name, setName] = React.useState(''), [toast, setToast] = React.useState<Toast | null>(null), timer = React.useRef(0);
  React.useEffect(() => {
    void api.boards.pinned(id).then(setPin); const named = () => void api.boards.get(id).then((d) => setName(d?.board.name || '')); named();
    return api.boards.onChange((c) => { if (c.type === 'pin' && c.id === id) setPin({ mode: c.mode, visible: c.visible }); if (c.type === 'board' && c.id === id) named(); });
  }, [id]);
  const say = (t: Toast) => { setToast(t); window.clearTimeout(timer.current); timer.current = window.setTimeout(() => setToast(null), t.ms || 5000); };
  const set = (m: PinState['mode'], v?: number) => void api.boards.pin(id, m, v).then(setPin), through = pin.mode === 'through';
  return (
    <div className='group/pin relative flex h-screen flex-col overflow-hidden bg-background text-foreground'>
      <header className='drag flex h-10 flex-none items-center gap-1 pl-4 pr-1.5'><span className='min-w-0 flex-1 truncate text-sm font-medium'>{name}</span>
        {through ? <span className='pr-2.5 text-xs text-muted-foreground'>Click-through</span> : <span className='no-drag flex gap-0.5'><PinMenu pin={pin} onPin={set} compact /><Button variant='ghost' size='icon' className='size-8 rounded-full text-foreground/80' title='Unpin' aria-label='Unpin' onClick={() => set('off')}><CloseIcon /></Button></span>}</header>
      <div className='min-h-0 flex-1'><Board id={id} pinned toast={say} onGone={() => set('off')} onOpen={(s) => void api.openGallery(s)} /></div>
      {toast && <div role='status' className='absolute bottom-3 left-1/2 flex max-w-[90%] -translate-x-1/2 items-center gap-2 rounded-full border border-foreground/10 bg-popover py-1.5 pl-4 pr-1.5 text-sm shadow-lg ring-1 ring-black/50'><span className='truncate'>{toast.text}{toast.sub ? `. ${toast.sub}` : ''}</span>{toast.action ? <Button size='sm' variant='secondary' className='rounded-full' onClick={() => { toast.act?.(); setToast(null); }}>{toast.action}</Button> : <span className='pr-2' />}</div>}
    </div>
  );
}

type Page = { rows: Placement[]; area: Box };
/** Everything it needs is there before main is told: pictures, fonts and stills of videos. */
async function ready() {
  await document.fonts.ready; const end = performance.now() + 20000;
  const busy = () => [...document.images].some((i) => !i.complete) || document.querySelector('[data-waiting]');
  for (let calm = 0; calm < 3 && performance.now() < end; calm = busy() ? 0 : calm + 1) await new Promise((r) => setTimeout(r, 60));
  await Promise.all([...document.images].map((i) => i.decode().catch(() => {})));
}
function Sheet({ d, job }: { d: BoardData; job: ExportJob }) {
  const [at, setAt] = React.useState<[number, number]>([0, 0]), frames = job.pages && !job.frame ? framesOf(d) : [];
  const pages: Page[] = React.useMemo(() => {
    const one = (frame?: Placement | null, ids?: string[] | null): Page | null => { const rows = partOf(d, { frame: frame?.id, ids }), area = areaOf(d, rows, frame); return area && { rows, area }; };
    return (frames.length ? frames.map((f) => one(f)) : [one(job.frame ? d.placements.find((r) => r.id === job.frame) : null, job.ids)]).filter((p): p is Page => !!p);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  React.useEffect(() => {
    (window as unknown as { pdTile: (x: number, y: number) => Promise<void> }).pdTile = async (x, y) => { flushSync(() => setAt([x, y])); await ready(); await new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))); };
    void ready().then(() => api.boards.drawn(pages.length ? { w: Math.ceil(pages[0].area.w), h: Math.ceil(pages[0].area.h) } : { w: 0, h: 0 }));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  if (!job.pages) return pages[0] ? <div className='fixed inset-0 overflow-hidden bg-background'><div className='absolute' style={{ left: -at[0], top: -at[1] }}><Still d={d} rows={pages[0].rows} area={pages[0].area} zoom={3} /></div></div> : null;
  return <><style>{`@page { margin: 0 } html, body { height: auto !important; overflow: visible !important } ${pages.map((p, k) => `@page p${k} { size: ${Math.ceil(p.area.w)}px ${Math.ceil(p.area.h)}px; margin: 0 }`).join(' ')}`}</style>
    {pages.map((p, k) => <div key={k} className='overflow-hidden bg-background' style={{ page: `p${k}`, breakAfter: k < pages.length - 1 ? 'page' : 'auto', width: Math.ceil(p.area.w), height: Math.ceil(p.area.h) } as React.CSSProperties}><Still d={d} rows={p.rows} area={p.area} zoom={2} /></div>)}</>;
}

const root = createRoot(document.getElementById('root')!);
if (pinId) { installTips(); root.render(<MotionConfig reducedMotion='user'><Pinned id={pinId} /></MotionConfig>); }
else if (q.get('export')) void (async () => { const job = await api.boards.job(), d = job && (await api.boards.get(job.id)); if (job && d) root.render(<Sheet d={d} job={job} />); else api.boards.drawn({ w: 0, h: 0 }); })();
