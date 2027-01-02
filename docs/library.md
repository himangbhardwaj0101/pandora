# The library base

From 1.5 a library is an SQLite database (Electron's own `node:sqlite`) and the folder `images/`.
`pandora.json` from 1.4 and before is moved in once and then left alone.

## Where the database is, and why

| | |
| --- | --- |
| `<app settings>/libraries/<name>.db` | The live one. Pandora works on this. One for each library folder. |
| `<library folder>/library.db` | A finished copy: a few seconds after a change, at most every half minute, and on quit. |
| `<library folder>/images/` | Pictures, videos, covers, notes. |
| `<library folder>/pandora.json.before-collections` | What 1.4 had, as it was. |

Many library folders are in OneDrive, Dropbox, iCloud or on a network drive. A database that is open in such a folder can be
locked for a moment, uploaded while it is half written, or swapped for another computer's while the app has it open. So the live
one is never there. The copy is one whole file that replaces the one before it in one step: moving the folder, a backup and
opening it on another computer all use that.

Two computers on one folder: every copy has a mark. When Pandora finds a copy it didn't write, and nothing changed here since
the last one, that copy becomes the live one. When something did change here, ours stays, the saves, collections and boards that
only the other one has are brought in, and the other file is kept as `library from another computer <time>.db`. A save that was
changed on both keeps what it has here. Pandora looks when it opens and before it writes a copy, so it is not live syncing.

A damaged file is always kept beside the library (`library.damaged-<time>.db`) and the other of the two is used.

| File | What it does |
| --- | --- |
| `lib/db.js` | The tables, and the only file that talks to `node:sqlite`. `newId('sav' \| 'col' \| 'plc' \| 'lab' \| 'act')`, `between(a, b)` for a place in an order. |
| `lib/box.js` | The live database and the folder's copy, two computers, damaged files. |
| `lib/files.js` | Swapping a file in whole, and waiting for one that another program holds. |
| `lib/rows.js` | Saves and collections as rows, both ways. |
| `lib/library.js` | The saves, as the app has them in memory, and every change to them. |
| `lib/collections.js` | Collections: pointers, nesting, trash, access, Collect here. |
| `lib/access.js` | The only place that decides what an AI app can see. |
| `lib/rules.js` | Smart collections, shared with the windows. |
| `lib/move.js` | Moves an older library in. |

## Changing something, from the main process

```js
const { result, back } = lib.change('Move 3 items', () => {
  lib.db.run('UPDATE placements SET x = ?, y = ? WHERE id = ?', x, y, id);
}, { by: 'user' });
```

Write any SQL in there. `change` does the rest:

- it is one transaction: an error puts everything back and is thrown on;
- it sees which rows changed, reads those saves and collections again, and tells every window (see below);
- it adds one step to the user's Ctrl Z list, with that label. AI apps (`by` is not `'user'`) never join that list;
- `back` reverses it: `lib.undoBack(back)`. It can be kept as JSON (`ai_actions.undo`), and only puts back the columns that
  changed. `{ list: false }` keeps a step out of the Ctrl Z list, for a board with its own.

A change inside another joins it. Nothing may `await` in there.

Reading: `lib.db.get(sql, …)`, `lib.db.all(sql, …)`. Don't keep `lib` or `lib.db` in a variable of your own: another library
can be opened while the app runs. Saves as the windows know them are in `lib.data.items`; boards are saves too (`kind` `'board'`),
but are in `lib.data.boards`, never in `items`.

`saves.version` goes up by itself when the title or the words change, and `save_search` follows by itself.

## What every window hears: `window.pandora.onChange(fn)`

`pointers`, `collections`, `saves`, `board`, `note`, `current`, `shelf`. Their shapes are the type `Change` in
`renderer/src/api.ts`. The Gallery also still gets its saves through `onLibrary`.

## Calls from windows

`window.pandora.collections.*` (type `Collections` in `renderer/src/api.ts`), `undo(id?)`, `redo()`, `lastDid()`.
Kept for the other parts: `window.pandora.boards.*`, `window.pandora.notes.*`, `window.pandora.ai.*`.
In `main.js`, `handle(channel, fn)` checks who is asking.

## Notes

A note is Markdown in `saves.body` (`lib/notes.js` says what each piece looks like, `lib/marks.js` the signs in the words).
Notes from 1.4 are turned into it when a library opens, once; `extra.md` says it is done. Words somebody pastes as a note go
through the same door (`toMarkdown` in `lib/oldnotes.js`), so they read back as they were; `addItem({ md: true })` is for text
that is Markdown already.

| For AI apps (`lib/notedesk.js`) | |
| --- | --- |
| `lib.noteForAi(id)` | The Markdown an AI app reads. No path in it: a picture is `picture:<file>`. |
| `lib.writeNote({ title, markdown, collectionId, labels, by, appName, sees })` | `{ id, version, warnings, again?, back }` |
| `lib.editNote(id, { version, edits, by, appName, sees, yes })` | `{ status, version, warnings, … }`: `applied`, `suggested`, `ask` (with `before`, `after`, and `title` when it changes), `changed` (with `markdown`), `not_found` |
| `EDIT_SCHEMA`, `EditError` | What `edits` looks like, and mistakes worded for the AI app (`err.edit`). |

Who may see a note is checked before these are called (`lib/access.js`).

Windows: `window.pandora.notes.*` (type `Notes` in `renderer/src/api.ts`). `{ type: 'suggestions', id }` is sent when what waits
for a note changes.

On the page (`renderer/src/NotePage.tsx`, `NoteSaves.tsx`): a window calls `openSaveWith(fn)` once to say how it opens a save a
note points at. `<Changes before after />` draws before and after for any two versions of a note. A change made elsewhere
appears in the open note when nothing typed there waits to be saved. Link previews are only fetched when asked for.

## Differences from the written docs

- The live database is in the app's settings folder as the docs say, with a finished copy in the library folder (see above).
- Saves from before 1.5 keep their ids, because their files are named after them. Collections from before get an id made from
  their old name, so two computers that both move one library agree.
- A new save goes to the front of a collection's order, not the end, because every list in Pandora has the newest first.
- The windows still load from files. Another address would lose what people have set in them. `handle()` checks who asks.
- Added columns: `doubtful` (something private was recognised and nobody decided yet, so AI apps don't get it), `url`, `thumb`,
  `comments`, `extra`, and for collections `cover` (ours, a save or an upload), `opened`, `position`.
- `lib.data.goneCollections`: what is in the trash, each with the ids that went with it, and how many saves and boards it has.
