// The keys somebody presses for a new shortcut, as Electron writes them ("Ctrl+Alt+Down"), or what is wrong with them.
// Used by Settings and by setup; main.js checks the same again.
const ARROWS: Record<string, string> = { ArrowUp: 'Up', ArrowDown: 'Down', ArrowLeft: 'Left', ArrowRight: 'Right' };

/** null while only Ctrl, Alt or Shift is down. */
export function keysPressed(e: KeyboardEvent): { acc?: string; wrong?: string } | null {
  if (['Control', 'Shift', 'Alt', 'Meta'].includes(e.key)) return null;
  const arrow = ARROWS[e.key], k = arrow || (/^[a-z0-9]$/i.test(e.key) ? e.key.toUpperCase() : '');
  if (!k || !(e.ctrlKey || e.altKey)) return { wrong: 'Use Ctrl or Alt, plus a letter, a number or an arrow' };
  // Ctrl or Alt alone with an arrow moves through text and pages in nearly every app.
  if (arrow && !(e.ctrlKey && e.altKey)) return { wrong: 'With an arrow, use Ctrl and Alt together' };
  return { acc: [e.ctrlKey && 'Ctrl', e.altKey && 'Alt', e.shiftKey && 'Shift', k].filter(Boolean).join('+') };
}
