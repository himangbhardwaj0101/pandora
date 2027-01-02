// Gallery screens that sit around the main grid: settings, the library
// recovery screen, keyboard shortcuts, update and offline banners, the
// first-save tour, the card right-click menu and the multi-select bar.
import * as React from 'react';
import { os } from './os';
import { keysNow, said, tip } from './keymap';
import { SETTINGS_PAGES, useSpot, type SettingsPage, type Spot } from './settingsPages';
import { KeyRow, ShortcutsPage } from './shortcuts';
import { AnimatePresence, motion } from 'motion/react';
import {
  CheckIcon, CloseIcon, CopyIcon, DeleteIcon, DownloadIcon, ExternalIcon, FolderIcon, LinkIcon,
  LocateIcon, NewFolderIcon, OfflineIcon, ChevronRightIcon, ChevronDownIcon, SelectIcon, FolderOpenIcon2, InfoIcon, ZipIcon,
  StarIcon, PinIcon, UnpinIcon, TagIcon, ResetPositionIcon,
  PadlockIcon as MaskIcon, ShowIcon,
  PullCordIcon,
} from './icons';
import { shown } from './secrets';
import { api, depthOf, errText, labelOf, pathOf, takes, relTime, UNSORTED, type Item, type Settings, type ShortcutKey } from './api';
import { CollTile } from './CollectionPicker';
import { HeatLogo } from './HeatLogo';
import { KeyBand } from './GreekKey';
import { TimerPicker } from './trash';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { UpdatePanel } from './updates';
import { WhatsNew } from './whatsNew';
import { HelperCards } from './HelperClip';
import { NoteSettings } from './NoteSettings';
import { AiSettings } from './AiSettings';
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
import { CollFlyouts, CollSubs } from './CollMenus';
import { Roll } from './tag';
import { Reel, LearnChevron } from './kit';

export type ToastFn = (t: { kind: 'ok' | 'bad' | 'info'; text: string; sub?: string; action?: string; act?: () => void; ms?: number }) => void;

const keys = (s: string) => s.split(/[+ ]/).filter(Boolean).join(' ');

// ---------------- settings ----------------
export function SettingsView({ page, spot, onPage, showToast, onTour, onChanged }: {
  page: SettingsPage; /** one setting to show, found in the sidebar's search */ spot: Spot | null; onPage: (p: SettingsPage) => void; showToast: ToastFn; onTour: () => void; onChanged?: (s: Settings) => void;
}) {
  const [s, setS0] = React.useState<Settings | null>(null);
  const setS = (v: Settings) => { setS0(v); onChanged?.(v); };
  const [recording, setRecording] = React.useState<ShortcutKey | null>(null);
  React.useEffect(() => { api.getSettings().then(setS); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const head = React.useRef<HTMLHeadingElement>(null), whole = React.useRef<HTMLElement>(null);
  useSpot(whole, spot, !!s);
  React.useEffect(() => { setRecording(null); }, [page]);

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
  const set = async (key: 'alwaysOnTop' | 'openAtLogin' | ShortcutKey | 'helper' | 'mnemeKeep' | 'autoBackup' | 'trashDays' | 'widgetLocked' | 'widgetCorner' | 'autoUpdate' | 'dragAdds' | 'collectHours' | 'showSmaller', v: boolean | string | number) => {
    try { setS(await api.setSetting(key, v)); return true; }
    catch (e) { showToast({ kind: 'bad', text: 'Couldn’t change that', sub: errText(e) }); return false; }
  };
  // One rhythm everywhere: rows sit in rounded groups, 16px inside, one line
  // of muted text under each label, the control on the right.
  const group = (children: React.ReactNode, title?: string) => (
    <section className='flex flex-col gap-2'>
      {title && <h2 className='m-0 px-4 text-[13px] font-medium leading-5 text-muted-foreground'>{title}</h2>}
      <div className='flex flex-col divide-y divide-border/60 rounded-2xl bg-card border border-foreground/10'>{children}</div>
    </section>
  );
  const row = (t: string, d: React.ReactNode, control: React.ReactNode, id?: string) => (
    <div data-setting={t} className='flex min-h-16 items-center gap-4 px-4 py-3'>
      <label htmlFor={id} className='flex min-w-0 flex-1 flex-col gap-0.5'>
        <span className='text-sm font-medium leading-5'>{t}</span>
        <span className='text-pretty text-sm leading-5 text-muted-foreground'>{d}</span>
      </label>
      {control}
    </div>
  );
  const path = (p: string) => <span className='truncate font-mono text-xs leading-5 text-muted-foreground' title={p}>{p}</span>;
  const current = SETTINGS_PAGES.find((p) => p.id === page)!;
  const keyRow = (id: ShortcutKey, note?: string) => <KeyRow id={id} note={note} s={s!} live={recording === id} onLive={(v) => setRecording(v as ShortcutKey | null)} onSettings={setS} showToast={showToast} />;

  const body = (s: Settings): React.ReactNode => {
    switch (page) {
      case 'collections': { const h = (n: number) => (n ? `${n} ${n === 1 ? 'hour' : 'hours'}` : 'Never'); return <>
        {group(<>
          {row('Dragging between collections', `Hold ${said('Ctrl')} while you drag to do the other one.`,
            <ToggleGroup aria-label='Dragging between collections' value={[s.dragAdds ? 'add' : 'move']} onValueChange={(v: string[]) => { if (v[0]) set('dragAdds', v[0] === 'add'); }} spacing={0} pill='rounded-full bg-background shadow-sm' className='flex-none rounded-full bg-muted p-0.5'>
              {([['move', 'Move'], ['add', 'Add']] as const).map(([k, t]) => <ToggleGroupItem key={k} value={k} size='sm' className='rounded-full! px-3.5 aria-pressed:shadow-none'>{t}</ToggleGroupItem>)}
            </ToggleGroup>)}
          {row('Stop collecting after', 'When nothing was saved for this long, Collect here switches itself off.',
            <DropdownMenu>
              <DropdownMenuTrigger render={<Button variant='outline' className='rounded-full' aria-label={`Stop collecting after: ${h(s.collectHours)}`} />}>{h(s.collectHours)}<ChevronDownIcon data-icon='inline-end' /></DropdownMenuTrigger>
              <DropdownMenuContent align='end' className='w-44'><DropdownMenuGroup>
                {[1, 4, 8, 24, 0].map((n) => <DropdownMenuCheckboxItem key={n} checked={n === s.collectHours} onCheckedChange={() => { set('collectHours', n); }}>{h(n)}</DropdownMenuCheckboxItem>)}
              </DropdownMenuGroup></DropdownMenuContent>
            </DropdownMenu>)}
          {row('Show smaller collections’ saves', 'A collection also shows what is in the ones inside it. Projects always do.', <Switch id='st-deep' checked={s.showSmaller} onCheckedChange={(v) => set('showSmaller', v)} />, 'st-deep')}
        </>)}
      </>; }
      case 'library': return <>
        {group(<>
          <div data-setting='Library folder' className='flex items-center gap-4 px-4 py-4'>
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
          {([['Saves', count.saves, null], ['Collections', count.colls, null], ['In Trash', count.trash, 'trash']] as const).map(([t, n, go]) => (
            <button key={t} type='button' disabled={!go} onClick={() => go && onPage(go)} className='flex flex-col gap-1 rounded-2xl bg-card px-4 py-3 text-left border border-foreground/10 outline-none transition-colors enabled:hover:bg-accent/60 focus-visible:ring-3 focus-visible:ring-ring/50'>
              <span className='font-heading text-2xl font-semibold leading-8'>{n}</span>
              <span className='text-sm text-muted-foreground'>{t}</span>
            </button>
          ))}
        </div>}
        <p className='m-0 px-4 text-sm leading-5 text-muted-foreground'>Your pictures are plain files in an <span className='text-foreground'>images</span> folder, next to a copy of the library itself, <span className='text-foreground'>library.db</span>. {os('Put it in OneDrive to keep it there too.')}</p>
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
        </>)}
      </>;
      case 'ai': return <AiSettings group={group} row={row} showToast={showToast} />;
      case 'trash': return <>
        {group(row('Empty Trash automatically', 'Deleted saves wait this long, then they’re gone.',
          <TimerPicker compact days={s.trashDays || 30} onPick={(d) => { setTrashOpen(false); set('trashDays', d).then((ok) => ok && showToast({ kind: 'ok', text: `Trash now empties after ${d} days`, ms: 2400 })); }} open={trashOpen} onOpenChange={setTrashOpen} />))}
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
          {keyRow('mnemeShortcut', 'Works from any app. The same keys close it.')}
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
      case 'shortcuts': return <ShortcutsPage s={s} onSettings={setS} showToast={showToast} />;
      case 'notes': return <NoteSettings row={row} group={group} />;
      case 'look': return <>
        {group(<>
          <div data-setting='Light or dark' className='flex min-h-[124px] items-stretch gap-4 pl-4 pr-10'>
            <div className='flex min-w-0 flex-1 flex-col justify-center gap-0.5'>
              <span className='flex items-center gap-2 text-sm font-medium leading-5'><PullCordIcon className='size-4 text-muted-foreground' />Light or dark</span>
              <span className='text-sm leading-5 text-muted-foreground'>Pull the cord, or tap the bead.</span>
            </div>
            <PullCordSwitch label='Light mode' on={light} onChange={(v) => applyMode(v ? 'light' : 'dark')} />
          </div>
          {row(os('Match Windows'), os('Follow your PC’s own light or dark setting.'), <Switch id='st-mode' checked={mode === 'system'} onCheckedChange={(v) => applyMode(v ? 'system' : light ? 'light' : 'dark')} />, 'st-mode')}
        </>)}
        <div role='radiogroup' aria-label='Theme' data-setting='Colours' className='rounded-[20px] grid grid-cols-2 gap-3 max-[760px]:grid-cols-1'>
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
      </>;
      case 'effects': return <>
        {group(<>{row('More contrast', 'Brighter text, edges and lines. Easier in a bright room.',
          <Switch id='st-contrast' checked={contrast} onCheckedChange={(v) => { setContrast(v); applyContrast(v); }} />, 'st-contrast')}
          {row('Fewer effects', 'Plain fades instead of the colour wave, metal buttons, glowing orb and heat text. Uses less memory and graphics power.',
          <Switch id='st-lite' checked={lite} onCheckedChange={(v) => { setLite(v); applyLite(v); }} />, 'st-lite')}</>)}
        {gfx && <div data-setting='Graphics' className='flex items-center justify-between gap-3 rounded-2xl border border-border bg-card px-3.5 py-3'>
          <div className='flex min-w-0 flex-col'><span className='text-sm font-medium'>Graphics</span><span className='text-xs text-muted-foreground'>{gfx.hardware ? 'Your graphics card draws Pandora.' : 'Drawn by the processor, so effects can feel heavy. Fewer effects helps.'}</span></div>
          <span className='shrink-0 rounded-full bg-muted px-2.5 py-1 text-xs text-muted-foreground'>{gfx.hardware ? 'Hardware' : 'Software'}</span>
        </div>}
      </>;
      case 'windows': return <>
        {group(row(os('Start with Windows'), os(s.helper === 'none' ? 'Pandora waits in the tray and your shortcuts work as soon as you sign in.' : `${s.helper === 'mneme' ? 'Shelf comes back to the top of your screen' : 'Bubble comes back to its corner'} when you sign in.`), <Switch id='st-login' checked={s.openAtLogin} onCheckedChange={(v) => set('openAtLogin', v)} />, 'st-login'))}
      </>;
      case 'updates': return <>
        <div data-setting='Check for updates' className='rounded-2xl'><UpdatePanel auto={s.autoUpdate !== false} onAuto={(v) => set('autoUpdate', v)} /></div>
        <div data-setting='What’s new' className='rounded-2xl'><WhatsNew version={s.version} /></div>
      </>;
      case 'tour': return <>
        {group(<>
          {row('First-save tour', 'Walks you through saving, once more.', <Button variant='outline' className='rounded-full' onClick={onTour}>Replay the tour<LearnChevron /></Button>)}
          {row('First-run setup', 'The welcome and its few steps, once more. Your saves stay where they are.', <Button variant='outline' className='rounded-full' onClick={async () => { await api.setSetting('setupDone', false); location.reload(); }}>Replay setup<LearnChevron /></Button>)}
        </>)}
      </>;
      case 'about': return <>
        {group(<div className='flex items-center gap-4 px-4 py-4'>
          <HeatLogo size={44} />
          <div className='flex min-w-0 flex-1 flex-col gap-0.5'>
            <span className='flex items-center gap-1.5 font-heading text-base font-semibold'>Pandora <Reel value={s.version} cell={22} /></span>
            <span className='text-sm text-muted-foreground'>{os('Keeps what catches your eye. Only on this PC.')}</span>
          </div>
        </div>)}
        <MakerNote plain={lite} version={s.version} />
        {count && <div className='grid grid-cols-3 gap-2'>
          {([[count.saves, 'in the box'], [count.colls, count.colls === 1 ? 'collection' : 'collections'], [count.trash, 'in Trash']] as const).map(([n, label]) => (
            <div key={label} className='flex min-w-0 flex-col items-start gap-0.5 rounded-2xl border border-border bg-card px-3 pb-2.5 pt-3'>
              <Reel value={n.toLocaleString('en-US')} className='font-heading text-[26px] font-semibold text-foreground' />
              <span className='truncate text-xs text-muted-foreground'>{label}</span>
            </div>
          ))}
        </div>}
        <div className='flex flex-col gap-3 px-1'>
          <KeyBand unit={10} className='text-foreground/15' />
          <p className='m-0 text-sm leading-5.5 text-muted-foreground'>In the myth, Pandora was given a jar, a <span className='text-foreground'>pithos</span>, and told never to open it. Out came everything, and one thing stayed inside: <span className='text-foreground'>Elpis</span>, hope. The themes are named after the story: <span className='text-foreground'>Pithos</span> the jar, <span className='text-foreground'>Elpis</span> hope, <span className='text-foreground'>Aphrodite</span> who gave her grace, <span className='text-foreground'>Hephaestus</span> who made her.</p>
        </div>
        {group(<>
          {row('Nothing leaves the box', os('No accounts, no uploads. Plain files on this PC.'), <span />)}
        </>)}
      </>;
    }
  };

  return (
    <main ref={whole} className='pd-thin flex min-h-0 flex-1 flex-col overflow-y-auto overflow-x-hidden pb-14 pr-6 pt-10 [scrollbar-gutter:stable_both-edges]' aria-labelledby='st-title'>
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

const Marble = React.lazy(() => import('./marble/Marble'));
const SITE = 'https://openpandora.pages.dev'; // the website; its report page fills in the version and the system from the link
const reportAt = (version: string) => `${SITE}/report-a-bug?${new URLSearchParams({ version, os: /Mac/.test(navigator.userAgent) ? 'Mac' : 'Windows' })}`;
const LINKS = { work: 'https://www.behance.net/himangbhardwaj' };
// Himang's own words (2026-12-29), with a glass marble on them to roll about. `plain`: Fewer effects, only the words.
function MakerNote({ plain, version }: { plain: boolean; version: string }) {
  const box = React.useRef<HTMLDivElement>(null);
  const to = (href: string, words: string) => <a href={href} onClick={(e) => { e.preventDefault(); api.openExternal(href); }} className='rounded-sm text-foreground underline decoration-foreground/35 underline-offset-3 outline-none hover:decoration-foreground focus-visible:ring-2 focus-visible:ring-ring'>{words}</a>;
  return (
    <section ref={box} aria-label='A note from the maker' className='@container relative overflow-hidden rounded-2xl border border-foreground/10 bg-card'>
      <div className={`mbl-text flex flex-col gap-3.5 px-6 pb-7 ${plain ? '' : '@max-[620px]:pb-34'} pt-6 text-[15px] leading-6.5 text-muted-foreground [&>p]:m-0 [&>p]:max-w-[54ch] [&>p]:text-pretty`}>
        <p className='font-heading text-lg font-semibold text-foreground'>Hello from the bottom of the box.</p>
        <p>I’m Himang, a UI/UX and product designer. I started Pandora because I was fed up with losing things. They were in my screenshot folders, in my saved links on Instagram, and in random screenshots mixed up with daily life. So I made one place where it all stays together.</p>
        <p>It started as a fun little project, and turned into a showcase of what I can do as a designer. I made it for all the great designers out there.</p>
        <p>Thank you for looking inside. If something breaks, or you have an idea, {to(reportAt(version), 'write to me')}. My other work is on {to(LINKS.work, 'Behance')}.</p>
      </div>
      {!plain && <React.Suspense fallback={null}><Marble text={box} /></React.Suspense>}
    </section>
  );
}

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

export type ShortcutInfo = Pick<Settings, 'shortcut' | 'copyShortcut' | 'saveShortcut' | 'mnemeShortcut' | 'helper'>;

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
          [os('Check the Recycle Bin'), 'Restore the Pandora folder if it’s there.'],
          ['Moved it yourself?', 'Click Find the folder and pick the one with library.db or pandora.json inside.'],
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
  { sel: '[data-pd="search"]', box: '[data-slot="input-group"]', title: 'Find it again in seconds', body: <>Search reads titles and the words inside your screenshots. {keysNow().search ? <>Press <Kbd>{said(keysNow().search)}</Kbd> to start, or filter</> : 'Filter'} by colour, app and collection.</> },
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
export function CardMenu({ it, x, y, collections, onClose, onOpen, onCopy, onToggleColl, onDownload, onTags, onSelect, onPin, shelf, many, from, onTakeOut, onDelete }: {
  it: Item; x: number; y: number; collections: string[]; onClose: () => void; onOpen: () => void; onCopy: () => void;
  onToggleColl: (name: string, on: boolean) => void; onDownload: () => void; onTags?: () => void; onSelect: () => void; onPin: () => void; onDelete: () => void;
  /** on the Shelf's page: pinning there, and taking it off the Shelf */ shelf?: { on: boolean; pin: () => void; off?: () => void; /** on the floating Shelf, where Enter copies and Del only takes it off */ here?: boolean };
  /** a card of several: what applies to all of them */ many?: Item[];
  /** the open collection, by its name, and out of it */ from?: string; onTakeOut?: () => void;
}) {
  const ref = React.useRef<HTMLDivElement>(null);
  const its = many || [it], set = its.length > 1, masked = its.every((i) => i.masked);
  const [back] = React.useState(() => document.activeElement as HTMLElement | null); // where focus was when it opened
  const [sub, setSub] = React.useState(false);
  const [pos, setPos] = React.useState({ left: x, top: y, origin: '0% 0%' });
  const subRef = React.useRef<HTMLDivElement>(null);
  const grace = React.useRef(0);
  React.useEffect(() => () => window.clearTimeout(grace.current), []);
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
    // Pictures above that get their size a moment after a quick scroll shift the page under a card that stays where it is on the screen.
    const from = back && back !== document.body ? back.getBoundingClientRect() : null;
    const scrolled = (e: Event) => {
      const r = from && back!.isConnected ? back!.getBoundingClientRect() : null;
      if (r && Math.abs(r.top - from!.top) < 2 && Math.abs(r.left - from!.left) < 2) return;
      away(e);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === 'Tab') { e.preventDefault(); onClose(); return; }
      if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) return;
      e.preventDefault();
      const here = document.activeElement?.closest('[role="menu"]') || ref.current, items = [...(ref.current?.querySelectorAll<HTMLElement>('[role="menuitem"],[role="menuitemcheckbox"]') || [])].filter((x) => x.closest('[role="menu"]') === here);
      const k = items.indexOf(document.activeElement as HTMLElement);
      const to = e.key === 'Home' ? 0 : e.key === 'End' ? items.length - 1 : (k + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length;
      items[to]?.focus();
    };
    document.addEventListener('pointerdown', away, true); document.addEventListener('keydown', onKey); window.addEventListener('blur', onClose); window.addEventListener('scroll', scrolled, true); // its own long list may scroll
    return () => { document.removeEventListener('pointerdown', away, true); document.removeEventListener('keydown', onKey); window.removeEventListener('blur', onClose); window.removeEventListener('scroll', scrolled, true); };
  });
  const item = 'flex h-9 w-full items-center gap-2.5 rounded-xl px-2.5 text-sm outline-none hover:bg-foreground/10 focus-visible:bg-foreground/10';
  const act = (fn: () => void) => () => { fn(); onClose(); };
  const key = (id: string, always?: string) => { const k = shelf?.here && always ? always : keysNow()[id]; return k ? <Kbd>{said(k)}</Kbd> : null; }; // on the Shelf, Ctrl C always copies
  return (
    <motion.div ref={ref} role='menu' aria-label={`Actions for ${shown(it, it.title) || 'save'}`}
      variants={menu} initial='initial' animate='animate' exit='exit'
      style={{ left: pos.left, top: pos.top, transformOrigin: pos.origin }}
      className='fixed z-[75] flex w-60 flex-col rounded-2xl bg-popover p-1 text-popover-foreground shadow-xl border ring-1 ring-black/50 border-foreground/10 '>
      <button type='button' role='menuitem' className={item} onClick={act(onOpen)}><ExternalIcon className='size-4 text-muted-foreground' /><span className='flex-1 text-left'>Open</span>{!shelf?.here && <Kbd>Enter</Kbd>}</button>
      <button type='button' role='menuitem' className={item} onClick={act(onCopy)}><CopyIcon className='size-4 text-muted-foreground' /><span className='flex-1 text-left'>{set ? 'Copy all' : it.media ? `Copy ${it.media}` : it.image ? 'Copy image' : it.kind === 'note' ? 'Copy text' : 'Copy link'}</span>{key('copy', 'Ctrl+C')}</button>
      {!set && it.url && it.image && <button type='button' role='menuitem' className={item} onClick={act(() => { navigator.clipboard?.writeText(it.url!); })}><LinkIcon className='size-4 text-muted-foreground' /><span className='flex-1 text-left'>Copy link</span></button>}
      {shelf && <button type='button' role='menuitem' className={item} onClick={act(shelf.pin)}><StarIcon className={`size-4 text-muted-foreground ${shelf.on ? '[&_path]:fill-current' : ''}`} /><span className='flex-1 text-left'>{shelf.on ? 'Unpin from the Shelf' : 'Pin on the Shelf'}</span></button>}
      {shelf?.off && <button type='button' role='menuitem' className={item} onClick={act(shelf.off)}><CloseIcon className='size-4 text-muted-foreground' /><span className='flex-1 text-left'>Take off the Shelf</span>{shelf.here && key('shelfOff')}</button>}
      {!shelf && <button type='button' role='menuitem' className={item} onClick={act(onPin)}>{it.pinned ? <UnpinIcon className='size-4 text-muted-foreground' /> : <PinIcon className='size-4 text-muted-foreground' />}<span className='flex-1 text-left'>{it.pinned ? 'Unpin' : 'Pin to the top'}</span></button>}
      <div ref={subRef} className='relative' onMouseEnter={() => { window.clearTimeout(grace.current); setSub(true); }} onMouseLeave={() => { grace.current = window.setTimeout(() => setSub(false), SUBMENU_GRACE); }}>
        <button type='button' role='menuitem' aria-haspopup='menu' aria-expanded={sub} className={item} onClick={(e) => { window.clearTimeout(grace.current); setSub(e.detail ? true : !sub); /* the mouse has opened it by pointing at it, so its click mustn't shut it */ }} onKeyDown={(e) => { if (e.key === 'ArrowRight') { setSub(true); window.setTimeout(() => (ref.current?.querySelector('[role="menuitemcheckbox"]') as HTMLElement | null)?.focus(), 0); } }}>
          <FolderIcon className='size-4 text-muted-foreground' /><span className='flex-1 text-left'>Move to</span><ChevronRightIcon className='size-4 text-muted-foreground' />
        </button>
        {sub && <CollFlyouts host={subRef} names={collections.filter(takes)} art={(c) => <CollTile name={c} />} on={(c) => its.every((i) => i.collections.includes(c))} onToggle={onToggleColl}
          onOut={() => { setSub(false); subRef.current?.querySelector<HTMLElement>('[aria-haspopup]')?.focus(); }} />}
      </div>
      {onTags && <button type='button' role='menuitem' className={item} onClick={act(onTags)}><TagIcon className='size-4 text-muted-foreground' /><span className='flex-1 text-left'>Labels…</span></button>}
      {!set && (it.image || it.media) && <button type='button' role='menuitem' className={item} onClick={act(onDownload)}><DownloadIcon className='size-4 text-muted-foreground' /><span className='flex-1 text-left'>Download</span></button>}
      {!set && (it.image || it.media) && <button type='button' role='menuitem' className={item} onClick={act(() => api.revealItem(it.id))}><FolderOpenIcon2 className='size-4 text-muted-foreground' /><span className='flex-1 text-left'>Show in folder</span></button>}
      <button type='button' role='menuitem' className={item} onClick={act(() => { if (masked) askUnmask(its.map((i) => i.id)); else for (const i of its) void api.updateItem(i.id, { masked: true }); })}>{masked ? <ShowIcon className='size-4 text-muted-foreground' /> : <MaskIcon className='size-4 text-muted-foreground' />}<span className='flex-1 text-left'>{masked ? 'Stop masking' : 'Mask'}</span></button>
      <button type='button' role='menuitem' className={item} onClick={act(onSelect)}><SelectIcon className='size-4 text-muted-foreground' /><span className='flex-1 text-left'>Select</span><Kbd>Ctrl Click</Kbd></button>
      <Separator className='-mx-1 my-1 data-horizontal:w-auto' />
      {from && onTakeOut && <button type='button' role='menuitem' className={item} onClick={act(onTakeOut)}><CloseIcon className='size-4 text-muted-foreground' /><span className='min-w-0 flex-1 truncate text-left'>Remove from {from}</span>{key('takeOut')}</button>}
      <button type='button' role='menuitem' className={`${item} text-destructive hover:bg-destructive/15 focus-visible:bg-destructive/15`} onClick={act(onDelete)}><DeleteIcon className='size-4' /><span className='flex-1 text-left'>Move to trash</span>{!shelf?.here && key('remove')}</button>
    </motion.div>
  );
}

// ---------------- several selected ----------------
// In the middle of the whole window, like dialogs and toasts; the width keeps it off the icon strip.
export function SelectionBar({ count, total, collections, allMasked, onMove, onMask, onCopy, onDownload, onDelete, onAll, onClear, allPinned, onPin, onTag, onShelf, from }: {
  /** they come out of this collection */ from?: string | null; count: number; total: number; collections: string[]; allMasked: boolean; onMove: (name: string) => void; onMask: () => void; onCopy: () => void; onDownload: () => void; onDelete: () => void; onAll: () => void; onClear: () => void; allPinned: boolean; onPin: () => void; /** opens the tags beside the button */ onTag: (at: DOMRect) => void; /** on the Shelf's page pins are the Shelf's */ onShelf?: boolean;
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
        <DropdownMenuTrigger render={<Button variant='secondary' className='rounded-full max-[1060px]:px-2.5!' title='Move to' />}><FolderIcon data-icon='inline-start' /><span className='max-[1060px]:sr-only'>Move to</span></DropdownMenuTrigger>
        <DropdownMenuContent align='center' side='top' className='w-52'>
          <DropdownMenuGroup>
            <DropdownMenuLabel>{from ? 'Move' : 'Add'} {count} to</DropdownMenuLabel>
            <CollSubs names={[...collections.filter((c) => !depthOf(c)), UNSORTED]} can={takes} art={(c) => <CollTile name={c} />} onPick={onMove} />
          </DropdownMenuGroup>
        </DropdownMenuContent>
      </DropdownMenu>
      <Button variant='secondary' className='rounded-full max-[1060px]:px-2.5!' title='Add or remove labels' onClick={(e) => onTag(e.currentTarget.getBoundingClientRect())}><TagIcon data-icon='inline-start' /><span className='max-[1060px]:sr-only'>Label</span></Button>
      <Button variant='secondary' className='rounded-full max-[1060px]:px-2.5!' title={onShelf ? (allPinned ? 'Unpin from the Shelf' : 'Pin on the Shelf') : allPinned ? 'Unpin' : 'Pin to the top'} onClick={onPin}>{allPinned ? <UnpinIcon data-icon='inline-start' /> : <PinIcon data-icon='inline-start' />}<span className='max-[1060px]:sr-only'>{allPinned ? 'Unpin' : 'Pin'}</span></Button>
      <Button variant='secondary' className='rounded-full max-[1060px]:px-2.5!' title={allMasked ? 'Stop masking' : 'Mask'} onClick={onMask}>{allMasked ? <ShowIcon data-icon='inline-start' /> : <MaskIcon data-icon='inline-start' />}<span className='max-[1060px]:sr-only'>{allMasked ? 'Stop masking' : 'Mask'}</span></Button>
      <Button variant='secondary' className='rounded-full max-[1060px]:px-2.5!' title={`${tip('Copy together', 'copy')}: pictures paste as files, words as text`} onClick={onCopy}><CopyIcon data-icon='inline-start' /><span className='max-[1060px]:sr-only'>Copy</span></Button>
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
