#!/bin/bash
# build_mac_app.sh
# Creates a simple macOS Application wrapper that opens Terminal and runs `start.sh`.
# Usage: ./build_mac_app.sh -n Annotator -i /path/to/icon.icns

set -e

APPNAME="Annotator"
ICON=""
OPEN_AFTER=0

while [[ $# -gt 0 ]]; do
  case "$1" in
    -n|--name) APPNAME="$2"; shift 2;;
    -i|--icon) ICON="$2"; shift 2;;
    --open) OPEN_AFTER=1; shift;;
    -h|--help) echo "Usage: $0 [-n AppName] [-i icon.icns] [--open]"; exit 0;;
    *) echo "Unknown arg: $1"; exit 1;;
  esac
done

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
APP_PATH="${SCRIPT_DIR}/${APPNAME}.app"

if ! command -v osacompile &> /dev/null; then
  echo "ERROR: osacompile not found. This helper requires macOS developer tools." >&2
  exit 2
fi

TMP_AS="$(mktemp -t ${APPNAME}-applescript).scpt"
cat > "$TMP_AS" <<EOF
tell application "Terminal"
    activate
    do script "cd '$SCRIPT_DIR' ; ./start.sh"
end tell
EOF

echo "Compiling AppleScript to ${APP_PATH}..."
osacompile -o "$APP_PATH" "$TMP_AS"
rm -f "$TMP_AS"

if [ -n "$ICON" ]; then
  if [ -f "$ICON" ]; then
    echo "Attaching icon..."
    RES_DIR="$APP_PATH/Contents/Resources"
    mkdir -p "$RES_DIR"
    cp "$ICON" "$RES_DIR/applet.icns"
    # Try to set CFBundleIconFile
    if [ -x /usr/libexec/PlistBuddy ]; then
      /usr/libexec/PlistBuddy -c "Set :CFBundleIconFile applet.icns" "$APP_PATH/Contents/Info.plist" || /usr/libexec/PlistBuddy -c "Add :CFBundleIconFile string applet.icns" "$APP_PATH/Contents/Info.plist"
    else
      echo "Warning: PlistBuddy not found; you may need to set CFBundleIconFile in Info.plist manually." >&2
    fi
  else
    echo "Icon file not found: $ICON" >&2
  fi
fi

echo "Built ${APP_PATH}" 
if [ "$OPEN_AFTER" -eq 1 ]; then
  open "$APP_PATH"
fi

echo "Note: If you want the app to show a custom icon in Finder, you may need to clear icon cache or log out/in."
