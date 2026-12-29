// First-run setup: shown once, the first time Pandora opens (existing users skip it).
// Himang's Grid Shaper blueprint P draws itself once, and the solid P turns into the
// live heat logo in the same spot. Then four quick choices (where the box lives,
// the look, the shortcut + Pyxis options, the keys that save what you copied) and "Your box is ready", which hands over
// to the empty gallery and the first-save tour.
// The design preview (startup.html) renders the same component with a pretend backend.
import * as React from 'react';
import { MAC, os } from './os';
import { caps, pressed } from './keymap';
import { AnimatePresence, motion } from 'motion/react';
import { Button } from '@/components/ui/button';
import { Kbd } from '@/components/ui/kbd';
import { Switch } from '@/components/ui/switch';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { getTheme, applyTheme, applyMode, useMode, THEMES, type Mode, type ThemeName } from './theme';
import { MetalButton } from './components/metal-button';
import { HeatLogo } from './HeatLogo';
import { HeatTick } from './HeatIcons';
import { FolderIcon, MoonIcon, SunIcon } from './icons';
import { soft, base, quick, ease } from './motion';
import construct from './assets/p-construct.svg?raw';
import { playHeatText, heatTextCan } from './heatText';
import { palettesNow } from './logoPalette';
import { LearnChevron } from './kit';
import { HelperCards } from './HelperClip';
import type { Helper, ProjectSpec } from './api';
import { TemplatesDialog, TemplatesStep } from './Templates';
import type { Template } from './templateList';

// What setup needs from the app. The real app passes window.pandora through
// realBackend(); the design preview passes a pretend one.
export type SetupBox = { count: number; collections: number; last: string | null; covers: string[] };
export type SetupBackend = {
  libraryPath(): Promise<string>;
  existing(): Promise<SetupBox | null>;             // a library that already has saves
  changeFolder(): Promise<string | null>;           // pick another folder; returns its path
  freshBox(): Promise<string>;                      // a new, empty library next to the old one
  shortcut(): Promise<string>;                      // the chosen helper's own keys, e.g. "Ctrl+Shift+P"
  helper?(): Promise<Helper>;                       // Bubble, Shelf or nothing
  setHelper?(h: Helper): Promise<void>;
  setShortcut(acc: string): Promise<void>;          // throws with a message when taken
  setSaveShortcut(acc: string): Promise<void>;      // the keys that save what you copied, '' for none; throws when taken
  onShortcutPressed(fn: (which: 'show' | 'save') => void): () => void; // a real global shortcut fired
  /** Makes a project out of a template; `names`: the projects there already. */
  addProject(spec: ProjectSpec): Promise<void>;
  projects(): Promise<string[]>;
  finish(o: { showP: boolean; onTop: boolean; login: boolean; skipped?: boolean }): Promise<void>;
  win(a: 'min' | 'toggle-max' | 'close'): void;
};

export type Step = 'intro' | 'welcome' | 'library' | 'theme' | 'helper' | 'shortcut' | 'paste' | 'templates' | 'ready';
const ORDER: Step[] = ['library', 'theme', 'helper', 'shortcut', 'paste', 'templates'];
const LAST = ORDER.length - 1;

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
  .replace(/#B9B4AD/g, 'var(--pd-guide)')
  .replace(/#FFFFFF/g, 'var(--background)')
  // drawn smaller than the export, so the hairlines get a little heavier to stay crisp
  .replace(/stroke-width="([\d.]+)"/g, (_: string, w: string) => `stroke-width="${(+w * 1.5).toFixed(2)}"`);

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
// Where the logo sits, from the top of the window. Designed at 880 px tall
// (big P 130 px above the middle, small P 150 px from the top); short windows
// (a laptop at 150% scaling is 720 px, the smallest window 540 px) pull both up
// so the words and buttons below always fit.
const STEP_P = (h: number) => Math.max(72, Math.min(150, h / 2 - 290));
const BIG_P = (h: number) => Math.max(120, h / 2 - 130);
const WORDS_BELOW_P = 102;
const FOOT = (h: number) => 40 + Math.max(20, Math.min(48, (h - 540) * 0.16 + 20)); // footer: button row + space under it // from the big P's middle to the heading
function useWinHeight() {
  const [h, setH] = React.useState(() => window.innerHeight);
  React.useEffect(() => { const on = () => setH(window.innerHeight); window.addEventListener('resize', on); return () => window.removeEventListener('resize', on); }, []);
  return h;
}
function Hero({ step, solid, still }: { step: Step; solid: boolean; still?: boolean }) {
  const h = useWinHeight();
  const pos = {
    intro: { scale: Math.min(1, (h - 120) / HERO), y: 0 },
    welcome: { scale: 128 / HERO, y: BIG_P(h) - h / 2 },
    library: { scale: 56 / HERO, y: STEP_P(h) - h / 2 },
    theme: { scale: 56 / HERO, y: STEP_P(h) - h / 2 },
    helper: { scale: 56 / HERO, y: STEP_P(h) - h / 2 },
    shortcut: { scale: 56 / HERO, y: STEP_P(h) - h / 2 },
    paste: { scale: 56 / HERO, y: STEP_P(h) - h / 2 },
    templates: { scale: 40 / HERO, y: 58 - h / 2 },
    ready: { scale: 128 / HERO, y: BIG_P(h) - h / 2 },
  }[step];
  const heat = step !== 'intro' || solid;
  return (
    <motion.div className='pointer-events-none absolute left-1/2 top-1/2 z-10' style={{ width: HERO, height: HERO, marginLeft: -HERO / 2, marginTop: -HERO / 2 }}
      initial={false} animate={pos} transition={{ type: 'spring', bounce: 0.12, visualDuration: 0.7 }}>
      {step === 'intro' && !still && (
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

const rise = (d: number) => ({ initial: { opacity: 0, y: 14 }, animate: { opacity: 1, y: 0, transition: { ...soft, delay: d } } });

// The key-moment button: liquid metal in the theme's own shade (same as the empty gallery's "Get started").
function Metal({ onClick, children }: { onClick: () => void; children: React.ReactNode }) {
  return <MetalButton onClick={onClick}>{children}</MetalButton>;
}

// "Welcome to Pandora" forms out of heat, in the theme's logo colours, the first
// time Welcome shows (not again on Back). Without WebGL2, or with reduced
// motion, it rises in like the rest.
let welcomeHeated = false;
function WelcomeTitle() {
  const ref = React.useRef<HTMLHeadingElement>(null);
  const [heat] = React.useState(() => !welcomeHeated && heatTextCan());
  React.useLayoutEffect(() => {
    if (!heat || !ref.current) return;
    welcomeHeated = true;
    const pal = palettesNow()[getTheme()] || palettesNow().default;
    return playHeatText(ref.current, { ramp: pal.colors, delay: 150, duration: 1700 });
  }, [heat]);
  const cls = 'm-0 max-w-full text-balance font-heading text-4xl font-semibold tracking-tight';
  return heat ? <h1 ref={ref} className={cls}>Welcome to Pandora</h1> : <motion.h1 {...rise(0.15)} className={cls}>Welcome to Pandora</motion.h1>;
}

function Welcome({ onStart, onSkip }: { onStart: () => void; onSkip: () => void }) {
  const h = useWinHeight();
  return (
    <div className='flex max-w-[calc(100%-48px)] flex-col items-center gap-3 text-center' style={{ paddingTop: BIG_P(h) + WORDS_BELOW_P }}>
      <WelcomeTitle />
      <motion.p {...rise(0.24)} className='m-0 text-balance text-[15px] leading-6 text-muted-foreground'>A private box for everything that catches your eye.</motion.p>
      <div className='mt-6 flex flex-col items-center gap-3'>
        <Metal onClick={onStart}>Get started</Metal>
        <motion.div {...rise(0.5)}><Button variant='ghost' className='rounded-full text-muted-foreground' onClick={onSkip}>Skip, use the defaults</Button></motion.div>
      </div>
    </div>
  );
}

function StepHead({ n, title, body }: { n: number; title: string; body?: React.ReactNode }) {
  return (
    <div className='flex flex-col items-center gap-2 text-center'>
      <span className='text-[13px] font-medium text-muted-foreground'>Step {n} of {ORDER.length}</span>
      <h2 className='m-0 max-w-full text-balance font-heading text-3xl font-semibold tracking-tight'>{title}</h2>
      {body && <p className='m-0 text-balance text-sm leading-[22px] text-muted-foreground'>{body}</p>}
    </div>
  );
}

const tile = (icon: React.ReactNode) => <span className='flex size-10 flex-none items-center justify-center rounded-xl bg-muted'>{icon}</span>;
const shortDay = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short' }) : '');
const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`;
// "C:\Users\x\Documents\Pandora" → "Documents\Pandora"
const shortPath = (p: string) => { const parts = p.split(/[\\/]/).filter(Boolean); return parts.slice(-2).join(MAC ? '/' : '\\'); };

// One answer in a short list of them.
function Opt({ on, onPick, title, children }: { on: boolean; onPick: () => void; title: string; children: React.ReactNode }) {
  return (
    <button type='button' role='radio' aria-checked={on} onClick={onPick}
      className={`flex w-full min-w-0 flex-col gap-1 rounded-3xl p-4 text-left text-sm leading-5 text-muted-foreground outline-none transition-[box-shadow,background-color] duration-200 focus-visible:ring-2 focus-visible:ring-ring ${on ? 'bg-accent ring-2 ring-foreground/70' : 'bg-card ring-1 ring-foreground/10 hover:bg-accent/60'}`}>
      <span className='font-semibold text-foreground'>{title}</span>
      {children}
    </button>
  );
}

function Library({ box, path, choice, setChoice, onChange, err }: {
  box: SetupBox | null; path: string; choice: 'use' | 'fresh'; setChoice: (c: 'use' | 'fresh') => void; onChange: () => void; err: string;
}) {
  if (box) {
    return (
      <div className='flex w-full flex-col gap-5'>
        <StepHead n={1} title='Welcome back' body='There’s already a box here. Pick it up, or start fresh.' />
        <div role='radiogroup' aria-label='Library' className='flex flex-col gap-3'>
          <Opt on={choice === 'use'} onPick={() => setChoice('use')} title='Use this box'>
            <span>{plural(box.count, 'save')} in {plural(box.collections, 'collection')}{box.last ? <>, last one on {shortDay(box.last)}</> : null}.</span>
            {box.covers.length > 0 && <span className='mt-2 flex gap-1.5'>{box.covers.slice(0, 5).map((c, i) => <img key={i} src={c} alt='' className='size-9 rounded-lg object-cover ring-1 ring-foreground/10' />)}</span>}
          </Opt>
          <Opt on={choice === 'fresh'} onPick={() => setChoice('fresh')} title='Start a fresh box'><span>A new, empty library next to it. The old one isn’t touched.</span></Opt>
        </div>
      </div>
    );
  }
  return (
    <div className='flex w-full flex-col gap-5'>
      <StepHead n={1} title='Where should your box live?' body={os('Plain files in one folder on this PC. Nothing is uploaded.')} />
      <div className='flex flex-col gap-3 rounded-3xl bg-card p-5 ring-1 ring-foreground/10'>
        <div className='flex items-center gap-3'>
          {tile(<FolderIcon className='size-5' />)}
          <div className='flex min-w-0 flex-1 flex-col gap-0.5'>
            <span className='flex items-center gap-2 text-sm font-semibold'>{shortPath(path)}{/Documents[\\/]Pandora$/i.test(path) && <span className='rounded-full bg-muted px-3.5 py-0.5 text-[11px] font-medium text-muted-foreground'>Suggested</span>}</span>
            <span className='truncate font-mono text-xs text-muted-foreground' title={path}>{path}</span>
          </div>
          <Button variant='secondary' className='rounded-full' onClick={onChange}>Change…</Button>
        </div>
      </div>
      {err ? <p role='alert' className='m-0 text-center text-sm text-destructive'>{err}</p>
        : <p className='m-0 text-center text-sm leading-[22px] text-muted-foreground'>{os('Tip: a folder in OneDrive or Dropbox backs your box up for free.')}</p>}
    </div>
  );
}

function Theme({ theme, setTheme }: { theme: ThemeName; setTheme: (t: ThemeName) => void }) {
  const { light } = useMode();
  return (
    <div className='flex w-full flex-col gap-5'>
      <StepHead n={2} title='Pick a look' />
      <ToggleGroup aria-label='Light or dark' value={[light ? 'light' : 'dark']} onValueChange={(v: string[]) => { if (v[0]) applyMode(v[0] as Mode); }}
        spacing={0} pill='rounded-full bg-background shadow-sm' className='-mt-1 w-56 self-center rounded-full bg-muted p-0.5'>
        <ToggleGroupItem value='dark' size='sm' className='flex-1 rounded-full! aria-pressed:shadow-none'><MoonIcon className='size-4' />Dark</ToggleGroupItem>
        <ToggleGroupItem value='light' size='sm' className='flex-1 rounded-full! aria-pressed:shadow-none'><SunIcon className='size-4' />Light</ToggleGroupItem>
      </ToggleGroup>
      <div role='radiogroup' aria-label='Theme' className='pd-fit-grid gap-3 [--pd-col:200px]'>
        {THEMES.map((t) => (
          <button key={t.id} type='button' role='radio' aria-checked={theme === t.id} onClick={() => setTheme(t.id)}
            className={`flex min-w-0 flex-col gap-2 rounded-2xl p-3 text-left outline-none transition-[box-shadow,background-color] duration-200 focus-visible:ring-2 focus-visible:ring-ring ${theme === t.id ? 'bg-accent ring-2 ring-foreground/70' : 'ring-1 ring-foreground/10 hover:bg-accent/60'}`}>
            {/* each theme shows its own P (Himang's Form export for that theme) */}
            <span data-theme={t.id} className='relative flex h-28 w-full items-center justify-center self-stretch overflow-hidden rounded-xl ring-1 ring-foreground/10 bg-background'>
              <HeatLogo size={64} theme={t.id} />
              <span className='absolute bottom-2 right-2 h-3.5 w-9 rounded-full bg-primary' />
            </span>
            <span className='text-sm font-semibold'>{t.name}</span>
            <span className='text-xs leading-4 text-muted-foreground'>{t.note}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

const PressKeys = () => <span className='pd-pulse flex h-8 items-center rounded-xl bg-primary px-3 text-sm text-primary-foreground'>Press the new keys…</span>;
const Keys = ({ acc, className = '' }: { acc: string; className?: string }) => <>{(MAC ? caps(acc) : acc.split('+')).map((k) => <Kbd key={k} className={`h-8 min-w-8 rounded-xl px-2.5 text-sm text-foreground ${className}`}>{k}</Kbd>)}</>;

type Toggles = { showP: boolean; onTop: boolean; login: boolean };
function ShortcutStep({ helper, tried, keyName, recording, setRecording, keyErr, o, set }: {
  helper: Helper; tried: boolean; keyName: string; recording: boolean; setRecording: (v: boolean) => void; keyErr: string; o: Toggles; set: (o: Toggles) => void;
}) {
  const row = 'flex items-center gap-4 py-3', shelf = helper === 'mneme', none = helper === 'none', name = shelf ? 'Shelf' : 'Bubble';
  const label = (t: string, d: string, id: string) => (
    <label htmlFor={id} className='flex min-w-0 flex-1 flex-col gap-1'>
      <span className='text-sm font-medium leading-5'>{t}</span>
      <span className='text-sm leading-5 text-muted-foreground'>{d}</span>
    </label>
  );
  return (
    <div className='flex w-full flex-col gap-5'>
      <StepHead n={4} title='Open it from anywhere' body={none ? 'Press the keys in any app and your box is there.' : shelf ? 'Press the keys in any app and your latest clips come down.' : 'Snip or copy, press the shortcut in any app, paste. Saved.'} />
      <div className='flex items-center gap-5 rounded-3xl bg-card p-5 ring-1 ring-foreground/10'>
        {/* a tiny screen: Bubble pops up in its corner, Shelf comes down, or Pandora opens, when the shortcut is pressed */}
        <span className='relative h-[92px] w-[148px] flex-none overflow-hidden rounded-xl bg-background ring-1 ring-foreground/10'>
          <span className='absolute inset-x-3 top-3 h-2 w-16 rounded-full bg-muted' />
          <span className='absolute inset-x-3 top-7 h-2 w-24 rounded-full bg-muted/70' />
          <AnimatePresence>
            {tried && shelf ? (
              <motion.span key='s' className='absolute inset-x-6 top-0 flex h-9 justify-center gap-1.5 rounded-b-xl bg-card p-1.5 ring-1 ring-foreground/15' initial={{ y: -36 }} animate={{ y: 0 }} transition={{ type: 'spring', bounce: 0.2, visualDuration: 0.4 }}>
                {[0, 1, 2].map((n) => <span key={n} className={`h-full flex-1 rounded-md ${n ? 'bg-foreground/10' : 'pd-heat'}`} />)}
              </motion.span>
            ) : tried && none ? (
              <motion.span key='g' className='absolute inset-3 flex items-center justify-center rounded-lg bg-card ring-1 ring-foreground/15' initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }} transition={{ type: 'spring', bounce: 0.2, visualDuration: 0.4 }}><HeatLogo size={26} /></motion.span>
            ) : tried && (
              <motion.span key='w' className='absolute bottom-2.5 right-2.5 flex items-center gap-1.5 rounded-full bg-card py-1 pl-1 pr-2.5 ring-1 ring-foreground/15'
                initial={{ opacity: 0, scale: 0.6, y: 10 }} animate={{ opacity: 1, scale: 1, y: 0 }} transition={{ type: 'spring', bounce: 0.3, visualDuration: 0.4 }}>
                <HeatLogo size={18} /><span className='text-[10px] font-medium'>Paste</span>
              </motion.span>
            )}
          </AnimatePresence>
        </span>
        <div className='flex min-w-0 flex-1 flex-col gap-2'>
          <span className='flex items-center gap-1.5' aria-live='polite'>
            {recording ? <PressKeys /> : <Keys acc={keyName} />}
            <Button variant='ghost' size='sm' className='ml-1 rounded-full text-muted-foreground' onClick={() => setRecording(!recording)}>{recording ? 'Cancel' : 'Change'}</Button>
          </span>
          <AnimatePresence mode='wait' initial={false}>
            {keyErr ? (
              <motion.span key='err' role='alert' className='text-sm text-destructive' initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0, transition: base }} exit={{ opacity: 0, transition: quick }}>{keyErr}</motion.span>
            ) : tried ? (
              <motion.span key='ok' className='flex items-center gap-2 text-sm' initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0, transition: base }} exit={{ opacity: 0, transition: quick }}>
                <HeatTick size={20} />That’s it. {none ? 'Pandora opens in front.' : shelf ? 'Shelf opens at the top.' : 'Bubble opens in the corner.'}
              </motion.span>
            ) : (
              <motion.span key='try' className='pd-pulse text-sm text-muted-foreground' exit={{ opacity: 0, transition: quick }}>Try it now: press the keys.</motion.span>
            )}
          </AnimatePresence>
        </div>
      </div>
      <div className='flex flex-col px-1'>
        {!none && <><div className={row}>{label(`Show ${name} on screen`, 'Off? Drop things straight into Pandora. The shortcut still works.', 'su-show')}<Switch id='su-show' checked={o.showP} onCheckedChange={(v) => set({ ...o, showP: v })} /></div>
        {name !== 'Shelf' && <div className={`${row} transition-opacity ${o.showP ? '' : 'opacity-50'}`}>{label(`Keep ${name} on top`, 'It stays above other windows, ready for a drop.', 'su-top')}<Switch id='su-top' disabled={!o.showP} checked={o.onTop && o.showP} onCheckedChange={(v) => set({ ...o, onTop: v })} /></div>}</>}
        <div className={row}>{label(os('Start with Windows'), os('Pandora waits quietly in the tray when you sign in.'), 'su-login')}<Switch id='su-login' checked={o.login} onCheckedChange={(v) => set({ ...o, login: v })} /></div>
      </div>
    </div>
  );
}

type SaveKeys = 'keep' | 'other' | 'off';
const SAVE_KEYS = 'Alt+V';
function Paste({ helper, pick, setPick, acc, recording, err }: { helper: Helper; pick: SaveKeys; setPick: (p: SaveKeys) => void; acc: string; recording: boolean; err: string }) {
  const none = helper === 'none', bad = err && <span role='alert' className='text-destructive'>{err}</span>;
  return (
    <div className='flex w-full flex-col gap-5'>
      <StepHead n={5} title='Save without opening anything' body={os(`Copy something in any app, then press Alt V. It goes ${none ? 'into your box' : helper === 'mneme' ? 'onto your Shelf' : 'into Bubble'} in one go.`)} />
      <div role='radiogroup' aria-label='Shortcut for saving what you copied' className='flex flex-col gap-3'>
        <Opt on={pick === 'keep'} onPick={() => setPick('keep')} title={os('Use Alt V')}>{(pick === 'keep' && bad) || <span>{os('Ctrl C, then Alt V. Some apps open their View menu with it, and Pandora takes over while it runs.')}</span>}</Opt>
        <Opt on={pick === 'other'} onPick={() => setPick('other')} title='Pick other keys'>
          {pick === 'other' && (recording || acc) && <span className='flex items-center gap-1.5 py-1' aria-live='polite'>{recording ? <PressKeys /> : <Keys acc={acc} className='bg-background/70' />}</span>}
          {(pick === 'other' && bad) || <span>{pick === 'other' && acc && !recording ? 'Click to change them.' : os('Ctrl or Alt, plus a letter or number.')}</span>}
        </Opt>
        <Opt on={pick === 'off'} onPick={() => setPick('off')} title='Leave it off'><span>You can turn it on later in Settings, under Shortcuts.</span></Opt>
      </div>
    </div>
  );
}

function Ready({ onOpen, returning }: { onOpen: () => void; returning: boolean }) {
  const h = useWinHeight();
  return (
    <div className='flex max-w-[calc(100%-48px)] flex-col items-center gap-3 text-center' style={{ paddingTop: BIG_P(h) + WORDS_BELOW_P }}>
      <motion.h1 {...rise(0.15)} className='m-0 max-w-full text-balance font-heading text-4xl font-semibold tracking-tight'>Your box is ready</motion.h1>
      <motion.p {...rise(0.24)} className='m-0 text-balance text-[15px] leading-6 text-muted-foreground'>{returning ? 'Everything you saved is right where you left it.' : 'Save the first thing that catches your eye. We’ll show you around.'}</motion.p>
      <div className='mt-6'><Metal onClick={onOpen}>Open the box</Metal></div>
    </div>
  );
}

// Liquid step progress (transitions.dev "Liquid Segmented Progress"): each step
// fills its segment (400 ms); on the last step they melt into one bar
// (gap closes over 700 ms, then a 860 ms jelly settle). Goo = blur 3 + alpha 18/-7.
function Dots({ at }: { at: number }) {
  const merged = at >= LAST;
  return (
    <span role='progressbar' aria-label='Setup progress' aria-valuemin={0} aria-valuemax={ORDER.length} aria-valuenow={at + 1} className='pd-liquid block w-[clamp(72px,22vw,132px)]' data-merged={merged ? '' : undefined}>
      <svg aria-hidden width='0' height='0' style={{ position: 'absolute' }}>
        <defs><filter id='pd-seg-goo' x='-10%' y='-200%' width='120%' height='500%' colorInterpolationFilters='sRGB'>
          <feGaussianBlur in='SourceGraphic' stdDeviation='3' result='b' />
          <feColorMatrix in='b' mode='matrix' values='1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 18 -7' />
        </filter></defs>
      </svg>
      <span aria-hidden className='pd-liquid-layer pd-liquid-track'>{ORDER.map((_, i) => <span key={i} className='pd-liquid-seg' />)}</span>
      <span aria-hidden className='pd-liquid-layer pd-liquid-fill'>
        {ORDER.map((_, i) => <span key={i} className='pd-liquid-seg' data-on={i <= at ? '' : undefined} />)}
        <span className='pd-liquid-solid' />
      </span>
    </span>
  );
}

// The window bar during setup: a drag area with the same thin Windows controls as
// the gallery's bar. No logo on the left: the P is the hero of the page.
const drag = { WebkitAppRegion: 'drag' } as React.CSSProperties;
const noDrag = { WebkitAppRegion: 'no-drag' } as React.CSSProperties;
function Bar({ win }: { win: SetupBackend['win'] }) {
  const G = ({ d }: { d: React.ReactNode }) => <svg width='10' height='10' viewBox='0 0 10 10' fill='none' stroke='currentColor' strokeWidth='1' aria-hidden>{d}</svg>;
  const c = 'flex h-full w-[46px] items-center justify-center text-muted-foreground outline-none transition-colors duration-150 focus-visible:bg-foreground/10 focus-visible:ring-3 focus-visible:ring-inset focus-visible:ring-ring';
  return (
    <header style={drag} onDoubleClick={(e) => { if (!(e.target as HTMLElement).closest('button')) win('toggle-max'); }} className='fixed inset-x-0 top-0 z-[70] flex h-11 select-none justify-end'>
      {!MAC && <>
        <button type='button' style={noDrag} aria-label='Minimise' title='Minimise' onClick={() => win('min')} className={`${c} hover:bg-foreground/[0.07] hover:text-foreground`}><G d={<path d='M0 5.5h10' />} /></button>
        <button type='button' style={noDrag} aria-label='Maximise' title='Maximise' onClick={() => win('toggle-max')} className={`${c} hover:bg-foreground/[0.07] hover:text-foreground`}><G d={<rect x='0.5' y='0.5' width='9' height='9' rx='1.5' />} /></button>
        <button type='button' style={noDrag} aria-label='Close' title='Close' onClick={() => win('close')} className={`${c} hover:bg-[#c42b1c] hover:text-white`}><G d={<path d='M.5.5l9 9M9.5.5l-9 9' />} /></button>
      </>}
    </header>
  );
}

const OPENS = (h: Helper) => `Those already open ${h === 'mneme' ? 'Shelf' : h === 'none' ? 'Pandora' : 'Bubble'}.`;
const why = (e: unknown) => (e instanceof Error ? e.message.replace(/^Error invoking remote method '[^']+': (Error: )?/, '') : 'Another app already uses that shortcut');

// Preview-only knobs (design canvas recordings): start step, a found library, autoplay.
export type SetupPreview = { step?: Step; found?: boolean; tried?: boolean; hidden?: boolean; play?: boolean; stillHeat?: boolean };

export function Setup({ backend, onDone, preview }: { backend: SetupBackend; onDone: (o: { fresh: boolean }) => void; preview?: SetupPreview }) {
  const start = preview?.step || 'intro';
  const [step, setStep] = React.useState<Step>(start);
  const [solid, setSolid] = React.useState(start !== 'intro');
  const [dir, setDir] = React.useState(1);
  const [theme, setTheme0] = React.useState<ThemeName>(getTheme());
  const [box, setBox] = React.useState<SetupBox | null>(null);
  const [path, setPath] = React.useState('');
  const [libErr, setLibErr] = React.useState('');
  const [choice, setChoice] = React.useState<'use' | 'fresh'>('use');
  const [tried, setTried] = React.useState(!!preview?.tried);
  const [helper, setHelper0] = React.useState<Helper>('pyxis');
  const helperRef = React.useRef(helper); helperRef.current = helper;
  // Picked at once, so its own keys are the ones to try in the next step.
  const setHelper = async (h: Helper) => { setHelper0(h); setTried(false); await backend.setHelper?.(h).catch(() => {}); backend.shortcut().then(setKeyName).catch(() => {}); };
  const [keyName, setKeyName] = React.useState('Ctrl+Shift+P');
  const [recording, setRecording] = React.useState(false);
  const [keyErr, setKeyErr] = React.useState('');
  const [pick, setPick0] = React.useState<SaveKeys>('keep');
  const [saveAcc, setSaveAcc] = React.useState('');
  const [o, setO] = React.useState<Toggles>({ showP: !preview?.hidden, onTop: true, login: true });
  const [closing, setClosing] = React.useState(false);
  const root = React.useRef<HTMLDivElement>(null);
  const [tpl, setTpl] = React.useState<'all' | Template | null>(null), [added, setAdded] = React.useState<string[]>([]), [names, setNames] = React.useState<string[]>([]);
  React.useEffect(() => { if (step === 'templates') backend.projects().then(setNames).catch(() => {}); }, [step]); // eslint-disable-line react-hooks/exhaustive-deps

  React.useEffect(() => {
    backend.libraryPath().then(setPath).catch(() => {});
    backend.existing().then(setBox).catch(() => {});
    backend.helper?.().then(setHelper0).catch(() => {});
    backend.shortcut().then(setKeyName).catch(() => {});
    return backend.onShortcutPressed((which) => { if (which !== 'show') return; setTried(true); if (saving.current) setKeyErr(OPENS(helperRef.current)); });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // The last step, waiting for keys: Windows gives Pyxis's own to the app, so they arrive as a press.
  const saving = React.useRef(false); saving.current = step === 'paste' && recording;
  const setPick = (p: SaveKeys) => { setPick0(p); setKeyErr(''); setRecording(p === 'other'); };

  const setTheme = (t: ThemeName) => { setTheme0(t); applyTheme(t); };
  const go = (s: Step) => { setDir(ORDER.indexOf(s) >= ORDER.indexOf(step) ? 1 : -1); setRecording(false); setKeyErr(''); setStep(s); };
  const changeFolder = async () => {
    setLibErr('');
    try { const p = await backend.changeFolder(); if (p) { setPath(p); setBox(await backend.existing()); } }
    catch (e) { setLibErr(e instanceof Error ? e.message.replace(/^Error invoking remote method '[^']+': (Error: )?/, '') : 'Couldn’t use that folder'); }
  };
  // Leaving step 1 with "Start a fresh box" makes the new library right away.
  const next = async () => {
    const idx = ORDER.indexOf(step);
    if (step === 'library' && box && choice === 'fresh') {
      try { setPath(await backend.freshBox()); setBox(null); } catch (e) { setLibErr(String(e)); return; }
    }
    if (step === 'paste') {
      if (pick === 'other' && (recording || !saveAcc)) { setRecording(true); setKeyErr('Press the keys you want first, or pick another answer.'); return; }
      try { await backend.setSaveShortcut(pick === 'keep' ? SAVE_KEYS : pick === 'other' ? saveAcc : ''); } catch (e) { setKeyErr(why(e)); return; }
      go('templates'); return;
    }
    if (step === 'templates') { await backend.finish(o).catch(() => {}); setStep('ready'); return; }
    go(ORDER[idx + 1]);
  };
  const skip = async () => { await backend.setSaveShortcut(SAVE_KEYS).catch(() => {}); await backend.finish({ ...o, skipped: true }).catch(() => {}); setStep('ready'); };
  const open = () => { setClosing(true); window.setTimeout(() => onDone({ fresh: !box }), 380); };

  // The intro: blueprint (3 s), ink turns to heat, then the logo lifts and Welcome rises.
  React.useEffect(() => {
    if (step !== 'intro') return;
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const a = window.setTimeout(() => setSolid(true), calm ? 0 : SOLID_AT);
    const b = window.setTimeout(() => setStep('welcome'), calm ? 300 : SOLID_AT + 1300);
    // a click or any key skips straight to Welcome
    const skipIntro = (e: Event) => { if ((e.target as HTMLElement)?.closest?.('header')) return; window.clearTimeout(a); window.clearTimeout(b); setSolid(true); setStep('welcome'); };
    if (!preview?.play) { window.addEventListener('pointerdown', skipIntro); window.addEventListener('keydown', skipIntro); }
    return () => { window.clearTimeout(a); window.clearTimeout(b); window.removeEventListener('pointerdown', skipIntro); window.removeEventListener('keydown', skipIntro); };
  }, [step === 'intro']); // eslint-disable-line react-hooks/exhaustive-deps

  // Recording a new shortcut: same rules as Settings.
  React.useEffect(() => {
    if (!recording) return;
    const onKey = (e: KeyboardEvent) => {
      e.preventDefault(); e.stopPropagation();
      if (e.key === 'Escape') { setRecording(false); setKeyErr(''); if (step === 'paste' && !saveAcc) setPick0('keep'); return; }
      const acc = pressed(e);
      if (acc === null) return;
      if (!/^(Ctrl|Alt)\+/.test(acc)) { setKeyErr(os('Use Ctrl or Alt, plus another key')); return; }
      if (step === 'paste' && acc === keyName) { setKeyErr(OPENS(helper)); return; }
      (step === 'paste' ? backend.setSaveShortcut(acc).then(() => setSaveAcc(acc)) : backend.setShortcut(acc).then(() => { setKeyName(acc); setTried(false); }))
        .then(() => { setKeyErr(''); setRecording(false); }, (err) => setKeyErr(why(err)));
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [recording, step, keyName, saveAcc, helper]); // eslint-disable-line react-hooks/exhaustive-deps

  // Autoplay for the design canvas recordings.
  React.useEffect(() => {
    if (!preview?.play) return;
    const at: [number, () => void][] = [];
    let t = SOLID_AT + 1300 + 2600;
    const add = (wait: number, f: () => void) => { t += wait; at.push([t, f]); };
    add(0, () => go('library'));
    add(2600, () => setStep('theme'));
    add(1500, () => setTheme('magma'));
    add(1300, () => setTheme('jade'));
    add(1300, () => setTheme('pink'));
    add(1300, () => setTheme('default'));
    add(1600, () => setStep('helper'));
    add(3200, () => setStep('shortcut'));
    add(1800, () => setTried(true));
    add(2400, () => setStep('paste'));
    add(2400, () => setStep('templates'));
    add(2400, () => setStep('ready'));
    const ids = at.map(([ms, f]) => window.setTimeout(f, ms));
    return () => ids.forEach((i) => window.clearTimeout(i));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const h = useWinHeight();
  const idx = ORDER.indexOf(step);
  const inSteps = idx >= 0;
  return (
    <motion.div ref={root} role='dialog' aria-modal='true' aria-label='Set up Pandora' className='fixed inset-0 z-[80] overflow-hidden bg-background text-foreground' animate={{ opacity: closing ? 0 : 1 }} transition={base}>
      <Bar win={backend.win} />
      <Hero step={step} solid={solid} still={preview?.stillHeat} />
      <AnimatePresence mode='wait' custom={dir}>
        {step === 'welcome' && <motion.div key='w' className='absolute inset-0 flex justify-center' exit={{ opacity: 0, transition: base }}><Welcome onStart={() => go('library')} onSkip={skip} /></motion.div>}
        {step === 'ready' && <motion.div key='r' className='absolute inset-0 flex justify-center'><Ready onOpen={open} returning={!!box && choice === 'use'} /></motion.div>}
        {inSteps && (
          <motion.div key={step} custom={dir} className='pd-thin absolute inset-x-0 flex justify-center overflow-y-auto overflow-x-hidden px-6' style={{ top: step === 'templates' ? 88 : STEP_P(h) + 40, bottom: FOOT(h) + 8 }}
            initial={{ opacity: 0, x: dir * 48 }} animate={{ opacity: 1, x: 0, transition: { ...soft, delay: 0.08 } }} exit={{ opacity: 0, x: dir * -48, transition: quick }}>
            <div className={`flex h-fit w-full ${step === 'helper' ? 'max-w-[880px]' : step === 'templates' ? 'max-w-[760px]' : 'max-w-[560px]'} justify-center pb-2`} style={{ paddingTop: step === 'templates' ? Math.max(0, Math.min(40, (h - 800) * 0.3)) : Math.max(8, Math.min(76, (h - 720) * 0.5 + 8)) }}>
            {step === 'library' && <Library box={box} path={path} choice={choice} setChoice={setChoice} onChange={changeFolder} err={libErr} />}
            {step === 'theme' && <Theme theme={theme} setTheme={setTheme} />}
            {step === 'helper' && <div className='flex w-full flex-col gap-5'><StepHead n={3} title='How do you want to save?' body='Pick what waits on your screen. You can change it any time in Settings.' /><HelperCards value={helper} onPick={setHelper} /></div>}
            {step === 'shortcut' && <ShortcutStep helper={helper} tried={tried} keyName={keyName} recording={recording} setRecording={(v) => { setRecording(v); setKeyErr(''); }} keyErr={keyErr} o={o} set={setO} />}
            {step === 'templates' && <div className='flex w-full flex-col gap-6'><StepHead n={6} title='What do you collect?' body='Pick one or a few. Each becomes a project with its collections ready, and you can change everything first.' /><TemplatesStep added={added} onPick={setTpl} onMore={() => setTpl('all')} /></div>}
            {step === 'paste' && <Paste helper={helper} pick={pick} setPick={setPick} acc={saveAcc} recording={recording} err={keyErr} />}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
      <AnimatePresence>
        {inSteps && (
          <motion.footer key='f' className='absolute inset-x-0 bottom-0 mx-auto flex w-[min(560px,calc(100%-48px))] items-center justify-between' style={{ paddingBottom: FOOT(h) - 40 }}
            initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0, transition: soft }} exit={{ opacity: 0, transition: quick }}>
            <Button variant='ghost' className='rounded-full text-muted-foreground' onClick={() => (idx === 0 ? setStep('welcome') : go(ORDER[idx - 1]))}>Back</Button>
            <Dots at={idx} />
            <Button className='h-10 rounded-full px-5' onClick={next}>{idx === LAST && !added.length ? 'Skip' : <>Continue<LearnChevron /></>}</Button>
          </motion.footer>
        )}
      </AnimatePresence>
      <TemplatesDialog container={root} open={tpl} onOpen={setTpl} names={names} added={added}
        onAdd={async (spec) => { await backend.addProject({ ...spec, fresh: true }); setAdded((a) => [...new Set([...a, spec.project!])]); setNames((n) => [...n, spec.name]); }} />
    </motion.div>
  );
}
