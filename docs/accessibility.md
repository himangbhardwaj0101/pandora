# Accessibility

Pandora is checked against WCAG 2.1 AA on every pull request (`npm run test:a11y`,
the "accessibility" job in `.github/workflows/checks.yml`). Any problem fails the PR.

## What the checks cover

- **axe-core on every screen** the visual suite photographs (gallery, details, menus,
  filters, search, collections, Trash, every Settings page and update state, the tour,
  first-run setup, the empty and missing-library starts, every widget state), and the
  colour-heavy screens again in each theme: Pithos, Hephaestus, Elpis and Aphrodite.
- **Keyboard only**: every Tab stop is visible and shows focus (gallery, Settings pages,
  Trash, the widget, setup); setup can be finished with the keyboard; Esc closes dialogs,
  menus and search and puts focus back where it was; arrow keys move around the grid.
- **Reduced motion** (Windows: Settings › Accessibility › Visual effects › Animation
  effects off): nothing keeps moving except a loading spinner.
- **High contrast** (Windows Contrast themes): focus still shows.
- **Bigger text**: Ctrl + / Ctrl − / Ctrl 0 (and Ctrl + mouse wheel) in the gallery,
  remembered between starts; key screens are checked at 200% with the layout check.

## House rules for new UI

- **Names**: a button's `aria-label` must contain the words it shows (voice control
  users say what they see). Put extra words after them, e.g. `Open <title>, <site>`.
  If a button shows a count in a bubble, name it from its content with `sr-only` words.
- **Telling screen readers**: never rely on a `role="status"` element that appears with
  the message; call `announce(text, urgent?)` from `renderer/src/announce.ts`. Toasts,
  the drop pill and the widget's pills already do.
- **Grids of cards**: put `data-grid-cell` on the card's main button and arrow keys,
  Home and End work (`renderer/src/gridNav.ts`).
- **Pop-up menus** you build yourself: focus the first item on open, Up/Down/Home/End
  move, Esc and Tab close, and focus goes back to where it was (see `CardMenu`).
- **Rows that are the control** (a menu row with a switch on it): draw the switch with
  `SwitchLook`, not a second `Switch`, so there's one thing to focus.
- **Lists of choices** with `role="listbox"` hold only `role="option"` rows; headings
  between them are `aria-hidden`.
- **Places vs filters** in the sidebar: the open place gets `aria-current="page"`,
  a filter that's on gets `aria-pressed`.
- **Focus ring**: `focus-visible:ring-3 focus-visible:ring-ring/50`. When the control
  sits inside a field (the search bar), put the ring on the field with `has-[…:focus-visible]`.
- **Motion**: CSS animations need a `prefers-reduced-motion` rule; `motion` animations
  that aren't transforms (opacity timers) need a still version when `calm()`.
- **High contrast**: box-shadows vanish there; `styles.css` turns focus, selection and
  the "on" state into outlines. New selected/on states should use `aria-pressed`,
  `aria-selected`, `aria-current` or `.pd-heat-ring` so they're covered.

`PD_A11Y_REPORT=1 npm run test:a11y` writes `a11y-report.json` with every finding.
