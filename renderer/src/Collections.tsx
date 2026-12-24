// Collections: the page that lists them, the strip at the top of an open one (its cover and the
// sub-collections inside it), and the window that makes or edits one.
import * as React from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { shown } from './secrets';
import { api, collArt, errText, fileExt, HUES, imgSrc, infoOf, thumbSrc, UNSORTED, type Item, type Library } from './api';
import { AddIcon, CheckIcon, PinIcon, UnpinIcon, CloseIcon, DeleteIcon, EditIcon, FolderIcon, FolderOpenIcon2, MoreIcon, SearchIcon, UploadIcon, ZipIcon } from './icons';
import { ColourPick } from './ColourPick';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { PinMark, pinCollection } from './pins';
import { useHelper } from './helper';
import { CollDot } from './CollectionPicker';
import { COVERS } from './covers';
import { Mark } from './Mark';
import { memberOf, type Toast } from './pieces';
import { RemovableTag, Tag, Tags } from './tag';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuSub, DropdownMenuSubContent, DropdownMenuSubTrigger, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput } from '@/components/ui/input-group';
import { Switch } from '@/components/ui/switch';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';

const saves = (n: number) => (n === 0 ? 'No saves yet' : n === 1 ? '1 save' : `${n} saves`);
const kidsOf = (lib: Library, name: string) => lib.collections.filter((c) => infoOf(c).parent === name);
const inPyxis = (lib: Library, name: string) => !lib.widgetHidden.includes(name);
const picture = (i: Item) => !!i.image && !i.masked;

// The picture a cover stands for, or null when there is none (or the save it used is gone or masked by now).
function coverSrc(cover: string | null | undefined, all: Item[], full = false): string | null {
  if (!cover) return null;
  if (cover[0] === 'b') return COVERS[+cover.slice(1) - 1]?.[1] ?? null;
  if (cover[0] === 'u') return `pandora://cover/${encodeURIComponent(cover.slice(1))}`;
  const it = all.find((i) => i.id === cover.slice(1));
  return it && picture(it) ? (full ? imgSrc(it) : thumbSrc(it)) : null;
}

const Pic = ({ src, className = '' }: { src: string; className?: string }) => <img src={src} alt='' draggable={false} decoding='async' className={`block size-full min-h-0 min-w-0 object-cover ${className}`} />;

// A collection's face: its cover, else a few of its own pictures.
function Face({ src, pics, small = false }: { src: string | null; pics: Item[]; small?: boolean }) {
  if (src) return <Pic src={src} className='absolute inset-0' />;
  const p = pics.slice(0, 3).map((i) => thumbSrc(i)!);
  const gap = small ? 'gap-px' : 'gap-0.5';
  if (p.length === 1) return <Pic src={p[0]} className='absolute inset-0' />;
  if (p.length === 2) return <span className={`absolute inset-0 grid grid-cols-2 ${gap}`}>{p.map((s) => <Pic key={s} src={s} />)}</span>;
  if (p.length > 2) return <span className={`absolute inset-0 grid grid-cols-[2fr_1fr] grid-rows-2 ${gap}`}><Pic src={p[0]} className='row-span-2' /><Pic src={p[1]} /><Pic src={p[2]} /></span>;
  return small ? <span className='absolute inset-0 flex items-center justify-center text-muted-foreground'><FolderIcon className='size-4' /></span>
    : <span className='absolute inset-0 flex items-center justify-center'><span className='text-sm text-muted-foreground'>No pictures yet</span></span>;
}


type Ask = { mode: 'new'; parent?: string } | { mode: 'edit'; name: string } | { mode: 'delete'; name: string };
export type Colls = { make: (parent?: string) => void; edit: (name: string) => void; remove: (name: string) => void; menu: (name: string) => React.ReactNode; dialogs: React.ReactNode };

// Everything that can be done to a collection, shared by the sidebar, the page and an open collection.
export function useCollections({ lib, all, showToast, onRenamed, onDeleted }: {
  lib: Library; all: Item[]; showToast: (t: Toast) => void; onRenamed: (from: string, to: string) => void; onDeleted: (name: string) => void;
}): Colls {
  const [ask, setAsk] = React.useState<Ask | null>(null);
  const [shown, setShown] = React.useState<Ask | null>(null); // stays while the window closes
  const open = (a: Ask) => { setShown(a); setAsk(a); };
  const close = () => setAsk(null);

  const move = async (name: string, to: string | null) => {
    const was = infoOf(name).parent ?? null;
    try {
      await api.setCollectionInfo(name, { parent: to });
      showToast({ kind: 'ok', text: to ? `Moved “${name}” into ${to}` : `“${name}” is a main collection now`, action: 'Undo', act: () => { api.setCollectionInfo(name, { parent: was }); } });
    } catch (e) { showToast({ kind: 'bad', text: `Couldn't move ${name}`, sub: errText(e) }); }
  };
  const exportAs = async (c: string, as: 'folder' | 'zip') => {
    try {
      const r = await api.exportCollection(c, as);
      if (r.count) showToast({ kind: 'ok', text: `Exported ${r.count} ${r.count === 1 ? 'file' : 'files'} from ${c}`, sub: as === 'zip' ? 'As one .zip file' : 'As a folder', icon: 'download', action: 'Show', act: () => r.path && api.revealPath(r.path), ms: 6000 });
    } catch (e) { showToast({ kind: 'bad', text: `Couldn't export ${c}`, sub: errText(e) }); }
  };
  const doDelete = async (c: string) => {
    const ids = all.filter((i) => i.collections.includes(c)).map((i) => i.id);
    const shownInPyxis = inPyxis(lib, c);
    close();
    onDeleted(c);
    const { moved, undo } = await api.deleteCollection(c);
    showToast({ kind: 'info', text: `Deleted “${c}”`, sub: moved ? `${moved === 1 ? '1 save' : `${moved} saves`} moved to Unsorted` : ids.length ? 'Its saves are still in your other collections' : 'It was empty', action: 'Undo',
      act: () => { api.restoreCollection(c, ids, undo?.index ?? lib.collections.length, shownInPyxis, undo); }, ms: 6000 });
  };

  const bubble = useHelper() === 'pyxis'; // its list of collections matters only then
  const menu = (name: string) => {
    const { parent } = infoOf(name);
    const kids = kidsOf(lib, name).length;
    const images = all.some((i) => i.collections.includes(name) && i.image);
    const mains = lib.collections.filter((c) => c !== name && c !== parent && !infoOf(c).parent);
    return (
      <>
        <DropdownMenuItem onClick={() => pinCollection(name, !infoOf(name).pinned, showToast)}>{infoOf(name).pinned ? <UnpinIcon /> : <PinIcon />}{infoOf(name).pinned ? 'Unpin' : 'Pin to the top'}</DropdownMenuItem>
        <DropdownMenuItem onClick={() => open({ mode: 'edit', name })}><EditIcon />Edit collection</DropdownMenuItem>
        {!parent && <DropdownMenuItem onClick={() => open({ mode: 'new', parent: name })}><AddIcon />New sub-collection</DropdownMenuItem>}
        {!kids && (mains.length > 0 || parent) && (
          <DropdownMenuSub>
            <DropdownMenuSubTrigger><FolderIcon />Move to</DropdownMenuSubTrigger>
            <DropdownMenuSubContent className='pd-thin max-h-80 w-56 overflow-y-auto'>
              {parent && <><DropdownMenuItem onClick={() => move(name, null)}><FolderIcon />Main collections</DropdownMenuItem>{mains.length > 0 && <DropdownMenuSeparator />}</>}
              {mains.map((c) => <DropdownMenuItem key={c} onClick={() => move(name, c)}><span className='flex w-4 justify-center'><CollDot name={c} /></span><span className='truncate'>{c}</span></DropdownMenuItem>)}
            </DropdownMenuSubContent>
          </DropdownMenuSub>
        )}
        {bubble && <DropdownMenuItem onClick={() => api.setCollectionInWidget(name, !inPyxis(lib, name))}><Mark size={16} />{inPyxis(lib, name) ? 'Remove from Bubble' : 'Show in Bubble'}</DropdownMenuItem>}
        <DropdownMenuItem disabled={!images} onClick={() => exportAs(name, 'folder')}><FolderOpenIcon2 />Export as folder…</DropdownMenuItem>
        <DropdownMenuItem disabled={!images} onClick={() => exportAs(name, 'zip')}><ZipIcon />Export as .zip…</DropdownMenuItem>
        <DropdownMenuItem variant='destructive' onClick={() => open({ mode: 'delete', name })}><DeleteIcon />Delete collection…</DropdownMenuItem>
      </>
    );
  };

  return {
    make: (parent) => open({ mode: 'new', parent }), edit: (name) => open({ mode: 'edit', name }), remove: (name) => open({ mode: 'delete', name }), menu,
    dialogs: (
      <>
        <Dialog open={!!ask && ask.mode !== 'delete'} onOpenChange={(o) => { if (!o) close(); }}>
          <DialogContent showCloseButton={false} className='pd-thin sm:max-w-[min(752px,calc(100%-2rem))]'>
            {shown && shown.mode !== 'delete' && (
              <CollectionForm key={shown.mode === 'edit' ? `e${shown.name}` : `n${shown.parent ?? ''}`} lib={lib} all={all} edit={shown.mode === 'edit' ? shown.name : undefined} parent={shown.mode === 'edit' ? infoOf(shown.name).parent : shown.parent}
                onClose={close} onRenamed={onRenamed} showToast={showToast} />
            )}
          </DialogContent>
        </Dialog>
        <Dialog open={ask?.mode === 'delete'} onOpenChange={(o) => { if (!o) close(); }}>
          <DialogContent showCloseButton={false} role='alertdialog' className='sm:max-w-[440px]'>
            {shown?.mode === 'delete' && <DeleteAsk name={shown.name} lib={lib} all={all} onNo={close} onYes={() => doDelete(shown.name)} />}
          </DialogContent>
        </Dialog>
      </>
    ),
  };
}

function DeleteAsk({ name, lib, all, onNo, onYes }: { name: string; lib: Library; all: Item[]; onNo: () => void; onYes: () => void }) {
  const bubble = useHelper() === 'pyxis';
  // Counted once: while the window closes the collection is already gone.
  const [n, only, kids, pyxis, src, pics] = React.useMemo(() => {
    const inside = all.filter((i) => i.collections.includes(name));
    return [inside.length, inside.filter((i) => i.collections.length === 1).length, kidsOf(lib, name), inPyxis(lib, name), coverSrc(infoOf(name).cover, all), inside.filter(picture)] as const;
  }, [name]); // eslint-disable-line react-hooks/exhaustive-deps
  const Line = ({ icon, children }: { icon?: React.ReactNode; children: React.ReactNode }) => <div className='flex gap-2.5'>{icon ?? <CheckIcon className='mt-0.5 size-4 flex-none text-success' />}<span>{children}</span></div>;
  return (
    <>
      <DialogHeader className='flex-row items-center gap-3 pr-0'>
        <span aria-hidden className='relative size-12 flex-none overflow-hidden rounded-2xl border border-foreground/10 bg-muted'><Face small src={src} pics={pics} /></span>
        <div className='flex min-w-0 flex-col gap-1.5'>
          <DialogTitle className='text-xl font-semibold [overflow-wrap:anywhere]'>Delete “{name}”?</DialogTitle>
          <DialogDescription>{n === 0 ? 'Empty collection' : `${saves(n)} inside`}</DialogDescription>
        </div>
      </DialogHeader>
      <div className='flex flex-col gap-2.5 rounded-2xl bg-muted/60 px-4 py-3.5 text-sm leading-5'>
        <Line>{n === 0 ? 'Nothing to move: it has no saves.' : only ? `${saves(only)} that ${only === 1 ? 'is' : 'are'} only here ${only === 1 ? 'moves' : 'move'} to Unsorted.` : 'Its saves are all in other collections too, so nothing moves.'}</Line>
        <Line>No images are deleted.</Line>
        {kids.length > 0 && <Line>{kids.length === 1 ? <>“{kids[0]}” becomes a main collection.</> : `Its ${kids.length} sub-collections become main collections.`}</Line>}
        {pyxis && bubble && <Line icon={<span className='mt-0.5 flex-none text-highlight'><Mark size={16} /></span>}>It’s removed from Bubble’s list.</Line>}
      </div>
      <DialogFooter>
        <Button variant='outline' size='lg' onClick={onNo}>Cancel</Button>
        <Button size='lg' className='bg-destructive text-background hover:bg-destructive/85' onClick={onYes}>Delete collection</Button>
      </DialogFooter>
    </>
  );
}

// ---------------- new or edit ----------------
type From = 'b' | 'k' | 'u';
function CollectionForm({ lib, all, edit, parent, onClose, onRenamed, showToast }: {
  lib: Library; all: Item[]; edit?: string; parent?: string; onClose: () => void; onRenamed: (from: string, to: string) => void; showToast: (t: Toast) => void;
}) {
  const now = edit ? infoOf(edit) : {};
  const [name, setName] = React.useState(edit ?? '');
  const [err, setErr] = React.useState('');
  // A new one starts with a cover no other collection has yet.
  const [cover, setCover] = React.useState<string | null>(() => {
    if (edit) return now.cover ?? null;
    const used = new Set(lib.collections.map((c) => infoOf(c).cover));
    return COVERS.map((_, i) => `b${i + 1}`).find((c) => !used.has(c)) ?? `b${(lib.collections.length % COVERS.length) + 1}`;
  });
  const [from, setFrom] = React.useState<From>(cover?.[0] === 'k' ? 'k' : cover?.[0] === 'u' ? 'u' : 'b');
  const [file, setFile] = React.useState<{ url: string; bytes: Uint8Array; ext: string } | null>(null);
  const [over, setOver] = React.useState(false);
  const [tags, setTags] = React.useState<string[]>(now.tags ?? []);
  const [tag, setTag] = React.useState('');
  const [color, setColor] = React.useState<string>(() => (edit ? collArt(edit) : HUES.find(([, h]) => !lib.collections.some((c) => collArt(c) === h))?.[1] ?? HUES[lib.collections.length % HUES.length][1]));
  const mine = !HUES.some(([, h]) => h.toLowerCase() === color.toLowerCase()); // not one of the eight
  const bubble = useHelper() === 'pyxis';
  const [pyxis, setPyxis] = React.useState(edit ? inPyxis(lib, edit) : true);
  const [busy, setBusy] = React.useState(false);
  React.useEffect(() => () => { if (file) URL.revokeObjectURL(file.url); }, [file]);

  const own = edit ? all.filter((i) => i.collections.includes(edit)) : [];
  const [picks] = React.useState(() => { const p = all.filter(picture); return [...p.filter((i) => edit && i.collections.includes(edit)), ...p.filter((i) => !edit || !i.collections.includes(edit))].slice(0, 23); });
  const src = cover === 'file' ? file?.url ?? null : coverSrc(cover, all, true);
  const upSrc = file?.url ?? (cover?.[0] === 'u' ? coverSrc(cover, all) : null);
  const known = React.useMemo(() => [...new Set(lib.collections.flatMap((c) => infoOf(c).tags ?? []))], [lib]);
  const hints = known.filter((g) => !tags.includes(g) && g.includes(tag.trim().replace(/^#/, '').toLowerCase())).slice(0, 8);
  const addTag = (raw: string) => {
    const more = raw.split(',').map((g) => g.trim().replace(/^#+/, '').toLowerCase().slice(0, 24)).filter(Boolean);
    setTags((t) => [...new Set([...t, ...more])].slice(0, 8)); setTag('');
  };
  const takeFile = async (f: File | undefined) => {
    if (!f) return;
    if (!f.type.startsWith('image/')) { setErr(''); showToast({ kind: 'bad', text: 'A cover has to be a picture' }); return; }
    setFile({ url: URL.createObjectURL(f), bytes: new Uint8Array(await f.arrayBuffer()), ext: fileExt(f.type) }); setCover('file');
  };

  const submit = async () => {
    const n = name.trim(); if (!n || busy) return;
    if (lib.collections.some((c) => c !== edit && c.toLowerCase() === n.toLowerCase())) { setErr(`You already have a collection called “${n}”.`); return; }
    setBusy(true);
    try {
      const all8 = tag.trim() ? [...new Set([...tags, tag.trim().replace(/^#+/, '').toLowerCase()])] : tags;
      const kept = cover === 'file' && file ? await api.addCover(file.bytes, file.ext) : cover;
      if (edit) {
        if (n !== edit) { await api.renameCollection(edit, n); onRenamed(edit, n); }
        if (pyxis !== inPyxis(lib, edit)) await api.setCollectionInWidget(n, pyxis);
      } else await api.addCollection(n, pyxis);
      await api.setCollectionInfo(n, { tags: all8, cover: kept, ...(parent ? { parent } : color !== collArt(n) || infoOf(edit ?? n).color ? { color } : {}) });
      onClose();
      showToast({ kind: 'ok', text: edit ? `Saved “${n}”` : parent ? `Made “${n}” in ${parent}` : `Made “${n}”`, ms: 2600 });
    } catch (e) { setErr(errText(e)); setBusy(false); }
  };

  const label = 'text-sm font-medium';
  const swatch = 'relative aspect-[4/3] overflow-hidden rounded-[14px] bg-muted outline-none transition-shadow focus-visible:ring-3 focus-visible:ring-ring/50 aria-checked:ring-2 aria-checked:ring-foreground aria-checked:ring-offset-2 aria-checked:ring-offset-popover';
  const Choice = ({ id, title, children }: { id: string | null; title: string; children: React.ReactNode }) => (
    <button type='button' role='radio' aria-checked={cover === id} aria-label={title} title={title} onClick={() => setCover(id)} className={swatch}>{children}</button>
  );
  return (
    <>
      <DialogHeader>
        <DialogTitle className='text-xl font-semibold [overflow-wrap:anywhere]'>{edit ? (parent ? 'Edit sub-collection' : 'Edit collection') : parent ? `New sub-collection in ${parent}` : 'New collection'}</DialogTitle>
        <DialogDescription>{parent ? `It sits inside ${parent} and takes its colour.` : 'Collections group your saves. A save can sit in several.'}</DialogDescription>
      </DialogHeader>
      <div className='grid gap-7 sm:grid-cols-[232px_minmax(0,1fr)]'>
        <div aria-hidden className='hidden flex-col gap-3 self-start sm:flex'>
          <span className='relative block aspect-[4/3] w-full overflow-hidden rounded-2xl border border-foreground/10 bg-card'>
            <Face src={src} pics={own.filter(picture)} />
            {pyxis && <PyxisBadge />}
          </span>
          <Caption name={name.trim() || (parent ? 'Your sub-collection' : 'Your collection')} color={parent ? collArt(parent) : color} line={`${saves(own.length)}${parent ? ` · in ${parent}` : ''}`} tags={tags} />
        </div>
        <div className='flex min-w-0 flex-col gap-5'>
          <div className='flex flex-col gap-2'>
            <label htmlFor='c-name' className={label}>Name</label>
            <Input id='c-name' autoFocus value={name} maxLength={40} onChange={(e) => { setName(e.target.value); setErr(''); }} onKeyDown={(e) => { if (e.key === 'Enter') submit(); }} placeholder={parent ? 'Hero sections' : 'Dashboards I love'} aria-invalid={!!err} className='h-10' />
            {err && <span role='alert' className='text-sm text-destructive'>{err}</span>}
          </div>

          <div className='flex flex-col gap-2.5'>
            <div className='flex h-8 items-center justify-between gap-3'>
              <span id='c-cover' className={label}>Cover</span>
              <ToggleGroup aria-label='Cover from' value={[from]} onValueChange={(v: string[]) => { if (v[0]) setFrom(v[0] as From); }} spacing={0} pill='rounded-full bg-background shadow-sm' className='rounded-full bg-muted p-0.5'>
                {([['b', 'Gradients'], ['k', 'Your saves'], ['u', 'Upload']] as const).map(([k, t]) => <ToggleGroupItem key={k} value={k} size='sm' className='rounded-full! px-3 aria-pressed:shadow-none'>{t}</ToggleGroupItem>)}
              </ToggleGroup>
            </div>
            {from === 'u' ? (
              <label onDragOver={(e) => { e.preventDefault(); e.stopPropagation(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={(e) => { e.preventDefault(); e.stopPropagation(); setOver(false); takeFile(e.dataTransfer.files[0]); }}
                className={`relative flex h-[152px] cursor-pointer flex-col items-center justify-center gap-1 overflow-hidden rounded-2xl border border-dashed text-sm transition-colors hover:bg-foreground/5 has-focus-visible:ring-3 has-focus-visible:ring-ring/50 ${over ? 'border-foreground/50 bg-foreground/5' : 'border-foreground/20'}`}>
                {upSrc ? <><Pic src={upSrc} className='absolute inset-0' /><span className='relative mt-auto mb-3 rounded-full bg-background/90 px-4 py-1.5 font-medium'>Choose another</span></>
                  : <><span className='mb-1 flex size-10 items-center justify-center rounded-full bg-foreground/10'><UploadIcon className='size-4' /></span><span className='font-medium'>Choose a picture</span><span className='text-muted-foreground'>or drop one here</span></>}
                <input type='file' accept='image/*' aria-label='Upload a cover' className='sr-only' onChange={(e) => { takeFile(e.target.files?.[0]); e.target.value = ''; }} />
              </label>
            ) : (
              <div role='radiogroup' aria-labelledby='c-cover' className={`pd-thin -m-1 grid ${from === 'k' ? 'max-h-[160px]' : ''} grid-cols-[repeat(auto-fill,minmax(64px,1fr))] gap-2 overflow-y-auto p-1`}>
                {from === 'b' ? COVERS.map(([t, s], i) => <Choice key={t} id={`b${i + 1}`} title={t}><Pic src={s} /></Choice>)
                  : picks.map((i) => <Choice key={i.id} id={`k${i.id}`} title={shown(i, i.title) || 'Screenshot'}><Pic src={thumbSrc(i)!} /></Choice>)}
                {from === 'k' && picks.length === 0 ? <span className='col-span-full py-10 text-center text-sm text-muted-foreground'>No pictures to pick from yet</span>
                  : <Choice id={null} title='No cover: its own pictures show instead'><span className='text-xs text-muted-foreground'>None</span></Choice>}
              </div>
            )}
          </div>

          <div className='flex flex-col gap-2'>
            <label htmlFor='c-tag' className={label}>Tags</label>
            <div className='flex min-h-10 flex-wrap items-center gap-1.5 rounded-[20px] border border-input bg-input/30 px-1.5 py-1.5 transition-shadow focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/50'>
              <Tags>
                {tags.map((g) => <RemovableTag key={g} gap={6} label={`Remove tag ${g}`} onRemove={() => setTags(tags.filter((x) => x !== g))}><span className='pd-tag-text'>{g}</span></RemovableTag>)}
              </Tags>
              <input id='c-tag' value={tag} maxLength={24} disabled={tags.length >= 8} onChange={(e) => (e.target.value.includes(',') ? addTag(e.target.value) : setTag(e.target.value))} placeholder={tags.length >= 8 ? 'That’s all eight' : tags.length ? 'Add another' : 'Type one and press Enter'}
                onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); if (tag.trim()) addTag(tag); else submit(); } else if (e.key === 'Backspace' && !tag && tags.length) setTags(tags.slice(0, -1)); }}
                className='h-6.5 min-w-32 flex-1 bg-transparent px-2 text-sm outline-none placeholder:text-muted-foreground' />
            </div>
            {hints.length > 0 && tags.length < 8 && (
              <div role='group' aria-label='Tags you already use' className='flex flex-wrap gap-1.5'>
                {hints.map((g) => <button key={g} type='button' onClick={() => addTag(g)} className='flex h-6 items-center gap-1 rounded-full border border-foreground/12 pl-2 pr-2.5 text-xs text-muted-foreground outline-none transition-colors hover:bg-foreground/8 hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50'><AddIcon className='size-3' />{g}</button>)}
              </div>
            )}
          </div>

          {!parent && (
            <div className='flex flex-col gap-2'>
              <span id='c-colour' className={label}>Colour</span>
              <div role='radiogroup' aria-labelledby='c-colour' className='-ml-1 flex flex-wrap gap-1.5'>
                {HUES.map(([t, h]) => (
                  <button key={h} type='button' role='radio' aria-checked={color === h} aria-label={t} title={t} onClick={() => setColor(h)} className='flex size-8 items-center justify-center rounded-full outline-none ring-foreground/70 focus-visible:ring-3 focus-visible:ring-ring/50 aria-checked:ring-2 aria-checked:ring-inset'>
                    <span className='size-5 rounded-full' style={{ background: h }} />
                  </button>
                ))}
                <Popover>
                  <PopoverTrigger render={<button type='button' aria-label={mine ? `Your own colour, ${color}` : 'Any other colour'} title='Any other colour' data-on={mine ? '' : undefined} className='flex size-8 items-center justify-center rounded-full outline-none ring-foreground/70 focus-visible:ring-3 focus-visible:ring-ring/50 data-on:ring-2 data-on:ring-inset'><span className={`size-5 rounded-full ${mine ? '' : 'pd-cp-any'}`} style={mine ? { background: color } : undefined} /></button>} />
                  <PopoverContent align='end' className='w-[272px]' aria-label='Any other colour'><ColourPick value={color} onValue={setColor} ready={HUES} fromScreen={api.mneme?.pick} /></PopoverContent>
                </Popover>
              </div>
            </div>
          )}

          {bubble && <div className='flex items-center gap-4'>
            <label htmlFor='c-pyxis' className='flex flex-1 flex-col gap-0.5'><span className={label}>Show in Bubble</span><span className='text-sm leading-5 text-muted-foreground'>So you can save straight into it.</span></label>
            <Switch id='c-pyxis' checked={pyxis} onCheckedChange={setPyxis} />
          </div>}
        </div>
      </div>
      <DialogFooter>
        <Button variant='outline' size='lg' onClick={onClose}>Cancel</Button>
        <Button size='lg' onClick={submit} disabled={!name.trim() || busy}>{edit ? 'Save' : 'Create'}</Button>
      </DialogFooter>
    </>
  );
}

const PyxisBadge = () => useHelper() !== 'pyxis' ? null : <Badge variant='secondary' title='Shows in Bubble, so you can save straight into it' className='absolute right-2 top-2 h-6 gap-1.5 bg-background/85 pl-2 pr-2.5 text-foreground'><span className='text-highlight'><Mark size={12} /></span>In Bubble</Badge>;

function Caption({ name, color, line, tags = [] }: { name: string; color: string; line: string; tags?: string[] }) {
  return (
    <span className='flex min-w-0 flex-1 gap-2 px-0.5'>
      <span aria-hidden className='mt-[7px] size-2.5 flex-none rounded-[3px]' style={{ background: color }} />
      <span className='flex min-w-0 flex-1 flex-col'>
        <span className='flex min-w-0 items-center gap-1.5 text-base font-medium leading-6'><span title={name} className='truncate'>{name}</span>{infoOf(name).pinned && <PinMark />}</span>
        <span className='truncate text-sm leading-5 text-muted-foreground'>{line}</span>
        {tags.length > 0 && <span className='mt-1.5 flex h-6 flex-wrap gap-1 overflow-hidden'>{tags.map((g) => <Tag key={g}>{g}</Tag>)}</span>}
      </span>
    </span>
  );
}

function More({ name, colls, className = '' }: { name: string; colls: Colls; className?: string }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button variant='ghost' size='icon' className={`flex-none rounded-full text-muted-foreground hover:text-foreground aria-expanded:text-foreground ${className}`} aria-label={`More for ${name}`} title='More' />}><MoreIcon /></DropdownMenuTrigger>
      <DropdownMenuContent align='end' className='w-56'>{colls.menu(name)}</DropdownMenuContent>
    </DropdownMenu>
  );
}

// ---------------- the page ----------------
export function CollectionsPage({ lib, all, colls, onOpen }: { lib: Library; all: Item[]; colls: Colls; onOpen: (name: string) => void }) {
  const [q, setQ] = React.useState('');
  const [tag, setTag] = React.useState<string | null>(null);
  const known = [...new Set(lib.collections.flatMap((c) => infoOf(c).tags ?? []))].sort();
  const at = tag && known.includes(tag) ? tag : null;
  const s = q.trim().toLowerCase();
  const mains = lib.collections.filter((c) => !infoOf(c).parent);
  // Main ones only; looking for something finds the ones inside too.
  const shown = [...(s || at ? lib.collections : mains).filter((c) => [c, ...(infoOf(c).tags ?? [])].join(' ').toLowerCase().includes(s) && (!at || (infoOf(c).tags ?? []).includes(at))),
    ...(!at && UNSORTED.toLowerCase().includes(s) ? [UNSORTED] : [])];

  return (
    <>
      <div className='flex min-h-9 flex-wrap items-center gap-3'>
        <div data-fold='move' className='mr-auto flex min-w-0 items-baseline gap-3'>
          <h1 className='m-0 text-xl font-semibold tracking-tight'>Collections</h1>
          <span className='text-sm text-muted-foreground'>{mains.length} {mains.length === 1 ? 'collection' : 'collections'}</span>
        </div>
        <InputGroup className='h-9 w-[236px] max-w-full'>
          <InputGroupAddon><SearchIcon /></InputGroupAddon>
          <InputGroupInput value={q} aria-label='Filter collections by name or tag' onChange={(e) => setQ(e.target.value)} placeholder='Filter collections' onKeyDown={(e) => { if (e.key === 'Escape' && q) { e.stopPropagation(); setQ(''); } }} />
          {q && <InputGroupAddon align='inline-end'><InputGroupButton size='icon-xs' aria-label='Clear' title='Clear' onClick={() => setQ('')}><CloseIcon /></InputGroupButton></InputGroupAddon>}
        </InputGroup>
      </div>
      {known.length > 0 && (
        <div data-fold='move' role='group' aria-label='Show collections tagged' className='flex flex-wrap gap-1.5'>
          {known.map((g) => (
            <button key={g} type='button' aria-pressed={at === g} onClick={() => setTag(at === g ? null : g)}
              className='h-7 rounded-full border border-foreground/12 px-3 text-xs text-foreground/80 outline-none transition-colors hover:bg-foreground/8 focus-visible:ring-3 focus-visible:ring-ring/50 aria-pressed:border-transparent aria-pressed:bg-foreground aria-pressed:text-background'>{g}</button>
          ))}
        </div>
      )}

      <div className='grid grid-cols-[repeat(var(--pd-grid),minmax(0,1fr))] gap-x-4 gap-y-7'>
        {!s && !at && (
          <button type='button' data-grid-cell data-fold='card' onClick={() => colls.make()} className='pd-rise flex aspect-[4/3] w-full flex-col items-center justify-center gap-2.5 self-start rounded-2xl border border-dashed border-foreground/20 text-sm font-medium outline-none transition-colors hover:border-foreground/35 hover:bg-foreground/5 focus-visible:ring-3 focus-visible:ring-ring/50'>
            <span className='flex size-10 items-center justify-center rounded-full bg-foreground/10'><AddIcon className='size-4' /></span>New collection
          </button>
        )}
        <AnimatePresence mode='popLayout' initial={false}>
          {shown.map((c, k) => {
            const inside = all.filter((i) => memberOf(i, c));
            const own = c !== UNSORTED, kids = kidsOf(lib, c).length, { parent, tags, cover } = infoOf(c);
            const line = [own ? saves(inside.length) : inside.length ? `${saves(inside.length)}, not in any collection` : 'Everything is filed', kids && `${kids} inside`, parent && `in ${parent}`].filter(Boolean).join(' · ');
            return (
              <motion.div key={c} initial={{ opacity: 0, scale: 0.94 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.94, transition: { duration: 0.18 } }}
                className='pd-rise group flex min-w-0 flex-col gap-3' style={{ animationDelay: `${Math.min(k + 1, 12) * 10}ms` }}>
                <button type='button' data-grid-cell data-fold='card' onClick={() => onOpen(c)}
                  className='relative block aspect-[4/3] w-full overflow-hidden rounded-2xl border border-foreground/10 bg-card outline-none transition-[translate,box-shadow] duration-300 [transition-timing-function:var(--pd-ease)] hover:-translate-y-[3px] hover:shadow-[0_14px_30px_rgb(0_0_0/.45)] focus-visible:ring-3 focus-visible:ring-ring/50'>
                  <span className='sr-only'>Open {c}, {line}</span>
                  <span aria-hidden><Face src={coverSrc(cover, all, true)} pics={inside.filter(picture)} /></span>
                  {own && inPyxis(lib, c) && <PyxisBadge />}
                </button>
                <div data-fold='slot' className='flex items-start gap-1'>
                  <Caption name={c} color={collArt(c)} line={line} tags={tags} />
                  {own && <More name={c} colls={colls} className='-mr-1' />}
                </div>
              </motion.div>
            );
          })}
        </AnimatePresence>
      </div>
      {shown.length === 0 && <div data-fold='mid' className='py-16 text-center text-sm text-muted-foreground'>No collections match “{s || at}”.</div>}
    </>
  );
}

// ---------------- inside one ----------------
export function CollectionCover({ name, all }: { name: string; all: Item[] }) {
  const { cover } = infoOf(name);
  const own = cover?.[0] === 'k'; // a screenshot cut to a strip shows a few huge words, so only its colours are used
  const src = coverSrc(cover, all, !own);
  if (!src) return null;
  return <div aria-hidden className='relative h-[clamp(96px,17vh,180px)]'><div data-fold='wide' className='absolute inset-0 overflow-hidden rounded-2xl border border-foreground/10 bg-card'><Pic src={src} className={own ? 'scale-125 blur-3xl saturate-150' : ''} /></div></div>;
}

export function SubCollections({ name, lib, all, colls, onOpen }: { name: string; lib: Library; all: Item[]; colls: Colls; onOpen: (name: string) => void }) {
  const kids = kidsOf(lib, name);
  if (!kids.length) return null;
  return (
    <div role='group' aria-label='Sub-collections' className='grid grid-cols-[repeat(var(--pd-grid),minmax(0,1fr))] gap-x-4 gap-y-3'>
      {kids.map((c) => {
        const inside = all.filter((i) => i.collections.includes(c));
        return (
          <div key={c} data-fold='slot' className='group relative h-16 min-w-0'>
            <button type='button' onClick={() => onOpen(c)} className='flex size-full items-center gap-3 rounded-[18px] border border-foreground/10 bg-card pl-2 pr-12 text-left outline-none transition-colors hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50'>
              <span className='sr-only'>Open</span>
              <span aria-hidden className='relative h-12 w-[60px] flex-none overflow-hidden rounded-xl bg-muted'><Face small src={coverSrc(infoOf(c).cover, all)} pics={inside.filter(picture)} /></span>
              <span className='flex min-w-0 flex-col'><span className='flex min-w-0 items-center gap-1.5 text-sm font-medium'><span title={c} className='truncate'>{c}</span>{infoOf(c).pinned && <PinMark className='size-3!' />}</span><span className='truncate text-xs text-muted-foreground'>{saves(inside.length)}</span></span>
            </button>
            <More name={c} colls={colls} className='absolute right-2 top-1/2 -translate-y-1/2' />
          </div>
        );
      })}
      <button type='button' data-fold='slot' onClick={() => colls.make(name)} className='flex h-16 min-w-0 items-center justify-center gap-2 rounded-[18px] border border-dashed border-foreground/20 px-3 text-sm font-medium outline-none transition-colors hover:border-foreground/35 hover:bg-foreground/5 focus-visible:ring-3 focus-visible:ring-ring/50'>
        <AddIcon className='size-4 flex-none' /><span className='truncate'>New sub-collection</span>
      </button>
    </div>
  );
}

// Beside the title of an open collection.
export function CollectionTools({ name, lib, colls }: { name: string; lib: Library; colls: Colls }) {
  return (
    <>
      {!infoOf(name).parent && !kidsOf(lib, name).length && <Button variant='outline' size='lg' className='rounded-full max-[760px]:hidden' onClick={() => colls.make(name)}><AddIcon data-icon='inline-start' />New sub-collection</Button>}
      <DropdownMenu>
        <DropdownMenuTrigger render={<Button variant='outline' size='icon-lg' className='rounded-full' aria-label={`More for ${name}`} title='More' />}><MoreIcon /></DropdownMenuTrigger>
        <DropdownMenuContent align='end' className='w-56'>{colls.menu(name)}</DropdownMenuContent>
      </DropdownMenu>
    </>
  );
}
