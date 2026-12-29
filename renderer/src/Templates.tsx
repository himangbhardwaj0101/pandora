// Starter templates (Himang, 2026-12-29): pick what you collect, and it becomes a project with collections and
// sub-collections in it. Before it is added, everything can be changed: its name, the colours, what comes along, and
// what is missing. The last step of the first setup and the Collections page use the same cards and the same window.
import * as React from 'react';
import { errText, infoOf, labelOf, api, type Library, type ProjectSpec } from './api';
import { ColourPick } from './ColourPick';
import { Folder, useFan } from './Folder';
import { AddIcon, CheckIcon, ChevronLeftIcon } from './icons';
import { glow, stepped, TINTS } from './tint';
import { drawing } from './templateArt';
import { TEMPLATES, type Template } from './templateList';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';

const papersOf = (t: Template) => t.art.map((a) => ({ art: drawing(a) }));
const many = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`;
const low = (s: string) => s.trim().toLowerCase();
const RING = 'outline-none focus-visible:ring-3 focus-visible:ring-ring/50';

const Added = ({ children = 'Added' }: { children?: React.ReactNode }) => <span className='absolute right-2.5 top-2.5 flex h-6.5 items-center gap-1.5 rounded-full bg-primary px-2.5 text-xs font-medium text-primary-foreground'><CheckIcon className='size-3' />{children}</span>;

export function TemplateCard({ t, added, onPick }: { t: Template; added: boolean; onPick: (t: Template) => void }) {
  const fan = useFan(() => onPick(t)), papers = React.useMemo(() => papersOf(t), [t]);
  return (
    <button type='button' {...fan} className={`pd-fold-on relative flex w-full min-w-0 flex-col overflow-hidden rounded-[20px] border border-foreground/10 bg-card text-left transition-colors hover:bg-accent ${RING}`}>
      <Folder wide color={t.color} papers={papers} />
      <span className='px-4 text-[15px] font-semibold leading-5'>{t.name}</span>
      <span className='px-4 pb-3.5 pt-0.5 text-[13px] leading-[18px] text-muted-foreground'>{t.line}</span>
      {added && <Added />}
    </button>
  );
}

/** The folder on "Start from a template". */
export const TemplateFace = () => { const papers = React.useMemo(() => papersOf(TEMPLATES[0]), []); return <Folder wide color={TEMPLATES[0].color} papers={papers} />; };

/** The first five, and a way to the rest: the last step of the setup. */
export function TemplatesStep({ added, onPick, onMore }: { added: string[]; onPick: (t: Template) => void; onMore: () => void }) {
  const rest = TEMPLATES.slice(5), more = rest.filter((t) => added.includes(t.id)).length;
  return (
    <div className='grid w-full grid-cols-[repeat(auto-fit,minmax(200px,1fr))] gap-3'>
      {TEMPLATES.slice(0, 5).map((t) => <TemplateCard key={t.id} t={t} added={added.includes(t.id)} onPick={onPick} />)}
      <button type='button' onClick={onMore} className={`relative flex min-h-[120px] flex-col items-center justify-center gap-2 rounded-[20px] border border-dashed border-foreground/20 text-sm font-medium text-muted-foreground transition-colors hover:border-foreground/35 hover:text-foreground ${RING}`}>
        <AddIcon className='size-4' />{rest.length} more
        {more > 0 && <Added>{more} added</Added>}
      </button>
    </div>
  );
}

// ---------------- the window ----------------
type Row = { name: string; on: boolean; color?: string; eg: string[]; inside: { name: string; on: boolean }[] };
/** open: every template, or one of them. names: projects that are there already. */
export function TemplatesDialog({ open, onOpen, names, added, onAdd, container }: {
  open: 'all' | Template | null; onOpen: (o: 'all' | Template | null) => void; names: string[]; added: string[];
  onAdd: (spec: ProjectSpec) => Promise<void>; container?: React.RefObject<HTMLElement | null>;
}) {
  const [last, setLast] = React.useState(open); if (open && open !== last) setLast(open); // stays while the window closes
  const at = open || last;
  return (
    <Dialog open={!!open} onOpenChange={(o) => { if (!o) onOpen(null); }}>
      <DialogContent container={container} className={`flex flex-col gap-0 overflow-hidden p-0 sm:max-w-[min(1000px,calc(100%-2rem))] ${at === 'all' ? '' : 'h-[700px]'}`}>
        {at === 'all' ? <>
          <DialogHeader className='flex-none px-6 pb-4 pt-5 pr-16'>
            <DialogTitle className='text-xl font-semibold'>Start from a template</DialogTitle>
            <DialogDescription>Each one becomes a project with its own collections. You choose which ones to keep.</DialogDescription>
          </DialogHeader>
          <div className='pd-thin grid auto-rows-max min-h-0 flex-1 grid-cols-[repeat(auto-fill,minmax(168px,1fr))] gap-3 overflow-y-auto px-6 pb-6 pt-1'>
            {TEMPLATES.map((t) => <TemplateCard key={t.id} t={t} added={added.includes(t.id)} onPick={onOpen} />)}
          </div>
        </> : at && <Customise key={at.id} t={at} names={names} onBack={() => onOpen('all')} onClose={() => onOpen(null)} onAdd={onAdd} />}
      </DialogContent>
    </Dialog>
  );
}

function Swatches({ value, onValue, label, children }: { value: string | undefined; onValue: (hex: string) => void; label: string; children?: React.ReactNode }) {
  const mine = !!value && !TINTS.some(([, h]) => h === value);
  const one = `flex size-8 items-center justify-center rounded-full ring-foreground/70 ${RING}`;
  return (
    <div role='group' aria-label={label} className='-ml-1 flex flex-wrap items-center gap-x-1.5 gap-y-1'>
      {TINTS.map(([n, h]) => <button key={h} type='button' aria-pressed={value === h} aria-label={n} title={n} onClick={() => onValue(h)} className={`${one} aria-pressed:ring-2 aria-pressed:ring-inset`}><span className='size-5 rounded-full' style={{ background: glow(h) }} /></button>)}
      <Popover>
        <PopoverTrigger render={<button type='button' aria-label={mine ? `Your own colour, ${value}` : 'Any other colour'} title='Any other colour' data-on={mine ? '' : undefined} className={`${one} data-on:ring-2 data-on:ring-inset`}><span className={`size-5 rounded-full ${mine ? '' : 'pd-cp-any'}`} style={mine ? { background: glow(value!) } : undefined} /></button>} />
        <PopoverContent align='start' className='w-[272px]' aria-label='Any other colour'><ColourPick value={value || TINTS[0][1]} onValue={onValue} ready={TINTS} fromScreen={api.mneme?.pick} /></PopoverContent>
      </Popover>
      {children}
    </div>
  );
}

// A box to type a name in. Enter keeps it and leaves the box open for the next one.
function Typing({ label, onDone, onStop, wide = false }: { label: string; onDone: (name: string) => string; onStop: () => void; wide?: boolean }) {
  const [v, setV] = React.useState(''), [err, setErr] = React.useState('');
  const keep = () => { const e = v.trim() ? onDone(v.trim()) : ''; setErr(e); if (!e) setV(''); return !e; };
  return (
    <span className='flex min-w-0 flex-wrap items-center gap-2'>
      <input autoFocus value={v} maxLength={40} aria-label={label} placeholder={`${label}, then Enter`} aria-invalid={!!err}
        onChange={(e) => { setV(e.target.value); setErr(''); }} onBlur={() => { if (keep()) onStop(); }}
        onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); if (v.trim()) keep(); else onStop(); } else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); onStop(); } }}
        className={`${wide ? 'h-9 w-64' : 'h-[30px] w-44'} max-w-full rounded-full border border-ring/70 bg-foreground/5 px-3 text-[13px] outline-none placeholder:text-muted-foreground`} />
      {err && <span role='alert' className='text-[13px] text-destructive'>{err}</span>}
    </span>
  );
}

const Box = ({ on }: { on: boolean }) => <span aria-hidden className={`flex size-[18px] flex-none items-center justify-center rounded-md ${on ? 'bg-primary text-primary-foreground' : 'border border-input'}`}>{on && <CheckIcon className='size-3' />}</span>;

function Customise({ t, names, onBack, onClose, onAdd }: { t: Template; names: string[]; onBack: () => void; onClose: () => void; onAdd: (spec: ProjectSpec) => Promise<void> }) {
  const has = (n: string) => names.some((x) => low(x) === low(n));
  const [name, setName] = React.useState(() => { let n = t.name, k = 2; while (has(n)) n = `${t.name} ${k++}`; return n; });
  const [color, setColor] = React.useState(t.color);
  const [rows, setRows] = React.useState<Row[]>(() => t.inside.map((c) => ({ name: c.name, on: true, eg: c.eg, inside: c.inside.map((n) => ({ name: n, on: true })) })));
  const [tint, setTint] = React.useState<number | null>(null), [typing, setTyping] = React.useState<number | 'new' | null>(null);
  const [busy, setBusy] = React.useState(false), [err, setErr] = React.useState('');
  const list = React.useRef<HTMLDivElement>(null);
  const put = (i: number, r: Partial<Row>) => setRows((l) => l.map((x, k) => (k === i ? { ...x, ...r } : x)));
  const kept = rows.filter((r) => r.on), inside = kept.reduce((n, r) => n + r.inside.filter((s) => s.on).length, 0);
  const bad = !name.trim() ? 'The project needs a name.' : has(name) ? `You already have a project called “${name.trim()}”.` : err;
  const papers = React.useMemo(() => papersOf(t), [t]);
  const add = async () => {
    if (bad || !kept.length || busy) return;
    setBusy(true);
    try { await onAdd({ name: name.trim(), project: t.id, color, inside: kept.map((r) => ({ name: r.name, color: r.color, inside: r.inside.filter((s) => s.on).map((s) => s.name) })) }); onClose(); }
    catch (e) { setErr(errText(e)); setBusy(false); }
  };
  const chip = `flex h-[30px] items-center gap-1.5 rounded-full border px-3 text-[13px] transition-colors ${RING}`;
  return (
    <>
      <DialogHeader className='flex-none flex-row items-center gap-2 px-4 pb-3.5 pt-5 pr-16'>
        <Button variant='ghost' size='icon' className='rounded-full text-muted-foreground' aria-label='All templates' title='All templates' onClick={onBack}><ChevronLeftIcon /></Button>
        <DialogTitle className='min-w-0 truncate text-xl font-semibold'>{t.name}</DialogTitle>
        <DialogDescription className='sr-only'>Choose what comes along, then add the project.</DialogDescription>
      </DialogHeader>
      <div className='pd-thin grid min-h-0 flex-1 border-t border-divider max-md:overflow-y-auto md:grid-cols-[290px_minmax(0,1fr)]'>
        <div className='pd-thin flex flex-col gap-[18px] border-divider p-6 md:overflow-y-auto md:border-r'>
          <div className='overflow-hidden rounded-[20px] border border-foreground/10 bg-card max-md:hidden'><Folder wide color={color} papers={papers} /><p className='m-0 px-4 pb-3.5 pt-1 text-[13px] leading-[18px]'>{t.line}</p></div>
          <div className='flex flex-col gap-2'><label htmlFor='t-name' className='text-sm font-medium'>Project name</label>
            <Input id='t-name' value={name} maxLength={40} autoComplete='off' aria-invalid={!!bad} onChange={(e) => { setName(e.target.value); setErr(''); }} onKeyDown={(e) => { if (e.key === 'Enter') void add(); }} className='h-10' /></div>
          <div className='flex flex-col gap-2'><span className='text-sm font-medium'>Colour</span><Swatches label='Colour of the project' value={color} onValue={setColor} /></div>
          <p className='m-0 rounded-2xl bg-foreground/5 px-3.5 py-3 text-[13px] leading-[19px] text-foreground/80'><span className='block font-medium text-foreground'>Not sure where something goes?</span>{t.rule}</p>
        </div>
        <div ref={list} role='group' aria-label='Collections in the project' className='pd-thin min-h-0 px-6 pb-6 pt-2 md:overflow-y-auto'>
          {rows.map((r, i) => {
            const mid = r.color || stepped(color, Math.max(0, r.on ? kept.indexOf(r) : i));
            return (
              <div key={r.name} className='border-b border-divider py-4'>
                <div className='flex items-center gap-2'>
                  <button type='button' role='checkbox' aria-checked={r.on} onClick={() => put(i, { on: !r.on })} className={`flex min-w-0 flex-1 items-center gap-3 rounded-lg text-left text-[15px] font-medium ${RING}`}><Box on={r.on} /><span className='truncate'>{r.name}</span></button>
                  <button type='button' aria-expanded={tint === i} aria-label={`Colour of ${r.name}`} title='Colour' onClick={() => setTint(tint === i ? null : i)} className={`-my-1.5 flex size-8 flex-none items-center justify-center rounded-full transition-colors hover:bg-foreground/8 aria-expanded:bg-foreground/8 ${RING}`}><span className='size-3.5 rounded-full' style={{ background: glow(mid, color) }} /></button>
                </div>
                {tint === i && <div className='pt-2.5 sm:pl-[30px]'><Swatches label={`Colour of ${r.name}`} value={r.color} onValue={(h) => put(i, { color: h })}>{r.color && <Button variant='ghost' size='sm' className='rounded-full text-muted-foreground' onClick={() => put(i, { color: undefined })}>Match project</Button>}</Swatches></div>}
                {r.eg.length > 0 && <p className={`m-0 pt-0.5 text-[13px] leading-5 text-muted-foreground sm:pl-[30px] ${r.on ? '' : 'opacity-50'}`}>{r.eg.join(' · ')}</p>}
                <div className='flex flex-wrap gap-1.5 pt-2.5 sm:pl-[30px]'>
                  {r.inside.map((s, j) => (
                    <button key={s.name} type='button' role='checkbox' aria-checked={s.on && r.on} onClick={() => put(i, { on: true, inside: r.inside.map((x, k) => (k === j ? { ...x, on: r.on ? !x.on : true } : x)) })}
                      className={`${chip} ${s.on ? 'border-transparent bg-secondary hover:bg-foreground/14' : 'border-dashed border-foreground/20 text-muted-foreground hover:text-foreground'} ${r.on ? '' : 'opacity-50'}`}>{s.on ? <CheckIcon className='size-3' /> : <AddIcon className='size-3' />}{s.name}</button>
                  ))}
                  {typing === i ? <Typing label='Name' onStop={() => setTyping((x) => (x === i ? null : x))} onDone={(n) => { if (r.inside.some((s) => low(s.name) === low(n))) return `“${n}” is already in ${r.name}.`; put(i, { on: true, inside: [...r.inside, { name: n, on: true }] }); return ''; }} />
                    : <button type='button' onClick={() => setTyping(i)} aria-label={`Add your own to ${r.name}`} className={`${chip} border-foreground/12 text-muted-foreground hover:text-foreground`}><AddIcon className='size-3' />Add your own</button>}
                </div>
              </div>
            );
          })}
          <div className='flex min-h-13 items-center pt-2'>
            {typing === 'new' ? <Typing wide label='Name of the collection' onStop={() => setTyping((x) => (x === 'new' ? null : x))} onDone={(n) => { if (rows.some((x) => low(x.name) === low(n))) return `“${n}” is already in this project.`; setRows((l) => [...l, { name: n, on: true, eg: [], inside: [] }]); requestAnimationFrame(() => list.current?.scrollTo({ top: 1e6 })); return ''; }} />
              : <button type='button' onClick={() => setTyping('new')} className={`flex h-9 items-center gap-3 rounded-full pr-3 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground ${RING}`}><AddIcon className='size-[18px]' />Add your own collection</button>}
          </div>
        </div>
      </div>
      <div className='flex flex-none flex-wrap items-center gap-2.5 border-t border-divider py-3.5 pl-6 pr-5'>
        <span role={bad ? 'alert' : undefined} className={`min-w-0 flex-1 text-sm ${bad ? 'text-destructive' : 'text-muted-foreground'}`}>{bad || (kept.length ? `${many(kept.length, 'collection')}${inside ? `, with ${inside} inside` : ''}` : 'Nothing ticked yet')}</span>
        <Button variant='outline' size='lg' onClick={onClose}>Cancel</Button>
        <Button size='lg' disabled={!!bad || !kept.length || busy} onClick={add}>Add project</Button>
      </div>
    </>
  );
}

/** The projects a library has, by the name people see, and the templates they came from. */
export const projectsIn = (lib: Library) => { const p = lib.collections.filter((c) => infoOf(c).project); return { names: p.map(labelOf), from: p.map((c) => infoOf(c).project!) }; };
