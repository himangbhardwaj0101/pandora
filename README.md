# Pandora

A private Pinterest for your desktop. A small glowing P sits in the corner of your screen. That's **Pyxis**, the little box beside the big one (Pithos, your library): click it, paste a Pinterest link, any image link or a screenshot, pick a collection and hit **Save**. Everything you save shows up in a dark masonry gallery, with its colours picked out so you can filter by them.

The look follows the **Align UI** tokens: Inter, #335CFF primary, neutral greys, Remix icons.

## Use it

- **Install:** run `dist\Pandora Setup 1.2.1.exe`. Or skip installing and double-click `dist\Pandora-Portable-1.2.1.exe`. Quit any older Pandora first (tray icon → Quit), or the old one keeps running instead. Pandora lives in the system tray, and Pyxis (the P) appears in the bottom-right corner.
  - The app isn't code-signed, so Windows may say "Windows protected your PC". Click **More info → Run anyway**.
- **Save:** copy a screenshot or link, then click Pyxis: it pastes right away and opens ready to save. If nothing is copied, it says so. You can also press **Ctrl+Shift+P** anywhere and **Ctrl+V**, or drop an image onto it.
  - Pinterest pins (including `pin.it` short links) download the full-size image. Dribbble, Behance, blogs and direct image links work too.
  - If a link has no picture (a private pin, say), you can save the link on its own or try again.
  - If you've saved that link before, Pyxis says so and offers **View existing** or **Save again**.
  - Screenshots (Win+Shift+S) are saved as-is. You can add the link they came from.
- **Collection:** the pill under the preview. Pandora pre-picks a collection when the title matches one (marked with the P); otherwise it shows the last one you used. It lists the collections marked **Show in Pyxis**, plus **Unsorted**. Make a new one with **New collection…**.
- **Move Pyxis:** drag the P. Pandora remembers where you put it. Right-click it for Open gallery, Keep on top, Lock in place, Shrink and Hide. Settings › Pyxis has the same switches.
- **Keys:** **Enter** saves, **Esc** clears.
- **Gallery:** double-click the tray icon, or **View** after saving.
  - **Search** (click the search bar or press **/**): finds words in titles, in the screenshots themselves, collections, sites and comments. With nothing typed it shows your recent searches, common words from your screenshots, collections, sources and colours.
  - **Text in images:** Pandora reads the words in every saved image on your PC (no internet needed), so you can search for “Start free trial” and find the screenshot. The text shows in the details panel with **Copy text**. Older saves are read in the background after you upgrade.
  - Filter by collection, screenshots or links, light or dark backgrounds, colour and source. The filter button has the same groups in one panel. Sort by recent, oldest, title or colour.
  - The grid uses small thumbnails, fills left to right (newest first), and remembers the window's size and position.
- **Motion:** Pyxis grows out of the P and shrinks back into it; cards rise in and lift on hover; panels, menus, search and messages slide and fade. If Windows' *Animation effects* setting is off, Pandora keeps everything still.
  - Open a save to rename it, copy the image, open the source, download it, copy a colour's hex code, add it to more collections, leave comments, or delete it (with Undo).
  - Drag a card onto a collection in the sidebar to add it there.
  - **Ctrl+V** or dropping a file in the gallery saves straight into the collection you have open.
  - **All collections:** create, rename, show or hide in Pyxis, and delete. Deleting a collection never deletes saves: any that were only in it move to **Unsorted**, and Undo puts it back.
- **Tray menu:** open gallery, show or hide Pyxis, keep it on top, start with Windows, open the library folder, check for updates, quit.
- **Updates:** Settings › About › **Check for updates**. If a newer Pandora is out, it shows the patch notes for every version since yours, then **Update now** downloads it and **Restart to update** installs it (your library isn't touched). Pandora also takes a quiet look at start and twice a day, and only speaks up when there's news (switch that off in the same place). The portable exe can't replace itself, so it links to the release instead.

## Where your saves live

`Documents\Pandora\` holds `pandora.json` (collections and saves), `images\` (every saved image as a normal file) and `images\thumbs\` (small copies for the grid; safe to delete, they're remade). It's plain files, so you can back it up or sync it with OneDrive or Dropbox. Libraries from 1.0 are upgraded automatically the first time 1.1 opens them: a save's collection and note carry over, and the old *Other* collection becomes *Unsorted*.

## Build from source

Double-click `build.bat`, or:

```
npm install
npm start        # builds the UI, then runs the app
npm test         # library, colour and link-fetcher tests
npm run dist     # Windows installer + portable exe into dist/
npm run release  # the same, uploaded to a draft GitHub release (needs GH_TOKEN)
```

### Release an update

Updates come from [GitHub Releases](https://github.com/himangbhardwaj0101/pandora/releases). The release notes are the patch notes people see in Settings.

1. Bump `version` in `package.json` (for example `1.3.1`) and write what changed in `release-notes.md`.
2. Make a GitHub token that can write to this repository's contents, then double-click `release.bat` and paste it when asked (or set `GH_TOKEN` first and run `npm run release`).
3. That builds the installer and uploads it, with `latest.yml`, to a **draft** release named after the version. Check the notes on GitHub, then press **Publish release**. From then on every installed Pandora sees it.

Only releases with `latest.yml` can update in place. Drafts and pre-releases are never offered.

- `lib/updater.js` looks for newer releases (and their notes) on GitHub and installs them with `electron-updater`. `renderer/src/updates.tsx` is the Updates panel, the patch notes and the banner.
- `main.js` handles the tray, windows, paste and save over IPC, and the `pandora://` image protocol.
- `lib/library.js` handles storage; `lib/analyze.js` picks out colours and light/dark; `lib/ocr.js` reads text from images with Tesseract (English data ships with the app). All of it runs locally.
- `lib/fetcher.js` turns links into images, using Open Graph tags and the Pinterest oEmbed fallback.
- `renderer/src/widget.tsx` is the widget and `renderer/src/gallery.tsx` is the gallery (React, Vite, Tailwind).
- `scripts/after-pack.js` stamps the Pandora icon and version onto `Pandora.exe` in plain JavaScript, so no Wine or rcedit is needed.
- `test/shoot.js` (dev only) runs the real app against a sample library and saves screenshots: `electron test/shoot.js <outDir>`.
