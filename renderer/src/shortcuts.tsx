// Settings › Shortcuts and the ? sheet: every action with its keys, from one list (lib/actions.json, keymap.ts), so both
// always match. Main decides what is allowed (lib/keys.js); this asks first, and offers to swap when keys are in use.
import * as React from 'react';
import { os } from './os';
import { api, errText } from './api';
import type { Helper, Settings } from './api';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput } from '@/components/ui/input-group';
import { Kbd } from '@/components/ui/kbd';
import { CloseIcon, KeyboardIcon, UndoIcon, SearchIcon } from './icons';
import type { ToastFn } from './screens';
import { show } from './settingsPages';
import { actionOf, actionsFor, caps, keysNow, pressed, said, useKeys } from './keymap';
import type { Action } from './keymap';

/** One cap per key; two ways to do the same thing sit a little apart. */
const Combo = ({ l }: { l: string[] }) => <span className='flex gap-1 [&+&]:ml-2'>{l.map((x) => <Kbd key={x}>{x}</Kbd>)}</span>;
type Fixed = [name: string, combos: string[]];
type Group = { name: string; acts: Action[]; fixed: Fixed[] };
// What never changes stands with the rest, so the list is whole.
function groupsFor(h?: Helper): Group[] {
  const l = actionsFor(h), of = (f: (a: Action) => boolean) => l.filter(f);
  return [
    { name: 'From any app', acts: of((a) => a.in === 'win'), fixed: [[os('Take a screenshot (Windows)'), ['Win Shift S']]] },
    { name: 'In Pandora', acts: of((a) => a.in === 'app' && !a.group), fixed: [['Paste into this window', ['Ctrl V']], ['Close whatever is open', ['Esc']], ['Bigger or smaller text', ['Ctrl +', 'Ctrl −']], ['Normal text size', ['Ctrl 0']]] },
    { name: 'Your saves', acts: of((a) => a.group === 'saves'), fixed: [['Add or remove a save', ['Ctrl Click']], ['Select a range', ['Shift Click']]] },
    ...(h === 'mneme' ? [{ name: 'On the Shelf', acts: of((a) => a.in === 'shelf'), fixed: [['Save what you copied', ['Ctrl V']], ['Copy one of the first nine clips', ['Ctrl 1–9']], ['Copy', ['Ctrl C']], ['Select everything', ['Ctrl A']], ['Select several', ['Ctrl Click']], ['Close', ['Esc']]] as Fixed[] }] : []),
    ...(h === 'pyxis' ? [{ name: 'On Bubble', acts: [], fixed: [['Paste in', ['Ctrl V']], ['Save', ['Enter']], ['Close', ['Esc']]] as Fixed[] }] : []),
  ].map((g) => ({ ...g, fixed: (g.fixed as Fixed[]).map(([n, l]): Fixed => [n, l.map(os)]) }));
}
const cell = 'flex min-h-14 items-center gap-4 px-4 py-2.5';

type Ask = { acc: string; text: string; yes: string; changes: Record<string, string> };
/** One action and its keys. Press the button, then the new keys. */
export function KeyRow({ id, note, s, live, onLive, onSettings, showToast }: {
  id: string; note?: string; s: Settings; live: boolean; onLive: (id: string | null) => void; onSettings: (s: Settings) => void; showToast: ToastFn;
}) {
  const map = useKeys(), a = actionOf(id, s.helper), acc = map[id] || '';
  const [err, setErr] = React.useState(''), [ask, setAsk] = React.useState<Ask | null>(null);
  const btn = React.useRef<HTMLButtonElement>(null), yes = React.useRef<HTMLButtonElement>(null), box = React.useRef<HTMLDivElement>(null);
  const done = () => { onLive(null); window.setTimeout(() => btn.current?.focus({ preventScroll: true })); };
  React.useEffect(() => { if (!live) { setErr(''); setAsk(null); } }, [live]);
  React.useEffect(() => { if (ask) yes.current?.focus({ preventScroll: true }); }, [ask]);
  const apply = async (changes: Record<string, string>) => {
    const was = Object.fromEntries(Object.keys(changes).map((k) => [k, keysNow()[k]]));
    try {
      onSettings(await api.setKeys(changes)); done();
      showToast({ kind: 'ok', text: changes[id] ? `${a.name}: ${said(changes[id])}` : `${a.name} has no shortcut now`, action: 'Undo', act: () => { api.setKeys(was).then(onSettings).catch((e) => showToast({ kind: 'bad', text: errText(e) })); }, ms: 5000 });
    } catch (e) { setAsk(null); setErr(errText(e)); onLive(id); }
  };
  const want = async (next: string) => {
    setErr(''); setAsk(null);
    if (next === acc) { done(); return; }
    const r = next ? await api.askKeys(id, next) : {};
    if (r.wrong) { onLive(id); setErr(`${said(next)}: ${r.wrong[0].toLowerCase()}${r.wrong.slice(1)}.`); return; }
    if (r.clash) {
      const { id: other, name, gets } = r.clash;
      onLive(id); setAsk({ acc: next, changes: { [id]: next, [other]: gets }, yes: gets ? 'Swap' : 'Use them here', text: `${said(next)} is already used for “${name}”. ${gets ? `Swap, and that one gets ${said(gets)}.` : 'Use them here, and that one has none.'}` });
    } else if (r.warn) { onLive(id); setAsk({ acc: next, changes: { [id]: next }, yes: 'Use it anyway', text: `${r.warn}.` }); } else await apply({ [id]: next });
  };
  const wants = React.useRef(want); wants.current = want;
  React.useEffect(() => {
    if (!live) return;
    api.listenKeys(true); // the keys Pandora holds with Windows reach this page too, for now
    const onKey = (e: KeyboardEvent) => {
      const bare = !e.ctrlKey && !e.altKey && !e.metaKey;
      if (bare && (e.key === 'Tab' || e.key === 'Enter' || (e.key === ' ' && document.activeElement !== btn.current))) return; // the buttons here
      e.preventDefault(); e.stopPropagation();
      if (e.key === 'Escape') { done(); return; }
      if (e.repeat) return;
      const next = pressed(e);
      if (next === '') { setAsk(null); setErr('Those keys can’t be used. Try others.'); } else if (next) void wants.current(next);
    };
    const off = () => onLive(null);
    window.addEventListener('keydown', onKey, true); window.addEventListener('blur', off);
    return () => { api.listenKeys(false); window.removeEventListener('keydown', onKey, true); window.removeEventListener('blur', off); };
  }, [live]); // eslint-disable-line react-hooks/exhaustive-deps
  React.useEffect(() => { if (live && box.current) show(box.current); }, [live, !!ask]); // eslint-disable-line react-hooks/exhaustive-deps
  const taken = !!acc && s.taken.includes(id);
  return (
    <div ref={box} className={`${cell}`} data-key={id} data-setting={a.name}>
      <span className='flex min-w-0 flex-1 flex-col gap-0.5' aria-live='polite'>
        <span className='text-sm font-medium leading-5'>{a.name}</span>
        {live && err ? <span className='text-pretty text-sm leading-5 text-destructive'>{err}</span>
          : live && ask ? <span className='text-pretty text-sm leading-5 text-foreground'>{ask.text}</span>
          : live ? <span className='text-sm leading-5 text-muted-foreground'>Press the new keys. Esc to cancel.</span>
          : taken ? <span className='text-sm leading-5 text-destructive'>Another app already uses these. Pick others.</span>
          : note || a.note ? <span className='text-pretty text-sm leading-5 text-muted-foreground'>{note || os(a.note || '')}</span> : null}
      </span>
      <span className='flex flex-none items-center gap-1'>
        {live && ask ? <>
          <Button variant='ghost' className='rounded-full' onClick={done}>Cancel</Button>
          <Button ref={yes} className='rounded-full' onClick={() => void apply(ask.changes)}>{ask.yes}</Button>
        </> : <>
          {live && acc && <Button variant='ghost' className='rounded-full' onClick={() => void apply({ [id]: '' })}>Remove</Button>}
          {!live && acc !== a.keys && <Button variant='ghost' size='icon' className='rounded-full text-muted-foreground' aria-label={`Reset ${a.name}`} title={a.keys ? `Back to ${said(a.keys)}` : 'Back to none'} onClick={() => void want(a.keys)}><UndoIcon /></Button>}
          <button ref={btn} type='button' title='Click, then press the new keys' onClick={() => onLive(live ? null : id)}
            className={`flex h-9 flex-none items-center gap-1 rounded-full border px-3 text-sm outline-none transition-colors focus-visible:ring-3 focus-visible:ring-ring/50 ${live ? 'border-primary bg-primary text-primary-foreground' : 'border-border hover:bg-muted'}`}>
            <span className='sr-only'>{a.name}: </span>
            {live ? <span className='pd-pulse'>Press keys…</span> : acc ? <>{caps(acc).map((x) => <Kbd key={x} className='h-6 min-w-6 px-1.5'>{x}</Kbd>)}<span className='ml-1.5 text-muted-foreground'>Change</span></> : <span className='text-muted-foreground'>Set keys</span>}
          </button>
        </>}
      </span>
    </div>
  );
}

export function ShortcutsPage({ s, onSettings, showToast }: { s: Settings; onSettings: (s: Settings) => void; showToast: ToastFn }) {
  const map = useKeys(), [q, setQ] = React.useState(''), [live, setLive] = React.useState<string | null>(null);
  const mine = actionsFor(s.helper).filter((a) => a.id !== 'copyShortcut' || s.canCopy), changed = mine.filter((a) => map[a.id] !== a.keys);
  const words = q.trim().toLowerCase().split(/[\s+]+/).filter(Boolean), has = (...t: (string | undefined)[]) => { const x = t.join(' ').toLowerCase(); return words.every((w) => x.includes(w)); };
  const shown = groupsFor(s.helper).map((g) => ({ ...g, acts: g.acts.filter((a) => mine.includes(a) && has(a.name, os(a.note || ''), g.name, said(map[a.id] || ''))), fixed: g.fixed.filter(([n, l]) => has(n, g.name, ...l)) })).filter((g) => g.acts.length || g.fixed.length);
  const resetAll = async () => {
    setLive(null);
    const was = Object.fromEntries(changed.map((a) => [a.id, map[a.id]])), to = (l: Action[]) => Object.fromEntries(l.map((a) => [a.id, a.keys]));
    const undo = { action: 'Undo', act: () => { api.setKeys(was).then(onSettings).catch((e) => showToast({ kind: 'bad', text: errText(e) })); }, ms: 7000 };
    try { onSettings(await api.setKeys(to(changed))); showToast({ kind: 'ok', text: 'Every shortcut is back to how it came', ...undo }); }
    catch { // another app has one of them now: the ones inside Pandora can still go back
      try { onSettings(await api.setKeys(to(changed.filter((a) => a.in !== 'win')))); showToast({ kind: 'ok', text: 'Reset inside Pandora only', sub: 'Another app uses one of the keys that work from any app, so those stay as they are.', ...undo }); } catch (e) { showToast({ kind: 'bad', text: 'Couldn’t reset them', sub: errText(e) }); }
    }
  };
  return <>
    <div className='flex items-center gap-2'>
      <InputGroup className='h-10 flex-1 rounded-full'>
        <InputGroupAddon><SearchIcon /></InputGroupAddon>
        <InputGroupInput aria-label='Find a shortcut' placeholder='Find a shortcut…' value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { if (e.key === 'Escape' && q) { e.preventDefault(); e.stopPropagation(); setQ(''); } }} />
        {q && <InputGroupAddon align='inline-end'><InputGroupButton size='icon-xs' className='rounded-full' aria-label='Clear' onClick={() => setQ('')}><CloseIcon /></InputGroupButton></InputGroupAddon>}
      </InputGroup>
      <Button variant='outline' className='h-10 rounded-full px-4' disabled={!changed.length} onClick={() => void resetAll()}><UndoIcon data-icon='inline-start' />Reset all</Button>
    </div>
    {shown.map((g) => (
      <section key={g.name} className='flex flex-col gap-2'>
        <h2 className='m-0 px-4 text-[13px] font-medium leading-5 text-muted-foreground'>{g.name}</h2>
        <div className='flex flex-col divide-y divide-border/60 rounded-2xl border border-foreground/10 bg-card'>
          {g.acts.map((a) => <KeyRow key={a.id} id={a.id} s={s} live={live === a.id} onLive={setLive} onSettings={onSettings} showToast={showToast} />)}
          {g.fixed.map(([n, l]) => <div key={n} className={cell}><span className='min-w-0 flex-1 text-sm font-medium leading-5'>{n}</span><span className='flex flex-none gap-1 pr-3' title='This one always stays the same'>{l.map((c) => <Combo key={c} l={c.split(' ')} />)}</span></div>)}
        </div>
      </section>
    ))}
    {!shown.length && <p className='m-0 py-10 text-center text-sm text-muted-foreground'>No shortcut matches “{q.trim()}”.</p>}
  </>;
}

// ---------------- keyboard shortcuts (press ?) ----------------
export function ShortcutsSheet({ open, onOpenChange, helper, onChange }: { open: boolean; onOpenChange: (o: boolean) => void; helper: Helper; onChange: () => void }) {
  const map = useKeys();
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className='sm:max-w-[min(720px,calc(100%-2rem))]'>
        <DialogHeader>
          <DialogTitle className='flex items-center gap-2.5 text-xl font-semibold'><KeyboardIcon className='size-5' />Keyboard shortcuts</DialogTitle>
          <DialogDescription>{map.list ? <>Press <Kbd>{said(map.list)}</Kbd> any time to bring this back. </> : null}<button type='button' className='rounded-sm underline underline-offset-2 outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50' onClick={onChange}>Change them</button></DialogDescription>
        </DialogHeader>
        <div className='pd-chips-in pd-fit-grid [--pd-col:280px] [--pd-gap:2rem] gap-y-5'>
          {groupsFor(helper).map((g) => (
            <section key={g.name} className='flex flex-col'>
              <h3 className='m-0 pb-1.5 text-[13px] font-medium leading-5 text-muted-foreground'>{g.name}</h3>
              {[...g.acts.filter((a) => map[a.id]).map((a) => [a.name, [caps(map[a.id])]] as const), ...g.fixed.map(([n, l]) => [n, l.map((c) => c.split(' '))] as const)].map(([what, l]) => (
                <div key={what} className='flex min-h-9 items-center gap-3 border-b border-divider py-1.5 text-sm last:border-0'>
                  <span className='min-w-0 flex-1'>{what}</span>
                  <span className='flex flex-none gap-1'>{l.map((c) => <Combo key={c.join()} l={c} />)}</span>
                </div>
              ))}
            </section>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}
