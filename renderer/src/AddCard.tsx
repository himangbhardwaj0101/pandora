// "Add to Pandora", at the foot of the sidebar (Himang's Figma, 2026-12-22). Lit like the Shelf: dull until you use it,
// breathing while it saves, and a glow with Kyma when something landed. It says how it went in its own place, with
// the buttons that belong to it where the link field was; the messages in the corner are for when the sidebar is folded.
import * as React from 'react';
import { os } from './os';
import { AlertIcon, ArrowUpRightIcon, CheckIcon, CloseIcon, DuplicateIcon, LinkIcon, RetryIcon, UndoIcon, UploadIcon } from './icons';
import { Button } from '@/components/ui/button';
import { InputGroup, InputGroupAddon, InputGroupInput } from '@/components/ui/input-group';
import { Glow, noMotion, still, type GlowSize } from './glow';
import { announce } from './announce';
import { kymaOn } from './kyma';

export type AddNews = { n: number; kind: 'added' | 'dupe' | 'fail'; title: string; sub?: string; undo?: () => void; /** another collection */ change?: (at: DOMRect) => void; view?: () => void; again?: () => void; /** something else already waved for it */ calm?: boolean };
const MID: GlowSize = { w: 216, h: 100, u: 1.25, H: 84 };
const SIGN = { up: UploadIcon, idle: UploadIcon, added: CheckIcon, dupe: DuplicateIcon, fail: AlertIcon };
const pill = 'flex-1 rounded-full bg-background text-foreground hover:bg-secondary hover:text-foreground';

type Props = { into: string | null; /** what is on its way in */ busy: { done: number; total: number } | null; news: AddNews | null; onClose: () => void; onPaste: () => void; onLink: (url: string) => void };
export function AddCard({ into, busy, news, onClose, onPaste, onLink }: Props) {
  const [draft, setDraft] = React.useState(''), [hov, setHov] = React.useState(false), [slow, setSlow] = React.useState(false);
  const it = React.useRef<HTMLElement>(null), under = React.useRef<HTMLDivElement>(null), over = React.useRef<HTMLDivElement>(null), edge = React.useRef<HTMLDivElement>(null), face = React.useRef<HTMLDivElement>(null), words = React.useRef<HTMLDivElement>(null);
  const glow = React.useRef<Glow | null>(null);
  React.useEffect(() => { if (!busy) { setSlow(false); return; } const t = window.setTimeout(() => setSlow(true), 120); return () => window.clearTimeout(t); }, [!busy]); // eslint-disable-line react-hooks/exhaustive-deps
  const state = busy && slow ? 'up' : news && !busy ? news.kind : 'idle';
  const tone = state === 'dupe' || state === 'fail' ? 'red' : 'theme';

  React.useLayoutEffect(() => {
    glow.current = new Glow(under.current!, over.current!, edge.current!, [MID], (l) => { l.style.transform = `scale(${it.current!.offsetWidth / MID.w}, ${l.part === 'side' ? it.current!.offsetHeight / MID.h : 1})`; });
    // Another theme or mode: the same light in its colours.
    const mo = new MutationObserver(() => glow.current!.redye(() => (it.current?.dataset.tone === 'red' ? 'red' : 'theme')));
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'data-mode'] });
    // The sidebar can be made wider: the light goes along, or its right end stays standing in the middle.
    const ro = new ResizeObserver(() => glow.current!.fit()); ro.observe(it.current!);
    return () => { mo.disconnect(); ro.disconnect(); };
  }, []);
  React.useLayoutEffect(() => {
    const g = glow.current!;
    g.dye(tone);
    if (state === 'idle') { g.quiet(); return; }
    if (state === 'up') { g.level(0.8, 0.9, 0.4); g.breathe(busy && busy.total > 1 ? 0.2 + (busy.done / busy.total) * 0.5 : 0.3); return; }
    let gone = false, went = false, dim = 0;
    const rise = () => { if (went || gone) return; went = true; const ms = g.flash(state === 'added' ? 'saved' : state); dim = window.setTimeout(() => g.level(1, 1, state === 'fail' ? 0.5 : 0.3), ms - 500); };
    if (still() || noMotion() || news!.calm) { rise(); return () => { gone = true; window.clearTimeout(dim); }; }
    const late = window.setTimeout(rise, 1900);
    const end = kymaOn(face.current!, words.current!, { outcome: state === 'added' ? 'saved' : state, soft: state === 'dupe' ? 0.65 : 1, source: () => words.current!.querySelector('[data-on] [data-src]'),
      onStart: () => { if (!gone) it.current!.dataset.waving = ''; rise(); }, onEnd: () => { if (it.current) delete it.current.dataset.waving; } });
    return () => { gone = true; window.clearTimeout(late); window.clearTimeout(dim); end(true); };
  }, [state, news?.n, busy?.done]); // eslint-disable-line react-hooks/exhaustive-deps
  React.useEffect(() => { if (state === 'idle') { if (hov) glow.current!.level(1, 1, 0.45); else glow.current!.level(0.42, 0.4, 0); } }, [state, hov]);
  React.useEffect(() => {
    if (!news) return;
    announce([news.title, news.sub].filter(Boolean).join('. '), news.kind === 'fail');
    if (news.kind === 'fail' || hov) return;
    const t = window.setTimeout(onClose, 6000);
    return () => window.clearTimeout(t);
  }, [news?.n, hov]); // eslint-disable-line react-hooks/exhaustive-deps

  const top = (k: keyof typeof SIGN, b: string, sub?: string) => {
    const Icon = SIGN[k], on = k !== 'up' && k !== 'idle';
    return <>
      <span data-src='' data-kyma-still='' className={`flex size-9 flex-none items-center justify-center rounded-full ${on ? 'pd-sign text-white' : 'bg-foreground/10'}`}><Icon className='size-4' /></span>
      <span className='flex min-w-0 flex-1 flex-col text-left'><span className='truncate text-sm font-medium leading-5'>{b}</span>{sub && <span className='truncate text-xs leading-4 text-foreground/70' title={sub}>{sub}</span>}</span>
    </>;
  };
  const act = (fn?: () => void) => () => { onClose(); fn?.(); };
  const view = (k: typeof state, node: React.ReactNode) => <div key={k} data-on={state === k || undefined} inert={state !== k} className='pd-add-view pd-lit-words flex flex-col gap-2 p-2'>{node}</div>;
  const row = 'flex h-11 items-center gap-2.5 rounded-2xl p-1';
  const press = `${row} pd-plain outline-none transition-colors hover:bg-foreground/5 focus-visible:ring-3 focus-visible:ring-ring/50`;
  const go = () => { if (draft.trim()) { onLink(draft.trim()); setDraft(''); } else onPaste(); };
  const last = React.useRef(news); if (news) last.current = news; // its words stay while they fade
  const n = last.current;
  return (
    <section ref={it} aria-label='Add to Pandora' data-tone={tone === 'red' ? 'red' : undefined} data-state={state} onMouseEnter={() => setHov(true)} onMouseLeave={() => setHov(false)} className='pd-lit pd-add rounded-3xl'>
      <div ref={under} aria-hidden className='pd-glow-fill' />
      <div ref={face} className='pd-lit-face' >
        <div ref={words} className='grid size-full grid-cols-[minmax(0,1fr)]'>
          {/* Click the card (or Ctrl V anywhere, this field included) to save what you copied; with a link typed in, the click saves that link. */}
          {view('idle', <>
            <button type='button' onClick={go} className={press}>{top('idle', into ? `Add to ${into}` : 'Add to Pandora', os('Drop files or Ctrl V'))}</button>
            <InputGroup data-kyma-still='' className='h-8 rounded-full bg-background'>
              <InputGroupAddon><LinkIcon className='size-3.5' /></InputGroupAddon>
              <label htmlFor='add-link' className='sr-only'>Link to save</label>
              <InputGroupInput id='add-link' value={draft} onChange={(e) => setDraft(e.target.value)} placeholder='Paste a link' onKeyDown={(e) => { if (e.key === 'Enter' && draft.trim()) go(); }} />
            </InputGroup>
          </>)}
          {view('up', <><div className={row}>{top('up', busy && busy.total > 1 ? `Saving ${Math.min(busy.done + 1, busy.total)} of ${busy.total}…` : 'Saving…', `Going into ${into || 'Unsorted'}`)}</div>
            <span data-kyma-still='' className='flex h-8 items-center gap-1.5 rounded-full bg-background px-3 text-sm text-muted-foreground'><LinkIcon className='size-3.5' />Paste a link</span></>)}
          {n && state !== 'idle' && state !== 'up' && view(n.kind, <>{n.kind === 'fail' ? <div className={row}>{top(n.kind, n.title, n.sub)}</div> : <button type='button' title='Save what you copied' onClick={act(go)} className={press}>{top(n.kind, n.title, n.sub)}</button>}
            <div className='flex h-8 gap-1.5'>
              {n.change && <Button variant='ghost' className={pill} onClick={(e) => { n.change!(e.currentTarget.getBoundingClientRect()); onClose(); }}>Change</Button>}
              {n.undo && <Button variant='ghost' className={pill} onClick={act(n.undo)}><UndoIcon data-icon='inline-start' />Undo</Button>}
              {n.view && <Button variant='ghost' className={pill} onClick={act(n.view)}>View it<ArrowUpRightIcon data-icon='inline-end' /></Button>}
              {n.kind === 'dupe' && n.again && <Button variant='ghost' className={pill} onClick={act(n.again)}>Save again</Button>}
              {n.kind === 'fail' && <>{n.again && <Button className='flex-1 rounded-full' onClick={act(n.again)}><RetryIcon data-icon='inline-start' />Try again</Button>}<Button variant='ghost' size='icon' className={`${pill} flex-none`} aria-label='Close' onClick={onClose}><CloseIcon /></Button></>}
              {!n.undo && !n.view && !n.again && n.kind !== 'fail' && <Button variant='ghost' className={pill} onClick={onClose}>Close</Button>}
            </div></>)}
        </div>
        <div ref={over} data-dw-skip='' aria-hidden className='pd-lit-over' />
      </div>
      <div ref={edge} aria-hidden className='pd-lit-edge' />
    </section>
  );
}
