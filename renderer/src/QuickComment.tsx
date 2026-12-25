// One line to say something about a save, right where it was saved (Himang, 2026-12-24: "adding a quick comment with it").
// It goes with the save's other comments, so Pandora shows it and finds it too. Enter saves, Esc leaves it out, and
// words that were typed are kept when the line goes away: a click elsewhere or the next save doesn't lose them.
import * as React from 'react';
import { api, type Item } from './api';
import { ArrowUpIcon, CheckIcon, CommentIcon } from './icons';

export function QuickComment({ its, onBusy }: { its: Item[]; onBusy?: (on: boolean) => void }) {
  const [v, setV] = React.useState(''), [bad, setBad] = React.useState(false), [added, setAdded] = React.useState(0), field = React.useRef<HTMLInputElement>(null);
  const words = React.useRef(''), now = React.useRef(its); now.current = its;
  const write = (t: string) => { words.current = t; setV(t); setBad(false); };
  const save = async () => {
    const t = words.current.trim(), saves = now.current;
    if (!t) return true;
    write('');
    try { for (const i of saves) await api.addComment(i.id, t); setAdded((n) => n + 1); return true; } catch { write(t); setBad(true); return false; }
  };
  const last = React.useRef(save); last.current = save;
  React.useEffect(() => () => { void last.current(); }, []);
  React.useEffect(() => { if (!added) return; const t = window.setTimeout(() => setAdded(0), 2400); return () => window.clearTimeout(t); }, [added]);
  const label = its.length > 1 ? `Add a comment to all ${its.length}` : 'Add a comment';
  return (
    <label className='pd-quick-comment' data-bad={bad || undefined}>
      {added ? <CheckIcon className='size-4 flex-none' /> : <CommentIcon className='size-4 flex-none' />}
      <input ref={field} value={v} maxLength={2000} aria-label={label} placeholder={added ? 'Comment added' : label} onChange={(e) => write(e.target.value)}
        onPointerDown={() => api.mneme.focus()} onFocus={() => onBusy?.(true)} onBlur={() => { void save().then((ok) => { if (ok && document.activeElement !== field.current) onBusy?.(false); }); }}
        onKeyDown={(e) => {
          if (e.nativeEvent.isComposing || (e.key !== 'Enter' && e.key !== 'Escape')) return;
          e.preventDefault(); e.stopPropagation(); e.nativeEvent.stopPropagation();
          if (e.key === 'Escape') write('');
          field.current!.blur();
        }} />
      {bad && <span role='alert' className='flex-none text-destructive'>Not saved</span>}
      <button type='button' aria-label='Save the comment' title='Save (Enter)' disabled={!v.trim()} onMouseDown={(e) => e.preventDefault()} onClick={() => { if (document.activeElement === field.current) field.current!.blur(); else void save().then((ok) => { if (ok) onBusy?.(false); }); }}><ArrowUpIcon className='size-4' /></button>
    </label>
  );
}
