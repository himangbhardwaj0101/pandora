// The glass marble on the maker's note in Settings, About (Himang, 2026-12-29). Loaded only there; it draws only while it moves.
import * as React from 'react';
import { Marble as Engine } from './engine';

export default function Marble({ text }: { text: React.RefObject<HTMLDivElement | null> }) {
  React.useEffect(() => {
    const root = text.current!, m = new Engine(root, { size: 116 });
    return () => m.destroy();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return <>
    <canvas className='mbl-canvas pointer-events-none absolute inset-0 size-full' aria-hidden='true' />
    <span className='mbl-ball pd-marble' role='button' tabIndex={0} aria-label='Glass marble. Drag it, or use the arrow keys, to roll it.' title='Roll it' />
  </>;
}
