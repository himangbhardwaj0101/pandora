// Bubble's tags: for what is about to be saved, and for what was just saved.
import * as React from 'react';
import { motion } from 'motion/react';
import { Button } from '@/components/ui/button';
import { AddIcon } from './icons';
import { quick, soft } from './motion';
import { RemovableTag, Tags } from './tag';
import { TAG_TINT } from './TagPieces';
import { cleanTag, cleanTags, SAVE_TAGS, TAG_LEN } from './tags';

type Props = { known: string[]; value: string[]; onChange: (tags: string[]) => void; onDone: () => void };

/** Over the picture that is about to be saved, where the collections open too. */
export function BubbleTags(p: Props) {
  return (
    <motion.div role='group' aria-label='Labels' style={{ transformOrigin: '90% 100%' }}
      initial={{ opacity: 0, y: 28, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1, transition: soft }} exit={{ opacity: 0, y: 20, scale: 0.98, transition: quick }}
      className='absolute inset-0 z-[3] flex flex-col overflow-hidden rounded-xl border border-foreground/10 bg-popover text-popover-foreground shadow-lg'>
      <TagPicker {...p} className='min-h-0 flex-1 p-2' />
    </motion.div>
  );
}

export function TagPicker({ known, value, onChange, onDone, className }: Props & { className: string }) {
  const [text, setText] = React.useState('');
  const find = cleanTag(text), full = value.length >= SAVE_TAGS;
  const hints = known.filter((t) => !value.includes(t) && t.includes(find)).sort((a, b) => Number(b.startsWith(find)) - Number(a.startsWith(find))).slice(0, 14);
  const add = (raw: string) => { onChange(cleanTags([...value, ...raw.split(',')])); setText(''); };
  return (
    <div className={`flex flex-col gap-2 ${className}`}>
      <div className='flex flex-none items-start gap-1.5'>
        <div className='pd-thin flex max-h-[104px] min-h-9 min-w-0 flex-1 flex-wrap items-center gap-1.5 overflow-y-auto rounded-[18px] border border-input bg-input/30 px-1 py-1 focus-within:border-ring'>
          <Tags>{value.map((t) => <RemovableTag key={t} gap={6} tint={TAG_TINT} label={`Remove label ${t}`} onRemove={() => onChange(value.filter((x) => x !== t))}><span className='pd-tag-text'>{t}</span></RemovableTag>)}</Tags>
          <input autoFocus value={text} disabled={full} maxLength={TAG_LEN * 4} spellCheck={false} aria-label='Add a label' placeholder={value.length ? 'Add another' : 'Type a label, then Enter'}
            onChange={(e) => (e.target.value.includes(',') ? add(e.target.value) : setText(e.target.value))}
            onKeyDown={(e) => {
              if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); if (find) add(text); else onDone(); }
              else if (e.key === 'Backspace' && !text && value.length) onChange(value.slice(0, -1));
            }}
            className='h-6.5 min-w-24 flex-1 bg-transparent px-2 text-sm outline-none placeholder:text-muted-foreground' />
        </div>
        <Button className='h-9 flex-none rounded-full px-3.5' onClick={() => { if (find) add(text); onDone(); }}>Done</Button>
      </div>
      <div role='group' aria-label='Labels you already use' className='pd-thin flex min-h-0 flex-1 flex-wrap content-start gap-1.5 overflow-y-auto p-0.5'>
        {hints.map((t) => (
          <button key={t} type='button' disabled={full} onClick={() => add(t)} className='flex h-6.5 min-w-0 max-w-full items-center gap-1 rounded-full bg-foreground/8 pl-2 pr-2.5 text-xs text-foreground/80 outline-none transition-colors hover:bg-foreground/12 hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50'>
            <AddIcon className='size-3 flex-none text-muted-foreground' /><span className='pd-tag-text'>{t}</span>
          </button>
        ))}
        {!hints.length && !value.length && <span className='px-1.5 py-1 text-xs text-muted-foreground'>{known.length ? 'A new one. Press Enter to add it.' : 'Your labels show up here once you have some.'}</span>}
      </div>
    </div>
  );
}
