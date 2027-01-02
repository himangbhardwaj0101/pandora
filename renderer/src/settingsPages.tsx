// The pages of Settings, their list in the sidebar, and the search over it (Himang's picture, 2026-12-23): a way
// back, a search, then headings with their pages under them. The search finds single settings and shortcuts as well.
import * as React from 'react';
import { os } from './os';
import type { Helper } from './api';
import { BackupIcon, ChevronLeftIcon, CloseIcon, DeleteIcon, FolderIcon, InfoIcon, KeyboardIcon, PaletteIcon, PlayIcon, PowerOnIcon, RestartIcon, SearchIcon, ShelfIcon, BubbleIcon, ClipboardIcon, NoteIcon, StackIcon, ThemeIcon, AiAppsIcon } from './icons';
import { useHelper } from './helper';
import { actionsFor } from './keymap';
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput } from '@/components/ui/input-group';

export type SettingsPage = 'widget' | 'shortcuts' | 'notes' | 'collections' | 'library' | 'ai' | 'backup' | 'trash' | 'look' | 'effects' | 'windows' | 'updates' | 'tour' | 'about';
type Page = { id: SettingsPage; name: string; sub: string; icon: React.ReactNode };
// The picture of the one you chose.
function QuickIcon() { const h = useHelper(); return h === 'mneme' ? <ShelfIcon /> : h === 'pyxis' ? <BubbleIcon /> : <ClipboardIcon />; }
const GROUPS: [string, Page[]][] = [
  ['Saving', [
    { id: 'widget', name: 'Quick save', sub: 'How things get into the box: Bubble, Shelf, or only the keys.', icon: <QuickIcon /> },
    { id: 'shortcuts', name: 'Shortcuts', sub: 'Pick your own keys for anything here.', icon: <KeyboardIcon /> },
  ]],
  ['Writing', [
    { id: 'notes', name: 'Notes', sub: 'How your notes look, and how they feel to write.', icon: <NoteIcon /> },
  ]],
  ['Library', [
    { id: 'collections', name: 'Collections', sub: 'What dragging does, and how long Collect here lasts.', icon: <StackIcon /> },
    { id: 'library', name: 'Folder', sub: os('Where the box lives on this PC.'), icon: <FolderIcon /> },
    { id: 'backup', name: 'Backup', sub: 'Keep a spare box, just in case.', icon: <BackupIcon /> },
    { id: 'trash', name: 'Trash', sub: 'How long deleted saves wait.', icon: <DeleteIcon /> },
  ]],
  ['AI', [
    { id: 'ai', name: 'AI apps', sub: 'Let Claude and others look in the box. You choose what they see.', icon: <AiAppsIcon /> },
  ]],
  ['Look', [
    { id: 'look', name: 'Theme', sub: 'Light or dark, and the colours of the box.', icon: <PaletteIcon /> },
    { id: 'effects', name: 'Contrast & effects', sub: os('Easier to read, or lighter on your PC.'), icon: <ThemeIcon /> },
  ]],
  ['Pandora', [
    { id: 'windows', name: 'Start-up', sub: os('How Pandora starts with your PC.'), icon: <PowerOnIcon /> },
    { id: 'updates', name: 'Updates', sub: 'What’s new, and what’s next.', icon: <RestartIcon /> },
    { id: 'tour', name: 'Tour & setup', sub: 'See the first steps once more.', icon: <PlayIcon /> },
    { id: 'about', name: 'About', sub: 'The box, who made it, and the story it’s named after.', icon: <InfoIcon /> },
  ]],
];
export const SETTINGS_PAGES = GROUPS.flatMap(([, l]) => l);

// Every single setting, by the words on its row (that is how the page finds it), and other words people use for it.
type Setting = [page: SettingsPage, name: string, words?: string, only?: Helper];
const SETTINGS: Setting[] = [
  ['widget', 'Show Shelf at the top', 'hide', 'mneme'], ['widget', 'Keep clips for', 'hours days forever', 'mneme'],
  ['widget', 'Show Bubble in the corner', 'hide', 'pyxis'], ['widget', 'Keep on top', 'always above', 'pyxis'], ['widget', 'Lock Bubble in place', 'drag move', 'pyxis'], ['widget', 'Lost Bubble?', 'reset position', 'pyxis'],
  ['notes', 'Highlight colour', 'marker color yellow'], ['notes', 'Show it for selected words', 'formatting bar dial toolbar show hide selected words'], ['notes', 'Style', 'formatting bar dial radial round ring wheel'], ['notes', 'Buttons in the bar', 'formatting bar bold italic underline customize reorder hide reset toolbar'], ['notes', 'Text size', 'font bigger smaller large'], ['notes', 'Writing font', 'serif sans mono typeface'], ['notes', 'Finished items', 'done ticked list hide bottom checklist'], ['notes', 'Spell check', 'spelling typo dictionary'],
  ['notes', 'Offer to mask phone numbers', 'private hide mask ask popover'], ['notes', 'Offer to mask UPI IDs', 'private hide mask ask payment'], ['notes', 'Offer to mask dates of birth', 'private hide mask ask birthday'], ['notes', 'Offer to mask addresses', 'private hide mask ask home'],
  ['collections', 'Dragging between collections', 'move add copy'], ['collections', 'Stop collecting after', 'collect here hours quiet current never'], ['collections', 'Show smaller collections’ saves', 'sub-collections inside nested'],
  ['library', 'Library folder', 'move change onedrive sync location'],
  ['backup', 'Backup', 'restore zip export'], ['backup', 'Back up every week', 'automatic'],
  ['trash', 'Empty Trash automatically', 'delete days'],
  ['ai', 'Let AI apps use Pandora', 'claude cursor chatgpt mcp connect access permission'], ['ai', 'Claude', 'mcp install desktop'], ['ai', 'Claude Code', 'mcp terminal command'], ['ai', 'Cursor and others', 'mcp json settings codex'], ['ai', 'Saves in no collection', 'unsorted share ai'], ['ai', 'Shared collections', 'private access ai'], ['ai', 'Activity', 'history log undo ai'],
  ['look', 'Light or dark', 'mode night cord'], ['look', os('Match Windows'), 'system automatic mode'], ['look', 'Colours', 'theme pithos elpis aphrodite hephaestus purple green pink orange'],
  ['effects', 'More contrast', 'brighter text accessibility'], ['effects', 'Fewer effects', 'animation motion speed slow memory performance'], ['effects', 'Graphics', 'card gpu hardware'],
  ['windows', os('Start with Windows'), 'login sign in boot open'],
  ['updates', 'What’s new', 'version patch notes changes'], ['updates', 'Check for updates', 'download version automatic'],
  ['tour', 'First-save tour', 'help replay guide'], ['tour', 'First-run setup', 'welcome replay start'],
];
/** One setting to go to: its page brings it into view and lights it up for a moment. */
export type Spot = { name: string; n: number };
let turn = 0;

const rowCls = (on: boolean) => `flex min-h-8 items-center gap-2.5 rounded-full px-3 text-sm outline-none transition-colors [&_svg]:size-4 [&_svg]:flex-none focus-visible:ring-3 focus-visible:ring-ring/50 ${on ? 'bg-sidebar-accent font-medium text-sidebar-foreground' : 'text-sidebar-foreground/80 hover:bg-sidebar-accent/60 hover:text-sidebar-foreground'}`;
const Head = ({ children }: { children: React.ReactNode }) => <h2 className='m-0 flex h-7 items-center px-3 text-xs font-medium text-muted-foreground'>{children}</h2>;

export function SettingsSide({ page, onPage, onBack }: { page: SettingsPage; onPage: (p: SettingsPage, spot?: Spot) => void; onBack: () => void }) {
  const helper = useHelper(), [q, setQ] = React.useState(''), words = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const has = (...t: (string | undefined)[]) => { const x = t.join(' ').toLowerCase(); return words.every((w) => x.includes(w)); };
  const pages = GROUPS.map(([g, l]) => [g, words.length ? l.filter((p) => has(p.name, g, p.sub)) : l] as const).filter(([, l]) => l.length);
  const found = !words.length ? [] : [...SETTINGS.filter(([, n, w, only]) => (!only || only === helper) && has(n, w)).map(([p, n]) => [p, n] as const),
    ...actionsFor(helper).filter((a) => has(a.name, a.note)).map((a) => ['shortcuts', a.name] as const)];
  const first = () => { const p = pages[0]?.[1][0]; if (found.length) onPage(found[0][0], { name: found[0][1], n: ++turn }); else if (p) onPage(p.id); };
  const Row = ({ p }: { p: Page }) => <button type='button' aria-current={p.id === page ? 'page' : undefined} onClick={() => onPage(p.id)} className={rowCls(p.id === page)}><span className={p.id === page ? '' : 'text-muted-foreground'}>{p.icon}</span><span className='flex-1 truncate text-left'>{p.name}</span></button>;
  return <>
    <div className='drag flex h-14 flex-none items-center px-3 pt-2'>
      <button type='button' onClick={onBack} className='no-drag flex h-8 items-center gap-2 rounded-full pl-2 pr-3 text-sm text-sidebar-foreground/80 outline-none transition-colors hover:bg-sidebar-accent/60 hover:text-sidebar-foreground focus-visible:ring-3 focus-visible:ring-ring/50 [&_svg]:size-4'><ChevronLeftIcon />Back to app</button>
    </div>
    <div className='flex-none px-3 pb-3'>
      <InputGroup className='h-9 rounded-full'>
        <InputGroupAddon><SearchIcon /></InputGroupAddon>
        <InputGroupInput aria-label='Search settings' placeholder='Search…' value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); first(); } /* or the same press would click what it lands on */ if (e.key === 'Escape' && q) { e.preventDefault(); e.stopPropagation(); setQ(''); } }} />
        {q && <InputGroupAddon align='inline-end'><InputGroupButton size='icon-xs' className='rounded-full' aria-label='Clear' onClick={() => setQ('')}><CloseIcon /></InputGroupButton></InputGroupAddon>}
      </InputGroup>
    </div>
    <div className='pd-side-list flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-3 pb-6'>
      {found.length > 0 && <div className='flex flex-col gap-0.5'><Head>Settings</Head>
        {found.map(([p, name]) => { const at = SETTINGS_PAGES.find((x) => x.id === p)!; return (
          <button key={p + name} type='button' onClick={() => onPage(p, { name, n: ++turn })} className={`${rowCls(false)} py-1.5`}><span className='text-muted-foreground'>{at.icon}</span>
            <span className='flex min-w-0 flex-1 flex-col text-left'><span className='truncate leading-5'>{name}</span><span className='truncate text-xs leading-4 text-muted-foreground'>{at.name}</span></span></button>
        ); })}</div>}
      {pages.map(([g, l]) => <div key={g} className='flex flex-col gap-0.5'><Head>{g}</Head>{l.map((p) => <Row key={p.id} p={p} />)}</div>)}
      {!found.length && !pages.length && <p className='m-0 px-3 text-sm leading-5 text-muted-foreground'>Nothing called “{q.trim()}”.</p>}
    </div>
  </>;
}

/** Scrolls only the page: scrollIntoView would push the whole panel, title bar and all. */
export function show(el: HTMLElement, middle = false) {
  const page = el.closest('main'); if (!page) return;
  const a = page.getBoundingClientRect(), b = el.getBoundingClientRect(), room = 96;
  const by = middle ? (b.top + b.bottom - a.top - a.bottom) / 2 : b.bottom > a.bottom - room ? b.bottom - a.bottom + room : b.top < a.top + 24 ? b.top - a.top - 24 : 0;
  if (by) page.scrollBy({ top: by, behavior: 'smooth' });
}

/** Brings one setting into view and lights it up, once its page is drawn. */
export function useSpot(root: React.RefObject<HTMLElement | null>, spot: Spot | null, ready: boolean) {
  React.useEffect(() => {
    if (!spot || !ready) return;
    const el = [...(root.current?.querySelectorAll<HTMLElement>('[data-setting]') || [])].find((x) => x.dataset.setting === spot.name);
    if (!el) return;
    show(el, true);
    (el.querySelector<HTMLElement>('button,input,[role=switch]'))?.focus({ preventScroll: true });
    el.classList.remove('pd-spot'); void el.offsetWidth; el.classList.add('pd-spot');
    const t = window.setTimeout(() => el.classList.remove('pd-spot'), 1800);
    return () => { window.clearTimeout(t); el.classList.remove('pd-spot'); };
  }, [spot, ready]); // eslint-disable-line react-hooks/exhaustive-deps
}
