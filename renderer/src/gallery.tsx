import * as React from 'react';
import { createRoot } from 'react-dom/client';
import {
  RiAddLine, RiArrowDownSLine, RiArrowLeftSLine, RiArrowRightSLine, RiArrowRightUpLine, RiCheckLine, RiCloseLine,
  RiDeleteBinLine, RiDownload2Line, RiEqualizerLine, RiExternalLinkLine, RiFileCopyLine, RiFolder3Line,
  RiLayoutGridLine, RiLink, RiMoreFill, RiPencilLine, RiSearchLine, RiSendPlane2Fill, RiUploadLine,
  RiPaletteLine, RiContrast2Line, RiAppsLine,
} from '@remixicon/react';
import {
  api, collArt, COLOR_SWATCHES, errText, fileExt, imgSrc, relTime, shortDate, sourceOf, SOURCE_META, thumbSrc, UNSORTED,
  type Item, type Library,
} from './api';
import { Mark } from './Mark';
import './styles.css';

type Browse = 'all' | 'images' | 'links';
type Sort = 'recent' | 'oldest' | 'az' | 'colour';
type Filters = { browse: Browse; coll: string | null; bg: 'any' | 'light' | 'dark'; color: string | null; source: string | null };
type Toast = { kind: 'ok' | 'bad' | 'info'; text: string; sub?: string; action?: string; act?: () => void; ms?: number };

const NO_FILTERS: Filters = { browse: 'all', coll: null, bg: 'any', color: null, source: null };
const SOURCES = ['Pinterest', 'Dribbble', 'Behance', 'X', 'Web', 'Screenshot'];
const CORDER = COLOR_SWATCHES.map(([n]) => n);
const LIGHT_HEX = new Set(['#FFFFFF', '#F2E14C', '#E8C9A0', '#22D3BB', '#8C8C8C']);

function copyText(text: string) {
  try { navigator.clipboard.writeText(text); return; } catch { /* fall back */ }
  const t = document.createElement('textarea'); t.value = text; document.body.appendChild(t); t.select();
  document.execCommand('copy'); t.remove();
}
function isLight(hex: string) {
  const n = parseInt(hex.slice(1), 16); const r = n >> 16, g = (n >> 8) & 255, b = n & 255;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 150;
}
function memberOf(i: Item, coll: string) { return coll === UNSORTED ? i.collections.length === 0 : i.collections.includes(coll); }

function Gallery() {
  const [lib, setLib] = React.useState<Library>({ collections: [], widgetHidden: [], items: [], lastCollection: '' });
  const [loaded, setLoaded] = React.useState(false);
  const [view, setView] = React.useState<'gallery' | 'collections'>('gallery');
  const [f, setF] = React.useState<Filters>(NO_FILTERS);
  const [q, setQ] = React.useState('');
  const [sort, setSort] = React.useState<Sort>('recent');
  const [sortOpen, setSortOpen] = React.useState(false);
  const [filtersOpen, setFiltersOpen] = React.useState(false);
  const [fGroup, setFGroup] = React.useState<'source' | 'color' | 'bg' | 'coll'>('source');
  const [collapsed, setCollapsed] = React.useState<Record<string, boolean>>({});
  const [openId, setOpenId] = React.useState<string | null>(null);
  const [hidden, setHidden] = React.useState<string[]>([]); // deleted, waiting out the undo window
  const [saving, setSaving] = React.useState(0);
  const [fresh, setFresh] = React.useState<string[]>([]);
  const [dragId, setDragId] = React.useState<string | null>(null);
  const [dropTarget, setDropTarget] = React.useState<string | null>(null);
  const [draft, setDraft] = React.useState('');
  const [toast, setToast] = React.useState<Toast | null>(null);
  const [fileOver, setFileOver] = React.useState(false);
  const [searchOpen, setSearchOpen] = React.useState(false);
  const [searchLeaving, setSearchLeaving] = React.useState(false);
  const [detailsLeaving, setDetailsLeaving] = React.useState(false);
  const [toastLeaving, setToastLeaving] = React.useState(false);
  const toastTimer = React.useRef<number>();
  const searchRef = React.useRef<HTMLButtonElement>(null);
  const deleteTimers = React.useRef<Record<string, number>>({});

  React.useEffect(() => {
    api.onLibrary(setLib);
    api.getLibrary().then((l) => { setLib(l); setLoaded(true); });
    api.onFocusItem((id) => { setView('gallery'); setOpenId(id); });
  }, []);

  const hideToast = () => {
    window.clearTimeout(toastTimer.current);
    setToastLeaving(true);
    toastTimer.current = window.setTimeout(() => { hideToast(); setToastLeaving(false); }, 150);
  };
  const showToast = (t: Toast) => {
    setToastLeaving(false);
    setToast(t);
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(hideToast, t.ms ?? 5000);
  };
  // Overlays play their exit animation before they go away.
  const closeDetails = () => { setDetailsLeaving(true); window.setTimeout(() => { setOpenId(null); setDetailsLeaving(false); }, 150); };
  const closeSearch = () => { setSearchLeaving(true); window.setTimeout(() => { setSearchOpen(false); setSearchLeaving(false); }, 150); };

  const all = React.useMemo(() => lib.items.filter((i) => !hidden.includes(i.id)), [lib.items, hidden]);
  const nameQ = q.trim().toLowerCase();

  const matches = (i: Item, skip?: keyof Filters | 'q') =>
    (skip === 'browse' || f.browse === 'all' || (f.browse === 'images' ? i.kind === 'image' : i.kind === 'link')) &&
    (skip === 'coll' || !f.coll || memberOf(i, f.coll)) &&
    (skip === 'bg' || f.bg === 'any' || i.tone === f.bg) &&
    (skip === 'color' || !f.color || i.color === f.color) &&
    (skip === 'source' || !f.source || sourceOf(i) === f.source) &&
    (skip === 'q' || !nameQ || searchable(i).includes(nameQ));

  const filtered = all.filter((i) => matches(i));
  const visible = sort === 'oldest' ? [...filtered].reverse()
    : sort === 'az' ? [...filtered].sort((a, b) => (a.title || '').localeCompare(b.title || ''))
    : sort === 'colour' ? [...filtered].sort((a, b) => CORDER.indexOf(a.color || '') - CORDER.indexOf(b.color || ''))
    : filtered;

  const openIdx = openId ? visible.findIndex((i) => i.id === openId) : -1;
  const openItem = openId ? (visible[openIdx] || all.find((i) => i.id === openId) || null) : null;

  // ---------- actions ----------
  const deleteItem = (it: Item) => {
    setHidden((h) => [...h, it.id]);
    if (openId === it.id) setOpenId(null);
    deleteTimers.current[it.id] = window.setTimeout(() => { api.deleteItem(it.id); delete deleteTimers.current[it.id]; }, 5200);
    showToast({ kind: 'info', text: `Deleted “${it.title || 'Untitled'}”`, sub: 'Removed from your library and Documents\\Pandora', action: 'Undo',
      act: () => { window.clearTimeout(deleteTimers.current[it.id]); delete deleteTimers.current[it.id]; setHidden((h) => h.filter((x) => x !== it.id)); hideToast(); } });
  };
  // If the window closes, finish any deletes that were waiting for Undo.
  React.useEffect(() => {
    const flush = () => Object.keys(deleteTimers.current).forEach((id) => api.deleteItem(id));
    window.addEventListener('beforeunload', flush);
    return () => window.removeEventListener('beforeunload', flush);
  }, []);

  const addToColl = async (id: string, name: string) => {
    if (name === UNSORTED) { await api.updateItem(id, { collections: [] }); return; }
    await api.setInCollection(id, name, true);
    const it = lib.items.find((i) => i.id === id);
    showToast({ kind: 'ok', text: `Added to ${name}`, sub: it?.title, action: 'Undo', act: () => { api.setInCollection(id, name, false); hideToast(); } });
  };

  const intoColl = f.coll && f.coll !== UNSORTED ? f.coll : null;
  const markFresh = (id: string) => { setFresh((x) => [...x, id]); window.setTimeout(() => setFresh((x) => x.filter((y) => y !== id)), 2600); };
  const quickLink = async (text: string) => {
    setSaving((n) => n + 1);
    try {
      const { item, warning } = await api.quickSaveLink(text, intoColl);
      markFresh(item.id);
      showToast({ kind: 'ok', text: `Saved to ${item.collections[0] || UNSORTED}`, sub: warning || 'Colours are picked out automatically', action: 'View', act: () => { setOpenId(item.id); hideToast(); } });
    } catch (e) {
      showToast({ kind: 'bad', text: 'Couldn\'t save that link', sub: errText(e), action: 'Retry', act: () => { hideToast(); quickLink(text); } });
    } finally { setSaving((n) => n - 1); }
  };
  const quickFile = async (file: File) => {
    setSaving((n) => n + 1);
    try {
      const item = await api.quickSaveImage(new Uint8Array(await file.arrayBuffer()), fileExt(file.type), intoColl);
      markFresh(item.id);
      showToast({ kind: 'ok', text: `Saved to ${item.collections[0] || UNSORTED}`, action: 'View', act: () => { setOpenId(item.id); hideToast(); } });
    } catch (e) {
      showToast({ kind: 'bad', text: 'Couldn\'t save that image', sub: errText(e) });
    } finally { setSaving((n) => n - 1); }
  };

  // ---------- global keys, paste and drop ----------
  React.useEffect(() => {
    const typing = () => { const el = document.activeElement as HTMLElement | null; return !!el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA'); };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === '/' && !typing() && !openId) { e.preventDefault(); setView('gallery'); setSearchOpen(true); return; }
      if (e.key === 'Escape') { if (sortOpen) setSortOpen(false); else if (filtersOpen) setFiltersOpen(false); }
    };
    const onPaste = (e: ClipboardEvent) => {
      if (typing() || openId || searchOpen) return;
      const img = [...(e.clipboardData?.items || [])].find((i) => i.kind === 'file' && i.type.startsWith('image/'));
      if (img) { e.preventDefault(); const file = img.getAsFile(); if (file) quickFile(file); return; }
      const text = e.clipboardData?.getData('text/plain')?.trim();
      if (text && /^(https?:\/\/|www\.|pin\.it\/)/i.test(text)) { e.preventDefault(); quickLink(text); }
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('paste', onPaste);
    return () => { document.removeEventListener('keydown', onKey); document.removeEventListener('paste', onPaste); };
  });

  const onWindowDrop = (e: React.DragEvent) => {
    setFileOver(false);
    if (dragId) return;
    const file = [...e.dataTransfer.files].find((x) => x.type.startsWith('image/'));
    if (file) { e.preventDefault(); quickFile(file); return; }
    const url = e.dataTransfer.getData('text/uri-list');
    if (url) { e.preventDefault(); quickLink(url.split('\n')[0].trim()); }
  };

  // ---------- derived ----------
  const count = (fn: (i: Item) => boolean, skip: keyof Filters) => all.filter((i) => matches(i, skip) && fn(i)).length;
  const collRows = [...lib.collections, UNSORTED];
  const chips: { label: string; kind?: string; hex?: string; clear: () => void }[] = [];
  if (nameQ) chips.push({ label: `“${q.trim()}”`, kind: 'search', clear: () => setQ('') });
  if (f.coll) chips.push({ label: f.coll, kind: 'in', clear: () => setF({ ...f, coll: null }) });
  if (f.color) chips.push({ label: f.color, hex: (COLOR_SWATCHES.find(([n]) => n === f.color) || [])[1], clear: () => setF({ ...f, color: null }) });
  if (f.browse !== 'all') chips.push({ label: f.browse === 'images' ? 'screenshots only' : 'links only', clear: () => setF({ ...f, browse: 'all' }) });
  if (f.bg !== 'any') chips.push({ label: f.bg, kind: 'background', clear: () => setF({ ...f, bg: 'any' }) });
  if (f.source) chips.push({ label: f.source, kind: 'from', clear: () => setF({ ...f, source: null }) });
  const clearAll = () => { setF(NO_FILTERS); setQ(''); };
  const activeCount = [f.color, f.source, f.bg !== 'any', f.browse !== 'all', f.coll].filter(Boolean).length;

  const firstRun = loaded && lib.items.length === 0 && saving === 0;
  const emptyColl = !!f.coll && !all.some((i) => memberOf(i, f.coll!)) && saving === 0;
  const noMatch = !firstRun && !emptyColl && visible.length === 0 && saving === 0;

  const heading = f.coll ? f.coll : f.browse === 'images' ? 'Screenshots' : f.browse === 'links' ? 'Links' : 'All saves';

  return (
    <div
      className='relative flex min-h-screen flex-wrap bg-[#0F0F0F] text-white'
      onDragOver={(e) => { if (!dragId && [...e.dataTransfer.types].includes('Files')) { e.preventDefault(); setFileOver(true); } }}
      onDragLeave={(e) => { if (e.currentTarget === e.target) setFileOver(false); }}
      onDrop={onWindowDrop}
    >
      {/* ---------------- sidebar ---------------- */}
      <nav aria-label='Library' className='pd-side sticky top-0 flex h-screen w-[232px] max-w-full flex-none flex-col gap-[18px] overflow-y-auto border-r border-[#1F1F1F] px-3 pb-4 pt-5'>
        <div className='flex items-center gap-2.5 px-3'>
          <span className='flex size-7 items-center justify-center rounded-lg bg-white'><Mark size={16} color='#0F0F0F' /></span>
          <span className='text-[16px] font-semibold tracking-[-0.2px]'>Pandora</span>
        </div>

        <Section id='browse' title='Browse' collapsed={collapsed} setCollapsed={setCollapsed}>
          {([['all', 'Everything'], ['images', 'Screenshots'], ['links', 'Links']] as [Browse, string][]).map(([k, label]) => (
            <SideRow key={k} on={view === 'gallery' && f.browse === k} label={label}
              count={count((i) => k === 'all' || (k === 'images' ? i.kind === 'image' : i.kind === 'link'), 'browse')}
              onClick={() => { setF({ ...f, browse: k }); setView('gallery'); }} />
          ))}
        </Section>

        <Section id='colls' title='Collections' collapsed={collapsed} setCollapsed={setCollapsed}
          extra={<button type='button' aria-label='New collection' title='New collection' onClick={() => { setView('collections'); window.dispatchEvent(new Event('pd:new-collection')); }} className='mr-2 flex size-6 flex-none items-center justify-center rounded-full text-[#A3A3A3] hover:bg-[#1C1C1C] hover:text-white'><RiAddLine className='size-4' /></button>}>
          <SideRow on={view === 'collections'} label='All collections' count={lib.collections.length} icon={<RiLayoutGridLine className='mr-2.5 size-3.5' />} onClick={() => { setView('collections'); setF({ ...f, coll: null }); }} />
          {collRows.map((name) => {
            const tgt = !!dragId && dropTarget === name;
            return (
              <button
                key={name} type='button' title={name}
                onClick={() => { setF({ ...f, coll: f.coll === name ? null : name }); setView('gallery'); }}
                onDragOver={(e) => { if (!dragId) return; e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; if (dropTarget !== name) setDropTarget(name); }}
                onDragLeave={() => { if (dropTarget === name) setDropTarget(null); }}
                onDrop={(e) => { e.preventDefault(); e.stopPropagation(); const id = dragId; setDragId(null); setDropTarget(null); if (id) addToColl(id, name); }}
                className={`flex h-9 items-center rounded-[10px] px-3 text-[14px] ${tgt ? 'bg-[rgba(51,92,255,0.18)] font-semibold text-white shadow-[inset_0_0_0_1.5px_#335CFF]' : view === 'gallery' && f.coll === name ? 'bg-[#1C1C1C] font-semibold text-white' : 'text-[#D1D1D1] hover:bg-[#161616]'}`}
              >
                <span aria-hidden className='mr-2.5 size-3.5 flex-none rounded' style={{ background: collArt(name) }} />
                <span className='min-w-0 flex-1 truncate text-left'>{name}</span>
                {tgt ? <span className='ml-2 flex h-5 items-center rounded-full bg-[#335CFF] px-1.5 text-[11px] font-semibold'>+ Add</span>
                  : <span className='ml-2 text-[13px] text-[#8C8C8C]'>{all.filter((i) => memberOf(i, name)).length}</span>}
              </button>
            );
          })}
        </Section>

        <Section id='bg' title='Background' collapsed={collapsed} setCollapsed={setCollapsed}>
          <div role='radiogroup' aria-label='Background' className='mx-3 mt-1 flex gap-0.5 rounded-full bg-[#1C1C1C] p-[3px]'>
            {([['any', 'All'], ['light', 'Light'], ['dark', 'Dark']] as const).map(([k, label]) => (
              <button key={k} type='button' role='radio' aria-checked={f.bg === k} onClick={() => { setF({ ...f, bg: k }); setView('gallery'); }}
                className={`h-[30px] flex-1 rounded-full text-[13px] ${f.bg === k ? 'bg-[#333333] font-semibold text-white shadow-[0_1px_2px_rgba(0,0,0,0.4)]' : 'font-medium text-[#A3A3A3]'}`}>{label}</button>
            ))}
          </div>
        </Section>

        <Section id='colour' title='Colour' collapsed={collapsed} setCollapsed={setCollapsed}>
          <div className='grid grid-cols-7 gap-1.5 px-3 pt-1.5'>
            {COLOR_SWATCHES.map(([name, hex]) => (
              <button key={name} type='button' aria-label={name} title={name} aria-pressed={f.color === name}
                onClick={() => { setF({ ...f, color: f.color === name ? null : name }); setView('gallery'); }}
                className={`flex size-6 items-center justify-center rounded-full border ${hex === '#0A0A0A' ? 'border-[#333333]' : 'border-white/10'} ${f.color === name ? 'ring-2 ring-white ring-offset-2 ring-offset-[#0F0F0F]' : ''}`}
                style={{ background: hex }}>
                {f.color === name && <RiCheckLine className='size-3' style={{ color: LIGHT_HEX.has(hex) ? '#0F0F0F' : '#FFFFFF' }} />}
              </button>
            ))}
          </div>
          {f.color && (
            <div className='mx-3 mt-2.5 flex h-8 items-center gap-2 rounded-full bg-[rgba(51,92,255,0.16)] pl-2.5 pr-1 text-[#97BAFF]'>
              <span className='size-3.5 rounded-full shadow-[inset_0_0_0_1px_rgba(255,255,255,0.2)]' style={{ background: (COLOR_SWATCHES.find(([n]) => n === f.color) || [])[1] }} />
              <span className='flex-1 text-[13px] font-medium'>{f.color}</span>
              <button type='button' aria-label='Clear colour' onClick={() => setF({ ...f, color: null })} className='flex size-6 items-center justify-center rounded-full hover:bg-white/10'><RiCloseLine className='size-3.5' /></button>
            </div>
          )}
        </Section>

        <Section id='sources' title='Sources' collapsed={collapsed} setCollapsed={setCollapsed}>
          {SOURCES.map((s) => {
            const n = count((i) => sourceOf(i) === s, 'source');
            if (!n && f.source !== s) return null;
            return <SideRow key={s} on={f.source === s} label={s} count={n} onClick={() => { setF({ ...f, source: f.source === s ? null : s }); setView('gallery'); }} />;
          })}
        </Section>

        <section aria-label='Add to Pandora' className='mt-auto flex flex-col gap-2.5 rounded-2xl border border-[#262626] bg-[#161616] p-3'>
          <div className='flex flex-col items-center gap-1.5 px-1 pb-1 pt-2.5 text-center'>
            <span className='flex size-9 items-center justify-center rounded-full bg-[#262626]'><RiUploadLine className='size-[18px]' /></span>
            <div className='text-[14px] font-medium'>{saving ? 'Saving…' : intoColl ? `Add to ${intoColl}` : 'Add to Pandora'}</div>
            <div className='text-[12px] leading-4 text-[#8C8C8C]'>{intoColl ? `Saves go straight into ${intoColl}` : 'Paste a link, or drop / Ctrl V a screenshot'}</div>
          </div>
          <div className='flex h-9 items-center gap-2 rounded-full border border-[#262626] bg-[#0F0F0F] px-3'>
            <RiLink className='size-3.5 flex-none text-[#8C8C8C]' />
            <label htmlFor='add-link' className='sr-only'>Link to save</label>
            <input id='add-link' value={draft} onChange={(e) => setDraft(e.target.value)} placeholder='https://pin.it/…'
              onKeyDown={(e) => { if (e.key === 'Enter' && draft.trim()) { quickLink(draft.trim()); setDraft(''); } }}
              className='min-w-0 flex-1 bg-transparent text-[13px] outline-none' />
          </div>
          <button type='button' disabled={!draft.trim()} onClick={() => { quickLink(draft.trim()); setDraft(''); }}
            className='h-10 w-full rounded-full bg-white text-[14px] font-semibold text-[#0F0F0F] disabled:bg-[#262626] disabled:text-[#7B7B7B]'>Done</button>
        </section>

        <div className='flex flex-col gap-2.5 px-3 text-[12px] text-[#7B7B7B]'>
          <div>{all.length} saves</div>
          <div className='flex flex-wrap items-center gap-1.5'>
            <Key>/</Key> search <Key className='ml-1.5'>Ctrl V</Key> save
          </div>
          <div className='flex items-center gap-1.5'><Key>Ctrl Shift P</Key> widget</div>
        </div>
      </nav>

      {/* ---------------- main ---------------- */}
      <main className='flex min-w-0 flex-[999_1_640px] flex-col gap-4 px-6 pb-10 pt-[18px]'>
        {view === 'collections' ? (
          <CollectionsView lib={lib} all={all} onOpen={(name) => { setF({ ...NO_FILTERS, coll: name }); setView('gallery'); }} showToast={showToast} />
        ) : (
          <>
            <div className='flex flex-wrap items-center gap-3'>
              <div className='mr-auto flex min-w-0 items-baseline gap-3'>
                <h1 className='m-0 text-[18px] font-semibold tracking-[-0.2px]'>{heading}</h1>
                <span className='text-[15px] text-[#8C8C8C]'>{f.coll ? `${all.filter((i) => memberOf(i, f.coll!)).length} saves` : 'Everything you pasted into Pandora'}</span>
              </div>
              <div className='flex h-10 w-[420px] max-w-full items-center gap-2.5 rounded-full border border-[#262626] bg-[#1C1C1C] pl-4 pr-2 hover:border-[#333333]'>
                <RiSearchLine className='size-4 flex-none text-[#8C8C8C]' />
                <button type='button' ref={searchRef} onClick={() => setSearchOpen(true)} aria-label='Search saves'
                  className={`min-w-0 flex-1 truncate text-left text-[14px] outline-none ${q ? 'text-white' : 'text-[#8C8C8C]'}`}>{q || 'Search titles, text in screenshots, collections…'}</button>
                {q ? <button type='button' aria-label='Clear search' onClick={() => setQ('')} className='flex size-6 items-center justify-center rounded-full bg-[#262626]'><RiCloseLine className='size-3.5' /></button>
                  : <span aria-hidden className='flex size-6 items-center justify-center rounded-full bg-[#262626] text-[12px] font-medium text-[#D1D1D1] shadow-[inset_0_0_0_1px_#333333]'>/</span>}
              </div>
            </div>

            {!firstRun && (
              <>
                <div className='flex flex-wrap items-center gap-2'>
                  <span className='mr-1 text-[14px] text-[#8C8C8C]'>
                    <span className='font-semibold text-white'>{visible.length}</span> {chips.length ? `of ${all.length} saves match` : visible.length === 1 ? 'save' : 'saves'}
                  </span>
                  {chips.map((c) => (
                    <button key={c.label + (c.kind || '')} type='button' onClick={c.clear} aria-label={`Remove filter ${c.label}`}
                      className={`pd-pop-in flex h-[30px] items-center gap-1.5 rounded-full pl-3 pr-2 text-[13px] font-medium ${c.hex ? 'bg-[rgba(51,92,255,0.16)] text-[#97BAFF]' : 'bg-[#1C1C1C] text-white'}`}>
                      {c.hex && <span className='size-3 rounded-full shadow-[inset_0_0_0_1px_rgba(255,255,255,0.2)]' style={{ background: c.hex }} />}
                      {c.kind && <span className='text-[#8C8C8C]'>{c.kind}</span>}{c.label}
                      <RiCloseLine className='size-3.5 text-[#A3A3A3]' />
                    </button>
                  ))}
                  {chips.length > 0 && <button type='button' onClick={clearAll} className='h-[30px] rounded-full border border-[#333333] px-3 text-[13px] font-medium text-[#D1D1D1]'>Clear all</button>}
                  <span className='flex-1' />
                  <button type='button' onClick={() => { setFiltersOpen(!filtersOpen); setSortOpen(false); }} aria-label='Filters' title='Filters' aria-expanded={filtersOpen}
                    className={`relative flex size-9 items-center justify-center rounded-full border ${filtersOpen ? 'border-white bg-white text-[#0F0F0F]' : 'border-[#262626] bg-[#1C1C1C] text-white'}`}>
                    <RiEqualizerLine className='size-[18px]' />
                    {activeCount > 0 && <span className='absolute -right-1 -top-1 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-[#335CFF] px-1 text-[11px] font-semibold text-white shadow-[0_0_0_2px_#0F0F0F]'>{activeCount}</span>}
                  </button>
                  <div className='relative'>
                    <button type='button' onClick={() => { setSortOpen(!sortOpen); setFiltersOpen(false); }} aria-haspopup='menu' aria-expanded={sortOpen}
                      className={`flex h-9 items-center gap-2 rounded-full border pl-4 pr-3 text-[14px] font-medium ${sortOpen ? 'border-[#4A4A4A] bg-[#262626]' : 'border-[#262626] bg-[#1C1C1C]'}`}>
                      {{ recent: 'Recent', oldest: 'Oldest', az: 'Title', colour: 'Colour' }[sort]}
                      <RiArrowDownSLine className={`size-4 text-[#A3A3A3] transition-transform ${sortOpen ? 'rotate-180' : ''}`} />
                    </button>
                    {sortOpen && (
                      <div role='menu' aria-label='Sort saves' className='pd-pop-in absolute right-0 top-11 z-[15] origin-top-right flex w-[220px] flex-col rounded-2xl bg-[#262626] p-1.5 shadow-[0_16px_40px_rgba(0,0,0,0.5)]'>
                        <div className='flex h-[26px] items-center px-2.5 text-[12px] font-medium text-[#A3A3A3]'>Sort by</div>
                        {([['recent', 'Recent', 'newest first'], ['oldest', 'Oldest', 'first saved'], ['az', 'Title', 'A–Z'], ['colour', 'Colour', 'grouped']] as [Sort, string, string][]).map(([k, label, hint]) => (
                          <button key={k} type='button' role='menuitemradio' aria-checked={sort === k} onClick={() => { setSort(k); setSortOpen(false); }}
                            className='flex h-[38px] items-center gap-2.5 rounded-[10px] px-2.5 text-left text-[14px] font-medium hover:bg-[#333333]'>
                            <span className='flex-1'>{label}</span><span className='text-[12px] font-normal text-[#8C8C8C]'>{hint}</span>
                            <span className='flex w-3.5'>{sort === k && <RiCheckLine className='size-3.5' />}</span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                {filtersOpen && (
                  <FiltersPanel group={fGroup} setGroup={setFGroup} f={f} setF={setF} lib={lib} all={all} matches={matches}
                    summary={activeCount ? `${activeCount} ${activeCount === 1 ? 'filter' : 'filters'} on` : 'No filters on'} onClear={clearAll} onDone={() => setFiltersOpen(false)} />
                )}
              </>
            )}

            {(visible.length > 0 || saving > 0) && (
              <Masonry
                lead={Array.from({ length: saving }).map((_, k) => (
                  <article key={`s${k}`} className='pd-card overflow-hidden rounded-xl border border-[rgba(51,92,255,0.55)] bg-[#1C1C1C]'>
                    <div className='pd-shimmer h-[180px]' />
                    <div className='flex flex-col gap-1.5 px-3 pb-3 pt-2.5'>
                      <span className='flex items-center gap-1.5 text-[12px] text-[#97BAFF]'><Mark size={10} color='#97BAFF' />Pandora is fetching it…</span>
                      <div className='flex gap-1.5'><span className='pd-shimmer h-4 w-[42px] rounded-full' /><span className='pd-shimmer h-4 w-16 rounded-full' /></div>
                    </div>
                  </article>
                ))}
                items={visible}
                render={(it, k) => (
                  <Card key={it.id} it={it} index={k} fresh={fresh.includes(it.id)} dragging={dragId === it.id}
                    onOpen={() => setOpenId(it.id)}
                    onDragStart={(e) => { e.dataTransfer.setData('text/plain', it.title); e.dataTransfer.effectAllowed = 'copy'; setDragId(it.id); }}
                    onDragEnd={() => { setDragId(null); setDropTarget(null); }} />
                )}
              />
            )}

            {firstRun && <FirstRun />}

            {emptyColl && (
              <div className='pd-rise flex flex-col items-center gap-3 rounded-2xl border border-dashed border-[#333333] px-6 py-[88px] text-center'>
                <span aria-hidden className='size-14 rounded-2xl shadow-[inset_0_0_0_1px_rgba(255,255,255,0.08)]' style={{ background: collArt(f.coll!) }} />
                <div className='text-[16px] font-semibold'>Nothing in {f.coll} yet</div>
                <div className='max-w-[400px] text-[14px] leading-5 text-[#A3A3A3]'>Drag saves onto it in the sidebar, or press <b className='font-medium text-white'>Ctrl V</b> while it's open to save straight in.</div>
                <button type='button' onClick={clearAll} className='mt-1 h-10 rounded-full border border-[#3D3D3D] px-[18px] text-[14px] font-semibold'>Browse all saves</button>
              </div>
            )}

            {noMatch && (
              <div className='pd-rise flex flex-col items-center gap-3 rounded-2xl border border-dashed border-[#333333] px-6 py-24 text-center'>
                <span aria-hidden className='flex size-12 items-center justify-center rounded-full border border-[#262626] bg-[#1C1C1C]'><RiSearchLine className='size-5 text-[#A3A3A3]' /></span>
                <div className='text-[16px] font-semibold'>Nothing matches these filters</div>
                <div className='max-w-[360px] text-[14px] leading-5 text-[#8C8C8C]'>Try removing one of them, or clear everything to see all {all.length} saves.</div>
                <button type='button' onClick={clearAll} className='mt-1 h-10 rounded-full bg-white px-[18px] text-[14px] font-semibold text-[#0F0F0F]'>Clear filters</button>
              </div>
            )}
          </>
        )}
      </main>

      {openItem && (
        <Details
          it={openItem} lib={lib} all={all} leaving={detailsLeaving}
          pos={openIdx >= 0 ? `${openIdx + 1} of ${visible.length}` : ''}
          onClose={closeDetails}
          onStep={(d) => { if (openIdx < 0 || !visible.length) return; setOpenId(visible[(openIdx + d + visible.length) % visible.length].id); }}
          onOpen={setOpenId} onDelete={() => deleteItem(openItem)} showToast={showToast}
        />
      )}

      {searchOpen && (
        <SearchOverlay
          lib={lib} all={all} initial={q} browse={f.browse} leaving={searchLeaving}
          onClose={closeSearch}
          onApply={(text, browse) => { setQ(text); setF({ ...f, browse }); setView('gallery'); closeSearch(); }}
          onOpenItem={(id) => { closeSearch(); setOpenId(id); }}
          onFilter={(patch) => { setF({ ...NO_FILTERS, ...patch }); setQ(''); setView('gallery'); closeSearch(); }}
        />
      )}

      {fileOver && (
        <div className='pd-fade-in pointer-events-none fixed inset-3 z-[70] flex items-center justify-center rounded-3xl border-2 border-dashed border-[#335CFF] bg-[rgba(51,92,255,0.10)]'>
          <div className='flex items-center gap-3 rounded-full bg-[#262626] px-5 py-3 text-[15px] font-semibold'><RiUploadLine className='size-5' />Drop to save{intoColl ? ` into ${intoColl}` : ''}</div>
        </div>
      )}

      {toast && <ToastView t={toast} leaving={toastLeaving} onClose={hideToast} />}
    </div>
  );
}

// ---------------- small pieces ----------------
function Key({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  return <span className={`rounded border border-[#333333] px-[5px] text-[#A3A3A3] ${className}`}>{children}</span>;
}

function Section({ id, title, extra, children, collapsed, setCollapsed }: {
  id: string; title: string; extra?: React.ReactNode; children: React.ReactNode;
  collapsed: Record<string, boolean>; setCollapsed: (c: Record<string, boolean>) => void;
}) {
  const open = !collapsed[id];
  return (
    <div className='flex flex-col gap-0.5'>
      <div className='flex items-center'>
        <button type='button' aria-expanded={open} onClick={() => setCollapsed({ ...collapsed, [id]: open })}
          className='flex h-[30px] min-w-0 flex-1 items-center gap-2 rounded-lg px-3 text-[13px] font-medium text-[#8C8C8C] hover:text-[#D1D1D1]'>
          <span className='flex-1 text-left'>{title}</span>
          <RiArrowDownSLine className={`size-4 transition-transform ${open ? '' : '-rotate-90'}`} />
        </button>
        {extra}
      </div>
      <div className={`pd-collapse ${open ? '' : 'pd-closed'}`} aria-hidden={!open}><div className='flex flex-col gap-0.5'>{children}</div></div>
    </div>
  );
}

function SideRow({ on, label, count, icon, onClick }: { on: boolean; label: string; count: number; icon?: React.ReactNode; onClick: () => void }) {
  return (
    <button type='button' onClick={onClick} className={`flex h-9 items-center rounded-[10px] px-3 text-[14px] ${on ? 'bg-[#1C1C1C] font-semibold text-white' : 'text-[#D1D1D1] hover:bg-[#161616]'}`}>
      {icon}<span className='flex-1 truncate text-left'>{label}</span><span className='text-[13px] text-[#8C8C8C]'>{count}</span>
    </button>
  );
}

function TypePill({ it }: { it: Item }) {
  return it.kind === 'link'
    ? <span className='flex h-5 flex-none items-center rounded-full bg-[rgba(51,92,255,0.18)] px-2 text-[11px] font-medium text-[#97BAFF]'>Link</span>
    : <span className='flex h-5 flex-none items-center rounded-full bg-[rgba(31,193,107,0.16)] px-2 text-[11px] font-medium text-[#3EE089]'>Screenshot</span>;
}

function Thumb({ it, className = '', full = false }: { it: Item; className?: string; full?: boolean }) {
  const src = full ? imgSrc(it) : thumbSrc(it);
  const [loaded, setLoaded] = React.useState(false);
  if (src) return <img src={src} alt='' loading='lazy' decoding='async' draggable={false} onLoad={() => setLoaded(true)} className={`pd-img-load block size-full object-cover transition-opacity duration-300 ${loaded ? 'pd-loaded' : ''} ${className}`} />;
  return (
    <div className={`flex size-full flex-col items-center justify-center gap-1.5 bg-[#1C2433] text-[#97BAFF] ${className}`}>
      <RiLink className='size-6' /><span className='max-w-[80%] truncate text-[12px]'>{it.site || 'Link'}</span>
    </div>
  );
}

function Card({ it, index, fresh, dragging, onOpen, onDragStart, onDragEnd }: {
  it: Item; index: number; fresh: boolean; dragging: boolean; onOpen: () => void; onDragStart: (e: React.DragEvent) => void; onDragEnd: () => void;
}) {
  const ratio = it.width && it.height ? `${it.width} / ${it.height}` : '4 / 3';
  return (
    <article draggable onDragStart={onDragStart} onDragEnd={onDragEnd} style={{ '--d': `${Math.min(index, 14) * 28}ms` }}
      className={`pd-card group cursor-pointer overflow-hidden rounded-xl border bg-[#1C1C1C] ${fresh ? 'border-[rgba(51,92,255,0.55)]' : 'border-[#262626] hover:border-[#333333]'} ${dragging ? 'opacity-35' : ''}`}>
      <button type='button' onClick={onOpen} aria-label={`Open ${it.title || 'save'}`} className='pd-card-img relative block w-full overflow-hidden text-left outline-none focus-visible:ring-2 focus-visible:ring-[#335CFF]' style={{ aspectRatio: ratio, maxHeight: 420 }}>
        <Thumb it={it} />
        {fresh && <span className='pd-badge absolute right-2.5 top-2.5 flex h-[22px] items-center rounded-full bg-[#335CFF] px-2 text-[11px] font-semibold'>New</span>}
        {it.kind === 'link' && imgSrc(it) && <span className='absolute left-2.5 top-2.5 flex size-[22px] items-center justify-center rounded-md bg-black/45'><RiLink className='size-3' /></span>}
        <span className='absolute bottom-2.5 right-2.5 flex size-[30px] translate-y-1 items-center justify-center rounded-full bg-[rgba(23,23,23,0.72)] opacity-0 transition-all duration-200 group-hover:translate-y-0 group-hover:opacity-100'><RiArrowRightUpLine className='size-3.5' /></span>
      </button>
      <div className='flex flex-col gap-[3px] px-3 pb-3 pt-2.5'>
        <div className='truncate text-[14px] font-medium leading-5'>{it.title || 'Untitled'}</div>
        <div className='mt-[3px] flex min-w-0 items-center gap-1.5'>
          <TypePill it={it} />
          {it.palette.slice(0, 3).map((h) => <span key={h} aria-hidden className='size-2.5 flex-none rounded-full shadow-[inset_0_0_0_1px_rgba(255,255,255,0.15)]' style={{ background: h }} />)}
          <span className='min-w-0 truncate text-[12px] leading-4 text-[#8C8C8C]'>{it.collections.length ? it.collections.join(' · ') : it.site || ''}</span>
        </div>
      </div>
    </article>
  );
}

function searchable(i: Item) {
  return [i.title, i.site, i.url, i.text, ...i.collections, ...i.comments.map((c) => c.text)].join('\n').toLowerCase();
}

// Masonry that fills left-to-right, newest first, by always adding to the
// shortest column (estimated from each image's shape).
function Masonry<T extends Item>({ items, render, lead }: { items: T[]; render: (it: T, index: number) => React.ReactNode; lead?: React.ReactNode[] }) {
  const ref = React.useRef<HTMLDivElement>(null);
  const [width, setWidth] = React.useState(1100);
  React.useLayoutEffect(() => {
    const el = ref.current; if (!el) return;
    const ro = new ResizeObserver(([e]) => setWidth(e.contentRect.width));
    ro.observe(el); setWidth(el.clientWidth);
    return () => ro.disconnect();
  }, []);
  const gap = 14;
  const n = Math.max(1, Math.min(7, Math.floor((width + gap) / (220 + gap))));
  const colW = (width - gap * (n - 1)) / n;
  const cols: React.ReactNode[][] = Array.from({ length: n }, () => []);
  const h = new Array(n).fill(0);
  const put = (node: React.ReactNode, est: number) => { const c = h.indexOf(Math.min(...h)); cols[c].push(node); h[c] += est + gap; };
  (lead || []).forEach((node) => put(node, 250));
  items.forEach((it, k) => {
    const ratio = it.width && it.height ? it.height / it.width : 0.75;
    put(render(it, k), Math.min(colW * ratio, 420) + 74);
  });
  return (
    <div ref={ref} className='flex items-start gap-[14px]'>
      {cols.map((c, k) => <div key={k} className='flex min-w-0 flex-1 flex-col gap-[14px]'>{c}</div>)}
    </div>
  );
}

const STOP = new Set(['the', 'and', 'for', 'you', 'your', 'with', 'this', 'that', 'from', 'are', 'all', 'our', 'more', 'get', 'now', 'new', 'can', 'will', 'not', 'has', 'have', 'was', 'its', 'out', 'how', 'per']);

function SearchOverlay({ lib, all, initial, browse, leaving, onClose, onApply, onOpenItem, onFilter }: {
  lib: Library; all: Item[]; initial: string; browse: Browse; leaving: boolean;
  onClose: () => void; onApply: (q: string, browse: Browse) => void; onOpenItem: (id: string) => void; onFilter: (f: Partial<Filters>) => void;
}) {
  const [q, setQ] = React.useState(initial);
  const [type, setType] = React.useState<Browse>(browse);
  const [recent, setRecent] = React.useState<string[]>(() => { try { return JSON.parse(localStorage.getItem('pd-recent') || '[]'); } catch { return []; } });
  const remember = (text: string) => {
    const t = text.trim(); if (!t) return;
    const next = [t, ...recent.filter((r) => r.toLowerCase() !== t.toLowerCase())].slice(0, 8);
    setRecent(next); try { localStorage.setItem('pd-recent', JSON.stringify(next)); } catch { /* ignore */ }
  };
  const query = q.trim().toLowerCase();
  const pool = all.filter((i) => type === 'all' || (type === 'images' ? i.kind === 'image' : i.kind === 'link'));
  const hits = query ? pool.filter((i) => searchable(i).includes(query)) : [];
  const why = (i: Item) => {
    if ((i.title || '').toLowerCase().includes(query)) return null;
    const line = (i.text || '').split('\n').find((l) => l.toLowerCase().includes(query));
    if (line) return { label: 'in image', text: line };
    const c = i.collections.find((x) => x.toLowerCase().includes(query)); if (c) return { label: 'collection', text: c };
    const cm = i.comments.find((x) => x.text.toLowerCase().includes(query)); if (cm) return { label: 'comment', text: cm.text };
    if ((i.site || '').toLowerCase().includes(query) || (i.url || '').toLowerCase().includes(query)) return { label: 'from', text: i.site || i.url || '' };
    return null;
  };
  const collHits = query ? [...lib.collections, UNSORTED].filter((c) => c.toLowerCase().includes(query)) : [];
  const colourHits = query ? COLOR_SWATCHES.filter(([n]) => n.toLowerCase().startsWith(query)) : [];

  // Phrases that show up in your screenshots, most common first.
  const phrases = React.useMemo(() => {
    const m = new Map<string, { label: string; n: number }>();
    for (const i of all) {
      const seen = new Set<string>();
      for (const line of (i.text || '').split('\n')) {
        const words = line.split(' ').filter(Boolean);
        if (words.length < 1 || words.length > 4 || line.length < 4 || line.length > 28) continue;
        if (words.length === 1 && (STOP.has(line.toLowerCase()) || line.length < 5)) continue;
        const k = line.toLowerCase();
        if (seen.has(k)) continue; seen.add(k);
        const e = m.get(k); if (e) e.n++; else m.set(k, { label: line, n: 1 });
      }
    }
    return [...m.values()].sort((a, b) => b.n - a.n || a.label.length - b.label.length).slice(0, 12);
  }, [all]);

  const go = () => { remember(q); onApply(q.trim(), type); };
  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.preventDefault(); onClose(); } };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  });

  const head = (t: string, extra?: React.ReactNode) => <div className='flex items-center gap-2 pb-2.5 pt-1'><span className='flex-1 text-[13px] font-medium text-[#A3A3A3]'>{t}</span>{extra}</div>;
  const sources = SOURCES.map((s) => ({ s, n: all.filter((i) => sourceOf(i) === s).length })).filter((x) => x.n);

  return (
    <div className='fixed inset-0 z-40 flex items-start justify-center px-6 pb-6 pt-[80px]'>
      <button type='button' aria-label='Close search' onClick={onClose} className={`${leaving ? 'pd-fade-out' : 'pd-fade-in'} absolute inset-0 cursor-default bg-[rgba(10,10,10,0.6)] backdrop-blur-[6px]`} />
      <div role='dialog' aria-label='Search Pandora' className={`${leaving ? 'pd-lift-out' : 'pd-drop'} relative flex max-h-[calc(100vh-110px)] w-[820px] max-w-full flex-col overflow-hidden rounded-[24px] border border-[#262626] bg-[#1C1C1C] shadow-[0_30px_80px_rgba(0,0,0,0.6)]`}>
        <div className='flex flex-none items-center gap-2.5 border-b border-[#262626] py-3 pl-5 pr-3'>
          <RiSearchLine className='size-5 flex-none text-[#8C8C8C]' />
          <label htmlFor='sq' className='sr-only'>Search your saves</label>
          <input id='sq' autoFocus value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') go(); }}
            placeholder='Titles, words in screenshots, collections, sites, comments…' className='h-10 min-w-0 flex-1 bg-transparent text-[17px] outline-none' />
          <div role='radiogroup' aria-label='Kind' className='flex flex-none gap-0.5 rounded-full bg-[#0F0F0F] p-[3px]'>
            {([['all', 'All'], ['images', 'Screenshots'], ['links', 'Links']] as [Browse, string][]).map(([k, label]) => (
              <button key={k} type='button' role='radio' aria-checked={type === k} onClick={() => setType(k)}
                className={`h-8 rounded-full px-3 text-[13px] ${type === k ? 'bg-[#333333] font-semibold text-white' : 'font-medium text-[#A3A3A3]'}`}>{label}</button>
            ))}
          </div>
          <span className='ml-1 flex h-6 items-center rounded-md border border-[#333333] px-1.5 text-[11px] text-[#A3A3A3]'>Esc</span>
        </div>

        <div className='pd-thin min-h-0 flex-1 overflow-y-auto px-5 pb-5 pt-3'>
          {!query ? (
            <div className='flex flex-col gap-5'>
              {recent.length > 0 && (
                <section>
                  {head('Recent', <button type='button' onClick={() => { setRecent([]); try { localStorage.removeItem('pd-recent'); } catch { /* ignore */ } }} className='text-[12px] text-[#8C8C8C] hover:text-white'>Clear</button>)}
                  <div className='flex flex-wrap gap-2'>
                    {recent.map((r) => <button key={r} type='button' onClick={() => setQ(r)} className='flex h-9 items-center gap-2 rounded-full bg-[#262626] px-3.5 text-[14px] hover:bg-[#333333]'><RiSearchLine className='size-3.5 text-[#A3A3A3]' />{r}</button>)}
                  </div>
                </section>
              )}
              {phrases.length > 0 && (
                <section>
                  {head('Words in your screenshots')}
                  <div className='flex flex-wrap gap-2'>
                    {phrases.map((p) => <button key={p.label} type='button' onClick={() => setQ(p.label)} className='flex h-9 items-center gap-2 rounded-full border border-[#333333] px-3.5 text-[14px] hover:bg-[#262626]'>“{p.label}”{p.n > 1 && <span className='text-[12px] text-[#8C8C8C]'>{p.n}</span>}</button>)}
                  </div>
                </section>
              )}
              {lib.collections.length > 0 && (
                <section>
                  {head('Collections')}
                  <div className='grid grid-cols-4 gap-3'>
                    {lib.collections.slice(0, 8).map((c) => {
                      const cover = all.filter((i) => i.collections.includes(c) && i.image).slice(0, 2);
                      return (
                        <button key={c} type='button' onClick={() => onFilter({ coll: c })} className='flex min-w-0 flex-col gap-2 text-left'>
                          <span className='relative block h-[88px] w-full overflow-hidden rounded-[14px]' style={{ background: collArt(c) }}>
                            {cover.map((v, k) => <span key={v.id} className='absolute bottom-2 size-10 overflow-hidden rounded-lg border-2 border-[#1C1C1C]' style={{ left: 8 + k * 26 }}><Thumb it={v} /></span>)}
                          </span>
                          <span className='truncate text-[13px] font-medium'>{c}<span className='ml-1.5 font-normal text-[#8C8C8C]'>{all.filter((i) => i.collections.includes(c)).length}</span></span>
                        </button>
                      );
                    })}
                  </div>
                </section>
              )}
              <div className='grid grid-cols-2 gap-5'>
                {sources.length > 0 && (
                  <section>
                    {head('Sources')}
                    <div className='flex flex-wrap gap-3'>
                      {sources.map(({ s, n }) => (
                        <button key={s} type='button' onClick={() => onFilter({ source: s })} className='flex w-[64px] flex-col items-center gap-1.5 text-[12px] font-medium'>
                          <span className='flex size-12 items-center justify-center rounded-[14px] text-[17px] font-bold' style={{ background: SOURCE_META[s][1] }}>{SOURCE_META[s][0]}</span>{s}<span className='-mt-1 text-[11px] text-[#8C8C8C]'>{n}</span>
                        </button>
                      ))}
                    </div>
                  </section>
                )}
                <section>
                  {head('Colours')}
                  <div className='flex flex-wrap gap-2'>
                    {COLOR_SWATCHES.map(([n, hex]) => {
                      const c = all.filter((i) => i.color === n).length;
                      return <button key={n} type='button' disabled={!c} onClick={() => onFilter({ color: n })} title={`${n} · ${c}`} aria-label={`${n}, ${c} saves`}
                        className='size-8 rounded-full border border-white/10 disabled:opacity-25' style={{ background: hex }} />;
                    })}
                  </div>
                </section>
              </div>
            </div>
          ) : (
            <div className='flex flex-col gap-5'>
              {(collHits.length > 0 || colourHits.length > 0) && (
                <div className='flex flex-wrap gap-2'>
                  {collHits.map((c) => <button key={c} type='button' onClick={() => onFilter({ coll: c })} className='flex h-9 items-center gap-2 rounded-full bg-[#262626] pl-2 pr-3.5 text-[14px] hover:bg-[#333333]'><span className='size-5 rounded-md' style={{ background: collArt(c) }} /><span className='text-[#A3A3A3]'>Collection</span>{c}</button>)}
                  {colourHits.map(([n, hex]) => <button key={n} type='button' onClick={() => onFilter({ color: n })} className='flex h-9 items-center gap-2 rounded-full bg-[rgba(51,92,255,0.16)] pl-2 pr-3.5 text-[14px] text-[#97BAFF]'><span className='size-5 rounded-full' style={{ background: hex }} />Colour · {n}</button>)}
                </div>
              )}
              <section>
                {head(hits.length ? `${hits.length} ${hits.length === 1 ? 'save' : 'saves'}` : 'No saves match', hits.length > 8 ? <button type='button' onClick={go} className='text-[13px] font-medium text-[#97BAFF]'>Show all in gallery</button> : undefined)}
                {hits.length === 0 ? (
                  <p className='m-0 py-6 text-center text-[14px] text-[#8C8C8C]'>Nothing with “{q.trim()}” in its title, text, collections, site or comments.</p>
                ) : (
                  <div className='grid grid-cols-4 gap-3'>
                    {hits.slice(0, 12).map((i) => {
                      const w = why(i);
                      return (
                        <button key={i.id} type='button' onClick={() => { remember(q); onOpenItem(i.id); }} className='flex min-w-0 flex-col gap-1.5 rounded-[14px] p-1.5 text-left hover:bg-[#262626]'>
                          <span className='block aspect-[4/3] w-full overflow-hidden rounded-[10px] bg-[#262626]'><Thumb it={i} /></span>
                          <span className='truncate px-0.5 text-[13px] font-medium'>{i.title || 'Untitled'}</span>
                          {w && <span className='truncate px-0.5 text-[12px] text-[#8C8C8C]'><span className='text-[#97BAFF]'>{w.label}</span> · {w.text}</span>}
                        </button>
                      );
                    })}
                  </div>
                )}
              </section>
            </div>
          )}
        </div>

        {query && hits.length > 0 && (
          <div className='flex flex-none items-center gap-3 border-t border-[#262626] px-5 py-3'>
            <span className='flex-1 text-[13px] text-[#8C8C8C]'>Press <b className='font-medium text-white'>Enter</b> to filter the gallery by “{q.trim()}”</span>
            <button type='button' onClick={go} className='h-9 rounded-full bg-white px-4 text-[14px] font-semibold text-[#0F0F0F]'>Show {hits.length} in gallery</button>
          </div>
        )}
      </div>
    </div>
  );
}

function ToastView({ t, leaving, onClose }: { t: Toast; leaving: boolean; onClose: () => void }) {
  return (
    <div role='status' className={`${leaving ? 'pd-toast-out' : 'pd-toast'} fixed bottom-7 left-1/2 z-[80] flex max-w-[calc(100%-48px)] -translate-x-1/2 items-center gap-3 rounded-full border bg-[#262626] py-2 pl-3 pr-2 shadow-[0_16px_40px_rgba(0,0,0,0.55)] ${t.kind === 'bad' ? 'border-[rgba(251,55,72,0.45)]' : 'border-[#333333]'}`}>
      <span className={`flex size-7 flex-none items-center justify-center rounded-full ${t.kind === 'bad' ? 'bg-[#FB3748]' : t.kind === 'info' ? 'bg-[#4A4A4A]' : 'bg-[#1FC16B]'}`}>
        {t.kind === 'ok' ? <RiCheckLine className='size-3.5 text-[#0F0F0F]' /> : t.kind === 'bad' ? <span className='text-[13px] font-bold'>!</span> : <RiDeleteBinLine className='size-3.5' />}
      </span>
      <span className='flex min-w-0 flex-col'>
        <span className='truncate text-[14px] font-semibold'>{t.text}</span>
        {t.sub && <span className='truncate text-[12px] text-[#A3A3A3]'>{t.sub}</span>}
      </span>
      {t.action && <button type='button' onClick={t.act} className='h-8 flex-none rounded-full bg-white px-3.5 text-[13px] font-semibold text-[#0F0F0F]'>{t.action}</button>}
      <button type='button' onClick={onClose} aria-label='Dismiss' className='flex size-8 flex-none items-center justify-center rounded-full hover:bg-[#333333]'><RiCloseLine className='size-3 text-[#A3A3A3]' /></button>
    </div>
  );
}

function FirstRun() {
  const steps: [string, React.ReactNode][] = [
    ['Open the widget', <>Press <b className='font-medium text-white'>Ctrl Shift P</b> anywhere, or click the star in the corner of your screen.</>],
    ['Snip or copy', <><b className='font-medium text-white'>Win Shift S</b> for a screenshot, or copy a Pinterest, Dribbble or Behance link.</>],
    ['Paste and save', <><b className='font-medium text-white'>Ctrl V</b>, pick a collection, then <b className='font-medium text-white'>Enter</b>. That's it.</>],
  ];
  return (
    <section aria-label='Get started' className='pd-rise flex flex-col items-center gap-7 px-6 pb-10 pt-[72px] text-center'>
      <div className='flex flex-col items-center gap-3'>
        <span aria-hidden className='flex size-16 items-center justify-center rounded-[20px] bg-white'><Mark size={30} color='#0F0F0F' /></span>
        <h2 className='m-0 mt-2 text-[28px] font-semibold leading-[34px] tracking-[-0.5px]'>Your inspiration bank is empty</h2>
        <p className='m-0 max-w-[460px] text-[15px] leading-[22px] text-[#A3A3A3]'>Save the first thing that catches your eye. It lands here, with its colours picked out, ready to search.</p>
      </div>
      <ol className='m-0 grid w-full max-w-[860px] list-none grid-cols-3 gap-3.5 p-0 text-left'>
        {steps.map(([title, body], k) => (
          <li key={title} className='flex flex-col gap-2.5 rounded-[18px] border border-[#262626] bg-[#1C1C1C] p-5'>
            <span className='flex size-7 items-center justify-center rounded-full bg-[#262626] text-[13px] font-semibold'>{k + 1}</span>
            <span className='text-[15px] font-semibold'>{title}</span>
            <span className='text-[13px] leading-[19px] text-[#A3A3A3]'>{body}</span>
          </li>
        ))}
      </ol>
      <div className='flex flex-wrap justify-center gap-2.5'>
        <button type='button' onClick={() => api.showWidget()} className='flex h-11 items-center gap-2 rounded-full bg-white px-5 text-[14px] font-semibold text-[#0F0F0F]'><Mark size={14} color='#0F0F0F' />Show the widget</button>
      </div>
      <p className='m-0 text-[13px] text-[#8C8C8C]'>Everything is stored as plain files in <span className='text-[#D1D1D1]'>Documents\Pandora</span>, so it's easy to back up.</p>
    </section>
  );
}

// ---------------- filters panel ----------------
function FiltersPanel({ group, setGroup, f, setF, lib, all, matches, summary, onClear, onDone }: {
  group: 'source' | 'color' | 'bg' | 'coll'; setGroup: (g: 'source' | 'color' | 'bg' | 'coll') => void; f: Filters; setF: (f: Filters) => void;
  lib: Library; all: Item[]; matches: (i: Item, skip?: keyof Filters) => boolean; summary: string; onClear: () => void; onDone: () => void;
}) {
  const groups: [typeof group, string, React.ElementType, boolean][] = [
    ['source', 'By app', RiAppsLine, !!f.source], ['coll', 'By collection', RiFolder3Line, !!f.coll], ['color', 'By colour', RiPaletteLine, !!f.color], ['bg', 'By theme', RiContrast2Line, f.bg !== 'any'],
  ];
  const pill = (on: boolean) => `flex h-9 items-center gap-2 rounded-full px-3.5 text-[14px] font-medium ${on ? 'bg-white text-[#0F0F0F]' : 'bg-[#262626] text-white hover:bg-[#333333]'}`;
  const cnt = (on: boolean) => `text-[12px] font-normal ${on ? 'text-[#5C5C5C]' : 'text-[#8C8C8C]'}`;
  return (
    <section aria-label='Filters' className='pd-drop flex flex-col overflow-hidden rounded-[20px] border border-[#262626] bg-[#1C1C1C]'>
      <div className='flex min-h-[200px]'>
        <nav aria-label='Filter groups' className='flex w-[200px] flex-none flex-col gap-0.5 border-r border-[#262626] p-3'>
          {groups.map(([k, label, Icon, on]) => (
            <button key={k} type='button' onClick={() => setGroup(k)}
              className={`flex h-10 items-center gap-2.5 rounded-[10px] px-3 text-[14px] ${group === k ? 'bg-[#262626] font-semibold text-white' : 'font-medium text-[#D1D1D1] hover:bg-[#222222]'}`}>
              <Icon className='size-[17px]' /><span className='flex-1 text-left'>{label}</span>{on && <span className='size-1.5 rounded-full bg-[#335CFF]' />}
            </button>
          ))}
        </nav>
        <div className='flex min-w-0 flex-1 flex-col gap-3 px-5 py-4'>
          <div className='text-[13px] text-[#A3A3A3]'>{{ source: 'Where you saved it from', coll: 'Collection', color: 'Dominant colour', bg: 'Theme of the image' }[group]}</div>
          <div className='flex flex-wrap gap-2'>
            {group === 'source' && SOURCES.map((s) => {
              const on = f.source === s; const [mark, bg] = SOURCE_META[s];
              return (
                <button key={s} type='button' aria-pressed={on} onClick={() => setF({ ...f, source: on ? null : s })} className='flex w-[76px] flex-col items-center gap-1.5 text-[13px] font-medium'>
                  <span className='flex size-14 items-center justify-center rounded-2xl text-[20px] font-bold' style={{ background: bg, boxShadow: on ? '0 0 0 2px #1C1C1C, 0 0 0 4px #FFFFFF' : 'inset 0 0 0 1px rgba(255,255,255,0.08)' }}>{mark}</span>
                  <span>{s}</span><span className='-mt-1 text-[12px] text-[#8C8C8C]'>{all.filter((i) => matches(i, 'source') && sourceOf(i) === s).length}</span>
                </button>
              );
            })}
            {group === 'coll' && [...lib.collections, UNSORTED].map((c) => {
              const on = f.coll === c;
              return <button key={c} type='button' aria-pressed={on} onClick={() => setF({ ...f, coll: on ? null : c })} className={pill(on)}>
                <span className='size-3.5 rounded' style={{ background: collArt(c) }} />{c}<span className={cnt(on)}>{all.filter((i) => matches(i, 'coll') && memberOf(i, c)).length}</span></button>;
            })}
            {group === 'color' && COLOR_SWATCHES.map(([n, hex]) => {
              const on = f.color === n;
              return <button key={n} type='button' aria-pressed={on} onClick={() => setF({ ...f, color: on ? null : n })} className={pill(on)}>
                <span className='size-4 rounded-full shadow-[inset_0_0_0_1px_rgba(255,255,255,0.2)]' style={{ background: hex }} />{n}<span className={cnt(on)}>{all.filter((i) => matches(i, 'color') && i.color === n).length}</span></button>;
            })}
            {group === 'bg' && ([['light', 'Light backgrounds'], ['dark', 'Dark backgrounds']] as const).map(([k, label]) => {
              const on = f.bg === k;
              return <button key={k} type='button' aria-pressed={on} onClick={() => setF({ ...f, bg: on ? 'any' : k })} className={pill(on)}>
                {label}<span className={cnt(on)}>{all.filter((i) => matches(i, 'bg') && i.tone === k).length}</span></button>;
            })}
          </div>
        </div>
      </div>
      <div className='flex items-center gap-3 border-t border-[#262626] py-3 pl-5 pr-4'>
        <span className='flex-1 text-[13px] text-[#8C8C8C]'>{summary}</span>
        <button type='button' onClick={onClear} className='h-9 rounded-full px-3.5 text-[14px] font-medium text-[#D1D1D1] hover:bg-[#262626]'>Clear all</button>
        <button type='button' onClick={onDone} className='h-9 rounded-full bg-white px-[18px] text-[14px] font-semibold text-[#0F0F0F]'>Done</button>
      </div>
    </section>
  );
}

// ---------------- details overlay ----------------
function Details({ it, lib, all, pos, leaving, onClose, onStep, onOpen, onDelete, showToast }: {
  it: Item; lib: Library; all: Item[]; pos: string; leaving: boolean; onClose: () => void; onStep: (d: number) => void; onOpen: (id: string) => void;
  onDelete: () => void; showToast: (t: Toast) => void;
}) {
  const [editing, setEditing] = React.useState(false);
  const [titleDraft, setTitleDraft] = React.useState(it.title);
  const [pop, setPop] = React.useState(false);
  const [popQ, setPopQ] = React.useState('');
  const [note, setNote] = React.useState('');
  const [src, setSrc] = React.useState(it.url || '');
  const [copied, setCopied] = React.useState<string | null>(null);
  const copiedTimer = React.useRef<number>();
  const listEnd = React.useRef<HTMLDivElement>(null);
  const asideRef = React.useRef<HTMLDivElement>(null);
  // Moving to another save keeps the panel open and resets what was being edited.
  React.useEffect(() => {
    setEditing(false); setTitleDraft(it.title); setPop(false); setPopQ(''); setNote(''); setSrc(it.url || ''); setCopied(null);
    asideRef.current?.scrollTo({ top: 0 });
  }, [it.id]); // eslint-disable-line react-hooks/exhaustive-deps

  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = document.activeElement as HTMLElement | null;
      if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA')) return;
      if (e.key === 'Escape') { if (pop) setPop(false); else onClose(); }
      if (e.key === 'ArrowLeft') onStep(-1);
      if (e.key === 'ArrowRight') onStep(1);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  });

  const flash = (key: string) => { setCopied(key); window.clearTimeout(copiedTimer.current); copiedTimer.current = window.setTimeout(() => setCopied(null), 1400); };
  const saveTitle = async () => { const v = titleDraft.trim(); if (!v) return; await api.updateItem(it.id, { title: v }); setEditing(false); showToast({ kind: 'ok', text: 'Title updated', ms: 2200 }); };
  const copyImage = async () => { const r = await api.copyItem(it.id); showToast({ kind: 'ok', text: r === 'image' ? 'Image copied' : r === 'link' ? 'Link copied' : 'Nothing to copy', sub: r === 'image' ? 'Paste it into Figma, Slack or anywhere' : undefined, ms: 2600 }); };
  const link = it.url || '';
  const copyLink = () => { if (!link) return; copyText(link); showToast({ kind: 'ok', text: 'Link copied', ms: 2200 }); };
  const post = async () => { const t = note.trim(); if (!t) return; await api.addComment(it.id, t); setNote(''); setTimeout(() => listEnd.current?.scrollIntoView({ block: 'nearest' }), 50); };

  const similar = all.filter((v) => v.id !== it.id).map((v) => ({
    v, s: (v.color && v.color === it.color ? 3 : 0) + (v.collections.some((c) => it.collections.includes(c)) ? 3 : 0) + (v.tone === it.tone ? 1 : 0) + (sourceOf(v) === sourceOf(it) ? 1 : 0),
  })).filter((x) => x.s > 0).sort((a, b) => b.s - a.s).slice(0, 6).map((x) => x.v);

  const popRows = lib.collections.filter((c) => !popQ.trim() || c.toLowerCase().includes(popQ.trim().toLowerCase()));
  const canCreate = !!popQ.trim() && !lib.collections.some((c) => c.toLowerCase() === popQ.trim().toLowerCase()) && popQ.trim().toLowerCase() !== UNSORTED.toLowerCase();
  const createAndAdd = async () => { try { const n = await api.addCollection(popQ.trim(), true); await api.setInCollection(it.id, n, true); setPopQ(''); } catch (e) { showToast({ kind: 'bad', text: errText(e) }); } };
  const ratio = it.width && it.height ? `${it.width} / ${it.height}` : '4 / 3';
  const shape = !it.width || !it.height ? '—' : Math.abs(it.width / it.height - 1) < 0.08 ? 'Square' : it.width > it.height ? `Landscape · ${it.width} × ${it.height}` : `Portrait · ${it.width} × ${it.height}`;

  return (
    <div className='fixed inset-0 z-20 flex items-center justify-center p-6'>
      <button type='button' aria-label='Close preview' onClick={onClose} className={`${leaving ? 'pd-fade-out' : 'pd-fade-in'} absolute inset-0 cursor-default bg-[rgba(8,8,8,0.72)] backdrop-blur-[6px]`} />
      <div className={`${leaving ? 'pd-pop-out' : 'pd-pop-in'} relative flex max-h-full w-full max-w-[1280px] items-stretch justify-center gap-2`}>
        {/* viewer */}
        <div role='dialog' aria-modal='true' aria-label={it.title || 'Save'} className='relative flex min-w-0 max-w-[900px] flex-1 flex-col rounded-[20px] border border-[#262626] bg-[#1C1C1C]'>
          <div className='flex items-center gap-2.5 pl-4 pr-3.5 pt-3.5'>
            <span aria-hidden className='flex size-8 items-center justify-center rounded-lg border border-[#333333] bg-[#0F0F0F] text-[13px] font-bold'>{SOURCE_META[sourceOf(it)][0]}</span>
            <span className='text-[16px] font-semibold tracking-[-0.2px]'>{sourceOf(it) === 'Web' ? it.site : sourceOf(it)}</span>
            <span className='flex-1' />
            {it.image && <IconBtn label='Copy image' onClick={copyImage}><RiFileCopyLine className='size-[18px]' /></IconBtn>}
            {link && <IconBtn label='Open source' onClick={() => api.openExternal(link)}><RiExternalLinkLine className='size-[18px]' /></IconBtn>}
            <IconBtn label='Delete save' danger onClick={onDelete}><RiDeleteBinLine className='size-[18px] text-[#FB3748]' /></IconBtn>
            <span aria-hidden className='mx-1 h-5 w-px bg-[#333333]' />
            <button type='button' onClick={onClose} aria-label='Close' className='flex size-9 items-center justify-center rounded-full bg-[#2E2E2E] hover:bg-[#3A3A3A]'><RiCloseLine className='size-4' /></button>
          </div>
          <div className='relative flex flex-1 items-center justify-center px-4 pb-4 pt-3.5'>
            <button type='button' onClick={() => onStep(-1)} aria-label='Previous save' className='absolute left-[30px] top-1/2 z-[2] flex size-11 -translate-y-1/2 items-center justify-center rounded-full bg-[rgba(23,23,23,0.72)] hover:bg-[rgba(23,23,23,0.9)]'><RiArrowLeftSLine className='size-5' /></button>
            <button type='button' onClick={() => onStep(1)} aria-label='Next save' className='absolute right-[30px] top-1/2 z-[2] flex size-11 -translate-y-1/2 items-center justify-center rounded-full bg-[rgba(23,23,23,0.72)] hover:bg-[rgba(23,23,23,0.9)]'><RiArrowRightSLine className='size-5' /></button>
            <div className='relative max-w-full overflow-hidden rounded-[14px] bg-[#0F0F0F]' style={{ height: 'min(560px, calc(100vh - 220px))', aspectRatio: ratio }}>
              {it.image ? <img key={it.id} src={imgSrc(it)!} alt={it.title} className='pd-fade-in size-full object-contain' /> : <Thumb key={it.id} it={it} full />}
            </div>
          </div>
          <div className='flex items-center gap-3 px-4 pb-4'>
            <div className='flex min-w-0 flex-1 items-center gap-2 whitespace-nowrap text-[14px] text-[#A3A3A3] max-[1180px]:invisible'>
              {it.collections.length ? <>Found in <span className='flex h-7 items-center truncate rounded-lg bg-[#2E2E2E] px-2.5 font-medium text-white'>{it.collections[0]}</span>{it.collections.length > 1 && <span>+{it.collections.length - 1}</span>}</> : <span>Unsorted</span>}
            </div>
            <div className='flex items-center gap-2'>
              {it.image && <button type='button' onClick={async () => { if (await api.downloadItem(it.id)) showToast({ kind: 'ok', text: 'Downloaded', ms: 2200 }); }} className='flex h-10 items-center gap-2 rounded-full bg-white px-[18px] text-[14px] font-semibold text-[#0F0F0F]'>Download<RiDownload2Line className='size-4' /></button>}
              <button type='button' disabled={!link} onClick={copyLink} title={link ? 'Copy the source link' : 'Add where it is from to copy a link'}
                className='flex h-10 items-center gap-2 rounded-full bg-[#2E2E2E] px-[18px] text-[14px] font-semibold text-white disabled:cursor-not-allowed disabled:text-[#7B7B7B]'>Copy link<RiLink className='size-4' /></button>
            </div>
            <div className='flex min-w-0 flex-1 flex-col items-end gap-0.5 text-[13px]'>
              <span className='text-[#A3A3A3]'>{it.width ? `${it.width} × ${it.height}` : ''}</span>
              <span className='font-medium'>{pos}</span>
            </div>
          </div>
        </div>

        {/* details */}
        <aside aria-label='Details' className='relative w-[320px] flex-none overflow-hidden rounded-[20px] border border-[#262626] bg-[#1C1C1C]'>
          <div ref={asideRef} className='pd-thin absolute inset-0 flex flex-col gap-6 overflow-y-auto px-5 pb-0 pt-5'>
            <div className='flex min-h-9 items-center gap-2'>
              <span className='text-[16px] font-semibold'>Details</span><span className='flex-1' /><TypePill it={it} />
            </div>

            {editing ? (
              <div className='flex flex-col gap-2'>
                <label htmlFor='rename' className='text-[12px] text-[#8C8C8C]'>Title</label>
                <input id='rename' autoFocus value={titleDraft} maxLength={200} onChange={(e) => setTitleDraft(e.target.value)}
                  onKeyDown={(e) => { if (e.key === 'Enter') saveTitle(); if (e.key === 'Escape') { e.stopPropagation(); setEditing(false); setTitleDraft(it.title); } }}
                  className='h-11 rounded-xl border border-[#335CFF] bg-[#0F0F0F] px-3.5 text-[17px] font-semibold outline-none shadow-[0_0_0_3px_rgba(51,92,255,0.25)]' />
                <div className='flex items-center gap-2'>
                  <span className='flex-1 text-[12px] text-[#8C8C8C]'>Enter saves · Esc cancels</span>
                  <button type='button' onClick={() => { setEditing(false); setTitleDraft(it.title); }} className='h-8 rounded-full px-3 text-[13px] font-medium text-[#D1D1D1]'>Cancel</button>
                  <button type='button' disabled={!titleDraft.trim()} onClick={saveTitle} className='h-8 rounded-full bg-white px-3.5 text-[13px] font-semibold text-[#0F0F0F] disabled:bg-[#333333] disabled:text-[#7B7B7B]'>Save</button>
                </div>
              </div>
            ) : (
              <div className='flex items-start gap-1.5'>
                <h2 className='pd-clamp3 m-0 min-w-0 flex-1 break-words text-[22px] font-semibold leading-7 tracking-[-0.3px]'>{it.title || 'Untitled'}</h2>
                <button type='button' onClick={() => { setTitleDraft(it.title); setEditing(true); }} aria-label='Rename' title='Rename' className='-mt-0.5 flex size-8 flex-none items-center justify-center rounded-full hover:bg-[#2E2E2E]'><RiPencilLine className='size-[15px] text-[#A3A3A3]' /></button>
              </div>
            )}

            <div className='flex flex-col gap-2'>
              <div className='text-[12px] text-[#8C8C8C]'>Source</div>
              {it.kind === 'link' ? (
                <div className='flex h-10 items-center gap-2 rounded-full border border-[#262626] bg-[#0F0F0F] pl-3.5 pr-1.5'>
                  <RiLink className='size-3.5 flex-none text-[#97BAFF]' />
                  <span title={link} className='min-w-0 flex-1 truncate text-[13px]'>{link.replace(/^https?:\/\/(www\.)?/, '')}</span>
                  <button type='button' aria-label='Copy link' onClick={copyLink} className='flex size-7 flex-none items-center justify-center rounded-full bg-[#262626]'><RiFileCopyLine className='size-3.5' /></button>
                </div>
              ) : (
                <div className='flex h-10 items-center gap-2 rounded-full border border-dashed border-[#333333] bg-[#0F0F0F] pl-3.5 pr-1.5'>
                  <RiLink className='size-3.5 flex-none text-[#8C8C8C]' />
                  <input value={src} onChange={(e) => setSrc(e.target.value)} onBlur={() => { if (src.trim() !== (it.url || '')) api.updateItem(it.id, { url: src.trim() }); }}
                    onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }}
                    aria-label='Where this screenshot is from' placeholder='Add where it’s from' className='min-w-0 flex-1 bg-transparent text-[13px] outline-none' />
                  {src.trim() && <button type='button' aria-label='Copy link' onClick={() => { copyText(src.trim()); flash('src'); }} className='flex size-7 flex-none items-center justify-center rounded-full bg-[#262626]'>{copied === 'src' ? <RiCheckLine className='size-3.5' /> : <RiFileCopyLine className='size-3.5' />}</button>}
                </div>
              )}
            </div>

            {it.palette.length > 0 && (
              <div className='flex flex-col gap-2.5'>
                <div className='flex items-center'><span className='flex-1 text-[12px] text-[#8C8C8C]'>Colours</span><span className='text-[11px] text-[#7B7B7B]'>click to copy</span></div>
                <div className='flex gap-3'>
                  {it.palette.map((hex) => (
                    <button key={hex} type='button' onClick={() => { copyText(hex); flash(hex); }} title={`Copy ${hex}`} aria-label={`Copy ${hex}`} className='flex flex-col items-center gap-1.5'>
                      <span className='flex size-9 items-center justify-center rounded-full' style={{ background: hex, boxShadow: copied === hex ? '0 0 0 2px #1C1C1C, 0 0 0 4px #FFFFFF' : 'inset 0 0 0 1px rgba(255,255,255,0.12)' }}>
                        {copied === hex && <RiCheckLine className='size-4' style={{ color: isLight(hex) ? '#0F0F0F' : '#FFFFFF' }} />}
                      </span>
                      <span className={`text-[11px] ${copied === hex ? 'font-semibold text-white' : 'text-[#A3A3A3]'}`}>{copied === hex ? 'Copied' : hex}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {it.image && (
              <div className='flex flex-col gap-2.5'>
                <div className='flex items-center gap-1.5'>
                  <Mark size={12} color='#97BAFF' /><span className='flex-1 text-[12px] text-[#8C8C8C]'>Text in image</span>
                  {!!it.text && <button type='button' onClick={() => { copyText(it.text || ''); showToast({ kind: 'ok', text: 'Text copied', ms: 2000 }); }} className='h-6 rounded-full px-2 text-[12px] font-medium text-[#97BAFF] hover:bg-[#262626]'>Copy text</button>}
                </div>
                {it.text === null ? (
                  <div className='flex flex-col gap-1.5'><span className='text-[12px] text-[#8C8C8C]'>Reading the text…</span><div className='flex gap-1.5'><span className='pd-shimmer h-6 w-20 rounded-md' /><span className='pd-shimmer h-6 w-28 rounded-md' /><span className='pd-shimmer h-6 w-14 rounded-md' /></div></div>
                ) : it.text ? (
                  <div className='flex flex-wrap gap-1.5'>
                    {it.text.split('\n').slice(0, 14).map((line, k) => (
                      <span key={k} title={line} className='inline-block max-w-full truncate rounded-md bg-[#262626] px-2 text-[12px] leading-6 text-[#D1D1D1]'>{line}</span>
                    ))}
                  </div>
                ) : <span className='text-[12px] text-[#7B7B7B]'>No text found</span>}
              </div>
            )}

            <div className='flex flex-col gap-4 rounded-2xl border border-[#262626] bg-[#171717] p-4'>
              <div className='grid grid-cols-2 gap-3'>
                <div className='flex flex-col gap-1'><span className='text-[12px] text-[#8C8C8C]'>Saved on</span><span className='text-[15px] font-medium'>{shortDate(it.createdAt)}</span></div>
                <div className='flex flex-col gap-1'><span className='text-[12px] text-[#8C8C8C]'>Background</span><span className='text-[15px] font-medium'>{it.tone ? (it.tone === 'dark' ? 'Dark' : 'Light') : '—'}</span></div>
              </div>
              <div className='flex items-center gap-2 text-[13px]'><span className='flex-1 text-[12px] text-[#8C8C8C]'>Shape</span><span className='font-medium'>{shape}</span></div>
              <div className='flex flex-col gap-2'>
                <span className='text-[12px] text-[#8C8C8C]'>Collections</span>
                <div className='flex flex-wrap gap-1.5'>
                  {it.collections.map((name) => (
                    <span key={name} title={name} className='flex h-7 max-w-full items-center gap-1.5 rounded-lg bg-[#2E2E2E] pl-1.5 pr-1 text-[13px] font-medium'>
                      <span aria-hidden className='size-4 flex-none rounded' style={{ background: collArt(name) }} />
                      <span className='min-w-0 truncate'>{name}</span>
                      <button type='button' aria-label={`Remove from ${name}`} onClick={() => api.setInCollection(it.id, name, false)} className='flex size-5 flex-none items-center justify-center rounded-full hover:bg-[#3A3A3A]'><RiCloseLine className='size-3 text-[#A3A3A3]' /></button>
                    </span>
                  ))}
                  <button type='button' onClick={() => { setPop(!pop); setPopQ(''); }} aria-expanded={pop}
                    className={`flex h-7 items-center rounded-lg px-2.5 text-[13px] font-medium ${pop ? 'border border-[#4A4A4A] bg-[#262626] text-white' : 'border border-dashed border-[#3D3D3D] text-[#A3A3A3]'}`}>+ Add to collection</button>
                </div>
                {pop && (
                  <div role='group' aria-label='Collections for this save' className='pd-pop-in flex flex-col rounded-[14px] bg-[#262626] p-1.5 shadow-[0_16px_40px_rgba(0,0,0,0.5)]'>
                    <label htmlFor='pop-q' className='sr-only'>Find a collection</label>
                    <input id='pop-q' autoFocus value={popQ} onChange={(e) => setPopQ(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && canCreate) createAndAdd(); }}
                      placeholder='Find or create…' className='mb-1 h-9 rounded-[10px] bg-[#1C1C1C] px-3 text-[13px] outline-none' />
                    {popRows.map((name) => {
                      const on = it.collections.includes(name);
                      return (
                        <button key={name} type='button' role='checkbox' aria-checked={on} onClick={() => api.setInCollection(it.id, name, !on)} className='flex h-9 items-center gap-2.5 rounded-[10px] px-2.5 text-left text-[13px] font-medium hover:bg-[#333333]'>
                          <span aria-hidden className='size-4 flex-none rounded' style={{ background: collArt(name) }} />
                          <span className='min-w-0 flex-1 truncate'>{name}</span>
                          <span aria-hidden className={`flex size-[18px] flex-none items-center justify-center rounded-[5px] ${on ? 'bg-[#335CFF]' : 'border-[1.5px] border-[#5C5C5C]'}`}>{on && <RiCheckLine className='size-3' />}</span>
                        </button>
                      );
                    })}
                    {canCreate && <button type='button' onClick={createAndAdd} className='flex h-9 items-center gap-2.5 rounded-[10px] px-2.5 text-left text-[13px] font-medium text-[#97BAFF] hover:bg-[#333333]'><RiAddLine className='size-4' />Create “{popQ.trim()}”</button>}
                  </div>
                )}
              </div>
            </div>

            {similar.length > 0 && (
              <div className='flex flex-col gap-3'>
                <div className='flex items-center gap-1.5'><Mark size={14} color='#97BAFF' /><span className='flex-1 text-[14px] font-semibold'>Similar saves</span><span className='text-[12px] text-[#8C8C8C]'>by colour &amp; collection</span></div>
                <div className='grid grid-cols-3 gap-2'>
                  {similar.map((v) => (
                    <button key={v.id} type='button' onClick={() => onOpen(v.id)} title={v.title} aria-label={`Open ${v.title}`} className='aspect-square overflow-hidden rounded-[10px] bg-[#262626] outline-none focus-visible:ring-2 focus-visible:ring-[#335CFF]'><Thumb it={v} /></button>
                  ))}
                </div>
              </div>
            )}

            <div className='flex flex-col gap-3'>
              <div className='flex items-center gap-2'><span className='text-[14px] font-semibold'>Comments</span><span className='flex h-5 min-w-5 items-center justify-center rounded-full bg-[#2E2E2E] px-1.5 text-[11px] font-semibold'>{it.comments.length}</span></div>
              {it.comments.length ? (
                <div className='flex flex-col gap-2.5'>
                  {it.comments.map((c, k) => (
                    <div key={k} className='flex gap-2.5'>
                      <span aria-hidden className='flex size-7 flex-none items-center justify-center rounded-full bg-[#335CFF] text-[12px] font-semibold'>Y</span>
                      <div className='flex min-w-0 flex-1 flex-col gap-1 rounded-[4px_14px_14px_14px] bg-[#262626] px-3 py-2.5'>
                        <div className='flex items-baseline gap-1.5'><span className='text-[13px] font-semibold'>You</span><span className='text-[11px] text-[#8C8C8C]'>{relTime(c.at)}</span></div>
                        <p className='m-0 whitespace-pre-wrap break-words text-[13px] leading-[19px] text-[#D1D1D1]'>{c.text}</p>
                      </div>
                    </div>
                  ))}
                  <div ref={listEnd} />
                </div>
              ) : (
                <div className='flex flex-col items-center gap-1 px-2 py-4 text-center'>
                  <span className='text-[13px] font-semibold'>No comments yet</span>
                  <span className='text-[12px] text-[#8C8C8C]'>Leave yourself a note about why you saved this.</span>
                </div>
              )}
            </div>

            <div className='sticky bottom-0 z-[1] -mx-5 mt-auto border-t border-[#262626] bg-[#1C1C1C] px-5 pb-5 pt-3'>
              <label htmlFor='note-input' className='sr-only'>Add a comment</label>
              <div className='flex h-11 items-center gap-2 rounded-full border border-[#262626] bg-[#0F0F0F] pl-3.5 pr-1.5'>
                <input id='note-input' value={note} onChange={(e) => setNote(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') post(); }} placeholder='Add a comment…' className='min-w-0 flex-1 bg-transparent text-[14px] outline-none' />
                <button type='button' onClick={post} aria-label='Post comment' className={`flex size-8 flex-none items-center justify-center rounded-full ${note.trim() ? 'bg-white text-[#0F0F0F]' : 'bg-[#262626] text-[#7B7B7B]'}`}><RiSendPlane2Fill className='size-4' /></button>
              </div>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}

function IconBtn({ label, onClick, danger, children }: { label: string; onClick: () => void; danger?: boolean; children: React.ReactNode }) {
  return <button type='button' onClick={onClick} aria-label={label} title={label} className={`flex size-9 items-center justify-center rounded-full ${danger ? 'hover:bg-[rgba(251,55,72,0.14)]' : 'hover:bg-[#2E2E2E]'}`}>{children}</button>;
}

// ---------------- collections ----------------
function CollectionsView({ lib, all, onOpen, showToast }: { lib: Library; all: Item[]; onOpen: (name: string) => void; showToast: (t: Toast) => void }) {
  const [q, setQ] = React.useState('');
  const [menuFor, setMenuFor] = React.useState<string | null>(null);
  const [modal, setModal] = React.useState<{ mode: 'create' | 'edit'; from?: string } | null>(null);
  const [name, setName] = React.useState('');
  const [inWidget, setInWidget] = React.useState(true);
  const [confirm, setConfirm] = React.useState<string | null>(null);
  const [err, setErr] = React.useState('');

  React.useEffect(() => {
    const open = () => { setModal({ mode: 'create' }); setName(''); setInWidget(true); setErr(''); };
    window.addEventListener('pd:new-collection', open);
    return () => window.removeEventListener('pd:new-collection', open);
  }, []);
  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { setMenuFor(null); setModal(null); setConfirm(null); } };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  const countOf = (c: string) => all.filter((i) => memberOf(i, c)).length;
  const saves = (n: number) => (n === 1 ? '1 save' : `${n} saves`);
  const shown = [...lib.collections, UNSORTED].filter((c) => !q.trim() || c.toLowerCase().includes(q.trim().toLowerCase()));

  const submit = async () => {
    const n = name.trim(); if (!n) return;
    try {
      if (modal?.mode === 'edit' && modal.from) {
        if (n !== modal.from) await api.renameCollection(modal.from, n);
        await api.setCollectionInWidget(n, inWidget);
      } else {
        await api.addCollection(n, inWidget);
      }
      setModal(null);
    } catch (e) { setErr(errText(e)); }
  };

  const doDelete = async (c: string) => {
    const ids = all.filter((i) => i.collections.includes(c)).map((i) => i.id);
    const index = lib.collections.indexOf(c);
    const wasInWidget = !lib.widgetHidden.includes(c);
    setConfirm(null);
    const { moved } = await api.deleteCollection(c);
    showToast({ kind: 'info', text: `Deleted “${c}”`, sub: moved ? `${saves(moved)} moved to Unsorted` : ids.length ? 'Its saves are still in your other collections' : 'It was empty', action: 'Undo',
      act: () => { api.restoreCollection(c, ids, index, wasInWidget); }, ms: 6000 });
  };

  return (
    <>
      <div className='flex flex-wrap items-center gap-3'>
        <div className='mr-auto flex min-w-0 items-baseline gap-3'>
          <h1 className='m-0 text-[18px] font-semibold tracking-[-0.2px]'>Collections</h1>
          <span className='text-[15px] text-[#8C8C8C]'>{lib.collections.length} collections</span>
        </div>
        <label htmlFor='cq' className='sr-only'>Search collections</label>
        <div className='flex h-10 w-[320px] max-w-full items-center gap-2.5 rounded-full border border-[#262626] bg-[#1C1C1C] px-4'>
          <RiSearchLine className='size-4 text-[#8C8C8C]' />
          <input id='cq' value={q} onChange={(e) => setQ(e.target.value)} placeholder='Search collections…' className='min-w-0 flex-1 bg-transparent text-[14px] outline-none' />
        </div>
        <button type='button' onClick={() => { setModal({ mode: 'create' }); setName(''); setInWidget(true); setErr(''); }} className='flex h-10 items-center gap-2 rounded-full bg-white pl-3.5 pr-[18px] text-[14px] font-semibold text-[#0F0F0F]'>
          <RiAddLine className='size-4' />New collection
        </button>
      </div>

      <div className='mt-2 grid grid-cols-[repeat(auto-fill,minmax(220px,1fr))] gap-x-5 gap-y-8'>
        {shown.map((c) => {
          const n = countOf(c); const virtual = c === UNSORTED; const widget = !virtual && !lib.widgetHidden.includes(c);
          const covers = all.filter((i) => memberOf(i, c) && i.image).slice(0, 4);
          return (
            <div key={c} className='group relative flex min-w-0 flex-col gap-3 pd-rise' style={{ animationDelay: `${Math.min(shown.indexOf(c), 12) * 30}ms` }}>
              <button type='button' onClick={() => { setMenuFor(null); onOpen(c); }} aria-label={`Open ${c}`} className='relative h-[240px] overflow-hidden rounded-[20px] transition-transform duration-300 [transition-timing-function:var(--pd-ease)] hover:-translate-y-1 bg-[#1C1C1C] shadow-[inset_0_0_0_1px_rgba(255,255,255,0.06)]'>
                <span aria-hidden className='absolute inset-0' style={{ background: collArt(c) }} />
                {covers.length > 0 && (
                  <span aria-hidden className='absolute bottom-3 left-3 flex'>
                    {covers.map((v, k) => <span key={v.id} className='-ml-2 size-11 overflow-hidden rounded-xl border-2 border-[#1C1C1C] first:ml-0' style={{ zIndex: 4 - k }}><Thumb it={v} /></span>)}
                  </span>
                )}
                {widget && <span title={'Shows in the widget’s collection list'} className='absolute right-2.5 top-2.5 flex h-6 items-center gap-1.5 rounded-full bg-[rgba(15,15,15,0.78)] pl-[7px] pr-[9px] text-[11px] font-medium text-[#D1D1D1]'><Mark size={10} color='#97BAFF' />In widget</span>}
                {n === 0 && <span className='absolute left-1/2 top-1/2 flex h-7 -translate-x-1/2 -translate-y-1/2 items-center whitespace-nowrap rounded-full bg-[rgba(15,15,15,0.78)] px-3 text-[12px] font-medium text-[#D1D1D1]'>Empty — drag saves here</span>}
              </button>
              <div className='flex items-start gap-2 px-0.5'>
                <div className='flex min-w-0 flex-1 flex-col gap-0.5'>
                  <span title={c} className='truncate text-[17px] font-semibold'>{c}</span>
                  <span className='text-[14px] text-[#8C8C8C]'>{n === 0 ? 'No saves yet' : saves(n)}{virtual ? ' · not in any collection' : ''}</span>
                </div>
                {!virtual && (
                  <button type='button' onClick={() => setMenuFor(menuFor === c ? null : c)} aria-label={`More for ${c}`} aria-expanded={menuFor === c}
                    className={`-mt-0.5 flex size-8 flex-none items-center justify-center rounded-full ${menuFor === c ? 'bg-[#262626] opacity-100' : 'opacity-55 group-hover:opacity-100'}`}><RiMoreFill className='size-[18px]' /></button>
                )}
              </div>
              {menuFor === c && (
                <div role='menu' className='pd-pop-in absolute right-0 top-[292px] z-[5] origin-top-right flex w-[232px] flex-col rounded-2xl bg-[#262626] p-1.5 shadow-[0_16px_40px_rgba(0,0,0,0.5)]'>
                  <MenuItem onClick={() => { setMenuFor(null); setModal({ mode: 'edit', from: c }); setName(c); setInWidget(widget); setErr(''); }} icon={RiPencilLine}>Edit collection</MenuItem>
                  <MenuItem onClick={() => { setMenuFor(null); api.setCollectionInWidget(c, !widget); }} icon={() => <Mark size={17} color='#FFFFFF' />}>{widget ? 'Remove from widget' : 'Show in widget'}</MenuItem>
                  <MenuItem danger onClick={() => { setMenuFor(null); setConfirm(c); }} icon={RiDeleteBinLine}>Delete collection…</MenuItem>
                </div>
              )}
            </div>
          );
        })}
      </div>
      {shown.length === 0 && <div className='py-16 text-center text-[15px] text-[#8C8C8C]'>No collections match “{q}”.</div>}

      {modal && (
        <div className='fixed inset-0 z-30 flex items-center justify-center'>
          <button type='button' onClick={() => setModal(null)} aria-label='Close' className='pd-fade-in absolute inset-0 cursor-default bg-[rgba(8,8,8,0.7)] backdrop-blur-[6px]' />
          <div role='dialog' aria-modal='true' aria-label={modal.mode === 'edit' ? 'Edit collection' : 'New collection'} className='pd-pop-in relative flex w-[520px] flex-col gap-[22px] rounded-3xl bg-[#262626] px-5 pb-5 pt-[22px] shadow-[0_30px_80px_rgba(0,0,0,0.6)]'>
            <div className='flex h-9 items-center gap-3 pl-3'>
              <h2 className='m-0 flex-1 text-left text-[20px] font-semibold tracking-[-0.3px]'>{modal.mode === 'edit' ? 'Edit collection' : 'New collection'}</h2>
              <button type='button' onClick={() => setModal(null)} aria-label='Close' className='flex size-9 items-center justify-center rounded-full bg-[#363636]'><RiCloseLine className='size-3.5' /></button>
            </div>
            <div className='flex flex-col gap-5 px-3'>
              <div className='flex flex-col gap-2.5'>
                <label htmlFor='c-name' className='text-[15px] font-semibold'>Name</label>
                <input id='c-name' autoFocus value={name} maxLength={40} onChange={(e) => { setName(e.target.value); setErr(''); }} onKeyDown={(e) => { if (e.key === 'Enter') submit(); }}
                  placeholder='e.g. Dashboards I love' className='h-11 rounded-xl bg-[#363636] px-3.5 text-[15px] font-medium outline-none focus:shadow-[0_0_0_2px_#335CFF]' />
                {err && <span className='text-[13px] text-[#FF8A93]'>{err}</span>}
              </div>
              <div className='flex items-center gap-4 pt-1'>
                <div className='flex flex-1 flex-col gap-[3px]'>
                  <span className='text-[15px] font-semibold'>Show in widget</span>
                  <span className='text-[14px] leading-5 text-[#D1D1D1]'>Appears in the widget's collection list, so you can save straight into it.</span>
                </div>
                <button type='button' role='switch' aria-checked={inWidget} aria-label='Show in widget' onClick={() => setInWidget(!inWidget)}
                  className={`flex h-[26px] w-11 flex-none rounded-full p-[3px] ${inWidget ? 'bg-[#335CFF]' : 'bg-[#4A4A4A]'}`}>
                  <span className='pd-knob size-5 rounded-full bg-white shadow-[0_1px_3px_rgba(0,0,0,0.3)]' style={{ transform: inWidget ? 'translateX(18px)' : 'none' }} />
                </button>
              </div>
            </div>
            <div className='flex gap-3 pt-1.5'>
              <button type='button' onClick={() => setModal(null)} className='h-12 flex-1 rounded-full border border-[#4A4A4A] text-[16px] font-semibold'>Cancel</button>
              <button type='button' onClick={submit} disabled={!name.trim()} className='h-12 flex-1 rounded-full bg-white text-[16px] font-semibold text-[#0F0F0F] disabled:bg-[#363636] disabled:text-[#7B7B7B]'>{modal.mode === 'edit' ? 'Save' : 'Create'}</button>
            </div>
          </div>
        </div>
      )}

      {confirm && (() => {
        const n = countOf(confirm); const widget = !lib.widgetHidden.includes(confirm);
        const only = all.filter((i) => i.collections.length === 1 && i.collections[0] === confirm).length;
        return (
          <div className='fixed inset-0 z-30 flex items-center justify-center'>
            <button type='button' onClick={() => setConfirm(null)} aria-label='Cancel' className='pd-fade-in absolute inset-0 cursor-default bg-[rgba(8,8,8,0.7)] backdrop-blur-[6px]' />
            <div role='alertdialog' aria-modal='true' aria-labelledby='del-title' className='pd-pop-in relative flex w-[440px] flex-col gap-5 rounded-3xl bg-[#262626] p-6 shadow-[0_30px_80px_rgba(0,0,0,0.6)]'>
              <div className='flex items-center gap-3.5'>
                <span aria-hidden className='size-12 flex-none rounded-[14px] shadow-[inset_0_0_0_1px_rgba(255,255,255,0.08)]' style={{ background: collArt(confirm) }} />
                <div className='flex min-w-0 flex-col gap-0.5'>
                  <h2 id='del-title' className='m-0 truncate text-[19px] font-semibold leading-[26px] tracking-[-0.3px]'>Delete “{confirm}”?</h2>
                  <span className='text-[14px] text-[#A3A3A3]'>{n === 0 ? 'Empty collection' : `${saves(n)} inside`}</span>
                </div>
              </div>
              <div className='flex flex-col gap-2.5 rounded-2xl bg-[#1C1C1C] px-4 py-3.5 text-[14px] leading-5 text-[#D1D1D1]'>
                <div className='flex gap-2.5'><RiCheckLine className='mt-0.5 size-4 flex-none text-[#1FC16B]' /><span>{n === 0 ? 'Nothing to move — it has no saves.' : only ? `${saves(only)} that are only here move to Unsorted.` : 'Its saves are all in other collections too, so nothing moves.'}</span></div>
                <div className='flex gap-2.5'><RiCheckLine className='mt-0.5 size-4 flex-none text-[#1FC16B]' /><span>No images are deleted.</span></div>
                {widget && <div className='flex gap-2.5'><span className='mt-0.5 flex-none'><Mark size={16} color='#97BAFF' /></span><span>It's removed from the widget's collection list.</span></div>}
              </div>
              <div className='flex gap-3'>
                <button type='button' onClick={() => setConfirm(null)} className='h-12 flex-1 rounded-full border border-[#4A4A4A] text-[16px] font-semibold'>Cancel</button>
                <button type='button' onClick={() => doDelete(confirm)} className='h-12 flex-1 rounded-full bg-[#FB3748] text-[16px] font-semibold'>Delete collection</button>
              </div>
            </div>
          </div>
        );
      })()}
    </>
  );
}

function MenuItem({ onClick, icon: Icon, danger, children }: { onClick: () => void; icon: React.ElementType; danger?: boolean; children: React.ReactNode }) {
  return (
    <button type='button' role='menuitem' onClick={onClick} className={`flex h-10 items-center gap-3 rounded-[10px] px-3 text-left text-[15px] font-medium hover:bg-[#333333] ${danger ? 'text-[#FB3748]' : 'text-white'}`}>
      <Icon className='size-[17px]' />{children}
    </button>
  );
}

createRoot(document.getElementById('root')!).render(<Gallery />);
