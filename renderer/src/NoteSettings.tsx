// Settings, Notes: how a note looks and how it feels to write. A small note at the top wears every choice at once.
import * as React from 'react';
import { ColourPick } from './ColourPick';
import { CheckIcon } from './icons';
import { inOrder, setNotePrefs, useNotePrefs, type NotePrefs } from './noteprefs';
import { Marked, TickBox } from './NoteCard';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Switch } from '@/components/ui/switch';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';

const COLOURS: [string, string][] = [['Yellow', '#FACC15'], ['Orange', '#FB923C'], ['Pink', '#F472B6'], ['Green', '#4ADE80'], ['Blue', '#38BDF8']];
const LIST = [{ t: 'Pick a cover', done: false }, { t: 'Record the sidebar', done: true }, { t: 'Write ==three lines==', done: false }];

function Pick<K extends 'size' | 'font' | 'done'>({ name, k, of }: { name: string; k: K; of: [NotePrefs[K], string][] }) {
  const p = useNotePrefs();
  return (
    <ToggleGroup aria-label={name} value={[p[k]]} onValueChange={(v: string[]) => { if (v[0]) setNotePrefs({ [k]: v[0] } as Partial<NotePrefs>); }} spacing={0} pill='rounded-full bg-background shadow-sm' className='flex-none rounded-full bg-muted p-1'>
      {of.map(([v, label]) => <ToggleGroupItem key={v} value={v} size='sm' className='rounded-full px-3.5 aria-pressed:bg-transparent'>{label}</ToggleGroupItem>)}
    </ToggleGroup>
  );
}
function Dot({ name, on, colour, onPick }: { name: string; on: boolean; colour: string; onPick: () => void }) {
  return <button type='button' role='radio' aria-checked={on} aria-label={name} title={name} onClick={onPick} style={{ background: colour }} className={`${DOT} ${on ? RING : ''}`}>{on && <CheckIcon className='size-3.5 text-black' />}</button>;
}
const DOT = 'flex size-7 flex-none items-center justify-center rounded-full border border-foreground/15 outline-none focus-visible:ring-3 focus-visible:ring-ring/50', RING = 'ring-2 ring-foreground/70 ring-offset-2 ring-offset-card';

export function NoteSettings({ row, group }: { row: (t: string, d: React.ReactNode, control: React.ReactNode, id?: string) => React.ReactNode; group: (children: React.ReactNode, title?: string) => React.ReactNode }) {
  const p = useNotePrefs(), own = p.mark !== 'theme' && !COLOURS.some(([, c]) => c === p.mark), list = inOrder(LIST).filter((i) => p.done !== 'hide' || !i.done);
  return <>
    <div aria-label='How a note looks' role='img' className='pd-note flex min-h-[200px] flex-col justify-center gap-2.5 rounded-2xl border border-foreground/10 bg-card p-4'>
      <span className='pd-n-head font-heading font-bold tracking-tight'>Launch post</span>
      <span className='pd-n-text'><Marked text='Keep it ==short and warm==, and **lead with the picture**.' /></span>
      <span className='flex flex-col'>{list.map((i) => <span key={i.t} className='pd-n-row flex items-center gap-3 py-[3px]'><TickBox on={i.done} /><span className={i.done ? 'text-muted-foreground line-through' : ''}><Marked text={i.t} /></span></span>)}</span>
    </div>
    {group(<>
      {row('Highlight colour', 'For words you highlight, in every note.',
        <span role='radiogroup' aria-label='Highlight colour' className='flex flex-none flex-wrap items-center justify-end gap-2.5'>
          <Dot name='Your theme’s colour' on={p.mark === 'theme'} colour='var(--heat-2)' onPick={() => setNotePrefs({ mark: 'theme' })} />
          {COLOURS.map(([name, c]) => <Dot key={c} name={name} on={p.mark === c} colour={c} onPick={() => setNotePrefs({ mark: c })} />)}
          <Popover>
            <PopoverTrigger render={<button type='button' role='radio' aria-checked={own} aria-label='Your own colour' title='Your own colour' className={`${DOT} ${own ? RING : 'pd-cp-any'}`} style={own ? { background: p.mark } : undefined}>{own && <CheckIcon className='size-3.5 text-black' />}</button>} />
            <PopoverContent align='end' className='w-[272px]' aria-label='Your own highlight colour'><ColourPick value={p.mark === 'theme' ? '#D44DFF' : p.mark} onValue={(c) => setNotePrefs({ mark: c.slice(0, 7) })} ready={COLOURS} /></PopoverContent>
          </Popover>
        </span>)}
      {row('Text size', 'Only in notes. The rest of Pandora stays as it is.', <Pick name='Text size' k='size' of={[['s', 'Small'], ['m', 'Medium'], ['l', 'Large']]} />)}
      {row('Writing font', 'For the words. Titles keep Pandora’s own.', <Pick name='Writing font' k='font' of={[['sans', 'Sans'], ['serif', 'Serif'], ['mono', 'Mono']]} />)}
    </>, 'Look')}
    {group(<>
      {row('Formatting bar', 'Shows when you select words. Off: the shortcuts, like Ctrl B, still work.', <Switch id='st-bar' checked={p.bar} onCheckedChange={(bar) => setNotePrefs({ bar })} />, 'st-bar')}
      {row('Finished items', 'What happens in a list when you tick something.', <Pick name='Finished items' k='done' of={[['bottom', 'To the bottom'], ['stay', 'Stay'], ['hide', 'Hide']]} />)}
      {row('Spell check', 'Underlines words that look misspelled. Right-click one to fix it.', <Switch id='st-spell' checked={p.spell} onCheckedChange={(spell) => setNotePrefs({ spell })} />, 'st-spell')}
    </>, 'Writing')}
  </>;
}
