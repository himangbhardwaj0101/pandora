# Pandora on a Mac

**Which download?** Apple menu, About This Mac. "Chip: Apple M…" takes the *Apple-silicon* one (`arm64`), "Processor: Intel" the *Intel* one (`x64`). macOS 13 or newer.

**What looks different.** Pandora's icon sits in the menu bar at the top, in one colour. Its Dock icon shows only while the Gallery is open. ⌘ stands in for Ctrl and ⌥ for Alt.

**The first time you open it.** Pandora isn't signed by Apple, so macOS stops it once.

1. Open the `.dmg` and drag Pandora onto Applications.
2. Open Pandora from Applications. macOS says it can't check it. Press **Done**, not Move to Trash.
3. Open System Settings, Privacy & Security, scroll down to "Pandora was blocked" and press **Open Anyway**. Confirm with your password.
4. Open Pandora again and press **Open**.

If there is no Open Anyway button, open Terminal, paste this line and press Return, then open Pandora as usual:
`xattr -dr com.apple.quarantine /Applications/Pandora.app`

**What macOS will ask, and when**

| When | It asks for | Without it |
| --- | --- | --- |
| At the start | Your Documents folder | Pandora can't keep its library there |
| The first time you copy and save in one press | Accessibility | Everything else works |
| The first time you take words or a colour from the screen | Screen Recording | Everything else works |

macOS can take a new version for a different app and ask again. If a switch is on and nothing happens, turn it off and on.

**Updates.** Pandora tells you about a new version and opens the download page. A Mac only lets signed apps replace themselves.

## For whoever works on it

Everything the Mac does its own way is in `lib/mac.js` (Electron's side) and `lib/mackeys.js` (macOS itself). Words that name Ctrl, Windows or the PC go through `os()` in `renderer/src/os.ts`. Keys are stored as "Ctrl+Alt+Down" on both, and Ctrl is ⌘ on a Mac. `npm run dist:mac` builds it, on a Mac. `.github/workflows/mac.yml` does that for both chips and tries the result (`test/mac.js`).
