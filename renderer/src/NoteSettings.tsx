// Settings, Notes: how a note looks and how it feels to write. A small note under Dial or Bar wears every choice at once.
import { os } from './os';
import * as React from 'react';
import { Reorder } from 'motion/react';
import { announce } from './announce';
import { ColourPick } from './ColourPick';
import { AddIcon, CheckIcon } from './icons';
import { inOrder, movedTools, setNotePrefs, shownTools, TOOL_IDS, useNotePrefs, type First, type NotePrefs, type ToolId } from './noteprefs';
import { Marked, TickBox } from './NoteCard';
import { BAR, BAR_BUTTON, BarLine, lineBefore, TOOLS } from './NoteParts';
import { Dial, type HeadSize } from './Dial';
import { bare, isMarked, TINTS, toggleMark, type BlockKind } from './notes';
import { KINDS, quietNow, setQuiet, watchQuiet } from './secrets';
import type { SecretKind } from './api';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Switch } from '@/components/ui/switch';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';

const COLOURS: [string, string][] = Object.entries(TINTS).map(([k, c]) => [k[0].toUpperCase() + k.slice(1), c]);
const OFFERED = (Object.keys(KINDS) as SecretKind[]).filter((k) => KINDS[k].many);
const LIST = [{ t: 'Pick a cover', done: false }, { t: 'Record the sidebar', done: true }, { t: 'Write ==three lines==', done: false }];

function Pick<K extends 'size' | 'font' | 'done' | 'style'>({ name, k, of }: { name: string; k: K; of: [NotePrefs[K], string][] }) {
  const p = useNotePrefs();
  return (
    <ToggleGroup aria-label={name} value={[p[k]]} onValueChange={(v: string[]) => { if (v[0]) setNotePrefs({ [k]: v[0], ...(k === 'style' ? { bar: true } : {}) } as Partial<NotePrefs>); }} spacing={0} pill='rounded-full bg-background shadow-sm' className='flex-none rounded-full bg-muted p-1'>
      {of.map(([v, label]) => <ToggleGroupItem key={v} value={v} size='sm' className='rounded-full! px-3.5 aria-pressed:bg-transparent'>{label}</ToggleGroupItem>)}
    </ToggleGroup>
  );
}
function Exact() {
  const p = useNotePrefs();
  return (
    <ToggleGroup aria-label='With part of a word selected' value={[p.exact ? 'exact' : 'whole']} onValueChange={(v: string[]) => { if (v[0]) setNotePrefs({ exact: v[0] === 'exact' }); }} spacing={0} pill='rounded-full bg-background shadow-sm' className='flex-none rounded-full bg-muted p-1'>
      {[['whole', 'Whole words'], ['exact', 'Exact letters']].map(([v, label]) => <ToggleGroupItem key={v} value={v} size='sm' className='rounded-full! px-3.5 aria-pressed:bg-transparent'>{label}</ToggleGroupItem>)}
    </ToggleGroup>
  );
}
function Dot({ name, on, colour, onPick }: { name: string; on: boolean; colour: string; onPick: () => void }) {
  return <button type='button' role='radio' aria-checked={on} aria-label={name} title={name} onClick={onPick} style={{ background: colour }} className={`${DOT} ${on ? RING : ''}`}>{on && <CheckIcon className='size-3.5 text-black' />}</button>;
}
const DOT = 'flex size-7 flex-none items-center justify-center rounded-full border border-foreground/15 outline-none focus-visible:ring-3 focus-visible:ring-ring/50', RING = 'ring-2 ring-foreground/70 ring-offset-2 ring-offset-card';

/** The bar as it will be, over the words it would be for. Its buttons are dragged into another order right here. */
function BarPreview({ ids }: { ids: ToolId[] }) {
  const p = useNotePrefs(), line = lineBefore(ids), ref = React.useRef<HTMLDivElement>(null), [left, setLeft] = React.useState(0);
  const move = (next: ToolId[]) => setNotePrefs({ tools: movedTools(p, next) });
  const nudge = (id: ToolId, by: number) => {
    const at = ids.indexOf(id), to = at + by; if (to < 0 || to >= ids.length) return;
    const next = [...ids]; next.splice(at, 1); next.splice(to, 0, id); move(next); announce(`${TOOLS[id].name}, ${to + 1} of ${ids.length}`);
  };
  // It starts where the picked words start, as in a note, as far as there is room.
  React.useLayoutEffect(() => {
    const el = ref.current, box = el?.parentElement; if (!el || !box) return;
    const fit = () => { const words = box.querySelector<HTMLElement>('.pd-words-held'); setLeft(Math.max(0, Math.min((words?.getClientRects()[0]?.left ?? 0) - box.getBoundingClientRect().left, box.clientWidth - el.offsetWidth))); };
    fit(); const ro = new ResizeObserver(fit); ro.observe(box); ro.observe(el); return () => ro.disconnect();
  }, [p.size, p.font]);
  return (
    <Reorder.Group ref={ref} as='div' axis='x' values={ids} onReorder={move} role='group' aria-label='The bar. Drag its buttons, or use the left and right arrow keys, to change their order' className={`${BAR} w-max`} style={{ marginLeft: left }}>
      {ids.map((id) => { const { name, Icon } = TOOLS[id]; return (
        <React.Fragment key={id}>{line === id && <BarLine />}
          <Reorder.Item as='button' value={id} type='button' aria-label={`Move ${name}`} title={`${name}. Drag to move it`} data-tool={id} whileDrag={{ zIndex: 1, scale: 1.12 }} transition={{ layout: { duration: 0.18, ease: [0.22, 1, 0.36, 1] } }}
            onKeyDown={(e: React.KeyboardEvent) => { if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); nudge(id, e.key === 'ArrowLeft' ? -1 : 1); } }}
            className={`${BAR_BUTTON} relative cursor-grab touch-none text-muted-foreground hover:bg-foreground/10 hover:text-foreground active:cursor-grabbing active:bg-secondary active:text-foreground`}><Icon className='size-4' /></Reorder.Item>
        </React.Fragment>); })}
    </Reorder.Group>
  );
}
/** What a plain click on one part of the dial does. */
function FirstPick<K extends keyof First>({ name, k, of }: { name: string; k: K; of: [First[K], string][] }) {
  const p = useNotePrefs();
  return (
    <ToggleGroup aria-label={name} value={[p.first[k]]} onValueChange={(v: string[]) => { if (v[0]) setNotePrefs({ first: { ...p.first, [k]: v[0] } }); }} spacing={0} pill='rounded-full bg-background shadow-sm' className='flex-none rounded-full bg-muted p-1'>
      {of.map(([v, label]) => <ToggleGroupItem key={v} value={v} size='sm' className='rounded-full! px-3.5 aria-pressed:bg-transparent'>{label}</ToggleGroupItem>)}
    </ToggleGroup>
  );
}
/** The dial, open beside the words it is for. It works on them, so it can be tried right here. */
function DialPreview({ children }: { children: React.ReactNode }) {
  const [raw, setRaw] = React.useState('**Lead with the picture**'), [as, setAs] = React.useState<{ kind: BlockKind; size?: HeadSize }>({ kind: 'text' });
  const words = bare(raw), line = <span className='pd-words-held'><Marked text={raw} /></span>;
  return (
    <span className='flex flex-wrap items-center gap-x-6 gap-y-3'>
      <span className='pd-n-text flex min-w-[200px] flex-1 flex-col gap-2.5'>
        <span className='pd-n-head font-heading font-bold tracking-tight'>Launch post</span>
        <span><Marked text='Keep it ==short and warm=={pink}, and end with ==one question=={blue}.' /></span>
        {as.kind === 'head' ? <span className='pd-n-head font-heading font-bold tracking-tight' data-size={as.size}>{line}</span>
          : as.kind === 'quote' ? <span className='pd-quote'>{line}</span>
          : as.kind === 'code' ? <span className='rounded-xl bg-foreground/[0.06] px-3 py-1.5 font-mono text-[14px]'>{words}</span>
          : as.kind === 'text' ? <span>{line}</span>
          : <span className='flex items-center gap-3'>{as.kind === 'list' ? <TickBox on={false} /> : <span className='w-4 text-center text-muted-foreground'>{as.kind === 'dots' ? '•' : '1.'}</span>}{line}</span>}
        {children}
      </span>
      <Dial at={null} words={words} shape={as.kind} size={as.size} isOn={(k, tint) => isMarked(raw, 0, words.length, k, tint)}
        onDress={(k, tint) => setRaw(toggleMark(raw, 0, words.length, k, tint))} onShape={(kind, size) => setAs(as.kind === kind && as.size === size ? { kind: 'text' } : { kind, size })}
        onLink={() => setRaw(toggleMark(raw, 0, words.length, 'link', isMarked(raw, 0, words.length, 'link') ? undefined : 'https://pandora.app'))} />
    </span>
  );
}
const ABOUT: Partial<Record<SecretKind, string>> = { phone: 'Passwords, cards and IDs are always masked at once.', upi: 'Like name@okaxis.', dob: 'With a day, a month and a year.', address: 'With a house number and a postcode.' };
export function NoteSettings({ row, group }: { row: (t: string, d: React.ReactNode, control: React.ReactNode, id?: string) => React.ReactNode; group: (children: React.ReactNode, title?: string) => React.ReactNode }) {
  const quiet = React.useSyncExternalStore(watchQuiet, quietNow);
  const p = useNotePrefs(), own = p.mark !== 'theme' && !COLOURS.some(([, c]) => c === p.mark), list = inOrder(LIST).filter((i) => p.done !== 'hide' || !i.done);
  const dial = p.bar && p.style === 'dial', ids = shownTools(p), same = !p.off.length && p.tools.join() === TOOL_IDS.join();
  const items = <span className='flex flex-col'>{list.map((i) => <span key={i.t} className='pd-n-row flex items-center gap-3 py-[3px]'><TickBox on={i.done} /><span className={i.done ? 'text-muted-foreground line-through' : ''}><Marked text={i.t} /></span></span>)}</span>;
  return <>
    {group(<>
      {row('Style', p.style === 'dial' ? 'A small pill by the words opens into a ring with everything in it. Try it right here.' : 'A bar with the buttons you choose. Drag them right here to change their order.', <Pick name='Style' k='style' of={[['dial', 'Dial'], ['bar', 'Bar']]} />)}
      <div aria-label='How a note looks' role='group' className='pd-note flex min-h-[248px] flex-col justify-center gap-2.5 p-4'>
        {dial ? <DialPreview>{items}</DialPreview> : <><span className='pd-n-head font-heading font-bold tracking-tight'>Launch post</span><span className='pd-n-text flex flex-col gap-1.5'>
          {p.bar && ids.length > 0 && <BarPreview ids={ids} />}
          <span><Marked text='Keep it ==short and warm==, and ' /><span className={p.bar && ids.length ? 'pd-words-held' : ''}><Marked text='**lead with the picture**' /></span>.</span>
        </span>
        {items}</>}
      </div>
      {row('Show it for selected words', os('Off: the shortcuts, like Ctrl B, still work.'), <Switch id='st-bar' checked={p.bar} onCheckedChange={(bar) => setNotePrefs({ bar })} />, 'st-bar')}
      {row('With part of a word selected', 'Format the whole word, or only the letters you selected.', <Exact />)}
      {p.bar && !dial && <div className='flex flex-col pb-4'>
        {row('Buttons in the bar', ids.length ? 'Press one to add it or take it out. Drag them in the preview to change the order.' : 'With no buttons, the bar stays hidden. Press one to add it.',
          <Button variant='secondary' className='flex-none rounded-full' disabled={same} onClick={() => { setNotePrefs({ tools: TOOL_IDS, off: [] }); announce('The bar is as it was at the start'); }}>Reset</Button>)}
        <div role='group' aria-label='Buttons in the bar' className='grid grid-cols-[repeat(auto-fill,minmax(148px,1fr))] gap-2 px-4'>
          {TOOL_IDS.map((id) => { const { name, Icon } = TOOLS[id], on = !p.off.includes(id); return (
            <button key={id} type='button' aria-pressed={on} onClick={() => setNotePrefs({ off: on ? [...p.off, id] : p.off.filter((x) => x !== id) })}
              className={`flex h-9 min-w-0 items-center gap-2 rounded-full border px-3 text-sm outline-none transition-colors focus-visible:ring-3 focus-visible:ring-ring/50 ${on ? 'border-transparent bg-secondary text-foreground hover:bg-foreground/15' : 'border-foreground/15 text-muted-foreground hover:bg-foreground/5 hover:text-foreground'}`}>
              <Icon className='size-4 flex-none' /><span className='min-w-0 flex-1 truncate text-left'>{name}</span>{on ? <CheckIcon className='size-3.5 flex-none' /> : <AddIcon className='size-3.5 flex-none' />}
            </button>); })}
        </div>
      </div>}
    </>, 'Formatting')}
    {dial && group(<>
      {row('Underline', 'Point at a part of the dial for its other choices. A click on the part itself does this one.', <FirstPick name='A click on Underline' k='under' of={[['u', 'Underline'], ['s', 'Strikethrough']]} />)}
      {row('List', 'If the words are a list already, a click takes it off.', <FirstPick name='A click on List' k='list' of={[['dots', 'Bullets'], ['nums', 'Numbers'], ['list', 'To tick']]} />)}
      {row('Heading', 'How big a heading starts.', <FirstPick name='A click on Heading' k='head' of={[['large', 'Large'], ['medium', 'Medium'], ['small', 'Small']]} />)}
      {row('Blocks', 'Highlight uses your highlight colour, just below.', <FirstPick name='A click on Blocks' k='block' of={[['quote', 'Quote'], ['code', 'Code'], ['block', 'Code block']]} />)}
    </>, 'What a click in the dial does')}
    {group(<>
      {row('Highlight colour', 'For words you highlight without choosing another colour in the dial.',
        <span role='radiogroup' aria-label='Highlight colour' className='flex flex-none flex-wrap items-center justify-end gap-2.5'>
          <Dot name='Your theme’s colour' on={p.mark === 'theme'} colour='var(--heat-2)' onPick={() => setNotePrefs({ mark: 'theme' })} />
          {COLOURS.map(([name, c]) => <Dot key={c} name={name} on={p.mark === c} colour={c} onPick={() => setNotePrefs({ mark: c })} />)}
          <Popover>
            <PopoverTrigger render={<button type='button' aria-pressed={own} aria-label='Your own colour' title='Your own colour' className={`${DOT} ${own ? RING : 'pd-cp-any'}`} style={own ? { background: p.mark } : undefined}>{own && <CheckIcon className='size-3.5 text-black' />}</button>} />
            <PopoverContent align='end' className='w-[272px]' aria-label='Your own highlight colour'><ColourPick value={p.mark === 'theme' ? '#D44DFF' : p.mark} onValue={(c) => setNotePrefs({ mark: c.slice(0, 7) })} ready={COLOURS} /></PopoverContent>
          </Popover>
        </span>)}
      {row('Text size', 'Only in notes. The rest of Pandora stays as it is.', <Pick name='Text size' k='size' of={[['s', 'Small'], ['m', 'Medium'], ['l', 'Large']]} />)}
      {row('Writing font', 'For the words. Titles keep Pandora’s own.', <Pick name='Writing font' k='font' of={[['sans', 'Sans'], ['serif', 'Serif'], ['mono', 'Mono']]} />)}
    </>, 'Look')}
    {group(<>
      {row('Finished items', 'What happens in a list when you tick something.', <Pick name='Finished items' k='done' of={[['bottom', 'To the bottom'], ['stay', 'Stay'], ['hide', 'Hide']]} />)}
      {row('Spell check', 'Underlines words that look misspelled. Right-click one to fix it.', <Switch id='st-spell' checked={p.spell} onCheckedChange={(spell) => setNotePrefs({ spell })} />, 'st-spell')}
    </>, 'Writing')}
    {group(<>
      {row('Ask before AI apps change my words', 'They may add to your notes and tick things off. Replacing what you wrote always shows you before and after first. This stays on.', <Switch id='st-ask' checked disabled />, 'st-ask')}
      {row('Show who wrote a note', 'Under the title, when an AI app wrote it.', <Switch id='st-writer' checked={p.writer} onCheckedChange={(writer) => setNotePrefs({ writer })} />, 'st-writer')}
      {row('Show the Sources strip', 'Every save a note points at, once each, under the note.', <Switch id='st-sources' checked={p.sources} onCheckedChange={(sources) => setNotePrefs({ sources })} />, 'st-sources')}
    </>, 'AI apps and sources')}
    {group(OFFERED.map((k) => <React.Fragment key={k}>{row(`Offer to mask ${KINDS[k].many}`, ABOUT[k]!, <Switch id={`st-mask-${k}`} checked={!quiet.includes(k)} onCheckedChange={(on) => setQuiet(k, !on)} />, `st-mask-${k}`)}</React.Fragment>), 'Private things')}
  </>;
}
