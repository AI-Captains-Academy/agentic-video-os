#!/usr/bin/env bash
# contact-sheet.sh — one labelled image of a clip at chosen times (cheap visual QA: 1 image read per clip).
#   bash tools/contact-sheet.sh <clip.mp4 | out/broll name> t1 t2 t3 ... [--cols=3] [--w=640] [--out=path.jpg]
# Default output: out/qa/<name>-sheet.jpg. Pick: 0.3 (first element), each key event, mid-hold, last frame - 0.2.
set -e
src=$1; shift
cols=3; w=640; out=""
times=()
for a in "$@"; do
  case $a in
    --cols=*) cols=${a#*=} ;;
    --w=*) w=${a#*=} ;;
    --out=*) out=${a#*=} ;;
    *) times+=("$a") ;;
  esac
done
root="$(cd "$(dirname "$0")/.." && pwd)"
[[ -f "$src" ]] || src="$root/out/broll/$src/$src.mp4"
name=$(basename "$src"); name=${name%.*}
[[ -n "$out" ]] || { mkdir -p "$root/out/qa"; out="$root/out/qa/$name-sheet.jpg"; }
tmp=$(mktemp -d "${TMPDIR:-/tmp}/csheet.XXXX")
i=0
for t in "${times[@]}"; do
  ffmpeg -v error -y -ss $t -i "$src" -frames:v 1 -vf "scale=$w:-1,drawtext=text='$t':x=10:y=10:fontcolor=yellow:fontsize=$((w/26))" "$tmp/f$(printf %03d $i).png"
  i=$((i+1))
done
magick montage "$tmp"/f*.png -tile ${cols}x -geometry +4+4 -background black "$out"
rm -rf "$tmp"
echo "$out"
