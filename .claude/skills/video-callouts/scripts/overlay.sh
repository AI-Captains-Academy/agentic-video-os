#!/usr/bin/env bash
# overlay.sh — composite a transparent callout track over a source video.
#
# Usage: ./overlay.sh <source.mp4> <callouts-alpha.mov> <out.mp4>
#
# - Source video is re-encoded once (unavoidable: we're compositing pixels) at
#   high quality (crf 16, preset slow, yuv420p) so the 4K talking head stays crisp.
# - Audio is stream-copied bit-for-bit from the source (never touched).
# - The overlay track must match the source resolution/fps (render.sh does this).

set -euo pipefail

SRC="${1:?Usage: ./overlay.sh <source.mp4> <callouts-alpha.mov> <out.mp4>}"
OVL="${2:?missing callouts-alpha.mov}"
OUT="${3:?missing out.mp4}"

ffmpeg -y \
  -i "$SRC" \
  -i "$OVL" \
  -filter_complex "[0:v][1:v]overlay=0:0:format=auto[v]" \
  -map "[v]" -map 0:a \
  -c:v libx264 -preset slow -crf 16 -pix_fmt yuv420p \
  -c:a copy \
  -movflags +faststart \
  "$OUT"

echo "-> $OUT"
