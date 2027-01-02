// Every screen, dialog, menu, widget state, setup step, toast and empty/error
// state the visual suite photographs. Each state starts from a freshly
// reloaded window, gets itself into place with `go`, and is then captured at
// every window size (`sizes: 'all'`) or once at the middle size (`'half'`).
//
// launch: which app start it needs (see LAUNCHES). win: which window.
const { SAVES, NEWER } = require('../fixtures/messy-library');
const settle = (p, ms = 700) => p.waitForTimeout(ms);
const btn = (p, name, exact = false) => p.getByRole('button', { name, exact }).first();
const clickBtn = async (p, name, exact) => { await btn(p, name, exact).click(); await settle(p); };
// A card's button is "Open <title>", plus ", <site>" when the card shows a site name instead of a picture.
// Saves are found by id: their spoken name changes with what they are, and only the cards near the screen exist, so
// one further down is scrolled to first.
const idOf = (title) => (NEWER.find(([, , x]) => x[0] === title) || [])[0] || 'save' + String(SAVES.findIndex((x) => x[0] === title)).padStart(2, '0');
const card = (p, title) => p.locator(`[data-save="${idOf(title)}"]`).first();
const bring = async (p, title) => {
  const c = card(p, title);
  // Only the cards near the window exist, and the columns move while pictures get their sizes: look again until it stays.
  for (let k = 0; k < 6; k++) {
    await p.evaluate(async (sel) => {
      const box = [...document.querySelectorAll('*')].filter((e) => e.scrollHeight > e.clientHeight + 40 && e.contains(document.querySelector('[data-save]')) && /(auto|scroll)/.test(getComputedStyle(e).overflowY)).pop();
      if (!box) return;
      if (!document.querySelector(sel)) box.scrollTop = 0;
      for (let y = 0; !document.querySelector(sel) && y < box.scrollHeight; y += box.clientHeight / 2) { box.scrollTop = y; await new Promise((r) => setTimeout(r, 60)); }
      // by hand: scrollIntoView would push the whole window up as well
      const e = document.querySelector(sel); if (!e) return;
      const r = e.getBoundingClientRect(), b = box.getBoundingClientRect();
      if (r.top < b.top + 60 || r.bottom > b.bottom - 60) box.scrollTop += (r.top + r.bottom) / 2 - (b.top + b.bottom) / 2;
    }, `[data-save="${idOf(title)}"]`);
    await settle(p, 300);
    if (await c.count() && await c.isVisible()) break;
  }
  await settle(p, 300);
  return c;
};
const article = (p, title) => p.locator('article').filter({ has: card(p, title) }).first();
// The card menu closes on any scroll, so bring the card into view first, then right-click it.
const rightClick = async (p, title) => { await bring(p, title); await article(p, title).click({ button: 'right', position: { x: 40, y: 20 } }); await settle(p); };
// Clicked from inside: under a real mouse a card shows its own buttons, which would be in the way.
const openSave = async (p, title, { ctrl = false } = {}) => { await bring(p, title); await card(p, title).evaluate((e, ctrlKey) => e.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, ctrlKey })), ctrl); await settle(p, 1200); };
const DETAILS = /^(Expand|Collapse) details$/;
// In a narrow window a save opens without its Details.
const withDetails = async (p, title) => { await openSave(p, title); const b = btn(p, DETAILS); if (await b.getAttribute('aria-expanded') !== 'true') { await b.click(); await settle(p); } };
const openSections = (p) => p.evaluate(() => document.querySelectorAll('nav[aria-label="Library"] button[aria-expanded="false"]').forEach((b) => b.click()));
// In a narrow window the sidebar starts closed, over the page.
const barOn = async (p) => { await p.evaluate(() => window.pandora.setSetting('notes', { style: 'bar' })); await settle(p, 300); };
const showSide = async (p) => { const b = p.getByRole('button', { name: 'Show sidebar', exact: true }); if (await b.count()) { await b.click(); await settle(p, 600); } };
const sidebar = async (p, label) => { await showSide(p); await openSections(p); await settle(p, 500); await p.getByRole('navigation', { name: 'Library' }).locator('button').and(p.getByRole('button', { name: label }).or(p.getByRole('treeitem', { name: label }))).first().click(); await settle(p, 900); };
// a page on the icon strip: Gallery, Notes, Collections
const strip = async (p, label) => { await p.getByRole('navigation', { name: 'Pages' }).getByRole('button', { name: label, exact: true }).click(); await settle(p, 900); };
const PAGES = { notes: 'Notes', library: 'Folder', backup: 'Backup', trash: 'Trash', widget: 'Quick save', shortcuts: 'Shortcuts', look: 'Theme', effects: 'Contrast & effects', windows: 'Start-up', updates: 'Updates', tour: 'Tour & setup', about: 'About' };
const settingsPage = async (p, page) => { await btn(p, 'Settings', true).click(); await settle(p, 900); if (page) { await showSide(p); await p.getByRole('navigation', { name: 'Settings' }).getByRole('button', { name: PAGES[page], exact: true }).click(); await settle(p, 700); } };
const still = (p) => p.evaluate(async () => { for (const v of document.querySelectorAll('video')) { v.pause(); if (v.readyState) { v.currentTime = 0; await new Promise((r) => { v.onseeked = r; setTimeout(r, 800); }); } } });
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
  { name: 'card-hover', sizes: 'all', go: async (p) => { await bring(p, 'Full landing page, scrolled to the very bottom'); await article(p, 'Full landing page, scrolled to the very bottom').hover({ position: { x: 60, y: 60 } }); await settle(p, 500); }, keepMouse: true },
  { name: 'card-menu', sizes: 'all', go: async (p) => { await rightClick(p, 'Saved everywhere'); } },
  { name: 'card-menu-move', sizes: 'half', keepMouse: true, go: async (p) => { await rightClick(p, 'Saved everywhere'); const to = p.getByRole('menuitem', { name: 'Move to', exact: true }); await to.hover(); await settle(p, 300); await to.click(); await settle(p); await p.getByRole('menu', { name: 'Collections' }).waitFor({ timeout: 1000 }); } },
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
  // the collection picker (Linear-style labels): M in the details panel, typing a new name, and the chip on a card
  { name: 'details-collections', sizes: 'all', go: async (p) => { await openSave(p, 'Saved everywhere'); await p.keyboard.press('m'); await settle(p, 900); } },
  { name: 'details-collections-new', sizes: 'half', go: async (p) => { await openSave(p, 'Saved everywhere'); await p.keyboard.press('m'); await settle(p, 600); await p.keyboard.type('Moodboard for spring'); await settle(p, 700); } },
  { name: 'card-collections', sizes: 'half', go: async (p) => { await bring(p, 'Saved everywhere'); const a = article(p, 'Saved everywhere'); await a.hover(); await settle(p, 400); await a.locator('[data-slot=popover-trigger]').first().click(); await settle(p, 900); } },
  // tags: the list in Details, a new name, several saves at once, from a card's menu, and the page a tag opens
  { name: 'details-tags', sizes: 'all', go: async (p) => { await openSave(p, 'Saved everywhere'); await p.keyboard.press('l'); await settle(p, 900); } },
  { name: 'details-tags-new', sizes: 'half', go: async (p) => { await withDetails(p, 'Pricing table snippet'); await clickBtn(p, /Change labels$/); await p.keyboard.type('Moodboard'); await settle(p); } },
  { name: 'save-bar-copy', sizes: 'half', keepMouse: true, go: async (p) => { await openSave(p, 'Saved everywhere'); await p.locator('.pd-save-bar').getByRole('button', { name: /^Copy/ }).hover(); await settle(p); } },
  { name: 'save-text', sizes: 'half', go: async (p) => { await withDetails(p, 'Pricing table snippet'); await clickBtn(p, /^Text in image/); } },
  { name: 'tags-several', sizes: 'half', go: async (p) => { for (const t of ['Fintech dashboard — dark mode', 'Pricing table snippet']) { await bring(p, t); await card(p, t).evaluate((e) => e.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, ctrlKey: true }))); } await settle(p); await clickBtn(p, 'Label', true); } },
  { name: 'card-tags', sizes: 'half', go: async (p) => { await rightClick(p, 'Fintech dashboard — dark mode'); await p.getByRole('menuitem', { name: /labels/i }).first().click(); await settle(p); } },
  { name: 'tag-page', sizes: 'half', go: async (p) => { await sidebar(p, /^to try/); } },
  // notes and masking: the Notes view, a note open, a masked note (hidden, then shown), a picture whose text holds a key, writing a note
  { name: 'notes', sizes: 'all', go: (p) => strip(p, 'Notes') },
  { name: 'details-note', sizes: 'all', go: (p) => openSave(p, 'Prompt for hero illustrations') },
  { name: 'details-note-colour', sizes: 'all', go: (p) => openSave(p, 'Warm evening palette') },
  { name: 'details-note-link', sizes: 'half', go: (p) => openSave(p, 'transitions.dev') },
  { name: 'details-note-list', sizes: 'all', go: (p) => openSave(p, 'Before 1.4') },
  { name: 'details-note-code', sizes: 'half', go: (p) => openSave(p, 'Debounce') },
  { name: 'details-note-mixed', sizes: 'all', go: (p) => openSave(p, 'Landing page plan') },
  { name: 'note-new', sizes: 'all', go: async (p) => { await strip(p, 'Notes'); await p.getByRole('button', { name: /New note/ }).first().click(); await settle(p, 900); } },
  { name: 'note-bold', sizes: 'half', go: async (p) => { await strip(p, 'Notes'); await p.getByRole('button', { name: /New note/ }).first().click(); await settle(p, 700); await p.keyboard.insertText('**Launch week**\n\nThe page goes up on **Thursday**, the note to testers on Friday.\n\n**Nobody gets a build before the backup has run**, and ==every **price** is checked twice==.'); await settle(p, 700); } },
  { name: 'note-dial', sizes: 'half', dirty: true, keepMouse: true, go: async (p) => { await strip(p, 'Notes'); await p.getByRole('button', { name: /New note/ }).first().click(); await settle(p, 700); await p.keyboard.insertText('The page is up on ==Thursday=={pink}'); await p.keyboard.press('Home'); await p.keyboard.press('Control+Shift+ArrowRight'); await p.keyboard.press('Control+Shift+ArrowRight'); await settle(p, 500); await p.keyboard.press('Tab'); for (let k = 0; k < 3; k++) await p.keyboard.press('ArrowRight'); await settle(p, 900); } },
  { name: 'note-slash', sizes: 'all', go: async (p) => { await strip(p, 'Notes'); await p.getByRole('button', { name: /New note/ }).first().click(); await settle(p, 700); await p.keyboard.type('/'); await settle(p, 500); } },
  { name: 'notes-lists', sizes: 'half', go: async (p) => { await strip(p, 'Notes'); await sidebar(p, /^Lists/); } },
  { name: 'notes-filters', sizes: 'half', go: async (p) => { await strip(p, 'Notes'); await clickBtn(p, 'Filters', true); } },
  { name: 'details-note-masked', sizes: 'all', go: (p) => openSave(p, 'Studio wifi') },
  { name: 'details-note-shown', sizes: 'half', go: async (p) => { await openSave(p, 'Studio wifi'); await p.getByRole('button', { name: /^Show (?!sidebar)/ }).first().click(); await settle(p, 600); await p.getByRole('dialog', { name: /Show this save/ }).getByRole('button', { name: 'Show', exact: true }).click(); await settle(p); } },
  // what looks private when it's saved: beside its card, and under the words in a note
  { name: 'mask-ask', sizes: 'half', dirty: true, go: async (p) => { await p.evaluate((t) => { const d = new DataTransfer(); d.setData('text/plain', t); document.body.dispatchEvent(new ClipboardEvent('paste', { clipboardData: d, bubbles: true })); }, 'Clinic login\npassword: lantern-2026\nPIN: 4821\nCall Ana +91 98765 43210'); await p.getByRole('group', { name: '3 private things in this' }).waitFor(); await settle(p, 900); } },
  { name: 'mask-ask-note', sizes: 'half', dirty: true, go: async (p) => { await strip(p, 'Notes'); await p.getByRole('button', { name: /New note/ }).first().click(); await settle(p, 700); await p.keyboard.type('Call Ana +91 98765 43210'); await p.getByRole('group', { name: 'Looks like a phone number' }).waitFor(); await settle(p, 500); } },
  { name: 'reveal-ask', sizes: 'all', go: async (p) => { await openSave(p, 'Studio wifi'); await p.getByRole('button', { name: /^Show (?!sidebar)/ }).first().click(); await settle(p, 800); } },
  { name: 'unmask-ask', sizes: 'all', go: async (p) => { await openSave(p, 'Studio wifi'); await p.getByRole('button', { name: 'Stop masking', exact: true }).first().click(); await settle(p, 800); } },
  { name: 'selection-masked', sizes: 'half', go: (p) => openSave(p, 'Studio wifi', { ctrl: true }) },
  { name: 'details-sensitive', sizes: 'all', go: (p) => openSave(p, 'Dashboard with an API key showing') },
  // videos and sounds, and one Pandora keeps but can't play. The video starts by itself, so it is held on its first picture.
  { name: 'details-video', sizes: 'all', go: async (p) => { await openSave(p, 'Checkout flow, screen recording'); await still(p); } },
  { name: 'card-colour', sizes: 'half', dirty: true, go: async (p) => { for (const t of ['#F4F4F5', '#E5484D', 'rgb(119 119 119)', '#FFE27A', '#7735FF']) await p.evaluate((x) => window.pandora.quickSaveText(x, null, x === '#E5484D' ? 'Error red' : ''), t); await settle(p, 1500); } },
  { name: 'mini-video', sizes: 'half', go: async (p) => { await openSave(p, 'Checkout flow, screen recording'); await settle(p, 500); await p.evaluate(() => { document.querySelector('video').loop = true; return document.querySelector('video').play(); }); await p.keyboard.press('Escape'); await settle(p, 700); await p.evaluate(() => { const v = document.querySelector('video'); v.pause(); v.currentTime = 1; }); await settle(p, 600); } },
  { name: 'details-sound', sizes: 'all', go: (p) => openSave(p, 'Voice memo about the empty states') },
  { name: 'details-cant-play', sizes: 'half', go: async (p) => { await openSave(p, 'Clip from an old camera'); await still(p); } },
  { name: 'videos', sizes: 'half', go: (p) => sidebar(p, /^Videos/) },
  { name: 'sounds', sizes: 'half', go: (p) => sidebar(p, /^Sounds/) },
  { name: 'sound-hover', sizes: 'half', keepMouse: true, go: async (p) => { await bring(p, 'Voice memo about the empty states'); await article(p, 'Voice memo about the empty states').hover({ position: { x: 20, y: 20 } }); await settle(p, 500); } },
  // comments on a part of a picture
  { name: 'comment-open', sizes: 'all', go: async (p) => { await openSave(p, 'Fintech dashboard — dark mode'); await p.getByRole('button', { name: /^Comment 1:/ }).first().click(); await settle(p); } },
  { name: 'comment-new', sizes: 'half', go: async (p) => { await openSave(p, 'Fintech dashboard — dark mode'); await clickBtn(p, 'Comment on a part', true); const b = await p.locator('main img, .pd-page-body img').first().boundingBox(); await p.mouse.move(b.x + b.width * 0.5, b.y + b.height * 0.5); await p.mouse.down(); await p.mouse.move(b.x + b.width * 0.8, b.y + b.height * 0.8, { steps: 6 }); await p.mouse.up(); await settle(p); } },
  { name: 'details-panel', sizes: 'half', go: async (p) => { await openSave(p, 'Fintech dashboard — dark mode'); await btn(p, DETAILS).click(); await settle(p); } },
  { name: 'details-names', sizes: 'half', go: async (p) => { await withDetails(p, 'Saved everywhere'); await settle(p, 900); const b = await p.locator('aside [data-tip-list]').last().boundingBox(); await p.mouse.move(b.x + 40, b.y - 30); await p.mouse.move(b.x + 40, b.y + 14); await settle(p); } },
  { name: 'comment-private', sizes: 'half', dirty: true, go: async (p) => { await withDetails(p, 'Pricing table snippet'); await p.locator('#note-input').fill('password: Sunrise@4821'); await p.keyboard.press('Enter'); await settle(p, 900); } },
  { name: 'sidebar-least', sizes: 'half', dirty: true, go: async (p) => { const e = p.getByRole('separator', { name: 'Sidebar width' }); if (!(await e.count()) || await e.getAttribute('aria-valuenow') === '0') await showSide(p); await openSections(p); await e.focus(); await p.keyboard.press('Home'); await settle(p, 700); } },
  { name: 'note-dialog', sizes: 'all', dirty: true, go: async (p) => { await p.mouse.click(5, 300); await p.keyboard.press('n'); await settle(p, 700); await p.keyboard.type('Client portal\nlogin: studio@acme.test\npassword: Orchard-77-blue'); await settle(p, 900); } },
  // the sidebar: closed, open over a narrow window, and the window that arranges it
  { name: 'sidebar-find', sizes: 'half', go: async (p) => { await showSide(p); await clickBtn(p, 'Filter labels', true); await p.getByRole('textbox', { name: 'Filter labels' }).fill('wo'); await clickBtn(p, 'Filter collections', true); await p.getByRole('textbox', { name: 'Filter collections' }).fill('zzz'); await settle(p, 400); } },
  { name: 'sidebar-closed', sizes: 'half', go: async (p) => { await showSide(p); await clickBtn(p, 'Hide sidebar', true); } },
  { name: 'sidebar-over', sizes: 'min', go: showSide },
  { name: 'customize-sidebar', sizes: 'all', go: async (p) => { await clickBtn(p, 'Customize sidebar', true); } },
  // Bubble's page: everything that came in through it
  { name: 'bubble-page', sizes: 'all', go: (p) => strip(p, 'Bubble') },
  // "Add to Pandora" at the bottom of the sidebar, after a save
  { name: 'add-saved', sizes: 'half', dirty: true, go: async (p) => { await dropOn(p, dropPics(1, 200)); await settle(p, 2600); } },
  { name: 'add-dupe', sizes: 'half', dirty: true, go: async (p, c) => { await dropOn(p, [{ name: 'again.png', type: 'image/png', b64: require('fs').readFileSync(require('path').join(c.lib.root, 'images', 'save05.png')).toString('base64') }]); await settle(p, 2600); } },
  { name: 'search-note', sizes: 'half', go: async (p) => { await clickBtn(p, 'Search saves'); await p.keyboard.type('wifi'); await settle(p); } },
  // tooltips: the first one after 1.2 s, with its shortcut as keys; a cut-off name shows in full
  { name: 'tooltip', sizes: 'half', keepMouse: true, go: async (p) => { await btn(p, 'Settings', true).hover(); await settle(p, 1700); } },
  { name: 'tooltip-truncated', sizes: 'half', keepMouse: true, go: async (p) => { await showSide(p); await openSections(p); await settle(p, 700); await p.getByRole('navigation', { name: 'Library' }).getByRole('button', { name: /^Interfaces I want to steal/ }).first().hover(); await settle(p, 1700); } },
  { name: 'selection', sizes: 'all', go: async (p) => { await openSave(p, 'Navbar snip', { ctrl: true }); await openSave(p, 'Pricing table snippet', { ctrl: true }); } },
  { name: 'collection-deep', sizes: 'all', dirty: true, go: async (p) => { await p.evaluate(() => window.pandora.addProject({ name: 'Websites and applications', project: 'own', inside: [{ name: 'Landing pages for clients', inside: ['Pricing tables with three plans'] }] })); await settle(p, 500); await showSide(p); const s = p.locator('nav[aria-label="Library"]').getByRole('button'); await s.filter({ hasText: 'Websites' }).first().click(); await settle(p, 500); await clickBtn(p, /Landing pages for clients/); await settle(p, 500); await clickBtn(p, /Pricing tables with/); await settle(p, 700); } },
  { name: 'collection-long-name', sizes: 'all', go: (p) => sidebar(p, 'Interfaces I want to steal for the redes') },
  { name: 'collection-empty', sizes: 'all', go: (p) => sidebar(p, 'Empty states') },
  { name: 'collection-with-subs', sizes: 'all', go: (p) => sidebar(p, /^Landing pages/) },
  { name: 'unsorted', sizes: 'half', go: (p) => sidebar(p, 'Unsorted') },
  { name: 'links', sizes: 'half', go: (p) => sidebar(p, 'Links') },
  { name: 'collections', sizes: 'all', go: (p) => strip(p, 'Collections') },
  { name: 'collections-new', sizes: 'all', go: async (p) => { await strip(p, 'Collections'); await btn(p, /^New collection/).click(); await settle(p, 900); } },
  { name: 'collections-menu', sizes: 'half', go: async (p) => { await strip(p, 'Collections'); await p.getByRole('button', { name: /^More/ }).first().click(); await settle(p); } },
  { name: 'collections-edit', sizes: 'all', go: async (p) => { await strip(p, 'Collections'); await p.getByRole('button', { name: /^More/ }).first().click(); await settle(p, 500); await p.getByRole('menuitem', { name: /^Edit/ }).first().click(); await settle(p, 900); } },
  { name: 'collections-delete', sizes: 'half', go: async (p) => { await strip(p, 'Collections'); await p.getByRole('button', { name: /^More/ }).first().click(); await settle(p, 500); await p.getByRole('menuitem', { name: /^Delete/ }).first().click(); await settle(p, 900); } },
  { name: 'trash', sizes: 'all', go: (p) => sidebar(p, 'Trash') },
  { name: 'trash-scrolled-end', sizes: 'half', go: async (p) => { await sidebar(p, 'Trash'); await p.evaluate(() => { for (const e of document.querySelectorAll('*')) if (e.scrollHeight > e.clientHeight + 40 && /(auto|scroll)/.test(getComputedStyle(e).overflowY)) e.scrollTop = e.scrollHeight; }); await settle(p, 900); } },
  { name: 'trash-empty-ask', sizes: 'half', go: async (p) => { await sidebar(p, 'Trash'); await p.getByRole('button', { name: 'Empty Trash' }).first().click(); await settle(p, 800); } },
  { name: 'settings-library', sizes: 'all', go: (p) => settingsPage(p, 'library') },
  { name: 'settings-backup', sizes: 'all', go: (p) => settingsPage(p, 'backup') },
  { name: 'settings-widget', sizes: 'all', go: (p) => settingsPage(p, 'widget') },
  { name: 'settings-shortcuts', sizes: 'all', go: (p) => settingsPage(p, 'shortcuts') },
  { name: 'settings-shortcuts-recording', sizes: 'half', go: async (p) => { await settingsPage(p, 'shortcuts'); await p.getByRole('button', { name: /Change$/ }).first().click(); await settle(p, 500); } },
  { name: 'settings-notes', sizes: 'all', go: (p) => settingsPage(p, 'notes') },
  { name: 'settings-notes-bar', sizes: 'all', dirty: true, go: async (p) => { await barOn(p); await settingsPage(p, 'notes'); } },
  { name: 'settings-look', sizes: 'all', go: (p) => settingsPage(p, 'look') },
  { name: 'settings-windows', sizes: 'all', go: (p) => settingsPage(p, 'windows') },
  { name: 'settings-about', sizes: 'all', go: (p) => settingsPage(p, 'about') },
  { name: 'settings-about-checking', sizes: 'half', go: async (p, c) => { await settingsPage(p, 'updates'); await c.sendUpdate(upd('checking')); await settle(p); } },
  { name: 'settings-about-up-to-date', sizes: 'half', go: async (p, c) => { await settingsPage(p, 'updates'); await c.sendUpdate(upd('none', { releases: [] })); await settle(p); } },
  { name: 'settings-about-available', sizes: 'all', go: async (p, c) => { await settingsPage(p, 'updates'); await c.sendUpdate(upd('available', { version: '1.4.0', date: T0, releases: RELEASES, installable: true, url: RELEASES[0].url })); await settle(p, 900); } },
  { name: 'settings-about-downloading', sizes: 'half', go: async (p, c) => { await settingsPage(p, 'updates'); await c.sendUpdate(upd('downloading', { version: '1.4.0', date: T0, releases: RELEASES, installable: true, percent: 42 })); await settle(p); } },
  { name: 'settings-about-ready', sizes: 'half', go: async (p, c) => { await settingsPage(p, 'updates'); await c.sendUpdate(upd('ready', { version: '1.4.0', date: T0, releases: RELEASES, installable: true })); await settle(p); } },
  { name: 'settings-about-error', sizes: 'half', go: async (p, c) => { await settingsPage(p, 'updates'); await c.sendUpdate(upd('error', { error: 'Couldn’t reach GitHub. Check your connection and try again.', during: 'check' })); await settle(p); } },
  { name: 'update-banner', sizes: 'all', go: async (p, c) => { await c.sendUpdate(upd('available', { version: '1.4.0', date: T0, releases: RELEASES, installable: true })); await settle(p, 1200); } },
  { name: 'update-banner-ready', sizes: 'half', go: async (p, c) => { await c.sendUpdate(upd('ready', { version: '1.4.0', date: T0, releases: RELEASES, installable: true })); await settle(p, 1200); } },
  { name: 'shortcuts-sheet', sizes: 'all', go: async (p) => { await p.mouse.click(5, 300); await p.keyboard.press('Shift+?'); await settle(p, 900); } },
  { name: 'toast-copied', sizes: 'half', go: async (p) => { await bring(p, 'Pricing table snippet'); const a = article(p, 'Pricing table snippet'); await a.hover(); await settle(p, 400); await a.getByRole('button', { name: /^Copy/ }).first().click(); await settle(p, 900); } },
  { name: 'offline-banner', sizes: 'all', go: async (p) => { await p.evaluate(() => window.dispatchEvent(new Event('offline'))); await settle(p, 900); } },
  { name: 'tour-1', sizes: 'all', go: async (p) => { await settingsPage(p, 'tour'); await clickBtn(p, 'Replay the tour'); await settle(p, 900); } },
  { name: 'tour-2', sizes: 'half', go: async (p) => { await settingsPage(p, 'tour'); await clickBtn(p, 'Replay the tour'); await settle(p, 600); await clickBtn(p, 'Next', true); await settle(p, 600); } },
  { name: 'tour-3', sizes: 'half', go: async (p) => { await settingsPage(p, 'tour'); await clickBtn(p, 'Replay the tour'); await settle(p, 600); await clickBtn(p, 'Next', true); await clickBtn(p, 'Next', true); await settle(p, 600); } },
  { name: 'trash-emptied-wave', sizes: 'half', dirty: true, go: async (p) => { await sidebar(p, 'Trash'); await p.getByRole('button', { name: 'Empty Trash' }).first().click(); await settle(p, 500); await p.getByRole('dialog').getByRole('button', { name: 'Empty Trash' }).click(); await settle(p, 500); } },
];

// Separate app starts: a brand-new install (setup), an empty box, a library that went missing.
// The six steps, by how many times Continue is pressed. `pick` chooses Shelf or None on the way, which changes the later steps.
const step = (n, pick) => async (p) => {
  await p.getByText('Welcome to Pandora').waitFor({ timeout: 15000 }); await settle(p, 900);
  await p.getByRole('dialog', { name: 'Set up Pandora' }).getByRole('button', { name: 'Get started' }).click(); await settle(p, 1000);
  for (let k = 0; k < n; k++) { if (k === 2 && pick) { await p.getByRole('radio').filter({ hasText: pick }).click(); await settle(p, 500); } await clickBtn(p, 'Continue', true); }
  await settle(p, 700); await still(p);
};
const SETUP = [
  { name: 'setup-welcome', sizes: 'all', go: async (p) => { await p.getByText('Welcome to Pandora').waitFor({ timeout: 15000 }); await settle(p, 1500); } },
  { name: 'setup-library', sizes: 'all', go: step(0) },
  { name: 'setup-theme', sizes: 'all', go: step(1) },
  { name: 'setup-helper', sizes: 'all', go: step(2) },
  { name: 'setup-shortcut', sizes: 'all', go: step(3) },
  { name: 'setup-shortcut-shelf', sizes: 'half', dirty: true, go: step(3, 'A drawer at the top') },
  { name: 'setup-shortcut-none', sizes: 'half', dirty: true, go: step(3, 'Nothing on your screen') },
  { name: 'setup-paste', sizes: 'all', go: step(4) },
  { name: 'setup-templates', sizes: 'all', go: step(5) },
  { name: 'setup-ready', sizes: 'all', dirty: true, go: async (p) => { await p.getByText('Welcome to Pandora').waitFor({ timeout: 15000 }); await settle(p, 800); await clickBtn(p, 'Skip, use the defaults'); await settle(p, 1500); } },
];
const EMPTY = [
  { name: 'first-run-empty', sizes: 'all', go: async (p) => { await settle(p, 1200); } },
  { name: 'empty-notes', sizes: 'all', go: (p) => strip(p, 'Notes') },
  { name: 'empty-bubble-page', sizes: 'half', go: (p) => strip(p, 'Bubble') },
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
  { name: 'widget-mask', dirty: true, go: async (w, c) => { await c.app.evaluate(({ clipboard }) => clipboard.writeText('Studio wifi\nwifi password: lantern-2026')); await c.send('widget', 'widget:quick'); await w.getByRole('group', { name: 'Looks like a password' }).waitFor(); await settle(w, 900); } },
  { name: 'widget-duplicate', go: async (w, c) => { await widgetOpen(w); await pasteImage(w, c, true); } },
  { name: 'widget-saved', dirty: true, go: async (w, c) => { await widgetOpen(w); await pasteImage(w, c); await w.getByRole('button', { name: /^Save/ }).first().click(); await settle(w, 1200); } },
  { name: 'widget-move', dirty: true, go: async (w, c) => { await widgetOpen(w); await pasteImage(w, c); await w.getByRole('button', { name: /^Save/ }).first().click(); await settle(w, 1000); await w.getByRole('button', { name: /^Change/ }).first().click(); await settle(w, 900); } },
  { name: 'widget-note', dirty: true, go: async (w) => { await widgetOpen(w); await w.evaluate(() => { const dt = new DataTransfer(); dt.setData('text/plain', 'Guest wifi\nwifi password: lantern-2026'); document.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true })); }); await settle(w, 1200); } },
  { name: 'widget-link-unreachable', dirty: true, go: async (w) => { await widgetOpen(w); await w.evaluate(() => { const dt = new DataTransfer(); dt.setData('text/plain', 'https://pandora-visual-test.invalid/some/page'); document.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true })); }); await settle(w, 4000); } },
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
  { name: 'drop-saving', sizes: 'all', dirty: true, go: async (p) => { await dropOn(p, dropPics(6, 10 + 0, [LONG_NAME]), { hold: true, extra: [{ name: 'notes.txt', type: 'text/plain', text: 'hi' }] }); await settle(p, 1800); } },
  { name: 'drop-saved', sizes: 'all', dirty: true, go: async (p) => { await dropOn(p, dropPics(1, 30 + 3)); await settle(p, 2200); } },
  { name: 'drop-saved-many', sizes: 'half', dirty: true, go: async (p) => { await dropOn(p, dropPics(4, 50 + 6)); await settle(p, 3000); } },
  { name: 'drop-into-collection', sizes: 'half', dirty: true, go: async (p) => { await dropOn(p, dropPics(1, 70 + 7), { sel: 'nav[aria-label="Library"] button[title*="Interfaces I want to steal"]' }); await settle(p, 2200); } },
];
const DROP_WIDGET = [
  { name: 'widget-dropping', dirty: true, go: async (w) => { await dropOn(w, dropPics(3, 90 + 8), { sel: 'button[aria-label="Paste into Pandora"]', hold: true }); await settle(w, 1800); } },
  { name: 'widget-drop-saved', dirty: true, go: async (w) => { await dropOn(w, dropPics(1, 110 + 9), { sel: 'button[aria-label="Paste into Pandora"]' }); await settle(w, 2600); } },
];

// The Gallery with the Shelf chosen, and with neither.
const GALLERY_SHELF = [
  { name: 'shelf-page', sizes: 'all', go: (p) => strip(p, 'Shelf') },
  { name: 'shelf-page-pinned', sizes: 'half', go: async (p) => { await strip(p, 'Shelf'); await clickBtn(p, /^Pinned/); } },
  { name: 'shelf-page-tag', sizes: 'half', go: async (p) => { await strip(p, 'Shelf'); await p.getByRole('group', { name: 'On your Shelf' }).getByRole('button', { name: /^Colour/ }).click(); await settle(p, 900); } },
  { name: 'shelf-page-tags-picker', sizes: 'half', go: async (p) => { await strip(p, 'Shelf'); await p.getByRole('group', { name: 'On your Shelf' }).getByRole('button', { name: 'Collection', exact: true }).click(); await settle(p, 900); } },
  { name: 'shelf-page-menu', sizes: 'half', go: async (p) => { await strip(p, 'Shelf'); await rightClick(p, 'Fintech dashboard — dark mode'); } },
  { name: 'settings-widget-shelf', sizes: 'all', go: async (p) => { await settingsPage(p, 'widget'); await still(p); } },
  { name: 'settings-widget-shelf-keep', sizes: 'half', go: async (p) => { await settingsPage(p, 'widget'); await still(p); await p.getByRole('button', { name: /^Keep clips for/ }).click(); await settle(p); } },
  { name: 'settings-shortcuts-shelf', sizes: 'half', go: (p) => settingsPage(p, 'shortcuts') },
];
const GALLERY_NONE = [
  { name: 'gallery-none', sizes: 'half', go: async () => {} },
  { name: 'settings-widget-none', sizes: 'half', go: async (p) => { await settingsPage(p, 'widget'); await still(p); } },
];

// ---- the Shelf's own window. It hangs from the top of the screen; `c.cursor` says where the mouse is, because the Shelf
// asks main, and is dull while the mouse is elsewhere. Every state starts from the bar at rest. ----
const FIX = require('path').join(__dirname, '..', 'fixtures');
const shelfIs = (w, ...want) => w.waitForFunction((l) => l.includes(document.documentElement.dataset.shelf), want, { timeout: 8000 });
const lit = async (w, c) => { const b = await c.app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().find((x) => /mneme/.test(x.webContents.getURL())).getBounds()); await c.cursor(b.x + Math.round(b.width / 2), b.y + 30); await settle(w, 700); };
const shelfOpen = async (w, c, on = true) => { await c.send('mneme', 'widget:open'); await shelfIs(w, 'open'); await settle(w, 900); if (on) await lit(w, c); };
const copyText = (c, t) => c.app.evaluate(({ clipboard }, t) => clipboard.writeText(t), t);
const copyFiles = (c, ...files) => c.app.evaluate((_e, l) => { const k = process.mainModule.require(process.platform === 'darwin' ? './lib/mackeys' : './lib/winkeys'); k.files = async () => l; if (k.stamp) k.stamp = () => Date.now(); }, files.map((f) => (require('path').isAbsolute(f) ? f : require('path').join(FIX, f))));
// Alt V: what is copied goes onto the Shelf
const quick = async (w, c, then = 'saved') => { await c.send('mneme', 'widget:quick'); await shelfIs(w, then); await settle(w, 900); };
const newPic = (c, k) => { const f = require('path').join(c.home, `fresh-${k}.png`); require('fs').writeFileSync(f, Buffer.from(dropPics(1, 300 + k * 5)[0].b64, 'base64')); return f; };
const look = async (w, title) => { await w.locator(`[data-clip="${idOf(title)}"]`).first().evaluate((e) => e.querySelector('[aria-label^="Preview "]').click()); await settle(w, 1300); };
const savedText = (t) => async (w, c) => { await copyText(c, t); await quick(w, c); };
const shelfMore = async (w, name) => { await w.getByRole('button', { name: 'More', exact: true }).click(); await w.getByRole('menuitem', { name: new RegExp(`^${name}`) }).click(); };
const SHELF = [
  { name: 'shelf-rest', go: async () => {} },
  { name: 'shelf-tab', go: async (w, c) => { await w.evaluate(() => document.querySelector('section[aria-label=Shelf]').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, buttons: 1 }))); await w.evaluate(() => window.dispatchEvent(new PointerEvent('pointerup'))); await shelfIs(w, 'tab'); await lit(w, c); } },
  { name: 'shelf-tab-drop', go: async (w, c) => { await w.evaluate(() => document.querySelector('section[aria-label=Shelf]').dispatchEvent(new DragEvent('dragenter', { bubbles: true, cancelable: true, dataTransfer: new DataTransfer() }))); await shelfIs(w, 'tab'); await lit(w, c); } },
  { name: 'shelf-saving', dirty: true, go: async (w, c) => { await c.app.evaluate(({ ipcMain }) => { ipcMain.removeHandler('save'); ipcMain.handle('save', () => new Promise(() => {})); }); await copyText(c, 'Something slow'); await quick(w, c, 'saving'); } },
  { name: 'shelf-fail', dirty: true, go: async (w, c) => { await c.app.evaluate(({ ipcMain }) => { ipcMain.removeHandler('save'); ipcMain.handle('save', () => { throw new Error('The disk is full'); }); }); await copyText(c, 'Something that fails'); await quick(w, c, 'fail'); } },
  { name: 'shelf-saved-picture', dirty: true, go: async (w, c) => { await copyFiles(c, newPic(c, 1)); await quick(w, c); } },
  { name: 'shelf-saved-video', dirty: true, go: async (w, c) => { await w.evaluate(() => {}); await copyFiles(c, await otherClip(c, 'clip.mp4')); await quick(w, c); await still(w); } },
  { name: 'shelf-saved-sound', dirty: true, go: async (w, c) => { await copyFiles(c, await otherClip(c, 'memo.mp3')); await quick(w, c); } },
  { name: 'shelf-saved-many', dirty: true, go: async (w, c) => { await copyFiles(c, ...[2, 3, 4, 5, 6].map((k) => newPic(c, k))); await quick(w, c); } },
  { name: 'shelf-saved-text', dirty: true, go: savedText('Good tools get out of the way. The rest is taste, and time, and knowing when a thing is finished.') },
  { name: 'shelf-saved-colour', dirty: true, go: savedText('#D44DFF') },
  { name: 'shelf-saved-list', dirty: true, go: savedText('- [x] Bar\n- [ ] Tab\n- [ ] Open Shelf') },
  { name: 'shelf-saved-private', dirty: true, go: savedText('Guest wifi\nwifi password: lantern-2026') },
  { name: 'shelf-dupe', dirty: true, go: async (w, c) => { await copyFiles(c, require('path').join(c.lib.root, 'images', 'save05.png')); await quick(w, c, 'dupe'); } },
  { name: 'shelf-nothing-copied', go: async (w, c) => { await copyFiles(c); await c.app.evaluate(({ clipboard }) => clipboard.clear()); await quick(w, c, 'none'); } },
  { name: 'shelf-collect', dirty: true, go: async (w, c) => { await shelfOpen(w, c); await shelfMore(w, 'Collect several copies'); await shelfIs(w, 'collect'); await settle(w, 800); } },
  { name: 'shelf-collect-three', dirty: true, go: async (w, c) => { await shelfOpen(w, c); await shelfMore(w, 'Collect several copies'); await shelfIs(w, 'collect'); for (const t of ['First thing', '#7735FF', 'wifi password: lantern-2026']) { await copyText(c, t); await settle(w, 1500); } } },
  { name: 'shelf-open', go: (w, c) => shelfOpen(w, c) },
  { name: 'shelf-colour', dirty: true, go: async (w, c) => { await shelfOpen(w, c); await c.app.evaluate(({ ipcMain }) => { ipcMain.removeHandler('mneme:pick'); ipcMain.handle('mneme:pick', () => '#7735ff'); }); await shelfMore(w, 'Pick a colour'); await shelfIs(w, 'saved'); await settle(w, 900); } },
  { name: 'shelf-open-dull', go: (w, c) => shelfOpen(w, c, false) },
  { name: 'shelf-open-end', go: async (w, c) => { await shelfOpen(w, c); await w.locator('.pd-shelf-row').last().evaluate((e) => { e.scrollLeft = e.scrollWidth; }); await settle(w); } },
  { name: 'shelf-card-hover', go: async (w, c) => { await shelfOpen(w, c); await w.locator('[data-clip]').nth(1).hover(); await settle(w); } },
  { name: 'shelf-copied', go: async (w, c) => { await shelfOpen(w, c); await w.locator(`[data-clip="${idOf('Before 1.4')}"] [data-go]`).click(); await settle(w, 500); } },
  { name: 'shelf-open-saved', dirty: true, go: async (w, c) => { await shelfOpen(w, c); await copyFiles(c, newPic(c, 7)); await c.send('mneme', 'widget:quick'); await settle(w, 2200); } },
  { name: 'shelf-search', go: async (w, c) => { await shelfOpen(w, c); await w.getByRole('textbox', { name: 'Search your clips' }).fill('pa'); await settle(w); } },
  { name: 'shelf-search-none', go: async (w, c) => { await shelfOpen(w, c); await w.getByRole('textbox', { name: 'Search your clips' }).fill('zzqx'); await settle(w); } },
  { name: 'shelf-types', go: async (w, c) => { await shelfOpen(w, c); await w.getByRole('button', { name: 'Show one type' }).click(); await settle(w); } },
  { name: 'shelf-type', go: async (w, c) => { await shelfOpen(w, c); await w.getByRole('button', { name: 'Show one type' }).click(); await w.getByRole('menuitem', { name: /^Pictures/ }).click(); await settle(w); } },
  { name: 'shelf-apps', go: async (w, c) => { await shelfOpen(w, c); await w.getByRole('button', { name: 'Show what came from one app or site' }).click(); await settle(w); } },
  { name: 'shelf-more', go: async (w, c) => { await shelfOpen(w, c); await w.getByRole('button', { name: 'More', exact: true }).click(); await settle(w); } },
  { name: 'shelf-pinned', go: async (w, c) => { await shelfOpen(w, c); await w.getByRole('button', { name: 'Pinned', exact: true }).click(); await settle(w); } },
  { name: 'shelf-tag', go: async (w, c) => { await shelfOpen(w, c); await w.getByRole('button', { name: /^Dashboards I love/ }).click(); await settle(w); } },
  { name: 'shelf-tags-picker', go: async (w, c) => { await shelfOpen(w, c); await w.getByRole('button', { name: 'Choose which collections show here' }).click(); await settle(w, 900); } },
  { name: 'shelf-selecting', go: async (w, c) => { await shelfOpen(w, c); for (const t of ['Fintech dashboard — dark mode', 'Before 1.4']) await w.locator(`[data-clip="${idOf(t)}"] [data-go]`).click({ modifiers: ['ControlOrMeta'] }); await settle(w); } },
  { name: 'shelf-tray-share', go: async (w, c) => { await shelfOpen(w, c); for (const t of ['Fintech dashboard — dark mode', 'Before 1.4']) await w.locator(`[data-clip="${idOf(t)}"] [data-go]`).click({ modifiers: ['ControlOrMeta'] }); await w.getByRole('button', { name: 'Share all' }).click(); await settle(w, 900); } },
  { name: 'shelf-tray-all', go: async (w, c) => { await shelfOpen(w, c); await w.locator('[data-clip] [data-go]').first().click({ modifiers: ['ControlOrMeta'] }); await w.getByRole('button', { name: 'Select all' }).click(); await settle(w, 900); } },
  { name: 'shelf-tray-deleted', dirty: true, go: async (w, c) => { await shelfOpen(w, c); for (const t of ['Fintech dashboard — dark mode', 'Before 1.4']) await w.locator(`[data-clip="${idOf(t)}"] [data-go]`).click({ modifiers: ['ControlOrMeta'] }); await w.getByRole('button', { name: 'Delete all' }).click(); await w.locator('.pd-tray').hover(); await settle(w, 900); } },
  { name: 'shelf-menu', go: async (w, c) => { await shelfOpen(w, c); await w.locator('[data-clip]').first().click({ button: 'right' }); await settle(w); } },
  ...[['picture', 'Fintech dashboard — dark mode'], ['video', 'Checkout flow, screen recording'], ['sound', 'Voice memo about the empty states'], ['colours', 'Warm evening palette'], ['list', 'Before 1.4'], ['text', 'Prompt for hero illustrations'], ['code', 'Debounce']]
    .map(([k, t]) => ({ name: `shelf-look-${k}`, go: async (w, c) => { await shelfOpen(w, c); await look(w, t); await still(w); } })),
  { name: 'shelf-look-set', go: async (w, c) => { await shelfOpen(w, c); await w.locator('[data-clip="set-one"]').evaluate((e) => e.querySelector('[aria-label^="Preview "]').click()); await settle(w, 1300); } },
  { name: 'shelf-new-note', go: async (w, c) => { await shelfOpen(w, c); await shelfMore(w, 'New note'); await settle(w, 1200); } },
];
const SHELF_EMPTY = [{ name: 'shelf-clear', go: (w, c) => shelfOpen(w, c) }];
// The same clip with a few more bytes at the end, so it isn't the one that is already saved.
async function otherClip(c, name) { const fs = require('fs'), f = require('path').join(c.home, `other-${name}`); fs.writeFileSync(f, Buffer.concat([fs.readFileSync(require('path').join(FIX, name)), Buffer.alloc(64)])); return f; }

// ---- looks: the four themes, dark and light. Dark Pithos is what everything else is photographed in. ----
const THEMES = ['default', 'magma', 'jade', 'pink'];
const LOOKS = THEMES.flatMap((theme) => ['dark', 'light'].map((mode) => ({ theme, mode, name: `${theme}-${mode}` })));
// Where colour matters most: these are photographed in every look. PD_LOOKS=all does it with every state there is.
const THEMED = ['gallery', 'details', 'details-note-mixed', 'details-video', 'details-sound', 'notes', 'collections', 'trash', 'bubble-page', 'settings-look', 'settings-about-available', 'filters', 'search-query', 'card-menu', 'selection', 'comment-open', 'collections-new', 'add-saved', 'toast-copied', 'tour-1',
  'shelf-page', 'settings-widget-shelf', 'setup-welcome', 'setup-theme', 'setup-helper', 'setup-ready', 'first-run-empty', 'library-missing',
  'shelf-rest', 'shelf-tab', 'shelf-saved-picture', 'shelf-saved-private', 'shelf-dupe', 'shelf-fail', 'shelf-collect-three', 'shelf-open', 'shelf-look-picture', 'shelf-look-list', 'shelf-menu',
  'widget-idle', 'widget-menu', 'widget-open', 'widget-preview', 'widget-saved', 'widget-duplicate', 'drop-saved'];

module.exports = { withDetails, GALLERY, GALLERY_SHELF, GALLERY_NONE, SETUP, EMPTY, MISSING, WIDGET, SHELF, SHELF_EMPTY, DROP, DROP_WIDGET, THEMES, LOOKS, THEMED, btn, card, article, sidebar, upd, RELEASES, wbtn, bring, openSave, strip, settingsPage, showSide, shelfOpen, shelfIs, lit, quick, copyText, copyFiles, newPic, dropOn, dropPics, widgetOpen, pasteImage, idOf, settle };
