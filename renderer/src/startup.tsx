// Design preview of the first-run setup (startup.html), for the design canvas.
// Same component as the app, with a pretend backend so it runs in a browser.
// Open with ?step=intro|welcome|library|found|theme|shortcut|paste|templates|ready  (&play=1 autoplays, &tried=1, &hidden=1)
import './theme';
import * as React from 'react';
import { createRoot } from 'react-dom/client';
import { Setup, type SetupBackend, type Step } from './setup';
import './styles.css';
import './autotitle';
import { installTips } from './tips';
import { installGlide } from './glide';

const q = new URLSearchParams(location.search);
const found = q.get('step') === 'found' || q.has('found');
const pretend: SetupBackend = {
  libraryPath: async () => 'C:\\Users\\you\\Documents\\Pandora',
  existing: async () => (found ? { count: 30, collections: 4, last: '2026-11-17T10:00:00Z', covers: [] } : null),
  changeFolder: async () => null,
  freshBox: async () => 'C:\\Users\\you\\Documents\\Pandora 2',
  shortcut: async () => 'Ctrl+Shift+P',
  setShortcut: async () => {},
  setSaveShortcut: async () => {},
  onShortcutPressed: (fn) => {
    const on = (e: KeyboardEvent) => { if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === 'p') { e.preventDefault(); fn('show'); } };
    window.addEventListener('keydown', on);
    return () => window.removeEventListener('keydown', on);
  },
  addProject: async () => {}, projects: async () => [],
  finish: async () => {},
  win: () => {},
};

installTips();
installGlide();
createRoot(document.getElementById('root')!).render(
  <div className='h-screen bg-background'>
    <Setup backend={pretend} onDone={() => {}} preview={{
      step: ((q.get('step') || 'intro').replace('found', 'library')) as Step,
      tried: q.has('tried'), hidden: q.has('hidden'), play: q.has('play'), stillHeat: q.has('still-heat'),
    }} />
  </div>,
);
