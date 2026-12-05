// Gallery screens that sit around the main grid: settings, the library
// recovery screen, keyboard shortcuts, update and offline banners, the
// first-save tour, the card right-click menu and the multi-select bar.
import * as React from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  CheckIcon, CloseIcon, CopyIcon, DeleteIcon, DownloadIcon, ExternalIcon, FolderIcon, KeyboardIcon, LinkIcon,
  LocateIcon, NewFolderIcon, OfflineIcon, RestartIcon, ChevronRightIcon, SelectIcon, FolderOpenIcon2, InfoIcon, ZipIcon,
} from './icons';
import { api, collArt, errText, relTime, UNSORTED, type Item, type Settings } from './api';
import { HeatLogo } from './HeatLogo';
import { TimerPicker } from './trash';
import { Mark } from './Mark';
import { Button } from '@/components/ui/button';
import { Kbd } from '@/components/ui/kbd';
import { Switch } from '@/components/ui/switch';
import { Separator } from '@/components/ui/separator';
import { THEMES, getTheme, applyTheme, type ThemeName } from './theme';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuLabel, DropdownMenuCheckboxItem, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { spring, soft, quick, base } from './motion';

type ToastFn = (t: { kind: 'ok' | 'bad' | 'info'; text: string; sub?: string; action?: string; act?: () => void; ms?: number }) => void;

const keys = (s: string) => s.split(/[+ ]/).filter(Boolean).join(' ');

// ---------------- settings ----------------
export function SettingsDialog({ open, onOpenChange, showToast, onShortcuts, onTour, onChanged }: {
  open: boolean; onOpenChange: (o: boolean) => void; showToast: ToastFn; onShortcuts: () => void; onTour: () => void; onChanged?: (s: Settings) => void;
}) {
  const [s, setS0] = React.useState<Settings | null>(null);
  const setS = (v: Settings) => { setS0(v); onChanged?.(v); };
  const [recording, setRecording] = React.useState(false);
  const [keyErr, setKeyErr] = React.useState('');
  const [orbOn, setOrbOn] = React.useState(() => { try { return localStorage.getItem('pd-orb') === '1'; } catch { return false; } });
  React.useEffect(() => { if (open) { api.getSettings().then(setS); setRecording(false); setKeyErr(''); } }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  const [busy, setBusy] = React.useState<'' | 'backup' | 'restore'>('');
  const [trashOpen, setTrashOpen] = React.useState(false);
  const [theme, setTheme] = React.useState<ThemeName>(getTheme());
  React.useEffect(() => { const on = (e: Event) => setTheme((e as CustomEvent).detail); window.addEventListener('pd-theme', on); return () => window.removeEventListener('pd-theme', on); }, []);
  const set = async (key: 'alwaysOnTop' | 'openAtLogin' | 'shortcut' | 'autoBackup' | 'trashDays' | 'widgetLocked', v: boolean | string | number) => {
    try { setS(await api.setSetting(key, v)); setKeyErr(''); return true; }
    catch (e) { setKeyErr(errText(e)); return false; }
  };
  // Press the new shortcut while the field listens.
  React.useEffect(() => {
    if (!recording) return;
    const onKey = (e: KeyboardEvent) => {
      e.preventDefault(); e.stopPropagation();
      if (e.key === 'Escape') { setRecording(false); return; }
      if (['Control', 'Shift', 'Alt', 'Meta'].includes(e.key)) return;
      const k = e.key.length === 1 ? e.key.toUpperCase() : '';
      if (!k || !/[A-Z0-9]/.test(k) || !(e.ctrlKey || e.altKey)) { setKeyErr('Use Ctrl or Alt, plus a letter or number'); return; }
      const acc = [e.ctrlKey && 'Ctrl', e.altKey && 'Alt', e.shiftKey && 'Shift', k].filter(Boolean).join('+');
      set('shortcut', acc).then((ok) => { if (ok) { setRecording(false); showToast({ kind: 'ok', text: `Widget shortcut is now ${keys(acc)}`, ms: 2600 }); } });
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [recording]); // eslint-disable-line react-hooks/exhaustive-deps

  // One rhythm everywhere: 16px between rows, 12px from an icon to its text,
  // and actions that don't fit beside a row sit under its text, lined up with it.
  const row = 'flex items-center gap-4 py-3';
  const label = (t: string, d: React.ReactNode, id?: string) => (
    <label htmlFor={id} className='flex min-w-0 flex-1 flex-col gap-1'>
      <span className='text-sm font-medium leading-5'>{t}</span>
      <span className='text-sm leading-5 text-muted-foreground'>{d}</span>
    </label>
  );
  const head = (t: string) => <h3 className='m-0 pb-1 pt-6 font-heading text-xs font-semibold uppercase leading-4 tracking-wider text-muted-foreground first:pt-1'>{t}</h3>;
  const tile = (icon: React.ReactNode) => <span className='flex size-9 flex-none items-center justify-center rounded-xl bg-muted'>{icon}</span>;
  const path = (p: string) => <span className='break-all font-mono text-xs leading-[18px] text-muted-foreground' title={p}>{p}</span>;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className='flex max-h-[calc(100vh-64px)] flex-col gap-4 overflow-hidden p-0 sm:max-w-[560px]'>
        <DialogHeader className='px-6 pt-6'>
          <DialogTitle className='text-xl font-semibold'>Settings</DialogTitle>
          <DialogDescription>Everything stays on this PC. Nothing is uploaded anywhere.</DialogDescription>
        </DialogHeader>
        {s && (
          <div className='pd-section-in pd-thin flex min-h-0 flex-col overflow-y-auto overflow-x-hidden px-6 pb-6'>
            {head('Library')}
            <div className='flex gap-3 py-3'>
              {tile(<FolderIcon className='size-[18px]' />)}
              <div className='flex min-w-0 flex-1 flex-col gap-1'>
                <span className='text-sm font-medium leading-5'>Library folder</span>
                {path(s.libraryPath)}
                <span className='text-xs leading-[18px] text-muted-foreground'>Plain files: <span className='text-foreground'>pandora.json</span> plus an <span className='text-foreground'>images</span> folder. Put it in OneDrive or Dropbox to back it up.</span>
                <div className='mt-2 flex flex-wrap gap-2'>
                  <Button variant='outline' className='rounded-full' onClick={() => api.openLibraryFolder()}>Open</Button>
                  <Button variant='secondary' className='rounded-full' onClick={async () => {
                    try { const r = await api.changeLibrary(); if (r) { setS(r); showToast({ kind: 'ok', text: 'Library moved', sub: 'Everything was copied. The old folder is kept as a backup.' }); } }
                    catch (e) { showToast({ kind: 'bad', text: 'Couldn\'t use that folder', sub: errText(e) }); }
                  }}>Change…</Button>
                </div>
              </div>
            </div>
            <div className='flex gap-3 py-3'>
              {tile(<ZipIcon className='size-[18px]' />)}
              <div className='flex min-w-0 flex-1 flex-col gap-1'>
                <span className='text-sm font-medium leading-5'>Backup</span>
                <span className='text-sm leading-5 text-muted-foreground'>{s.lastBackup ? <>Last backup {relTime(s.lastBackup)}. </> : null}One .zip with every save, collection, note and detected text.</span>
                <div className='mt-2 flex flex-wrap gap-2'>
                  <Button variant='secondary' className='rounded-full' disabled={!!busy} onClick={async () => {
                    setBusy('backup');
                    try { const r = await api.backupLibrary(); if (r) { setS(await api.getSettings()); showToast({ kind: 'ok', text: `Backed up ${r.count} ${r.count === 1 ? 'save' : 'saves'}`, sub: `${(r.bytes / 1048576).toFixed(1)} MB, one .zip file`, action: 'Show', act: () => api.revealPath(r.path), ms: 6000 }); } }
                    catch (e) { showToast({ kind: 'bad', text: 'Couldn\'t back up', sub: errText(e) }); }
                    setBusy('');
                  }}>{busy === 'backup' ? <span className='pd-pulse'>Backing up…</span> : 'Back up now…'}</Button>
                  <Button variant='outline' className='rounded-full' disabled={!!busy} onClick={async () => {
                    setBusy('restore');
                    try { const r = await api.restoreLibrary(); if (r) { setS(await api.getSettings()); showToast({ kind: 'ok', text: `Restored ${r.count} ${r.count === 1 ? 'save' : 'saves'}`, sub: r.keptAt ? 'Your previous library is kept next to it.' : undefined, action: r.keptAt ? 'Show' : undefined, act: r.keptAt ? () => api.revealPath(r.keptAt!) : undefined, ms: 7000 }); } }
                    catch (e) { showToast({ kind: 'bad', text: 'Couldn\'t restore that backup', sub: errText(e) }); }
                    setBusy('');
                  }}>{busy === 'restore' ? <span className='pd-pulse'>Restoring…</span> : 'Restore from backup…'}</Button>
                </div>
              </div>
            </div>
            <div className={row}>
              {label('Back up every week', <>Keeps the newest 4 in {path(s.backupDir)}</>, 'st-backup')}
              <Switch id='st-backup' checked={s.autoBackup} onCheckedChange={(v) => set('autoBackup', v)} />
            </div>
            <div className={row}>
              {label('Empty Trash automatically', 'Deleted saves wait in Trash this long, then they\'re deleted for good.')}
              <TimerPicker compact days={s.trashDays || 30} onPick={(d) => { setTrashOpen(false); set('trashDays', d).then((ok) => ok && showToast({ kind: 'ok', text: `Trash now empties after ${d} days`, ms: 2400 })); }} open={trashOpen} onOpenChange={setTrashOpen} />
            </div>
            <Separator className='mt-3' />

            {head('Widget')}
            <div className={row}>
              {label('Show or hide the widget', keyErr ? <span className='text-destructive'>{keyErr}</span> : s.shortcutTaken ? <span className='text-destructive'>Another app already uses this. Pick a new one.</span> : 'Works from any app.')}
              <button type='button' aria-live='polite' title='Click, then press the new keys'
                onClick={() => { setRecording(!recording); setKeyErr(''); }}
                className={`flex h-9 flex-none items-center gap-1 rounded-full px-3 text-sm outline-none transition-colors focus-visible:ring-3 focus-visible:ring-ring/30 ${recording ? 'bg-primary text-primary-foreground' : 'hover:bg-accent'}`}>
                {recording ? <span className='pd-pulse'>Press keys…</span> : <>{keys(s.shortcut).split(' ').map((k) => <Kbd key={k} className='h-6 min-w-6 px-1.5'>{k}</Kbd>)}<span className='ml-1.5 text-muted-foreground'>Change</span></>}
              </button>
            </div>
            <div className={row}>{label('Keep on top', 'The star stays above other windows.', 'st-top')}<Switch id='st-top' checked={s.alwaysOnTop} onCheckedChange={(v) => set('alwaysOnTop', v)} /></div>
            <div className={row}>{label('Lock the star in place', 'Stops the star from being dragged by accident.', 'st-lock')}<Switch id='st-lock' checked={s.widgetLocked} onCheckedChange={(v) => set('widgetLocked', v)} /></div>
            <div className={row}>
              {label('Glass orb animations', 'The star shows the glass orb while saving, then a tick or a cross.', 'st-orb')}
              <Switch id='st-orb' checked={orbOn} onCheckedChange={(v) => { setOrbOn(v); try { localStorage.setItem('pd-orb', v ? '1' : '0'); } catch { /* ignore */ } }} />
            </div>
            <div className={row}>
              {label('Widget position', 'Lost the star off-screen? Put it back in the bottom-right corner.')}
              <Button variant='outline' className='rounded-full' onClick={async () => { await api.resetWidgetPosition(); showToast({ kind: 'ok', text: 'Widget is back in the corner', ms: 2400 }); }}>Reset</Button>
            </div>
            <Separator className='mt-3' />

            {head('Look')}
            <div className='flex flex-col gap-3 py-3'>
              {label('Theme', 'Changes the greys and buttons. Your saves and the heat colours stay the same.')}
              <div role='radiogroup' aria-label='Theme' className={`grid gap-3 ${THEMES.length === 3 ? 'grid-cols-3' : 'grid-cols-2'}`}>
                {THEMES.map((t) => (
                  <button key={t.id} type='button' role='radio' aria-checked={theme === t.id} onClick={() => { setTheme(t.id); applyTheme(t.id); }}
                    className={`flex flex-col gap-2 rounded-2xl p-3 text-left outline-none transition-[box-shadow,background-color] duration-200 focus-visible:ring-2 focus-visible:ring-ring ${theme === t.id ? 'bg-accent ring-2 ring-foreground/70' : 'ring-1 ring-foreground/10 hover:bg-accent/60'}`}>
                    <span className='flex h-14 overflow-hidden rounded-xl ring-1 ring-foreground/10' style={{ background: t.swatch[0] }}>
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
            <Separator className='mt-3' />

            {head('Windows')}
            <div className={row}>{label('Start with Windows', 'Pandora opens quietly in the tray when you sign in.', 'st-login')}<Switch id='st-login' checked={s.openAtLogin} onCheckedChange={(v) => set('openAtLogin', v)} /></div>
            <Separator className='mt-3' />

            {head('About')}
            <div className='flex items-center gap-3 py-3'>
              <HeatLogo size={36} />
              <div className='flex min-w-0 flex-1 flex-col gap-0.5'>
                <span className='font-heading text-sm font-semibold'>Pandora {s.version}</span>
                <span className='text-sm text-muted-foreground'>A private Pinterest for your desktop.</span>
              </div>
            </div>
            <div className='flex flex-wrap gap-2 pt-1'>
              <Button variant='secondary' className='rounded-full' onClick={() => { onOpenChange(false); onShortcuts(); }}><KeyboardIcon data-icon='inline-start' />Keyboard shortcuts</Button>
              <Button variant='ghost' className='rounded-full' onClick={() => { onOpenChange(false); onTour(); }}>Replay the tour</Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

// ---------------- library folder missing ----------------
export function LibraryMissing({ path, onResolved }: { path: string; onResolved: () => void }) {
  const [err, setErr] = React.useState('');
  const [busy, setBusy] = React.useState(false);
  return (
    <section aria-labelledby='lm-title' className='pd-rise flex flex-col items-center gap-6 px-6 pb-10 pt-[88px] text-center'>
      <span className='relative grid size-28 place-items-center rounded-full bg-muted'>
        <FolderIcon className='size-11 text-muted-foreground' />
        <span className='absolute -bottom-1 -right-1 flex size-10 items-center justify-center rounded-full bg-background ring-4 ring-background'>
          <span className='flex size-9 items-center justify-center rounded-full bg-destructive/15 text-destructive'><LocateIcon className='size-[18px]' /></span>
        </span>
      </span>
      <div className='flex flex-col items-center gap-2.5'>
        <h2 id='lm-title' className='m-0 text-3xl font-semibold tracking-tight'>Pandora can't find your library</h2>
        <p className='m-0 max-w-[520px] text-sm leading-[22px] text-muted-foreground'>It used to be here, but the folder is gone. It may have been moved, renamed or deleted. Your saves are safe as long as that folder still exists somewhere.</p>
        <code className='mt-1 max-w-full truncate rounded-xl bg-muted px-3 py-1.5 font-mono text-xs text-foreground'>{path}</code>
      </div>
      <div className='flex flex-wrap justify-center gap-3'>
        <Button size='lg' className='h-11 rounded-full px-5' disabled={busy} onClick={async () => {
          setBusy(true); setErr('');
          try { if (await api.locateLibrary()) onResolved(); } catch (e) { setErr(errText(e)); } finally { setBusy(false); }
        }}><LocateIcon data-icon='inline-start' />Find the folder…</Button>
        <Button variant='outline' size='lg' className='h-11 rounded-full px-5' onClick={async () => { await api.startNewLibrary(); onResolved(); }}><NewFolderIcon data-icon='inline-start' />Start a new library</Button>
      </div>
      {err && <p role='alert' className='m-0 max-w-[460px] text-sm text-destructive'>{err}</p>}
      <ol className='m-0 grid w-full max-w-[720px] list-none grid-cols-3 gap-3 p-0 text-left'>
        {[
          ['Check the Recycle Bin', 'Restore the Pandora folder if it’s there.'],
          ['Moved it yourself?', 'Click Find the folder and pick the one with pandora.json inside.'],
          ['Starting over?', 'A new, empty library is made. The old one isn’t touched.'],
        ].map(([t, d], k) => (
          <li key={t} className='flex flex-col gap-1.5 rounded-3xl bg-card p-4 ring-1 ring-foreground/10'>
            <span className='flex size-6 items-center justify-center rounded-full bg-muted text-xs font-semibold'>{k + 1}</span>
            <span className='text-sm font-semibold'>{t}</span>
            <span className='text-sm leading-5 text-muted-foreground'>{d}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}

// ---------------- keyboard shortcuts (press ?) ----------------
export function ShortcutsSheet({ open, onOpenChange, widgetKey }: { open: boolean; onOpenChange: (o: boolean) => void; widgetKey: string }) {
  const groups: [string, [string, string[]][]][] = [
    ['Anywhere', [['Show or hide the widget', [keys(widgetKey)]], ['Snip a screenshot (Windows)', ['Win Shift S']]]],
    ['Gallery', [['Search', ['/']], ['Save what you copied', ['Ctrl V']], ['This list', ['?']], ['Close whatever is open', ['Esc']], ['Settings', ['Ctrl ,']]]],
    ['Selecting', [['Add or remove a save', ['Ctrl Click']], ['Select a range', ['Shift Click']], ['Select everything shown', ['Ctrl A']], ['Delete selected', ['Delete']]]],
    ['A save', [['Previous / next', ['←', '→']], ['Copy the image', ['Ctrl C']], ['Delete', ['Delete']]]],
    ['Widget', [['Paste in', ['Ctrl V']], ['Save', ['Enter']], ['Close', ['Esc']]]],
  ];
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className='sm:max-w-[720px]'>
        <DialogHeader>
          <DialogTitle className='flex items-center gap-2.5 text-xl font-semibold'><KeyboardIcon className='size-5' />Keyboard shortcuts</DialogTitle>
          <DialogDescription>Press <Kbd>?</Kbd> any time to bring this back.</DialogDescription>
        </DialogHeader>
        <div className='pd-chips-in grid grid-cols-2 gap-x-8 gap-y-5'>
          {groups.map(([g, rows]) => (
            <section key={g} className='flex flex-col'>
              <h3 className='m-0 pb-1.5 font-heading text-xs font-semibold uppercase tracking-wider text-muted-foreground'>{g}</h3>
              {rows.map(([what, ks]) => (
                <div key={what} className='flex h-9 items-center gap-3 border-b border-border/60 text-sm last:border-0'>
                  <span className='flex-1'>{what}</span>
                  <span className='flex gap-1'>{ks.map((k) => <Kbd key={k}>{k}</Kbd>)}</span>
                </div>
              ))}
            </section>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}

// ---------------- banners ----------------
export function UpdateBanner({ version, onRestart, onLater }: { version: string; onRestart: () => void; onLater: () => void }) {
  return (
    <motion.div role='status' initial={{ opacity: 0, y: -12, height: 0 }} animate={{ opacity: 1, y: 0, height: 'auto', transition: soft }} exit={{ opacity: 0, y: -8, height: 0, transition: quick }} className='overflow-hidden'>
      <div className='pd-heat-ring flex items-center gap-3 rounded-2xl bg-card py-2 pl-3 pr-2'>
        <span className='pd-heat flex size-8 flex-none items-center justify-center rounded-full'><RestartIcon className='size-4' /></span>
        <span className='flex min-w-0 flex-1 flex-col'>
          <span className='text-sm font-semibold'>Pandora {version} is ready</span>
          <span className='truncate text-xs text-muted-foreground'>Restart to finish updating. Your saves aren't touched.</span>
        </span>
        <Button variant='ghost' className='rounded-full' onClick={onLater}>Later</Button>
        <Button className='rounded-full' onClick={onRestart}>Restart to update</Button>
      </div>
    </motion.div>
  );
}

export function OfflineBanner({ onClose }: { onClose: () => void }) {
  return (
    <motion.div role='status' initial={{ opacity: 0, y: -12, height: 0 }} animate={{ opacity: 1, y: 0, height: 'auto', transition: soft }} exit={{ opacity: 0, y: -8, height: 0, transition: quick }} className='overflow-hidden'>
      <div className='flex items-center gap-3 rounded-2xl bg-muted/70 py-2 pl-3 pr-2 ring-1 ring-foreground/10'>
        <span className='flex size-8 flex-none items-center justify-center rounded-full bg-background'><OfflineIcon className='size-4' /></span>
        <span className='flex min-w-0 flex-1 flex-col'>
          <span className='text-sm font-semibold'>You're offline</span>
          <span className='truncate text-xs text-muted-foreground'>Screenshots save as usual. Links save without a picture until you're back online.</span>
        </span>
        <Button variant='ghost' size='icon' className='rounded-full text-muted-foreground' aria-label='Dismiss' onClick={onClose}><CloseIcon /></Button>
      </div>
    </motion.div>
  );
}

// ---------------- three-step tour ----------------
// sel finds the thing to point at; box (optional) picks the outline around it
// that people actually see, e.g. the whole search bar rather than its button.
const TOUR: { sel: string; box?: string; title: string; body: React.ReactNode; action?: [string, () => void] }[] = [
  { sel: '[data-tour="widget"]', title: 'The star is your quick save', body: <>It sits in the corner of your screen. Copy something, then click the star, or press <Kbd>Ctrl Shift P</Kbd> to open it.</>, action: ['Show me the star', () => api.showWidget()] },
  { sel: '[aria-label="Add to Pandora"]', title: 'Or paste right here', body: <>Press <Kbd>Ctrl V</Kbd> anywhere in the gallery, paste a link below, or drop images in. With a collection open, saves go straight into it.</> },
  { sel: '[aria-label="Search saves"]', box: '[data-slot="input-group"]', title: 'Find it again in seconds', body: <>Search reads titles and the words inside your screenshots. Press <Kbd>/</Kbd> to start, or filter by colour, app and collection.</> },
];

const EDGE = 12; // nothing in the tour gets closer than this to the window edge
const PAD = 6;   // gap between the highlighted thing and the ring

export function Tour({ step, onStep, onDone }: { step: number; onStep: (n: number) => void; onDone: () => void }) {
  const [rect, setRect] = React.useState<{ left: number; top: number; width: number; height: number; radius: number } | null>(null);
  const [size, setSize] = React.useState({ w: 360, h: 240 });
  const [view, setView] = React.useState({ w: window.innerWidth, h: window.innerHeight });
  const cardRef = React.useRef<HTMLDivElement>(null);
  const t = TOUR[step];

  // Measure the target, and keep measuring while anything moves: the sidebar
  // scrolling it into view, the window resizing, the target itself changing size.
  React.useLayoutEffect(() => {
    const found = document.querySelector(t.sel) as HTMLElement | null;
    const el = (found && t.box ? found.closest(t.box) as HTMLElement | null : null) || found;
    if (!el) { setRect(null); return; }
    el.scrollIntoView({ block: 'nearest' });
    const measure = () => {
      const r = el.getBoundingClientRect();
      const css = parseFloat(getComputedStyle(el).borderTopLeftRadius) || 12;
      const left = Math.max(EDGE / 2, r.left - PAD), top = Math.max(EDGE / 2, r.top - PAD);
      const right = Math.min(window.innerWidth - EDGE / 2, r.right + PAD), bottom = Math.min(window.innerHeight - EDGE / 2, r.bottom + PAD);
      setRect({ left, top, width: right - left, height: bottom - top, radius: Math.min(css + PAD, (bottom - top) / 2) });
      setView({ w: window.innerWidth, h: window.innerHeight });
    };
    measure();
    let n = 0, raf = 0;
    const settle = () => { measure(); if (++n < 20) raf = requestAnimationFrame(settle); }; // ~⅓ s while scroll settles
    raf = requestAnimationFrame(settle);
    const ro = new ResizeObserver(measure); ro.observe(el);
    window.addEventListener('resize', measure);
    document.addEventListener('scroll', measure, true);
    return () => { cancelAnimationFrame(raf); ro.disconnect(); window.removeEventListener('resize', measure); document.removeEventListener('scroll', measure, true); };
  }, [step]); // eslint-disable-line react-hooks/exhaustive-deps

  // The card's real height, so placement never guesses.
  React.useLayoutEffect(() => {
    const c = cardRef.current; if (!c) return;
    const ro = new ResizeObserver(() => setSize({ w: c.offsetWidth, h: c.offsetHeight }));
    ro.observe(c); return () => ro.disconnect();
  }, [rect !== null]); // eslint-disable-line react-hooks/exhaustive-deps

  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onDone(); if (e.key === 'ArrowRight' || e.key === 'Enter') { e.preventDefault(); step < TOUR.length - 1 ? onStep(step + 1) : onDone(); } };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  });
  if (!rect) return null;

  // Card: to the right of the ring when it fits, else below, else above.
  // Always kept fully inside the window.
  const gap = 16;
  const clampX = (x: number) => Math.min(Math.max(EDGE, x), view.w - size.w - EDGE);
  const clampY = (y: number) => Math.min(Math.max(EDGE, y), view.h - size.h - EDGE);
  const card = rect.left + rect.width + gap + size.w + EDGE <= view.w
    ? { left: rect.left + rect.width + gap, top: clampY(rect.top) }
    : rect.top + rect.height + gap + size.h + EDGE <= view.h
      ? { left: clampX(rect.left + rect.width - size.w), top: rect.top + rect.height + gap }
      : { left: clampX(rect.left + rect.width - size.w), top: clampY(rect.top - gap - size.h) };

  return (
    <div className='fixed inset-0 z-[85]' role='dialog' aria-label={`Tour, step ${step + 1} of ${TOUR.length}`}>
      <motion.div aria-hidden className='pointer-events-none fixed left-0 top-0 shadow-[0_0_0_9999px_rgb(0_0_0/0.6)] ring-2 ring-[color:var(--heat-2)]'
        initial={{ x: rect.left, y: rect.top, width: rect.width, height: rect.height, borderRadius: rect.radius, opacity: 0 }}
        animate={{ x: rect.left, y: rect.top, width: rect.width, height: rect.height, borderRadius: rect.radius, opacity: 1 }} transition={spring} />
      {/* One card that glides between steps; only its words cross-fade. */}
      <motion.div ref={cardRef} className='fixed left-0 top-0 flex w-[360px] flex-col gap-3 rounded-3xl bg-popover p-6 text-popover-foreground shadow-xl ring-1 ring-foreground/10'
        initial={{ x: card.left, y: card.top + 8, opacity: 0, scale: 0.97 }}
        animate={{ x: card.left, y: card.top, opacity: 1, scale: 1 }} transition={spring}>
        <AnimatePresence mode='popLayout' initial={false}>
          <motion.div key={step} className='flex flex-col gap-3'
            initial={{ opacity: 0, filter: 'blur(4px)' }} animate={{ opacity: 1, filter: 'blur(0px)', transition: base }} exit={{ opacity: 0, filter: 'blur(4px)', transition: quick }}>
            <span className='flex items-center gap-2 text-xs font-medium text-muted-foreground'><span className='text-highlight'><Mark size={12} /></span>Step {step + 1} of {TOUR.length}</span>
            <h3 className='m-0 font-heading text-lg font-semibold'>{t.title}</h3>
            <p className='m-0 text-sm leading-[21px] text-muted-foreground'>{t.body}</p>
            {t.action && <Button variant='secondary' className='self-start rounded-full' onClick={t.action[1]}>{t.action[0]}</Button>}
          </motion.div>
        </AnimatePresence>
        <div className='mt-2 flex items-center gap-2 border-t border-border/60 pt-4'>
          <span className='flex flex-1 gap-1.5' aria-hidden>{TOUR.map((_, k) => <span key={k} className={`h-1.5 rounded-full transition-all duration-300 ${k === step ? 'w-5 bg-foreground' : 'w-1.5 bg-foreground/25'}`} />)}</span>
          {step < TOUR.length - 1 && <Button variant='ghost' className='rounded-full text-muted-foreground' onClick={onDone}>Skip</Button>}
          <Button className='rounded-full' autoFocus onClick={() => (step < TOUR.length - 1 ? onStep(step + 1) : onDone())}>{step < TOUR.length - 1 ? 'Next' : 'Got it'}</Button>
        </div>
      </motion.div>
    </div>
  );
}

// ---------------- right-click menu on a card ----------------
export function CardMenu({ it, x, y, collections, onClose, onOpen, onCopy, onToggleColl, onDownload, onSelect, onDelete }: {
  it: Item; x: number; y: number; collections: string[]; onClose: () => void; onOpen: () => void; onCopy: () => void;
  onToggleColl: (name: string, on: boolean) => void; onDownload: () => void; onSelect: () => void; onDelete: () => void;
}) {
  const ref = React.useRef<HTMLDivElement>(null);
  const [sub, setSub] = React.useState(false);
  const [pos, setPos] = React.useState({ left: x, top: y, origin: '0% 0%' });
  React.useLayoutEffect(() => {
    const r = ref.current?.getBoundingClientRect(); if (!r) return;
    const flipX = x + r.width > window.innerWidth - 8, flipY = y + r.height > window.innerHeight - 8;
    setPos({ left: flipX ? x - r.width : x, top: flipY ? Math.max(8, y - r.height) : y, origin: `${flipX ? '100%' : '0%'} ${flipY ? '100%' : '0%'}` });
    (ref.current?.querySelector('[role="menuitem"]') as HTMLElement | null)?.focus();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  React.useEffect(() => {
    const away = (e: Event) => { if (!ref.current?.contains(e.target as Node)) onClose(); };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.preventDefault(); onClose(); return; }
      if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
      e.preventDefault();
      const items = [...(ref.current?.querySelectorAll<HTMLElement>('[role="menuitem"],[role="menuitemcheckbox"]') || [])];
      const k = items.indexOf(document.activeElement as HTMLElement);
      items[(k + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length]?.focus();
    };
    document.addEventListener('pointerdown', away, true); document.addEventListener('keydown', onKey); window.addEventListener('blur', onClose); window.addEventListener('scroll', onClose, true);
    return () => { document.removeEventListener('pointerdown', away, true); document.removeEventListener('keydown', onKey); window.removeEventListener('blur', onClose); window.removeEventListener('scroll', onClose, true); };
  });
  const item = 'flex h-9 w-full items-center gap-2.5 rounded-xl px-2.5 text-sm outline-none hover:bg-foreground/10 focus-visible:bg-foreground/10';
  const act = (fn: () => void) => () => { fn(); onClose(); };
  return (
    <motion.div ref={ref} role='menu' aria-label={`Actions for ${it.title || 'save'}`}
      initial={{ opacity: 0, scale: 0.94 }} animate={{ opacity: 1, scale: 1, transition: soft }} exit={{ opacity: 0, scale: 0.97, transition: quick }}
      style={{ left: pos.left, top: pos.top, transformOrigin: pos.origin }}
      className='fixed z-[75] flex w-60 flex-col rounded-2xl bg-popover/85 p-1.5 text-popover-foreground shadow-xl ring-1 ring-foreground/10 backdrop-blur-xl'>
      <button type='button' role='menuitem' className={item} onClick={act(onOpen)}><ExternalIcon className='size-4 text-muted-foreground' /><span className='flex-1 text-left'>Open</span><Kbd>Enter</Kbd></button>
      <button type='button' role='menuitem' className={item} onClick={act(onCopy)}><CopyIcon className='size-4 text-muted-foreground' /><span className='flex-1 text-left'>{it.image ? 'Copy image' : 'Copy link'}</span><Kbd>Ctrl C</Kbd></button>
      {it.url && it.image && <button type='button' role='menuitem' className={item} onClick={act(() => { navigator.clipboard?.writeText(it.url!); })}><LinkIcon className='size-4 text-muted-foreground' /><span className='flex-1 text-left'>Copy link</span></button>}
      <div className='relative' onMouseEnter={() => setSub(true)} onMouseLeave={() => setSub(false)}>
        <button type='button' role='menuitem' aria-haspopup='menu' aria-expanded={sub} className={item} onClick={() => setSub(!sub)} onKeyDown={(e) => { if (e.key === 'ArrowRight') { setSub(true); window.setTimeout(() => (ref.current?.querySelector('[role="menuitemcheckbox"]') as HTMLElement | null)?.focus(), 0); } }}>
          <FolderIcon className='size-4 text-muted-foreground' /><span className='flex-1 text-left'>Move to</span><ChevronRightIcon className='size-4 text-muted-foreground' />
        </button>
        <AnimatePresence>
          {sub && (
            <motion.div role='menu' aria-label='Collections' initial={{ opacity: 0, x: -6 }} animate={{ opacity: 1, x: 0, transition: soft }} exit={{ opacity: 0, x: -4, transition: quick }}
              className={`absolute top-[-6px] flex w-52 flex-col rounded-2xl bg-popover/90 p-1.5 shadow-xl ring-1 ring-foreground/10 backdrop-blur-xl ${pos.origin.startsWith('100%') ? 'right-[calc(100%+6px)]' : 'left-[calc(100%+6px)]'}`}
              onKeyDown={(e) => { if (e.key === 'ArrowLeft') { setSub(false); (ref.current?.querySelector('[aria-haspopup]') as HTMLElement | null)?.focus(); } }}>
              {collections.map((c) => {
                const on = it.collections.includes(c);
                return (
                  <button key={c} type='button' role='menuitemcheckbox' aria-checked={on} className={item} onClick={() => onToggleColl(c, !on)}>
                    <span aria-hidden className='size-3.5 flex-none rounded-md' style={{ background: collArt(c) }} /><span className='flex-1 truncate text-left'>{c}</span>{on && <CheckIcon className='size-4' />}
                  </button>
                );
              })}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
      {it.image && <button type='button' role='menuitem' className={item} onClick={act(onDownload)}><DownloadIcon className='size-4 text-muted-foreground' /><span className='flex-1 text-left'>Download</span></button>}
      {it.image && <button type='button' role='menuitem' className={item} onClick={act(() => api.revealItem(it.id))}><FolderOpenIcon2 className='size-4 text-muted-foreground' /><span className='flex-1 text-left'>Show in folder</span></button>}
      <button type='button' role='menuitem' className={item} onClick={act(onSelect)}><SelectIcon className='size-4 text-muted-foreground' /><span className='flex-1 text-left'>Select</span><Kbd>Ctrl Click</Kbd></button>
      <Separator className='my-1' />
      <button type='button' role='menuitem' className={`${item} text-destructive hover:bg-destructive/15 focus-visible:bg-destructive/15`} onClick={act(onDelete)}><DeleteIcon className='size-4' /><span className='flex-1 text-left'>Delete</span><Kbd>Del</Kbd></button>
    </motion.div>
  );
}

// ---------------- several selected ----------------
export function SelectionBar({ count, total, collections, onMove, onDownload, onDelete, onAll, onClear }: {
  count: number; total: number; collections: string[]; onMove: (name: string) => void; onDownload: () => void; onDelete: () => void; onAll: () => void; onClear: () => void;
}) {
  return (
    <motion.div role='toolbar' aria-label={`${count} selected`}
      initial={{ opacity: 0, y: 32, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1, transition: spring }} exit={{ opacity: 0, y: 24, scale: 0.97, transition: quick }}
      style={{ x: '-50%' }}
      className='fixed bottom-7 left-1/2 z-[78] flex items-center gap-1.5 rounded-full bg-popover/90 py-1.5 pl-2 pr-1.5 text-popover-foreground shadow-xl ring-1 ring-foreground/10 backdrop-blur-xl'>
      <Button variant='ghost' size='icon' className='rounded-full text-muted-foreground' aria-label='Clear selection' onClick={onClear}><CloseIcon /></Button>
      <span className='pr-2 text-sm font-semibold tabular-nums'><span key={count} className='pd-tick'>{count}</span> selected</span>
      {count < total && <Button variant='ghost' className='rounded-full text-muted-foreground' onClick={onAll}>Select all {total}</Button>}
      <Separator orientation='vertical' className='mx-1 h-6' />
      <DropdownMenu>
        <DropdownMenuTrigger render={<Button variant='secondary' className='rounded-full' />}><FolderIcon data-icon='inline-start' />Move to</DropdownMenuTrigger>
        <DropdownMenuContent align='center' side='top' className='w-52'>
          <DropdownMenuGroup>
            <DropdownMenuLabel>Add {count} to</DropdownMenuLabel>
            {[...collections, UNSORTED].map((c) => (
              <DropdownMenuCheckboxItem key={c} checked={false} onCheckedChange={() => onMove(c)}>
                <span aria-hidden className='size-3.5 flex-none rounded-md' style={{ background: collArt(c) }} />{c}
              </DropdownMenuCheckboxItem>
            ))}
          </DropdownMenuGroup>
        </DropdownMenuContent>
      </DropdownMenu>
      <Button variant='secondary' className='rounded-full' onClick={onDownload}><DownloadIcon data-icon='inline-start' />Download</Button>
      <Button className='rounded-full bg-destructive text-background hover:bg-destructive/85' onClick={onDelete}><DeleteIcon data-icon='inline-start' />Delete</Button>
    </motion.div>
  );
}

// ---------------- dropping many files ----------------
export type Upload = { done: number; total: number; current: string; big: boolean; size: number };
export function UploadCard({ u, onCancel }: { u: Upload; onCancel: () => void }) {
  const mb = (n: number) => `${(n / 1048576).toFixed(n > 10485760 ? 0 : 1)} MB`;
  return (
    <motion.div role='status' aria-live='polite'
      initial={{ opacity: 0, y: 24, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1, transition: spring }} exit={{ opacity: 0, y: 16, transition: quick }}
      className='fixed bottom-7 right-7 z-[79] flex w-[320px] flex-col gap-3 rounded-3xl bg-popover p-4 text-popover-foreground shadow-xl ring-1 ring-foreground/10'>
      <div className='flex items-center gap-3'>
        <span className='pd-heat-spinner flex size-9 flex-none items-center justify-center rounded-full bg-muted'><HeatLogo size={24} /></span>
        <span className='flex min-w-0 flex-1 flex-col'>
          <span className='text-sm font-semibold'>Saving <span key={u.done} className='pd-tick tabular-nums'>{Math.min(u.done + 1, u.total)}</span> of {u.total}</span>
          <span className='truncate text-xs text-muted-foreground' title={u.current}>{u.current}{u.big ? ` · ${mb(u.size)}, this one takes a moment` : ''}</span>
        </span>
        <Button variant='ghost' className='rounded-full' onClick={onCancel}>Cancel</Button>
      </div>
      <span className='relative h-1.5 overflow-hidden rounded-full bg-muted'>
        <motion.span className='absolute inset-y-0 left-0 rounded-full bg-[linear-gradient(90deg,var(--heat-1),var(--heat-2))]' initial={false} animate={{ width: `${(u.done / u.total) * 100}%` }} transition={soft} />
      </span>
    </motion.div>
  );
}

export function FolderAsk({ name, count, into, onYes, onNo }: { name: string; count: number; into: string | null; onYes: () => void; onNo: () => void }) {
  return (
    <Dialog open onOpenChange={(o) => { if (!o) onNo(); }}>
      <DialogContent showCloseButton={false} className='sm:max-w-[420px]'>
        <DialogHeader className='flex-row items-center gap-3'>
          <span className='flex size-12 flex-none items-center justify-center rounded-2xl bg-muted'><FolderIcon className='size-6' /></span>
          <div className='flex min-w-0 flex-col gap-1'>
            <DialogTitle className='truncate text-lg font-semibold'>Save {count} images from “{name}”?</DialogTitle>
            <DialogDescription>{into ? `They go into ${into}.` : 'They go into Unsorted, or the collection Pandora suggests.'} Other files in the folder are skipped.</DialogDescription>
          </div>
        </DialogHeader>
        <div className='flex justify-end gap-2'>
          <Button variant='outline' size='lg' className='rounded-full' onClick={onNo}>Cancel</Button>
          <Button size='lg' className='rounded-full' autoFocus onClick={onYes}>Save {count} images</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export { InfoIcon };
