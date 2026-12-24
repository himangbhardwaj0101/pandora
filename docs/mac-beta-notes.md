This is an early Mac version of Pandora 1.4, for people who want to try it. It has been tried by programs on Macs at GitHub, but not yet by hand on a real one, so expect a rough edge or two. On Windows, [1.3.0](https://github.com/himangbhardwaj0101/pandora/releases/tag/v1.3.0) is still the version to use.

## Which one to download
Open the Apple menu, then About This Mac.

- **Chip: Apple M…** takes `Pandora-1.4.0-beta-Mac-Apple-silicon.dmg`
- **Processor: Intel** takes `Pandora-1.4.0-beta-Mac-Intel.dmg`

Both need macOS 13 or newer.

## The first time you open it
Pandora isn't signed by Apple, so macOS stops it once.

1. Open the `.dmg` and drag Pandora onto Applications.
2. Open Pandora from Applications. macOS says it can't check it. Press **Done**, not Move to Trash.
3. Open System Settings, Privacy & Security, scroll down to "Pandora was blocked" and press **Open Anyway**. Confirm with your password.
4. Open Pandora again and press **Open**.

If there is no Open Anyway button, open Terminal, paste this line, press Return, and open Pandora as usual:

```
xattr -dr com.apple.quarantine /Applications/Pandora.app
```

## What macOS will ask
- **Your Documents folder**, at the start. Pandora keeps your library there.
- **Accessibility**, only if you use copy and save in one press.
- **Screen Recording**, only if you take words or a colour from the screen.

## Good to know
- Pandora's icon sits in the menu bar at the top. Copy something with ⌘C, then press ⌥V to save it.
- This beta can't update itself, and it won't tell you when the finished 1.4.0 is out. Look on [the Releases page](https://github.com/himangbhardwaj0101/pandora/releases) for it.
- Something off? [Tell us here](https://github.com/himangbhardwaj0101/pandora/issues), with your Mac's model and macOS version.
