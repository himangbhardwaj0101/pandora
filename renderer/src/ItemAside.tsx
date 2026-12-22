// The Details panel at the right of a save's page and a note's page. It can be
// hidden; a narrow window opens it over the page instead of beside it.
import * as React from 'react';
import { api, errText, relTime, shortDate, sourceOf, type Item, type Library } from './api';
import { AddIcon, CheckIcon, CopyIcon, EditIcon, HideIcon, LinkIcon, MoreIcon, PadlockIcon, SendIcon, ShowIcon } from './icons';
import { CollectionPicker, CollDot } from './CollectionPicker';
import { Mark } from './Mark';
import { Orb, Shimmer } from './kit';
import { copyText, isLight, Thumb, TypePill, type Toast } from './pieces';
import { askUnmask } from './screens';
import { describe, shown } from './secrets';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput } from '@/components/ui/input-group';
import { Skeleton } from '@/components/ui/skeleton';

const KEY = 'pd-details';
/** Whether Details is showing: remembered beside a wide page, closed at first over a narrow one. */
export function useDetails() {
  const ref = React.useRef<HTMLDivElement>(null);
  const [narrow, setNarrow] = React.useState(() => innerWidth < 1100);
  const [wide, setWide] = React.useState(() => { try { return localStorage.getItem(KEY) !== 'closed'; } catch { return true; } });
  const [over, setOver] = React.useState(false);
  React.useLayoutEffect(() => {
    const el = ref.current; if (!el) return;
    const fit = () => setNarrow(el.clientWidth < 800);
    const ro = new ResizeObserver(fit); ro.observe(el); fit();
    return () => ro.disconnect();
  }, []);
  const open = narrow ? over : wide;
  const setOpen = (v: boolean) => { if (narrow) { setOver(v); return; } setWide(v); try { localStorage.setItem(KEY, v ? 'open' : 'closed'); } catch { /* ignore */ } };
  return { ref, narrow, open, setOpen };
}

export function setMasked(it: Item, v: boolean, showToast: (t: Toast) => void) {
  if (!v) { askUnmask([it.id]); return; }
  api.updateItem(it.id, { masked: true });
  showToast({ kind: 'ok', icon: 'lock', text: 'Masked', sub: 'It stays hidden until you choose Show', ms: 2400 });
}

export function ItemAside({ it, lib, all, narrow, reveal = false, onReveal, words, contains, pickRef, showToast, onOpen }: {
  it: Item; lib: Library; all: Item[]; narrow: boolean; reveal?: boolean; onReveal?: () => void;
  /** a note's text as it is being written, and what it holds in words */
  words?: string; contains?: string;
  /** L opens the collection picker from the page */
  pickRef?: React.RefObject<(() => void) | null>;
  showToast: (t: Toast) => void; onOpen?: (id: string) => void;
}) {
  const masked = !!it.masked && !reveal;
  const mask = (v: boolean) => setMasked(it, v, showToast);
  const [editing, setEditing] = React.useState(false);
  const [titleDraft, setTitleDraft] = React.useState(it.title);
  const [pop, setPop] = React.useState(false);
  const chipsRef = React.useRef<HTMLDivElement>(null);
  if (pickRef) pickRef.current = () => { chipsRef.current?.scrollIntoView({ block: 'center' }); requestAnimationFrame(() => setPop(true)); };
  const [note, setNote] = React.useState('');
  const [src, setSrc] = React.useState(it.url || '');
  const [copied, setCopied] = React.useState<string | null>(null);
  const copiedTimer = React.useRef<number | undefined>(undefined);
  const listEnd = React.useRef<HTMLDivElement>(null);
  const flash = (key: string) => { setCopied(key); window.clearTimeout(copiedTimer.current); copiedTimer.current = window.setTimeout(() => setCopied(null), 1400); };
  const saveTitle = async () => { const v = titleDraft.trim(); if (!v) return; await api.updateItem(it.id, { title: v }); setEditing(false); showToast({ kind: 'ok', text: 'Title updated', ms: 2200 }); };
  const link = it.url || '';
  const copyLink = () => { if (!link) return; copyText(link); showToast({ kind: 'ok', text: 'Link copied', ms: 2200 }); };
  const post = async () => { const t = note.trim(); if (!t) return; await api.addComment(it.id, t); setNote(''); setTimeout(() => listEnd.current?.scrollIntoView({ block: 'nearest' }), 50); };

  // Similar saves compare pictures (colour, collection, tone): notes and links with no picture have nothing to compare, so they are never listed.
  const similar = all.filter((v) => v.id !== it.id && v.kind !== 'note' && !!(v.image || v.thumb)).map((v) => ({
    v, s: (v.color && v.color === it.color ? 3 : 0) + (v.collections.some((c) => it.collections.includes(c)) ? 3 : 0) + (v.tone === it.tone ? 1 : 0) + (sourceOf(v) === sourceOf(it) ? 1 : 0),
  })).filter((x) => x.s > 0).sort((a, b) => b.s - a.s).slice(0, 6).map((x) => x.v);

  const createAndAdd = async (name: string) => { try { const n = await api.addCollection(name, true); await api.setInCollection(it.id, n, true); } catch (e) { showToast({ kind: 'bad', text: errText(e) }); } };
  const shape = !it.width || !it.height ? '—' : Math.abs(it.width / it.height - 1) < 0.08 ? 'Square' : it.width > it.height ? `Landscape · ${it.width} × ${it.height}` : `Portrait · ${it.width} × ${it.height}`;

  return (
    <aside aria-label='Details' className={`w-80 max-w-full flex-none border-l border-divider ${narrow ? 'absolute inset-y-0 right-0 z-[6] bg-[var(--pd-page)] shadow-2xl' : 'relative'}`}>
      <div className='pd-section-in pd-thin absolute inset-0 flex flex-col gap-6 overflow-y-auto px-5 pt-4'>
        <div className='flex min-h-9 flex-none items-center gap-2'>
          <span className='text-sm font-medium text-muted-foreground'>Details</span><span className='flex-1' /><TypePill it={it} />
        </div>

        {it.kind === 'note' ? null : editing ? (
          <div className='flex flex-col gap-2'>
            <label htmlFor='rename' className='text-xs text-muted-foreground'>Title</label>
            <Input id='rename' autoFocus value={titleDraft} maxLength={200} onChange={(e) => setTitleDraft(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') saveTitle(); if (e.key === 'Escape') { e.stopPropagation(); setEditing(false); setTitleDraft(it.title); } }}
              className='h-11 text-base font-semibold' />
            <div className='flex items-center gap-1.5'>
              <span className='flex-1 text-xs text-muted-foreground'>Enter saves · Esc cancels</span>
              <Button variant='ghost' onClick={() => { setEditing(false); setTitleDraft(it.title); }}>Cancel</Button>
              <Button disabled={!titleDraft.trim()} onClick={saveTitle}>Save</Button>
            </div>
          </div>
        ) : (
          <div className='flex items-start gap-1.5'>
            <h2 className='pd-clamp3 m-0 min-w-0 flex-1 break-words text-xl font-semibold leading-7 tracking-tight'>{shown(it, it.title, reveal) || 'Untitled'}</h2>
            <Button variant='ghost' size='icon' className='-mt-0.5 rounded-full text-muted-foreground' onClick={() => { setTitleDraft(it.title); setEditing(true); }} aria-label='Rename' title='Rename'><EditIcon /></Button>
          </div>
        )}

        {(!!it.sensitive?.length || it.masked) && (
          <div role='note' className='flex flex-col gap-3 rounded-2xl border border-foreground/10 bg-muted/50 p-3.5'>
            <div className='flex items-start gap-2.5'>
              <span className='flex size-7 flex-none items-center justify-center rounded-full bg-background text-highlight'><PadlockIcon className='size-3.5' /></span>
              <div className='flex min-w-0 flex-col gap-0.5'>
                <span className='text-sm font-semibold'>{it.masked ? 'Masked' : it.masked === false ? 'Kept visible' : 'This looks private'}</span>
                <span className='text-xs leading-4 text-muted-foreground'>{it.sensitive?.length ? `Looks like ${describe(it.sensitive)}.` : 'You masked this save.'} {it.masked ? (it.kind === 'note' ? 'Each secret stays hidden until you choose Show.' : reveal ? 'Shown for now; it hides again when you move on.' : 'Hidden until you choose Show.') : it.masked === false ? '' : 'Mask it so it stays hidden until you choose Show?'}</span>
              </div>
            </div>
            <div className='flex flex-wrap gap-2'>
              {it.masked ? <>
                {it.kind !== 'note' && <Button variant='secondary' size='sm' className='rounded-full' onClick={onReveal}>{reveal ? <><HideIcon data-icon='inline-start' />Hide</> : <><ShowIcon data-icon='inline-start' />Show</>}</Button>}
                <Button variant={it.kind === 'note' ? 'secondary' : 'ghost'} size='sm' className='rounded-full' onClick={() => mask(false)}>Stop masking</Button>
              </> : it.masked === false ? (
                <Button variant='secondary' size='sm' className='rounded-full' onClick={() => mask(true)}><PadlockIcon data-icon='inline-start' />Mask it</Button>
              ) : <>
                <Button size='sm' className='rounded-full' onClick={() => mask(true)}><PadlockIcon data-icon='inline-start' />Mask it</Button>
                <Button variant='ghost' size='sm' className='rounded-full' onClick={() => api.updateItem(it.id, { masked: false })}>Keep visible</Button>
              </>}
            </div>
          </div>
        )}

        {it.kind !== 'note' && (
        <div className='flex flex-col gap-2'>
          <div className='text-xs text-muted-foreground'>Source</div>
          {it.kind === 'link' ? (
            <InputGroup className='h-10'>
              <InputGroupAddon><LinkIcon className='size-3.5 text-highlight' /></InputGroupAddon>
              <span title={shown(it, link, reveal)} className='min-w-0 flex-1 truncate px-1.5 text-sm'>{shown(it, link, reveal).replace(/^https?:\/\/(www\.)?/, '')}</span>
              <InputGroupAddon align='inline-end'><InputGroupButton size='icon-xs' aria-label='Copy link' onClick={copyLink}><CopyIcon /></InputGroupButton></InputGroupAddon>
            </InputGroup>
          ) : (
            <InputGroup className='h-10 border-dashed border-input'>
              <InputGroupAddon><LinkIcon className='size-3.5' /></InputGroupAddon>
              <InputGroupInput value={src} onChange={(e) => setSrc(e.target.value)} onBlur={() => { if (src.trim() !== (it.url || '')) api.updateItem(it.id, { url: src.trim() }); }}
                onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }}
                aria-label='Where this screenshot is from' placeholder='Add where it’s from' />
              {src.trim() && <InputGroupAddon align='inline-end'><InputGroupButton size='icon-xs' aria-label='Copy link' onClick={() => { copyText(src.trim()); flash('src'); }}>{copied === 'src' ? <CheckIcon /> : <CopyIcon />}</InputGroupButton></InputGroupAddon>}
            </InputGroup>
          )}
        </div>
        )}

        {it.palette.length > 0 && (
          <div className='flex flex-col gap-2.5'>
            <div className='flex items-center'><span className='flex-1 text-xs text-muted-foreground'>Colours</span><span className='text-xs text-muted-foreground'>click to copy</span></div>
            <div className='pd-fit-grid [--pd-col:52px] [--pd-cols:5] [--pd-gap:0.25rem]'>
              {it.palette.map((hex) => (
                <button key={hex} type='button' onClick={() => { copyText(hex); flash(hex); }} title={`Copy ${hex}`} aria-label={`Copy ${hex}`} className='flex flex-col items-center gap-1.5 rounded-xl outline-none focus-visible:ring-3 focus-visible:ring-ring/50'>
                  <span className={`flex size-9 items-center justify-center rounded-full ${copied === hex ? 'ring-2 ring-foreground ring-offset-2 ring-offset-background' : 'ring-1 ring-foreground/15'}`} style={{ background: hex }}>
                    {copied === hex && <CheckIcon className='size-4' style={{ color: isLight(hex) ? '#0F0F0F' : '#FFFFFF' }} />}
                  </span>
                  <span className={`font-mono text-[11px] ${copied === hex ? 'font-semibold text-foreground' : 'text-muted-foreground'}`}>{copied === hex ? 'Copied' : hex}</span>
                </button>
              ))}
            </div>
          </div>
        )}

        {it.image && (
          <div className='flex flex-col gap-2.5'>
            <div className='flex items-center gap-1.5'>
              <span className='text-highlight'><Mark size={12} /></span><span className='flex-1 text-xs text-muted-foreground'>Text in image</span>
              {!!it.text && !masked && <Button variant='ghost' size='xs' className='-mr-2 text-highlight' onClick={() => { copyText(it.text || ''); showToast({ kind: 'ok', text: 'Text copied', ms: 2000 }); }}>Copy all</Button>}
            </div>
            {it.text === null && !!it.image ? (
              <div className='flex flex-col gap-1.5'><span className='flex items-center gap-1.5 text-xs text-muted-foreground'><Orb state='searching' size={20} className='-my-1' /><Shimmer>Reading the text…</Shimmer></span><div className='flex gap-1.5'><Skeleton className='h-6 w-20 rounded-full' /><Skeleton className='h-6 w-28 rounded-full' /><Skeleton className='h-6 w-14 rounded-full' /></div></div>
            ) : it.text ? (
              <div className='flex flex-wrap gap-1.5'>
                {shown(it, it.text, reveal).split('\n').slice(0, 14).map((line, k) => (
                  <button key={k} type='button' title={`Copy “${line}”`} aria-label={`Copy ${line}`} onClick={() => { copyText(line); flash(`t${k}`); }}
                    className='group/kw flex h-6 max-w-full items-center gap-1.5 rounded-full bg-secondary px-4 text-xs text-secondary-foreground/85 outline-none transition-colors hover:bg-muted hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50'>
                    <span className='truncate'>{line}</span>
                    {copied === `t${k}`
                      ? <CheckIcon className='size-3 flex-none text-success' />
                      : <CopyIcon className='-mr-0.5 size-3 flex-none opacity-0 transition-opacity group-hover/kw:opacity-100 group-focus-visible/kw:opacity-100' />}
                  </button>
                ))}
              </div>
            ) : <span className='text-xs text-muted-foreground'>No text found</span>}
          </div>
        )}

          <div className='flex flex-col gap-2'>
            <span className='text-xs text-muted-foreground'>Collections</span>
            <div ref={chipsRef} className='flex flex-wrap items-center gap-1.5'>
              {it.collections.map((name) => (
                <button key={name} type='button' title={name} onClick={() => setPop(true)}
                  className='flex h-7 min-w-0 max-w-full items-center gap-2 rounded-full bg-secondary pl-3.5 pr-[18px] text-sm outline-none transition-colors hover:bg-[color-mix(in_oklch,var(--secondary),var(--foreground)_5%)] focus-visible:ring-3 focus-visible:ring-ring/50'>
                  <CollDot name={name} /><span className='min-w-0 truncate'>{name}</span>
                </button>
              ))}
              <CollectionPicker open={pop} onOpenChange={setPop} applied={it.collections} collections={lib.collections}
                count={(c) => all.filter((v) => v.collections.includes(c)).length}
                onToggle={(c, on) => api.setInCollection(it.id, c, on)} onCreate={createAndAdd}
                trigger={it.collections.length
                  ? <Button variant='secondary' size='icon-sm' className='size-7 rounded-full text-muted-foreground' aria-label='Change collections' title='Change collections (L)'><MoreIcon /></Button>
                  : <Button variant='outline' size='sm' className='rounded-full border-dashed text-muted-foreground' title='Add to a collection (L)'><AddIcon data-icon='inline-start' />Add to collection</Button>} />
            </div>
          </div>

        <div className='flex flex-col gap-4 rounded-2xl bg-muted/50 p-4'>
          <div className='grid grid-cols-2 gap-3'>
            <div className='flex flex-col gap-1'><span className='text-xs text-muted-foreground'>Saved on</span><span className='text-sm font-medium'>{shortDate(it.createdAt)}</span></div>
            {it.kind === 'note'
              ? <div className='flex flex-col gap-1'><span className='text-xs text-muted-foreground'>Length</span><span className='text-sm font-medium'>{(() => { const w = (words ?? it.text ?? '').trim().split(/\s+/).filter(Boolean).length; return `${w} ${w === 1 ? 'word' : 'words'}`; })()}</span></div>
              : <div className='flex flex-col gap-1'><span className='text-xs text-muted-foreground'>Background</span><span className='text-sm font-medium'>{it.tone ? (it.tone === 'dark' ? 'Dark' : 'Light') : '—'}</span></div>}
          </div>
          {it.kind !== 'note' && <div className='flex flex-col gap-1'><span className='text-xs text-muted-foreground'>Shape</span><span className='text-sm font-medium'>{shape}</span></div>}
          {contains && <div className='flex flex-col gap-1'><span className='text-xs text-muted-foreground'>Contains</span><span className='text-sm font-medium'>{contains}</span></div>}
        </div>

        {it.kind !== 'note' && similar.length > 0 && (
          <div className='flex flex-col gap-3'>
            <div className='flex items-center gap-1.5'><span className='text-highlight'><Mark size={12} /></span><span className='flex-1 font-heading text-sm font-semibold'>Similar saves</span><span className='text-xs text-muted-foreground'>by colour &amp; collection</span></div>
            <div className='grid grid-cols-3 gap-2'>
              {similar.map((v) => (
                <button key={v.id} type='button' onClick={() => onOpen?.(v.id)} title={v.title} aria-label={`Open ${v.title}`} className='aspect-square overflow-hidden rounded-xl bg-muted outline-none focus-visible:ring-3 focus-visible:ring-ring/50'><Thumb it={v} /></button>
              ))}
            </div>
          </div>
        )}

        {(it.kind !== 'note' || it.comments.length > 0) && (
        <div className='flex flex-col gap-3'>
          <div className='flex items-center gap-2'><span className='font-heading text-sm font-semibold'>Notes</span><Badge variant='secondary'>{it.comments.length}</Badge></div>
          {it.comments.length ? (
            <div className='flex flex-col gap-2.5'>
              {it.comments.map((c, k) => (
                <div key={k} className='flex gap-2.5'>
                  <span aria-hidden className='flex size-7 flex-none items-center justify-center rounded-full bg-primary text-xs font-semibold text-primary-foreground'>Y</span>
                  <div className='flex min-w-0 flex-1 flex-col gap-1 rounded-[6px_16px_16px_16px] bg-muted px-3 py-2.5'>
                    <div className='flex items-baseline gap-1.5'><span className='text-sm font-semibold'>You</span><span className='text-xs text-muted-foreground'>{relTime(c.at)}</span></div>
                    <p className='m-0 whitespace-pre-wrap break-words text-sm leading-5 text-foreground/85'>{shown(it, c.text, reveal)}</p>
                  </div>
                </div>
              ))}
              <div ref={listEnd} />
            </div>
          ) : (
            <div className='flex flex-col items-center gap-1 px-2 py-4 text-center'>
              <span className='text-sm font-semibold'>No notes yet</span>
              <span className='text-xs text-muted-foreground'>Leave yourself a note about why you saved this.</span>
            </div>
          )}
        </div>
        )}

        {it.kind !== 'note' && (
        <div className='sticky bottom-0 z-[1] -mx-5 mt-auto border-t border-divider bg-[var(--pd-page)] px-5 py-4'>
          <label htmlFor='note-input' className='sr-only'>Add a note</label>
          <InputGroup className='h-11 rounded-full'>
            <InputGroupInput id='note-input' value={note} onChange={(e) => setNote(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') post(); }} placeholder='Add a note…' className='pl-3.5' />
            <InputGroupAddon align='inline-end'>
              <InputGroupButton size='icon-sm' variant={note.trim() ? 'default' : 'ghost'} className='rounded-full' onClick={post} aria-label='Add note'><SendIcon /></InputGroupButton>
            </InputGroupAddon>
          </InputGroup>
        </div>
        )}
      </div>
    </aside>
  );
}
