// A line of things that may not all fit: it scrolls sideways and fades out at the ends, so what follows it stays in reach.
import * as React from 'react';

/** `watch` changes when what is in it does. `toEnd`: it follows what is added last, instead of what is chosen. */
export function PillRow({ watch, toEnd = false, className = '', children, ...rest }: { watch: string; toEnd?: boolean } & React.ComponentProps<'span'>) {
  const el = React.useRef<HTMLSpanElement>(null);
  const fade = () => { const e = el.current; if (!e) return; const l = e.scrollLeft > 4, r = e.scrollWidth - e.scrollLeft - e.clientWidth > 4; if (l || r) e.dataset.fade = `${l ? 'l' : ''}${r ? 'r' : ''}`; else delete e.dataset.fade; };
  React.useLayoutEffect(() => {
    const e = el.current!, on = !toEnd && e.querySelector<HTMLElement>('[data-on]');
    if (on && (on.offsetLeft < e.scrollLeft || on.offsetLeft + on.offsetWidth > e.scrollLeft + e.clientWidth)) e.scrollLeft = on.offsetLeft - 24;
    fade(); const ro = new ResizeObserver(fade); ro.observe(e); return () => ro.disconnect();
  }, [watch, toEnd]);
  return <span {...rest} ref={el} onScroll={fade} onWheel={(e) => { if (!e.deltaX) e.currentTarget.scrollLeft += e.deltaY; }} className={`pd-pills ${className}`}>{children}</span>;
}
