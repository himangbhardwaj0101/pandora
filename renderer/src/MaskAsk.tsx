// "Looks like a password": the popover that comes with a save that holds something private (Himang, 27 December 2026).
// Passwords, cards, IDs and the like are masked already when it shows, so ignoring it is safe; a phone number, an
// address, a date of birth or a UPI ID is only offered. The Shelf, Bubble, the gallery and the note page each give it
// its place and its frame; what it says and does is the same everywhere. It goes by itself after a few seconds.
import * as React from 'react';
import { api, type Item } from './api';
import { announce } from './announce';
import { CheckIcon, PadlockIcon } from './icons';
import { Eye } from './Reveal';
import { askAbout, dots, KINDS, partsOf, quietNow, setQuiet, wasAsked, type Part } from './secrets';
import { Button } from '@/components/ui/button';

const PAD = 14, HEAD = 40, GAP = 12, LINE = 36, MOST = 4;
export const ASK_W = 344;
const onlyOffered = (ask: Part[]) => (ask.length === 1 && KINDS[ask[0].kind].many) || '';
/** How tall it is, without measuring: the Shelf tells Windows which part of the screen it covers. */
export const askHeight = (ask: Part[], plain = false) => PAD * 2 + HEAD + (plain && ask.length === 1 ? 0 : GAP + LINE * Math.min(MOST, ask.length) + (ask.length > MOST ? 20 : 0)) + GAP + LINE + (onlyOffered(ask) ? GAP + 20 : 0);
/** In a pill it is this tall, once answered. */
export const SAID_H = 56;

export function MaskAsk({ it: given, ask: first, plain = false, live = false, ms = 8000, onSaid, onGone }: {
  it: Item; /** what it is about (askAbout) */ ask: Part[];
  /** the save is right there to see: no need to repeat the words */ plain?: boolean;
  /** the words are still being typed: keep up with them */ live?: boolean;
  ms?: number; onSaid?: () => void; onGone: () => void;
}) {
  const [it, setIt] = React.useState(given), [said, setSaid] = React.useState('');
  React.useEffect(() => { setIt(given); }, [given]);
  const [skip] = React.useState(() => partsOf(given).filter((p) => !first.some((a) => a.id === p.id)).map((p) => p.id));
  const all = partsOf(it), news = live ? all.filter((p) => !skip.includes(p.id) && !quietNow().includes(p.kind)) : first, ask = news.length ? news : first;
  React.useEffect(() => { wasAsked(it); }, [it]);

  // ---- it leaves by itself, unless the pointer or the keyboard is on it
  const box = React.useRef<HTMLDivElement>(null), timer = React.useRef(0), gone = React.useRef(onGone); gone.current = onGone;
  const wait = (n: number) => { window.clearTimeout(timer.current); timer.current = window.setTimeout(() => gone.current(), n); };
  const hold = () => window.clearTimeout(timer.current), rest = () => { if (!said && !box.current?.matches(':hover') && !box.current?.contains(document.activeElement)) wait(2600); };
  React.useEffect(() => { wait(ms); return () => window.clearTimeout(timer.current); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // ---- what is hidden and what isn't. A picture or a page is one thing; a note decides for each piece.
  const note = it.kind === 'note', hidden = (p: Part) => !!it.masked && (!note || !(it.bare || []).includes(p.id));
  const write = async (now: (p: Part) => boolean) => {
    const bare = all.filter((p) => !now(p)).map((p) => p.id), masked = note ? bare.length < all.length : now(ask[0]);
    const next = await api.updateItem(it.id, note && masked ? { masked, bare } : { masked }).catch(() => null);
    if (next) setIt(next);
  };
  const about = (p: Part) => ask.some((a) => a.id === p.id);
  const flip = (p: Part) => { void write((x) => (x.id === p.id ? !hidden(p) : hidden(x))); };
  const say = (words: string) => { setSaid(words); announce(words); onSaid?.(); wait(1000); };
  const answer = (mask: boolean) => { void write((p) => (about(p) ? mask : hidden(p))); say(mask ? (ask.length > 1 ? `${ask.length} masked` : 'Masked') : 'Left visible'); };

  const n = ask.length, covered = ask.filter(hidden).length, one = n === 1, many = onlyOffered(ask), kind = KINDS[ask[0].kind];
  const title = one ? `Looks like ${kind.a}` : `${n} private things in this`;
  const sub = one ? (covered ? 'Already masked. Keep it that way?' : 'Want to mask it?') : covered === n ? 'All masked. Keep it that way?' : covered ? `${covered} masked, ${n - covered} still readable` : 'Want to mask them?';
  React.useEffect(() => { announce(`${title}. ${sub}`); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const keepBare = !one && covered > 0 && covered < n;
  const quietKeep = (e: React.MouseEvent) => e.preventDefault(); // the caret stays where it is in a note

  if (said) return <div className='flex h-14 items-center gap-2.5 px-3.5 text-sm font-semibold'><span className='flex size-7 flex-none items-center justify-center rounded-full bg-foreground/10'>{said === 'Left visible' ? <Eye open /> : <CheckIcon className='size-4' />}</span>{said}</div>;
  return (
    <div ref={box} role='group' aria-label={title} onPointerEnter={hold} onPointerLeave={rest} onFocus={hold} onBlur={() => window.setTimeout(rest)} className='flex flex-col gap-3 p-3.5 text-left text-sm'>
      <div className='flex h-10 items-center gap-2.5'>
        <span className='flex size-9 flex-none items-center justify-center rounded-full bg-foreground/10'><PadlockIcon className='size-4' /></span>
        <span className='flex min-w-0 flex-col'><b className='truncate font-semibold leading-5'>{title}</b><span className='truncate text-[13px] leading-[18px] text-muted-foreground'>{sub}</span></span>
      </div>
      {(!one || !plain) && <div className='flex flex-col'>
        {ask.slice(0, MOST).map((p) => { const on = hidden(p), name = KINDS[p.kind].name; return (
          <div key={p.id} className={`flex h-9 items-center gap-2 ${one ? 'rounded-full border border-foreground/10 bg-background pl-3.5 pr-1' : 'pl-0.5'}`}>
            {!one && <span className='w-[116px] flex-none truncate text-[13px] text-muted-foreground'>{name}</span>}
            <span className='min-w-0 flex-1 truncate font-mono text-[13px]'>{on ? dots(p.value, p.kind) : p.value.replace(/\s+/g, ' ')}</span>
            {note && !one && <Button variant='ghost' size='icon-sm' className='rounded-full text-muted-foreground' aria-label={`${on ? 'Show' : 'Mask'} ${name.toLowerCase()}`} title={on ? 'Leave this one visible' : 'Mask this one'} onMouseDown={quietKeep} onClick={() => flip(p)}><Eye open={!on} /></Button>}
          </div>
        ); })}
        {n > MOST && <span className='h-5 pl-0.5 text-[13px] text-muted-foreground'>and {n - MOST} more</span>}
      </div>}
      <div className='flex gap-2'>
        <Button variant='secondary' size='lg' className='flex-1 rounded-full' onMouseDown={quietKeep} onClick={() => (keepBare ? say(`${covered} masked`) : answer(false))}>{keepBare ? 'Keep as it is' : 'Leave visible'}</Button>
        <Button size='lg' className='flex-1 rounded-full' onMouseDown={quietKeep} onClick={() => answer(true)}>{covered === n ? <CheckIcon data-icon='inline-start' /> : <PadlockIcon data-icon='inline-start' />}{covered === n ? 'Keep masked' : one ? 'Mask it' : n === 2 ? 'Mask both' : `Mask all ${n}`}</Button>
      </div>
      {many && <button type='button' onMouseDown={quietKeep} onClick={() => { setQuiet(ask[0].kind, true); say(`No more questions about ${many}`); }} className='h-5 self-center rounded-full px-2 text-[13px] text-muted-foreground outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50'>Don’t ask about {many}</button>}
    </div>
  );
}

/** The popover's frame where it floats over the page: the gallery and a note. */
export const ASK_FRAME = 'pd-pop-in w-[min(344px,calc(100vw-24px))] rounded-3xl border border-foreground/10 bg-popover text-popover-foreground shadow-lg ring-1 ring-black/50';

/** A comment is written on a save that is open: what is private in it, to ask about right there. */
export function useCommentAsk(it: Item | null): [Part[] | null, () => void] {
  const [ask, setAsk] = React.useState<Part[] | null>(null), was = React.useRef({ id: '', said: '' });
  React.useEffect(() => {
    const said = it ? it.comments.map((c) => c.text).join('\n') : '';
    if (!it || was.current.id !== it.id) { was.current = { id: it?.id || '', said }; setAsk(null); if (it) wasAsked(it); return; }
    if (was.current.said === said) return;
    was.current.said = said; const news = askAbout(it); if (news.length) setAsk(news);
  }, [it]);
  return [ask, React.useCallback(() => setAsk(null), [])];
}

/** Beside the new card in the gallery, top to top, and it follows the card. With the card out of view it waits in the corner. */
export function MaskAskByCard({ it, ask, onGone }: { it: Item; ask: Part[]; onGone: () => void }) {
  const ref = React.useRef<HTMLDivElement>(null);
  React.useLayoutEffect(() => {
    let on = 0;
    const place = () => {
      on = requestAnimationFrame(place);
      const el = ref.current; if (!el) return;
      const w = el.offsetWidth, h = el.offsetHeight, card = document.querySelector(`[data-save="${CSS.escape(it.id)}"]`)?.closest('article')?.getBoundingClientRect();
      let x = innerWidth - w - 16, y = innerHeight - h - 16;
      if (card && card.bottom > 80 && card.top < innerHeight - 60) {
        x = card.right + 10 + w <= innerWidth - 12 ? card.right + 10 : card.left - 10 - w >= 12 ? card.left - 10 - w : Math.min(card.left + 10, innerWidth - w - 12);
        y = Math.max(64, Math.min(card.top, innerHeight - h - 12));
      }
      const to = `translate(${Math.round(x)}px, ${Math.round(y)}px)`; if (el.style.transform !== to) el.style.transform = to;
    };
    place(); return () => cancelAnimationFrame(on);
  }, [it.id]);
  return <div ref={ref} className='fixed left-0 top-0 z-[60]'><div className={ASK_FRAME}><MaskAsk it={it} ask={ask} plain onGone={onGone} /></div></div>;
}
