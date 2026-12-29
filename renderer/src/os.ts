// Pandora's words are written for Windows. On a Mac the same sentence names the Mac's own things: ⌘ for Ctrl, the menu
// bar for the tray. Anything that names a key, Windows or the PC goes through os(). Never what somebody saved.
// Keys are stored the same way everywhere ("Ctrl+Alt+Down"); on a Mac "Ctrl" is ⌘ (keymap.ts, lib/keys.js).
export const MAC = typeof navigator !== 'undefined' && /^Mac/.test(navigator.platform);
const WORDS: [RegExp, string][] = [
  [/Some apps open their View menu with it/g, 'In other apps it types √'],
  [/Apps run as administrator don’t allow it/g, 'The first time, macOS asks for your permission'],
  [/Win Shift S/g, '⌃ ⇧ ⌘ 4'], [/Start with Windows/g, 'Open at login'], [/when you sign in/g, 'when you log in'], [/as soon as you sign in/g, 'as soon as you log in'],
  [/the Recycle Bin/g, 'the Trash'], [/File Explorer|Explorer/g, 'Finder'], [/OneDrive/g, 'iCloud Drive'], [/Documents\\Pandora/g, 'Documents/Pandora'],
  [/\btaskbar\b/g, 'Dock'], [/\btray\b/g, 'menu bar'], [/\bPC\b/g, 'Mac'], [/\bWindows\b/g, 'macOS'],
  [/\bCtrl\b/g, '⌘'], [/\bAlt(?= [A-Z↑↓]\b| [↑↓]| Shift| ⇧|,| or)/g, '⌥'], [/or Alt\b/g, 'or ⌥'], [/\bShift(?= [A-Z↑↓]| Click)/g, '⇧'],
];
export const os = (text: string) => (MAC ? WORDS.reduce((t, [from, to]) => t.replace(from, to), text) : text);
