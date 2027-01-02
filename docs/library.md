# The library base

From 1.5 a library is `<library folder>/library.db` (SQLite, through Electron's own `node:sqlite`) next to `images/`.
`pandora.json` from 1.4 and before is moved in once and then left alone.

| File | What it does |
| --- | --- |
| `lib/db.js` | The tables, and the only file that talks to `node:sqlite`. `newId('sav' \| 'col' \| 'plc' \| 'lab' \| 'act')`, `between(a, b)` for a place in an order. |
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

## Differences from the written docs

- The database is in the library folder, not in the app's settings folder: one folder still holds everything, so moving it,
  OneDrive and backups keep working. For the same reason it uses a plain journal, not WAL.
- Saves from before 1.5 keep their ids, because their files are named after them.
- Added columns: `doubtful` (something private was recognised and nobody decided yet, so AI apps don't get it), `url`, `thumb`,
  `comments`, `extra`, and for collections `cover` (ours, a save or an upload), `opened`, `position`.
