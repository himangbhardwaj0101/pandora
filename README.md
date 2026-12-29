# Pandora

**Everything you save, in a place to be one.**

You saved it somewhere. The screenshot with that font in it, the link from last Tuesday, the blue you liked, the wifi password from that one café. Good luck finding it.

Pandora is a box for all of it, on your own computer. Press two keys to put something in. Type one word to get it back out. Unlike the old myth, opening this one is the good part.

[Website](https://openpandora.pages.dev) · [Download](https://github.com/himangbhardwaj0101/pandora/releases/latest) · [Report a bug](https://openpandora.pages.dev/report-a-bug)

![Pandora's Gallery: pictures, a video, notes, colours and a masked password, side by side](docs/readme/gallery.webp)

## Putting things in

- **Copy, then Alt V.** In any app, for nearly anything: pictures, links, words, colours, videos, sounds, files. On a Mac it's ⌥V.
- **The Shelf** is a drawer at the top of your screen. It keeps your latest saves within reach: pull it down, drop things on it, drag them out into whatever you're working on. When you don't need it, it stays out of the way.
- **Bubble** is the small round one that floats on your desktop and takes what you give it. Pick the Shelf or Bubble, or neither. They don't fight over you.
- **Or just drag things into the window.** That works too. We're not strict.

## Getting them back out

- **Search reads your screenshots.** Type a word you remember from the picture and there it is, even if you never named it. The reading happens on your computer.
- **Look by colour, kind, place or light and dark**, for when all you remember is "it was sort of green".
- **Collections, projects and labels**, if you like things tidy, with ready-made templates to start from. If you don't, never sort a thing. Search doesn't mind.

![The Shelf, open: a video, a list, a picture and a palette in one row](docs/readme/shelf.webp)

## And while it's in there

- **Private things turn into dots.** Passwords, card numbers, keys and codes are masked as you save them, and Pandora asks if you'd like to keep it that way. Handy when someone is looking over your shoulder.
- **Notes that hold more than words.** Lists to tick, headings, pictures, palettes and code on one page, and a dial that opens beside the words you select.
- **Four themes, light and dark.** You change between light and dark by pulling a cord, because a switch would have been too easy.
- **Undo, nearly everywhere**, and a Trash that waits before it empties. Boxes should be forgiving.

## Install

Get the newest version from [Releases](https://github.com/himangbhardwaj0101/pandora/releases/latest). Pandora is free, and that includes the good parts. It isn't signed by Microsoft or Apple, so your computer will be a little suspicious the first time. That is normal, and it takes a minute.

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

In your Documents folder, in `Pandora`. `pandora.json` holds your collections and saves, and `images` holds every picture as a normal file, so they're yours to back up, sync or simply look at, with or without Pandora. There is no account and nothing to sign up for. Pandora goes online to fetch the page or picture behind a link you save, and to look for updates, which you can switch off.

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

## Who made this

I'm [Himang](https://www.behance.net/himangbhardwaj), a UI/UX and product designer. I was fed up with losing things in my screenshot folders, saved links on Instagram and random screenshots mixed up with daily life. What started as a fun little project turned into this.

Something broke, or could be nicer? [Tell me](https://openpandora.pages.dev/report-a-bug).
