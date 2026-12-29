// Every animation worth watching: how to get there (`before`), and what sets it off (`go`).
//
// limit: by when everything must have stopped, in ms after the press. The house rule is about 350, plus a little for
// the measuring. Kyma, the colour wave behind a save, may take 2 seconds: those say so, with why.
// goesOn: something keeps counting down afterwards (a pill that closes by itself), so the last picture may still change.
const S = require('../visual/states');
const { btn, card, article, strip, sidebar, settingsPage, bring, openSave, settle } = S;
const PIC = 'Fintech dashboard — dark mode', NEXT = 'Pricing table snippet';
const press = (p, name, exact) => btn(p, name, exact).click();
const KYMA = process.platform === 'darwin' && process.env.CI ? 4500 : 3200; // the wave, its preview and the pill together (GitHub's Macs draw it without a graphics card)
const cardMenu = async (p) => { await article(p, PIC).click({ button: 'right', position: { x: 40, y: 40 } }); await settle(p); };
const settings = (p) => p.getByRole('navigation', { name: 'Library' });

const GALLERY = [
  { name: 'save-opens', go: (p) => card(p, PIC).click({ position: { x: 14, y: 90 } }) },
  { name: 'save-closes', before: (p) => openSave(p, PIC), go: (p) => p.keyboard.press('Escape') },
  { name: 'save-next', before: (p) => openSave(p, PIC), go: (p) => p.keyboard.press('ArrowRight') },
  { name: 'details-panel', before: (p) => openSave(p, PIC), go: (p) => press(p, /^(Expand|Collapse) details$/) },
  { name: 'details-tags', before: (p) => S.withDetails(p, NEXT), go: (p) => press(p, /Change labels$/) },
  { name: 'save-bar', before: (p) => openSave(p, PIC), go: (p) => p.locator('.pd-save-bar').getByRole('button', { name: /^Copy/ }).hover() },
  { name: 'comment-opens', before: (p) => openSave(p, PIC), go: (p) => press(p, /^Comment 1:/) },
  { name: 'sidebar-closes', go: (p) => press(p, 'Hide sidebar', true) },
  { name: 'sidebar-opens', before: async (p) => { await press(p, 'Hide sidebar', true); await settle(p, 900); }, go: (p) => press(p, 'Show sidebar', true) },
  { name: 'sidebar-section', go: (p) => settings(p).getByRole('button', { name: /^Collections/ }).first().click() },
  { name: 'page-notes', go: (p) => p.getByRole('navigation', { name: 'Pages' }).getByRole('button', { name: 'Notes', exact: true }).click() },
  { name: 'page-collections', go: (p) => p.getByRole('navigation', { name: 'Pages' }).getByRole('button', { name: 'Collections', exact: true }).click() },
  { name: 'page-settings', go: (p) => press(p, 'Settings', true), limit: 1600, goesOn: true, why: 'the little films on the cards fade in once they are loaded, and play' },
  { name: 'settings-next-page', before: (p) => settingsPage(p, 'library'), go: (p) => p.getByRole('navigation', { name: 'Settings' }).getByRole('button', { name: 'Shortcuts', exact: true }).click() },
  { name: 'row-screenshots', go: (p) => settings(p).getByRole('button', { name: /^Links/ }).first().click() },
  { name: 'filters-open', go: (p) => press(p, 'Filters', true) },
  { name: 'filter-picked', before: async (p) => { await press(p, 'Filters', true); await settle(p, 900); }, go: (p) => p.getByRole('region', { name: 'Filters' }).getByRole('button', { name: /^Pinterest/ }).click() },
  { name: 'sort-menu', go: (p) => press(p, 'Recent') },
  { name: 'sort-changes', before: async (p) => { await press(p, 'Recent'); await settle(p); }, go: (p) => p.getByRole('menuitemradio', { name: /^Title/ }).click() },
  { name: 'card-hover', go: (p) => article(p, PIC).hover({ position: { x: 40, y: 60 } }) },
  { name: 'card-menu', go: (p) => article(p, PIC).click({ button: 'right', position: { x: 40, y: 40 } }) },
  { name: 'selection-starts', go: (p) => card(p, PIC).click({ modifiers: ['ControlOrMeta'], position: { x: 14, y: 90 } }) },
  { name: 'toast', before: async (p) => { await article(p, PIC).hover(); await settle(p, 500); }, go: (p) => article(p, PIC).getByRole('button', { name: /^Copy/ }).first().click() },
  { name: 'delete', dirty: true, before: cardMenu, go: (p) => p.getByRole('menuitem', { name: /^Delete/ }).click() },
  { name: 'delete-undo', dirty: true, before: async (p) => { await cardMenu(p); await p.getByRole('menuitem', { name: /^Delete/ }).click(); await settle(p, 900); }, go: (p) => press(p, 'Undo') },
  { name: 'search-opens', go: (p) => press(p, 'Search saves') },
  { name: 'search-typed', before: async (p) => { await press(p, 'Search saves'); await settle(p, 900); }, go: (p) => p.keyboard.press('p') },
  { name: 'search-closes', before: async (p) => { await press(p, 'Search saves'); await settle(p, 900); }, go: (p) => p.keyboard.press('Escape') },
  { name: 'dialog-new-collection', before: (p) => strip(p, 'Collections'), go: (p) => press(p, /^New collection/) },
  { name: 'dialog-closes', before: async (p) => { await strip(p, 'Collections'); await press(p, /^New collection/); await settle(p, 900); }, go: (p) => p.keyboard.press('Escape') },
  { name: 'customize-sidebar', go: (p) => press(p, 'Customize sidebar', true) },
  { name: 'shortcuts-sheet', before: (p) => p.mouse.click(5, 300), go: (p) => p.keyboard.press('Shift+?') },
  { name: 'note-tick', dirty: true, before: (p) => openSave(p, 'Before 1.4'), go: (p) => p.getByRole('checkbox', { name: /Nested folders/ }).first().click() },
  { name: 'note-new-piece', dirty: true, before: (p) => openSave(p, 'Prompt for hero illustrations'), go: (p) => press(p, 'List', true) },
  { name: 'note-shown', before: async (p) => { await openSave(p, 'Studio wifi'); await press(p, /^Show (?!sidebar)/); await settle(p, 700); }, go: (p) => p.getByRole('dialog', { name: /Show this save/ }).getByRole('button', { name: 'Show', exact: true }).click() },
  { name: 'light-mode', dirty: true, before: (p) => settingsPage(p, 'look'), go: (p) => p.getByRole('switch', { name: /^Light/ }).first().click(), limit: 1500, goesOn: true, why: 'the cord swings back' },
  { name: 'theme-changes', dirty: true, before: (p) => settingsPage(p, 'look'), go: (p) => p.getByRole('radio', { name: /Hephaestus/ }).click(), limit: 700, why: 'a soft crossfade of the whole window' },
  { name: 'update-banner', go: (p, c) => c.sendUpdate(S.upd('available', { version: '1.4.0', date: '2026-12-01T10:00:00.000Z', releases: S.RELEASES, installable: true })) },
  { name: 'offline-banner', go: (p) => p.evaluate(() => window.dispatchEvent(new Event('offline'))) },
  { name: 'tour-starts', before: (p) => settingsPage(p, 'tour'), go: (p) => press(p, 'Replay the tour'), limit: 900, why: 'it goes back to the gallery first' },
  { name: 'tour-next', before: async (p) => { await settingsPage(p, 'tour'); await press(p, 'Replay the tour'); await settle(p, 1200); }, go: (p) => press(p, 'Next', true) },
  { name: 'drop-saved', dirty: true, go: (p) => S.dropOn(p, S.dropPics(1, 200)), limit: KYMA + 400, goesOn: true, why: 'Kyma' },
  { name: 'trash-emptied', dirty: true, before: async (p) => { await sidebar(p, 'Trash'); await press(p, 'Empty Trash'); await settle(p, 700); }, go: (p) => p.getByRole('dialog').getByRole('button', { name: 'Empty Trash' }).click(), limit: KYMA, goesOn: true, why: 'the wave that empties it' },
];

const menu = (w) => w.evaluate(() => document.querySelector('button[aria-label="Paste into Pandora"]').dispatchEvent(new MouseEvent('contextmenu', { bubbles: true })));
const save = (w) => w.getByRole('button', { name: /^Save/ }).first().click();
const BUBBLE = [
  { name: 'bubble-menu', go: menu },
  { name: 'bubble-opens', before: async (w) => { await menu(w); await settle(w, 900); }, go: (w) => w.getByRole('menuitem', { name: /Open quick save/ }).click(), limit: 600, why: 'the window grows with it' },
  { name: 'bubble-closes', goesOn: true, before: S.widgetOpen, go: (w) => w.keyboard.press('Escape'), limit: 600, why: 'the window shrinks with it' },
  { name: 'bubble-pasted', before: S.widgetOpen, go: (w, c) => S.pasteImage(w, c) },
  { name: 'bubble-dupe', before: S.widgetOpen, go: (w, c) => S.pasteImage(w, c, true), limit: 700, why: 'it shakes its head' },
  { name: 'bubble-saved', dirty: true, before: async (w, c) => { await S.widgetOpen(w); await S.pasteImage(w, c); }, go: save, limit: KYMA, goesOn: true, why: 'Kyma' },
  { name: 'bubble-drop', dirty: true, go: (w) => S.dropOn(w, S.dropPics(1, 110), { sel: 'button[aria-label="Paste into Pandora"]' }), limit: KYMA, goesOn: true, why: 'the pill fills, then Kyma' },
];

const quick = (c) => c.send('mneme', 'widget:quick');
const open = (w, c) => S.shelfOpen(w, c);
const SHELF = [
  { name: 'shelf-comes-down', before: (w, c) => S.lit(w, c), go: (w, c) => c.send('mneme', 'mneme:over', true), limit: 700, why: 'it waits 350 ms for the mouse to mean it' },
  { name: 'shelf-opens', go: (w, c) => c.send('mneme', 'widget:open'), limit: 600, why: 'the whole Shelf slides' },
  { name: 'shelf-closes', before: open, go: (w) => w.keyboard.press('Escape'), limit: 600, why: 'the whole Shelf slides' },
  { name: 'shelf-goes-dull', before: open, go: (w, c) => c.cursor(5, 900), limit: 900, why: 'the light fades slowly' },
  { name: 'shelf-saved', dirty: true, before: (w, c) => S.copyFiles(c, S.newPic(c, 21)), go: (w, c) => quick(c), limit: KYMA, goesOn: true, why: 'Kyma, and the preview below' },
  { name: 'shelf-dupe', dirty: true, before: (w, c) => S.copyFiles(c, require('path').join(c.lib.root, 'images', 'save01.png')), go: (w, c) => quick(c), limit: KYMA, goesOn: true, why: 'the red wave' },
  { name: 'shelf-nothing-copied', before: (w, c) => S.copyText(c, ''), go: (w, c) => quick(c), limit: 900, why: 'it slides in to say so' },
  { name: 'shelf-saved-open', dirty: true, before: async (w, c) => { await open(w, c); await S.copyFiles(c, S.newPic(c, 22)); }, go: (w, c) => quick(c), limit: KYMA, goesOn: true, why: 'Kyma behind the new card' },
  { name: 'shelf-look-opens', before: open, go: (w) => w.locator('[data-clip]').first().evaluate((e) => e.querySelector('[aria-label^="Preview "]').click()), limit: 600, why: 'the window grows with it' },
  { name: 'shelf-tag-picked', before: open, go: (w) => w.getByRole('button', { name: /^Dashboards I love/ }).click() },
  { name: 'shelf-menu', before: open, go: (w) => w.locator('[data-clip]').first().click({ button: 'right' }) },
];

const begin = async (p) => { await p.getByText('Welcome to Pandora').waitFor({ timeout: 15000 }); await settle(p, 1200); };
const go = (p) => p.getByRole('dialog', { name: 'Set up Pandora' }).getByRole('button', { name: 'Get started' }).click();
const SETUP = [
  { name: 'setup-starts', before: begin, go, limit: 900, why: 'the logo travels up' },
  { name: 'setup-next-step', goesOn: true, before: async (p) => { await begin(p); await go(p); await settle(p, 1200); }, go: (p) => press(p, 'Continue', true) },
  { name: 'setup-look-picked', dirty: true, goesOn: true, before: async (p) => { await begin(p); await go(p); await settle(p, 1200); await press(p, 'Continue', true); await settle(p, 900); }, go: (p) => p.getByRole('radio', { name: /Elpis/ }).click(), limit: 700, why: 'a soft crossfade of the whole window' },
  { name: 'setup-ready', dirty: true, before: begin, go: (p) => press(p, 'Skip, use the defaults'), limit: 2500, goesOn: true, why: 'the end of setup' },
];

module.exports = { gallery: GALLERY, widget: BUBBLE, shelf: SHELF, setup: SETUP };
