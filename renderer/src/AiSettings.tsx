// Settings, AI apps: whether AI apps may use Pandora, which ones, what they can see, and what they did.
import * as React from 'react';
import { announce } from './announce';
import { api, errText, infoOf, labelOf, type Access, type AiAct, type AiLevel, type AiState, type CollRow } from './api';
import { CollTile } from './CollectionPicker';
import { ChevronDownIcon, CopyIcon, UndoIcon } from './icons';
import { MAC } from './os';
import { copyText } from './pieces';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuCheckboxItem, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Switch } from '@/components/ui/switch';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import type { ToastFn } from './screens';

const LEVELS: [AiLevel, string, string][] = [['look', 'Look only', 'Search and read'], ['add', 'Look and add', 'Also add, label, write notes and make boards'], ['ask', 'Look, add and ask', 'Also move, merge and trash, and you say yes each time']];
const ACCESS: [Access, string, string][] = [['shared', 'Shared', 'AI apps can see what is in it'], ['not_shared', 'Not shared', 'They can’t see it'], ['private', 'Private', 'Never, even when a save is in a shared one too']];
const n = (k: number, one: string) => `${k} ${one}${k === 1 ? '' : 's'}`;

/** An AI app, as a round letter: Pandora has no logos of other companies. */
export function AppFace({ name, className = '' }: { name: string; className?: string }) {
  return <span aria-hidden className={`flex size-9 flex-none items-center justify-center rounded-full bg-muted font-heading text-sm font-semibold ${className}`}>{[...name][0]?.toUpperCase()}</span>;
}
/** What the small message says after something was taken back. */
export function saidUndone(r: { done: number; kept: { title: string }[] }): Parameters<ToastFn>[0] {
  if (!r.done) return { kind: 'info', text: 'There was nothing left to undo' };
  const k = r.kept.map((x) => `“${x.title}”`);
  return { kind: 'ok', text: r.done > 1 ? `Undid ${r.done} changes` : 'Undone', sub: k.length ? `Kept, because you changed ${k.length > 1 ? 'them' : 'it'} since: ${k.slice(0, 3).join(', ')}${k.length > 3 ? ` and ${k.length - 3} more` : ''}` : undefined, ms: k.length ? 9000 : 3000 };
}
const ago = (iso: string) => { const d = new Date(iso), today = new Date(), t = d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' }), y = new Date(today.getTime() - 86400000); return d.toDateString() === today.toDateString() ? `today at ${t}` : d.toDateString() === y.toDateString() ? `yesterday at ${t}` : `${d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' })} at ${t}`; };

function Pick<T extends string>({ value, of, label, onPick, children }: { value: T; of: [T, string, string][]; label: string; onPick: (v: T) => void; children?: React.ReactNode }) {
  const [open, setOpen] = React.useState(false);
  return (
    <DropdownMenu open={open} onOpenChange={setOpen}>
      <DropdownMenuTrigger render={<Button variant='outline' className='flex-none rounded-full' aria-label={`${label}: ${of.find((o) => o[0] === value)?.[1]}`} />}>{of.find((o) => o[0] === value)?.[1]}<ChevronDownIcon data-icon='inline-end' /></DropdownMenuTrigger>
      <DropdownMenuContent align='end' className='w-72'><DropdownMenuGroup>
        {of.map(([v, name, sub]) => <DropdownMenuCheckboxItem key={v} checked={v === value} onCheckedChange={() => { setOpen(false); if (v !== value) onPick(v); }}><span className='flex flex-col'><span>{name}</span><span className='text-xs leading-4 text-muted-foreground'>{sub}</span></span></DropdownMenuCheckboxItem>)}
      </DropdownMenuGroup>{children}</DropdownMenuContent>
    </DropdownMenu>
  );
}

type Draw = { group: (children: React.ReactNode, title?: string) => React.ReactNode; row: (t: string, d: React.ReactNode, control: React.ReactNode, id?: string) => React.ReactNode };
export function AiSettings({ group, row, showToast }: Draw & { showToast: ToastFn }) {
  const [s, setS] = React.useState<AiState | null>(null), [colls, setColls] = React.useState<CollRow[]>([]), [busy, setBusy] = React.useState(false);
  const readColls = () => void api.collections.list().then((l) => setColls(l.filter((c) => infoOf(c.id).name))).catch(() => {});
  React.useEffect(() => {
    void api.ai.state().then(setS); readColls();
    const a = api.ai.onEvent((e) => { if (e.type !== 'seen') void api.ai.state().then(setS); }), b = api.onChange((c) => { if (c.type === 'collections') readColls(); }); return () => { a(); b(); };
  }, []);
  const fail = (e: unknown) => showToast({ kind: 'bad', text: 'That didn’t work', sub: errText(e) });
  if (!s) return null;
  const set = (p: Partial<Pick<AiState, 'on' | 'unsorted'>>) => void api.ai.set(p).then(setS, fail);
  const copy = (what: 'json' | 'command', text: string, sub: string) => void api.ai.setup().then((x) => { copyText(x[what]); showToast({ kind: 'ok', text, sub, ms: 6000 }); }, fail);
  const claude = async () => { setBusy(true); try { const r = await api.ai.claude(); showToast(r.opened ? { kind: 'ok', text: 'Claude is opening', sub: 'Press Install there. Then ask it something about your saves.', ms: 9000 } : { kind: 'info', text: 'Saved “Pandora for Claude” in your Downloads', sub: 'Open it with Claude’s desktop app, and press Install there.', ms: 12000 }); } catch (e) { fail(e); } setBusy(false); };
  const shared = colls.filter((c) => c.access === 'shared').length;
  return <>
    {group(row('Let AI apps use Pandora', 'Apps like Claude and Cursor can search what you share, and nothing else. What they read goes to the company behind that app.', <Switch id='st-ai' checked={s.on} onCheckedChange={(v) => set({ on: v })} />, 'st-ai'))}
    {s.on && <>
      {group(<>
        {row('Claude', 'Makes a small file and opens it with Claude’s desktop app. Press Install there.', <Button className='rounded-full' disabled={busy} onClick={() => void claude()}>Add to Claude</Button>)}
        {row('Claude Code', `Paste this command in ${MAC ? 'Terminal' : 'a terminal'}.`, <Button variant='outline' className='rounded-full' onClick={() => copy('command', 'Command copied', 'Paste it in a terminal, then start Claude Code.')}><CopyIcon data-icon='inline-start' />Copy command</Button>)}
        {row('Cursor and others', 'Goes in the app’s own MCP settings.', <Button variant='outline' className='rounded-full' onClick={() => copy('json', 'Settings copied', 'In Cursor: Settings, MCP, Add new server.')}><CopyIcon data-icon='inline-start' />Copy settings</Button>)}
      </>, 'Connect an app')}
      {group(s.apps.length ? s.apps.map((a) => (
        <div key={a.key} className='flex min-h-16 items-center gap-3 px-4 py-3'>
          <AppFace name={a.name} />
          <div className='flex min-w-0 flex-1 flex-col gap-0.5'><span className='truncate text-sm font-medium leading-5'>{a.name}</span><span className='text-sm leading-5 text-muted-foreground'>{a.here ? 'Connected now' : a.lastUsedAt ? `Last used ${ago(a.lastUsedAt)}` : 'Not used yet'}</span></div>
          <Pick value={a.level} of={LEVELS} label={`What ${a.name} may do`} onPick={(v) => void api.ai.level(a.key, v).then(setS, fail)}>
            <DropdownMenuSeparator /><DropdownMenuItem variant='destructive' onClick={() => void api.ai.disconnect(a.key).then((x) => { setS(x); showToast({ kind: 'ok', text: `${a.name} is disconnected`, sub: 'What it added stays. It has to ask again to come back.' }); }, fail)}>Disconnect</DropdownMenuItem>
          </Pick>
        </div>)) : <p className='m-0 px-4 py-4 text-sm leading-5 text-muted-foreground'>None yet. An app asks you here the first time it wants in.</p>, 'Connected apps')}
      {group(<>
        {row('Saves in no collection', 'Share what is in Unsorted.', <Switch id='st-ai-un' checked={s.unsorted} onCheckedChange={(v) => set({ unsorted: v })} />, 'st-ai-un')}
        <div data-setting='Shared collections' className='flex max-h-[420px] flex-col overflow-y-auto py-1.5'>
          {colls.map((c) => <Coll key={c.id} c={c} onPick={(v) => void api.collections.setAccess(c.id, v).then(() => { readColls(); announce(`${c.name}: ${ACCESS.find((x) => x[0] === v)![1]}`); }, fail)} />)}
          {!colls.length && <p className='m-0 px-4 py-2.5 text-sm text-muted-foreground'>You have no collections yet.</p>}
        </div>
      </>, `What they can see${colls.length ? ` · ${shared ? `${n(shared, 'collection')} shared` : 'nothing shared yet'}` : ''}`)}
      <p className='m-0 -mt-2 px-4 text-sm leading-5 text-muted-foreground'>Masked saves, your clipboard and your settings are never shared.</p>
    </>}
    <Activity group={group} showToast={showToast} />
  </>;
}

function Coll({ c, onPick }: { c: CollRow; onPick: (v: Access) => void }) {
  const [count, setCount] = React.useState<{ seen: number; hidden: number } | null>(null), deep = Math.min(4, chainLength(c.id));
  React.useEffect(() => { let on = true; if (c.access === 'shared') void api.collections.shareCount(c.id).then((x) => { if (on) setCount(x); }).catch(() => {}); else setCount(null); return () => { on = false; }; }, [c.access, c.all, c.id]);
  return (
    <div className='flex min-h-11 items-center gap-2.5 py-1 pr-4' style={{ paddingLeft: 16 + deep * 20 }}>
      <CollTile name={c.id} /><span className='min-w-0 truncate text-sm'>{labelOf(c.id)}</span>
      <span className='min-w-0 flex-1 truncate text-sm text-muted-foreground'>{count ? `${n(count.seen, 'save')}${count.hidden ? `, ${count.hidden} hidden` : ''}` : ''}</span>
      <Pick value={c.access} of={ACCESS} label={`${labelOf(c.id)} for AI apps`} onPick={onPick} />
    </div>
  );
}
const chainLength = (id: string) => { let k = 0; for (let up = infoOf(id).parent; up && k < 5; up = infoOf(up).parent) k++; return k; };

const PAGE = 120;
function Activity({ group, showToast }: Pick2) {
  const [rows, setRows] = React.useState<AiAct[] | null>(null), [all, setAll] = React.useState(false), [end, setEnd] = React.useState(false);
  const read = () => void api.ai.activity({ limit: PAGE }).then((l) => { setRows(l); setEnd(l.length < PAGE); }).catch(() => setRows([]));
  React.useEffect(() => { read(); return api.ai.onEvent((e) => { if (e.type === 'did') read(); }); }, []);
  if (!rows?.length) return null;
  const undo = (p: Promise<{ done: number; kept: { id: string; title: string }[] }>) => void p.then((r) => { showToast(saidUndone(r)); read(); }, (e) => showToast({ kind: 'bad', text: 'Couldn’t undo that', sub: errText(e) }));
  const shown = rows.filter((r) => all || r.canUndo || r.undone), by: [string, AiAct[]][] = [];
  for (const r of shown) { const last = by[by.length - 1]; if (last && last[0] === r.session) last[1].push(r); else by.push([r.session, [r]]); }
  return (
    <div data-setting='Activity' className='flex flex-col gap-2'>
      <div className='flex items-center justify-between gap-3 pl-4'>
        <h2 className='m-0 text-[13px] font-medium leading-5 text-muted-foreground'>Activity, the last 90 days</h2>
        <ToggleGroup aria-label='What to show' value={[all ? 'all' : 'done']} onValueChange={(v: string[]) => { if (v[0]) setAll(v[0] === 'all'); }} spacing={0} pill='rounded-full bg-background shadow-sm' className='flex-none rounded-full bg-muted p-1'>
          {[['done', 'Changes'], ['all', 'Everything']].map(([v, label]) => <ToggleGroupItem key={v} value={v} size='sm' className='rounded-full! px-3.5 aria-pressed:bg-transparent'>{label}</ToggleGroupItem>)}
        </ToggleGroup>
      </div>
      {!by.length && group(<p className='m-0 px-4 py-4 text-sm leading-5 text-muted-foreground'>AI apps only looked. Nothing was changed.</p>)}
      {by.map(([session, l]) => <React.Fragment key={session + l[0].id}>{group(<>
        <div className='flex min-h-14 items-center gap-3 px-4 py-2.5'><AppFace name={l[0].name} className='size-7! text-xs!' />
          <span className='min-w-0 flex-1 truncate text-sm'><span className='font-medium'>{l[0].name}</span><span className='text-muted-foreground'>, {ago(l[0].at)}</span></span>
          {l.filter((r) => r.canUndo).length > 1 && <Button variant='outline' size='sm' className='rounded-full' onClick={() => undo(api.ai.undoSession(session))}><UndoIcon data-icon='inline-start' />Undo this session</Button>}</div>
        <ul className='m-0 flex list-none flex-col p-0 py-1.5'>{l.map((r) => (
          <li key={r.id} className='flex min-h-9 items-center gap-3 px-4 text-sm'><span className='w-[68px] flex-none whitespace-nowrap tabular-nums text-muted-foreground'>{new Date(r.at).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })}</span>
            <span className={`min-w-0 flex-1 truncate ${r.undone ? 'text-muted-foreground line-through' : ''}`} title={r.summary}>{r.summary}</span>
            {r.items.length === 1 && !r.undone && <Button variant='ghost' size='sm' className='rounded-full text-muted-foreground' onClick={() => void api.openGallery(r.items[0])}>Open</Button>}
            {r.canUndo ? <Button variant='ghost' size='sm' className='rounded-full text-muted-foreground' aria-label={`Undo: ${r.summary}`} onClick={() => undo(api.ai.undo(r.id))}>Undo</Button> : r.undone ? <span className='pr-3 text-xs text-muted-foreground'>Undone</span> : null}</li>))}</ul>
      </>)}</React.Fragment>)}
      {!end && <Button variant='ghost' className='self-center rounded-full' onClick={() => void api.ai.activity({ limit: PAGE, before: rows[rows.length - 1].n }).then((l) => { setRows([...rows, ...l]); setEnd(l.length < PAGE); })}>Show older</Button>}
    </div>
  );
}
type Pick2 = { group: Draw['group']; showToast: ToastFn };
