// The folder a collection, project or template shows as: black, with a glass front and three papers standing in it.
// The newest saves are on the papers, and a masked save never is. Himang picked the idea (2026-12-29); the
// shapes and movement are drawn here (folder.css), without svg filters or a moving part for each one.
import * as React from 'react';
import type { Item } from './api';
import { Thumb } from './pieces';
import './folder.css';

/** One paper: a save, a picture, or a small drawing (svg text that comes with Pandora, never something a person typed). */
export type Paper = { it: Item } | { src: string } | { art: string };
const FLAP = 'M26 0H130C139 0 147 4 153 11L171 32C177 39 185 43 194 43H294A26 26 0 0 1 320 69V214A26 26 0 0 1 294 240H26A26 26 0 0 1 0 214V26A26 26 0 0 1 26 0Z';
// A page nobody has filled yet: a heading, and lines as uneven as handwriting.
const WORDS = [118, 104, 122, 88, 0, 114, 96, 120, 62].map((w, k) => (w ? `M19 ${66 + k * 15}h${w}` : '')).join('');
const Blank = () => <svg viewBox='0 0 160 212' strokeLinecap='round' stroke='#d2d2d2'><path d='M21 34H92' strokeWidth='12' /><path d={WORDS} strokeWidth='6' /></svg>;

/** papers: the front one first. wide: smaller in its card, for the templates. */
export const Folder = React.memo(function Folder({ color, papers, wide = false }: { color: string; papers: Paper[]; wide?: boolean }) {
  return (
    <span aria-hidden className='pd-fold' data-wide={wide ? '' : undefined} style={{ '--h': color } as React.CSSProperties}>
      <span>
        <span className='pd-fold-back' />
        {[1, 2, 3].map((n) => {
          const p = papers[3 - n];
          if (p && 'art' in p) return <span key={n} data-n={n} data-full='' className='pd-fold-paper' dangerouslySetInnerHTML={{ __html: p.art }} />;
          return <span key={n} data-n={n} data-full={p ? '' : undefined} className='pd-fold-paper'>{!p ? <Blank /> : 'src' in p ? <img src={p.src} alt='' draggable={false} decoding='async' /> : <div><Thumb key={p.it.id} it={p.it} className='object-top' /></div>}</span>;
        })}
        <span className='pd-fold-flap'><i /><svg width='332' height='252' viewBox='-6 -6 332 252'><path d={FLAP} fill='#2a2a2a' fillOpacity='.25' stroke='#9a9a9a' /></svg></span>
      </span>
    </span>
  );
});

const FAN = 480; // how long the papers fan out before it opens
/** For the button a folder sits in: pressing it fans the papers out, then does what it is for. Put pd-fold-on on the button. */
export function useFan(act: () => void) {
  const [fan, setFan] = React.useState(false), t = React.useRef(0), now = React.useRef(act); now.current = act;
  React.useEffect(() => () => window.clearTimeout(t.current), []);
  return {
    'data-fan': fan ? '' : undefined,
    onClick: () => {
      if (matchMedia('(prefers-reduced-motion: reduce)').matches) { now.current(); return; }
      if (fan) return;
      setFan(true); t.current = window.setTimeout(() => { setFan(false); now.current(); }, FAN);
    },
  };
}
