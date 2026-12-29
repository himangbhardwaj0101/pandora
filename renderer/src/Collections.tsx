// Collections: the page that lists them, the strip at the top of an open one (its cover and the
// sub-collections inside it), and the window that makes or edits one.
import * as React from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { shown } from './secrets';
import { api, canHold, chainOf, collArt, collDot, errText, fileExt, homeOf, HUES, imgSrc, infoOf, isIn, labelOf, pathOf, thumbSrc, UNSORTED, type Item, type Library } from './api';
import { AddIcon, CheckIcon, PinIcon, UnpinIcon, CloseIcon, DeleteIcon, EditIcon, FolderIcon, FolderOpenIcon2, MoreIcon, SearchIcon, UploadIcon, ZipIcon } from './icons';
import { ColourPick } from './ColourPick';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { PinMark, pinCollection } from './pins';
import { useHelper } from './helper';
import { CollDot, CollTile } from './CollectionPicker';
import { Folder, useFan, type Paper } from './Folder';
import { projectsIn, TemplateFace, TemplatesDialog } from './Templates';
import { examplesFor, type Template } from './templateList';
import { glow } from './tint';
import { COVERS } from './covers';
import { Mark } from './Mark';
import { collCount, memberOf, type Toast } from './pieces';
import { RemovableTag, Tag, Tags } from './tag';
import { cleanTag, cleanTags, COLL_TAGS, tagList } from './tags';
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

const many = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`;
const isProject = (name: string) => !!infoOf(name).project;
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

// What stands in a collection's folder: the newest three saves in it or anywhere inside it, never a masked one. A save or
// an upload picked as its cover stands in front; one of Pandora's gradients only fills an empty place.
function papersOf(name: string, inside: Item[], all: Item[], cover = infoOf(name).cover): Paper[] {
  const src = coverSrc(cover, all), mine = cover?.[0] === 'k' ? all.find((i) => i.id === cover.slice(1) && picture(i)) : undefined;
  const front: Paper[] = mine ? [{ it: mine }] : src && cover![0] === 'u' ? [{ src }] : [];
  const rest = inside.filter((i) => !i.masked && i !== mine).slice(0, 3 - front.length).map((it) => ({ it }));
  const out = [...front, ...rest];
  return src && cover![0] === 'b' && out.length < 3 ? [...out, { src }] : out;
}
const SPOT = 'pd-fold-on relative block w-full overflow-hidden rounded-2xl border border-foreground/10 bg-card outline-none focus-visible:ring-3 focus-visible:ring-ring/50';

// A collection's face where it is small: its cover, else a few of its own pictures.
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
export type Colls = { make: (parent?: string) => void; templates: () => void; edit: (name: string) => void; remove: (name: string) => void; menu: (name: string) => React.ReactNode; dialogs: React.ReactNode };

// Everything that can be done to a collection, shared by the sidebar, the page and an open collection.
export function useCollections({ lib, all, showToast, onRenamed, onDeleted, onAdded }: {
  lib: Library; all: Item[]; showToast: (t: Toast) => void; onRenamed: (from: string, to: string) => void; onDeleted: (name: string) => void; /** a project was made */ onAdded?: (name: string) => void;
}): Colls {
  const [ask, setAsk] = React.useState<Ask | null>(null);
  const [shown, setShown] = React.useState<Ask | null>(null); // stays while the window closes
  const open = (a: Ask) => { setShown(a); setAsk(a); };
  const close = () => setAsk(null);

  const move = async (name: string, to: string | null) => {
    const was = infoOf(name).parent ?? null;
    try {
      await api.setCollectionInfo(name, { parent: to });
      showToast({ kind: 'ok', text: to ? `Moved “${labelOf(name)}” into ${labelOf(to)}` : `“${labelOf(name)}” is a main collection now`, action: 'Undo', act: () => { api.setCollectionInfo(name, { parent: was }); } });
    } catch (e) { showToast({ kind: 'bad', text: `Couldn't move ${labelOf(name)}`, sub: errText(e) }); }
  };
  const exportAs = async (c: string, as: 'folder' | 'zip') => {
    try {
      const r = await api.exportCollection(c, as);
      if (r.count) showToast({ kind: 'ok', text: `Exported ${r.count} ${r.count === 1 ? 'file' : 'files'} from ${labelOf(c)}`, sub: as === 'zip' ? 'As one .zip file' : 'As a folder', icon: 'download', action: 'Show', act: () => r.path && api.revealPath(r.path), ms: 6000 });
    } catch (e) { showToast({ kind: 'bad', text: `Couldn't export ${labelOf(c)}`, sub: errText(e) }); }
  };
  const doDelete = async (c: string) => {
    const label = labelOf(c);
    if (isProject(c)) {
      close(); onDeleted(c);
      const { moved, undo } = await api.deleteTree(c);
      showToast({ kind: 'info', text: `Deleted “${label}”`, sub: moved ? `${moved === 1 ? '1 save' : `${moved} saves`} moved to Unsorted` : 'No saves were deleted', action: 'Undo', act: () => { if (undo) void api.restoreTree(undo); }, ms: 6000 });
      return;
    }
    const ids = all.filter((i) => i.collections.includes(c)).map((i) => i.id);
    const shownInPyxis = inPyxis(lib, c);
    close();
    onDeleted(c);
    const { moved, undo } = await api.deleteCollection(c);
    showToast({ kind: 'info', text: `Deleted “${label}”`, sub: moved ? `${moved === 1 ? '1 save' : `${moved} saves`} moved to Unsorted` : ids.length ? 'Its saves are still in your other collections' : 'It was empty', action: 'Undo',
      act: () => { api.restoreCollection(c, ids, undo?.index ?? lib.collections.length, shownInPyxis, undo); }, ms: 6000 });
  };

  const [tpl, setTpl] = React.useState<'all' | Template | null>(null), projects = projectsIn(lib);
  const bubble = useHelper() === 'pyxis'; // its list of collections matters only then
  const menu = (name: string) => {
    const { parent } = infoOf(name);
    const kids = kidsOf(lib, name).length, top = isProject(name), what = top ? 'project' : 'collection';
    const images = all.some((i) => memberOf(i, name) && i.image);
    // One that holds others only fits straight in a project.
    const mains = top ? [] : lib.collections.filter((c) => c !== parent && !isIn(c, name) && (kids ? isProject(c) : canHold(c)));
    return (
      <>
        <DropdownMenuItem onClick={() => pinCollection(name, !infoOf(name).pinned, showToast)}>{infoOf(name).pinned ? <UnpinIcon /> : <PinIcon />}{infoOf(name).pinned ? 'Unpin' : 'Pin to the top'}</DropdownMenuItem>
        <DropdownMenuItem onClick={() => open({ mode: 'edit', name })}><EditIcon />Edit {what}</DropdownMenuItem>
        {canHold(name) && <DropdownMenuItem onClick={() => open({ mode: 'new', parent: name })}><AddIcon />{top ? 'New collection in it' : 'New sub-collection'}</DropdownMenuItem>}
        {!top && (mains.length > 0 || parent) && (
          <DropdownMenuSub>
            <DropdownMenuSubTrigger><FolderIcon />Move to</DropdownMenuSubTrigger>
            <DropdownMenuSubContent className='pd-thin max-h-80 w-64 overflow-y-auto'>
              {parent && <><DropdownMenuItem onClick={() => move(name, null)}><FolderIcon />Main collections</DropdownMenuItem>{mains.length > 0 && <DropdownMenuSeparator />}</>}
              {mains.map((c) => <DropdownMenuItem key={c} onClick={() => move(name, c)}><span className='flex w-4 justify-center'><CollDot name={c} /></span><span title={pathOf(c)} className='truncate'>{homeOf(c) && <span className='text-muted-foreground'>{homeOf(c)} - </span>}{labelOf(c)}</span></DropdownMenuItem>)}
            </DropdownMenuSubContent>
          </DropdownMenuSub>
        )}
        {bubble && <DropdownMenuItem onClick={() => api.setCollectionInWidget(name, !inPyxis(lib, name))}><Mark size={16} />{inPyxis(lib, name) ? 'Remove from Bubble' : 'Show in Bubble'}</DropdownMenuItem>}
        <DropdownMenuItem disabled={!images} onClick={() => exportAs(name, 'folder')}><FolderOpenIcon2 />Export as folder…</DropdownMenuItem>
        <DropdownMenuItem disabled={!images} onClick={() => exportAs(name, 'zip')}><ZipIcon />Export as .zip…</DropdownMenuItem>
        <DropdownMenuItem variant='destructive' onClick={() => open({ mode: 'delete', name })}><DeleteIcon />Delete {what}…</DropdownMenuItem>
      </>
    );
  };

  return {
    make: (parent) => open({ mode: 'new', parent }), templates: () => setTpl('all'), edit: (name) => open({ mode: 'edit', name }), remove: (name) => open({ mode: 'delete', name }), menu,
    dialogs: (
      <>
        <TemplatesDialog open={tpl} onOpen={setTpl} names={projects.names} added={projects.from} onAdd={async (spec) => {
          const { name, made } = await api.addProject(spec); onAdded?.(name);
          showToast({ kind: 'ok', text: `Added “${labelOf(name)}”`, sub: `${many(made.length - 1, 'collection')} inside`, action: 'Undo', act: () => { onDeleted(name); void api.deleteTree(name); }, ms: 7000 });
        }} />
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
  const [n, only, kids, pyxis, src, pics, label, top, up, all3] = React.useMemo(() => {
    const top = isProject(name), parent = infoOf(name).parent, inside = all.filter((i) => (top ? memberOf(i, name) : i.collections.includes(name)));
    return [inside.length, inside.filter((i) => i.collections.every((c) => (top ? isIn(c, name) : c === name))).length, kidsOf(lib, name).map(labelOf), inPyxis(lib, name), coverSrc(infoOf(name).cover, all), inside.filter(picture), labelOf(name), top, parent && labelOf(parent), lib.collections.filter((c) => c !== name && isIn(c, name)).length] as const;
  }, [name]); // eslint-disable-line react-hooks/exhaustive-deps
  const Line = ({ icon, children }: { icon?: React.ReactNode; children: React.ReactNode }) => <div className='flex gap-2.5'>{icon ?? <CheckIcon className='mt-0.5 size-4 flex-none text-success' />}<span>{children}</span></div>;
  return (
    <>
      <DialogHeader className='flex-row items-center gap-3 pr-0'>
        <span aria-hidden className='relative size-12 flex-none overflow-hidden rounded-2xl border border-foreground/10 bg-muted'><Face small src={src} pics={pics} /></span>
        <div className='flex min-w-0 flex-col gap-1.5'>
          <DialogTitle className='text-xl font-semibold [overflow-wrap:anywhere]'>Delete “{label}”?</DialogTitle>
          <DialogDescription>{n === 0 ? (top ? 'Empty project' : 'Empty collection') : `${saves(n)} inside`}</DialogDescription>
        </div>
      </DialogHeader>
      <div className='flex flex-col gap-2.5 rounded-2xl bg-muted/60 px-4 py-3.5 text-sm leading-5'>
        <Line>{n === 0 ? 'Nothing to move: it has no saves.' : only ? `${saves(only)} that ${only === 1 ? 'is' : 'are'} only here ${only === 1 ? 'moves' : 'move'} to Unsorted.` : 'Its saves are all in other collections too, so nothing moves.'}</Line>
        <Line>No images are deleted.</Line>
        {top ? all3 > 0 && <Line>{all3 === 1 ? 'The collection' : `The ${all3} collections`} inside it {all3 === 1 ? 'goes' : 'go'} too. You can undo it right after.</Line>
          : kids.length > 0 && <Line>{kids.length === 1 ? <>“{kids[0]}” {up ? `moves up to ${up}` : 'becomes a main collection'}.</> : `Its ${kids.length} sub-collections ${up ? `move up to ${up}` : 'become main collections'}.`}</Line>}
        {pyxis && bubble && <Line icon={<span className='mt-0.5 flex-none text-highlight'><Mark size={16} /></span>}>It’s removed from Bubble’s list.</Line>}
      </div>
      <DialogFooter>
        <Button variant='outline' size='lg' onClick={onNo}>Cancel</Button>
        <Button size='lg' className='bg-destructive text-background hover:bg-destructive/85' onClick={onYes}>Delete {top ? 'project' : 'collection'}</Button>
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
  const top = !!now.project, inProject = !!parent && isProject(chainOf(parent)[0]), sub = !!parent && !isProject(parent); // a collection straight in a project isn't a sub-collection
  const noun = top ? 'project' : sub ? 'sub-collection' : 'collection', up = parent ? labelOf(parent) : '';
  const [name, setName] = React.useState(edit ? labelOf(edit) : '');
  const [err, setErr] = React.useState('');
  // A new one starts with a cover no other collection has yet.
  const [cover, setCover] = React.useState<string | null>(() => {
    if (edit) return now.cover ?? null;
    if (inProject) return null; // its folder fills with its saves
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

  const [repaint, setRepaint] = React.useState(false); // in a project the colour is worked out until one is picked
  const paint = (h: string) => { setColor(h); setRepaint(true); };
  const own = edit ? all.filter((i) => memberOf(i, edit)) : [];
  const [picks] = React.useState(() => { const p = all.filter(picture); return [...p.filter((i) => edit && memberOf(i, edit)), ...p.filter((i) => !edit || !memberOf(i, edit))].slice(0, 23); });
  const src = cover === 'file' ? file?.url ?? null : coverSrc(cover, all, true);
  const upSrc = file?.url ?? (cover?.[0] === 'u' ? coverSrc(cover, all) : null);
  const hints = tagList(all, lib.collections).list.filter((g) => !tags.includes(g) && g.includes(cleanTag(tag))).slice(0, 8);
  const addTag = (raw: string) => {
    setTags((t) => cleanTags([...t, ...raw.split(',')], COLL_TAGS)); setTag('');
  };
  const takeFile = async (f: File | undefined) => {
    if (!f) return;
    if (!f.type.startsWith('image/')) { setErr(''); showToast({ kind: 'bad', text: 'A cover has to be a picture' }); return; }
    setFile({ url: URL.createObjectURL(f), bytes: new Uint8Array(await f.arrayBuffer()), ext: fileExt(f.type) }); setCover('file');
  };

  const submit = async () => {
    const n = name.trim(); if (!n || busy) return;
    // The same name is fine in another place, never twice in one.
    if (lib.collections.some((c) => c !== edit && (infoOf(c).parent || '') === (parent || '') && labelOf(c).toLowerCase() === n.toLowerCase())) { setErr(up ? `There is already a “${n}” in ${up}.` : `You already have a collection called “${n}”.`); return; }
    setBusy(true);
    try {
      const all8 = cleanTags([...tags, tag], COLL_TAGS);
      const kept = cover === 'file' && file ? await api.addCover(file.bytes, file.ext) : cover;
      let key = edit ?? '';
      if (edit) {
        if (n !== labelOf(edit)) { key = await api.renameCollection(edit, n); onRenamed(edit, key); }
        if (pyxis !== inPyxis(lib, edit)) await api.setCollectionInWidget(key, pyxis);
      } else key = await api.addCollection(n, pyxis, parent);
      await api.setCollectionInfo(key, { tags: all8, cover: kept, ...(parent && !inProject ? {} : (inProject ? repaint : color !== collArt(key) || infoOf(edit ?? key).color) ? { color } : {}) });
      onClose();
      showToast({ kind: 'ok', text: edit ? `Saved “${n}”` : up ? `Made “${n}” in ${up}` : `Made “${n}”`, ms: 2600 });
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
        <DialogTitle className='text-xl font-semibold [overflow-wrap:anywhere]'>{edit ? `Edit ${noun}` : up ? `New ${noun} in ${up}` : 'New collection'}</DialogTitle>
        <DialogDescription>{top ? 'A project holds collections, and they hold your saves.' : up ? `It sits inside ${up}${inProject ? '' : ' and takes its colour'}.` : 'Collections group your saves. A save can sit in several.'}</DialogDescription>
      </DialogHeader>
      <div className='grid gap-7 sm:grid-cols-[232px_minmax(0,1fr)]'>
        <div aria-hidden className='hidden flex-col gap-3 self-start sm:flex'>
          <span className='relative block aspect-[4/3] w-full overflow-hidden rounded-2xl border border-foreground/10 bg-card'>
            <Folder color={parent && !inProject ? collArt(parent) : color} papers={cover === 'file' ? [...(src ? [{ src }] : []), ...papersOf('', own, all, undefined).slice(0, 2)] : papersOf('', own, all, cover ?? '')} />
            {pyxis && <PyxisBadge />}
          </span>
          <Caption name={name.trim() || `Your ${noun}`} dot={parent && !inProject ? glow(collArt(parent)) : glow(color, inProject ? collArt(chainOf(parent!)[0]) : undefined)} line={`${saves(own.length)}${up ? ` · in ${up}` : ''}`} tags={tags} />
        </div>
        <div className='flex min-w-0 flex-col gap-5'>
          <div className='flex flex-col gap-2'>
            <label htmlFor='c-name' className={label}>Name</label>
            <Input id='c-name' autoFocus value={name} maxLength={40} onChange={(e) => { setName(e.target.value); setErr(''); }} onKeyDown={(e) => { if (e.key === 'Enter') submit(); }} placeholder={sub ? 'Hero sections' : 'Dashboards I love'} aria-invalid={!!err} className='h-10' />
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
              <div role='radiogroup' aria-labelledby='c-cover' className={`pd-thin -m-1 grid auto-rows-max ${from === 'k' ? 'max-h-[160px]' : ''} grid-cols-[repeat(auto-fill,minmax(64px,1fr))] gap-2 overflow-y-auto p-1`}>
                {from === 'b' ? COVERS.map(([t, s], i) => <Choice key={t} id={`b${i + 1}`} title={t}><Pic src={s} /></Choice>)
                  : picks.map((i) => <Choice key={i.id} id={`k${i.id}`} title={shown(i, i.title) || 'Screenshot'}><Pic src={thumbSrc(i)!} /></Choice>)}
                {from === 'k' && picks.length === 0 ? <span className='col-span-full py-10 text-center text-sm text-muted-foreground'>No pictures to pick from yet</span>
                  : <Choice id={null} title='No cover: its own pictures show instead'><span className='text-xs text-muted-foreground'>None</span></Choice>}
              </div>
            )}
          </div>

          <div className='flex flex-col gap-2'>
            <label htmlFor='c-tag' className={label}>Labels</label>
            <div className='flex min-h-10 flex-wrap items-center gap-1.5 rounded-[20px] border border-input bg-input/30 px-1.5 py-1.5 transition-shadow focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/50'>
              <Tags>
                {tags.map((g) => <RemovableTag key={g} gap={6} label={`Remove label ${g}`} onRemove={() => setTags(tags.filter((x) => x !== g))}><span className='pd-tag-text'>{g}</span></RemovableTag>)}
              </Tags>
              <input id='c-tag' value={tag} maxLength={24} disabled={tags.length >= 8} onChange={(e) => (e.target.value.includes(',') ? addTag(e.target.value) : setTag(e.target.value))} placeholder={tags.length >= 8 ? 'That’s all eight' : tags.length ? 'Add another' : 'Type one and press Enter'}
                onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); if (tag.trim()) addTag(tag); else submit(); } else if (e.key === 'Backspace' && !tag && tags.length) setTags(tags.slice(0, -1)); }}
                className='h-6.5 min-w-32 flex-1 bg-transparent px-2 text-sm outline-none placeholder:text-muted-foreground' />
            </div>
            {hints.length > 0 && tags.length < 8 && (
              <div role='group' aria-label='Labels you already use' className='flex flex-wrap gap-1.5'>
                {hints.map((g) => <button key={g} type='button' onClick={() => addTag(g)} className='flex h-6 items-center gap-1 rounded-full border border-foreground/12 pl-2 pr-2.5 text-xs text-muted-foreground outline-none transition-colors hover:bg-foreground/8 hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50'><AddIcon className='size-3' />{g}</button>)}
              </div>
            )}
          </div>

          {(!parent || inProject) && (
            <div className='flex flex-col gap-2'>
              <span id='c-colour' className={label}>Colour</span>
              <div role='radiogroup' aria-labelledby='c-colour' className='-ml-1 flex flex-wrap gap-1.5'>
                {HUES.map(([t, h]) => (
                  <button key={h} type='button' role='radio' aria-checked={color === h} aria-label={t} title={t} onClick={() => paint(h)} className='flex size-8 items-center justify-center rounded-full outline-none ring-foreground/70 focus-visible:ring-3 focus-visible:ring-ring/50 aria-checked:ring-2 aria-checked:ring-inset'>
                    <span className='size-5 rounded-full' style={{ background: glow(h) }} />
                  </button>
                ))}
                <Popover>
                  <PopoverTrigger render={<button type='button' aria-label={mine ? `Your own colour, ${color}` : 'Any other colour'} title='Any other colour' data-on={mine ? '' : undefined} className='flex size-8 items-center justify-center rounded-full outline-none ring-foreground/70 focus-visible:ring-3 focus-visible:ring-ring/50 data-on:ring-2 data-on:ring-inset'><span className={`size-5 rounded-full ${mine ? '' : 'pd-cp-any'}`} style={mine ? { background: glow(color) } : undefined} /></button>} />
                  <PopoverContent align='end' className='w-[272px]' aria-label='Any other colour'><ColourPick value={color} onValue={paint} ready={HUES} fromScreen={api.mneme?.pick} /></PopoverContent>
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

function Caption({ name, dot, line, tags = [], pinned = false }: { name: string; /** its gradient */ dot: string; line: string; tags?: string[]; pinned?: boolean }) {
  return (
    <span className='flex min-w-0 flex-1 gap-2 px-0.5'>
      <span aria-hidden className='mt-1.5 size-3 flex-none rounded-full' style={{ background: dot }} />
      <span className='flex min-w-0 flex-1 flex-col'>
        <span className='flex min-w-0 items-center gap-1.5 text-base font-medium leading-6'><span title={name} className='truncate'>{name}</span>{pinned && <PinMark />}</span>
        <span className='truncate text-sm leading-5 text-muted-foreground'>{line}</span>
        {tags.length > 0 && <span className='mt-1.5 flex h-6 flex-wrap gap-1 overflow-hidden'>{tags.map((g) => <Tag key={g}>{g}</Tag>)}</span>}
      </span>
    </span>
  );
}

function More({ name, colls, className = '' }: { name: string; colls: Colls; className?: string }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button variant='ghost' size='icon' className={`flex-none rounded-full text-muted-foreground hover:text-foreground aria-expanded:text-foreground ${className}`} aria-label={`More for ${labelOf(name)}`} title='More' />}><MoreIcon /></DropdownMenuTrigger>
      <DropdownMenuContent align='end' className='w-56'>{colls.menu(name)}</DropdownMenuContent>
    </DropdownMenu>
  );
}

// One collection or project as a folder, with its name under it.
function CollCard({ name, lib, all, colls, onOpen, away = false }: { name: string; lib: Library; all: Item[]; colls: Colls; onOpen: (name: string) => void; /** shown outside of what it sits in, so say where that is */ away?: boolean }) {
  const inside = all.filter((i) => memberOf(i, name)), own = name !== UNSORTED, top = isProject(name), kids = kidsOf(lib, name).length;
  const line = !own ? (inside.length ? `${saves(inside.length)}, not in any collection` : 'Everything is filed')
    : [top && kids ? many(kids, 'collection') : null, !top || !kids || inside.length ? saves(inside.length) : null, !top && kids ? `${kids} inside` : null, away && homeOf(name) ? `in ${homeOf(name)}` : null].filter(Boolean).join(' · ');
  const fan = useFan(() => onOpen(name));
  return (
    <>
      <button type='button' data-grid-cell data-fold='card' {...fan} className={SPOT}>
        <span className='sr-only'>Open {labelOf(name)}, {line}</span>
        <Folder color={collArt(name)} papers={papersOf(name, inside, all)} />
        {own && !top && !infoOf(name).parent && inPyxis(lib, name) && <PyxisBadge />}
      </button>
      <div data-fold='slot' className='flex items-start gap-1'>
        <Caption name={labelOf(name)} dot={collDot(name)} line={line} tags={infoOf(name).tags} pinned={!!infoOf(name).pinned} />
        {own && <More name={name} colls={colls} className='-mr-1' />}
      </div>
    </>
  );
}

// ---------------- the page ----------------
export function CollectionsPage({ lib, all, colls, onOpen }: { lib: Library; all: Item[]; colls: Colls; onOpen: (name: string) => void }) {
  const [q, setQ] = React.useState('');
  const [tag, setTag] = React.useState<string | null>(null);
  const known = [...new Set(lib.collections.flatMap((c) => infoOf(c).tags ?? []))].sort();
  const at = tag && known.includes(tag) ? tag : null;
  const s = q.trim().toLowerCase();
  const mains = lib.collections.filter((c) => !infoOf(c).parent), projects = mains.filter(isProject).length, loose = mains.length - projects;
  // Main ones only, projects first; looking for something finds the ones inside too.
  const shown = [...(s || at ? lib.collections : [...mains.filter(isProject), ...mains.filter((c) => !isProject(c))]).filter((c) => [labelOf(c), ...(infoOf(c).tags ?? [])].join(' ').toLowerCase().includes(s) && (!at || (infoOf(c).tags ?? []).includes(at))),
    ...(!at && UNSORTED.toLowerCase().includes(s) ? [UNSORTED] : [])];

  return (
    <>
      <div className='flex min-h-9 flex-wrap items-center gap-3'>
        <div data-fold='move' className='mr-auto flex min-w-0 items-baseline gap-3'>
          <h1 className='m-0 text-xl font-semibold tracking-tight'>Collections</h1>
          <span className='text-sm text-muted-foreground'>{[projects && many(projects, 'project'), (loose || !projects) && many(loose, 'collection')].filter(Boolean).join(' · ')}</span>
        </div>
        <InputGroup className='h-9 w-[236px] max-w-full'>
          <InputGroupAddon><SearchIcon /></InputGroupAddon>
          <InputGroupInput value={q} aria-label='Filter collections by name or label' onChange={(e) => setQ(e.target.value)} placeholder='Filter collections' onKeyDown={(e) => { if (e.key === 'Escape' && q) { e.stopPropagation(); setQ(''); } }} />
          {q && <InputGroupAddon align='inline-end'><InputGroupButton size='icon-xs' aria-label='Clear' title='Clear' onClick={() => setQ('')}><CloseIcon /></InputGroupButton></InputGroupAddon>}
        </InputGroup>
      </div>
      {known.length > 0 && (
        <div data-fold='move' role='group' aria-label='Show collections labelled' className='flex flex-wrap gap-1.5'>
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
        {!s && !at && (
          <button type='button' data-grid-cell data-fold='card' onClick={colls.templates} className={`${SPOT} pd-rise flex aspect-[4/3] flex-col items-center justify-end self-start pb-4 text-sm font-medium transition-colors hover:bg-accent`}>
            <span aria-hidden className='absolute inset-x-[4%] top-0'><TemplateFace /></span><span className='relative truncate px-3'>Start from a template</span>
          </button>
        )}
        <AnimatePresence mode='popLayout' initial={false}>
          {shown.map((c, k) => {
            return (
              <motion.div key={c} initial={{ opacity: 0, scale: 0.94 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.94, transition: { duration: 0.18 } }}
                className='pd-rise group flex min-w-0 flex-col gap-3' style={{ animationDelay: `${Math.min(k + 1, 12) * 10}ms` }}>
                <CollCard name={c} lib={lib} all={all} colls={colls} onOpen={onOpen} away={!!s || !!at} />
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
  const kids = kidsOf(lib, name), top = isProject(name);
  if (!kids.length && !top) return null;
  // In a project its collections are what it's about, so they are folders; sub-collections are one row above the saves.
  if (top) return (
    <div role='group' aria-label='Collections in it' className='grid grid-cols-[repeat(var(--pd-grid),minmax(0,1fr))] gap-x-4 gap-y-7'>
      {kids.map((c) => <div key={c} className='group flex min-w-0 flex-col gap-3'><CollCard name={c} lib={lib} all={all} colls={colls} onOpen={onOpen} /></div>)}
      <button type='button' data-grid-cell data-fold='card' onClick={() => colls.make(name)} className='flex aspect-[4/3] w-full flex-col items-center justify-center gap-2.5 self-start rounded-2xl border border-dashed border-foreground/20 text-sm font-medium outline-none transition-colors hover:border-foreground/35 hover:bg-foreground/5 focus-visible:ring-3 focus-visible:ring-ring/50'>
        <span className='flex size-10 items-center justify-center rounded-full bg-foreground/10'><AddIcon className='size-4' /></span>New collection
      </button>
    </div>
  );
  return (
    <div role='group' aria-label='Sub-collections' className='grid grid-cols-[repeat(var(--pd-grid),minmax(0,1fr))] gap-x-4 gap-y-3'>
      {kids.map((c) => (
        <div key={c} data-fold='slot' className='group relative h-16 min-w-0'>
          <button type='button' onClick={() => onOpen(c)} className='flex size-full items-center gap-3 rounded-[18px] border border-foreground/10 bg-card pl-3.5 pr-12 text-left outline-none transition-colors hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50'>
            <span className='sr-only'>Open</span>
            <CollTile name={c} />
            <span className='flex min-w-0 flex-col'><span className='flex min-w-0 items-center gap-1.5 text-sm font-medium'><span title={labelOf(c)} className='truncate'>{labelOf(c)}</span>{infoOf(c).pinned && <PinMark className='size-3!' />}</span><span className='truncate text-xs text-muted-foreground'>{saves(collCount(all, c))}</span></span>
          </button>
          <More name={c} colls={colls} className='absolute right-2 top-1/2 -translate-y-1/2' />
        </div>
      ))}
      <button type='button' data-fold='slot' onClick={() => colls.make(name)} className='flex h-16 min-w-0 items-center justify-center gap-2 rounded-[18px] border border-dashed border-foreground/20 px-3 text-sm font-medium outline-none transition-colors hover:border-foreground/35 hover:bg-foreground/5 focus-visible:ring-3 focus-visible:ring-ring/50'>
        <AddIcon className='size-4 flex-none' /><span className='truncate'>New sub-collection</span>
      </button>
    </div>
  );
}

/** What people keep in one that came from a template, as a line for while it is empty. */
export function examplesIn(name: string) {
  const eg = examplesFor(infoOf(chainOf(name)[0]).project, labelOf(name));
  return chainOf(name).length === 2 && eg.length ? `For example: ${eg.map((e) => (/^[A-Z]{2}/.test(e) ? e : e[0].toLowerCase() + e.slice(1))).join(', or ')}.` : '';
}

// Beside the title of an open collection.
export function CollectionTools({ name, lib, colls }: { name: string; lib: Library; colls: Colls }) {
  return (
    <>
      {canHold(name) && !isProject(name) && !kidsOf(lib, name).length && <Button variant='outline' size='lg' className='rounded-full max-[760px]:hidden' onClick={() => colls.make(name)}><AddIcon data-icon='inline-start' />New sub-collection</Button>}
      <DropdownMenu>
        <DropdownMenuTrigger render={<Button variant='outline' size='icon-lg' className='rounded-full' aria-label={`More for ${labelOf(name)}`} title='More' />}><MoreIcon /></DropdownMenuTrigger>
        <DropdownMenuContent align='end' className='w-56'>{colls.menu(name)}</DropdownMenuContent>
      </DropdownMenu>
    </>
  );
}
