Annotator macOS app wrapper
===========================

This project includes a small macOS "app bundle" skeleton `Annotator.app` that runs the repository `start.sh` script. The bundle is a convenience wrapper you can copy to a Mac and run like a normal app.

What it contains
- `Annotator.app/Contents/Info.plist` — minimal bundle metadata
- `Annotator.app/Contents/MacOS/annotator_launcher` — shell launcher that runs `start.sh`
- `Annotator.app/Contents/Resources/applet.icns` — placeholder icon (replace with your .icns)

Notes and usage
- The bundle shipped in this repository is a skeleton and was created off-platform. To run on macOS:
  1. Copy the entire `Annotator.app` folder to your Mac (keep it next to the project files or place it anywhere and adjust paths).
  2. Ensure the launcher is executable and run permissions are set:

```bash
chmod +x Annotator.app/Contents/MacOS/annotator_launcher
xattr -cr Annotator.app   # optional: clear quarantine attributes
open Annotator.app
```

- The launcher runs `start.sh` from the repository root (it resolves `../..` relative to `Contents/MacOS`). If you move the `.app` away from the project folder, edit `Annotator.app/Contents/MacOS/annotator_launcher` and set `ROOT_DIR` to the absolute path of the project.

Custom icon
- Replace `Annotator.app/Contents/Resources/applet.icns` with your `.icns` file. To set the Info.plist key, the helper `build_mac_app.sh` attempts to set `CFBundleIconFile`. If you modify the icon manually, you may also need to run:

```bash
touch Annotator.app
killall Finder && open /System/Library/CoreServices/Finder.app || true
```

or simply log out and back in for Finder to refresh icons.

Building a proper app on macOS (recommended)
- On macOS you can run the included helper script `build_mac_app.sh` to compile an AppleScript wrapper which opens Terminal and runs `start.sh`:

```bash
chmod +x build_mac_app.sh
./build_mac_app.sh -n Annotator -i /path/to/icon.icns --open
```

This requires `osacompile` (available on macOS) and will create a native `.app` bundle.
