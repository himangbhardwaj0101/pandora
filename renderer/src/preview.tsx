// Design previews for screens that aren't wired up in the app yet: the
// Windows tray menu and the 2.0 browser extension. Built from the same shadcn
// components and tokens as the app so they can be lifted straight in later.
// Open with ?screen=tray | page&mode=hover|menu|popup|snip|toast | popup&view=...
import './theme';
import * as React from 'react';
import { createRoot } from 'react-dom/client';
import {
  AddIcon, ArrowUpRightIcon, CheckIcon, ChevronDownIcon, ChevronLeftIcon, ChevronRightIcon, CloseIcon, CopyIcon, FolderIcon,
  GridIcon, ImageIcon, SettingsIcon, SnipIcon, ExtensionsIcon, PadlockIcon, CropAreaIcon, PowerOnIcon, QuitIcon, PinTopIcon, HideIcon, RetryIcon, UndoIcon,
} from './icons';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Kbd } from '@/components/ui/kbd';
import { Separator } from '@/components/ui/separator';
import { Switch } from '@/components/ui/switch';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { HeatLogo } from './HeatLogo';
import { THEMES } from './theme';
const MOTION_NOTE: Record<string, string> = { default: 'Calm. The jar breathes.', magma: 'The forge. Flicker and sparks.', jade: 'Hope. Light grows upward.', pink: 'Grace. A sheen sweeps across.' };
import { Mark } from './Mark';
import { HeatTick, HeatCross, HeatSpinner, HeatPlus, HeatArrow, HeatDownload, HeatEmpty } from './HeatIcons';
import { AnimatePresence, motion } from 'motion/react';
import { spring, soft, quick } from './motion';
import './styles.css';

const q = new URLSearchParams(location.search);
const COLLS: [string, string][] = [
  ['Dashboards I love', 'radial-gradient(circle at 70% 72%, #7735FF 0 34%, transparent 34.5%), linear-gradient(160deg, #1C2433, #0E1422)'],
  ['Pricing pages', 'radial-gradient(circle at 75% 25%, #7735FF 0 20%, transparent 20.5%), linear-gradient(180deg, #EEE9FF, #FFFFFF)'],
  ['Type crushes', 'conic-gradient(from 90deg at 50% 60%, #171717 0 25%, #F2E14C 0 50%, #FF6B2C 0 75%, #F2E14C 0)'],
  ['Grocery app refs', 'radial-gradient(circle at 25% 75%, #1FC16B 0 30%, transparent 30.5%), linear-gradient(135deg, #F7F7F7, #E3EBDF)'],
  ['Unsorted', 'linear-gradient(135deg, #4A4A4A, #333333)'],
];
const art = (n: string) => (COLLS.find((c) => c[0] === n) || COLLS[4])[1];
const TILES: [string, number][] = [
  ['radial-gradient(circle at 70% 70%, #7735FF 0 22%, transparent 22.5%), linear-gradient(160deg, #1C2433, #0E1422)', 230],
  ['linear-gradient(180deg, #A9C7E8 0 30%, #F2F5F8 30%)', 170],
  ['radial-gradient(circle at 30% 30%, #7735FF 0 14%, transparent 14.5%), linear-gradient(180deg, #EEE9FF, #FFFFFF)', 200],
  ['repeating-linear-gradient(90deg, #2A3447 0 10px, #1C2433 10px 22px)', 260],
  ['radial-gradient(circle at 50% 40%, #1FC16B 0 18%, transparent 18.5%), linear-gradient(135deg, #0F2A1C, #16804A)', 250],
  ['linear-gradient(90deg, #FF6B2C 0 33%, #F2E14C 33% 66%, #7735FF 66%)', 150],
  ['radial-gradient(circle at 60% 55%, #D44DFF 0 16%, transparent 16.5%), radial-gradient(circle at 30% 30%, #7735FF 0 10%, transparent 10.5%), linear-gradient(160deg, #1E2B45, #0B1120)', 300],
  ['radial-gradient(circle at 50% 50%, #FFFFFF 0 16%, transparent 16.5%), linear-gradient(135deg, #7D52F4, #335CFF)', 190],
  ['linear-gradient(180deg, #171717 0 22%, #F7F7F7 22%)', 220],
  ['radial-gradient(circle at 25% 75%, #FF6B2C 0 20%, transparent 20.5%), linear-gradient(135deg, #FFF4EC, #FFE1CC)', 240],
  ['conic-gradient(from 90deg at 50% 60%, #171717 0 25%, #F2E14C 0 50%, #FF6B2C 0 75%, #F2E14C 0)', 180],
  ['linear-gradient(160deg, #E3EBDF, #C9D6C2)', 210],
  ['radial-gradient(circle at 70% 30%, #FB3748 0 14%, transparent 14.5%), linear-gradient(180deg, #1C1C1C, #0F0F0F)', 260],
  ['linear-gradient(180deg, #F2F5F8 0 60%, #7735FF 60%)', 160],
  ['radial-gradient(circle at 40% 60%, #22D3BB 0 22%, transparent 22.5%), linear-gradient(135deg, #0E2A28, #134E4A)', 230],
];
const DASH = TILES[6][0];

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
  const item = 'flex h-10 w-full items-center gap-3 rounded-xl px-2.5 text-sm outline-none hover:bg-foreground/10 focus-visible:bg-foreground/10';
  return (
    <div className='relative h-[520px] w-[400px] overflow-hidden bg-background'>
      <AnimatePresence>
      {open && (
      <motion.div role='menu' aria-label='Pandora' key='tray'
        variants={trayMenu} initial='hidden' animate='show' exit='exit'
        style={{ transformOrigin: '85% 100%' }}
        className='absolute bottom-[60px] right-4 flex w-[300px] flex-col rounded-3xl bg-popover/95 p-1.5 text-popover-foreground shadow-2xl border border-foreground/10 backdrop-blur-xl [&>*]:will-change-transform'>
        <motion.div variants={trayItem} className='flex items-center gap-2.5 px-2.5 pb-2.5 pt-2'>
          <HeatLogo size={32} />
          <span className='flex min-w-0 flex-col'><span className='font-heading text-sm font-semibold'>Pandora</span><span className='truncate text-xs text-muted-foreground'>312 saves · Documents\Pandora</span></span>
        </motion.div>
        <Separator className='mb-1' />
        <motion.button variants={trayItem} type='button' role='menuitem' className={item}><GridIcon className='size-4 text-muted-foreground' /><span className='flex-1 text-left'>Open gallery</span><span className='text-xs text-muted-foreground'>Double-click</span></motion.button>
        <motion.button variants={trayItem} type='button' role='menuitem' className={item}><HideIcon className='size-4 text-muted-foreground' /><span className='flex-1 text-left'>Hide widget</span><Kbd>Ctrl Shift P</Kbd></motion.button>
        <Separator className='my-1' />
        <motion.label variants={trayItem} className={`${item} cursor-pointer`}><PinTopIcon className='size-4 text-muted-foreground' /><span className='flex-1'>Keep widget on top</span><Switch checked={top} onCheckedChange={setTop} /></motion.label>
        <motion.label variants={trayItem} className={`${item} cursor-pointer`}><PowerOnIcon className='size-4 text-muted-foreground' /><span className='flex-1'>Start with Windows</span><Switch checked={start} onCheckedChange={setStart} /></motion.label>
        <Separator className='my-1' />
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
        <span className='flex flex-col items-end px-1.5 text-[11px] leading-[15px] text-muted-foreground'><span>14:28</span><span>04-12-2026</span></span>
      </div>
    </div>
  );
}

// ---------------- extension popup ----------------
type View = 'page' | 'picker' | 'images' | 'saved' | 'duplicate' | 'offline' | 'settings';
function Popup({ initial = 'page' as View }) {
  const [view, setView] = React.useState<View>(initial === 'picker' || initial === 'duplicate' ? 'page' : initial);
  const [menu, setMenu] = React.useState(initial === 'picker');
  const dup = initial === 'duplicate';
  const [coll, setColl] = React.useState('Dashboards I love');
  const [sel, setSel] = React.useState([0, 2, 5]);
  const [toggles, setToggles] = React.useState({ hover: true, ask: true, toast: true });
  const head = view === 'settings' ? ['Settings', 'Pandora for Chrome'] : view === 'offline' ? ['Pandora', 'Not connected'] : ['Save to Pandora', 'inspo.gallery'];
  const collBtn = (
    <Button variant='outline' size='lg' onClick={() => setMenu(!menu)} aria-haspopup='listbox' aria-expanded={menu} className='h-10 min-w-0 flex-1 justify-start rounded-full pl-1.5 pr-3'>
      <span className='size-7 flex-none rounded-full ring-1 ring-foreground/10' style={{ background: art(coll) }} />
      <span className='min-w-0 flex-1 truncate text-left'>{coll}</span>
      {coll === 'Dashboards I love' && <span className='text-highlight'><Mark size={12} /></span>}
      <ChevronDownIcon className={`size-3.5 text-muted-foreground transition-transform ${menu ? 'rotate-180' : ''}`} />
    </Button>
  );
  return (
    <div className='flex h-[560px] w-[380px] flex-col overflow-hidden rounded-3xl bg-popover text-popover-foreground border border-foreground/10'>
      <header className='flex flex-none items-center gap-2.5 px-4 pb-3 pt-4'>
        <HeatLogo size={28} />
        <span className='flex min-w-0 flex-1 flex-col'>
          <span className='font-heading text-sm font-semibold'>{head[0]}</span>
          <span className='flex items-center gap-1.5 truncate text-xs text-muted-foreground'>
            <span className={`size-1.5 rounded-full ${view === 'offline' ? 'bg-destructive' : 'bg-success'}`} />{head[1]}
          </span>
        </span>
        {view === 'settings'
          ? <Button variant='ghost' size='sm' className='rounded-full' onClick={() => setView('page')}><ChevronLeftIcon data-icon='inline-start' />Back</Button>
          : <Button variant='ghost' size='icon' className='rounded-full text-muted-foreground' aria-label='Extension settings' onClick={() => setView('settings')}><SettingsIcon /></Button>}
      </header>

      {(view === 'page' || view === 'images') && (
        <div className='px-4 pb-3'>
          <ToggleGroup value={[view]} onValueChange={(v: string[]) => v[0] && setView(v[0] as View)} spacing={0} className='w-full rounded-full bg-muted p-1'>
            <ToggleGroupItem value='page' className='h-8 flex-1 rounded-full! aria-pressed:bg-background aria-pressed:shadow-sm'>This image</ToggleGroupItem>
            <ToggleGroupItem value='images' className='h-8 flex-1 rounded-full! aria-pressed:bg-background aria-pressed:shadow-sm'>All images <Badge variant='secondary' className='ml-1 h-5 px-1.5'>14</Badge></ToggleGroupItem>
          </ToggleGroup>
        </div>
      )}

      {view === 'page' && (
        <div className='flex min-h-0 flex-1 flex-col gap-3 px-4 pb-4'>
          <div className='relative h-[208px] flex-none overflow-hidden rounded-2xl' style={{ background: DASH }}>
            <Badge variant='secondary' className='absolute bottom-2 left-2 h-[26px] gap-1.5 bg-background/80 pl-1.5 pr-2.5 backdrop-blur-sm'>
              <span className='flex size-4 items-center justify-center rounded-full bg-primary text-primary-foreground'><ImageIcon className='size-2.5' /></span>Biggest image on the page · 1472 × 1046
            </Badge>
            {dup && (
              <div className='pd-drop absolute inset-x-2 top-2 flex items-center gap-2 rounded-xl bg-background/90 px-2.5 py-2 text-xs font-medium backdrop-blur-sm'>
                <span className='flex size-5 flex-none items-center justify-center rounded-full bg-primary text-primary-foreground'><CopyIcon className='size-3' /></span>
                <span>Already saved on Nov 12, in <b className='font-semibold'>Dashboards I love</b></span>
              </div>
            )}
            {menu && (
              <div role='listbox' className='pd-pop-in absolute inset-0 z-[2] flex flex-col overflow-hidden rounded-2xl bg-popover/95 shadow-lg border border-foreground/10 backdrop-blur-xl'>
                <div className='pd-thin min-h-0 flex-1 overflow-y-auto p-1'>
                  <div className='flex items-center gap-1.5 px-2 py-1 text-xs text-muted-foreground'><span className='text-highlight'><Mark size={12} /></span>Suggested · looks like a dashboard</div>
                  {COLLS.slice(0, 1).concat(COLLS.slice(1)).map(([n], k) => (
                    <React.Fragment key={n}>
                      {k === 1 && <div className='px-2 py-1 text-xs text-muted-foreground'>Your collections</div>}
                      <button type='button' role='option' aria-selected={coll === n} onClick={() => { setColl(n); setMenu(false); }}
                        className={`flex h-9 w-full items-center gap-2.5 rounded-xl px-2 text-sm hover:bg-foreground/10 ${coll === n ? 'bg-foreground/10 font-medium' : ''}`}>
                        <span className='size-4 rounded-md' style={{ background: art(n) }} /><span className='flex-1 text-left'>{n}</span>{coll === n && <CheckIcon className='size-3.5' />}
                      </button>
                    </React.Fragment>
                  ))}
                </div>
                <div className='border-t border-border p-1'><Button variant='ghost' size='lg' className='w-full justify-start'><AddIcon data-icon='inline-start' />New collection…</Button></div>
              </div>
            )}
          </div>
          <div className='flex min-w-0 flex-col gap-0.5'>
            <span className='truncate font-heading text-sm font-semibold'>Fintech dashboard — dark mode</span>
            <span className='truncate text-xs text-muted-foreground'>inspo.gallery/board/dashboards/fintech-dark</span>
          </div>
          <div className='flex gap-2'>{collBtn}</div>
          {dup ? (
            <div className='flex gap-2'>
              <Button variant='outline' className='h-11 flex-1 rounded-full' onClick={() => setView('saved')}>View existing<ArrowUpRightIcon data-icon='inline-end' /></Button>
              <Button className='h-11 flex-1 rounded-full' onClick={() => setView('saved')}>Save again</Button>
            </div>
          ) : (
            <Button className='pd-press h-11 gap-2 rounded-full font-semibold' onClick={() => setView('saved')}>Save to Pandora<Kbd className='bg-primary-foreground/15 text-primary-foreground'>Enter</Kbd></Button>
          )}
          <Button variant='ghost' className='h-10 rounded-full text-muted-foreground'><CropAreaIcon data-icon='inline-start' />Snip part of the page<Kbd className='ml-auto'>Alt S</Kbd></Button>
        </div>
      )}

      {view === 'images' && (
        <div className='flex min-h-0 flex-1 flex-col gap-3 px-4 pb-4'>
          <div className='flex items-center text-xs text-muted-foreground'>
            <span className='flex-1'><b className='font-semibold text-foreground'>{sel.length}</b> of 14 selected · small icons hidden</span>
            <Button variant='ghost' size='xs' onClick={() => setSel(sel.length === 9 ? [] : [0, 1, 2, 3, 4, 5, 6, 7, 8])}>{sel.length === 9 ? 'Clear' : 'Select all'}</Button>
          </div>
          <div className='pd-thin grid min-h-0 flex-1 grid-cols-3 content-start gap-2 overflow-y-auto p-1'>
            {TILES.slice(0, 9).map(([bg], k) => {
              const on = sel.includes(k); const saved = k === 4;
              return (
                <button key={k} type='button' role='checkbox' aria-checked={on} onClick={() => setSel(on ? sel.filter((x) => x !== k) : [...sel, k])}
                  className={`relative aspect-square overflow-hidden rounded-xl outline-none transition-shadow ${on ? 'ring-2 ring-sidebar-primary ring-offset-2 ring-offset-popover' : 'ring-1 ring-foreground/10'}`} style={{ background: bg }}>
                  {saved && <Badge variant='secondary' className='absolute bottom-1.5 left-1.5 h-5 bg-background/85 px-1.5 text-[10px]'>Saved</Badge>}
                  <span className={`absolute right-1.5 top-1.5 flex size-5 items-center justify-center rounded-full ${on ? 'bg-primary text-primary-foreground' : 'bg-background/60 ring-1 ring-white/40'}`}>{on && <CheckIcon className='size-3' />}</span>
                </button>
              );
            })}
          </div>
          <div className='flex gap-2'>{collBtn}<Button className='h-10 rounded-full px-4 font-semibold' onClick={() => setView('saved')}>Save {sel.length}</Button></div>
        </div>
      )}

      {view === 'saved' && (
        <div role='status' className='flex flex-1 flex-col items-center justify-center gap-4 px-8 pb-8 text-center'>
          <span className='pd-badge flex size-16 items-center justify-center rounded-full bg-success text-success-foreground'>
            <svg className='pd-draw' width='30' height='30' viewBox='0 0 24 24' fill='none' stroke='currentColor' strokeWidth='3' strokeLinecap='round' strokeLinejoin='round' aria-hidden><path d='M5 12.5l4.5 4.5L19 7.5' /></svg>
          </span>
          <div className='flex flex-col gap-1'>
            <span className='font-heading text-lg font-semibold'>Saved to {coll}</span>
            <span className='text-sm text-muted-foreground'>Pandora is picking out its colours now.</span>
          </div>
          <div className='flex w-full flex-col gap-2'>
            <Button className='h-11 rounded-full'>View in Pandora<ArrowUpRightIcon data-icon='inline-end' /></Button>
            <Button variant='ghost' className='h-10 rounded-full' onClick={() => setView('page')}>Save something else</Button>
          </div>
        </div>
      )}

      {view === 'offline' && (
        <div className='flex flex-1 flex-col items-center justify-center gap-4 px-8 pb-8 text-center'>
          <span className='relative'>
            <span className='flex size-16 items-center justify-center rounded-3xl bg-muted'><HeatLogo size={36} /></span>
            <span className='absolute -bottom-1 -right-1 flex size-6 items-center justify-center rounded-full bg-destructive text-xs font-bold text-background ring-2 ring-popover'>!</span>
          </span>
          <div className='flex flex-col gap-1.5'>
            <span className='font-heading text-lg font-semibold'>Pandora isn't open</span>
            <span className='text-sm leading-5 text-muted-foreground'>The extension saves through the Pandora app on this PC, so your library stays in Documents\Pandora. Open it and try again.</span>
          </div>
          <div className='flex w-full flex-col gap-2'>
            <Button className='h-11 rounded-full'><PowerOnIcon data-icon='inline-start' />Open Pandora</Button>
            <Button variant='ghost' className='h-10 rounded-full'><RetryIcon data-icon='inline-start' />I've opened it, try again</Button>
          </div>
          <span className='text-xs text-muted-foreground'>Don't have Pandora yet? <a className='text-highlight underline-offset-2 hover:underline' href='#get'>Get the app</a></span>
        </div>
      )}

      {view === 'settings' && (
        <div className='pd-thin flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto px-2 pb-4'>
          {([['hover', 'Save button on images', 'Shows on images bigger than 200 px when you hover them.'], ['ask', 'Ask which collection', 'Off saves straight into the suggested one.'], ['toast', 'Show a note after saving', 'A small card in the corner of the page.']] as const).map(([k, t, b]) => (
            <label key={k} className='flex cursor-pointer items-start gap-3 rounded-2xl px-3 py-3 hover:bg-muted/60'>
              <span className='flex flex-1 flex-col gap-0.5'><span className='text-sm font-medium'>{t}</span><span className='text-xs leading-4 text-muted-foreground'>{b}</span></span>
              <Switch checked={toggles[k]} onCheckedChange={(v) => setToggles({ ...toggles, [k]: v })} />
            </label>
          ))}
          <Separator className='mx-3 my-2 w-auto' />
          <div className='flex flex-col gap-2 px-3'>
            <span className='text-xs text-muted-foreground'>Hide the Save button on</span>
            <div className='flex flex-wrap gap-1.5'>
              {['mail.google.com', 'figma.com'].map((d) => <Badge key={d} variant='secondary' className='h-7 gap-1 pl-2.5 pr-1.5 text-xs'>{d}<CloseIcon className='size-3 text-muted-foreground' /></Badge>)}
              <Badge variant='outline' className='h-7 border-dashed px-2.5 text-xs'><AddIcon className='size-3' />This site</Badge>
            </div>
          </div>
          <div className='mt-auto flex items-center gap-2 px-3 pt-4 text-xs text-muted-foreground'><span className='size-1.5 rounded-full bg-success' />Connected to Pandora 2.0 on this PC · 312 saves</div>
        </div>
      )}
    </div>
  );
}

// ---------------- a web page with the extension ----------------
type Mode = 'play' | 'hover' | 'menu' | 'popup' | 'snip' | 'toast';
function Page({ mode, view }: { mode: Mode; view: View }) {
  const hot = 6;
  // mode=play loops the save flow for the recording: hover → Save → Saved + toast
  const [phase, setPhase] = React.useState<'rest' | 'hover' | 'saving' | 'saved'>('rest');
  React.useEffect(() => {
    if (mode !== 'play') return;
    const steps: [typeof phase, number][] = [['rest', 700], ['hover', 1300], ['saving', 700], ['saved', 2600]];
    let k = 0; let t: number;
    const go = () => { setPhase(steps[k][0]); t = window.setTimeout(go, steps[k][1]); k = (k + 1) % steps.length; };
    go(); return () => window.clearTimeout(t);
  }, [mode]);
  const hovering = mode === 'hover' || mode === 'menu' || (mode === 'play' && (phase === 'hover' || phase === 'saving'));
  const toasting = mode === 'toast' || (mode === 'play' && phase === 'saved');
  const cols = [0, 1, 2, 3, 4].map((c) => TILES.map((t, k) => ({ t, k })).filter(({ k }) => k % 5 === c));
  return (
    <div className='relative h-[800px] w-[1280px] overflow-hidden rounded-xl bg-[#F2F2F2] font-sans text-[#171717]'>
      {/* generic browser chrome */}
      <div className='flex h-10 items-end gap-2 bg-[#DEE1E6] px-3'>
        <div className='flex gap-1.5 pb-3.5'><span className='size-3 rounded-full bg-[#FF5F57]' /><span className='size-3 rounded-full bg-[#FEBC2E]' /><span className='size-3 rounded-full bg-[#28C840]' /></div>
        <div className='ml-3 flex h-8 w-[240px] items-center gap-2 rounded-t-xl bg-white px-3 text-xs'><span className='size-3.5 rounded bg-[#171717]' />Dashboards · inspo.gallery<span className='ml-auto text-[#8C8C8C]'>×</span></div>
      </div>
      <div className='flex h-11 items-center gap-2 border-b border-[#E5E5E5] bg-white px-3'>
        <ChevronLeftIcon className='size-4 text-[#5C5C5C]' /><ChevronRightIcon className='size-4 text-[#C2C2C2]' /><RetryIcon className='size-4 text-[#5C5C5C]' />
        <div className='mx-2 flex h-8 flex-1 items-center gap-2 rounded-full bg-[#F1F3F4] px-3.5 text-[13px]'><PadlockIcon className='size-3.5 text-[#5C5C5C]' />inspo.gallery<span className='text-[#8C8C8C]'>/board/dashboards</span></div>
        <ExtensionsIcon className='size-[18px] text-[#5C5C5C]' />
        <span className={`flex size-8 items-center justify-center rounded-full ${mode === 'popup' ? 'bg-[#E8E0FF]' : ''}`}><HeatLogo size={18} /></span>
        <span className='flex size-7 items-center justify-center rounded-full bg-[#7735FF] text-xs font-semibold text-white'>H</span>
      </div>
      {/* fictional site */}
      <div className='h-[709px] overflow-hidden bg-white'>
        <div className='flex h-14 items-center gap-6 px-8 text-sm'>
          <span className='text-lg font-bold tracking-tight'>inspo<span className='text-[#7735FF]'>.</span></span>
          <span className='text-[#5C5C5C]'>Explore</span><span className='font-medium'>Boards</span>
          <span className='flex-1' /><span className='h-8 w-56 rounded-full bg-[#F2F2F2]' /><span className='size-8 rounded-full bg-[#E5E5E5]' />
        </div>
        <div className='px-8 pb-4'><div className='text-2xl font-semibold tracking-tight'>Dashboards</div><div className='text-sm text-[#8C8C8C]'>48 images · by Mira</div></div>
        <div className='flex gap-4 px-8'>
          {cols.map((col, c) => (
            <div key={c} className='flex flex-1 flex-col gap-4'>
              {col.map(({ t: [bg, h], k }) => {
                const active = hovering && k === hot;
                const saved = toasting && k === hot;
                return (
                  <div key={k} className='relative overflow-hidden rounded-2xl' style={{ background: bg, height: h }}>
                    {/* the Save button fades in over the image on hover */}
                    <AnimatePresence>
                      {active && (
                        <motion.div key='hover' className='absolute inset-0' initial={{ opacity: 0 }} animate={{ opacity: 1, transition: quick }} exit={{ opacity: 0, transition: quick }}>
                          <span className='absolute inset-0 bg-black/30' />
                          <motion.div className='dark absolute inset-x-2.5 top-2.5 flex items-center justify-between gap-2 text-foreground' initial={{ y: -6 }} animate={{ y: 0, transition: soft }}>
                            <Button variant='ghost' className='h-9 min-w-0 shrink rounded-full bg-background/80 px-3 backdrop-blur-md'><span className='truncate'>Dashboards I love</span><ChevronDownIcon className='size-3.5 opacity-70' /></Button>
                            <motion.span layout transition={spring}>
                              <Button className={`h-9 flex-none rounded-full px-3 font-semibold ${mode === 'play' && phase === 'saving' ? 'scale-95' : ''}`}>
                                {mode === 'play' && phase === 'saving' ? <span className='pd-heat-spinner size-4 rounded-full' /> : 'Save'}
                              </Button>
                            </motion.span>
                          </motion.div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                    <AnimatePresence>
                      {saved && (
                        <motion.span key='saved' className='dark absolute right-2.5 top-2.5' initial={{ opacity: 0, scale: 0.7 }} animate={{ opacity: 1, scale: 1, transition: spring }} exit={{ opacity: 0, scale: 0.9, transition: quick }}>
                          <Badge className='pd-heat h-7 gap-1 px-2.5 text-white'><HeatTick size={13} on />Saved</Badge>
                        </motion.span>
                      )}
                    </AnimatePresence>
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      </div>

      {mode === 'menu' && (
        <>
          <div className='absolute left-[640px] top-[190px] w-[250px] rounded-lg bg-white py-1.5 text-[13px] shadow-[0_8px_28px_rgba(0,0,0,.22)] ring-1 ring-black/10'>
            {['Open image in new tab', 'Save image as…', 'Copy image', 'Copy image address'].map((t) => <div key={t} className='px-4 py-1.5'>{t}</div>)}
            <div className='my-1 h-px bg-[#E5E5E5]' />
            <div className='flex items-center gap-2.5 bg-[#EEE9FF] px-4 py-1.5'><HeatLogo size={16} /><span className='flex-1'>Save image to Pandora</span><ChevronRightIcon className='size-3.5' /></div>
            <div className='flex items-center gap-2.5 px-4 py-1.5'><SnipIcon className='size-4 text-[#5C5C5C]' /><span className='flex-1'>Snip with Pandora</span><span className='text-[#8C8C8C]'>Alt+S</span></div>
            <div className='my-1 h-px bg-[#E5E5E5]' />
            <div className='px-4 py-1.5'>Inspect</div>
          </div>
          <div className='absolute left-[886px] top-[318px] w-[250px] rounded-lg bg-white py-1.5 text-[13px] shadow-[0_8px_28px_rgba(0,0,0,.22)] ring-1 ring-black/10'>
            {COLLS.map(([n], k) => <div key={n} className={`flex items-center gap-2.5 px-4 py-1.5 ${k === 0 ? 'bg-[#F2F2F2]' : ''}`}><span className='size-3.5 rounded' style={{ background: art(n) }} /><span className='flex-1'>{n}</span>{k === 0 && <span className='text-[11px] text-[#7735FF]'>Suggested</span>}</div>)}
            <div className='my-1 h-px bg-[#E5E5E5]' />
            <div className='px-4 py-1.5'>Choose collection…</div>
          </div>
        </>
      )}

      {mode === 'snip' && (
        <div className='absolute inset-x-0 bottom-0 top-[84px] overflow-hidden'>
          {/* the area draws out from where you started dragging, with a marching outline */}
          <motion.div className='absolute left-[300px] top-[150px] rounded-sm shadow-[0_0_0_9999px_rgba(0,0,0,0.5)]'
            initial={{ width: 0, height: 0 }} animate={{ width: 612, height: 388 }} transition={{ duration: 0.9, ease: [0.3, 0, 0.2, 1], delay: 0.3 }}>
            <svg aria-hidden className='absolute inset-0 size-full overflow-visible'>
              <rect x='0' y='0' width='100%' height='100%' fill='none' stroke='#fff' strokeWidth='2' strokeDasharray='8 6' className='pd-march' />
              <rect x='0' y='0' width='100%' height='100%' fill='none' stroke='#7735FF' strokeWidth='2' strokeDasharray='8 6' strokeDashoffset='7' className='pd-march' opacity='.6' />
            </svg>
            {['-left-1.5 -top-1.5', '-right-1.5 -top-1.5', '-left-1.5 -bottom-1.5', '-right-1.5 -bottom-1.5'].map((p) => <span key={p} className={`absolute size-3 rounded-full bg-white ring-2 ring-[#7735FF] ${p}`} />)}
            <Badge className='dark absolute -top-8 left-0 h-6 bg-background/90 text-foreground'>612 × 388</Badge>
          </motion.div>
          <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0, transition: { ...soft, delay: 1.1 } }} style={{ x: '-50%' }} className='dark absolute bottom-8 left-1/2 flex items-center gap-2.5 rounded-full bg-popover/95 py-1.5 pl-4 pr-1.5 text-popover-foreground shadow-2xl border border-foreground/10 backdrop-blur-xl'>
            <CropAreaIcon className='size-4 text-muted-foreground' />
            <span className='text-sm text-muted-foreground'>Drag to adjust · <Kbd>Esc</Kbd> to cancel</span>
            <Separator orientation='vertical' className='mx-1 h-5' />
            <Button variant='outline' size='lg' className='rounded-full pl-1.5'><span className='size-6 rounded-full' style={{ background: art('Dashboards I love') }} />Dashboards I love<ChevronDownIcon className='size-3.5 text-muted-foreground' /></Button>
            <Button size='lg' className='gap-2 rounded-full font-semibold'>Save<Kbd className='bg-primary-foreground/15 text-primary-foreground'>Enter</Kbd></Button>
            <Button variant='ghost' size='icon-lg' className='rounded-full' aria-label='Cancel snip'><CloseIcon /></Button>
          </motion.div>
        </div>
      )}

      {mode === 'popup' && <div className='dark absolute right-[52px] top-[90px] shadow-2xl'><Popup initial={view} /></div>}

      <AnimatePresence>
      {toasting && (
        <motion.div key='toast' role='status' initial={{ opacity: 0, x: 48, scale: 0.96 }} animate={{ opacity: 1, x: 0, scale: 1, transition: spring }} exit={{ opacity: 0, x: 32, transition: quick }}
          className='dark absolute bottom-6 right-6 flex w-[400px] items-center gap-3 rounded-2xl bg-popover/95 p-2.5 pr-3 text-popover-foreground shadow-2xl border border-foreground/10 backdrop-blur-xl'>
          <span className='relative size-12 flex-none'>
            <span className='block size-12 overflow-hidden rounded-xl border border-foreground/10' style={{ background: DASH }} />
            <span className='pd-badge pd-heat absolute -bottom-0.5 -right-0.5 flex size-4 items-center justify-center rounded-full ring-2 ring-popover'><HeatTick size={10} on /></span>
          </span>
          <span className='flex min-w-0 flex-1 flex-col'>
            <span className='truncate text-sm font-semibold'>Saved to Dashboards I love</span>
            <span className='truncate text-xs text-muted-foreground'>With a link back to inspo.gallery</span>
          </span>
          <Button variant='ghost' size='sm' className='rounded-full'>Change</Button>
          <Button variant='ghost' size='icon-sm' className='rounded-full text-muted-foreground hover:text-foreground' aria-label='Undo, take it out' title='Undo'><UndoIcon /></Button>
          <Button variant='secondary' size='icon-sm' className='rounded-full' aria-label='View'><ArrowUpRightIcon /></Button>
        </motion.div>
      )}
      </AnimatePresence>
    </div>
  );
}

function App() {
  const screen = q.get('screen') || 'popup';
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
  if (screen === 'tray') return <Tray />;
  if (screen === 'page') return <Page mode={(q.get('mode') as Mode) || 'hover'} view={(q.get('view') as View) || 'page'} />;
  return <Popup initial={(q.get('view') as View) || 'page'} />;
}
document.body.style.background = 'transparent';
createRoot(document.getElementById('root')!).render(<App />);

