// What an open collection says about itself and what can be switched on it: Collect here, what AI apps see, its parts
// (Saves, Boards, Notes), the smaller ones inside it, and the rule of one that fills itself.
import * as React from 'react';
import { accessOf, api, chainOf, collDot, currentColl, errText, HUES, infoOf, labelOf, takes, UNSORTED, type Access, type BoardItem, type Library, type Rule, type RuleLine } from './api';
import { BoardsTab } from './BoardsTab';
import { ColourPick } from './ColourPick';
import { CollSubs } from './CollMenus';
import { CollName, CollTile } from './CollectionPicker';
import { AddIcon, AiIcon, CheckIcon, ChevronDownIcon, CloseIcon, DropIcon, FunnelIcon, PadlockIcon } from './icons';
import { said, tip, useKeys } from './keymap';
import { type Toast } from './pieces';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Switch } from '@/components/ui/switch';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';

type Say = (t: Toast) => void;
const many = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`;
/** An AI app as people read it: "claude" is Claude. */
export const appName = (key?: string) => (!key || key === 'user' ? '' : key === 'ai' ? 'an AI app' : key[0].toUpperCase() + key.slice(1));

// ---------------- in the sidebar ----------------
/** Small signs after a name: new saves go here, private, made by an AI app. Each has words too. */
export function CollMarks({ name }: { name: string }) {
  const { madeBy, fresh } = infoOf(name);
  return <>
    {currentColl() === name && <span title='Collecting here' className='flex flex-none'><DropIcon className='pd-pop-in size-3.5' style={{ color: collDot(name).match(/#[0-9a-f]{6}/i)?.[0] }} /><span className='sr-only'>, Collecting here</span></span>}
    {accessOf(name) === 'private' && <span title='Private: AI apps never see it' className='flex flex-none'><PadlockIcon className='size-3.5 text-muted-foreground' /><span className='sr-only'>, Private</span></span>}
    {fresh && madeBy && <span title={`Made by ${appName(madeBy)}`} className='flex flex-none items-center gap-1 text-xs text-highlight'><AiIcon className='size-3.5' /><span className='max-w-16 truncate'>{appName(madeBy)}</span></span>}
  </>;
}
/** Its dot, or a funnel when it fills itself. A ring says new saves go into it. */
export function CollSign({ name }: { name: string }) {
  if (infoOf(name).rule) return <FunnelIcon aria-hidden className='size-4 flex-none text-muted-foreground' />;
  return currentColl() === name ? <span aria-hidden className='flex size-4 flex-none items-center justify-center'><span className='size-2.5 rounded-full ring-2 ring-offset-2 ring-offset-sidebar' style={{ background: collDot(name), '--tw-ring-color': collDot(name).match(/#[0-9a-f]{6}/i)?.[0] } as React.CSSProperties} /></span> : <CollTile name={name} />;
}

// ---------------- Collect here ----------------
export async function collectInto(name: string | null, showToast: Say) {
  try {
    const was = currentColl(), now = await api.collections.setCurrent(name), did = (await api.lastDid())?.id, h = now?.until ? Math.round((Date.parse(now.until) - Date.now()) / 3600000) : 0;
    if (name) showToast({ kind: 'ok', text: `Collecting into ${labelOf(name)}`, sub: `New saves go here from every app${h ? `. It stops after ${many(h, 'quiet hour')}` : ' until you stop it'}.`, action: 'Undo', act: () => { if (did) void api.undo(did); } });
    else if (was) showToast({ kind: 'info', text: `Stopped collecting into ${labelOf(was)}`, ms: 2600 });
  } catch (e) { showToast({ kind: 'bad', text: 'Couldn’t start collecting', sub: errText(e) }); }
}
function CollectButton({ name, showToast }: { name: string; showToast: Say }) {
  const on = currentColl() === name; useKeys();
  return (
    <Button variant={on ? 'default' : 'outline'} size='lg' className='rounded-full' aria-pressed={on} title={tip(on ? 'Stop collecting here' : 'Send every new save into this collection', 'collect')} onClick={() => collectInto(on ? null : name, showToast)}>
      <DropIcon data-icon='inline-start' /><span className='max-[900px]:sr-only'>{on ? 'Collecting here' : 'Collect here'}</span>
    </Button>
  );
}

// ---------------- what AI apps see ----------------
const ACCESS: [Access, string, string][] = [
  ['not_shared', 'Not shared', 'AI apps don’t see this collection.'],
  ['shared', 'Shared', 'AI apps see its saves. Masked ones stay hidden.'],
  ['private', 'Private', 'Its saves stay hidden from AI apps, also where they are in a shared collection.'],
];
const SAID: Record<Access, string> = { not_shared: 'Not shared', shared: 'Shared', private: 'Private' };
function AccessButton({ name, all, showToast }: { name: string; /** the saves, so the numbers follow them */ all: unknown; showToast: Say }) {
  const [open, setOpen] = React.useState(false), [n, setN] = React.useState<{ seen: number; hidden: number; private: number; elsewhere: number } | null>(null);
  const now = accessOf(name), own = infoOf(name).access, up = infoOf(name).parent, above = up ? accessOf(up) : null, locked = above === 'private';
  React.useEffect(() => { if (open) api.collections.shareCount(name).then(setN).catch(() => setN(null)); }, [open, name, all, now]);
  const set = async (a: Access | null) => {
    try { await api.collections.setAccess(name, a); const did = (await api.lastDid())?.id, is = a || above || 'not_shared'; showToast({ kind: 'ok', icon: is === 'private' ? 'lock' : undefined, text: `${labelOf(name)}: ${SAID[is]}`, sub: ACCESS.find(([k]) => k === is)![2], action: 'Undo', act: () => { if (did) void api.undo(did); } }); }
    catch (e) { showToast({ kind: 'bad', text: 'Couldn’t change that', sub: errText(e) }); }
  };
  const row = (key: string, on: boolean, t: string, d: string, go: () => void, off = false) => (
    <button key={key} type='button' role='radio' aria-checked={on} disabled={off} onClick={go} className='flex w-full items-start gap-3 rounded-xl px-2.5 py-2 text-left text-sm outline-none hover:bg-foreground/10 focus-visible:bg-foreground/10 disabled:pointer-events-none disabled:opacity-50'>
      <span className='min-w-0 flex-1'><span className='block font-medium leading-5'>{t}</span><span className='block leading-5 text-muted-foreground'>{d}</span></span>
      <span className='mt-0.5 w-4 flex-none'>{on && <CheckIcon className='size-4' />}</span>
    </button>
  );
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger render={<Button variant='outline' size='lg' className='rounded-full' title='What AI apps see of it' />}>
        {now === 'private' ? <PadlockIcon data-icon='inline-start' /> : <AiIcon data-icon='inline-start' />}<span className='max-[1180px]:sr-only'>AI apps: {SAID[now]}</span>
      </PopoverTrigger>
      <PopoverContent align='end' className='w-[320px] gap-0 rounded-2xl p-1' aria-label={`What AI apps see of ${labelOf(name)}`}>
        <div role='radiogroup' aria-label='AI apps'>
          {up && row('up', !own || locked, `Like ${labelOf(up)}`, `${SAID[above!]}, and it follows when that changes.`, () => set(null), locked)}
          {ACCESS.map(([k, t, d]) => row(k, !locked && own === k || (!own && !up && k === 'not_shared'), t, d, () => set(k), locked))}
        </div>
        <p role='status' className='m-0 border-t border-divider px-2.5 pb-2 pt-2.5 text-sm leading-5 text-muted-foreground'>
          {locked ? `${labelOf([...chainOf(name)].find((c) => infoOf(c).access === 'private') || up!)} is private, so everything inside it is too.`
            : !n ? ' ' : [`AI apps ${now === 'shared' ? '' : 'would '}${now === 'private' ? 'see nothing if it stays private; shared, they would see' : 'see'} ${many(n.seen, 'save')}.`, n.hidden && `${many(n.hidden, 'masked item')} ${n.hidden === 1 ? 'stays' : 'stay'} hidden.`, n.private && `${n.private} ${n.private === 1 ? 'is' : 'are'} in a private collection and ${n.private === 1 ? 'stays' : 'stay'} hidden.`, n.elsewhere && `${n.elsewhere} ${n.elsewhere === 1 ? 'is' : 'are'} also in other collections.`].filter(Boolean).join(' ')}
        </p>
      </PopoverContent>
    </Popover>
  );
}

// ---------------- beside and under the title ----------------
export type Part = 'saves' | 'boards' | 'notes';
export function CollectionSwitches({ name, all, showToast }: { name: string; all: unknown; showToast: Say }) {
  return <>{takes(name) && <CollectButton name={name} showToast={showToast} />}{name.startsWith('smart-') ? null : <AccessButton name={name} all={all} showToast={showToast} />}</>;
}
/** Its rule, and who made it, as a line under the title. */
export function CollectionLine({ name }: { name: string }) {
  const { rule, madeBy } = infoOf(name), by = appName(madeBy);
  if (!rule && !by) return null;
  return <p data-fold='move' className='m-0 -mt-2 flex items-center gap-2 text-sm text-muted-foreground'>{rule && <><FunnelIcon aria-hidden className='size-4 flex-none' /><span className='min-w-0 [overflow-wrap:anywhere]'>Fills itself: {ruleText(rule)}</span></>}{by && <span>{rule ? '· ' : ''}Made by {by}</span>}</p>;
}
export function CollectionParts({ name, part, onPart, n, hasInside, deep, onDeep }: { name: string; part: Part; onPart: (p: Part) => void; n: Record<Part, number>; /** there are smaller ones in it */ hasInside: boolean; deep: boolean; onDeep: (on: boolean) => void }) {
  const parts = (['saves', ...(BoardsTab && takes(name) ? ['boards' as const] : []), 'notes'] as Part[]);
  return (
    <div data-fold='move' className='flex flex-wrap items-center gap-x-5 gap-y-2'>
      <ToggleGroup aria-label={`What of ${labelOf(name)}`} value={[part]} onValueChange={(v: string[]) => { if (v[0]) onPart(v[0] as Part); }} spacing={0} pill='rounded-full bg-background shadow-sm' className='rounded-full bg-muted p-0.5'>
        {parts.map((p) => <ToggleGroupItem key={p} value={p} size='sm' className='rounded-full! gap-1.5 px-3.5 aria-pressed:shadow-none'>{{ saves: 'Saves', boards: 'Boards', notes: 'Notes' }[p]}<span className='text-xs tabular-nums text-muted-foreground'>{n[p]}</span></ToggleGroupItem>)}
      </ToggleGroup>
      {hasInside && !infoOf(name).project && <label className='flex items-center gap-2.5 text-sm text-muted-foreground'><Switch size='sm' checked={deep} onCheckedChange={onDeep} />Smaller collections</label>}
    </div>
  );
}
/** The boards of a collection, from the newest. The page itself is the board's own (BoardsTab.tsx). */
export const boardsIn = (lib: Library, name: string, deep: boolean): BoardItem[] => (lib.boards || []).filter((b) => b.collections.some((c) => (deep ? chainOf(c).includes(name) : c === name)));

// ---------------- where a save is ----------------
let collListener: ((c: string) => void) | null = null;
export const whenCollShown = (f: (c: string) => void) => { collListener = f; return () => { if (collListener === f) collListener = null; }; };
/** "In Launch and 2 more": opens the whole list, and each leads there. */
export function InLine({ names }: { names: string[] }) {
  const l = names.filter((c) => c !== UNSORTED); if (!l.length) return null;
  return (
    <Popover>
      <PopoverTrigger render={<button type='button' className='max-w-full self-start truncate rounded-full text-left text-xs text-muted-foreground outline-none transition-colors hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50' />}>In {labelOf(l[0])}{l.length > 1 && ` and ${l.length - 1} more`}</PopoverTrigger>
      <PopoverContent align='start' className='pd-thin max-h-72 w-64 gap-0 overflow-y-auto rounded-2xl p-1' aria-label='Collections it is in'>
        {l.map((c) => <button key={c} type='button' onClick={() => collListener?.(c)} className='flex min-h-9 w-full flex-none items-center gap-2.5 rounded-xl px-2.5 text-sm outline-none hover:bg-foreground/10 focus-visible:bg-foreground/10'><CollTile name={c} /><CollName name={c} className='min-w-0 flex-1' /></button>)}
      </PopoverContent>
    </Popover>
  );
}

// ---------------- taking something out that is on a board ----------------
export function RemoveAsk({ ask, onNo, onYes }: { ask: { n: number; boards: number } | null; onNo: () => void; onYes: () => void }) {
  const [was, setWas] = React.useState(ask); if (ask && ask !== was) setWas(ask); // what it said while it closes
  return (
    <Dialog open={!!ask} onOpenChange={(o) => { if (!o) onNo(); }}>
      <DialogContent showCloseButton={false} role='alertdialog' className='sm:max-w-[400px]'>
        <DialogHeader><DialogTitle className='text-xl font-semibold'>{was && was.n > 1 ? 'Remove these saves?' : 'Remove this save?'}</DialogTitle>
          <DialogDescription>{was && `${was.n > 1 ? 'They’re' : 'It’s'} on ${many(was.boards, 'board')} here. Remove ${was.n > 1 ? 'them' : 'it'} from ${was.boards === 1 ? 'that board' : 'them'} too?`}</DialogDescription></DialogHeader>
        <DialogFooter><Button variant='outline' size='lg' onClick={onNo}>Cancel</Button><Button size='lg' onClick={onYes}>Remove</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ---------------- renaming on the spot ----------------
export function RenameField({ name, className, onDone, showToast }: { name: string; className: string; /** back = with the keyboard, so the focus goes back */ onDone: (back: boolean) => void; showToast: Say }) {
  const [v, setV] = React.useState(() => labelOf(name)), over = React.useRef(false);
  const end = async (keep: boolean, back: boolean) => {
    if (over.current) return; over.current = true;
    const t = v.trim();
    if (keep && t && t !== labelOf(name)) try { await api.renameCollection(name, t); } catch (e) { showToast({ kind: 'bad', text: 'Couldn’t rename it', sub: errText(e) }); }
    onDone(back);
  };
  return <input autoFocus value={v} maxLength={60} aria-label={`New name for ${labelOf(name)}`} onFocus={(e) => e.target.select()} onChange={(e) => setV(e.target.value)} onBlur={() => end(true, false)}
    onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Enter' && !e.nativeEvent.isComposing) end(true, true); if (e.key === 'Escape') end(false, true); }} className={`min-w-0 border border-ring bg-background outline-none ring-3 ring-ring/50 ${className}`} />;
}

// ---------------- rules ----------------
const KIND: [string, string][] = [['picture', 'Picture'], ['video', 'Video'], ['sound', 'Sound'], ['link', 'Link'], ['colour', 'Colour'], ['text', 'Text'], ['note', 'Note']];
const day = (s: string) => new Date(s).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
function lineText(r: RuleLine): string {
  const not = 'is_not' in r, v = not ? r.is_not : 'is' in r ? r.is : '';
  switch (r.field) {
    case 'kind': return `${not ? 'not a' : 'is a'} ${v}`;
    case 'label': return `${not ? 'not labelled' : 'labelled'} “${v}”`;
    case 'collection': return `${not ? 'not in' : 'in'} ${labelOf(v)}`;
    case 'words': return `has the words “${r.contain}”`;
    case 'colour': return `a colour near ${r.near.toUpperCase()}`;
    case 'added_by': return v === 'user' ? 'added by you' : `added by ${appName(v)}`;
    default: return 'within_days' in r ? `saved in the last ${many(r.within_days, 'day')}` : 'before' in r ? `saved before ${day(r.before)}` : `saved since ${day((r as { after: string }).after)}`;
  }
}
/** "labelled “checkout” and saved in the last 365 days" */
export const ruleText = (rule: Rule) => rule.rules.map(lineText).join(rule.match === 'any' ? ' or ' : ', and ');

const FIELDS: [string, string, () => RuleLine][] = [
  ['kind', 'Kind', () => ({ field: 'kind', is: 'picture' })], ['label', 'Label', () => ({ field: 'label', is: '' })], ['collection', 'Collection', () => ({ field: 'collection', is: '' })],
  ['words', 'Words', () => ({ field: 'words', contain: '' })], ['colour', 'Colour', () => ({ field: 'colour', near: '#1e3a8a' })], ['saved', 'Saved', () => ({ field: 'saved', within_days: 30 })], ['added_by', 'Added by', () => ({ field: 'added_by', is: 'ai' })],
];
export const newRule = (): Rule => ({ match: 'all', rules: [{ field: 'label', is: '' }] });
/** Only lines with something in them, or null. */
export const ready = (rule: Rule): Rule | null => { const rules = rule.rules.filter((r) => !Object.values(r).some((v) => v === '' || v === 0)); return rules.length ? { ...rule, rules } : null; };

/** A small menu that shows what is picked. */
function Pick({ label, value, options, onPick }: { label: string; value: string; options: [string, string][]; onPick: (v: string) => void }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button variant='outline' className='h-9 min-w-0 flex-none rounded-full px-3 font-normal' aria-label={`${label}: ${options.find(([k]) => k === value)?.[1]}`} />}><span className='truncate'>{options.find(([k]) => k === value)?.[1]}</span><ChevronDownIcon className='size-3.5 text-muted-foreground' /></DropdownMenuTrigger>
      <DropdownMenuContent align='start' className='w-44'>{options.map(([k, t]) => <DropdownMenuItem key={k} onClick={() => onPick(k)}><span className='flex-1'>{t}</span>{k === value && <CheckIcon />}</DropdownMenuItem>)}</DropdownMenuContent>
    </DropdownMenu>
  );
}
export function RuleEditor({ rule, onRule, lib, labels }: { rule: Rule; onRule: (r: Rule) => void; lib: Library; labels: string[] }) {
  const list = React.useId(), set = (k: number, r: RuleLine) => onRule({ ...rule, rules: rule.rules.map((x, i) => (i === k ? r : x)) });
  const IS: [string, string][] = [['is', 'is'], ['is_not', 'isn’t']], WHEN: [string, string][] = [['within_days', 'in the last'], ['before', 'before'], ['after', 'since']];
  const today = new Date().toISOString().slice(0, 10);
  return (
    <div className='flex flex-col gap-2'>
      {rule.rules.length > 1 && <div className='flex items-center gap-2 text-sm text-muted-foreground'>Saves that match <Pick label='Match' value={rule.match} options={[['all', 'all of these'], ['any', 'any of these']]} onPick={(m) => onRule({ ...rule, match: m as Rule['match'] })} /></div>}
      {rule.rules.map((r, k) => {
        const op = 'is_not' in r ? 'is_not' : 'is', v = 'is_not' in r ? r.is_not : 'is' in r ? r.is : '', is = (o: string, val: string) => set(k, { field: r.field, [o]: val } as RuleLine);
        const when = 'within_days' in r ? 'within_days' : 'before' in r ? 'before' : 'after';
        return (
          <div key={k} role='group' aria-label={`Rule ${k + 1}`} className='flex min-w-0 items-center gap-1.5'>
            <Pick label='Look at' value={r.field} options={FIELDS.map(([f, t]) => [f, t])} onPick={(f) => { if (f !== r.field) set(k, FIELDS.find(([x]) => x === f)![2]()); }} />
            {(r.field === 'kind' || r.field === 'label' || r.field === 'collection') && <Pick label='How' value={op} options={IS} onPick={(o) => is(o, v)} />}
            {r.field === 'kind' && <Pick label='Kind' value={v} options={KIND} onPick={(x) => is(op, x)} />}
            {r.field === 'label' && <><Input list={list} value={v} aria-label='Label' placeholder='checkout' maxLength={24} className='h-9 min-w-0 flex-1' onChange={(e) => is(op, e.target.value)} /><datalist id={list}>{labels.slice(0, 50).map((t) => <option key={t} value={t} />)}</datalist></>}
            {r.field === 'collection' && <DropdownMenu>
              <DropdownMenuTrigger render={<Button variant='outline' className='h-9 min-w-0 flex-1 justify-start rounded-full px-3 font-normal' />}>{v ? <><CollTile name={v} /><span className='truncate'>{labelOf(v)}</span></> : <span className='text-muted-foreground'>Pick one</span>}</DropdownMenuTrigger>
              <DropdownMenuContent align='start' className='pd-thin max-h-72 w-56 overflow-y-auto'><CollSubs names={lib.collections.filter((c) => !infoOf(c).parent && takes(c))} art={(c) => <CollTile name={c} />} onPick={(c) => is(op, c)} /></DropdownMenuContent>
            </DropdownMenu>}
            {r.field === 'words' && <Input value={r.contain} aria-label='Words' placeholder='in the title, text or comments' maxLength={200} className='h-9 min-w-0 flex-1' onChange={(e) => set(k, { field: 'words', contain: e.target.value })} />}
            {r.field === 'colour' && <Popover>
              <PopoverTrigger render={<Button variant='outline' className='h-9 rounded-full px-3 font-mono text-xs' aria-label={`Near ${r.near}`} />}><span className='size-4 rounded-full ring-1 ring-foreground/15' style={{ background: r.near }} />{r.near.toUpperCase()}</PopoverTrigger>
              <PopoverContent align='start' className='w-[272px]' aria-label='Near which colour'><ColourPick value={r.near} onValue={(h) => set(k, { field: 'colour', near: h.slice(0, 7) })} ready={HUES} /></PopoverContent>
            </Popover>}
            {r.field === 'saved' && <><Pick label='When' value={when} options={WHEN} onPick={(w) => set(k, w === 'within_days' ? { field: 'saved', within_days: 30 } : ({ field: 'saved', [w]: today } as RuleLine))} />
              {'within_days' in r ? <><Input type='number' min={1} max={36500} value={r.within_days || ''} aria-label='Days' className='h-9 w-20' onChange={(e) => set(k, { field: 'saved', within_days: Math.max(0, Math.round(+e.target.value)) })} /><span className='text-sm text-muted-foreground'>days</span></>
                : <Input type='date' value={('before' in r ? r.before : (r as { after: string }).after).slice(0, 10)} aria-label='Day' className='h-9 w-40' onChange={(e) => { if (e.target.value) set(k, { field: 'saved', [when]: e.target.value } as RuleLine); }} />}</>}
            {r.field === 'added_by' && <Pick label='Who' value={v} options={[['ai', 'any AI app'], ['user', 'you'], ...(v !== 'ai' && v !== 'user' ? [[v, appName(v)] as [string, string]] : [])]} onPick={(x) => set(k, { field: 'added_by', is: x })} />}
            {rule.rules.length > 1 && <Button variant='ghost' size='icon-sm' className='ml-auto flex-none rounded-full text-muted-foreground' aria-label={`Remove rule ${k + 1}`} title='Remove' onClick={() => onRule({ ...rule, rules: rule.rules.filter((_, i) => i !== k) })}><CloseIcon /></Button>}
          </div>
        );
      })}
      {rule.rules.length < 8 && <Button variant='ghost' className='h-8 self-start rounded-full px-3 text-muted-foreground' onClick={() => onRule({ ...rule, rules: [...rule.rules, { field: 'saved', within_days: 30 }] })}><AddIcon data-icon='inline-start' />Add a rule</Button>}
    </div>
  );
}
export const moveHint = () => `Enter moves, ${said('Ctrl+Enter')} adds it there as well`;
