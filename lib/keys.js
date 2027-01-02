// Which keys do what (lib/actions.json is the list; the page reads the same one). An action works in one place:
//   win    from any app, held with Windows or macOS
//   app    in Pandora's window        save   on an open save, in that window        shelf   on the open Shelf
// Keys are written "Ctrl+Alt+Down". '' is none. Electron says CommandOrControl for Ctrl: only at its door.
// On a Mac the same keys are ⌘ ⌥ ⇧: "Ctrl" is ⌘ there, everywhere, and only what somebody reads says so (say()).
const MAC = process.platform === 'darwin', OS = MAC ? 'macOS' : 'Windows', MODS = MAC ? '⌘ or ⌥' : 'Ctrl or Alt';
const ACTIONS = require('./actions.json');
const NAMED = 'Up|Down|Left|Right|Space|Delete|Insert|Home|End|PageUp|PageDown|Backspace|Enter';
const SHAPE = new RegExp(`^(Ctrl\\+)?(Alt\\+)?(Shift\\+)?([A-Z0-9]|F([1-9]|1\\d|2[0-4])|num\\d|${NAMED}|[-=\`\\[\\]\\\\;',./?!@#$%^&*()_:"<>{}|~])$`);
const strong = (acc) => /^(Ctrl|Alt)\+/.test(acc) || /(^|\+)F\d+$/.test(acc); // safe while someone types
/** Held by Windows or by Pandora itself, whatever is picked. */
const FIXED = { win: MAC ? ['Ctrl+Space', 'Ctrl+Q', 'Ctrl+W', 'Ctrl+H', 'Ctrl+M', 'Ctrl+Alt+Space', 'Ctrl+Shift+Q', 'Ctrl+Shift+3', 'Ctrl+Shift+4', 'Ctrl+Shift+5'] : ['F12', 'Alt+F4', 'Ctrl+Alt+Delete'], app: ['Ctrl+V', 'Ctrl+Z', 'Ctrl+Shift+Z', 'Ctrl+Y', 'Enter', 'Alt+F4', 'Ctrl+=', 'Ctrl+-', 'Ctrl+0', 'Ctrl+num0'],
  shelf: ['Ctrl+V', 'Ctrl+C', 'Ctrl+A', 'Enter', 'Left', 'Right', 'Up', 'Down', 'Alt+F4', ...'123456789'.split('').map((n) => `Ctrl+${n}`)] };
if (MAC) for (const p of ['app', 'shelf']) FIXED[p].push('Ctrl+Q', 'Ctrl+W', 'Ctrl+H', 'Ctrl+M');
FIXED.save = FIXED.app;

const active = (helper) => ACTIONS.filter((a) => !a.for || a.for.includes(helper));
const plain = (acc) => String(acc || '').replace('CommandOrControl', 'Ctrl');
/** As somebody reads them: "Ctrl Alt Down", on a Mac "⌘ ⌥ ↓". */
const GLYPH = { Ctrl: '⌘', Alt: '⌥', Shift: '⇧', Up: '↑', Down: '↓', Left: '←', Right: '→', Delete: '⌫' };
const say = (acc) => plain(acc).split('+').map((k) => (MAC && GLYPH[k]) || k).join(' ');
const electron = (acc) => plain(acc).replace(/^Ctrl\b/, 'CommandOrControl');

/** Why these keys can't be used there, or ''. */
function wrong(acc, place) {
  if (!acc) return '';
  if (!SHAPE.test(acc)) return 'Those keys can’t be used. Try others';
  if (FIXED[place].includes(acc)) return place === 'win' ? `${OS} keeps those keys for itself` : 'Those keys always do the same thing in Pandora';
  if (place === 'win' && !strong(acc)) return `From any app it needs ${MODS}, or an F key`;
  if (place === 'shelf' && !strong(acc) && !new RegExp(`(^|\\+)(${NAMED})$`).test(acc)) return `Add ${MODS}: on the Shelf, typing searches`;
  return '';
}
// Keys held with Windows never reach Pandora's own window, so they clash with everything.
const meet = (a, b) => a === 'win' || b === 'win' || (a === 'shelf') === (b === 'shelf');
/** The action that has these keys already, where both would hear them. */
const clash = (map, id, acc, helper) => {
  if (!acc) return null;
  const list = active(helper), me = list.find((a) => a.id === id) || ACTIONS.find((a) => a.id === id);
  return list.find((a) => a.id !== id && map[a.id] === acc && meet(a.in, me.in)) || null;
};
/** What every action has now: what was picked, else what it comes with. */
const keymap = (settings) => {
  const out = {};
  for (const a of ACTIONS) { const v = a.in === 'win' ? settings[a.id] : (settings.keys || {})[a.id]; out[a.id] = typeof v === 'string' ? plain(v) : a.keys; }
  return out;
};
/** Checks a set of changes together, so two actions can trade. Throws what to say. */
function check(map, changes, helper) {
  const next = { ...map };
  for (const [id, acc] of Object.entries(changes)) {
    const a = ACTIONS.find((x) => x.id === id); if (!a || typeof acc !== 'string') throw new Error('Unknown shortcut');
    const w = wrong(acc, a.in); if (w) throw new Error(w);
    next[id] = acc;
  }
  for (const id of Object.keys(changes)) { const c = clash(next, id, next[id], helper); if (c) throw new Error(`Already used for “${c.name}”`); }
  return next;
}
// What these do nearly everywhere else. Taken from any app, they stop doing it, so it is said first.
const EVERYDAY = { 'Ctrl+C': 'copies', 'Ctrl+X': 'cuts', 'Ctrl+V': 'pastes', 'Ctrl+Z': 'undoes', 'Ctrl+Y': 'redoes', 'Ctrl+A': 'selects everything', 'Ctrl+S': 'saves', 'Ctrl+F': 'finds', 'Ctrl+P': 'prints',
  'Ctrl+N': 'opens a new window', 'Ctrl+T': 'opens a new tab', 'Ctrl+W': 'closes a tab', 'Ctrl+O': 'opens a file', 'Ctrl+R': 'reloads', 'Ctrl+L': 'goes to the address bar', 'Ctrl+B': 'makes text bold', 'Ctrl+I': 'makes text italic', 'Ctrl+U': 'underlines', 'Ctrl+K': 'adds a link or searches',
  'Ctrl+Shift+T': 'brings back a closed tab', 'Ctrl+Shift+V': 'pastes without formatting', 'Ctrl+Enter': 'sends', 'Ctrl+Insert': 'copies', 'Ctrl+Backspace': 'deletes a word', 'Ctrl+Delete': 'deletes a word', 'Ctrl+Home': 'goes to the top', 'Ctrl+End': 'goes to the end',
  'Ctrl+Left': 'moves by a word', 'Ctrl+Right': 'moves by a word', 'Alt+Left': 'goes back', 'Alt+Right': 'goes forward', 'Alt+Space': 'opens the window menu', F1: 'opens help', F2: 'renames', F3: 'finds the next one', F5: 'reloads', F11: 'fills the screen' };
if (MAC) { // what differs on a Mac
  for (const k of ['Ctrl+Y', 'Ctrl+Insert', 'Ctrl+Home', 'Ctrl+End', 'Alt+Space', 'F1', 'F2', 'F3', 'F5']) delete EVERYDAY[k];
  Object.assign(EVERYDAY, { 'Ctrl+Shift+Z': 'redoes', 'Ctrl+,': 'opens settings', 'Ctrl+Backspace': 'deletes to the start of the line', 'Ctrl+Delete': 'deletes to the start of the line', 'Ctrl+Left': 'goes to the start of the line', 'Ctrl+Right': 'goes to the end of the line', 'Alt+Left': 'moves by a word', 'Alt+Right': 'moves by a word', 'Ctrl+Up': 'goes to the top', 'Ctrl+Down': 'goes to the end', 'Alt+Delete': 'deletes a word', F11: 'shows the desktop' });
}
/** Before anything changes: can this action have these keys, whose are they, and what would be lost? */
function ask(map, id, acc, helper) {
  const a = active(helper).find((x) => x.id === id) || ACTIONS.find((x) => x.id === id), no = wrong(acc, a.in);
  if (no) return { wrong: no };
  const c = clash(map, id, acc, helper);
  if (c) { const back = map[id], fits = !!back && !wrong(back, c.in) && !clash({ ...map, [id]: acc }, c.id, back, helper); return { clash: { id: c.id, name: c.name, gets: fits ? back : '' } }; }
  return a.in === 'win' && EVERYDAY[acc] ? { warn: `${say(acc)} ${EVERYDAY[acc]} in other apps. Pandora would take it over` } : {};
}
module.exports = { ask, ACTIONS, active, plain, say, electron, strong, wrong, clash, keymap, check };
