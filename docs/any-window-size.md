# Every screen at any window size

Pandora's window goes down to **640 × 480** (half of a 1080p screen at 150%
scaling, so Windows Snap halves fit). Every screen has to work from there up to
a full 4K window. This page is the house rule for that, and how it's checked.

## The check

`test/layout/detect.js` runs inside any page and lists every spot where text
doesn't fit:

| kind | what it means |
|---|---|
| `overflow` | text spills out of its card, button, row or panel |
| `clipped` | text is cut off by a parent that hides overflow, with no "…" |
| `overlap` | two pieces of text are drawn on top of each other |
| `offscreen` | text or a popup runs past the edge of the window |
| `cut-sentence` | a sentence ends in "…" instead of wrapping |
| `truncated` | (warning) a name ends in "…" with no way to read the rest |

`test/layout/sweep.js` opens the real app with a messy library (long titles, a
40-character collection name, a long file name) and runs the check on every
screen: the gallery, card menu, sort, filters, search, save details, selection
bar, collections, Trash, every Settings page, update panel and banner, the tour,
the shortcuts sheet, toasts, every first-run setup step, the widget and the
tray. It does that at 640×480, 760×540, 960×1040 (half screen), 1280×720 (1080p
at 150%), 1536×824 (1080p at 125%) and 1920×1040.

```
npm run test:layout          # Linux: xvfb-run -a npm run test:layout
SIZES=640x480 ONLY=s-look npm run test:layout   # just one screen and size
```

It writes a screenshot of every state and `report.json` to `layout-out/`, and
exits 1 if anything other than a `truncated` warning is found. The visual test
suite (`test/visual/`) calls the same detector on all its states.

Something that is meant to overflow (a decorative marquee, say) can opt out
with a `data-layout-ignore` attribute.

## The rules

1. **Sentences wrap. Names may end in "…".** Descriptions, help text, banners,
   dialog titles and toasts wrap onto more lines (`text-pretty`, toasts
   `line-clamp-2`). Only names (collections, titles, paths, links, sites) use
   `truncate`, and hovering any cut-off name shows the full text
   (`renderer/src/autotitle.ts` does this for every `truncate`, no code needed).
2. **Grids of cards use `pd-fit-grid`, not `grid-cols-N`.** Set the narrowest a
   card may get and the most columns:
   `className='pd-fit-grid [--pd-col:200px] [--pd-cols:2]'` (gap with
   `[--pd-gap:1rem]`). It drops a column whenever a card would get narrower than
   `--pd-col`, down to one.
3. **Text in a flex row needs `min-w-0`** on the part that should shrink, and
   `flex-none` on icons, keys and buttons beside it.
4. **Dialogs never cut their content.** Every `DialogContent` scrolls once it's
   taller than the window. Long lists in popups scroll too.
5. **Popups stay inside the window.** Menus flip to the side that has room and
   slide back in when neither side does (see `CardMenu`).
6. **Fixed pixel layouts follow the window.** First-run setup places the logo,
   the step and the footer from the window height, and the step scrolls
   between them when the window is short.
7. **Buttons stretch their text.** Chromium gives `<button>` `align-items:
   flex-start`, so text in a `flex-col` button kept its one-line width and ran out
   of the card (the Settings › Look bug). `styles.css` resets it for every button.
