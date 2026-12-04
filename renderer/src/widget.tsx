import * as React from 'react';
import { createRoot } from 'react-dom/client';
import {
  RiArrowRightSLine, RiCheckLine, RiClipboardLine, RiCloseLine, RiFolder3Line, RiFolderAddLine, RiGlobalLine,
  RiLayoutMasonryLine, RiLink, RiPushpin2Fill, RiPushpin2Line, RiScreenshot2Line, RiSubtractLine, RiUploadCloud2Line,
  RiErrorWarningFill,
} from '@remixicon/react';
import * as Button from '@/components/ui/button';
import * as CompactButton from '@/components/ui/compact-button';
import * as FileUpload from '@/components/ui/file-upload';
import * as Select from '@/components/ui/select';
import * as Input from '@/components/ui/input';
import * as Label from '@/components/ui/label';
import * as Badge from '@/components/ui/badge';
import * as Tag from '@/components/ui/tag';
import * as Kbd from '@/components/ui/kbd';
import * as LinkButton from '@/components/ui/link-button';
import * as Alert from '@/components/ui/alert';
import * as Tooltip from '@/components/ui/tooltip';
import { api, errText, fileExt, type Library, type Pending } from './api';
import { Mark } from './Mark';
import './styles.css';

type State = 'idle' | 'loading' | 'preview' | 'saved';
const NEW = '__new__';

function Widget() {
  const [lib, setLib] = React.useState<Library>({ collections: [], items: [], lastCollection: 'UI' });
  const [state, setState] = React.useState<State>('idle');
  const [loadingText, setLoadingText] = React.useState('Fetching the image…');
  const [pending, setPending] = React.useState<Pending | null>(null);
  const [title, setTitle] = React.useState('');
  const [collection, setCollection] = React.useState('UI');
  const [suggested, setSuggested] = React.useState<string | null>(null);
  const [creating, setCreating] = React.useState(false);
  const [newName, setNewName] = React.useState('');
  const [savedTo, setSavedTo] = React.useState<{ id: string; collection: string } | null>(null);
  const [onTop, setOnTop] = React.useState(true);
  const [drag, setDrag] = React.useState(false);
  const [shortcut, setShortcut] = React.useState('Ctrl+Shift+P');
  const [toast, setToast] = React.useState<string | null>(null);
  const pendingRef = React.useRef<Pending | null>(null);
  pendingRef.current = pending;
  const stateRef = React.useRef(state);
  stateRef.current = state;
  const saveBtn = React.useRef<HTMLButtonElement>(null);
  const toastTimer = React.useRef<number>();
  const savedTimer = React.useRef<number>();

  React.useEffect(() => {
    api.onLibrary(setLib);
    api.getLibrary().then((l) => { setLib(l); setCollection(l.lastCollection); });
    api.getOnTop().then(setOnTop);
    api.onTopChanged(setOnTop);
    api.info().then((i) => setShortcut(i.shortcut));
  }, []);

  const fail = (e: unknown) => {
    setState('idle');
    setToast(errText(e));
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 3200);
  };

  const showPreview = (p: Pending) => {
    setPending(p);
    setTitle(p.title || '');
    const sugg = p.suggested && lib.collections.includes(p.suggested) ? p.suggested : null;
    setSuggested(sugg);
    setCollection(sugg || p.lastCollection || lib.lastCollection);
    setState('preview');
    setTimeout(() => saveBtn.current?.focus(), 30);
  };

  const discardCurrent = () => { if (pendingRef.current) api.discard(pendingRef.current.token); };

  const takeLink = async (text: string) => {
    discardCurrent();
    setLoadingText(/pinterest|pin\.it/i.test(text) ? 'Fetching the pin…' : 'Fetching the image…');
    setState('loading');
    try { showPreview(await api.pasteLink(text)); } catch (e) { fail(e); }
  };
  const takeFile = async (file: File | null) => {
    if (!file || !file.type.startsWith('image/')) return fail('Only images can be saved');
    discardCurrent();
    setLoadingText('Reading the image…');
    setState('loading');
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const name = file.name && !/^image\.\w+$/.test(file.name) ? file.name : null;
      showPreview(await api.pasteImage(bytes, fileExt(file.type), name));
    } catch (e) { fail(e); }
  };
  const fromClipboard = async () => {
    setLoadingText('Reading the clipboard…');
    setState('loading');
    try {
      const r = await api.pasteClipboard();
      if (r.needsLink) return takeLink(r.needsLink);
      discardCurrent();
      showPreview(r);
    } catch (e) { fail(e); }
  };

  const reset = () => { discardCurrent(); setPending(null); setSuggested(null); setState('idle'); };

  const commitNew = async () => {
    const name = newName.trim();
    setCreating(false);
    if (!name) return;
    try { const n = await api.addCollection(name); setCollection(n); } catch (e) { fail(e); }
  };

  const save = async () => {
    if (!pending || stateRef.current !== 'preview') return;
    try {
      const { item } = await api.save(pending.token, collection, title.trim());
      setPending(null); setSuggested(null);
      setSavedTo({ id: item.id, collection: item.collection });
      setState('saved');
      window.clearTimeout(savedTimer.current);
      savedTimer.current = window.setTimeout(() => setState((s) => (s === 'saved' ? 'idle' : s)), 2400);
    } catch (e) { fail(e); }
  };

  // global paste + keys
  React.useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const el = document.activeElement as HTMLElement | null;
      if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA')) return;
      if (stateRef.current === 'loading') return;
      const items = [...(e.clipboardData?.items || [])];
      const img = items.find((i) => i.kind === 'file' && i.type.startsWith('image/'));
      if (img) { e.preventDefault(); takeFile(img.getAsFile()); return; }
      const text = e.clipboardData?.getData('text/plain')?.trim();
      if (text) { e.preventDefault(); takeLink(text); }
    };
    const onKey = (e: KeyboardEvent) => {
      const el = document.activeElement as HTMLElement | null;
      const typing = el && el.tagName === 'INPUT' && el.id === 'new-collection';
      if (e.key === 'Enter' && stateRef.current === 'preview' && !typing && !document.querySelector('[role="listbox"]')) { e.preventDefault(); save(); }
      if (e.key === 'Escape' && stateRef.current === 'preview' && !document.querySelector('[role="listbox"]')) reset();
    };
    document.addEventListener('paste', onPaste);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('paste', onPaste); document.removeEventListener('keydown', onKey); };
  });

  const onDrop = (e: React.DragEvent) => {
    e.preventDefault(); setDrag(false);
    const f = [...e.dataTransfer.files].find((x) => x.type.startsWith('image/'));
    if (f) return takeFile(f);
    const url = e.dataTransfer.getData('text/uri-list') || e.dataTransfer.getData('text/plain');
    if (url) takeLink(url.split('\n')[0].trim());
  };

  return (
    <Tooltip.Provider delayDuration={400}>
      <div className='absolute inset-2 flex flex-col gap-3.5 rounded-20 bg-bg-white-0 px-4 pb-3.5 pt-3 shadow-regular-md ring-1 ring-inset ring-stroke-soft-200'>
        {/* Header */}
        <header className='drag flex h-7 items-center gap-2'>
          <Mark />
          <span className='text-label-sm text-text-strong-950'>Pandora</span>
          <span className='flex-1' />
          <div className='no-drag flex items-center gap-1'>
            <IconButton label={onTop ? 'Unpin from top' : 'Keep on top'} active={onTop} onClick={() => { api.setOnTop(!onTop); setOnTop(!onTop); }} icon={onTop ? RiPushpin2Fill : RiPushpin2Line} />
            <IconButton label='Open gallery' onClick={() => api.openGallery()} icon={RiLayoutMasonryLine} />
            <IconButton label={`Hide (${shortcut})`} onClick={() => api.hideWidget()} icon={RiSubtractLine} />
          </div>
        </header>

        {/* Paste zone */}
        <section className='relative flex min-h-[196px] flex-1 flex-col' aria-live='polite'>
          {state === 'idle' && (
            <FileUpload.Root asChild>
              <div
                role='button' tabIndex={0}
                aria-label='Paste from clipboard'
                onClick={(e) => { if (!(e.target as HTMLElement).closest('button')) fromClipboard(); }}
                onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fromClipboard(); } }}
                onDragEnter={(e) => { e.preventDefault(); setDrag(true); }}
                onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
                onDragLeave={() => setDrag(false)}
                onDrop={onDrop}
                className={`h-full flex-1 justify-center gap-4 p-6 outline-none focus-visible:border-primary-base ${drag ? '!border-primary-base !bg-primary-alpha-10' : ''}`}
              >
                <FileUpload.Icon as={RiUploadCloud2Line} />
                <div className='space-y-1.5'>
                  <div className='text-label-sm text-text-strong-950'>Paste a link or screenshot</div>
                  <div className='flex flex-wrap items-center justify-center gap-1 text-paragraph-xs text-text-sub-600'>
                    Press <Kbd.Root>Ctrl</Kbd.Root><Kbd.Root>V</Kbd.Root> or drop an image here.
                  </div>
                  <div className='text-paragraph-xs text-text-soft-400'>Pinterest, Dribbble, Behance, image links</div>
                </div>
                <FileUpload.Button asChild>
                  <button type='button' className='pointer-events-auto gap-1.5 hover:bg-bg-weak-50 hover:text-text-strong-950' onClick={fromClipboard}>
                    <RiClipboardLine className='size-4' />Paste from clipboard
                  </button>
                </FileUpload.Button>
              </div>
            </FileUpload.Root>
          )}

          {state === 'loading' && (
            <div className='flex flex-1 flex-col items-center justify-center gap-3 rounded-xl ring-1 ring-inset ring-stroke-soft-200'>
              <div className='pd-spin size-6 rounded-full border-[2.5px] border-bg-soft-200 border-t-primary-base' aria-hidden />
              <div className='text-paragraph-xs text-text-sub-600'>{loadingText}</div>
            </div>
          )}

          {state === 'preview' && pending && (
            <div className='flex flex-1 flex-col overflow-hidden rounded-xl ring-1 ring-inset ring-stroke-soft-200'>
              <div className='relative min-h-[112px] flex-1 overflow-hidden rounded-t-xl bg-bg-weak-50'>
                {pending.preview ? (
                  <img src={pending.preview} alt='' className='absolute inset-0 size-full object-cover' />
                ) : (
                  <div className='flex h-full flex-col items-center justify-center gap-1.5 text-text-sub-600'>
                    <RiLink className='size-6' />
                    <span className='text-paragraph-xs'>Link only, no image found</span>
                  </div>
                )}
                <div className='absolute right-2 top-2'>
                  <CompactButton.Root variant='white' size='large' onClick={reset} aria-label='Remove pasted item' title='Remove (Esc)'>
                    <CompactButton.Icon as={RiCloseLine} />
                  </CompactButton.Root>
                </div>
              </div>
              <div className='flex flex-col gap-1.5 border-t border-stroke-soft-200 px-3 py-2.5'>
                <label htmlFor='item-title' className='sr-only'>Title</label>
                <input
                  id='item-title' value={title} onChange={(e) => setTitle(e.target.value)} maxLength={200} placeholder='Add a title'
                  className='w-full bg-transparent text-label-sm text-text-strong-950 outline-none placeholder:text-text-soft-400 focus:shadow-[inset_0_-1px_0_var(--stroke-sub-300)]'
                />
                <div className='flex min-w-0 items-center gap-2'>
                  <Tag.Root variant='gray' className='max-w-[180px]'>
                    <Tag.Icon as={pending.kind === 'image' ? RiScreenshot2Line : RiGlobalLine} />
                    <span className='truncate'>{pending.site || 'Screenshot'}</span>
                  </Tag.Root>
                  {pending.warning && <span className='truncate text-paragraph-xs text-text-sub-600' title={pending.warning}>{pending.warning}</span>}
                </div>
              </div>
            </div>
          )}

          {state === 'saved' && savedTo && (
            <div className='flex flex-1 flex-col items-center justify-center gap-3 rounded-xl bg-success-lighter p-6 text-center'>
              <div className='flex size-12 items-center justify-center rounded-full bg-success-base text-static-white shadow-[0_0_0_6px_var(--success-light)]'>
                <RiCheckLine className='size-6' />
              </div>
              <div className='text-label-sm text-text-strong-950'>Saved to {savedTo.collection}</div>
              <LinkButton.Root variant='gray' size='medium' underline onClick={() => { api.openGallery(savedTo.id); setState('idle'); }}>
                View in gallery<LinkButton.Icon as={RiArrowRightSLine} />
              </LinkButton.Root>
            </div>
          )}
        </section>

        {/* Collection + Save */}
        <div className='flex flex-col gap-1'>
          <div className='flex items-center gap-1.5'>
            <Label.Root htmlFor={creating ? 'new-collection' : 'collection'}>Collection</Label.Root>
            {suggested && state === 'preview' && <Badge.Root variant='lighter' color='blue' size='small'>Suggested</Badge.Root>}
          </div>
          <div className='flex gap-2'>
            <div className='min-w-0 flex-1'>
              {creating ? (
                <Input.Root size='medium'>
                  <Input.Wrapper>
                    <Input.Icon as={RiFolderAddLine} />
                    <Input.Input
                      id='new-collection' autoFocus value={newName} maxLength={40} placeholder='New collection name'
                      onChange={(e) => setNewName(e.target.value)}
                      onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); commitNew(); } if (e.key === 'Escape') { e.stopPropagation(); setCreating(false); } }}
                      onBlur={commitNew}
                    />
                  </Input.Wrapper>
                </Input.Root>
              ) : (
                <Select.Root
                  value={lib.collections.includes(collection) ? collection : undefined}
                  onValueChange={(v) => { if (v === NEW) { setNewName(''); setCreating(true); } else { setCollection(v); setSuggested(null); } }}
                >
                  <Select.Trigger id='collection' className='w-full'>
                    <Select.TriggerIcon as={RiFolder3Line} />
                    <Select.Value placeholder='Choose a collection' />
                  </Select.Trigger>
                  <Select.Content>
                    {lib.collections.map((c) => <Select.Item key={c} value={c}>{c}</Select.Item>)}
                    <Select.Separator />
                    <Select.Item value={NEW}><Select.ItemIcon as={RiFolderAddLine} />New collection…</Select.Item>
                  </Select.Content>
                </Select.Root>
              )}
            </div>
            <Button.Root ref={saveBtn} variant='primary' mode='filled' size='medium' className='w-[88px]' disabled={state !== 'preview'} onClick={save}>
              Save
            </Button.Root>
          </div>
        </div>

        <footer className='flex items-center justify-between text-paragraph-xs text-text-sub-600'>
          <span>{lib.items.length} saved</span>
          <LinkButton.Root variant='gray' size='small' onClick={() => api.openGallery()}>
            Open gallery<LinkButton.Icon as={RiArrowRightSLine} />
          </LinkButton.Root>
        </footer>

        {toast && (
          <div className='absolute inset-x-4 bottom-16 z-10'>
            <Alert.Root variant='filled' status='error' size='xsmall' role='status'>
              <Alert.Icon as={RiErrorWarningFill} />
              <span className='flex-1'>{toast}</span>
            </Alert.Root>
          </div>
        )}
      </div>
    </Tooltip.Provider>
  );
}

function IconButton({ label, onClick, icon, active }: { label: string; onClick: () => void; icon: React.ElementType; active?: boolean }) {
  return (
    <Tooltip.Root>
      <Tooltip.Trigger asChild>
        <CompactButton.Root variant='ghost' size='large' aria-label={label} onClick={onClick} className={active ? '!text-primary-base' : ''} aria-pressed={active}>
          <CompactButton.Icon as={icon} />
        </CompactButton.Root>
      </Tooltip.Trigger>
      <Tooltip.Content size='xsmall'>{label}</Tooltip.Content>
    </Tooltip.Root>
  );
}

createRoot(document.getElementById('root')!).render(<Widget />);
