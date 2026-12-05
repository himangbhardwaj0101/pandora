// Design previews for screens that aren't wired up in the app yet (the
// Windows tray menu), plus the logo, theme and icon sheets used for canvas
// recordings. Built from the same shadcn components and tokens as the app.
// Open with ?screen=tray | logo | themes | icons
import './theme';
import * as React from 'react';
import { createRoot } from 'react-dom/client';
import { ChevronDownIcon, FolderIcon, GridIcon, PowerOnIcon, QuitIcon, PinTopIcon, HideIcon } from './icons';
import { Kbd } from '@/components/ui/kbd';
import { Separator } from '@/components/ui/separator';
import { Switch } from '@/components/ui/switch';
import { HeatLogo } from './HeatLogo';
import { THEMES } from './theme';
const MOTION_NOTE: Record<string, string> = { default: 'Calm. The jar breathes.', magma: 'The forge. Flicker and sparks.', jade: 'Hope. Light grows upward.', pink: 'Grace. A sheen sweeps across.' };
import { HeatTick, HeatCross, HeatSpinner, HeatPlus, HeatArrow, HeatDownload, HeatEmpty } from './HeatIcons';
import { AnimatePresence, motion } from 'motion/react';
import { spring, soft, quick } from './motion';
import './styles.css';
import './autotitle';

const q = new URLSearchParams(location.search);
// ---------------- tray menu ----------------
// The menu fades and slides up out of the taskbar icon, rows following a
// beat behind; clicking the icon again (or away) sends it back down.
const trayItem = { hidden: { opacity: 0, y: 6 }, show: { opacity: 1, y: 0, transition: soft } };
const trayMenu = {
  hidden: { opacity: 0, y: 18, scale: 0.97 },
  show: { opacity: 1, y: 0, scale: 1, transition: { ...spring, staggerChildren: 0.025, delayChildren: 0.05 } },
  exit: { opacity: 0, y: 14, scale: 0.98, transition: quick },
};
function Tray() {
  const [top, setTop] = React.useState(true);
  const [start, setStart] = React.useState(true);
  const [open, setOpen] = React.useState(q.get('play') ? false : true);
  const [press, setPress] = React.useState(0);
  React.useEffect(() => {
    if (!q.get('play')) return;
    // demo loop for the recording: click, open, wait, close
    const seq = () => { setPress((n) => n + 1); setOpen(true); window.setTimeout(() => setOpen(false), 2600); };
    const a = window.setTimeout(seq, 500); const b = window.setInterval(seq, 4000);
    return () => { window.clearTimeout(a); window.clearInterval(b); };
  }, []);
  const item = 'flex h-9 w-full items-center gap-2.5 rounded-xl px-2.5 text-sm outline-none hover:bg-foreground/10 focus-visible:bg-foreground/10';
  return (
    <div className='relative h-[520px] w-full max-w-[400px] overflow-hidden bg-background'>
      <AnimatePresence>
      {open && (
      <motion.div role='menu' aria-label='Pandora' key='tray'
        variants={trayMenu} initial='hidden' animate='show' exit='exit'
        style={{ transformOrigin: '85% 100%' }}
        className='absolute bottom-[60px] right-4 flex w-[300px] flex-col rounded-2xl bg-popover/95 p-1 text-popover-foreground shadow-2xl border ring-1 ring-black/50 border-foreground/10 backdrop-blur-xl [&>*]:will-change-transform'>
        <motion.div variants={trayItem} className='flex items-center gap-2.5 px-2.5 pb-2.5 pt-2'>
          <HeatLogo size={32} />
          <span className='flex min-w-0 flex-col'><span className='font-heading text-sm font-semibold'>Pandora</span><span className='truncate text-xs text-muted-foreground'>312 saves · Documents\Pandora</span></span>
        </motion.div>
        <Separator className='-mx-1 mb-1 data-horizontal:w-auto' />
        <motion.button variants={trayItem} type='button' role='menuitem' className={item}><GridIcon className='size-4 text-muted-foreground' /><span className='flex-1 text-left'>Open gallery</span><span className='text-xs text-muted-foreground'>Double-click</span></motion.button>
        <motion.button variants={trayItem} type='button' role='menuitem' className={item}><HideIcon className='size-4 text-muted-foreground' /><span className='flex-1 text-left'>Hide widget</span><Kbd>Ctrl Shift P</Kbd></motion.button>
        <Separator className='-mx-1 my-1 data-horizontal:w-auto' />
        <motion.label variants={trayItem} className={`${item} cursor-pointer`}><PinTopIcon className='size-4 text-muted-foreground' /><span className='flex-1'>Keep widget on top</span><Switch checked={top} onCheckedChange={setTop} /></motion.label>
        <motion.label variants={trayItem} className={`${item} cursor-pointer`}><PowerOnIcon className='size-4 text-muted-foreground' /><span className='flex-1'>Start with Windows</span><Switch checked={start} onCheckedChange={setStart} /></motion.label>
        <Separator className='-mx-1 my-1 data-horizontal:w-auto' />
        <motion.button variants={trayItem} type='button' role='menuitem' className={item}><FolderIcon className='size-4 text-muted-foreground' /><span className='flex-1 text-left'>Open library folder</span></motion.button>
        <motion.button variants={trayItem} type='button' role='menuitem' className={`${item} text-destructive hover:bg-destructive/15`}><QuitIcon className='size-4' /><span className='flex-1 text-left'>Quit Pandora</span></motion.button>
      </motion.div>
      )}
      </AnimatePresence>
      <div className='pointer-events-none absolute inset-x-0 bottom-0 flex h-12 items-center justify-end gap-1 border-t border-border bg-card px-3'>
        <span className='flex size-8 items-center justify-center text-muted-foreground'><ChevronDownIcon className='size-4 rotate-180' /></span>
        <motion.button type='button' key={press} aria-label='Pandora in the tray' onClick={() => { setPress((n) => n + 1); setOpen(!open); }}
          initial={{ scale: 0.82 }} animate={{ scale: 1 }} transition={spring}
          className={`pointer-events-auto flex size-8 items-center justify-center rounded-md transition-colors ${open ? 'bg-foreground/15' : 'bg-muted'}`}><HeatLogo size={18} /></motion.button>
        <span className='flex flex-col items-end px-1.5 text-[11px] leading-4 text-muted-foreground'><span>14:28</span><span>04-12-2026</span></span>
      </div>
    </div>
  );
}

function App() {
  const screen = q.get('screen') || 'tray';
  if (screen === 'logo') return (
    <div className="grid size-[240px] place-items-center rounded-3xl bg-background">
      <HeatLogo size={160} />
    </div>
  );
  if (screen === 'themes') return (
    // Each theme's P with its own motion, side by side (canvas recordings).
    <div className='grid w-[1280px] grid-cols-4 gap-4 bg-background p-6'>
      {THEMES.map((t) => (
        <div key={t.id} className='flex flex-col items-center gap-4 rounded-3xl px-4 pb-6 pt-10 border border-foreground/10' style={{ background: t.swatch[0] }}>
          <HeatLogo size={200} theme={t.id} />
          <span className='flex flex-col items-center gap-0.5'><span className='font-heading text-lg font-semibold text-white'>{t.name}</span><span className='text-sm text-white/60'>{MOTION_NOTE[t.id]}</span></span>
        </div>
      ))}
    </div>
  );
  if (screen === 'icons') {
    const set: [string, React.ReactNode][] = [['Saved', <HeatTick size={40} />], ['Failed', <HeatCross size={40} />], ['Saving', <HeatSpinner size={40} />], ['New collection', <HeatPlus size={40} />], ['Open', <HeatArrow size={40} />], ['Download', <HeatDownload size={40} />], ['Empty', <HeatEmpty size={56} />]];
    return (
      <div key={q.get('k') || ''} className='grid w-[880px] grid-cols-7 gap-3 bg-background p-6'>
        {set.map(([n, el]) => <div key={n} className='flex flex-col items-center gap-3 rounded-3xl bg-card px-2 pb-4 pt-6 border border-foreground/10'><span className='grid size-16 place-items-center'>{el}</span><span className='text-xs text-muted-foreground'>{n}</span></div>)}
      </div>
    );
  }
  return <Tray />;
}
document.body.style.background = 'transparent';
createRoot(document.getElementById('root')!).render(<App />);

