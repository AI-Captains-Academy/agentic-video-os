#!/usr/bin/env bash
# davinci-export.sh — turn a master cues.json into an editor-facing DaVinci Resolve package:
# one baked transparent ProRes 4444 clip per callout + an FCPXML that places each at its
# exact timecode. The editor drops their talking-head edit on V1 underneath.
#
# Usage: ./davinci-export.sh <master-cues.json> <out-dir> <seqDurationSec> [fps=30] [w=3840] [h=2160]
#
# Produces in <out-dir>:
#   mov/NN-<slug>.mov     one animated alpha clip per callout
#   intro-callouts.fcpxml the timeline (points at <out-dir>/mov)
#   _manifest.json        timecodes
# Copy the README from a prior export or write one for the editor.

set -euo pipefail
CUES="${1:?Usage: ./davinci-export.sh <cues.json> <out-dir> <durSec> [fps w h]}"
OUT="${2:?missing out-dir}"
DUR="${3:?missing seq duration seconds}"
FPS="${4:-30}"; W="${5:-3840}"; H="${6:-2160}"

SKILL_DIR="$(cd "$(dirname "$0")/.." && pwd)"
REMOTION="${SKILL_DIR}/remotion"
SPLIT="${OUT}/perclip"; MOV="${OUT}/mov"
mkdir -p "$SPLIT" "$MOV"

echo "1/3 splitting cues -> per-callout JSONs"
node "${SKILL_DIR}/scripts/split_cues.js" "$CUES" "$SPLIT"

echo "2/3 rendering one alpha clip per callout"
node -e 'const m=require(process.argv[1]);console.log(m.map(x=>x.name+"|"+x.durSec).join("\n"))' "$SPLIT/_manifest.json" \
| while IFS='|' read -r name dur; do
    echo "   - $name ($dur s)"
    bash "${REMOTION}/render.sh" "$SPLIT/$name.json" "$MOV/$name.mov" "$dur" "$FPS" "$W" "$H" >/dev/null 2>&1
  done

echo "3/3 generating FCPXML"
SEQF=$(node -e "process.stdout.write(String(Math.ceil($DUR*$FPS)))")
node "${SKILL_DIR}/scripts/gen_fcpxml.js" "$SPLIT/_manifest.json" "$MOV" "$SEQF" > "$OUT/intro-callouts.fcpxml"
cp "$SPLIT/_manifest.json" "$OUT/_manifest.json"

echo "done -> $OUT/intro-callouts.fcpxml  (+ $MOV/*.mov)"
