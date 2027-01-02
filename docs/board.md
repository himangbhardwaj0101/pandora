# Boards

A board belongs to one collection and lays its saves out on an endless canvas. Placed saves are pointers: crops, fades and
flips belong to the placement and never touch the save.

- `lib/boards.js` is every change to a board. Rows are in the library's database (`boards`, `placements`); every change goes through
  `lib.change` with `{ list: false }`, and the board keeps its own 100 undo steps. Making, renaming and deleting a board are on the
  normal Ctrl Z list.
- `lib/boardtools.js`: `lib.readBoard`, `lib.createBoard` and `lib.editBoard`, for AI apps: groups with a title instead of places.
- `lib/boardwin.js` has the windows: pinned boards (on top, click-through) and export (a hidden window, `board.html?export=1`).
- `lib/tidy.js` is shared by main and the windows: first sizes, reading order, Tidy.
- `renderer/src/board/`: `Board.tsx` is the hand (tools, keys, dragging), `nodes.tsx` and `Face.tsx` what an item looks like,
  `Still.tsx` a board without controls (present, export), `Panel.tsx` Unplaced and Outline, `BoardsTab.tsx` the list in a collection.

Rules that are easy to break:

- One thing done is one call to `boards.place` (or another single call), because one call is one undo step. A new frame takes the
  items inside it in the same call.
- While something is held, news from main waits (`held`), and an answer asked for before the last change is thrown away (`turn`).
- Click-through must always be possible to leave: Ctrl Alt U, Bubble, and the tray. `bindKeys` in main.js binds Ctrl Alt U first.
- Arrows are our own drawing, not React Flow edges, so presenting and export draw exactly the same ones.
- A frame is inserted before what is in it and deleted after it, so that undo never meets a missing one.
- Masked saves show dots everywhere, exports included.
- Nothing loads from the internet by itself: a link's page and "Refresh the preview" wait for a click.
