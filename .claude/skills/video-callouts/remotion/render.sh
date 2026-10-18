#!/usr/bin/env bash
# render.sh — render a cues.json into a transparent ProRes 4444 alpha overlay track.
#
# Usage: ./render.sh <cues.json> <out.mov> <durationInSeconds> [fps] [width] [height]
#
# The output .mov has a real alpha channel (ProRes 4444). Composite it onto the
# source talking head with scripts/overlay.sh.

set -euo pipefail

CUES="${1:?Usage: ./render.sh <cues.json> <out.mov> <durationSec> [fps] [w] [h]}"
OUT="${2:?missing out.mov}"
DUR_SEC="${3:?missing duration in seconds}"
FPS="${4:-30}"
W="${5:-3840}"
H="${6:-2160}"

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
ENTRY="${SCRIPT_DIR}/src/index.ts"

# durationInFrames = ceil(dur * fps)
FRAMES=$(node -e "process.stdout.write(String(Math.ceil($DUR_SEC * $FPS)))")

# props = the cues file content, passed straight through (schema-validated in-comp).
PROPS="$(cat "$CUES")"

echo "Rendering callout track: ${FRAMES} frames @ ${FPS}fps, ${W}×${H}, alpha ProRes4444"
cd "$SCRIPT_DIR"
npx remotion render "$ENTRY" CalloutTrack "$OUT" \
  --props="$PROPS" \
  --frames="0-$((FRAMES - 1))" \
  --width="$W" --height="$H" \
  --codec=prores --prores-profile=4444 \
  --image-format=png --pixel-format=yuva444p10le \
  --concurrency=1 \
  --log=info

echo "-> $OUT"
