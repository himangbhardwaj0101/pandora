# Pandora

A private Pinterest for your desktop. A small widget sits on your screen: paste a Pinterest link, any image link, or a screenshot, pick a collection, hit **Save**. Everything you save shows up in a masonry gallery, sorted into collections like UI, Artwork and Branding.

The UI is built with the **Align UI Base Components** (MIT) and its tokens: Inter, #335CFF primary, neutral grays, Remix icons.

## Use it

- **Run:** double-click `Pandora-Portable-1.0.0.exe`. You don't need to install anything. The widget appears in the bottom-right corner, and Pandora lives in the system tray.
- **Save:** click the widget, then press **Ctrl+V**. You can also drag an image onto it, or click **Paste from clipboard**.
  - Pinterest pins (including `pin.it` short links) download the full-size image, falling back to 736px if needed.
  - Dribbble, Behance, blogs and direct image URLs work too.
  - Screenshots on the clipboard (Win+Shift+S) are saved as-is.
- **Collection:** the dropdown remembers the last collection you used. It shows **Suggested** when a title looks like UI, branding or type. To make a new collection, pick **+ New collection…** and type a name.
- **Keys:** **Enter** saves, **Esc** clears, and **Ctrl+Shift+P** shows or hides the widget from anywhere.
- **Gallery:** the grid icon on the widget, or double-click the tray icon.
  - Click a card to open it. There you can edit the title, add a note, change the collection, copy the image, open the source or delete it.
  - Drag a card onto a collection in the sidebar to move it.
  - Pressing Ctrl+V inside the gallery saves straight into the collection you have open.
  - Hover a collection to rename or delete it. Deleting a collection moves its saves to *Other*, so nothing is lost.
- **Tray menu:** keep widget on top, start with Windows, open library folder, quit.

## Where your saves live

`Documents\Pandora\` holds `pandora.json` (collections and items) and `images\` (every saved image as a normal file). It's plain files, so you can back it up or sync it with OneDrive or Dropbox.

## Build from source

```
npm install
npm start        # builds the UI, then runs the app
npm test         # library + link-fetcher tests
npm run dist     # Windows build into dist/
```

- `main.js` handles the tray, windows, paste and save over IPC, and the `pandora://` image protocol.
- `lib/library.js` handles storage.
- `lib/fetcher.js` turns links into images, using Open Graph tags and the Pinterest oEmbed fallback.
- `renderer/` holds the React UI (Vite + Tailwind):
  - `src/widget.tsx` is the widget.
  - `src/gallery.tsx` is the gallery.
  - `src/components/ui/` holds the Align UI components, under their MIT license (see `ALIGNUI-LICENSE`).

Building the **installer** (`Pandora Setup.exe`) and putting the custom icon on the `.exe` file both need Windows, or Wine on Linux. On Windows, remove `"signAndEditExecutable": false` from `package.json` and run `npm run dist`.
