import * as React from 'react';
// @ts-ignore: plain JS engine
import { PullCord } from './pullCord.js';
export function PullCordSwitch({ on, onChange, label, length = 64 }: { on: boolean; onChange: (on: boolean) => void; label: string; length?: number }) {
  const root = React.useRef<HTMLDivElement>(null), btn = React.useRef<HTMLButtonElement>(null), cb = React.useRef(onChange);
  React.useLayoutEffect(() => { cb.current = onChange; });
  React.useLayoutEffect(() => { const e = new PullCord(root.current!, { length, onChange: (v: boolean) => cb.current(v) }); return () => e.destroy(); }, [length]);
  React.useEffect(() => { btn.current!.setAttribute('aria-checked', String(on)); }, [on]);
  return (
    <div ref={root} className='pcd' style={{ '--pcd-len': `${length}px` } as React.CSSProperties}>
      <span className='pcd-mount' aria-hidden />
      <svg className='pcd-svg' aria-hidden><path className='pcd-hit' /><path className='pcd-cord' /><path className='pcd-twist' /></svg>
      <button ref={btn} type='button' role='switch' aria-checked={on} aria-label={label} className='pcd-pull' />
    </div>
  );
}
