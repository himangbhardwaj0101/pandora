import * as React from 'react';
import { createRoot } from 'react-dom/client';
import {
  RiAddLine, RiApps2Line, RiArrowLeftSLine, RiArrowRightSLine, RiClipboardLine, RiDeleteBinLine, RiEditLine,
  RiExternalLinkLine, RiFileCopyLine, RiFolder3Line, RiFolderOpenLine, RiGlobalLine, RiImageAddLine, RiLink,
  RiMore2Line, RiScreenshot2Line, RiSearch2Line, RiCloseLine, RiFolderAddLine,
} from '@remixicon/react';
import * as Button from '@/components/ui/button';
import * as CompactButton from '@/components/ui/compact-button';
import * as Select from '@/components/ui/select';
import * as Input from '@/components/ui/input';
import * as Textarea from '@/components/ui/textarea';
import * as Label from '@/components/ui/label';
import * as Tag from '@/components/ui/tag';
import * as Kbd from '@/components/ui/kbd';
import * as Modal from '@/components/ui/modal';
import * as Dropdown from '@/components/ui/dropdown';
import * as Segmented from '@/components/ui/segmented-control';
import * as LinkButton from '@/components/ui/link-button';
import * as StatusBadge from '@/components/ui/status-badge';
import * as Tooltip from '@/components/ui/tooltip';
import { NotificationProvider } from '@/components/ui/notification-provider';
import { notification } from '@/hooks/use-notification';
import { api, errText, fileExt, imgSrc, relTime, type Item, type Library } from './api';
import { Mark } from './Mark';
import './styles.css';

const ALL = '__all__';
type Kind = 'all' | 'link' | 'image';
type Sort = 'new' | 'old' | 'title';

const toastOk = (title: string, description?: string) => notification({ status: 'success', variant: 'stroke', title, description });
const toastErr = (e: unknown) => notification({ status: 'error', variant: 'stroke', title: errText(e) });

function Gallery() {
  const [lib, setLib] = React.useState<Library>({ collections: [], items: [], lastCollection: 'UI' });
  const [active, setActive] = React.useState<string>(ALL);
  const [kind, setKind] = React.useState<Kind>('all');
  const [sort, setSort] = React.useState<Sort>('new');
  const [query, setQuery] = React.useState('');
  const [openId, setOpenId] = React.useState<string | null>(null);
  const [renaming, setRenaming] = React.useState<string | null>(null);
  const [adding, setAdding] = React.useState(false);
  const [dropOn, setDropOn] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);
  const [shortcut, setShortcut] = React.useState('Ctrl+Shift+P');
  const searchRef = React.useRef<HTMLInputElement>(null);

  React.useEffect(() => {
    api.getLibrary().then(setLib);
    api.onLibrary(setLib);
    api.onFocusItem((id) => { setActive(ALL); setOpenId(id); });
    api.info().then((i) => setShortcut(i.shortcut));
  }, []);

  const counts = React.useMemo(() => {
    const m: Record<string, number> = {};
    for (const i of lib.items) m[i.collection] = (m[i.collection] || 0) + 1;
    return m;
  }, [lib]);

  const visible = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    let list = lib.items.filter((i) =>
      (active === ALL || i.collection === active) &&
      (kind === 'all' || i.kind === kind) &&
      (!q || `${i.title} ${i.site} ${i.note} ${i.url} ${i.collection}`.toLowerCase().includes(q)));
    if (sort === 'old') list = [...list].reverse();
    if (sort === 'title') list = [...list].sort((a, b) => (a.title || '~').localeCompare(b.title || '~'));
    return list;
  }, [lib, active, kind, sort, query]);

  const targetCollection = active === ALL ? null : active;

  // Paste anywhere in the gallery = save into the open collection
  const quickSave = React.useCallback(async (data: { file?: File | null; text?: string }) => {
    setBusy(true);
    try {
      if (data.file) {
        const bytes = new Uint8Array(await data.file.arrayBuffer());
        const it = await api.quickSaveImage(bytes, fileExt(data.file.type), targetCollection || lib.lastCollection);
        toastOk(`Saved to ${it.collection}`);
      } else if (data.text) {
        const { item, warning } = await api.quickSaveLink(data.text, targetCollection);
        toastOk(`Saved to ${item.collection}`, warning || undefined);
      }
    } catch (e) { toastErr(e); } finally { setBusy(false); }
  }, [targetCollection, lib.lastCollection]);

  React.useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const el = document.activeElement as HTMLElement | null;
      if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA') || openId) return;
      const items = [...(e.clipboardData?.items || [])];
      const img = items.find((i) => i.kind === 'file' && i.type.startsWith('image/'));
      if (img) { e.preventDefault(); quickSave({ file: img.getAsFile() }); return; }
      const text = e.clipboardData?.getData('text/plain')?.trim();
      if (text) { e.preventDefault(); quickSave({ text }); }
    };
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f') { e.preventDefault(); searchRef.current?.focus(); }
    };
    document.addEventListener('paste', onPaste);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('paste', onPaste); document.removeEventListener('keydown', onKey); };
  }, [quickSave, openId]);

  const pasteButton = async () => {
    try {
      const items = await navigator.clipboard.read();
      for (const it of items) {
        const t = it.types.find((x) => x.startsWith('image/'));
        if (t) { const blob = await it.getType(t); return quickSave({ file: new File([blob], 'clip', { type: t }) }); }
      }
      const text = (await navigator.clipboard.readText()).trim();
      if (text) return quickSave({ text });
      toastErr('Clipboard has no link or image');
    } catch (e) { toastErr(e); }
  };

  const heading = active === ALL ? 'All saves' : active;
  const openIndex = openId ? visible.findIndex((i) => i.id === openId) : -1;
  const openItem = openId ? lib.items.find((i) => i.id === openId) || null : null;

  return (
    <Tooltip.Provider delayDuration={400}>
      <div className='flex h-screen overflow-hidden bg-bg-white-0'>
        {/* Sidebar */}
        <nav aria-label='Collections' className='flex w-[272px] shrink-0 flex-col border-r border-stroke-soft-200'>
          <div className='flex items-center gap-3 p-5 pb-4'>
            <div className='flex size-10 items-center justify-center rounded-full bg-primary-base shadow-[0_0_0_4px_var(--primary-alpha-10)]'>
              <Mark size={22} color='#fff' />
            </div>
            <div>
              <div className='text-label-sm text-text-strong-950'>Pandora</div>
              <div className='text-paragraph-xs text-text-sub-600'>Your inspiration bank</div>
            </div>
          </div>
          <div className='mx-5 h-px bg-stroke-soft-200' />
          <div className='flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto px-5 pb-2 pt-5'>
            <div className='px-1 pb-2 text-subheading-2xs uppercase text-text-soft-400'>Collections</div>
            <NavItem icon={RiApps2Line} name='All saves' count={lib.items.length} active={active === ALL} onClick={() => setActive(ALL)} />
            {lib.collections.map((c) => (
              <NavItem
                key={c} icon={active === c ? RiFolderOpenLine : RiFolder3Line} name={c} count={counts[c] || 0} active={active === c}
                onClick={() => setActive(c)}
                renaming={renaming === c}
                onRename={async (to) => { setRenaming(null); if (to && to !== c) { try { await api.renameCollection(c, to); if (active === c) setActive(to); } catch (e) { toastErr(e); } } }}
                menu={
                  <>
                    <Dropdown.Item onSelect={() => setTimeout(() => setRenaming(c), 0)}><Dropdown.ItemIcon as={RiEditLine} />Rename</Dropdown.Item>
                    <Dropdown.Item
                      className='text-error-base'
                      onSelect={async () => {
                        const n = counts[c] || 0;
                        if (n && !confirm(`Delete "${c}"? Its ${n} save${n === 1 ? '' : 's'} will move to Other.`)) return;
                        await api.deleteCollection(c); if (active === c) setActive(ALL);
                      }}
                    ><Dropdown.ItemIcon as={RiDeleteBinLine} className='text-error-base' />Delete collection</Dropdown.Item>
                  </>
                }
                dropActive={dropOn === c}
                onDragOver={(e) => { if (e.dataTransfer.types.includes('application/x-pandora-item')) { e.preventDefault(); setDropOn(c); } }}
                onDragLeave={() => setDropOn(null)}
                onDrop={async (e) => {
                  setDropOn(null);
                  const id = e.dataTransfer.getData('application/x-pandora-item');
                  if (id) { await api.updateItem(id, { collection: c }); toastOk(`Moved to ${c}`); }
                }}
              />
            ))}
            {adding ? (
              <InlineName
                icon={RiFolderAddLine} placeholder='Collection name'
                onDone={async (name) => { setAdding(false); if (name) { try { const n = await api.addCollection(name); setActive(n); } catch (e) { toastErr(e); } } }}
              />
            ) : (
              <button onClick={() => setAdding(true)} className='flex h-9 w-full items-center gap-2 rounded-lg px-3 text-label-sm text-text-soft-400 transition hover:bg-bg-weak-50 hover:text-text-sub-600'>
                <RiAddLine className='size-5' />New collection
              </button>
            )}
          </div>
          <div className='p-5 pt-4'>
            <div className='flex flex-col gap-2 rounded-xl p-3.5 ring-1 ring-inset ring-stroke-soft-200'>
              <StatusBadge.Root status='completed' variant='stroke' className='self-start'><StatusBadge.Dot />Widget is running</StatusBadge.Root>
              <p className='text-paragraph-xs text-text-sub-600'>
                Show or hide it with <span className='font-medium text-text-strong-950'>{shortcut}</span>. You can paste here too: saves go to the open collection.
              </p>
            </div>
          </div>
        </nav>

        {/* Main */}
        <main className='flex min-w-0 flex-1 flex-col overflow-y-auto'>
          <div className='flex flex-wrap items-center gap-4 px-8 pb-5 pt-6'>
            <div className='min-w-[200px] flex-1'>
              <h1 className='text-title-h5 text-text-strong-950'>{heading}</h1>
              <p className='text-paragraph-sm text-text-sub-600'>{visible.length} {visible.length === 1 ? 'save' : 'saves'}{query ? ` matching “${query}”` : ''}</p>
            </div>
            <div className='flex flex-wrap items-center gap-3'>
              <Input.Root size='medium' className='w-[300px] max-w-full'>
                <Input.Wrapper>
                  <Input.Icon as={RiSearch2Line} />
                  <Input.Input ref={searchRef} value={query} onChange={(e) => setQuery(e.target.value)} placeholder='Search titles, sites, notes…' aria-label='Search saves' />
                  {query ? (
                    <button aria-label='Clear search' onClick={() => setQuery('')} className='text-text-soft-400 hover:text-text-sub-600'><RiCloseLine className='size-5' /></button>
                  ) : <Kbd.Root>Ctrl F</Kbd.Root>}
                </Input.Wrapper>
              </Input.Root>
              <Button.Root variant='primary' mode='filled' size='medium' onClick={pasteButton} disabled={busy}>
                <Button.Icon as={RiClipboardLine} />{busy ? 'Saving…' : 'Paste to save'}
              </Button.Root>
            </div>
          </div>

          <div className='mx-8 flex flex-wrap items-center justify-between gap-3 border-b border-stroke-soft-200 pb-4'>
            <Segmented.Root value={kind} onValueChange={(v) => setKind(v as Kind)}>
              <Segmented.List className='w-[360px]'>
                <Segmented.Trigger value='all'>Everything</Segmented.Trigger>
                <Segmented.Trigger value='link'>Links</Segmented.Trigger>
                <Segmented.Trigger value='image'>Screenshots</Segmented.Trigger>
              </Segmented.List>
            </Segmented.Root>
            <div className='flex items-center gap-2'>
              <Label.Root htmlFor='sort' className='text-paragraph-sm text-text-sub-600'>Sort</Label.Root>
              <Select.Root value={sort} onValueChange={(v) => setSort(v as Sort)} size='small'>
                <Select.Trigger id='sort' className='w-[160px]'><Select.Value /></Select.Trigger>
                <Select.Content>
                  <Select.Item value='new'>Newest first</Select.Item>
                  <Select.Item value='old'>Oldest first</Select.Item>
                  <Select.Item value='title'>Title A–Z</Select.Item>
                </Select.Content>
              </Select.Root>
            </div>
          </div>

          <div className='px-8 pb-12 pt-6'>
            {visible.length ? (
              <Masonry items={visible} render={(it) => <Card key={it.id} item={it} showCollection={active === ALL} onOpen={() => setOpenId(it.id)} />} />
            ) : (
              <Empty
                filtered={!!query || kind !== 'all'}
                inCollection={active !== ALL}
                onPaste={pasteButton}
              />
            )}
          </div>
        </main>
      </div>

      <Detail
        item={openItem}
        collections={lib.collections}
        onClose={() => setOpenId(null)}
        onPrev={openIndex > 0 ? () => setOpenId(visible[openIndex - 1].id) : undefined}
        onNext={openIndex >= 0 && openIndex < visible.length - 1 ? () => setOpenId(visible[openIndex + 1].id) : undefined}
      />
      <NotificationProvider />
    </Tooltip.Provider>
  );
}

// Row-major masonry (Pinterest-style): each card goes to the currently shortest column,
// so newest-first reads left to right instead of down column 1.
function Masonry({ items, render }: { items: Item[]; render: (it: Item) => React.ReactNode }) {
  const ref = React.useRef<HTMLDivElement>(null);
  const [width, setWidth] = React.useState(0);
  React.useLayoutEffect(() => {
    const el = ref.current; if (!el) return;
    const ro = new ResizeObserver(([e]) => setWidth(e.contentRect.width));
    ro.observe(el); setWidth(el.clientWidth);
    return () => ro.disconnect();
  }, []);
  const GAP = 20, MIN = 240;
  const n = Math.max(1, Math.floor((width + GAP) / (MIN + GAP)));
  const colW = width ? (width - GAP * (n - 1)) / n : MIN;
  const cols: Item[][] = Array.from({ length: n }, () => []);
  const heights = new Array(n).fill(0);
  for (const it of items) {
    const ratio = it.image && it.width && it.height ? it.height / it.width : 0.75;
    const i = heights.indexOf(Math.min(...heights));
    cols[i].push(it);
    heights[i] += colW * ratio + 64 + GAP; // 64 ≈ title + meta
  }
  return (
    <div ref={ref} className='flex items-start gap-5'>
      {cols.map((c, i) => <div key={i} className='flex min-w-0 flex-1 flex-col gap-5'>{c.map(render)}</div>)}
    </div>
  );
}

function NavItem(props: {
  icon: React.ElementType; name: string; count: number; active: boolean; onClick: () => void;
  menu?: React.ReactNode; renaming?: boolean; onRename?: (to: string) => void;
  dropActive?: boolean; onDragOver?: React.DragEventHandler; onDragLeave?: React.DragEventHandler; onDrop?: React.DragEventHandler;
}) {
  const { icon: Icon, name, count, active, onClick, menu, renaming, onRename, dropActive } = props;
  if (renaming && onRename) return <InlineName icon={RiEditLine} initial={name} placeholder='Collection name' onDone={(v) => onRename(v || name)} />;
  return (
    <div
      onDragOver={props.onDragOver} onDragLeave={props.onDragLeave} onDrop={props.onDrop}
      className={[
        'group relative flex h-9 w-full items-center gap-2 rounded-lg px-3 transition',
        active ? 'bg-bg-weak-50 text-text-strong-950' : 'text-text-sub-600 hover:bg-bg-weak-50 hover:text-text-strong-950',
        dropActive ? '!bg-primary-alpha-10 !text-primary-base ring-1 ring-inset ring-primary-base' : '',
      ].join(' ')}
    >
      {active && <span className='absolute -left-5 top-2 h-5 w-1 rounded-r bg-primary-base' />}
      <button onClick={onClick} aria-current={active} className='absolute inset-0 rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-primary-alpha-16' aria-label={`${name}, ${count} saves`} />
      <Icon className={`pointer-events-none size-5 shrink-0 ${active ? 'text-primary-base' : 'text-text-sub-600'}`} />
      <span className='pointer-events-none flex-1 truncate text-label-sm'>{name}</span>
      <span className={`pointer-events-none text-label-xs text-text-soft-400 ${menu ? 'group-hover:hidden group-has-[[data-state=open]]:hidden' : ''}`}>{count}</span>
      {menu && (
        <Dropdown.Root>
          <Dropdown.Trigger asChild>
            <CompactButton.Root variant='ghost' size='medium' aria-label={`${name} options`} className='relative hidden group-hover:flex data-[state=open]:flex'>
              <CompactButton.Icon as={RiMore2Line} />
            </CompactButton.Root>
          </Dropdown.Trigger>
          <Dropdown.Content align='start' className='w-52'>{menu}</Dropdown.Content>
        </Dropdown.Root>
      )}
    </div>
  );
}

function InlineName({ icon, initial = '', placeholder, onDone }: { icon: React.ElementType; initial?: string; placeholder: string; onDone: (v: string) => void }) {
  const [v, setV] = React.useState(initial);
  const done = React.useRef(false);
  const finish = (val: string) => { if (done.current) return; done.current = true; onDone(val.trim()); };
  return (
    <Input.Root size='small'>
      <Input.Wrapper>
        <Input.Icon as={icon} />
        <Input.Input
          autoFocus value={v} maxLength={40} placeholder={placeholder} aria-label={placeholder}
          onFocus={(e) => e.currentTarget.select()}
          onChange={(e) => setV(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') finish(v); if (e.key === 'Escape') finish(initial); }}
          onBlur={() => finish(v)}
        />
      </Input.Wrapper>
    </Input.Root>
  );
}

function Card({ item, showCollection, onOpen }: { item: Item; showCollection: boolean; onOpen: () => void }) {
  const src = imgSrc(item);
  const ratio = item.width && item.height ? `${item.width} / ${item.height}` : undefined;
  const stop = (fn: () => void) => (e: React.MouseEvent) => { e.stopPropagation(); fn(); };
  return (
    <article
      tabIndex={0} draggable
      onDragStart={(e) => { e.dataTransfer.setData('application/x-pandora-item', item.id); e.dataTransfer.effectAllowed = 'move'; }}
      onClick={onOpen} onKeyDown={(e) => { if (e.key === 'Enter') onOpen(); }}
      className='group flex cursor-pointer flex-col gap-2.5 outline-none'
      aria-label={item.title || item.site || 'Saved item'}
    >
      <div className='relative overflow-hidden rounded-xl bg-bg-weak-50 ring-1 ring-inset ring-stroke-soft-200 transition group-hover:shadow-[0_0_0_4px_var(--primary-alpha-10)] group-hover:ring-primary-base group-focus-visible:ring-primary-base'>
        {src ? (
          <img src={src} alt='' loading='lazy' className='block h-auto w-full' style={{ aspectRatio: ratio }} />
        ) : (
          <div className='flex aspect-[4/3] flex-col items-center justify-center gap-1.5 text-text-sub-600'>
            <RiLink className='size-7' /><span className='text-paragraph-xs'>{item.site}</span>
          </div>
        )}
        <div className='absolute right-2 top-2 flex gap-1 opacity-0 transition group-hover:opacity-100 group-focus-within:opacity-100'>
          {item.url && <CardAction label='Open source' icon={RiExternalLinkLine} onClick={stop(() => api.openExternal(item.url!))} />}
          <CardAction label='Copy' icon={RiFileCopyLine} onClick={stop(async () => { const r = await api.copyItem(item.id); toastOk(r === 'image' ? 'Image copied' : 'Link copied'); })} />
        </div>
        {showCollection && (
          <div className='absolute bottom-2 left-2'>
            <Tag.Root variant='stroke' className='pointer-events-none'>{item.collection}</Tag.Root>
          </div>
        )}
      </div>
      {(item.title || item.site) && (
        <div className='flex flex-col gap-0.5 px-0.5'>
          {item.title && <div className='line-clamp-2 text-label-sm text-text-strong-950'>{item.title}</div>}
          <div className='flex items-center gap-1 text-paragraph-xs text-text-sub-600'>
            {item.kind === 'image' ? <RiScreenshot2Line className='size-3.5' /> : <RiGlobalLine className='size-3.5' />}
            <span className='truncate'>{item.site || 'Screenshot'}</span><span aria-hidden>·</span><span className='shrink-0'>{relTime(item.createdAt)}</span>
          </div>
        </div>
      )}
    </article>
  );
}

function CardAction({ label, icon, onClick }: { label: string; icon: React.ElementType; onClick: React.MouseEventHandler }) {
  return (
    <Tooltip.Root>
      <Tooltip.Trigger asChild>
        <CompactButton.Root variant='white' size='large' aria-label={label} onClick={onClick}><CompactButton.Icon as={icon} /></CompactButton.Root>
      </Tooltip.Trigger>
      <Tooltip.Content size='xsmall'>{label}</Tooltip.Content>
    </Tooltip.Root>
  );
}

function Empty({ filtered, inCollection, onPaste }: { filtered: boolean; inCollection: boolean; onPaste: () => void }) {
  return (
    <div className='mx-auto flex max-w-[360px] flex-col items-center gap-2 py-16 text-center'>
      <div className='mb-2 flex size-16 items-center justify-center rounded-full bg-bg-weak-50'>
        {filtered ? <RiSearch2Line className='size-7 text-text-sub-600' /> : <RiImageAddLine className='size-7 text-text-sub-600' />}
      </div>
      <div className='text-label-md text-text-strong-950'>{filtered ? 'No matches' : inCollection ? 'This collection is empty' : 'Nothing saved yet'}</div>
      <p className='text-paragraph-sm text-text-sub-600'>
        {filtered ? 'Try a different search or filter.' : 'Copy a Pinterest link or take a screenshot, then press Ctrl+V here or in the widget.'}
      </p>
      {!filtered && (
        <Button.Root variant='neutral' mode='stroke' size='small' className='mt-3' onClick={onPaste}>
          <Button.Icon as={RiClipboardLine} />Paste from clipboard
        </Button.Root>
      )}
    </div>
  );
}

function Detail({ item, collections, onClose, onPrev, onNext }: {
  item: Item | null; collections: string[]; onClose: () => void; onPrev?: () => void; onNext?: () => void;
}) {
  const [title, setTitle] = React.useState('');
  const [note, setNote] = React.useState('');
  React.useEffect(() => { setTitle(item?.title || ''); setNote(item?.note || ''); }, [item?.id]);

  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = document.activeElement as HTMLElement | null;
      if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA')) return;
      if (e.key === 'ArrowLeft' && onPrev) onPrev();
      if (e.key === 'ArrowRight' && onNext) onNext();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onPrev, onNext]);

  const commit = (patch: Partial<Item>) => { if (item) api.updateItem(item.id, patch); };
  const src = item ? imgSrc(item) : null;

  return (
    <Modal.Root open={!!item} onOpenChange={(o) => { if (!o) { if (item && (title !== item.title || note !== item.note)) commit({ title, note }); onClose(); } }}>
      <Modal.Content showClose={false} onOpenAutoFocus={(e) => e.preventDefault()} className='flex h-[min(720px,calc(100vh-64px))] w-[min(1080px,calc(100vw-64px))] max-w-none overflow-hidden p-0'>
        {item && (
          <div className='flex size-full'>
            <div className='flex min-w-0 flex-1 items-center justify-center bg-bg-weak-50'>
              {src ? <img src={src} alt={item.title} className='max-h-full max-w-full object-contain' /> : (
                <div className='flex flex-col items-center gap-2 text-text-sub-600'><RiLink className='size-8' /><span className='text-paragraph-sm'>No image for this link</span></div>
              )}
            </div>
            <div className='flex w-[360px] shrink-0 flex-col border-l border-stroke-soft-200'>
              <div className='flex items-center gap-2 border-b border-stroke-soft-200 py-4 pl-5 pr-4'>
                <Modal.Title className='sr-only'>{item.title || 'Saved item'}</Modal.Title>
                <Tag.Root variant='gray'><Tag.Icon as={item.kind === 'image' ? RiScreenshot2Line : RiGlobalLine} />{item.site || 'Screenshot'}</Tag.Root>
                <span className='text-paragraph-xs text-text-soft-400'>{relTime(item.createdAt)}</span>
                <span className='flex-1' />
                <CompactButton.Root variant='ghost' size='large' aria-label='Previous' disabled={!onPrev} onClick={onPrev}><CompactButton.Icon as={RiArrowLeftSLine} /></CompactButton.Root>
                <CompactButton.Root variant='ghost' size='large' aria-label='Next' disabled={!onNext} onClick={onNext}><CompactButton.Icon as={RiArrowRightSLine} /></CompactButton.Root>
                <Modal.Close asChild><CompactButton.Root variant='ghost' size='large' aria-label='Close'><CompactButton.Icon as={RiCloseLine} /></CompactButton.Root></Modal.Close>
              </div>
              <div className='flex flex-1 flex-col gap-4 overflow-y-auto p-5'>
                <div className='flex flex-col gap-1'>
                  <Label.Root htmlFor='d-title'>Title</Label.Root>
                  <Input.Root><Input.Wrapper><Input.Input id='d-title' value={title} maxLength={200} placeholder='Untitled' onChange={(e) => setTitle(e.target.value)} onBlur={() => commit({ title })} /></Input.Wrapper></Input.Root>
                </div>
                <div className='flex flex-col gap-1'>
                  <Label.Root htmlFor='d-collection'>Collection</Label.Root>
                  <Select.Root value={item.collection} onValueChange={(v) => commit({ collection: v })}>
                    <Select.Trigger id='d-collection'><Select.TriggerIcon as={RiFolder3Line} /><Select.Value /></Select.Trigger>
                    <Select.Content>{collections.map((c) => <Select.Item key={c} value={c}>{c}</Select.Item>)}</Select.Content>
                  </Select.Root>
                </div>
                <div className='flex flex-col gap-1'>
                  <Label.Root htmlFor='d-note'>Note<Label.Sub className='ml-1'>(Optional)</Label.Sub></Label.Root>
                  <Textarea.Root id='d-note' value={note} maxLength={2000} placeholder='What do you like about it?' onChange={(e) => setNote(e.target.value)} onBlur={() => commit({ note })} rows={4} />
                </div>
                {item.url && (
                  <div className='flex flex-col gap-1'>
                    <Label.Root>Source</Label.Root>
                    <LinkButton.Root variant='primary' size='medium' className='h-auto justify-start break-all text-left' onClick={() => api.openExternal(item.url!)}>{item.url}</LinkButton.Root>
                  </div>
                )}
              </div>
              <div className='flex gap-2 border-t border-stroke-soft-200 px-5 py-4'>
                <Button.Root variant='neutral' mode='stroke' size='small' onClick={async () => { const r = await api.copyItem(item.id); toastOk(r === 'image' ? 'Image copied' : 'Link copied'); }}>
                  <Button.Icon as={RiFileCopyLine} />Copy
                </Button.Root>
                {item.url && (
                  <Button.Root variant='neutral' mode='stroke' size='small' onClick={() => api.openExternal(item.url!)}>
                    <Button.Icon as={RiExternalLinkLine} />Open
                  </Button.Root>
                )}
                <span className='flex-1' />
                <Button.Root variant='error' mode='stroke' size='small' onClick={async () => { if (confirm('Delete this save? This can’t be undone.')) { await api.deleteItem(item.id); onClose(); } }}>
                  <Button.Icon as={RiDeleteBinLine} />Delete
                </Button.Root>
              </div>
            </div>
          </div>
        )}
      </Modal.Content>
    </Modal.Root>
  );
}

createRoot(document.getElementById('root')!).render(<Gallery />);
