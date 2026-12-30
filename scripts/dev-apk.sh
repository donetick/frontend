#!/usr/bin/env bash
set -euo pipefail

REPO_ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$REPO_ROOT"

# Builds a signed release APK (same config as the Play build, so Google login,
# push and RevenueCat all work) and gets it onto a phone — over USB if one is
# attached, otherwise by serving it on the LAN for the phone's browser.

DELIVER="auto"
SKIP_BUILD=false
PORT=8787

usage() {
  cat <<EOF
Usage: $(basename "$0") [--usb|--lan|--none] [--skip-build] [--port PORT]

Builds a signed release .apk and sends it to your phone.

  --usb         Install over adb (fails if no device is attached)
  --lan         Serve the .apk over the local network (download it in the phone's browser)
  --none        Just build, don't deliver
  --skip-build  Reuse the existing .apk, just deliver it
  --port PORT   Port for --lan (default: $PORT)
  -h, --help    Show this help

Default is --auto: USB when exactly one device is attached, LAN otherwise.

Notes:
  - Signed with android/keystore.properties (run scripts/pull-secrets.sh if missing),
    so this is the real release signature — Google Sign-In works.
  - The version is NOT bumped. This never touches the Play Store.
  - The phone must allow installs from unknown sources for the LAN route.
EOF
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --usb) DELIVER="usb"; shift ;;
    --lan) DELIVER="lan"; shift ;;
    --none) DELIVER="none"; shift ;;
    --skip-build) SKIP_BUILD=true; shift ;;
    --port) PORT="$2"; shift 2 ;;
    -h|--help) usage; exit 0 ;;
    *) echo "Unknown option: $1" >&2; usage; exit 1 ;;
  esac
done

APK_PATH="android/app/build/outputs/apk/release/app-release.apk"

if [ "$SKIP_BUILD" = false ]; then
  if [ ! -f android/keystore.properties ]; then
    echo "✗ Missing android/keystore.properties — run scripts/pull-secrets.sh first." >&2
    echo "  Without it Gradle falls back to the debug signature and Google Sign-In will fail." >&2
    exit 1
  fi

  # Release web assets: .env.production supplies the prod API URL and OAuth client ids.
  echo "→ Building web assets (production)"
  npm run build

  echo "→ Syncing Capacitor (android)"
  npx cap sync android

  # Gradle directly, not `fastlane android apk`. That lane only wraps
  # assembleRelease plus the keystore check we already did above, and going
  # through bundler drags in the Ruby toolchain — under `npm run` the PATH can
  # miss the rbenv shim and hit system Ruby 2.6, which can't satisfy
  # Gemfile.lock's bundler. Gradle has no such dependency.
  echo "→ Building signed release APK"
  (cd android && ./gradlew assembleRelease)
fi

[ -f "$APK_PATH" ] || { echo "✗ No APK at $APK_PATH" >&2; exit 1; }

VERSION="$(node -p "require('./package.json').version")"
echo "✓ Signed APK: $APK_PATH (v$VERSION, $(du -h "$APK_PATH" | cut -f1))"

if [ "$DELIVER" = "none" ]; then
  exit 0
fi

# ── Pick a delivery route ─────────────────────────────────────────────────────
ADB="${ADB:-adb}"
command -v "$ADB" >/dev/null 2>&1 || ADB="$HOME/Library/Android/sdk/platform-tools/adb"

device_count=0
if [ -x "$ADB" ] || command -v "$ADB" >/dev/null 2>&1; then
  device_count=$("$ADB" devices | awk 'NR>1 && $2=="device"' | wc -l | tr -d ' ')
fi

if [ "$DELIVER" = "auto" ]; then
  if [ "$device_count" -ge 1 ]; then DELIVER="usb"; else DELIVER="lan"; fi
fi

if [ "$DELIVER" = "usb" ]; then
  if [ "$device_count" -eq 0 ]; then
    echo "✗ No adb device attached. Plug the phone in with USB debugging on, or use --lan." >&2
    exit 1
  fi
  echo "→ Installing over USB"
  # -r reinstall, -d allow downgrade: handy when re-testing an older build.
  "$ADB" install -r -d "$APK_PATH"
  echo "✓ Installed on device. Launching Donetick."
  "$ADB" shell monkey -p com.donetick.app -c android.intent.category.LAUNCHER 1 >/dev/null 2>&1 || true
  exit 0
fi

# ── LAN delivery ──────────────────────────────────────────────────────────────
SERVE_DIR="$(mktemp -d)"
SERVE_NAME="donetick-$VERSION.apk"
cp "$APK_PATH" "$SERVE_DIR/$SERVE_NAME"
trap 'rm -rf "$SERVE_DIR"' EXIT

IP="$(ipconfig getifaddr en0 2>/dev/null || ipconfig getifaddr en1 2>/dev/null || echo "")"
if [ -z "$IP" ]; then
  echo "✗ Couldn't find this machine's LAN IP. Use --usb instead." >&2
  exit 1
fi

URL="http://$IP:$PORT/$SERVE_NAME"
echo ""
echo "→ Serving on your network. Open this on the phone:"
echo ""
echo "    $URL"
echo ""
if command -v qrencode >/dev/null 2>&1; then
  qrencode -t ANSIUTF8 "$URL"
elif command -v npx >/dev/null 2>&1; then
  npx --yes qrcode-terminal "$URL" 2>/dev/null || true
fi
echo "Ctrl-C when the download finishes."
echo ""
cd "$SERVE_DIR" && python3 -m http.server "$PORT" --bind 0.0.0.0
