// Mneme: a small tab at the right edge of the screen, and a drawer with the
// latest clips. It takes Pyxis's place when it's the chosen helper (Settings,
// Quick save). Everything saved here is in the library too; Mneme only keeps
// it close for a while.
import * as React from 'react';
import { createRoot } from 'react-dom/client';
import { CheckIcon, ChevronLeftIcon, ClipboardIcon, CloseIcon, ArrowUpRightIcon, SearchIcon } from './icons';
import { Button } from '@/components/ui/button';
import { InputGroup, InputGroupAddon, InputGroupInput } from '@/components/ui/input-group';
import { api, errText, fileExt, takeLibrary, thumbSrc, sourceOf, type Clip, type Item, type Library, type Pending } from './api';
import { searchable } from './pieces';
import { shown } from './secrets';
import { noteOf } from './notes';
import { HeatSpinner } from './HeatIcons';
import { announce } from './announce';
import './autotitle';
import './styles.css';

type Told = { good: boolean; busy?: boolean; title: string; sub: string; ids?: string[]; fresh?: boolean };
type Tab = 'All' | 'Images' | 'Links' | 'Text' | 'Colours';
const TABS: Tab[] = ['All', 'Images', 'Links', 'Text', 'Colours'];
const tabOf = (it: Item): Tab => (it.kind === 'image' ? 'Images' : it.kind === 'link' ? 'Links' : noteOf(it).sum.label === 'colour' ? 'Colours' : 'Text');
const LABEL: Record<Tab, string> = { All: '', Images: 'Image', Links: 'Link', Text: 'Text', Colours: 'Colour' };
export const KEPT: Record<number, string> = { 0: 'forever', 24: 'for 24 hours', 168: 'for 7 days', 720: 'for 30 days' };
const hostOf = (u: string) => { try { return new URL(/^https?:/i.test(u) ? u : `https://${u}`).hostname.replace(/^www\./, ''); } catch { return 'the page'; } };
function ago(at: number) {
  const m = (Date.now() - at) / 60000;
  return m < 1.5 ? 'just now' : m < 60 ? `${Math.round(m)} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} ${m < 2160 ? 'day' : 'days'} ago`;
}

function MnemeWindow() {
  const [lib, setLib] = React.useState<Library>({ collections: [], widgetHidden: [], items: [], lastCollection: '' });
  const [clips, setClips] = React.useState<Clip[]>([]);
  const [open, setOpen] = React.useState(false);
  const [shape, setShape] = React.useState<'rest' | 'pill' | 'drawer'>('rest');
  const [told, setTold] = React.useState<Told | null>(null);
  const [hot, setHot] = React.useState(false);
  const [q, setQ] = React.useState('');
  const [tab, setTab] = React.useState<Tab>('All');
  const [keep, setKeep] = React.useState(24);
  const [key, setKey] = React.useState('Ctrl Shift M');
  const [fresh, setFresh] = React.useState<string[]>([]);
  const [copied, setCopied] = React.useState<string | null>(null);
  const [, tick] = React.useReducer((n: number) => n + 1, 0);
  const search = React.useRef<HTMLInputElement>(null);
  const timer = React.useRef(0);
  const later = React.useRef(0);
  const openRef = React.useRef(open); openRef.current = open;
  const busy = React.useRef(false);

  const load = () => { api.getSettings().then((s) => { setKeep(s.mnemeKeep); setKey(s.mnemeShortcut.replace(/\+/g, ' ')); }).catch(() => {}); api.mneme.get().then(setClips).catch(() => {}); };
  React.useEffect(() => {
    api.onLibrary((l) => { if (!('patch' in l)) setLib(takeLibrary(l)); }); // main always sends this window a whole (small) one
    api.getLibrary().then((l) => setLib(takeLibrary(l)));
    api.mneme.onChange((l) => { setClips(l); api.getSettings().then((s) => setKeep(s.mnemeKeep)).catch(() => {}); });
    api.mneme.onToggle(() => (openRef.current ? shutNow.current() : openNow.current()));
    api.onWidgetOpen(() => openNow.current());
    api.onWidgetQuick(() => quickNow.current());
    api.onWidgetBlur(() => shutNow.current());
    load();
    // clips leave on time, and "5 min ago" keeps up, while the drawer is open
    const t = window.setInterval(() => { if (openRef.current) { load(); tick(); } }, 60000);
    return () => window.clearInterval(t);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // The window is only as big as what it shows. It grows before the shape does, and shrinks after.
  const size = (s: 'rest' | 'pill' | 'drawer', wait = 0) => {
    window.clearTimeout(later.current);
    const go = () => { api.mneme.shape(s); setShape(s); };
    if (wait) later.current = window.setTimeout(go, wait); else go();
  };
  const openDrawer = () => {
    window.clearTimeout(timer.current); setTold(null); setQ(''); setTab('All'); load();
    size('drawer'); api.mneme.focus();
    requestAnimationFrame(() => requestAnimationFrame(() => { setOpen(true); search.current?.focus({ preventScroll: true }); }));
  };
  const shut = () => { if (!openRef.current) return; setOpen(false); size('rest', 300); };
  const openNow = React.useRef(openDrawer); openNow.current = openDrawer;
  const shutNow = React.useRef(shut); shutNow.current = shut;

  const tell = (t: Told, ms = t.good ? 5000 : 3500) => {
    window.clearTimeout(timer.current);
    if (!t.busy) announce(`${t.title}. ${t.sub}`, !t.good);
    setTold(t);
    if (!openRef.current) size('pill');
    if (!t.busy) timer.current = window.setTimeout(() => { setTold(null); if (!openRef.current) size('rest'); }, ms);
  };

  // One thing in: into the library, and to the top of Mneme. Something saved before only comes back to the top.
  const put = async (p: Pending): Promise<{ id: string; had: boolean }> => {
    if (p.duplicate) { api.discard(p.token); setClips(await api.mneme.add(p.duplicate.id)); return { id: p.duplicate.id, had: true }; }
    const { item } = await api.save(p.token, [], p.title || '', p.sensitive?.length ? true : undefined);
    setClips(await api.mneme.add(item.id));
    return { id: item.id, had: false };
  };
  const done = (r: { id: string; had: boolean }[]) => {
    const news = r.filter((x) => !x.had);
    setFresh(r.map((x) => x.id)); window.setTimeout(() => setFresh([]), 2400);
    tell(!news.length ? { good: true, title: 'Back on top', sub: r.length > 1 ? 'You saved these before.' : 'You saved this one before.' }
      : { good: true, title: r.length > 1 ? `${r.length} on your Shelf` : 'On your Shelf', sub: 'Also saved in Pandora.', ids: news.map((x) => x.id) });
  };
  const run = async (fn: () => Promise<void>) => {
    if (busy.current) return;
    busy.current = true;
    try { await fn(); } catch (e) { tell({ good: false, title: 'Couldn’t save', sub: errText(e) }); } finally { busy.current = false; }
  };
  const link = async (url: string) => {
    tell({ good: true, busy: true, title: 'Onto your Shelf…', sub: `Getting the picture from ${hostOf(url)}` });
    done([await put(await api.pasteLink(url))]);
  };
  const quick = () => run(async () => {
    let r: Pending & { needsLink?: string; needsText?: string };
    try { r = await api.pasteClipboard(); } catch { tell({ good: false, title: 'Nothing copied yet', sub: 'Copy something first, then press this.' }); return; }
    if (r.needsLink) { await link(r.needsLink); return; }
    done([await put(r.needsText ? await api.pasteText(r.needsText) : r)]);
  });
  const quickNow = React.useRef(quick); quickNow.current = quick;
  const drop = (e: React.DragEvent) => {
    e.preventDefault(); setHot(false);
    const all = [...e.dataTransfer.files], files = all.filter((f) => f.type.startsWith('image/'));
    const img = /<img[^>]+src=["'](https?:[^"']+)["']/i.exec(e.dataTransfer.getData('text/html'))?.[1];
    const url = img || (e.dataTransfer.getData('text/uri-list') || '').split('\n').find((l) => l && !l.startsWith('#'))?.trim() || '';
    const text = e.dataTransfer.getData('text/plain').trim();
    run(async () => {
      if (files.length) {
        const out: { id: string; had: boolean }[] = [];
        for (const f of files) out.push(await put(await api.pasteImage(new Uint8Array(await f.arrayBuffer()), fileExt(f.type), f.name && !/^image\.\w+$/.test(f.name) ? f.name : null)));
        done(out);
      } else if (all.length) tell({ good: false, title: 'Couldn’t save', sub: 'The Shelf takes pictures, links and text.' });
      else if (url) await link(url);
      else if (text) done([await put(await api.pasteText(text))]);
    });
  };
  const undo = async () => {
    const ids = told?.ids || []; window.clearTimeout(timer.current); setTold(null); if (!openRef.current) size('rest');
    for (const id of ids) { await api.deleteItem(id); await api.mneme.drop(id); }
  };
  const copy = async (it: Item) => {
    if (!(await api.copyItem(it.id).catch(() => null))) return;
    setCopied(it.id); window.setTimeout(() => setCopied((c) => (c === it.id ? null : c)), 1400); announce('Copied. Paste it anywhere.');
  };

  const all = clips.map((c) => ({ at: c.at, it: lib.items.find((i) => i.id === c.id)! })).filter((c) => c.it);
  const words = q.trim().toLowerCase();
  const list = all.filter(({ it }) => (tab === 'All' || tabOf(it) === tab) && (!words || searchable(it).includes(words)));
  const over = { onDragEnter: (e: React.DragEvent) => { e.preventDefault(); setHot(true); }, onDragOver: (e: React.DragEvent) => { e.preventDefault(); e.dataTransfer.dropEffect = 'copy' as const; },
    onDragLeave: (e: React.DragEvent) => { if (!(e.currentTarget as Node).contains(e.relatedTarget as Node)) setHot(false); }, onDrop: drop };
  const face = 'border border-foreground/12 bg-popover text-popover-foreground';
  const mark = (t: Told) => t.busy ? <span className='flex size-10 flex-none items-center justify-center rounded-full bg-foreground/[.08]'><HeatSpinner size={18} /></span>
    : <span className={`flex size-10 flex-none items-center justify-center rounded-full ${t.good ? 'pd-heat text-white' : 'bg-foreground/[.08]'}`}>{t.good ? <CheckIcon className='size-[18px]' /> : <ClipboardIcon className='size-[18px]' />}</span>;

  if (shape !== 'drawer') return told ? (
    <section key='pill' {...over} aria-label='Shelf' className={`pd-fade-in flex h-14 w-full items-center gap-2.5 rounded-full px-[7px] ${face} ${told.good && !told.busy ? 'pd-mn-flash' : ''}`}>
      {mark(told)}
      <span className='flex min-w-0 flex-1 flex-col'><b className='truncate text-sm font-semibold leading-5'>{told.title}</b><span className='truncate text-xs leading-4 text-muted-foreground'>{told.sub}</span></span>
      {told.good && !told.busy && <span className='flex flex-none'>{told.ids && <Button variant='ghost' className='rounded-full' onClick={undo}>Undo</Button>}<Button variant='ghost' className='rounded-full' onClick={openDrawer}>Open</Button></span>}
    </section>
  ) : (
    <section key='rest' {...over} aria-label='Shelf' className={`pd-fade-in flex h-[104px] w-14 flex-col items-center justify-center gap-1 rounded-full ${face} ${hot ? 'pd-heat-field border-[color:var(--heat-2)]' : ''}`}>
      <Button size='icon' className='pd-heat size-[42px] rounded-full text-white hover:brightness-110' aria-label='Save what you copied' title='Save what you copied' onClick={quick}><ClipboardIcon className='size-5' /></Button>
      <Button variant='ghost' size='icon' className='size-[42px] rounded-full' aria-label='Open Shelf' title={`Open Shelf (${key})`} onClick={openDrawer}><ChevronLeftIcon className='size-[18px]' /></Button>
    </section>
  );

  return (
    <aside {...over} aria-label='Shelf, your latest clips' data-open={open || undefined}
      onKeyDown={(e) => { if (e.key === 'Escape') { if (q) setQ(''); else shut(); } }}
      onPaste={(e) => { const el = e.target as HTMLElement; if (el.tagName === 'INPUT' && e.clipboardData.getData('text/plain') && ![...e.clipboardData.items].some((i) => i.kind === 'file')) return; e.preventDefault(); quick(); }}
      className={`pd-mn-drawer absolute inset-y-2 right-2 flex flex-col overflow-hidden rounded-3xl ${face} ${hot ? 'pd-heat-field border-[color:var(--heat-2)]' : ''}`}>
      <header className='flex flex-none items-center gap-1.5 py-3 pl-5 pr-3'>
        <h1 className='m-0 flex-1 font-heading text-xl font-semibold tracking-[-.5px]'>Shelf</h1>
        <Button className='rounded-full' title='Save what you copied' onClick={quick}><ClipboardIcon data-icon='inline-start' />Save</Button>
        <Button variant='ghost' size='icon' className='rounded-full' aria-label='Close' title='Close (Esc)' onClick={shut}><CloseIcon /></Button>
      </header>
      <div className='flex-none px-4'>
        <InputGroup className='h-9'><InputGroupAddon><SearchIcon /></InputGroupAddon><InputGroupInput ref={search} value={q} onChange={(e) => setQ(e.target.value)} aria-label='Search your clips' placeholder='Search' /></InputGroup>
      </div>
      <div role='group' aria-label='Kind' className='flex flex-none gap-0.5 px-3.5 py-2.5'>
        {TABS.map((t) => <Button key={t} variant='ghost' size='sm' aria-pressed={tab === t} className={`rounded-full px-3 ${tab === t ? 'bg-foreground/10' : 'text-muted-foreground'}`} onClick={() => setTab(t)}>{t}</Button>)}
      </div>
      <div className='pd-thin grid min-h-0 flex-1 auto-rows-max grid-cols-2 content-start gap-3 overflow-y-auto px-4 pb-4 pt-0.5'>
        {list.map(({ it, at }) => <ClipCard key={it.id} it={it} at={at} fresh={fresh.includes(it.id)} copied={copied === it.id} onCopy={() => copy(it)} onDrop={async () => setClips(await api.mneme.drop(it.id))} />)}
        {!list.length && (
          <div className='col-span-2 flex flex-col items-center gap-1 px-5 py-16 text-center text-sm'>
            <b className='font-semibold'>{all.length ? 'Nothing here' : 'No clips yet'}</b>
            <p className='m-0 text-pretty text-muted-foreground'>{all.length ? (words ? `Nothing on your Shelf matches “${q.trim()}”.` : `No ${tab.toLowerCase()} on your Shelf right now.`) : 'Copy something, then press Save. It stays here and in Pandora.'}</p>
          </div>
        )}
      </div>
      {told && <div className='pd-section-in absolute inset-x-3 bottom-[60px] flex h-14 items-center gap-2.5 rounded-full border border-foreground/12 bg-card px-2 shadow-xl'>
        {mark(told)}<span className='flex min-w-0 flex-1 flex-col'><b className='truncate text-sm font-semibold leading-5'>{told.title}</b><span className='truncate text-xs leading-4 text-muted-foreground'>{told.sub}</span></span>
        {told.ids && !told.busy && <Button variant='ghost' className='rounded-full' onClick={undo}>Undo</Button>}
      </div>}
      <footer className='flex flex-none items-center justify-between border-t border-divider py-2 pl-5 pr-2.5 text-[13px] text-muted-foreground'>
        <span>{all.length === 1 ? '1 clip' : `${all.length} clips`}</span>
        <Button variant='ghost' size='sm' className='rounded-full text-muted-foreground' title='Change in Settings' onClick={() => { api.openGallery('settings:widget'); shut(); }}>Kept {KEPT[keep] || 'for a while'}</Button>
      </footer>
    </aside>
  );
}

function ClipCard({ it, at, fresh, copied, onCopy, onDrop }: { it: Item; at: number; fresh: boolean; copied: boolean; onCopy: () => void; onDrop: () => void }) {
  const src = thumbSrc(it), kind = tabOf(it), title = shown(it, it.title);
  const cols = kind === 'Colours' && !it.masked ? noteOf(it).blocks.flatMap((b) => (b.kind === 'colour' ? b.cols : [])).slice(0, 8) : [];
  const small = 'size-8 rounded-full bg-black/70 text-white hover:bg-black/90 hover:text-white';
  return (
    <article className={`group relative aspect-square overflow-hidden rounded-[20px] bg-muted ${fresh ? 'pd-mn-new' : ''}`}>
      <button type='button' aria-label={`Copy ${title}`} onClick={onCopy} className='absolute inset-0 block size-full rounded-[20px] text-left outline-none focus-visible:ring-3 focus-visible:ring-inset focus-visible:ring-ring'>
        {src ? <img src={src} alt='' className={`size-full object-cover ${it.masked ? 'scale-110 blur-2xl' : ''}`} />
          : cols.length ? <span className='flex size-full'>{cols.map((c, i) => <i key={i} className='flex-1' style={{ background: c }} />)}</span>
          : <span className='block h-full overflow-hidden whitespace-pre-line p-4 text-sm leading-[21px] [mask-image:linear-gradient(#000_55%,transparent_82%)] [overflow-wrap:anywhere]'>{it.kind === 'link' ? title : shown(it, it.text)?.replace(/^- \[ \] /gm, '☐ ').replace(/^- \[x\] /gim, '☑ ')}</span>}
      </button>
      <span aria-hidden className='pointer-events-none absolute inset-0 rounded-[20px] border border-foreground/10' />
      <span className='pointer-events-none absolute bottom-2.5 left-2.5 flex h-[26px] max-w-[calc(100%-20px)] items-center gap-1 rounded-full bg-black/70 px-3 text-xs font-medium text-white'>
        {copied ? <><CheckIcon className='size-3.5' />Copied</> : <span className='truncate'>{it.masked ? 'Hidden' : LABEL[kind]}<span className='hidden font-normal text-white/70 group-focus-within:inline group-hover:inline'> · {ago(at)}{it.kind === 'link' ? `, ${sourceOf(it)}` : ''}</span></span>}
      </span>
      <span className='absolute right-2 top-2 flex gap-1 opacity-0 transition-opacity duration-150 group-focus-within:opacity-100 group-hover:opacity-100'>
        <Button variant='ghost' size='icon' className={small} aria-label={`Show ${title} in Pandora`} title='Show in Pandora' onClick={() => api.openGallery(it.id)}><ArrowUpRightIcon /></Button>
        <Button variant='ghost' size='icon' className={small} aria-label={`Remove ${title} from Shelf`} title='Remove from Shelf. It stays in Pandora.' onClick={onDrop}><CloseIcon /></Button>
      </span>
    </article>
  );
}

createRoot(document.getElementById('root')!).render(<MnemeWindow />);
