# Before installing a build on the PC

Go through this every time, in order. Anything red: stop, don't install.

## 1. GitHub checks are green

On the pull request, the **Checks** run must pass:

- **unit**: build, type check, unit tests.
- **screens @1x / @1.25x / @1.5x**: every screen, dialog, menu, widget state, setup step, toast and empty/error state, at 3 window sizes (smallest allowed, 640×480, snapped to half the screen, full screen) on a 1920×1080 display at 100%, 125% and 150%, compared with the approved pictures, plus the layout check (text or boxes that spill, get cut off, overlap or run off screen).

If a screens job fails, open its **screens-…-report** artifact, then `playwright-report/index.html`. Each failure shows the approved picture, the new one, and the difference.

- The change was **meant** (a redesign): add the label `approve-screenshots` to the pull request. A run takes new pictures and commits them. Then re-run the checks; they should pass.
- The change **wasn't** meant: it's a bug. Fix it, don't approve it.

Layout problems are never approved away. Fix them, or mark a deliberate exception with `data-layout-ignore` and say why in the code.

## 2. Look at the pictures yourself (5 minutes)

Download the report artifacts and flick through, at the very least:

- [ ] Gallery at half width, 125% (`gallery-half-1-25x`), and scrolled to the end: no overlapping cards, no empty half window.
- [ ] Settings › Look at the smallest size: theme names and descriptions fit.
- [ ] Details of the very tall page, the very wide snip and the link with no picture.
- [ ] First-run setup, every step, at the smallest size.
- [ ] The widget: open, preview, saved, collection picker.
- [ ] Every theme (`look-*`), dark and light: nothing unreadable.

## 3. Back up the library

- [ ] Settings › Backup & Trash › **Back up now**, or copy `Documents\Pandora` to `Downloads\Pandora-library-backup-<date>`.
- [ ] Check the backup opens (the zip lists `pandora.json` and `images\`).

## 4. Install

- [ ] Quit Pandora from the tray (right-click the tray icon › Quit), so the old one isn't still running.
- [ ] Run the installer and press **Yes** on the Windows prompt.

## 5. Smoke test after installing (2 minutes)

- [ ] Pandora opens with the same number of saves, collections and Trash as before.
- [ ] Snap the gallery to half the screen (Win + ←), then maximise: cards never overlap, no empty space.
- [ ] Paste a screenshot into the P widget and save it; it shows up in the gallery.
- [ ] Settings › About shows the new version number.

## Running the checks on a computer

```
npm ci
npm run build:ui
npm test                 # unit tests
npm run test:visual      # every screen, compared with the approved pictures
npm run test:motion      # every animation, filmed in slow motion and measured (open motion-out/index.html)
npm run test:layout      # the window sizes in between
npm run test:a11y        # contrast, screen reader names, keyboard
npm run test:visual:approve   # accept what's on screen now as the approved pictures
```

`PD_SCALES=1.25` runs one display scale; `PD_ONLY=settings` runs only the matching screens. Approved pictures are kept per system (`test/visual/__screenshots__/win32` is the one the checks use), so approve on Windows, or with the label above.
