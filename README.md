# Pandora

**Everything you save, in a place to be one.** Screenshots, links, videos, sounds, notes, that blue you liked. Press two keys to keep it, type one word to find it again. It all stays on your own computer.

[Website](https://openpandora.pages.dev) · [Download](https://github.com/himangbhardwaj0101/pandora/releases/latest) · [Report a bug](https://openpandora.pages.dev/report-a-bug)

![Pandora's Gallery: pictures, a video, notes, colours and a masked password, side by side](docs/readme/gallery.webp)

## What it does

- **Alt V keeps what you copied.** Copy as always, then press Alt V (⌥V on a Mac), in any app.
- **The Shelf** is a drawer at the top of your screen with your latest saves. Pull it down, drop things on it, drag them out into any app. **Bubble** is a small round button that floats on your desktop and saves what you give it. Pick one, or neither.
- **Search reads your screenshots.** Type a word you remember from the picture. The reading happens on your computer.
- **Collections, projects and labels**, with templates to start from. Or never sort anything, and search.
- **Notes** with lists, headings, pictures, colours and code, and a dial to style your words.
- **Private things turn into dots.** Pandora masks passwords, card numbers, keys and the like as you save them, and asks if you'd like to keep it that way.
- **Four themes**, light and dark.

![The Shelf, open: a video, a list, a picture and a palette in one row](docs/readme/shelf.webp)

## Install

Get the newest version from [Releases](https://github.com/himangbhardwaj0101/pandora/releases/latest). Pandora is free. It isn't signed by Microsoft or Apple, so your computer asks once before it opens.

### Windows

1. Download `Pandora-Setup` and open it.
2. If Windows says "Windows protected your PC", press **More info**, then **Run anyway**.

There is a `Pandora-Portable` too, which runs without installing.

### Mac

You need macOS 13 or newer. Take the Apple silicon file if About This Mac says **Chip: Apple M…**, and the Intel one if it says **Processor: Intel**.

1. Open the `.dmg` and drag Pandora onto Applications.
2. Open Pandora. When macOS says it can't check it, press **Done**, not Move to Trash.
3. In System Settings, Privacy & Security, scroll down and press **Open Anyway**.
4. Open Pandora again and press **Open**.

## Where your saves live

In your Documents folder, in `Pandora`. `pandora.json` holds your collections and saves, and `images` holds every picture as a normal file, so you can back it all up or sync it yourself. There is no account. Pandora goes online to fetch the page or picture behind a link you save, and to look for updates, which you can switch off.

## Build it yourself

You need [Node.js](https://nodejs.org).

```
npm install
npm start        # builds the windows, then runs the app
npm test         # library, colour, masking and link tests
npm run dist     # the Windows installer and portable app, into dist/
```

`main.js` runs the app, `lib/` keeps the library and does the reading, and `renderer/src/` draws the windows (React, Vite, Tailwind).

<details>
<summary>Releasing an update</summary>

1. Raise `version` in `package.json` and write what changed in `release-notes.md`. People read those notes in Settings, Updates.
2. Run `release.bat` with a GitHub token that can write to this repository. It uploads the build to a **draft** release.
3. Read the draft on GitHub, then press **Publish release**. Drafts and pre-releases are never offered to anyone.

</details>

Made by [Himang](https://www.behance.net/himangbhardwaj).
