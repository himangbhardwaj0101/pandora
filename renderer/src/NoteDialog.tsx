// Write a note: plain text saved like any other save. If what you type looks
// private (a password, an API key, a card number), it says so as you type and
// offers to mask the note, so it stays hidden behind dots until you show it.
import * as React from 'react';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import { Kbd } from '@/components/ui/kbd';
import { PadlockIcon } from './icons';
import { describe, kindsIn } from './secrets';

export function NoteDialog({ open, onOpenChange, into, onSave }: {
  open: boolean; onOpenChange: (v: boolean) => void; into: string | null;
  onSave: (text: string, title: string, masked: boolean | undefined) => void;
}) {
  const [title, setTitle] = React.useState('');
  const [body, setBody] = React.useState('');
  const [mask, setMask] = React.useState<boolean | null>(null); // null = follow what was found
  React.useEffect(() => { if (open) { setTitle(''); setBody(''); setMask(null); } }, [open]);
  const kinds = React.useMemo(() => kindsIn(title, body), [title, body]);
  const found = kinds.length > 0;
  const masked = mask ?? found;
  const save = () => { if (!body.trim()) return; onSave(body, title.trim(), found || mask !== null ? masked : undefined); onOpenChange(false); };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className='flex w-[min(560px,calc(100vw-32px))] flex-col gap-4 sm:max-w-none'>
        <DialogHeader>
          <DialogTitle>New note</DialogTitle>
          <DialogDescription>{into ? `Saves into ${into}.` : 'Text you want to keep: an idea, a quote, a colour code, a prompt.'}</DialogDescription>
        </DialogHeader>
        <label htmlFor='note-title' className='sr-only'>Title</label>
        <Input id='note-title' value={title} onChange={(e) => setTitle(e.target.value)} maxLength={200} placeholder='Title (optional)' className='h-10' />
        <label htmlFor='note-body' className='sr-only'>Note</label>
        <Textarea id='note-body' autoFocus value={body} onChange={(e) => setBody(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); save(); } }}
          placeholder='Write or paste anything…' className='min-h-40 max-h-[50vh] resize-none text-sm leading-6' />
        {(found || mask) && (
          <div role='status' className='pd-section-in flex items-center gap-3 rounded-2xl border border-foreground/10 bg-muted/50 p-3'>
            <span className='flex size-7 flex-none items-center justify-center rounded-full bg-background text-highlight'><PadlockIcon className='size-3.5' /></span>
            <label htmlFor='note-mask' className='flex min-w-0 flex-1 flex-col gap-0.5'>
              <span className='text-sm font-semibold'>{found ? `Looks like ${describe(kinds)}` : 'Masked'}</span>
              <span className='text-xs leading-4 text-muted-foreground'>Mask it: it stays hidden behind dots until you choose Show.</span>
            </label>
            <Switch id='note-mask' checked={masked} onCheckedChange={(v) => setMask(v)} />
          </div>
        )}
        <DialogFooter className='items-center'>
          <span className='mr-auto flex items-center gap-1 text-xs text-muted-foreground max-sm:hidden'><Kbd>Ctrl</Kbd><Kbd>Enter</Kbd> saves</span>
          <Button variant='ghost' onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button disabled={!body.trim()} onClick={save}>Save note</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
