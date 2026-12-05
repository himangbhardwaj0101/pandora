// First-run setup (design preview, not wired into the app yet).
// The P is drawn like a blueprint (Himang's Grid Shaper export), plays once,
// and the solid P turns into the live heat logo. Then three quick choices:
// where the box lives, the look, and the shortcut. Ends on "Your box is ready",
// which hands over to the existing empty gallery and the first-save tour.
// Open with ?step=intro|welcome|library|found|theme|shortcut|ready  (&play=1 autoplays)
import { getTheme, applyTheme, THEMES, type ThemeName } from './theme';
import * as React from 'react';
import { createRoot } from 'react-dom/client';
import { AnimatePresence, motion } from 'motion/react';
import { Button } from '@/components/ui/button';
import { Kbd } from '@/components/ui/kbd';
import { Switch } from '@/components/ui/switch';
import { ChromaticButton } from './components/chromatic-button';
import { HeatLogo } from './HeatLogo';
import { HeatTick } from './HeatIcons';
import { CheckIcon, FolderIcon } from './icons';
import { soft, base, quick, ease } from './motion';
import construct from './assets/p-construct.svg?raw';
import './styles.css';

const q = new URLSearchParams(location.search);
type Step = 'intro' | 'welcome' | 'library' | 'theme' | 'shortcut' | 'ready';
const ORDER: Step[] = ['library', 'theme', 'shortcut'];

// The construction runs 3692 ms in the export; the P is solid ink at 81.04 %.
const SOLID_AT = 2992;

// Dark-mode colours for the blueprint: ink in the foreground colour, guides in
// a quiet grey, handle dots punched out of the background. The viewBox is cut
// to the same square HeatLogo draws in, so the solid P sits exactly on the heat P.
const blueprint = construct
  .replace(/viewBox="[^"]*"/, 'viewBox="166.67 166.67 466.66 466.66"')
  .replace(/width="800" height="1000"/, 'width="100%" height="100%"')
  .replace(/<rect x="77.42"[^>]*\/>/, '')
  .replace(/#151413/g, 'currentColor')
  .replace(/#B9B4AD/g, '#5b6369')
  .replace(/#FFFFFF/g, '#0b0d0f')
  // drawn smaller than the export, so the hairlines get a little heavier to stay crisp
  .replace(/stroke-width="([\d.]+)"/g, (_, w) => `stroke-width="${(+w * 1.5).toFixed(2)}"`);

function Blueprint({ onSolid }: { onSolid: () => void }) {
  const ref = React.useRef<HTMLDivElement>(null);
  React.useEffect(() => {
    const host = ref.current; if (!host) return;
    const anims = () => host.getAnimations({ subtree: true });
    anims().forEach((a) => { a.currentTime = 0; a.play(); });
    const t = window.setTimeout(() => { anims().forEach((a) => { a.pause(); a.currentTime = SOLID_AT; }); onSolid(); }, SOLID_AT);
    return () => window.clearTimeout(t);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return <div ref={ref} aria-hidden className='absolute inset-0 text-foreground [&_svg]:block' dangerouslySetInnerHTML={{ __html: blueprint }} />;
}

// The one logo that lives through the whole setup. It never unmounts: it only
// moves and resizes, so it reads as the same object from the blueprint to the end.
const HERO = 320;
function Hero({ step, solid }: { step: Step; solid: boolean }) {
  const pos = {
    intro: { scale: 1, y: 0 },
    welcome: { scale: 128 / HERO, y: -130 },
    library: { scale: 56 / HERO, y: -290 },
    theme: { scale: 56 / HERO, y: -290 },
    shortcut: { scale: 56 / HERO, y: -290 },
    ready: { scale: 128 / HERO, y: -130 },
  }[step];
  const heat = step !== 'intro' || solid;
  return (
    <motion.div className='pointer-events-none absolute left-1/2 top-1/2 z-10' style={{ width: HERO, height: HERO, marginLeft: -HERO / 2, marginTop: -HERO / 2 }}
      initial={false} animate={pos} transition={{ type: 'spring', bounce: 0.12, visualDuration: 0.7 }}>
      {/* a soft heat bloom the moment the ink catches */}
      <motion.span className='pd-heat-field absolute -inset-16 rounded-full' initial={{ opacity: 0 }}
        animate={{ opacity: step === 'intro' ? (solid ? 1 : 0) : step === 'welcome' || step === 'ready' ? 0.7 : 0 }} transition={{ duration: 0.9, ease }} />
      {step === 'intro' && !q.has('still-heat') && (
        <motion.div className='absolute inset-0' animate={{ opacity: solid ? 0 : 1 }} transition={{ duration: 0.55, ease, delay: 0.05 }}>
          <Blueprint onSolid={() => {}} />
        </motion.div>
      )}
      <motion.div className='absolute inset-0' initial={{ opacity: heat ? 1 : 0, scale: heat ? 1 : 0.985 }} animate={{ opacity: heat ? 1 : 0, scale: heat ? 1 : 0.985 }} transition={{ duration: 0.6, ease }}>
        <HeatLogo size={HERO} />
      </motion.div>
    </motion.div>
  );
}

const rise = (d: number) => ({ initial: { opacity: 0, y: 14, filter: 'blur(6px)' }, animate: { opacity: 1, y: 0, filter: 'blur(0px)', transition: { ...soft, delay: d } } });

function Welcome({ onStart, onSkip }: { onStart: () => void; onSkip: () => void }) {
  return (
    <div className='flex flex-col items-center gap-3 pt-[412px] text-center'>
      <motion.h1 {...rise(0.15)} className='m-0 font-heading text-4xl font-semibold tracking-tight'>Welcome to Pandora</motion.h1>
      <motion.p {...rise(0.24)} className='m-0 max-w-[440px] text-[15px] leading-6 text-muted-foreground'>A private box for everything that catches your eye. Three quick choices and it's ready.</motion.p>
      <div className='mt-6 flex flex-col items-center gap-3'>
        <ChromaticButton onClick={onStart}
          color='#3c26ff' colorMode='fixed' speed={3} paused={false} phase={0} feather={100} projectionScale={131.3}
          intensity={2} grain={0.185} seed={7} borderRadius={50} hoverEffect='none'
          entrance='blur-up' entranceSpeed={0.45} entranceBlur={10} entranceDistance={20} entranceScale={0.65}>
          Get started
        </ChromaticButton>
        <motion.div {...rise(0.5)}><Button variant='ghost' className='rounded-full text-muted-foreground' onClick={onSkip}>Skip, use the defaults</Button></motion.div>
      </div>
    </div>
  );
}

function StepHead({ n, title, body }: { n: number; title: string; body: React.ReactNode }) {
  return (
    <div className='flex flex-col items-center gap-2 text-center'>
      <span className='text-xs font-semibold uppercase tracking-wider text-muted-foreground'>Step {n} of 3</span>
      <h2 className='m-0 font-heading text-3xl font-semibold tracking-tight'>{title}</h2>
      <p className='m-0 max-w-[460px] text-sm leading-[22px] text-muted-foreground'>{body}</p>
    </div>
  );
}

const tile = (icon: React.ReactNode) => <span className='flex size-10 flex-none items-center justify-center rounded-xl bg-muted'>{icon}</span>;

function Library({ found, choice, setChoice }: { found: boolean; choice: 'use' | 'fresh'; setChoice: (c: 'use' | 'fresh') => void }) {
  if (found) {
    const opt = (id: 'use' | 'fresh', title: string, body: React.ReactNode, extra?: React.ReactNode) => (
      <button type='button' role='radio' aria-checked={choice === id} onClick={() => setChoice(id)}
        className={`flex w-full items-start gap-3 rounded-3xl p-4 text-left outline-none transition-[box-shadow,background-color] duration-200 focus-visible:ring-2 focus-visible:ring-ring ${choice === id ? 'bg-accent ring-2 ring-foreground/70' : 'bg-card ring-1 ring-foreground/10 hover:bg-accent/60'}`}>
        <span className={`mt-0.5 flex size-5 flex-none items-center justify-center rounded-full ring-1 ${choice === id ? 'bg-foreground text-background ring-foreground' : 'ring-foreground/30'}`}>{choice === id && <CheckIcon className='size-3.5' />}</span>
        <span className='flex min-w-0 flex-1 flex-col gap-1'>
          <span className='text-sm font-semibold'>{title}</span>
          <span className='text-sm leading-5 text-muted-foreground'>{body}</span>
          {extra}
        </span>
      </button>
    );
    return (
      <div className='flex w-full flex-col gap-5'>
        <StepHead n={1} title='Welcome back' body='There’s already a box in Documents\Pandora. Pick it up where you left off, or start fresh.' />
        <div role='radiogroup' aria-label='Library' className='flex flex-col gap-3'>
          {opt('use', 'Use this box', <>30 saves in 4 collections, last one on 17 Nov.</>,
            <span className='mt-2 flex gap-1.5'>{['#7735FF', '#1C2433', '#F2E14C', '#1FC16B', '#EEE9FF'].map((c) => <span key={c} className='size-9 rounded-lg ring-1 ring-foreground/10' style={{ background: c }} />)}</span>)}
          {opt('fresh', 'Start a fresh box', 'A new, empty library next to it. The old one isn’t touched.')}
        </div>
      </div>
    );
  }
  return (
    <div className='flex w-full flex-col gap-5'>
      <StepHead n={1} title='Where should your box live?' body='Every save is kept as plain files in one folder on this PC. Nothing is uploaded anywhere.' />
      <div className='flex flex-col gap-3 rounded-3xl bg-card p-5 ring-1 ring-foreground/10'>
        <div className='flex items-center gap-3'>
          {tile(<FolderIcon className='size-5' />)}
          <div className='flex min-w-0 flex-1 flex-col gap-0.5'>
            <span className='flex items-center gap-2 text-sm font-semibold'>Documents\Pandora<span className='rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground'>Suggested</span></span>
            <span className='truncate font-mono text-xs text-muted-foreground'>C:\Users\you\Documents\Pandora</span>
          </div>
          <Button variant='secondary' className='rounded-full'>Change…</Button>
        </div>
      </div>
      <p className='m-0 text-center text-sm leading-[22px] text-muted-foreground'>Tip: pick a folder in OneDrive or Dropbox and your box is backed up for free.</p>
    </div>
  );
}

function Theme({ theme, setTheme }: { theme: ThemeName; setTheme: (t: ThemeName) => void }) {
  return (
    <div className='flex w-full flex-col gap-5'>
      <StepHead n={2} title='Pick a look' body='The P, the greys and the buttons change together. You can switch any time in Settings.' />
      <div role='radiogroup' aria-label='Theme' className='grid grid-cols-2 gap-3'>
        {THEMES.map((t) => (
          <button key={t.id} type='button' role='radio' aria-checked={theme === t.id} onClick={() => setTheme(t.id)}
            className={`flex flex-col gap-2 rounded-2xl p-3 text-left outline-none transition-[box-shadow,background-color] duration-200 focus-visible:ring-2 focus-visible:ring-ring ${theme === t.id ? 'bg-accent ring-2 ring-foreground/70' : 'ring-1 ring-foreground/10 hover:bg-accent/60'}`}>
            <span className='flex h-16 overflow-hidden rounded-xl ring-1 ring-foreground/10' style={{ background: t.swatch[0] }}>
              <span className='w-1/3' style={{ background: t.swatch[1] }} />
              <span className='flex flex-1 items-end justify-end p-2'><span className='h-4 w-10 rounded-full' style={{ background: t.swatch[2] }} /></span>
            </span>
            <span className='flex items-center gap-2'>
              <span className='text-sm font-semibold'>{t.name}</span>
              {theme === t.id && <CheckIcon className='size-4 text-foreground' />}
            </span>
            <span className='text-xs leading-4 text-muted-foreground'>{t.note}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

function Shortcut({ tried, login, setLogin, top, setTop }: { tried: boolean; login: boolean; setLogin: (v: boolean) => void; top: boolean; setTop: (v: boolean) => void }) {
  const row = 'flex items-center gap-4 py-3';
  const label = (t: string, d: string, id: string) => (
    <label htmlFor={id} className='flex min-w-0 flex-1 flex-col gap-1'>
      <span className='text-sm font-medium leading-5'>{t}</span>
      <span className='text-sm leading-5 text-muted-foreground'>{d}</span>
    </label>
  );
  return (
    <div className='flex w-full flex-col gap-5'>
      <StepHead n={3} title='Open it from anywhere' body='Snip or copy something, press the shortcut in any app, paste. That’s a save.' />
      <div className='flex items-center gap-5 rounded-3xl bg-card p-5 ring-1 ring-foreground/10'>
        {/* a tiny screen: the P pops up in its corner when the shortcut is pressed */}
        <span className='relative h-[92px] w-[148px] flex-none overflow-hidden rounded-xl bg-background ring-1 ring-foreground/10'>
          <span className='absolute inset-x-3 top-3 h-2 w-16 rounded-full bg-muted' />
          <span className='absolute inset-x-3 top-7 h-2 w-24 rounded-full bg-muted/70' />
          <AnimatePresence>
            {tried && (
              <motion.span key='w' className='absolute bottom-2.5 right-2.5 flex items-center gap-1.5 rounded-full bg-card py-1 pl-1 pr-2.5 ring-1 ring-foreground/15'
                initial={{ opacity: 0, scale: 0.6, y: 10 }} animate={{ opacity: 1, scale: 1, y: 0 }} transition={{ type: 'spring', bounce: 0.3, visualDuration: 0.4 }}>
                <HeatLogo size={18} /><span className='text-[10px] font-medium'>Paste</span>
              </motion.span>
            )}
          </AnimatePresence>
        </span>
        <div className='flex min-w-0 flex-1 flex-col gap-2'>
          <span className='flex items-center gap-1.5'>
            {['Ctrl', 'Shift', 'P'].map((k) => <Kbd key={k} className='h-8 min-w-8 rounded-xl px-2.5 text-sm text-foreground'>{k}</Kbd>)}
            <Button variant='ghost' size='sm' className='ml-1 rounded-full text-muted-foreground'>Change</Button>
          </span>
          <AnimatePresence mode='wait' initial={false}>
            {tried ? (
              <motion.span key='ok' className='flex items-center gap-2 text-sm' initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0, transition: base }} exit={{ opacity: 0, transition: quick }}>
                <HeatTick size={20} />That's it. The widget opens in the corner of your screen.
              </motion.span>
            ) : (
              <motion.span key='try' className='pd-pulse text-sm text-muted-foreground' exit={{ opacity: 0, transition: quick }}>Try it now: press the keys.</motion.span>
            )}
          </AnimatePresence>
        </div>
      </div>
      <div className='flex flex-col px-1'>
        <div className={row}>{label('Start with Windows', 'Pandora waits quietly in the tray when you sign in.', 'su-login')}<Switch id='su-login' checked={login} onCheckedChange={setLogin} /></div>
        <div className={row}>{label('Keep the P on top', 'The P stays above other windows, ready for a drop.', 'su-top')}<Switch id='su-top' checked={top} onCheckedChange={setTop} /></div>
      </div>
    </div>
  );
}

function Ready({ onOpen }: { onOpen: () => void }) {
  return (
    <div className='flex flex-col items-center gap-3 pt-[412px] text-center'>
      <motion.h1 {...rise(0.15)} className='m-0 font-heading text-4xl font-semibold tracking-tight'>Your box is ready</motion.h1>
      <motion.p {...rise(0.24)} className='m-0 max-w-[460px] text-[15px] leading-6 text-muted-foreground'>Save the first thing that catches your eye. We'll show you around once it lands.</motion.p>
      <div className='mt-6'>
        <ChromaticButton onClick={onOpen}
          color='#3c26ff' colorMode='fixed' speed={3} paused={false} phase={0} feather={100} projectionScale={131.3}
          intensity={2} grain={0.185} seed={7} borderRadius={50} hoverEffect='none'
          entrance='blur-up' entranceSpeed={0.45} entranceBlur={10} entranceDistance={20} entranceScale={0.65}>
          Open the box
        </ChromaticButton>
      </div>
    </div>
  );
}

function Dots({ at }: { at: number }) {
  return (
    <span className='flex items-center gap-1.5' aria-hidden>
      {[0, 1, 2].map((i) => <motion.span key={i} className={`h-1.5 rounded-full ${i === at ? 'bg-foreground' : i < at ? 'bg-foreground/50' : 'bg-foreground/15'}`} animate={{ width: i === at ? 20 : 6 }} transition={soft} />)}
    </span>
  );
}

// Same thin Windows glyphs as the real window bar; the left part stays empty
// until setup is done, when the logo lands there.
function Bar() {
  const G = ({ d }: { d: React.ReactNode }) => <svg width='10' height='10' viewBox='0 0 10 10' fill='none' stroke='currentColor' strokeWidth='1' aria-hidden>{d}</svg>;
  const c = 'flex h-full w-[46px] items-center justify-center text-muted-foreground';
  return (
    <header className='fixed inset-x-0 top-0 z-[70] flex h-11 justify-end'>
      <span className={c}><G d={<path d='M0 5.5h10' />} /></span>
      <span className={c}><G d={<rect x='0.5' y='0.5' width='9' height='9' rx='1.5' />} /></span>
      <span className={c}><G d={<path d='M.5.5l9 9M9.5.5l-9 9' />} /></span>
    </header>
  );
}

function App() {
  const start = (q.get('step') || 'intro').replace('found', 'library') as Step;
  const [step, setStep] = React.useState<Step>(start);
  const [solid, setSolid] = React.useState(start !== 'intro');
  const [dir, setDir] = React.useState(1);
  const [theme, setTheme0] = React.useState<ThemeName>(getTheme());
  const [choice, setChoice] = React.useState<'use' | 'fresh'>('use');
  const [tried, setTried] = React.useState(q.has('tried'));
  const [login, setLogin] = React.useState(true);
  const [top, setTop] = React.useState(true);
  const found = q.get('step') === 'found' || q.has('found');
  const setTheme = (t: ThemeName) => { setTheme0(t); applyTheme(t); };
  const go = (s: Step) => { setDir(ORDER.indexOf(s) >= ORDER.indexOf(step) ? 1 : -1); setStep(s); };

  // The intro: blueprint (3 s), ink turns to heat, then the logo lifts and welcome rises.
  React.useEffect(() => {
    if (step !== 'intro') return;
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const a = window.setTimeout(() => setSolid(true), calm ? 0 : SOLID_AT);
    const b = window.setTimeout(() => setStep('welcome'), calm ? 300 : SOLID_AT + 1300);
    // a click or any key skips straight to Welcome
    const skip = () => { window.clearTimeout(a); window.clearTimeout(b); setSolid(true); setStep('welcome'); };
    const off = () => { window.removeEventListener('pointerdown', skip); window.removeEventListener('keydown', skip); };
    if (!q.has('play')) { window.addEventListener('pointerdown', skip, { once: true }); window.addEventListener('keydown', skip, { once: true }); }
    return () => { window.clearTimeout(a); window.clearTimeout(b); off(); };
  }, [step === 'intro']); // eslint-disable-line react-hooks/exhaustive-deps

  // The shortcut step listens for the real keys.
  React.useEffect(() => {
    if (step !== 'shortcut') return;
    const on = (e: KeyboardEvent) => { if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === 'p') { e.preventDefault(); setTried(true); } };
    window.addEventListener('keydown', on);
    return () => window.removeEventListener('keydown', on);
  }, [step]);

  // Autoplay for the recordings.
  React.useEffect(() => {
    if (!q.has('play')) return;
    const at: [number, () => void][] = [];
    let t = SOLID_AT + 1300 + 2600;
    const add = (wait: number, f: () => void) => { t += wait; at.push([t, f]); };
    add(0, () => go('library'));
    add(2600, () => setStep('theme'));
    add(1500, () => setTheme('magma'));
    add(1300, () => setTheme('jade'));
    add(1300, () => setTheme('pink'));
    add(1300, () => setTheme('default'));
    add(1600, () => setStep('shortcut'));
    add(1800, () => setTried(true));
    add(2400, () => setStep('ready'));
    const ids = at.map(([ms, f]) => window.setTimeout(f, ms));
    return () => ids.forEach((i) => window.clearTimeout(i));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const idx = ORDER.indexOf(step);
  const inSteps = idx >= 0;
  return (
    <div className='relative h-screen overflow-hidden bg-background text-foreground'>
      <Bar />
      <Hero step={step} solid={solid} />
      <AnimatePresence mode='wait' custom={dir}>
        {step === 'welcome' && <motion.div key='w' className='absolute inset-0 flex justify-center' exit={{ opacity: 0, filter: 'blur(6px)', transition: base }}><Welcome onStart={() => go('library')} onSkip={() => setStep('ready')} /></motion.div>}
        {step === 'ready' && <motion.div key='r' className='absolute inset-0 flex justify-center' initial={{ opacity: 1 }} animate={{ opacity: 1 }}><Ready onOpen={() => {}} /></motion.div>}
        {inSteps && (
          <motion.div key={step} custom={dir} className='absolute inset-x-0 top-[226px] mx-auto flex w-[560px] justify-center'
            initial={{ opacity: 0, x: dir * 48 }} animate={{ opacity: 1, x: 0, transition: { ...soft, delay: 0.08 } }} exit={{ opacity: 0, x: dir * -48, transition: quick }}>
            {step === 'library' && <Library found={found} choice={choice} setChoice={setChoice} />}
            {step === 'theme' && <Theme theme={theme} setTheme={setTheme} />}
            {step === 'shortcut' && <Shortcut tried={tried} login={login} setLogin={setLogin} top={top} setTop={setTop} />}
          </motion.div>
        )}
      </AnimatePresence>
      <AnimatePresence>
        {inSteps && (
          <motion.footer key='f' className='absolute inset-x-0 bottom-0 mx-auto flex w-[560px] items-center justify-between pb-12'
            initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0, transition: soft }} exit={{ opacity: 0, transition: quick }}>
            <Button variant='ghost' className='rounded-full text-muted-foreground' onClick={() => (idx === 0 ? setStep('welcome') : go(ORDER[idx - 1]))}>Back</Button>
            <Dots at={idx} />
            <Button className='h-10 rounded-full px-5' onClick={() => (idx === 2 ? setStep('ready') : go(ORDER[idx + 1]))}>{idx === 2 ? 'Finish' : 'Continue'}</Button>
          </motion.footer>
        )}
      </AnimatePresence>
    </div>
  );
}

createRoot(document.getElementById('root')!).render(<App />);
