// The first Kyma wave in a window compiles its WebGL shaders, which on Windows (ANGLE/D3D) blocks for
// ~0.3-0.5 s, so the first real wave started late. Shortly after start, while nobody is looking, play one
// tiny wave of each shape out of sight so the GPU's program cache has them. Light mode skips it.
import * as React from 'react';
import { createRoot } from 'react-dom/client';
import { Kyma } from './kyma';

let done = false;
export function warmUp() {
  if (done || typeof document === 'undefined') return;
  done = true;
  const run = () => {
    if (document.documentElement.dataset.lite !== undefined) return;
    const host = document.createElement('div');
    host.setAttribute('aria-hidden', 'true');
    host.style.cssText = 'position:fixed;left:0;top:0;width:120px;height:40px;opacity:0.01;pointer-events:none;z-index:-1;contain:strict;';
    document.body.appendChild(host);
    const root = createRoot(host);
    root.render(<>{(['left', 'top', 'button'] as const).map((from) => (
      <div key={from} style={{ width: 120, height: 40 }}><Kyma play from={from} outcome='saved' className='size-full rounded-full bg-card' row='h-10'><span /></Kyma></div>
    ))}</>);
    window.setTimeout(() => { root.unmount(); host.remove(); }, 4000);
  };
  const ric = (window as unknown as { requestIdleCallback?: (f: () => void, o?: { timeout: number }) => void }).requestIdleCallback;
  setTimeout(() => (ric ? ric(run, { timeout: 4000 }) : run()), 1500);
}
