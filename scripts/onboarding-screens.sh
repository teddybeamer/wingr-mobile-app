#!/bin/bash
# Screenshots of every onboarding page on several screen sizes, side by side.
#
#   scripts/onboarding-screens.sh [path/to/WiNGR.app]
#
# Needs Maestro (brew install mobile-dev-inc/tap/maestro) and a simulator build
# of the app, e.g.:
#   node scripts/with-staging-env.js run:ios --configuration Release \
#     --device "WiNGR SE" --no-bundler
# Without a path it takes the newest Release simulator build in DerivedData.
# Writes ~/Desktop/WiNGR-onboarding-screens/<time>/index.html.
# FLOWS="chat" or DEVICES="WiNGR SE|SE|large" limit the run. To go on with a run
# that stopped: OUT_ROOT=<its folder> FIRST=<number of the first screen left>.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
export JAVA_HOME="${JAVA_HOME:-/opt/homebrew/opt/openjdk}"
export PATH="$JAVA_HOME/bin:$PATH"
# The first start on a fresh simulator installs Maestro's test runner: slow.
export MAESTRO_DRIVER_STARTUP_TIMEOUT="${MAESTRO_DRIVER_STARTUP_TIMEOUT:-240000}"

APP="${1:-$(ls -dt "$HOME"/Library/Developer/Xcode/DerivedData/WiNGR-*/Build/Products/Release-iphonesimulator/WiNGR.app 2>/dev/null | head -1)}"
[ -d "$APP" ] || { echo "Stopped: no simulator build found."; exit 1; }

# "simulator name|column title|text size"
DEFAULT_DEVICES=(
  "WiNGR SE|iPhone SE (375×667)|large"
  "WiNGR 13 mini|iPhone 13 mini (375×812)|large"
  "iPhone 17|iPhone 17 (402×874)|large"
  "iPhone 17 Pro Max|iPhone 17 Pro Max (440×956)|large"
  "iPad (A16)|iPad, iPhone-vindue|large"
  "iPhone 17|iPhone 17, største tekst|accessibility-extra-extra-extra-large"
)
if [ -n "${DEVICES:-}" ]; then IFS=';' read -r -a LIST <<< "$DEVICES"; else LIST=("${DEFAULT_DEVICES[@]}"); fi
read -r -a FLOW_LIST <<< "${FLOWS:-chat story}"

OUT_ROOT="${OUT_ROOT:-$HOME/Desktop/WiNGR-onboarding-screens/$(date +%Y-%m-%d-%H%M)}"
mkdir -p "$OUT_ROOT"
echo "App: $APP"
echo "Output: $OUT_ROOT"

udid_for() {
  xcrun simctl list devices available -j | python3 -c '
import json, sys
name = sys.argv[1]
devices = [d for runtime in json.load(sys.stdin)["devices"].values() for d in runtime]
match = [d["udid"] for d in devices if d["name"] == name]
print(match[0] if match else "")' "$1"
}

index=0
for entry in "${LIST[@]}"; do
  IFS='|' read -r name title size <<< "$entry"
  index=$((index + 1))
  if [ "$index" -lt "${FIRST:-1}" ]; then continue; fi
  udid="$(udid_for "$name")"
  if [ -z "$udid" ]; then echo "Skipped: no simulator called $name."; continue; fi
  echo "== $title"
  xcrun simctl boot "$udid" 2>/dev/null || true
  xcrun simctl bootstatus "$udid" -b > /dev/null
  xcrun simctl ui "$udid" content_size "$size"
  xcrun simctl install "$udid" "$APP"
  for flow in "${FLOW_LIST[@]}"; do
    case "$flow" in
      chat) struggle="The chat goes dry"; move="why would you say that.";;
      story) struggle="The first message"; move="was it any good.";;
      *) echo "Unknown flow $flow"; continue;;
    esac
    dir="$OUT_ROOT/$flow/$(printf '%02d' "$index")"
    mkdir -p "$dir"
    echo "$title" > "$dir/title.txt"
    if ! maestro --device "$udid" test "$ROOT/.maestro/onboarding-screens.yaml" \
      --test-output-dir "$dir" --debug-output "$dir/debug" --flatten-debug-output \
      -e STRUGGLE="$struggle" -e MOVE="$move" \
      > "$dir/maestro.log" 2>&1; then
      echo "   $flow: stopped early, see $dir/maestro.log"
    else
      echo "   $flow: done"
    fi
    find "$dir/debug" -path "*takeScreenshot*" -name "*.png" -exec mv {} "$dir/" \; 2>/dev/null || true
  done
  xcrun simctl ui "$udid" content_size large
  xcrun simctl shutdown "$udid" 2>/dev/null || true
done

# One page per flow: a row per onboarding page, a column per screen.
python3 - "$OUT_ROOT" <<'PY'
import html, os, sys
root = sys.argv[1]
parts = ["<!doctype html><meta charset=utf-8><title>WiNGR onboarding</title>",
         "<style>body{font:14px -apple-system;background:#111;color:#eee;margin:16px}"
         "table{border-collapse:collapse}td,th{padding:6px;vertical-align:top;text-align:left}"
         "img{height:520px;border:1px solid #333;border-radius:8px}"
         ".missing{height:520px;width:240px;display:flex;align-items:center;justify-content:center;"
         "border:1px dashed #555;border-radius:8px;color:#888}</style>"]
for flow in sorted(os.listdir(root)):
    flow_dir = os.path.join(root, flow)
    if not os.path.isdir(flow_dir):
        continue
    columns = sorted(os.listdir(flow_dir))
    titles = [open(os.path.join(flow_dir, c, "title.txt")).read().strip() for c in columns]
    pages = sorted({f[:-4] for c in columns for f in os.listdir(os.path.join(flow_dir, c)) if f.endswith(".png")})
    parts.append(f"<h2>Flow: {html.escape(flow)}</h2><table><tr><th></th>")
    parts += [f"<th>{html.escape(t)}</th>" for t in titles]
    parts.append("</tr>")
    for page in pages:
        parts.append(f"<tr><th>{html.escape(page)}</th>")
        for c in columns:
            path = os.path.join(flow, c, page + ".png")
            if os.path.exists(os.path.join(root, path)):
                parts.append(f'<td><a href="{path}"><img src="{path}"></a></td>')
            else:
                parts.append('<td><div class=missing>mangler</div></td>')
        parts.append("</tr>")
    parts.append("</table>")
open(os.path.join(root, "index.html"), "w").write("".join(parts))
print(os.path.join(root, "index.html"))
PY
