// Every screen, dialog, menu, widget state, setup step, toast and empty/error
// state the visual suite photographs. Each state starts from a freshly
// reloaded window, gets itself into place with `go`, and is then captured at
// every window size (`sizes: 'all'`) or once at the middle size (`'half'`).
//
// launch: which app start it needs (see LAUNCHES). win: which window.
const settle = (p, ms = 700) => p.waitForTimeout(ms);
const btn = (p, name, exact = false) => p.getByRole('button', { name, exact }).first();
const clickBtn = async (p, name, exact) => { await btn(p, name, exact).click(); await settle(p); };
// A card's button is "Open <title>", plus ", <site>" when the card shows a site name instead of a picture.
// a note made on the spot, so a screen can show a kind the fixture doesn't have
const newNote = async (p, text, title) => { await p.evaluate(([t, ti]) => window.pandora.quickSaveText(t, null, ti), [text, title]); await settle(p, 900); };
const openName = (title) => new RegExp(`^Open ${title.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(, .*)?$`);
const article = (p, title) => p.locator('article').filter({ has: p.getByRole('button', { name: openName(title) }) }).first();
// The card menu closes on any scroll, so bring the card into view first, then right-click it.
const rightClick = async (p, title) => { const a = article(p, title); await a.scrollIntoViewIfNeeded(); await settle(p, 500); await a.click({ button: 'right' }); await settle(p); };
const openSave = async (p, title) => { await p.getByRole('button', { name: openName(title) }).first().click(); await settle(p, 1200); };
const openSections = (p) => p.evaluate(() => document.querySelectorAll('nav[aria-label="Library"] button[aria-expanded="false"]').forEach((b) => b.click()));
const sidebar = async (p, label) => { await openSections(p); await settle(p, 500); await p.getByRole('navigation', { name: 'Library' }).getByRole('button', { name: label }).first().click(); await settle(p, 900); };
// a page on the icon strip: Gallery, Notes, Collections
const strip = async (p, label) => { await p.getByRole('navigation', { name: 'Pages' }).getByRole('button', { name: label, exact: true }).click(); await settle(p, 900); };
const settingsPage = async (p, page) => { await btn(p, 'Settings', true).click(); await settle(p, 900); if (page) { await p.locator(`[data-page="${page}"]`).click(); await settle(p, 700); } };
const T0 = '2026-12-01T10:00:00.000Z';
const RELEASES = [
  { version: '1.4.0', name: 'Pandora 1.4.0', date: T0, url: 'https://github.com/himangbhardwaj0101/pandora/releases/tag/v1.4.0', installable: true,
    notes: '## New\n- **Boards**: drag saves into a free-form board.\n- Search now reads text in links too.\n\n## Fixed\n- Cards no longer overlap when a very wide snip sits next to a very tall page at 125% scale, which used to happen when the window was snapped to half the screen.\n- Theme names fit in Settings › Look at any size.' },
  { version: '1.3.1', name: 'Pandora 1.3.1', date: T0, url: 'https://github.com/himangbhardwaj0101/pandora/releases/tag/v1.3.1', installable: true, notes: '- Small fixes.' },
];
const upd = (phase, extra = {}) => ({ phase, current: '1.3.0', canInstall: true, page: 'https://github.com/himangbhardwaj0101/pandora/releases', lastChecked: T0, ...extra });

const GALLERY = [
  { name: 'gallery', sizes: 'all', go: async () => {} },
  { name: 'gallery-scrolled-end', sizes: 'all', go: async (p) => { await p.evaluate(() => { const s = [...document.querySelectorAll('*')].filter((e) => e.scrollHeight > e.clientHeight + 40 && /(auto|scroll)/.test(getComputedStyle(e).overflowY)); const m = s.sort((a, b) => b.clientWidth - a.clientWidth)[0] || document.scrollingElement; m.scrollTop = m.scrollHeight; window.scrollTo(0, document.body.scrollHeight); }); await settle(p, 1200); } },
  { name: 'card-hover', sizes: 'all', go: async (p) => { await article(p, 'Full landing page, scrolled to the very bottom').hover(); await settle(p, 500); }, keepMouse: true },
  { name: 'card-menu', sizes: 'all', go: async (p) => { await rightClick(p, 'Saved everywhere'); } },
  { name: 'card-menu-move', sizes: 'half', go: async (p) => { await rightClick(p, 'Saved everywhere'); await p.getByRole('menuitem', { name: 'Move to' }).click(); await settle(p); } },
  { name: 'sort-menu', sizes: 'half', go: async (p) => { await clickBtn(p, 'Recent'); } },
  { name: 'filters', sizes: 'all', go: async (p) => { await clickBtn(p, 'Filters', true); } },
  { name: 'filters-colour', sizes: 'half', go: async (p) => { await clickBtn(p, 'Filters', true); await clickBtn(p, 'By colour'); } },
  { name: 'search', sizes: 'all', go: async (p) => { await clickBtn(p, 'Search saves'); } },
  { name: 'search-query', sizes: 'all', go: async (p) => { await clickBtn(p, 'Search saves'); await p.keyboard.type('pr'); await settle(p); } },
  { name: 'search-no-results', sizes: 'half', go: async (p) => { await clickBtn(p, 'Search saves'); await p.keyboard.type('zzqx nothing here'); await settle(p); } },
  { name: 'details', sizes: 'all', go: (p) => openSave(p, 'Fintech dashboard — dark mode') },
  { name: 'details-tall-page', sizes: 'all', go: (p) => openSave(p, 'Full landing page, scrolled to the very bottom') },
  { name: 'details-wide-snip', sizes: 'all', go: (p) => openSave(p, 'Navbar snip') },
  { name: 'details-link-no-picture', sizes: 'all', go: (p) => openSave(p, 'Article on spacing (no preview)') },
  { name: 'details-long-title', sizes: 'all', go: (p) => openSave(p, 'A whole sentence of a title, the kind you get when a page has no proper title and Pandora keeps the first line of text it found on the page instead') },
  { name: 'details-unbroken-title', sizes: 'half', go: (p) => openSave(p, 'Supercalifragilisticexpialidocious-design-system-tokens-v2-final-FINAL-reallyfinal.png') },
  { name: 'details-many-collections', sizes: 'half', go: (p) => openSave(p, 'Saved everywhere') },
  { name: 'details-analysing', sizes: 'half', go: (p) => openSave(p, 'Analysing a fresh grab') },
  // the collection picker (Linear-style labels): L in the details panel, typing a new name, and the chip on a card
  { name: 'details-collections', sizes: 'all', go: async (p) => { await openSave(p, 'Saved everywhere'); await p.keyboard.press('l'); await settle(p, 900); } },
  { name: 'details-collections-new', sizes: 'half', go: async (p) => { await openSave(p, 'Saved everywhere'); await p.keyboard.press('l'); await settle(p, 600); await p.keyboard.type('Moodboard for spring'); await settle(p, 700); } },
  { name: 'card-collections', sizes: 'half', go: async (p) => { const a = article(p, 'Saved everywhere'); await a.scrollIntoViewIfNeeded(); await a.hover(); await settle(p, 400); await a.locator('[data-slot=popover-trigger]').first().click(); await settle(p, 900); } },
  // notes and masking: the Notes view, a note open, a masked note (hidden, then shown), a picture whose text holds a key, writing a note
  { name: 'notes', sizes: 'all', go: (p) => strip(p, 'Notes') },
  { name: 'details-note', sizes: 'all', go: (p) => openSave(p, 'Prompt for hero illustrations') },
  { name: 'details-note-colour', sizes: 'half', go: async (p) => { await newNote(p, '#7735FF', '#7735FF'); await openSave(p, '#7735FF'); } },
  { name: 'details-note-link', sizes: 'half', go: async (p) => { await newNote(p, 'https://transitions.dev/components/to-do-reorder', 'transitions.dev'); await openSave(p, 'transitions.dev'); } },
  { name: 'details-note-list', sizes: 'half', go: async (p) => { await newNote(p, "Before 1.4\n- [x] Fix the gallery gap\n- [x] Light mode switch\n- [ ] What's new list\n- [ ] Nested folders\n- [ ] Column picker", 'Before 1.4'); await openSave(p, 'Before 1.4'); } },
  { name: 'details-note-masked', sizes: 'all', go: (p) => openSave(p, 'Studio wifi') },
  { name: 'details-note-shown', sizes: 'half', go: async (p) => { await openSave(p, 'Studio wifi'); await p.getByRole('button', { name: /^Show( for 30 s)?$/ }).first().click(); await settle(p, 600); await p.getByRole('dialog', { name: /Show this save/ }).getByRole('button', { name: 'Show', exact: true }).click(); await settle(p); } },
  { name: 'reveal-ask', sizes: 'all', go: async (p) => { await openSave(p, 'Studio wifi'); await p.getByRole('button', { name: 'Show', exact: true }).first().click(); await settle(p, 800); } },
  { name: 'unmask-ask', sizes: 'all', go: async (p) => { await openSave(p, 'Studio wifi'); await p.getByRole('button', { name: 'Stop masking', exact: true }).first().click(); await settle(p, 800); } },
  { name: 'selection-masked', sizes: 'half', go: async (p) => { const b = p.getByRole('button', { name: openName('Studio wifi') }); await b.scrollIntoViewIfNeeded(); await b.click({ modifiers: ['Control'] }); await settle(p, 900); } },
  { name: 'details-sensitive', sizes: 'all', go: (p) => openSave(p, 'Dashboard with an API key showing') },
  { name: 'note-dialog', sizes: 'all', go: async (p) => { await p.mouse.click(5, 300); await p.keyboard.press('n'); await settle(p, 700); await p.keyboard.type('Client portal\nlogin: studio@acme.test\npassword: Orchard-77-blue'); await settle(p, 600); } },
  { name: 'search-note', sizes: 'half', go: async (p) => { await clickBtn(p, 'Search saves'); await p.keyboard.type('wifi'); await settle(p); } },
  // tooltips: the first one after 1.2 s, with its shortcut as keys; a cut-off name shows in full
  { name: 'tooltip', sizes: 'half', keepMouse: true, go: async (p) => { await btn(p, 'Settings', true).hover(); await settle(p, 1700); } },
  { name: 'tooltip-truncated', sizes: 'half', keepMouse: true, go: async (p) => { await openSections(p); await settle(p, 700); await p.getByRole('navigation', { name: 'Library' }).getByRole('button', { name: /^Interfaces I want to steal/ }).first().hover(); await settle(p, 1700); } },
  { name: 'selection', sizes: 'all', go: async (p) => { await p.getByRole('button', { name: 'Open Navbar snip', exact: true }).click({ modifiers: ['Control'] }); await p.getByRole('button', { name: 'Open Pricing table snippet', exact: true }).click({ modifiers: ['Control'] }).catch(() => {}); await settle(p, 900); } },
  { name: 'collection-long-name', sizes: 'all', go: (p) => sidebar(p, 'Interfaces I want to steal for the redes') },
  { name: 'collection-empty', sizes: 'all', go: (p) => sidebar(p, 'Empty states') },
  { name: 'unsorted', sizes: 'half', go: (p) => sidebar(p, 'Unsorted') },
  { name: 'links', sizes: 'half', go: (p) => sidebar(p, 'Links') },
  { name: 'collections', sizes: 'all', go: (p) => strip(p, 'Collections') },
  { name: 'collections-new', sizes: 'all', go: async (p) => { await strip(p, 'Collections'); await btn(p, /^New collection/).click(); await settle(p, 900); } },
  { name: 'collections-menu', sizes: 'half', go: async (p) => { await strip(p, 'Collections'); await p.getByRole('button', { name: /^More/ }).first().click(); await settle(p); } },
  { name: 'trash', sizes: 'all', go: (p) => sidebar(p, 'Trash') },
  { name: 'trash-scrolled-end', sizes: 'half', go: async (p) => { await sidebar(p, 'Trash'); await p.evaluate(() => { for (const e of document.querySelectorAll('*')) if (e.scrollHeight > e.clientHeight + 40 && /(auto|scroll)/.test(getComputedStyle(e).overflowY)) e.scrollTop = e.scrollHeight; }); await settle(p, 900); } },
  { name: 'settings-library', sizes: 'all', go: (p) => settingsPage(p, 'library') },
  { name: 'settings-backup', sizes: 'all', go: (p) => settingsPage(p, 'backup') },
  { name: 'settings-widget', sizes: 'all', go: (p) => settingsPage(p, 'widget') },
  { name: 'settings-shortcuts', sizes: 'all', go: (p) => settingsPage(p, 'shortcuts') },
  { name: 'settings-look', sizes: 'all', go: (p) => settingsPage(p, 'look') },
  { name: 'settings-windows', sizes: 'all', go: (p) => settingsPage(p, 'windows') },
  { name: 'settings-about', sizes: 'all', go: (p) => settingsPage(p, 'about') },
  { name: 'settings-about-checking', sizes: 'half', go: async (p, c) => { await settingsPage(p, 'about'); await c.sendUpdate(upd('checking')); await settle(p); } },
  { name: 'settings-about-up-to-date', sizes: 'half', go: async (p, c) => { await settingsPage(p, 'about'); await c.sendUpdate(upd('none', { releases: [] })); await settle(p); } },
  { name: 'settings-about-available', sizes: 'all', go: async (p, c) => { await settingsPage(p, 'about'); await c.sendUpdate(upd('available', { version: '1.4.0', date: T0, releases: RELEASES, installable: true, url: RELEASES[0].url })); await settle(p, 900); } },
  { name: 'settings-about-downloading', sizes: 'half', go: async (p, c) => { await settingsPage(p, 'about'); await c.sendUpdate(upd('downloading', { version: '1.4.0', date: T0, releases: RELEASES, installable: true, percent: 42 })); await settle(p); } },
  { name: 'settings-about-ready', sizes: 'half', go: async (p, c) => { await settingsPage(p, 'about'); await c.sendUpdate(upd('ready', { version: '1.4.0', date: T0, releases: RELEASES, installable: true })); await settle(p); } },
  { name: 'settings-about-error', sizes: 'half', go: async (p, c) => { await settingsPage(p, 'about'); await c.sendUpdate(upd('error', { error: 'Couldn’t reach GitHub. Check your connection and try again.', during: 'check' })); await settle(p); } },
  { name: 'update-banner', sizes: 'all', go: async (p, c) => { await c.sendUpdate(upd('available', { version: '1.4.0', date: T0, releases: RELEASES, installable: true })); await settle(p, 1200); } },
  { name: 'update-banner-ready', sizes: 'half', go: async (p, c) => { await c.sendUpdate(upd('ready', { version: '1.4.0', date: T0, releases: RELEASES, installable: true })); await settle(p, 1200); } },
  { name: 'shortcuts-sheet', sizes: 'all', go: async (p) => { await p.mouse.click(5, 300); await p.keyboard.press('Shift+?'); await settle(p, 900); } },
  { name: 'toast-copied', sizes: 'half', go: async (p) => { const a = article(p, 'Pricing table snippet'); await a.hover(); await settle(p, 400); await a.getByRole('button', { name: /^Copy/ }).first().click(); await settle(p, 900); } },
  { name: 'offline-banner', sizes: 'all', go: async (p) => { await p.evaluate(() => window.dispatchEvent(new Event('offline'))); await settle(p, 900); } },
  { name: 'tour-1', sizes: 'all', go: async (p) => { await settingsPage(p, 'about'); await clickBtn(p, 'Replay the tour'); await settle(p, 900); } },
  { name: 'tour-2', sizes: 'half', go: async (p) => { await settingsPage(p, 'about'); await clickBtn(p, 'Replay the tour'); await settle(p, 600); await clickBtn(p, 'Next', true); await settle(p, 600); } },
  { name: 'tour-3', sizes: 'half', go: async (p) => { await settingsPage(p, 'about'); await clickBtn(p, 'Replay the tour'); await settle(p, 600); await clickBtn(p, 'Next', true); await clickBtn(p, 'Next', true); await settle(p, 600); } },
  { name: 'trash-emptied-wave', sizes: 'half', go: async (p) => { await sidebar(p, 'Trash'); await p.getByRole('button', { name: 'Empty Trash' }).first().click(); await settle(p, 500); await p.getByRole('dialog').getByRole('button', { name: 'Empty Trash' }).click(); await settle(p, 500); } },
];

// Separate app starts: a brand-new install (setup), an empty box, a library that went missing.
const SETUP = [
  { name: 'setup-welcome', sizes: 'all', go: async (p) => { await p.getByText('Welcome to Pandora').waitFor({ timeout: 15000 }); await settle(p, 1500); } },
  { name: 'setup-library', sizes: 'all', go: async (p) => { await p.getByText('Welcome to Pandora').waitFor({ timeout: 15000 }); await settle(p, 800); await p.getByRole('dialog', { name: 'Set up Pandora' }).getByRole('button', { name: 'Get started' }).click(); await settle(p, 1200); } },
  { name: 'setup-theme', sizes: 'all', go: async (p) => { await p.getByText('Welcome to Pandora').waitFor({ timeout: 15000 }); await settle(p, 800); await p.getByRole('dialog', { name: 'Set up Pandora' }).getByRole('button', { name: 'Get started' }).click(); await settle(p, 900); await clickBtn(p, 'Continue', true); await settle(p, 900); } },
  { name: 'setup-shortcut', sizes: 'all', go: async (p) => { await p.getByText('Welcome to Pandora').waitFor({ timeout: 15000 }); await settle(p, 800); await p.getByRole('dialog', { name: 'Set up Pandora' }).getByRole('button', { name: 'Get started' }).click(); await settle(p, 900); await clickBtn(p, 'Continue', true); await clickBtn(p, 'Continue', true); await settle(p, 900); } },
  { name: 'setup-paste', sizes: 'all', go: async (p) => { await p.getByText('Welcome to Pandora').waitFor({ timeout: 15000 }); await settle(p, 800); await p.getByRole('dialog', { name: 'Set up Pandora' }).getByRole('button', { name: 'Get started' }).click(); await settle(p, 900); await clickBtn(p, 'Continue', true); await clickBtn(p, 'Continue', true); await clickBtn(p, 'Continue', true); await settle(p, 900); } },
  { name: 'setup-ready', sizes: 'all', go: async (p) => { await p.getByText('Welcome to Pandora').waitFor({ timeout: 15000 }); await settle(p, 800); await clickBtn(p, 'Skip, use the defaults'); await settle(p, 1500); } },
];
const EMPTY = [
  { name: 'first-run-empty', sizes: 'all', go: async (p) => { await settle(p, 1200); } },
  { name: 'empty-trash', sizes: 'half', go: (p) => sidebar(p, 'Trash') },
  { name: 'empty-search', sizes: 'half', go: async (p) => { await clickBtn(p, 'Search saves'); } },
];
const MISSING = [
  { name: 'library-missing', sizes: 'all', go: async (p) => { await settle(p, 1200); } },
];

// The quick-save widget sizes itself, so it's captured once per scale.
const wbtn = (w) => w.locator('button[aria-label="Paste into Pandora"]');
const widgetOpen = async (w) => { await w.evaluate(() => document.querySelector('button[aria-label="Paste into Pandora"]').dispatchEvent(new MouseEvent('contextmenu', { bubbles: true }))); await settle(w, 800); await w.getByRole('menuitem', { name: /Open quick save/ }).click(); await settle(w, 1000); };
// A new picture (not in the library), or one that's already saved (the duplicate warning).
const pasteImage = async (w, c, dup = false) => {
  const fs = require('fs'), path = require('path');
  const b64 = (dup ? fs.readFileSync(path.join(c.lib.root, 'images', 'save03.png')) : require('../fixtures/messy-library').png(420, 300, '#0F172A', '#1E293B', '#22D3EE')).toString('base64');
  await w.evaluate((b64) => { const bin = atob(b64); const u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
    const dt = new DataTransfer(); dt.items.add(new File([u], 'pricing-table.png', { type: 'image/png' })); document.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true })); }, b64);
  await settle(w, 1500);
};
const WIDGET = [
  { name: 'widget-idle', go: async (w) => { await settle(w, 800); } },
  { name: 'widget-menu', go: async (w) => { await w.evaluate(() => document.querySelector('button[aria-label="Paste into Pandora"]').dispatchEvent(new MouseEvent('contextmenu', { bubbles: true }))); await settle(w, 900); } },
  { name: 'widget-open', go: widgetOpen },
  { name: 'widget-preview', go: async (w, c) => { await widgetOpen(w); await pasteImage(w, c); } },
  { name: 'widget-picker', go: async (w, c) => { await widgetOpen(w); await pasteImage(w, c); await w.locator('button[aria-haspopup=listbox]').click(); await settle(w, 800); } },
  { name: 'widget-duplicate', go: async (w, c) => { await widgetOpen(w); await pasteImage(w, c, true); } },
  { name: 'widget-saved', go: async (w, c) => { await widgetOpen(w); await pasteImage(w, c); await w.getByRole('button', { name: /^Save/ }).first().click(); await settle(w, 1200); } },
  { name: 'widget-move', go: async (w, c) => { await widgetOpen(w); await pasteImage(w, c); await w.getByRole('button', { name: /^Save/ }).first().click(); await settle(w, 1000); await w.getByRole('button', { name: /^Change/ }).first().click(); await settle(w, 900); } },
  { name: 'widget-note', go: async (w) => { await widgetOpen(w); await w.evaluate(() => { const dt = new DataTransfer(); dt.setData('text/plain', 'Guest wifi\nwifi password: lantern-2026'); document.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true })); }); await settle(w, 1200); } },
  { name: 'widget-link-unreachable', go: async (w) => { await widgetOpen(w); await w.evaluate(() => { const dt = new DataTransfer(); dt.setData('text/plain', 'https://pandora-visual-test.invalid/some/page'); document.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true })); }); await settle(w, 4000); } },
];

// Dropping files in to save (DropSave). Runs on its own app start, because
// every drop adds saves. Pictures are made fresh per state so none is a duplicate.
// `hold` keeps the pill mid-fill (window.__pdHoldDrop) so it can be photographed.
const dropPics = (n, seed, names) => {
  const { png } = require('../fixtures/messy-library');
  const cols = ['#0F172A', '#FDE68A', '#7C2D12', '#E0F2FE', '#14532D', '#F5F5F4', '#312E81', '#FECACA'];
  return Array.from({ length: n }, (_, k) => ({
    name: (names && names[k]) || `drop-${seed}-${k}.png`, type: 'image/png',
    b64: png(360 + seed * 7 + k * 13, 240 + k * 11, cols[(seed + k) % cols.length], cols[(seed + k + 3) % cols.length], '#22D3EE', k % 3).toString('base64'),
  }));
};
const dropOn = async (p, files, { sel = 'main', hold = false, extra = [] } = {}) => {
  await p.evaluate(({ files, sel, hold, extra }) => {
    window.__pdHoldDrop = hold;
    const dt = new DataTransfer();
    for (const f of files) { const bin = atob(f.b64); const u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); dt.items.add(new File([u], f.name, { type: f.type })); }
    for (const x of extra) dt.items.add(new File([x.text], x.name, { type: x.type }));
    const el = document.querySelector(sel);
    el.dispatchEvent(new DragEvent('dragover', { dataTransfer: dt, bubbles: true, cancelable: true }));
    el.dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true }));
  }, { files, sel, hold, extra });
};
const LONG_NAME = 'Screenshot 2026-12-06 at 13.04.11 — the onboarding flow nobody asked for but everyone screenshots.png';
const DROP = [
  { name: 'drop-saving', sizes: 'all', go: async (p, c, k) => { await dropOn(p, dropPics(6, 10 + k, [LONG_NAME]), { hold: true, extra: [{ name: 'notes.txt', type: 'text/plain', text: 'hi' }] }); await settle(p, 1800); } },
  { name: 'drop-saved', sizes: 'all', go: async (p, c, k) => { await dropOn(p, dropPics(1, 30 + k)); await settle(p, 2200); } },
  { name: 'drop-saved-many', sizes: 'half', go: async (p, c, k) => { await dropOn(p, dropPics(4, 50 + k)); await settle(p, 3000); } },
  { name: 'drop-into-collection', sizes: 'half', go: async (p, c, k) => { await dropOn(p, dropPics(1, 70 + k), { sel: 'nav[aria-label="Library"] button[title^="Interfaces I want to steal"]' }); await settle(p, 2200); } },
];
const DROP_WIDGET = [
  { name: 'widget-dropping', go: async (w, c, k) => { await dropOn(w, dropPics(3, 90 + k), { sel: 'button[aria-label="Paste into Pandora"]', hold: true }); await settle(w, 1800); } },
  { name: 'widget-drop-saved', go: async (w, c, k) => { await dropOn(w, dropPics(1, 110 + k), { sel: 'button[aria-label="Paste into Pandora"]' }); await settle(w, 2600); } },
];

const THEMES = ['magma', 'jade', 'pink'];
const THEMED = ['gallery', 'details', 'notes', 'collections', 'trash', 'settings-look', 'settings-about-available', 'search-query', 'card-menu', 'toast-copied'];

module.exports = { GALLERY, SETUP, EMPTY, MISSING, WIDGET, DROP, DROP_WIDGET, THEMES, THEMED, wbtn };
