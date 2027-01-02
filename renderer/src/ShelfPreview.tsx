// A closer look at one clip, under the open Shelf. Every kind has its own: a picture as large as fits, a
// colour in four ways of writing it, a list to tick, code in its colours, private lines behind Show, a note that mixes
// these, and several clips kept together. It grows out of the clip and goes back into it (Lift).
import { SaveLine } from './NoteSaves';
import * as React from 'react';
import { api, collArt, sourceOf, UNSORTED, type Item, type Library } from './api';
import { Act, NamePill } from './NamePill';
import { PinButton } from './PinButton';
import { ArrowUpRightIcon, CheckIcon, ChevronDownIcon, CloseIcon, CopyIcon, EditIcon, ExternalIcon, PadlockIcon, ShowIcon, StackIcon, TakeOffIcon } from './icons';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { CollDot, CollectionPicker, CollFace, collTip } from './CollectionPicker';
import type { Toast } from './pieces';
import { SourceMark } from './SourceMark';
import { ASK_FRAME, MaskAsk, useCommentAsk } from './MaskAsk';
import { SoundWide, VideoPlayer } from './MediaPieces';
import { Marked, Painted, SecretRow, Points, TickBox, Words } from './NoteCard';
import { NotePicture } from './NoteParts';
import { bare, blockText, colourRows, hideOf, plainWords, copyText, cssOf, inkOn, isFull, noteOf, openSave, openSaveWith, parseColour, secretRows, toText, type Block } from './notes';
import { QuickComment } from './QuickComment';
import { askRevealWith } from './screens';
import { describe, shown } from './secrets';
import { detailOf, KIND_ICON, KIND_TINT, pageName, siteName, tintOf } from './ShelfFace';
import { Lift } from './shelfShape';
import { ago, coloursIn, Face, hostOf, KIND_LABEL, kindOf, nameOf, Pic, type Card } from './ShelfClip';

export const PREVIEW_W = 616, GAP = 12;
/** A note being written takes what the window has. */
const SAY = 48; // the comment line
export const previewHeight = (c: Card | null, writing = false) => (!writing && c && !c.set ? SAY : 0) + (writing ? 372 : c && !c.set && c.its[0].media !== 'sound' && (c.its[0].image || c.its[0].media || long(c.its[0])) ? 348 : c && !c.set && c.its[0].media === 'sound' ? 304 : 264);
const NotePage = React.lazy(() => import('./NotePage').then((m) => ({ default: m.NotePage }))); // only fetched when someone writes, so a resting Shelf stays small
const long = (it: Item) => it.kind === 'note' && (noteOf(it).sum.has.includes('image') || (it.text || '').split('\n').length > 5 || (it.text || '').length > 420);
const pill = 'pd-shelf-ctl';
const SEEN = 30000; // Show hides again by itself after this

type Way = { label: string; go: () => void };
type Props = {
  card: Card | null; note: boolean; // note: writing, a new one without a card
  open: boolean; top: number; lib: Library; tick: (ids: string[], c: string, on: boolean) => void; fav: boolean;
  source: () => Element | null; ready: () => boolean; onGone: () => void; onClose: () => void; onMenu: (open: boolean) => void;
  copyText: (text: string, done?: string) => void; copyPicture: (it: Item) => void; copyAll: (c: Card) => void;
  /** a window of the system is open in front (choosing a file), so losing focus doesn't shut the Shelf */ onAway: (on: boolean) => void;
  onStar: () => void; onDrop: () => void; onEdit: (on: boolean) => void;
  onMade: (id: string) => void; onWritten: (id: string | null) => void; onFull: (id: string | null) => void; all: Item[]; count: (collection: string) => number;
};

export function ShelfPreview(p: Props) {
  const { card, open, top } = p, it = card && !card.set ? card.its[0] : null, k = card ? kindOf(card) : null;
  const box = React.useRef<HTMLElement>(null), hero = React.useRef<HTMLDivElement>(null), body = React.useRef<HTMLDivElement>(null);
  const [seenId, setSeenId] = React.useState(''), seen = !!card && seenId === card.id, setSeen = (on: boolean) => setSeenId(on && card ? card.id : '');
  const [ask, setAsk] = React.useState<null | (() => void)>(null);
  const [ci, setCi] = React.useState(0), [menu, setMenu] = React.useState(''), [hint, setHint] = React.useState<Toast | null>(null);
  const now = React.useRef(p); now.current = p;
  const [asking, askedIt] = useCommentAsk(p.note ? null : it);
  const veiled = !!it?.masked && !seen;
  const cols = it && k === 'colour' && !p.note ? coloursIn(it) : [], pic = (!!it?.image || !!it?.media) && !p.note;
  // On a short screen (a small laptop, or 200%) it would be squashed under the Shelf, so there it comes up over the clips.
  const want = previewHeight(card, p.note), under = innerHeight - top - GAP - 56, H = under >= Math.min(want, 300) ? Math.min(want, under) : Math.min(want, 340, innerHeight - 24), tall = React.useRef(H); tall.current = H;
  React.useEffect(() => { setCi(0); setAsk(null); }, [card?.id]);

  // Shown for half a minute at most, and never still shown in the next clip.
  React.useEffect(() => { if (!seen) return; const t = window.setTimeout(() => setSeen(false), SEEN); return () => window.clearTimeout(t); }, [seen]);
  React.useEffect(() => { askRevealWith((go) => setAsk(() => go)); return () => askRevealWith(null); }, []);
  React.useEffect(() => { openSaveWith((id) => api.openGallery(id)); return () => openSaveWith(null); }, []);

  // A new note is ready to write in as soon as it can be seen.
  React.useEffect(() => {
    if (!p.note || !open) return;
    const t = window.setInterval(() => { const f = box.current?.querySelector<HTMLElement>('.pd-note [data-first], .pd-note [data-item]'); f?.focus({ preventScroll: true }); if (f && document.activeElement === f) window.clearInterval(t); }, 30);
    return () => window.clearInterval(t);
  }, [p.note, open]);
  React.useEffect(() => { if (!hint) return; const t = window.setTimeout(() => setHint(null), hint.ms || 3000); return () => window.clearTimeout(t); }, [hint]);

  const lift = React.useRef<Lift | null>(null);
  React.useLayoutEffect(() => {
    const paint = (t: number, closing: boolean) => {
      const el = box.current, from = now.current.source()?.getBoundingClientRect();
      if (!el) return;
      if (t <= 0.001) { el.style.visibility = 'hidden'; return; }
      const W = Math.min(PREVIEW_W, innerWidth - 24), X = (innerWidth - W) / 2, h1 = tall.current, Y = Math.min(now.current.top + GAP, innerHeight - 12 - h1);
      const a = from && from.width ? from : new DOMRect(X + 40, Y - 20, W - 80, h1 - 40), m = (x: number, y: number) => x + (y - x) * t;
      const w = m(a.width, W), h = m(a.height, h1), s = el.style;
      s.visibility = 'visible'; s.opacity = String(Math.max(0, Math.min(1, closing && !now.current.ready() ? (t - 0.4) * 2.4 : t * 9)));
      s.transform = `translate(${m(a.x, X)}px, ${m(a.y, Y)}px)`; s.width = `${w}px`; s.height = `${h}px`; s.borderRadius = `${m(16, 28)}px`;
      body.current!.style.opacity = String(Math.max(0, Math.min(1, (t - 0.5) / 0.4)));
      const g = hero.current;
      if (g) { // the picture or colour itself: from all of the clip to its place in the preview
        const [hx, hy, hw, hh] = JSON.parse(g.dataset.to!) as number[], q = g.style;
        q.left = `${m(0, hx)}px`; q.top = `${m(0, hy)}px`; q.width = `${m(a.width, hw)}px`; q.height = `${m(a.height, hh)}px`; q.borderRadius = `${m(16, 18)}px`;
      }
    };
    lift.current = new Lift(paint, () => now.current.ready(), () => now.current.onGone());
    paint(0, false);
    return () => lift.current?.stop();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  React.useLayoutEffect(() => { lift.current?.to(open); }, [open]);
  React.useLayoutEffect(() => { lift.current?.repaint(); });

  const setM = (id: string) => (on: boolean) => { setMenu(on ? id : ''); p.onMenu(on); };
  const ways: Way[] = [];
  const say = (label: string, value: string) => ways.push({ label, go: () => p.copyText(value) });
  const rows = cols.length ? colourRows(parseColour(cols[Math.min(ci, cols.length - 1)])!) : [];
  if (card?.set) ways.push({ label: 'Copy everything', go: () => p.copyAll(card) });
  else if (it) {
    if (it.media) ways.push({ label: `Copy ${it.media}`, go: () => p.copyPicture(it) });
    else if (k === 'picture') { ways.push({ label: 'Copy picture', go: () => p.copyPicture(it) }); if (it.text) say('Copy the text in it', it.text); }
    else if (k === 'link') { say('Copy link', it.url || ''); say('Copy as Markdown', `[${it.title}](${it.url})`); if (it.image) ways.push({ label: 'Copy its picture', go: () => p.copyPicture(it) }); }
    else if (k === 'colour') { rows.forEach(([n, v]) => say(`Copy ${n}`, v)); if (cols.length > 1) say('Copy all of them', cols.join('\n')); }
    else {
      const all = copyText(it.text || ''), list = noteOf(it).blocks.flatMap((b) => (b.kind === 'list' ? b.items : []));
      if (!all) ways.push({ label: 'Copy picture', go: () => p.copyPicture(it) });
      else say(k === 'code' ? 'Copy code' : k === 'list' ? 'Copy list' : 'Copy all of it', all);
      if (list.some((i) => i.done) && list.some((i) => !i.done)) say('Copy what is left', list.filter((i) => !i.done).map((i) => `- ${bare(i.t)}`).join('\n'));
      if (all && (k === 'text' || k === 'mixed')) { say('Copy as UPPERCASE', all.toUpperCase()); say('Copy as lowercase', all.toLowerCase()); }
    }
  }
  const [copied, setCopied] = React.useState(false);
  React.useEffect(() => { if (!copied) return; const t = window.setTimeout(() => setCopied(false), 1400); return () => window.clearTimeout(t); }, [copied]);
  const W = Math.min(PREVIEW_W, innerWidth - 24), inner = W - 24;

  // Where the picture or the colour ends up. A picture keeps its own shape.
  const line = it ? SAY : 0, notes = it?.comments || [], area = pic ? [12, 60, k === 'link' ? Math.round(inner * 0.46) : inner, H - 60 - 52 - line] : [12, 60, inner, H - 60 - 60 - 52 - line];
  const ratio = it?.width && it?.height && !veiled && !it.media ? it.width / it.height : area[2] / area[3];
  const pw = Math.min(area[2], area[3] * ratio), ph = pw / ratio;
  const to = pic ? [area[0] + (k === 'link' ? 0 : (area[2] - pw) / 2), area[1] + (area[3] - ph) / 2, pw, ph] : area;
  const own = it?.collections[0] || UNSORTED, KindIcon = KIND_ICON[k || 'text'];

  return (
    <section ref={box} role='dialog' aria-label={card ? `Preview of ${nameOf(card)}` : 'New note'} inert={!open} className='pd-peek text-sm text-foreground' style={{ visibility: 'hidden', ...(card ? { '--tint': tintOf(card), '--of': KIND_TINT[k!] } : {}) } as React.CSSProperties}>
      <div ref={body} className='absolute left-0 top-0 flex flex-col gap-3 p-3' style={{ width: W, height: H }}>
        {p.note && <React.Suspense fallback={null}>
          <NotePage key={it?.id || 'new'} it={it} from='Shelf' into={null} lib={p.lib} all={p.all} onBack={p.onClose} onDelete={() => {}} onCreated={p.onMade} showToast={setHint} small={{ onDone: p.onWritten, onFull: p.onFull, onMenu: p.onMenu, onAway: p.onAway }} />
          {hint && <div role='status' className='pd-pop-in absolute bottom-6 left-1/2 z-[8] flex h-9 max-w-[90%] -translate-x-1/2 items-center gap-2 rounded-full border border-foreground/10 bg-popover pl-4 pr-1.5 text-[13px] shadow-lg'><span className='truncate pr-2'>{hint.text}</span>{hint.action && <Button variant='secondary' size='sm' className='h-7 rounded-full' onClick={() => { hint.act?.(); setHint(null); }}>{hint.action}</Button>}</div>}
        </React.Suspense>}
        {!p.note && <>
        <header className='flex h-9 flex-none items-center gap-2 pl-1'>
          <span className='flex min-w-0 flex-1 items-center gap-2'>{k && card && <><KindIcon className='size-4 flex-none text-[var(--kind)]' /><b className='flex-none font-semibold'>{k === 'text' ? 'Note' : KIND_LABEL[k]}</b><span className='truncate text-[13px] tabular-nums text-muted-foreground'>{k === 'sound' && !veiled ? '' : detailOf(card)}</span></>}</span>
          {it && <CollectionPicker bare open={menu === 'coll'} onOpenChange={setM('coll')} align='end' applied={it.collections.filter((c) => c !== UNSORTED)} collections={p.lib.collections} count={p.count}
            onToggle={(c, on) => { p.tick([it.id], c, on); }} onCreate={async (name, up) => { await api.setInCollection(it.id, await api.addCollection(name, true, up), true); }}
            trigger={<Button variant='ghost' className={`${pill} max-w-52`} {...(own === UNSORTED ? { title: 'Add collection' } : collTip(it.collections))}><CollFace names={it.collections} none={<><CollDot name={UNSORTED} /><span className='truncate'>{UNSORTED}</span></>} /><ChevronDownIcon data-icon='inline-end' /></Button>} />}
          {card && <NamePill label='What to do with it'>
            {it?.kind === 'note' && <Act icon={<EditIcon />} word='Edit' aria-label='Edit' title='Change what it says' onClick={() => p.onEdit(true)} />}
            <PinButton words star on={p.fav} label='Pin it' offLabel='Unpin it' title={p.fav ? 'Unpin' : 'Pin it: it stays for good'} onChange={p.onStar} />
            {it && <Act icon={<ArrowUpRightIcon />} word='Pandora' aria-label='Show in Pandora' title='Show it in Pandora' onClick={() => api.openGallery(it.id)} />}
            <Act icon={<TakeOffIcon />} word='Remove' aria-label='Remove from Shelf' title='Take it off the Shelf. It stays in Pandora.' onClick={p.onDrop} />
            <Act main icon={<CopyIcon />} word='Copy' done={copied ? 'Copied' : ''} aria-label='Copy' title={ways[0]?.label} onClick={() => { ways[0]?.go(); setCopied(true); }} />
            {ways.length > 1 && <DropdownMenu open={menu === 'copy'} onOpenChange={setM('copy')}>
              <DropdownMenuTrigger render={<button type='button' className='pd-act-more' aria-label='More ways to copy' title='More ways to copy' />}><ChevronDownIcon /></DropdownMenuTrigger>
              <DropdownMenuContent align='end' className='w-52'>{ways.map((w) => <DropdownMenuItem key={w.label} onClick={() => { w.go(); setCopied(true); }}>{w.label}</DropdownMenuItem>)}</DropdownMenuContent>
            </DropdownMenu>}
          </NamePill>}
          <Button variant='ghost' size='icon' className={pill} aria-label='Close the preview' title='Close (Esc)' onClick={p.onClose}><CloseIcon /></Button>
        </header>

        <div className='relative min-h-0 flex-1'>
          {cols.length > 0 && <div className='absolute inset-x-0 bottom-0 grid grid-cols-[1fr_1.15fr_1.25fr_1.6fr] gap-2'>
            {rows.map(([n, v]) => <button key={n} type='button' title={`Copy ${n}`} onClick={() => p.copyText(v)} className={`${pill} flex h-12 min-w-0 flex-col justify-center rounded-[14px] px-3 text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50`}><span className='text-xs leading-4 text-muted-foreground'>{n}</span><span className='truncate text-[13px] leading-[18px]'>{v}</span></button>)}
          </div>}
          {it && k === 'link' && <div className='absolute inset-y-0 right-0 flex flex-col justify-center gap-3' style={{ left: pic ? to[2] + 20 : 104 }}>
            <span className='flex flex-col gap-1'><b className='line-clamp-3 font-heading text-base font-semibold leading-6 [overflow-wrap:anywhere]'>{seen || !it.masked ? pageName({ ...it, masked: false }) : pageName(it)}</b><span className='line-clamp-2 text-muted-foreground [overflow-wrap:anywhere]'>{shown(it, it.url, seen).replace(/^https?:\/\/(www\.)?/, '')}</span></span>
            <span><Button variant='ghost' className={pill} onClick={() => api.openExternal(it.url!)}>Open {pic ? 'in browser' : hostOf(it.url)}<ExternalIcon data-icon='inline-end' /></Button></span>
          </div>}
          {it && k === 'link' && !pic && <span className='absolute left-1 top-1/2 -translate-y-1/2'>{sourceOf(it) !== 'Web' ? <SourceMark source={sourceOf(it)} size={80} className='rounded-[22px]!' /> : <span className='pd-site size-20! rounded-[22px]! text-[34px]!'>{siteName(it)[0]}</span>}</span>}
          {it && it.kind === 'note' && k !== 'colour' && <div tabIndex={0} role='group' aria-label='The whole text' className='pd-thin size-full overflow-y-auto rounded-[18px] bg-card p-4 outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring'><Blocks it={it} pick={p.copyText} /></div>}
          {card?.set && <div tabIndex={0} role='group' aria-label='Everything in it' className='pd-thin outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring grid size-full auto-rows-[120px] grid-cols-4 gap-2 overflow-y-auto'>
            {card.its.map((x) => <button key={x.id} type='button' title='Copy only this one' onClick={() => p.copyAll({ id: x.id, at: card.at, its: [x], set: false })} className='relative overflow-hidden rounded-[14px] bg-card outline-none focus-visible:ring-3 focus-visible:ring-inset focus-visible:ring-ring'><span className='absolute inset-x-0 bottom-7 top-0'><Face card={{ id: x.id, at: card.at, its: [x], set: false }} /></span><span className='absolute inset-x-2.5 bottom-1.5 truncate text-left text-xs leading-4'>{nameOf({ id: x.id, at: card.at, its: [x], set: false })}</span></button>)}
          </div>}
        </div>

        {it && <div className='flex h-9 flex-none items-center gap-2'>
          {notes.length > 0 && <button type='button' title='See every comment in Pandora' onClick={() => api.openGallery(it.id)} className={`${pill} flex h-9 min-w-0 max-w-[45%] items-center gap-2 rounded-full px-3.5 text-[13px] outline-none focus-visible:ring-3 focus-visible:ring-ring/50`}>
            <span className='truncate'>{veiled ? 'Comments' : notes[notes.length - 1].text}</span>{(veiled || notes.length > 1) && <span className='flex-none tabular-nums text-muted-foreground'>{veiled ? notes.length : `+${notes.length - 1}`}</span>}</button>}
          <QuickComment key={it.id} its={[it]} />
        </div>}

        {card && <footer className='flex h-8 flex-none items-center gap-2 pl-1 text-[13px] text-muted-foreground'>
          {card.set ? <StackIcon className='size-4' /> : it && it.kind !== 'note' ? <SourceMark source={sourceOf(it)} size={16} className='rounded-[5px]!' /> : null}
          <span className='min-w-0 flex-1 truncate'>{card.set ? '' : it!.kind === 'note' ? ((k === 'text' || k === 'mixed') && !it!.masked ? `${plainWords(it!.text || '').length} characters, ` : '') : `${sourceOf(it!)}, `}{it && (it.kind !== 'note' || ((k === 'text' || k === 'mixed') && !it.masked)) ? ago(card.at).toLowerCase() : ago(card.at)}{(k === 'picture' || (it?.media && (k !== 'sound' || veiled))) && it && it.title !== sourceOf(it) ? `. ${shown(it, it.title, seen)}` : ''}</span>
          {it && it.masked && it.kind !== 'note' && <Button variant='ghost' size='sm' className={pill} onClick={() => (seen ? setSeen(false) : setAsk(() => () => setSeen(true)))}>{seen ? 'Hide' : <><ShowIcon data-icon='inline-start' />Show</>}</Button>}
          {it && !it.masked && !!it.sensitive?.length && <Button variant='ghost' size='sm' className={pill} title={`Looks like ${describe(it.sensitive)}`} onClick={() => api.updateItem(it.id, { masked: true })}><PadlockIcon data-icon='inline-start' />Mask it</Button>}
        </footer>}
        </>}
      </div>

      {asking && it && <div className='absolute bottom-3 right-3 z-[9]'><div className={ASK_FRAME}><MaskAsk key={asking[0].id} it={it} ask={asking} onGone={askedIt} /></div></div>}
      {(pic || cols.length > 0) && it && <div ref={hero} data-to={JSON.stringify(to)} className={`absolute overflow-hidden ${k === 'sound' && !veiled ? '' : 'bg-card'} ${cols.length ? 'flex' : ''}`}>
        {it.media && !veiled && !card?.set ? (open ? it.media === 'video' ? <VideoPlayer key={it.id} it={it} small /> : <SoundWide key={it.id} it={it} reveal={seen} /> : <Face card={card!} />)
          : pic ? <><Pic it={it} full reveal={seen} />{veiled && <span className='absolute inset-0 flex items-center justify-center'><span className='flex h-8 items-center gap-1.5 rounded-full bg-black/80 pl-3 pr-4 font-medium text-white'><PadlockIcon className='size-3.5' />Masked</span></span>}</>
          : cols.map((c, n) => { const v = parseColour(c)!, on = n === ci && cols.length > 1; return <button key={n} type='button' tabIndex={cols.length > 1 ? 0 : -1} aria-label={c} aria-pressed={on} title={c} onClick={() => setCi(n)} className='flex min-w-0 flex-1 items-end p-3 text-left font-mono text-xs outline-none focus-visible:ring-3 focus-visible:ring-inset focus-visible:ring-ring' style={{ background: cssOf(v), color: inkOn(v) }}>{on ? <CheckIcon className='size-4' /> : cols.length > 1 && cols.length < 6 ? <span className='truncate'>{c}</span> : null}</button>; })}
      </div>}

      {ask && <div role='alertdialog' aria-label='Show this?' className='pd-fade-in absolute inset-0 z-10 flex flex-col items-center justify-center gap-4 bg-background/95 px-8 text-center'>
        <span className='flex flex-col gap-1'><b className='font-heading text-lg font-semibold'>Show this?</b><span className='text-muted-foreground'>Anyone who can see your screen will see it. It hides again after 30 seconds.</span></span>
        <span className='flex gap-2'><Button variant='secondary' autoFocus onClick={() => setAsk(null)}>Keep hidden</Button><Button onClick={() => { const go = ask; setAsk(null); go(); }}>Show</Button></span>
      </div>}
    </section>
  );
}

/** A note's pieces, each in its own way. Private lines are dots with their own Show and Copy. */
function Blocks({ it, pick }: { it: Item; pick: (t: string) => void }) {
  const { blocks } = noteOf(it), full = blocks.filter(isFull), lone = full.length === 1;
  const tick = (b: Block, n: number) => { if (b.kind === 'list') api.updateItem(it.id, { text: toText(blocks.map((x) => (x === b ? { ...b, items: b.items.map((i, j) => (j === n ? { ...i, done: !i.done } : i)) } : x))) }); };
  return (
    <div className='flex flex-col gap-3.5 leading-5'>
      {full.map((b, n) => (b.kind === 'text' ? <p key={n} className={`m-0 whitespace-pre-wrap [overflow-wrap:anywhere] ${lone && bare(b.text).length < 60 ? 'font-heading text-2xl font-semibold leading-8' : lone && bare(b.text).length < 260 ? 'text-base leading-[26px]' : ''}`}><Words text={b.text} live /></p>
        : b.kind === 'head' ? <b key={n} className={`-mb-1.5 font-heading font-semibold leading-6 [overflow-wrap:anywhere] ${b.size === 'large' ? 'text-[20px]' : b.size === 'small' ? 'text-[15px]' : 'text-[17px]'}`}><Marked text={b.text} /></b>
        : b.kind === 'image' ? <span key={n} className='block max-w-full' style={{ width: `min(100%, ${b.w || 480}px, ${Math.round((280 * (b.w || 4)) / (b.h || 3))}px)`, aspectRatio: `${b.w || 4} / ${b.h || 3}` }}><NotePicture pic={b} veiled={it.masked} className='size-full rounded-[14px]' /></span>
        : b.kind === 'list' ? <ul key={n} className='m-0 flex list-none flex-col p-0'>{b.items.map((i, j) => <li key={j} style={i.in ? { marginLeft: i.in * 24 } : undefined}><button type='button' role='checkbox' aria-checked={i.done} onClick={() => tick(b, j)} className='flex min-h-8 w-full items-center gap-2.5 rounded-lg text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50'><TickBox on={i.done} /><span className={`min-w-0 [overflow-wrap:anywhere] ${i.done ? 'text-muted-foreground line-through' : ''}`}><Marked text={i.t} /></span></button></li>)}</ul>
        : b.kind === 'dots' || b.kind === 'nums' ? <Points key={n} b={b} className='gap-1.5' />
        : b.kind === 'quote' ? <p key={n} className='pd-quote m-0 whitespace-pre-wrap [overflow-wrap:anywhere]'><Words text={b.text} live /></p>
        : b.kind === 'code' ? <pre key={n} tabIndex={0} className={`pd-thin outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring m-0 overflow-x-auto font-mono text-xs leading-[19px] ${lone ? '' : 'rounded-xl bg-background px-3 py-2.5'}`}><span className='flex gap-4'><span aria-hidden className='flex-none select-none text-right text-muted-foreground/60'>{b.text.split('\n').map((_, i) => <span key={i} className='block'>{i + 1}</span>)}</span><span><Painted text={b.text} lang={b.lang} /></span></span></pre>
        : b.kind === 'colour' ? <span key={n} className='flex h-10 gap-1 overflow-hidden rounded-xl'>{b.cols.map((c, j) => { const v = parseColour(c)!; return <button key={j} type='button' title={`Copy ${c}`} onClick={() => pick(c)} className='flex min-w-0 flex-1 items-center rounded-[5px] px-2.5 font-mono text-[11px] outline-none focus-visible:ring-3 focus-visible:ring-inset focus-visible:ring-ring' style={{ background: cssOf(v), color: inkOn(v) }}><span className='truncate'>{c}</span></button>; })}</span>
        : b.kind === 'save' ? <button key={n} type='button' aria-label='Open this save in Pandora' onClick={() => openSave(b.id)} className='flex min-w-0 rounded-[14px] bg-background p-2 text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50'><SaveLine id={b.id} /></button>
        : b.kind === 'link' ? <span key={n}><Words text={blockText(b, true)} live /></span>
        : <span key={n} className='flex flex-col gap-2.5'>{b.lines.flatMap((l) => secretRows(l, hideOf(it))).map((r, j) => <SecretRow key={j} {...r} />)}</span>))}
    </div>
  );
}
