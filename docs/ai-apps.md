# AI apps (MCP)

Claude, Cursor and other AI apps can search a Pandora library, file things, write notes and make boards. Off until somebody
turns it on in Settings, AI apps.

AI app → `helper/pandora-mcp.mjs` (MCP over stdio) → named pipe (Windows) or socket file (Mac) → `lib/ai` in Pandora.
The helper never reads the library: Pandora decides and logs everything.

| File | |
| --- | --- |
| `lib/access.js` | The only place that says what an AI app can see |
| `lib/ai/schema.js` | The tools, their levels, the ready-made commands, and the check of every request |
| `lib/ai/tools.js` | What each tool does |
| `lib/ai/apps.js`, `bridge.js` | Who may come in, and the connection |
| `lib/ai/actions.js` | Activity, undo, "Undo this session" |
| `lib/ai/askwin.js`, `renderer/src/approve.tsx` | The window that asks |
| `renderer/src/AiSettings.tsx` | Settings, AI apps |

- `npm run build:ai` bundles the helper to `dist-ai/pandora-mcp.mjs`. At each start Pandora copies it to `<userData>/ai/` and writes
  `pandora.json` beside it: the pipe's name (new each time) and the tools. An older helper therefore offers the newest tools.
- An app's key is stored only as a fingerprint in `<userData>/ai/keys.json`, never in the library.
- `node test/ai.js` (also in `npm test`) runs the privacy checks on a made-up library, with the real helper between.

## Differences from the written docs

- `organise_saves` takes `changes: [{ save_ids, add_labels, add_to }]`, so many saves get their own labels in one call. From 25
  saves on, the user sees the list first. A label that doesn't exist yet needs `new_labels: true`.
- Added: `see_pictures`, `add_pictures` (the user sees the full addresses before anything is downloaded), `no_labels` in
  `search_saves`, and the command `label-saves`.
- A note with anything masked in it is "Not found" as a whole. A picture is only shown to an AI app after Pandora has read its
  text, because until then nobody knows whether a password is in it.
- Undoing something an AI app made moves it to the trash.
- Not built: `put_on_shelf` (the Shelf has no From AI tray yet), and @-mentions of collections.
