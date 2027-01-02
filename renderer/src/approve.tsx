// The window that asks before an AI app does something (lib/ai/askwin.js decides when, and for how long).
import './theme';
import * as React from 'react';
import { createRoot } from 'react-dom/client';
import { api, type AiAsk } from './api';
import { CheckIcon, LinkIcon, NoteIcon, SoundIcon, VideoIcon, ImageIcon, BoardIcon } from './icons';
import { os } from './os';
import { AppFace } from './AiSettings';
import { Changes } from './NoteSaves';
import { installTips } from './tips';
import { Button } from '@/components/ui/button';
import './styles.css';

type Item = NonNullable<AiAsk['items']>[number];
const ICONS: Record<string, React.ReactNode> = { link: <LinkIcon />, sound: <SoundIcon />, video: <VideoIcon />, picture: <ImageIcon />, board: <BoardIcon /> };
function Face({ i }: { i: Item }) {
  const [bad, setBad] = React.useState(false);
  if (i.colour) return <span className='size-full' style={{ background: i.colour }} />;
  const src = i.thumb ? `pandora://thumb/${encodeURIComponent(i.thumb)}` : i.image ? `pandora://img/${encodeURIComponent(i.image)}` : null;
  if (src && !bad) return <img src={src} alt='' draggable={false} onError={() => setBad(true)} className='size-full object-cover' />;
  return <span className='flex size-full items-center justify-center text-muted-foreground [&_svg]:size-4.5'>{ICONS[i.kind || ''] || <NoteIcon />}</span>;
}

/** A note, before and after: the same look as a suggestion inside a note. */
function Change({ r }: { r: AiAsk }) {
  return <div className='flex flex-col gap-2'>{r.renamed && <Changes before={r.renamed.before} after={r.renamed.after} />}{r.before !== r.after && <Changes before={r.before || ''} after={r.after || ''} />}</div>;
}

function Ask({ r }: { r: AiAsk }) {
  const root = React.useRef<HTMLDivElement>(null), items = r.items || [], lists = r.kind === 'download' || items.some((i) => i.sub);
  const [choosing, setChoosing] = React.useState(r.kind === 'download'), [off, setOff] = React.useState<Set<string>>(new Set()), [life, setLife] = React.useState(0);
  React.useLayoutEffect(() => {
    const el = root.current!, tell = () => void api.ask.size(Math.ceil(el.scrollHeight)); void document.fonts.ready.then(tell);
    const ro = new ResizeObserver(tell); ro.observe(el); return () => ro.disconnect();
  }, []);
  React.useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === 'Escape') void api.ask.answer(null); }; addEventListener('keydown', k); return () => removeEventListener('keydown', k); }, []);
  const last = React.useRef(0), more = () => { const t = performance.now(); if (t - last.current < 1000) return; last.current = t; void api.ask.busy().then(() => setLife((x) => x + 1)); }; // somebody is looking: the time starts again
  const flip = (id: string) => { setOff((s) => { const n = new Set(s); if (!n.delete(id)) n.add(id); return n; }); more(); };
  const n = items.length - off.size, yes = off.size ? [r.verb || r.button, n, r.after].filter((x) => x !== undefined && x !== '').join(' ') : r.button;
  const many = items.length > 1, shown = choosing ? items : items.slice(0, 12);
  return (
    <div ref={root} role='alertdialog' aria-labelledby='ask-title' aria-describedby='ask-sub' className='relative flex flex-col gap-4 bg-background p-5 text-foreground'>
      <header className='drag flex items-start gap-3'>
        <AppFace name={r.app} className='mt-0.5' />
        <div className='flex min-w-0 flex-1 flex-col gap-1'>
          <h1 id='ask-title' className='m-0 text-pretty font-heading text-base font-semibold leading-6 [overflow-wrap:anywhere]'>{r.app} {r.title}{r.kind === 'connect' ? '.' : ''}</h1>
          {r.sub && <p id='ask-sub' className='m-0 text-pretty text-sm leading-5 text-muted-foreground'>{r.sub}</p>}
        </div>
      </header>
      {r.kind === 'note' && <Change r={r} />}
      {r.lines?.map((l) => <p key={l} className='m-0 rounded-xl bg-muted px-3 py-2 text-sm leading-5 [overflow-wrap:anywhere]'>{l}</p>)}
      {items.length > 0 && (lists ? (
        <ul tabIndex={0} aria-label='What it is about' onScroll={more} className='-mx-2 m-0 flex max-h-80 list-none flex-col overflow-y-auto p-0 outline-none focus-visible:ring-3 focus-visible:ring-ring/50'>
          {items.map((i) => <li key={i.id}><button type='button' role='checkbox' aria-checked={!off.has(i.id)} disabled={!many} onClick={() => flip(i.id)} className={`flex w-full items-center gap-3 rounded-xl px-2 py-1.5 text-left outline-none enabled:hover:bg-foreground/6 focus-visible:ring-3 focus-visible:ring-inset focus-visible:ring-ring/50 ${off.has(i.id) ? 'opacity-50' : ''}`}>
            {many && <Box on={!off.has(i.id)} />}
            {r.kind !== 'download' && <span className='size-10 flex-none overflow-hidden rounded-lg bg-muted'><Face i={i} /></span>}
            <span className='flex min-w-0 flex-1 flex-col'><span className='truncate text-sm leading-5'>{i.title}</span>{i.sub && <span className='truncate text-xs leading-4 text-muted-foreground'>{i.sub}</span>}{i.address && <span className='text-xs leading-4 text-muted-foreground [overflow-wrap:anywhere]'>{i.address}</span>}</span>
          </button></li>)}
        </ul>
      ) : (
        <ul tabIndex={choosing ? 0 : undefined} aria-label='What it is about' onScroll={more} className='m-0 grid max-h-80 list-none grid-cols-6 gap-2 overflow-y-auto p-0.5 outline-none'>
          {shown.map((i, k) => <li key={i.id} className='relative aspect-square'>
            {choosing ? <button type='button' role='checkbox' aria-checked={!off.has(i.id)} aria-label={i.title} title={i.title} onClick={() => flip(i.id)} className={`block size-full overflow-hidden rounded-xl border border-foreground/10 bg-muted outline-none focus-visible:ring-3 focus-visible:ring-ring/50 ${off.has(i.id) ? 'opacity-40' : ''}`}><Face i={i} /><span className='absolute left-1.5 top-1.5'><Box on={!off.has(i.id)} /></span></button>
              : <span title={i.title} className='block size-full overflow-hidden rounded-xl border border-foreground/10 bg-muted'>{k === 11 && items.length > 12 ? <span className='flex size-full items-center justify-center text-sm font-medium tabular-nums text-muted-foreground'>+{items.length - 11}</span> : <Face i={i} />}<span className='sr-only'>{i.title}</span></span>}
          </li>)}
        </ul>
      ))}
      <footer className='flex flex-wrap items-center justify-end gap-2'>
        {many && !lists && !choosing && <Button variant='ghost' size='lg' onClick={() => { setChoosing(true); more(); }}>Choose which</Button>}
        <Button variant='secondary' size='lg' onClick={() => void api.ask.answer(null)}>{r.keep}</Button>
        <Button size='lg' className={r.bad ? 'bg-destructive text-black hover:bg-destructive/85' : ''} disabled={items.length > 0 && !n} onClick={() => void api.ask.answer(items.filter((i) => !off.has(i.id)).map((i) => i.id))}>{os(yes)}</Button>
      </footer>
      <span key={life} title='When this runs out, the window closes and nothing changes' aria-hidden className='pd-timer absolute inset-x-5 bottom-0 h-0.5 origin-left rounded-full bg-foreground/25' style={{ animationDuration: `${r.left}ms` }} />
    </div>
  );
}
function Box({ on }: { on: boolean }) { return <span aria-hidden className={`flex size-5 flex-none items-center justify-center rounded-full border shadow-[0_0_0_1.5px_rgb(0_0_0/35%)] ${on ? 'border-transparent bg-foreground text-background' : 'border-foreground/40 bg-background/80'}`}>{on && <CheckIcon className='size-3.5' />}</span>; }

installTips();
void api.ask.get().then((r) => { if (r) { document.title = `${r.app} ${r.title}`; createRoot(document.getElementById('root')!).render(<Ask r={r} />); } });
