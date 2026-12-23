// Gallery screens that sit around the main grid: settings, the library
// recovery screen, keyboard shortcuts, update and offline banners, the
// first-save tour, the card right-click menu and the multi-select bar.
import * as React from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  CheckIcon, CloseIcon, CopyIcon, DeleteIcon, DownloadIcon, ExternalIcon, FolderIcon, KeyboardIcon, LinkIcon,
  LocateIcon, NewFolderIcon, OfflineIcon, RestartIcon, ChevronRightIcon, ChevronDownIcon, SelectIcon, FolderOpenIcon2, InfoIcon, ZipIcon,
  BubbleIcon, ShelfIcon, ClipboardIcon, StarIcon, PinIcon, UnpinIcon, PaletteIcon, PowerOnIcon, ResetPositionIcon,
  PadlockIcon as MaskIcon, ShowIcon,
  PullCordIcon,
} from './icons';
import { useHelper } from './helper';
import { shown } from './secrets';
import { api, errText, relTime, UNSORTED, type Item, type Settings, type ShortcutKey, type Helper } from './api';
import { CollTile } from './CollectionPicker';
import { HeatLogo } from './HeatLogo';
import { KeyBand } from './GreekKey';
import { TimerPicker } from './trash';
import { UpdatePanel } from './updates';
import { WhatsNew } from './whatsNew';
import { HelperCards } from './HelperClip';
import { Kyma } from './kyma';
export { UpdateBanner } from './updates';
import { Mark } from './Mark';
import { Button } from '@/components/ui/button';
import { Kbd } from '@/components/ui/kbd';
import { Switch } from '@/components/ui/switch';
import { Separator } from '@/components/ui/separator';
import { PullCordSwitch } from './PullCordSwitch';
import { THEMES, getTheme, applyTheme, getContrast, applyContrast, getLite, applyLite, applyMode, useMode, type ThemeName } from './theme';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuLabel, DropdownMenuCheckboxItem, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { spring, soft, quick, base, menu, SUBMENU_GRACE } from './motion';
import { Roll } from './tag';
import { Reel, LearnChevron } from './kit';

type ToastFn = (t: { kind: 'ok' | 'bad' | 'info'; text: string; sub?: string; action?: string; act?: () => void; ms?: number }) => void;

const keys = (s: string) => s.split(/[+ ]/).filter(Boolean).join(' ');

// ---------------- settings ----------------
// The picture of the one you chose.
function QuickIcon() { const h = useHelper(); return h === 'mneme' ? <ShelfIcon /> : h === 'pyxis' ? <BubbleIcon /> : <ClipboardIcon />; }
// A page like the others: its categories sit in the sidebar, one opens at a time.
export type SettingsPage = 'library' | 'backup' | 'widget' | 'shortcuts' | 'look' | 'windows' | 'about';
export const SETTINGS_PAGES: { id: SettingsPage; name: string; sub: string; icon: React.ReactNode }[] = [
  { id: 'library', name: 'Library', sub: 'Where the box lives on this PC.', icon: <FolderIcon /> },
  { id: 'backup', name: 'Backup & Trash', sub: 'Keep a spare box, and decide how long Trash waits.', icon: <ZipIcon /> },
  { id: 'widget', name: 'Quick save', sub: 'How things get into the box: Bubble, Shelf, or only the keys.', icon: <QuickIcon /> },
  { id: 'shortcuts', name: 'Shortcuts', sub: 'Keys that work in the box and from any app.', icon: <KeyboardIcon /> },
  { id: 'look', name: 'Look', sub: 'Changes the greys, the buttons and the P.', icon: <PaletteIcon /> },
  { id: 'windows', name: 'Windows', sub: 'How Pandora starts with your PC.', icon: <PowerOnIcon /> },
  { id: 'about', name: 'About', sub: 'The box, what’s new, the tour and updates.', icon: <InfoIcon /> },
];

export function SettingsView({ page, onPage, showToast, onTour, onChanged }: {
  page: SettingsPage; onPage: (p: SettingsPage) => void; showToast: ToastFn; onTour: () => void; onChanged?: (s: Settings) => void;
}) {
  const [s, setS0] = React.useState<Settings | null>(null);
  const setS = (v: Settings) => { setS0(v); onChanged?.(v); };
  const [recording, setRecording] = React.useState<ShortcutKey | null>(null);
  const [keyErr, setKeyErr] = React.useState('');
  React.useEffect(() => { api.getSettings().then(setS); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const head = React.useRef<HTMLHeadingElement>(null);
  React.useEffect(() => { setRecording(null); setKeyErr(''); }, [page]);

  const [count, setCount] = React.useState<{ saves: number; colls: number; trash: number } | null>(null);
  const [gfx, setGfx] = React.useState<{ hardware: boolean; webgl: string; compositing: string } | null>(null);
  React.useEffect(() => { api.getGraphics?.().then(setGfx).catch(() => {}); }, []);
  React.useEffect(() => { api.getLibrary().then((l) => setCount({ saves: l.items.length, colls: l.collections.length, trash: l.trash?.length || 0 })).catch(() => {}); }, []);
  const [busy, setBusy] = React.useState<'' | 'backup' | 'restore'>('');
  const [trashOpen, setTrashOpen] = React.useState(false);
  const [keepOpen, setKeepOpen] = React.useState(false);
  const [theme, setTheme] = React.useState<ThemeName>(getTheme());
  const [contrast, setContrast] = React.useState(getContrast());
  const { mode, light } = useMode();
  const [lite, setLite] = React.useState(getLite());
  React.useEffect(() => { const on = (e: Event) => setTheme((e as CustomEvent).detail); window.addEventListener('pd-theme', on); return () => window.removeEventListener('pd-theme', on); }, []);
  const set = async (key: 'alwaysOnTop' | 'openAtLogin' | ShortcutKey | 'helper' | 'mnemeKeep' | 'autoBackup' | 'trashDays' | 'widgetLocked' | 'widgetCorner' | 'autoUpdate', v: boolean | string | number) => {
    try { setS(await api.setSetting(key, v)); setKeyErr(''); return true; }
    catch (e) { setKeyErr(errText(e)); return false; }
  };
  // Press the new shortcut while the field listens.
  React.useEffect(() => {
    if (!recording) return;
    const onKey = (e: KeyboardEvent) => {
      e.preventDefault(); e.stopPropagation();
      if (e.key === 'Escape') { setRecording(null); return; }
      if (['Control', 'Shift', 'Alt', 'Meta'].includes(e.key)) return;
      const k = e.key.length === 1 ? e.key.toUpperCase() : '';
      if (!k || !/[A-Z0-9]/.test(k) || !(e.ctrlKey || e.altKey)) { setKeyErr('Use Ctrl or Alt, plus a letter or number'); return; }
      const acc = [e.ctrlKey && 'Ctrl', e.altKey && 'Alt', e.shiftKey && 'Shift', k].filter(Boolean).join('+');
      set(recording, acc).then((ok) => { if (ok) { setRecording(null); showToast({ kind: 'ok', text: `${keyName(recording, s?.helper)}: ${keys(acc)}`, ms: 2600 }); } });
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [recording]); // eslint-disable-line react-hooks/exhaustive-deps
  // One rhythm everywhere: rows sit in rounded groups, 16px inside, one line
  // of muted text under each label, the control on the right.
  const group = (children: React.ReactNode, title?: string) => (
    <section className='flex flex-col gap-2'>
      {title && <h2 className='m-0 px-4 text-[13px] font-medium leading-5 text-muted-foreground'>{title}</h2>}
      <div className='flex flex-col divide-y divide-border/60 rounded-2xl bg-card border border-foreground/10'>{children}</div>
    </section>
  );
  const row = (t: string, d: React.ReactNode, control: React.ReactNode, id?: string) => (
    <div className='flex min-h-16 items-center gap-4 px-4 py-3'>
      <label htmlFor={id} className='flex min-w-0 flex-1 flex-col gap-0.5'>
        <span className='text-sm font-medium leading-5'>{t}</span>
        <span className='text-pretty text-sm leading-5 text-muted-foreground'>{d}</span>
      </label>
      {control}
    </div>
  );
  const path = (p: string) => <span className='truncate font-mono text-xs leading-5 text-muted-foreground' title={p}>{p}</span>;
  const current = SETTINGS_PAGES.find((p) => p.id === page)!;
  // A shortcut that works from any app: press the button, then the new keys.
  const keyRow = (k: ShortcutKey, note: string) => {
    const live = recording === k;
    return row(keyName(k, s?.helper),
      live && keyErr ? <span className='text-destructive'>{keyErr}</span> : live ? 'Press the new keys. Esc to cancel.' : s?.taken.includes(k) ? <span className='text-destructive'>Another app already uses this. Pick a new one.</span> : note,
      <span className='flex flex-none items-center gap-1'>
        {live && (k === 'saveShortcut' || k === 'copyShortcut') && s?.[k] && <Button variant='ghost' className='rounded-full' onClick={() => { setRecording(null); set(k, ''); }}>Turn off</Button>}
        <button type='button' aria-live='polite' title='Click, then press the new keys'
          onClick={() => { setRecording(live ? null : k); setKeyErr(''); }}
          className={`flex h-9 flex-none items-center gap-1 rounded-full border px-3 text-sm outline-none transition-colors focus-visible:ring-3 focus-visible:ring-ring/50 ${live ? 'border-primary bg-primary text-primary-foreground' : 'border-border hover:bg-muted'}`}>
          <span className='sr-only'>{keyName(k, s?.helper)}: </span>
          {live ? <span className='pd-pulse'>Press keys…</span> : s?.[k] ? <>{keys(s[k]).split(' ').map((x) => <Kbd key={x} className='h-6 min-w-6 px-1.5'>{x}</Kbd>)}<span className='ml-1.5 text-muted-foreground'>Change</span></> : <span className='text-muted-foreground'>Off. Set keys</span>}
        </button>
      </span>);
  };

  const body = (s: Settings): React.ReactNode => {
    switch (page) {
      case 'library': return <>
        {group(<>
          <div className='flex items-center gap-4 px-4 py-4'>
            <span className='flex size-10 flex-none items-center justify-center rounded-xl bg-muted'><FolderIcon className='size-5' /></span>
            <div className='flex min-w-0 flex-1 flex-col gap-0.5'>
              <span className='text-sm font-medium leading-5'>Library folder</span>
              {path(s.libraryPath)}
            </div>
            <Button variant='outline' className='rounded-full' onClick={() => api.openLibraryFolder()}>Open</Button>
            <Button variant='secondary' className='rounded-full' onClick={async () => {
              try { const r = await api.changeLibrary(); if (r) { setS(r); showToast({ kind: 'ok', text: 'Library moved', sub: 'Everything was copied. The old folder is kept as a backup.' }); } }
              catch (e) { showToast({ kind: 'bad', text: 'Couldn\'t use that folder', sub: errText(e) }); }
            }}>Change…</Button>
          </div>
        </>)}
        {count && <div className='grid grid-cols-3 gap-3'>
          {([['Saves', count.saves, null], ['Collections', count.colls, null], ['In Trash', count.trash, 'backup']] as const).map(([t, n, go]) => (
            <button key={t} type='button' disabled={!go} onClick={() => go && onPage(go)} className='flex flex-col gap-1 rounded-2xl bg-card px-4 py-3 text-left border border-foreground/10 outline-none transition-colors enabled:hover:bg-accent/60 focus-visible:ring-3 focus-visible:ring-ring/50'>
              <span className='font-heading text-2xl font-semibold leading-8'>{n}</span>
              <span className='text-sm text-muted-foreground'>{t}</span>
            </button>
          ))}
        </div>}
        <p className='m-0 px-4 text-sm leading-5 text-muted-foreground'>Plain files: <span className='text-foreground'>pandora.json</span> and an <span className='text-foreground'>images</span> folder. Put it in OneDrive to sync it.</p>
      </>;
      case 'backup': return <>
        {group(<>
          {row('Backup', s.lastBackup ? `Last backup ${relTime(s.lastBackup)}. The whole box in one .zip.` : 'The whole box in one .zip.',
            <div className='flex flex-none gap-2'>
              <Button variant='outline' className='rounded-full' disabled={!!busy} onClick={async () => {
                setBusy('restore');
                try { const r = await api.restoreLibrary(); if (r) { setS(await api.getSettings()); showToast({ kind: 'ok', text: `Restored ${r.count} ${r.count === 1 ? 'save' : 'saves'}`, sub: r.keptAt ? 'Your previous library is kept next to it.' : undefined, action: r.keptAt ? 'Show' : undefined, act: r.keptAt ? () => api.revealPath(r.keptAt!) : undefined, ms: 7000 }); } }
                catch (e) { showToast({ kind: 'bad', text: 'Couldn\'t restore that backup', sub: errText(e) }); }
                setBusy('');
              }}>{busy === 'restore' ? <span className='pd-pulse'>Restoring…</span> : 'Restore…'}</Button>
              <Button variant='secondary' className='rounded-full' disabled={!!busy} onClick={async () => {
                setBusy('backup');
                try { const r = await api.backupLibrary(); if (r) { setS(await api.getSettings()); showToast({ kind: 'ok', text: `Backed up ${r.count} ${r.count === 1 ? 'save' : 'saves'}`, sub: `${(r.bytes / 1048576).toFixed(1)} MB, one .zip file`, action: 'Show', act: () => api.revealPath(r.path), ms: 6000 }); } }
                catch (e) { showToast({ kind: 'bad', text: 'Couldn\'t back up', sub: errText(e) }); }
                setBusy('');
              }}>{busy === 'backup' ? <span className='pd-pulse'>Backing up…</span> : 'Back up now…'}</Button>
            </div>)}
          {row('Back up every week', <>Keeps the newest 4 in <span className='font-mono text-xs' title={s.backupDir}>{s.backupDir}</span></>,
            <Switch id='st-backup' checked={s.autoBackup} onCheckedChange={(v) => set('autoBackup', v)} />, 'st-backup')}
        </>, 'Backup')}
        {group(row('Empty Trash automatically', 'Deleted saves wait this long, then they’re gone.',
          <TimerPicker compact days={s.trashDays || 30} onPick={(d) => { setTrashOpen(false); set('trashDays', d).then((ok) => ok && showToast({ kind: 'ok', text: `Trash now empties after ${d} days`, ms: 2400 })); }} open={trashOpen} onOpenChange={setTrashOpen} />), 'Trash')}
      </>;
      case 'widget': { const mn = s.helper === 'mneme'; const keep = KEEPS.find(([h]) => h === s.mnemeKeep) || KEEPS[0]; return <>
        <HelperCards value={s.helper} onPick={(h) => set('helper', h)} />
        {mn ? group(<>
          {row('Show Shelf at the top', 'Off: the shortcuts still work.', <Switch id='st-corner' checked={s.widgetCorner !== false} onCheckedChange={(v) => set('widgetCorner', v)} />, 'st-corner')}
          {row('Keep clips for', 'After this they leave the Shelf. They always stay in Pandora.',
            <DropdownMenu open={keepOpen} onOpenChange={setKeepOpen}>
              <DropdownMenuTrigger render={<Button variant='outline' className='rounded-full' aria-label={`Keep clips for: ${keep[1]}`} />}>{keep[1]}<ChevronDownIcon data-icon='inline-end' /></DropdownMenuTrigger>
              <DropdownMenuContent align='end' className='w-44'><DropdownMenuGroup>
                {KEEPS.map(([h, label]) => <DropdownMenuCheckboxItem key={h} checked={h === s.mnemeKeep} onCheckedChange={() => { setKeepOpen(false); set('mnemeKeep', h); }}>{label}</DropdownMenuCheckboxItem>)}
              </DropdownMenuGroup></DropdownMenuContent>
            </DropdownMenu>)}
          {keyRow('mnemeShortcut', 'Works from any app.')}
        </>) : s.helper === 'none' ? group(<>
          {keyRow('saveShortcut', 'Saves what you already copied.')}
          {s.canCopy && keyRow('copyShortcut', 'Saves what you selected in any app, in one press.')}
          {keyRow('shortcut', 'Works from any app.')}
        </>) : group(<>
          {row('Show Bubble in the corner', 'Off: drop or paste straight into this window.', <Switch id='st-corner' checked={s.widgetCorner !== false} onCheckedChange={(v) => set('widgetCorner', v)} />, 'st-corner')}
          {row('Keep on top', 'Bubble stays above other windows.', <Switch id='st-top' checked={s.alwaysOnTop} onCheckedChange={(v) => set('alwaysOnTop', v)} />, 'st-top')}
          {row('Lock Bubble in place', 'Stops it being dragged by accident.', <Switch id='st-lock' checked={s.widgetLocked} onCheckedChange={(v) => set('widgetLocked', v)} />, 'st-lock')}
          {row('Lost Bubble?', 'Puts it back in the bottom-right corner.',
            <Button variant='outline' className='rounded-full' onClick={async () => { await api.resetWidgetPosition(); showToast({ kind: 'ok', text: 'Bubble is back in the corner', ms: 2400 }); }}><ResetPositionIcon data-icon='inline-start' />Reset position</Button>)}
        </>)}
        <p className='m-0 px-4 text-sm leading-5 text-muted-foreground'>Nothing is saved until you click, drop or press the shortcut.</p>
      </>; }
      case 'shortcuts': return <>
        {group(<>
          {keyRow('saveShortcut', s.helper === 'mneme' ? 'Goes straight onto your Shelf and into Pandora, from any app.' : 'Goes straight into Pandora from any app. No card opens.')}
          {s.canCopy && keyRow('copyShortcut', `Takes what you selected in any app and saves it ${s.helper === 'mneme' ? 'onto your Shelf and into Pandora' : s.helper === 'none' ? 'straight into Pandora' : 'into Bubble'}. Apps run as administrator don’t allow it.`)}
          {s.helper === 'mneme' ? keyRow('mnemeShortcut', 'Works from any app.') : keyRow('shortcut', 'Works from any app.')}
          <div className='flex h-12 items-center gap-3 px-4 text-sm font-medium'><span className='flex-1'>Snip a screenshot (Windows)</span><span className='flex gap-1'>{['Win', 'Shift', 'S'].map((k) => <Kbd key={k}>{k}</Kbd>)}</span></div>
        </>, 'Anywhere')}
        {shortcutGroups(s).slice(1).map(([g, rows]) => (
          <React.Fragment key={g}>{group(rows.map(([what, ks]) => (
            <div key={what} className='flex h-12 items-center gap-3 px-4 text-sm font-medium'>
              <span className='flex-1'>{what}</span>
              <span className='flex gap-1'>{ks.map((k) => <Combo key={k} k={k} />)}</span>
            </div>
          )), g)}</React.Fragment>
        ))}
      </>;
      case 'look': return <>
        {group(<>
          <div className='flex min-h-[124px] items-stretch gap-4 pl-4 pr-10'>
            <div className='flex min-w-0 flex-1 flex-col justify-center gap-0.5'>
              <span className='flex items-center gap-2 text-sm font-medium leading-5'><PullCordIcon className='size-4 text-muted-foreground' />Light or dark</span>
              <span className='text-sm leading-5 text-muted-foreground'>Pull the cord, or tap the bead.</span>
            </div>
            <PullCordSwitch label='Light mode' on={light} onChange={(v) => applyMode(v ? 'light' : 'dark')} />
          </div>
          {row('Match Windows', 'Follow your PC’s own light or dark setting.', <Switch id='st-mode' checked={mode === 'system'} onCheckedChange={(v) => applyMode(v ? 'system' : light ? 'light' : 'dark')} />, 'st-mode')}
        </>)}
        <div role='radiogroup' aria-label='Theme' className='grid grid-cols-2 gap-3 max-[760px]:grid-cols-1'>
          {THEMES.map((t) => (
            // each theme shows its own P, as in first-run setup; highlight only, no tick
            <Choice key={t.id} on={theme === t.id} name={t.name} note={t.note} onPick={() => { setTheme(t.id); applyTheme(t.id); }}>
              <span data-theme={t.id} className='relative flex h-36 w-full items-center justify-center self-stretch overflow-hidden rounded-xl border border-foreground/10 bg-background'>
                <HeatLogo size={56} theme={t.id} />
                <span className='absolute bottom-3 right-3 h-3 w-9 rounded-full bg-primary' />
              </span>
            </Choice>
          ))}
        </div>
        <p className='m-0 px-4 text-sm leading-5 text-muted-foreground'>Your saves stay exactly the same.</p>
        {group(<>{row('More contrast', 'Brighter text, edges and lines. Easier in a bright room.',
          <Switch id='st-contrast' checked={contrast} onCheckedChange={(v) => { setContrast(v); applyContrast(v); }} />, 'st-contrast')}
          {row('Fewer effects', 'Plain fades instead of the colour wave, metal buttons, glowing orb and heat text. Uses less memory and graphics power.',
          <Switch id='st-lite' checked={lite} onCheckedChange={(v) => { setLite(v); applyLite(v); }} />, 'st-lite')}</>)}
      </>;
      case 'windows': return <>
        {group(row('Start with Windows', s.helper === 'none' ? 'Pandora waits in the tray and your shortcuts work as soon as you sign in.' : `${s.helper === 'mneme' ? 'Shelf comes back to the top of your screen' : 'Bubble comes back to its corner'} when you sign in.`, <Switch id='st-login' checked={s.openAtLogin} onCheckedChange={(v) => set('openAtLogin', v)} />, 'st-login'))}
      </>;
      case 'about': return <>
        {group(<div className='flex items-center gap-4 px-4 py-4'>
          <HeatLogo size={44} />
          <div className='flex min-w-0 flex-1 flex-col gap-0.5'>
            <span className='flex items-center gap-1.5 font-heading text-base font-semibold'>Pandora <Reel value={s.version} cell={22} /></span>
            <span className='text-sm text-muted-foreground'>Keeps what catches your eye. Only on this PC.</span>
          </div>
        </div>)}
        {count && <div className='grid grid-cols-3 gap-2'>
          {([[count.saves, 'in the box'], [count.colls, count.colls === 1 ? 'collection' : 'collections'], [count.trash, 'in Trash']] as const).map(([n, label]) => (
            <div key={label} className='flex min-w-0 flex-col items-start gap-0.5 rounded-2xl border border-border bg-card px-3 pb-2.5 pt-3'>
              <Reel value={n.toLocaleString('en-US')} className='font-heading text-[26px] font-semibold text-foreground' />
              <span className='truncate text-xs text-muted-foreground'>{label}</span>
            </div>
          ))}
        </div>}
        {gfx && <div className='flex items-center justify-between gap-3 rounded-2xl border border-border bg-card px-3.5 py-3'>
          <div className='flex min-w-0 flex-col'><span className='text-sm font-medium'>Graphics</span><span className='text-xs text-muted-foreground'>{gfx.hardware ? 'Your graphics card draws Pandora.' : 'Drawn by the processor, so effects can feel heavy. Fewer effects, in Look, helps.'}</span></div>
          <span className='shrink-0 rounded-full bg-muted px-2.5 py-1 text-xs text-muted-foreground'>{gfx.hardware ? 'Hardware' : 'Software'}</span>
        </div>}
        <WhatsNew version={s.version} />
        <UpdatePanel auto={s.autoUpdate !== false} onAuto={(v) => set('autoUpdate', v)} />
        <div className='flex flex-col gap-3 px-1'>
          <KeyBand unit={10} className='text-foreground/15' />
          <p className='m-0 text-sm leading-5.5 text-muted-foreground'>In the myth, Pandora was given a jar, a <span className='text-foreground'>pithos</span>, and told never to open it. Out came everything, and one thing stayed inside: <span className='text-foreground'>Elpis</span>, hope. The themes are named after the story: <span className='text-foreground'>Pithos</span> the jar, <span className='text-foreground'>Elpis</span> hope, <span className='text-foreground'>Aphrodite</span> who gave her grace, <span className='text-foreground'>Hephaestus</span> who made her.</p>
        </div>
        {group(<>
          {row('First-save tour', 'Walks you through saving, once more.', <Button variant='outline' className='rounded-full' onClick={onTour}>Replay the tour<LearnChevron /></Button>)}
          {row('First-run setup', 'The welcome and the three steps, once more. Your saves stay where they are.', <Button variant='outline' className='rounded-full' onClick={async () => { await api.setSetting('setupDone', false); location.reload(); }}>Replay setup<LearnChevron /></Button>)}
          {row('Nothing leaves the box', 'No accounts, no uploads. Plain files on this PC.', <span />)}
        </>)}
      </>;
    }
  };

  return (
    <main className='pd-thin flex min-h-0 flex-1 flex-col overflow-y-auto overflow-x-hidden pb-14 pr-6 pt-10 [scrollbar-gutter:stable_both-edges]' aria-labelledby='st-title'>
      <div key={page} data-fold='mid' className='pd-section-in mx-auto flex w-full max-w-[720px] flex-none flex-col gap-6'>
        <header className='flex flex-col gap-0.5'>
          <h1 ref={head} id='st-title' tabIndex={-1} className='m-0 font-heading text-xl font-semibold leading-7 tracking-[-.5px] outline-none'>{current.name}</h1>
          <p className='m-0 text-pretty text-sm leading-5 text-muted-foreground'>{current.sub}</p>
        </header>
        {s && body(s)}
      </div>
    </main>
  );
}

const KEEPS: [number, string][] = [[24, '24 hours'], [168, '7 days'], [720, '30 days'], [0, 'Forever']];
const KEY_NAMES: Record<ShortcutKey, string> = { copyShortcut: 'Save what’s selected', saveShortcut: 'Save what I copied', shortcut: 'Show or hide Bubble', mnemeShortcut: 'Open Shelf' };
const keyName = (k: ShortcutKey, h?: Helper) => (h === 'none' && k === 'shortcut' ? 'Open Pandora' : KEY_NAMES[k]);

// A big pick with a picture: a theme, or Pyxis / Mneme.
function Choice({ on, name, note, onPick, children }: { on: boolean; name: string; note: string; onPick: () => void; children: React.ReactNode }) {
  return (
    <button type='button' role='radio' aria-checked={on} onClick={onPick}
      className={`flex min-w-0 flex-col gap-3 rounded-[20px] border p-2 pb-3.5 text-left outline-none transition-[border-color,background-color] duration-200 focus-visible:ring-3 focus-visible:ring-ring/50 ${on ? 'border-foreground/70 bg-accent' : 'border-foreground/10 hover:bg-accent/60'}`}>
      {children}
      <span className='flex min-w-0 flex-col gap-0.5 px-2'>
        <span className='text-sm font-semibold leading-5'>{name}</span>
        <span className='text-pretty text-[13px] leading-[18px] text-muted-foreground'>{note}</span>
      </span>
    </button>
  );
}

// Shared by Settings › Shortcuts and the ? sheet, so both always match.
// One cap per key; two ways to do the same thing sit a little apart.
const Combo = ({ k }: { k: string }) => <span className='flex gap-1 [&+&]:ml-2'>{k.split(' ').map((x) => <Kbd key={x}>{x}</Kbd>)}</span>;
export type ShortcutInfo = Pick<Settings, 'shortcut' | 'copyShortcut' | 'saveShortcut' | 'mnemeShortcut' | 'helper'>;
function shortcutGroups(s: ShortcutInfo): [string, [string, string[]][]][] {
  return [
    ['Anywhere', [...(s.copyShortcut ? [[keyName('copyShortcut', s.helper), [keys(s.copyShortcut)]] as [string, string[]]] : []), ...(s.saveShortcut ? [['Save what I copied', [keys(s.saveShortcut)]] as [string, string[]]] : []), s.helper === 'mneme' ? ['Open Shelf', [keys(s.mnemeShortcut)]] : [keyName('shortcut', s.helper), [keys(s.shortcut)]], ['Snip a screenshot (Windows)', ['Win Shift S']]]],
    ['Gallery', [['Search', ['/']], ['Paste into this window', ['Ctrl V']], ['Write a note', ['N']], ['This list', ['?']], ['Close whatever is open', ['Esc']], ['Settings', ['Ctrl ,']], ['Hide or show the sidebar', ['Ctrl B']], ['Bigger / smaller text', ['Ctrl +', 'Ctrl −']], ['Normal text size', ['Ctrl 0']]]],
    ['Selecting', [['Add or remove a save', ['Ctrl Click']], ['Select a range', ['Shift Click']], ['Select everything shown', ['Ctrl A']], ['Delete selected', ['Delete']]]],
    ['A save', [['Previous / next', ['←', '→']], ['Change collections', ['L']], ['Comment on a part', ['C']], ['Copy the image', ['Ctrl C']], ['Delete', ['Delete']]]],
    ...(s.helper === 'none' ? [] : [s.helper === 'mneme' ? ['Shelf', [['Save what you copied', ['Ctrl V']], ['Copy one of the first nine clips', ['Ctrl 1–9']], ['Preview a clip', ['Space']], ['Select several', ['Ctrl Click']], ['Close', ['Esc']]]] : ['Bubble', [['Paste in', ['Ctrl V']], ['Save', ['Enter']], ['Close', ['Esc']]]]] as [string, [string, string[]][]][]),
  ];
}

// ---------------- library folder missing ----------------
export function LibraryMissing({ path, onResolved }: { path: string; onResolved: () => void }) {
  const [err, setErr] = React.useState('');
  const [busy, setBusy] = React.useState(false);
  return (
    <section aria-labelledby='lm-title' className='pd-rise flex w-full min-w-0 flex-col items-center gap-6 px-6 pb-10 pt-[88px] text-center'>
      <span className='relative grid size-28 place-items-center rounded-full bg-muted'>
        <FolderIcon className='size-11 text-muted-foreground' />
        <span className='absolute -bottom-1 -right-1 flex size-10 items-center justify-center rounded-full bg-background ring-4 ring-background'>
          <span className='flex size-9 items-center justify-center rounded-full bg-destructive/15 text-destructive'><LocateIcon className='size-4.5' /></span>
        </span>
      </span>
      <div className='flex w-full min-w-0 flex-col items-center gap-2.5'>
        <h2 id='lm-title' className='m-0 max-w-full text-balance text-3xl font-semibold tracking-tight'>Pandora can't find your library</h2>
        <p className='m-0 max-w-[520px] text-sm leading-5.5 text-muted-foreground'>It used to be here, but the folder is gone. It may have been moved, renamed or deleted. Your saves are safe as long as that folder still exists somewhere.</p>
        <code title={path} className='mt-1 max-w-full whitespace-normal break-all rounded-xl bg-muted px-3 py-1.5 font-mono text-xs text-foreground'>{path}</code>
      </div>
      <div className='flex flex-wrap justify-center gap-3'>
        <Button size='lg' className='h-11 rounded-full px-5' disabled={busy} onClick={async () => {
          setBusy(true); setErr('');
          try { if (await api.locateLibrary()) onResolved(); } catch (e) { setErr(errText(e)); } finally { setBusy(false); }
        }}><LocateIcon data-icon='inline-start' />Find the folder…</Button>
        <Button variant='outline' size='lg' className='h-11 rounded-full px-5' onClick={async () => { await api.startNewLibrary(); onResolved(); }}><NewFolderIcon data-icon='inline-start' />Start a new library</Button>
      </div>
      {err && <p role='alert' className='m-0 max-w-[460px] text-sm text-destructive'>{err}</p>}
      <ol className='pd-fit-grid m-0 w-full max-w-[720px] list-none p-0 text-left [--pd-col:190px] [--pd-cols:3]'>
        {[
          ['Check the Recycle Bin', 'Restore the Pandora folder if it’s there.'],
          ['Moved it yourself?', 'Click Find the folder and pick the one with pandora.json inside.'],
          ['Starting over?', 'A new, empty library is made. The old one isn’t touched.'],
        ].map(([t, d], k) => (
          <li key={t} className='flex flex-col gap-1.5 rounded-2xl bg-card p-4 border border-foreground/10'>
            <span className='flex size-7 items-center justify-center rounded-full bg-muted text-sm font-semibold'>{k + 1}</span>
            <span className='text-sm font-semibold'>{t}</span>
            <span className='text-sm leading-5 text-muted-foreground'>{d}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}

// ---------------- keyboard shortcuts (press ?) ----------------
export function ShortcutsSheet({ open, onOpenChange, keys: k }: { open: boolean; onOpenChange: (o: boolean) => void; keys: ShortcutInfo }) {
  const groups = shortcutGroups(k);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className='sm:max-w-[min(720px,calc(100%-2rem))]'>
        <DialogHeader>
          <DialogTitle className='flex items-center gap-2.5 text-xl font-semibold'><KeyboardIcon className='size-5' />Keyboard shortcuts</DialogTitle>
          <DialogDescription>Press <Kbd>?</Kbd> any time to bring this back.</DialogDescription>
        </DialogHeader>
        <div className='pd-chips-in pd-fit-grid [--pd-col:280px] [--pd-gap:2rem] gap-y-5'>
          {groups.map(([g, rows]) => (
            <section key={g} className='flex flex-col'>
              <h3 className='m-0 pb-1.5 text-[13px] font-medium leading-5 text-muted-foreground'>{g}</h3>
              {rows.map(([what, ks]) => (
                <div key={what} className='flex min-h-9 items-center gap-3 border-b border-divider py-1.5 text-sm last:border-0'>
                  <span className='min-w-0 flex-1'>{what}</span>
                  <span className='flex flex-none gap-1'>{ks.map((k) => <Combo key={k} k={k} />)}</span>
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
export function OfflineBanner({ onClose }: { onClose: () => void }) {
  return (
    <motion.div role='status' initial={{ opacity: 0, y: -12, height: 0 }} animate={{ opacity: 1, y: 0, height: 'auto', transition: soft }} exit={{ opacity: 0, y: -8, height: 0, transition: quick }} className='overflow-hidden'>
      <div className='flex items-center gap-3 rounded-2xl bg-muted/70 py-2 pl-3 pr-2 border border-foreground/10'>
        <span className='flex size-8 flex-none items-center justify-center rounded-full bg-background'><OfflineIcon className='size-4' /></span>
        <span className='flex min-w-0 flex-1 flex-col'>
          <span className='text-sm font-semibold'>You're offline</span>
          <span className='text-pretty text-xs text-muted-foreground'>Pictures, videos and sounds save as usual. Links save without a picture until you're back online.</span>
        </span>
        <Button variant='ghost' size='icon' className='rounded-full text-muted-foreground' aria-label='Dismiss' onClick={onClose}><CloseIcon /></Button>
      </div>
    </motion.div>
  );
}

// ---------------- three-step tour ----------------
// sel finds the thing to point at; box (optional) picks the outline around it
// that people actually see, e.g. the whole search bar rather than its button.
type TourStep = { sel: string; box?: string; title: string; body: React.ReactNode; action?: [string, () => void] };
const tourFor = (k: ShortcutInfo): TourStep[] => [
  k.helper === 'mneme' ? { sel: '[data-tour="widget"]', title: 'Shelf is your quick save', body: <>It waits at the top edge of your screen. {k.copyShortcut ? <>Select something and press <Kbd>{keys(k.copyShortcut)}</Kbd> to save it straight away. </> : k.saveShortcut ? <>Copy something and press <Kbd>{keys(k.saveShortcut)}</Kbd> to save it straight away. </> : 'Pull it down and drop something on it. '}Your latest clips stay on it, ready to use again.</>, action: ['Show me Shelf', () => api.showWidget()] }
    : k.helper === 'none' ? { sel: '[data-tour="widget"]', title: 'Your keys are your quick save', body: <>{k.copyShortcut ? <>Select something in any app and press <Kbd>{keys(k.copyShortcut)}</Kbd>. It’s copied and saved in one go. </> : null}{k.saveShortcut ? <><Kbd>{keys(k.saveShortcut)}</Kbd> saves what you already copied.</> : null}{!k.copyShortcut && !k.saveShortcut ? 'Pick them in Settings, Shortcuts.' : null}</> }
    : { sel: '[data-tour="widget"]', title: 'The P is your quick save', body: <>It sits in the corner of your screen. {k.copyShortcut ? <>Select something and press <Kbd>{keys(k.copyShortcut)}</Kbd> to save it straight away. </> : k.saveShortcut ? <>Copy something and press <Kbd>{keys(k.saveShortcut)}</Kbd> to save it straight away. </> : null}Click the P to pick where it goes.</>, action: ['Show me the P', () => api.showWidget()] },
  { sel: '[aria-label="Add to Pandora"]', title: 'Or paste right here', body: <>Press <Kbd>Ctrl V</Kbd> anywhere in the gallery, paste a link below, or drop images in. With a collection open, saves go straight into it.</> },
  { sel: '[data-pd="search"]', box: '[data-slot="input-group"]', title: 'Find it again in seconds', body: <>Search reads titles and the words inside your screenshots. Press <Kbd>/</Kbd> to start, or filter by colour, app and collection.</> },
];

const EDGE = 12; // nothing in the tour gets closer than this to the window edge
const PAD = 6;   // gap between the highlighted thing and the ring

export function Tour({ step, keys: k, onStep, onDone }: { step: number; keys: ShortcutInfo; onStep: (n: number) => void; onDone: () => void }) {
  // Last step: Kyma crosses the card from the button, then the tour closes.
  const [finishing, setFinishing] = React.useState(false);
  const gotItRef = React.useRef<HTMLButtonElement>(null);
  const TOUR = tourFor(k);
  const last = step >= TOUR.length - 1;
  const finish = () => {
    if (finishing) return;
    if (document.documentElement.dataset.lite !== undefined || matchMedia('(prefers-reduced-motion: reduce)').matches) { onDone(); return; }
    setFinishing(true); window.setTimeout(onDone, 1500); // the wave runs ~1.4 s
  };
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
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onDone(); if (e.key === 'ArrowRight' || e.key === 'Enter') { e.preventDefault(); step < TOUR.length - 1 ? onStep(step + 1) : finish(); } };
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
      <motion.div ref={cardRef} className='fixed left-0 top-0 flex w-[360px] flex-col gap-3 rounded-3xl bg-popover p-6 text-popover-foreground shadow-xl border ring-1 ring-black/50 border-foreground/10'
        initial={{ x: Math.round(card.left), y: Math.round(card.top) + 8, opacity: 0, scale: 0.97 }}
        animate={{ x: Math.round(card.left), y: Math.round(card.top), opacity: 1, scale: 1 }} transition={spring}>
        <Kyma play={finishing} from='button' sourceEl={() => gotItRef.current} outcome='saved' className='-m-6 rounded-3xl bg-popover p-6' row='flex flex-col gap-3'>
        <AnimatePresence mode='popLayout' initial={false}>
          <motion.div key={step} className='flex flex-col gap-3'
            initial={{ opacity: 0, filter: 'blur(4px)' }} animate={{ opacity: 1, filter: 'blur(0px)', transition: base }} exit={{ opacity: 0, filter: 'blur(4px)', transition: quick }}>
            <span className='flex items-center gap-2 text-xs font-medium text-muted-foreground'><span className='text-highlight'><Mark size={12} /></span>Step {step + 1} of {TOUR.length}</span>
            <h2 className='m-0 font-heading text-lg font-semibold'>{t.title}</h2>
            <p className='m-0 text-sm leading-5.5 text-muted-foreground'>{t.body}</p>
            {t.action && <Button variant='secondary' className='self-start rounded-full' onClick={t.action[1]}>{t.action[0]}</Button>}
          </motion.div>
        </AnimatePresence>
        <div className='mt-3 flex items-center gap-2 border-t border-divider pt-4'>
          <span className='flex flex-1 gap-1.5' aria-hidden>{TOUR.map((_, k) => <span key={k} className={`h-1.5 rounded-full transition-all duration-300 ${k === step ? 'w-5 bg-foreground' : 'w-1.5 bg-foreground/25'}`} />)}</span>
          {step < TOUR.length - 1 && <Button variant='ghost' className='rounded-full text-muted-foreground' onClick={onDone}>Skip</Button>}
          <Button ref={gotItRef} className='rounded-full' autoFocus onClick={() => (last ? finish() : onStep(step + 1))}>{last ? 'Got it' : <>Next<LearnChevron /></>}</Button>
        </div>
        </Kyma>
      </motion.div>
    </div>
  );
}

// ---------------- right-click menu on a card ----------------
export function CardMenu({ it, x, y, collections, onClose, onOpen, onCopy, onToggleColl, onDownload, onSelect, onPin, shelf, many, onDelete }: {
  it: Item; x: number; y: number; collections: string[]; onClose: () => void; onOpen: () => void; onCopy: () => void;
  onToggleColl: (name: string, on: boolean) => void; onDownload: () => void; onSelect: () => void; onPin: () => void; onDelete: () => void;
  /** on the Shelf's page: pinning there, and taking it off the Shelf */ shelf?: { on: boolean; pin: () => void; off?: () => void; /** on the floating Shelf, where Enter copies and Del only takes it off */ here?: boolean };
  /** a card of several: what applies to all of them */ many?: Item[];
}) {
  const ref = React.useRef<HTMLDivElement>(null);
  const its = many || [it], set = its.length > 1, masked = its.every((i) => i.masked);
  const [back] = React.useState(() => document.activeElement as HTMLElement | null); // where focus was when it opened
  const [sub, setSub] = React.useState(false);
  const [pos, setPos] = React.useState({ left: x, top: y, origin: '0% 0%' });
  // The collections submenu opens on whichever side has room, and never runs
  // past the bottom of the window (it scrolls when the list is long).
  const subRef = React.useRef<HTMLDivElement>(null);
  const grace = React.useRef(0);
  React.useEffect(() => () => window.clearTimeout(grace.current), []);
  const [subFit, setSubFit] = React.useState<{ left: boolean; shift: number; dx: number; max: number }>({ left: false, shift: 0, dx: 0, max: 9999 });
  React.useLayoutEffect(() => {
    if (!sub) return;
    const fit = () => {
      const el = subRef.current; const host = el?.parentElement?.getBoundingClientRect(); if (!el || !host) return;
      const W = document.documentElement.clientWidth, H = window.innerHeight, w = el.offsetWidth;
      const left = host.right + 6 + w > W - 8 && host.left - 6 - w >= 8 ? true : host.right + 6 + w > W - 8 ? host.left > W - host.right : false;
      const max = H - 16; const h = Math.min(el.scrollHeight + 2, max); // + its border
      const shift = Math.min(0, H - 8 - (host.top - 5 + h));
      // no room on either side (a very narrow window): slide it in over the menu
      const dx = left ? Math.max(0, 8 - (host.left - 6 - w)) : Math.min(0, W - 8 - (host.right + 6 + w));
      setSubFit((o) => (o.left === left && o.shift === shift && o.dx === dx && o.max === max ? o : { left, shift, dx, max }));
    };
    fit(); const raf = requestAnimationFrame(fit);
    return () => cancelAnimationFrame(raf);
  }, [sub]);
  React.useLayoutEffect(() => {
    // offsetWidth/Height: the size without the opening scale animation
    const el = ref.current; if (!el) return; const r = { width: el.offsetWidth, height: el.offsetHeight };
    const flipX = x + r.width > document.documentElement.clientWidth - 8, flipY = y + r.height > window.innerHeight - 8;
    const clampX = (v: number) => Math.max(8, Math.min(v, document.documentElement.clientWidth - 8 - r.width)), clampY = (v: number) => Math.max(8, Math.min(v, window.innerHeight - 8 - r.height));
    setPos({ left: clampX(flipX ? x - r.width : x), top: clampY(flipY ? y - r.height : y), origin: `${flipX ? '100%' : '0%'} ${flipY ? '100%' : '0%'}` });
    (ref.current?.querySelector('[role="menuitem"]') as HTMLElement | null)?.focus();
    // Keyboard users land back on the card they opened it from.
    return () => { if (back && back.isConnected && (!document.activeElement || document.activeElement === document.body || ref.current?.contains(document.activeElement))) back.focus({ preventScroll: true }); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  React.useEffect(() => {
    const away = (e: Event) => { if (!ref.current?.contains(e.target as Node)) onClose(); };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === 'Tab') { e.preventDefault(); onClose(); return; }
      if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) return;
      e.preventDefault();
      const items = [...(ref.current?.querySelectorAll<HTMLElement>('[role="menuitem"],[role="menuitemcheckbox"]') || [])];
      const k = items.indexOf(document.activeElement as HTMLElement);
      const to = e.key === 'Home' ? 0 : e.key === 'End' ? items.length - 1 : (k + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length;
      items[to]?.focus();
    };
    document.addEventListener('pointerdown', away, true); document.addEventListener('keydown', onKey); window.addEventListener('blur', onClose); window.addEventListener('scroll', away, true); // its own long list may scroll
    return () => { document.removeEventListener('pointerdown', away, true); document.removeEventListener('keydown', onKey); window.removeEventListener('blur', onClose); window.removeEventListener('scroll', away, true); };
  });
  const item = 'flex h-9 w-full items-center gap-2.5 rounded-xl px-2.5 text-sm outline-none hover:bg-foreground/10 focus-visible:bg-foreground/10';
  const act = (fn: () => void) => () => { fn(); onClose(); };
  return (
    <motion.div ref={ref} role='menu' aria-label={`Actions for ${shown(it, it.title) || 'save'}`}
      variants={menu} initial='initial' animate='animate' exit='exit'
      style={{ left: pos.left, top: pos.top, transformOrigin: pos.origin }}
      className='fixed z-[75] flex w-60 flex-col rounded-2xl bg-popover p-1 text-popover-foreground shadow-xl border ring-1 ring-black/50 border-foreground/10 '>
      <button type='button' role='menuitem' className={item} onClick={act(onOpen)}><ExternalIcon className='size-4 text-muted-foreground' /><span className='flex-1 text-left'>Open</span>{!shelf?.here && <Kbd>Enter</Kbd>}</button>
      <button type='button' role='menuitem' className={item} onClick={act(onCopy)}><CopyIcon className='size-4 text-muted-foreground' /><span className='flex-1 text-left'>{set ? 'Copy all' : it.media ? `Copy ${it.media}` : it.image ? 'Copy image' : it.kind === 'note' ? 'Copy text' : 'Copy link'}</span><Kbd>Ctrl C</Kbd></button>
      {!set && it.url && it.image && <button type='button' role='menuitem' className={item} onClick={act(() => { navigator.clipboard?.writeText(it.url!); })}><LinkIcon className='size-4 text-muted-foreground' /><span className='flex-1 text-left'>Copy link</span></button>}
      {shelf && <button type='button' role='menuitem' className={item} onClick={act(shelf.pin)}><StarIcon className={`size-4 text-muted-foreground ${shelf.on ? '[&_path]:fill-current' : ''}`} /><span className='flex-1 text-left'>{shelf.on ? 'Unpin from the Shelf' : 'Pin on the Shelf'}</span></button>}
      {shelf?.off && <button type='button' role='menuitem' className={item} onClick={act(shelf.off)}><CloseIcon className='size-4 text-muted-foreground' /><span className='flex-1 text-left'>Take off the Shelf</span>{shelf.here && <Kbd>Del</Kbd>}</button>}
      {!shelf && <button type='button' role='menuitem' className={item} onClick={act(onPin)}>{it.pinned ? <UnpinIcon className='size-4 text-muted-foreground' /> : <PinIcon className='size-4 text-muted-foreground' />}<span className='flex-1 text-left'>{it.pinned ? 'Unpin' : 'Pin to the top'}</span></button>}
      <div className='relative' onMouseEnter={() => { window.clearTimeout(grace.current); setSub(true); }} onMouseLeave={() => { grace.current = window.setTimeout(() => setSub(false), SUBMENU_GRACE); }}>
        <button type='button' role='menuitem' aria-haspopup='menu' aria-expanded={sub} className={item} onClick={() => setSub(!sub)} onKeyDown={(e) => { if (e.key === 'ArrowRight') { setSub(true); window.setTimeout(() => (ref.current?.querySelector('[role="menuitemcheckbox"]') as HTMLElement | null)?.focus(), 0); } }}>
          <FolderIcon className='size-4 text-muted-foreground' /><span className='flex-1 text-left'>Move to</span><ChevronRightIcon className='size-4 text-muted-foreground' />
        </button>
        <AnimatePresence>
          {sub && (
            <motion.div ref={subRef} role='menu' aria-label='Collections' variants={menu} initial='initial' animate='animate' exit='exit'
              style={{ transformOrigin: subFit.left ? '100% 0%' : '0% 0%', marginTop: subFit.shift, marginLeft: subFit.left ? undefined : subFit.dx, marginRight: subFit.left ? -subFit.dx : undefined, maxHeight: subFit.max }}
              className={`pd-thin absolute top-[-5px] flex w-52 flex-col overflow-y-auto [&>*]:flex-none rounded-2xl bg-popover p-1 shadow-xl border ring-1 ring-black/50 border-foreground/10  ${subFit.left ? 'right-[calc(100%+6px)]' : 'left-[calc(100%+6px)]'}`}
              onKeyDown={(e) => { if (e.key === 'ArrowLeft') { setSub(false); (ref.current?.querySelector('[aria-haspopup]') as HTMLElement | null)?.focus(); } }}>
              {collections.map((c) => {
                const on = its.every((i) => i.collections.includes(c));
                return (
                  <button key={c} type='button' role='menuitemcheckbox' aria-checked={on} className={item} onClick={() => onToggleColl(c, !on)}>
                    <CollTile name={c} /><span className='min-w-0 flex-1 truncate text-left'>{c}</span>{on && <CheckIcon className='size-4 flex-none' />}
                  </button>
                );
              })}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
      {!set && (it.image || it.media) && <button type='button' role='menuitem' className={item} onClick={act(onDownload)}><DownloadIcon className='size-4 text-muted-foreground' /><span className='flex-1 text-left'>Download</span></button>}
      {!set && (it.image || it.media) && <button type='button' role='menuitem' className={item} onClick={act(() => api.revealItem(it.id))}><FolderOpenIcon2 className='size-4 text-muted-foreground' /><span className='flex-1 text-left'>Show in folder</span></button>}
      <button type='button' role='menuitem' className={item} onClick={act(() => { if (masked) askUnmask(its.map((i) => i.id)); else for (const i of its) void api.updateItem(i.id, { masked: true }); })}>{masked ? <ShowIcon className='size-4 text-muted-foreground' /> : <MaskIcon className='size-4 text-muted-foreground' />}<span className='flex-1 text-left'>{masked ? 'Stop masking' : 'Mask'}</span></button>
      <button type='button' role='menuitem' className={item} onClick={act(onSelect)}><SelectIcon className='size-4 text-muted-foreground' /><span className='flex-1 text-left'>Select</span><Kbd>Ctrl Click</Kbd></button>
      <Separator className='-mx-1 my-1 data-horizontal:w-auto' />
      <button type='button' role='menuitem' className={`${item} text-destructive hover:bg-destructive/15 focus-visible:bg-destructive/15`} onClick={act(onDelete)}><DeleteIcon className='size-4' /><span className='flex-1 text-left'>Delete</span>{!shelf?.here && <Kbd>Del</Kbd>}</button>
    </motion.div>
  );
}

// ---------------- several selected ----------------
// In the middle of the whole window, like dialogs and toasts; the width keeps it off the icon strip.
export function SelectionBar({ count, total, collections, allMasked, onMove, onMask, onCopy, onDownload, onDelete, onAll, onClear, allPinned, onPin, onShelf }: {
  count: number; total: number; collections: string[]; allMasked: boolean; onMove: (name: string) => void; onMask: () => void; onCopy: () => void; onDownload: () => void; onDelete: () => void; onAll: () => void; onClear: () => void; allPinned: boolean; onPin: () => void; /** on the Shelf's page: collections are tags, and pins are the Shelf's */ onShelf?: boolean;
}) {
  return (
    <motion.div role='toolbar' aria-label={`${count} selected`}
      initial={{ opacity: 0, y: 32, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1, transition: spring }} exit={{ opacity: 0, y: 24, scale: 0.97, transition: quick }}
      className='fixed inset-x-0 bottom-7 z-[39] mx-auto flex w-fit max-w-[calc(100%-136px)] max-[720px]:max-w-[calc(100%-48px)] items-center gap-1.5 overflow-x-auto rounded-full [scrollbar-width:none] [&>*]:flex-none bg-popover py-1.5 pl-2 pr-1.5 text-popover-foreground shadow-xl border ring-1 ring-black/50 border-foreground/10 '>
      <Button variant='ghost' size='icon' className='rounded-full text-muted-foreground' aria-label='Clear selection' onClick={onClear}><CloseIcon /></Button>
      <span className='pr-2 text-sm font-semibold tabular-nums'><Roll n={count} /> selected</span>
      {count < total && <Button variant='ghost' className='rounded-full text-muted-foreground' onClick={onAll}><span><span className='max-[720px]:sr-only'>Select </span><span className='inline-block max-[720px]:first-letter:uppercase'>all</span> {total}</span></Button>}
      <Separator orientation='vertical' className='mx-1 h-6' />
      <DropdownMenu>
        <DropdownMenuTrigger render={<Button variant='secondary' className='rounded-full max-[1060px]:px-2.5!' title={onShelf ? 'Tag them' : 'Move to'} />}><FolderIcon data-icon='inline-start' /><span className='max-[1060px]:sr-only'>{onShelf ? 'Tag' : 'Move to'}</span></DropdownMenuTrigger>
        <DropdownMenuContent align='center' side='top' className='w-52'>
          <DropdownMenuGroup>
            <DropdownMenuLabel>Add {count} to</DropdownMenuLabel>
            {[...collections, UNSORTED].map((c) => (
              <DropdownMenuCheckboxItem key={c} checked={false} onCheckedChange={() => onMove(c)}>
                <CollTile name={c} />{c}
              </DropdownMenuCheckboxItem>
            ))}
          </DropdownMenuGroup>
        </DropdownMenuContent>
      </DropdownMenu>
      <Button variant='secondary' className='rounded-full max-[1060px]:px-2.5!' title={onShelf ? (allPinned ? 'Unpin from the Shelf' : 'Pin on the Shelf') : allPinned ? 'Unpin' : 'Pin to the top'} onClick={onPin}>{allPinned ? <UnpinIcon data-icon='inline-start' /> : <PinIcon data-icon='inline-start' />}<span className='max-[1060px]:sr-only'>{allPinned ? 'Unpin' : 'Pin'}</span></Button>
      <Button variant='secondary' className='rounded-full max-[1060px]:px-2.5!' title={allMasked ? 'Stop masking' : 'Mask'} onClick={onMask}>{allMasked ? <ShowIcon data-icon='inline-start' /> : <MaskIcon data-icon='inline-start' />}<span className='max-[1060px]:sr-only'>{allMasked ? 'Stop masking' : 'Mask'}</span></Button>
      <Button variant='secondary' className='rounded-full max-[1060px]:px-2.5!' title='Copy together (Ctrl C): pictures paste as files, words as text' onClick={onCopy}><CopyIcon data-icon='inline-start' /><span className='max-[1060px]:sr-only'>Copy</span></Button>
      <Button variant='secondary' className='rounded-full max-[1060px]:px-2.5!' title='Download' onClick={onDownload}><DownloadIcon data-icon='inline-start' /><span className='max-[1060px]:sr-only'>Download</span></Button>
      <Button className='rounded-full bg-destructive text-background hover:bg-destructive/85 max-[720px]:px-2.5!' title='Delete' onClick={onDelete}><DeleteIcon data-icon='inline-start' /><span className='max-[720px]:sr-only'>Delete</span></Button>
    </motion.div>
  );
}

// ---------------- unmasking asks first ----------------
// Anything that stops masking a save for good goes through here (card menu, details, the selection bar).
// A quick Show in details is only a peek and doesn't ask.
let unmaskListener: ((ids: string[]) => void) | null = null;
export function askUnmask(ids: string[]) { if (ids.length) unmaskListener?.(ids); }

export function UnmaskAsk({ showToast, onOpen }: { showToast: ToastFn; onOpen?: (on: boolean) => void }) {
  const [ids, setIds] = React.useState<string[] | null>(null);
  React.useEffect(() => { if (!ids) return; onOpen?.(true); return () => onOpen?.(false); }, [!!ids]); // eslint-disable-line react-hooks/exhaustive-deps
  React.useEffect(() => { unmaskListener = setIds; return () => { if (unmaskListener === setIds) unmaskListener = null; }; }, []);
  const n = ids?.length || 0;
  const yes = async () => {
    const list = ids || []; setIds(null);
    for (const id of list) await api.updateItem(id, { masked: false });
    showToast({ kind: 'ok', text: n === 1 ? 'No longer masked' : `${n} saves no longer masked`, sub: 'Mask it again any time from its menu', ms: 2600 });
  };
  return (
    <Dialog open={!!ids} onOpenChange={(o) => { if (!o) setIds(null); }}>
      <DialogContent showCloseButton={false} className='sm:max-w-[420px]'>
        <DialogHeader className='flex-row items-center gap-3'>
          <span className='flex size-12 flex-none items-center justify-center rounded-2xl bg-muted'><ShowIcon className='size-6' /></span>
          <div className='flex min-w-0 flex-col gap-1'>
            <DialogTitle className='text-xl font-semibold'>{n === 1 ? 'Unmask this save?' : `Unmask ${n} saves?`}</DialogTitle>
            <DialogDescription>{n === 1 ? 'Its text and picture show again for anyone who can see your screen, and its words turn up in search.' : 'Their text and pictures show again for anyone who can see your screen, and their words turn up in search.'}</DialogDescription>
          </div>
        </DialogHeader>
        <div className='flex justify-end gap-2'>
          <Button variant='outline' size='lg' className='rounded-full' autoFocus onClick={() => setIds(null)}>Keep masked</Button>
          <Button size='lg' className='rounded-full' onClick={yes}>Unmask</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

// Showing a masked save (a peek that hides again) asks first too.
let revealListener: ((go: () => void) => void) | null = null;
export function askReveal(go: () => void) { if (revealListener) revealListener(go); else go(); }

/** A window that asks in its own way (the Shelf) hands over what does it. */
export function askRevealWith(fn: ((go: () => void) => void) | null) { revealListener = fn; }

export function RevealAsk() {
  const [go, setGo] = React.useState<null | (() => void)>(null);
  React.useEffect(() => { revealListener = (fn) => setGo(() => fn); return () => { revealListener = null; }; }, []);
  return (
    <Dialog open={!!go} onOpenChange={(o) => { if (!o) setGo(null); }}>
      <DialogContent showCloseButton={false} className='sm:max-w-[420px]'>
        <DialogHeader className='flex-row items-center gap-3'>
          <span className='flex size-12 flex-none items-center justify-center rounded-2xl bg-muted'><ShowIcon className='size-6' /></span>
          <div className='flex min-w-0 flex-col gap-1'>
            <DialogTitle className='text-xl font-semibold'>Show this save?</DialogTitle>
            <DialogDescription>Anyone who can see your screen will see it. It hides again when you move on.</DialogDescription>
          </div>
        </DialogHeader>
        <div className='flex justify-end gap-2'>
          <Button variant='outline' size='lg' className='rounded-full' autoFocus onClick={() => setGo(null)}>Keep hidden</Button>
          <Button size='lg' className='rounded-full' onClick={() => { const f = go; setGo(null); f?.(); }}>Show</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

// ---------------- dropping many files ----------------
export function FolderAsk({ name, count, into, onYes, onNo }: { name: string; count: number; into: string | null; onYes: () => void; onNo: () => void }) {
  return (
    <Dialog open onOpenChange={(o) => { if (!o) onNo(); }}>
      <DialogContent showCloseButton={false} className='sm:max-w-[420px]'>
        <DialogHeader className='flex-row items-center gap-3'>
          <span className='flex size-12 flex-none items-center justify-center rounded-2xl bg-muted'><FolderIcon className='size-6' /></span>
          <div className='flex min-w-0 flex-col gap-1'>
            <DialogTitle className='text-xl font-semibold [overflow-wrap:anywhere]'>Save {count} {count === 1 ? 'file' : 'files'} from “{name}”?</DialogTitle>
            <DialogDescription>{into ? `They go into ${into}.` : 'They go into Unsorted, or the collection Pandora suggests.'} Other files in the folder are skipped.</DialogDescription>
          </div>
        </DialogHeader>
        <div className='flex justify-end gap-2'>
          <Button variant='outline' size='lg' className='rounded-full' onClick={onNo}>Cancel</Button>
          <Button size='lg' className='rounded-full' autoFocus onClick={onYes}>Save {count} {count === 1 ? 'file' : 'files'}</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export { InfoIcon };
