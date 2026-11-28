#!/bin/bash
# cut_clips.sh — proven recipe for cutting lesson/thread clips from a long video.
# Copy to the scratchpad, fill in V / OUT / CARDS, edit the cut_one lines, run.
# Recipe notes:
#  - body is RE-ENCODED (not stream-copied): -ss on stream copy lands on non-keyframes
#    and breaks concat; re-encode normalizes to 30fps/yuv420p/48k stereo.
#  - intro card is a 2s fade-in/out still with silent audio, concat'd in front.
#  - pass "" as CARD (or use cut_plain) for card-less X-thread cuts / one-off snips.
set -e

SCR="${SCR:-$(pwd)}"           # working dir (scratchpad)
V="/path/to/source-video.mp4"  # FILL IN: source video (cp from Downloads/volume first)
OUT="/path/to/output-dir"      # FILL IN: destination folder
CARDS="$SCR/cards"             # rendered 1280x720 PNGs, one per clip (course lesson clips only)

mkdir -p "$OUT"
cd "$SCR"

# args: num start end slug  (uses $CARDS/$num.png as intro card)
cut_one () {
  NUM="$1"; START="$2"; END="$3"; SLUG="$4"
  CARD="$CARDS/$NUM.png"
  echo ">>> $NUM ($START -> $END) $SLUG"

  # intro: 2s card, fade in/out, silent stereo 48k
  ffmpeg -y -loop 1 -t 2 -i "$CARD" -f lavfi -t 2 -i anullsrc=r=48000:cl=stereo \
    -vf "scale=1920:1080,fade=t=in:st=0:d=0.4,fade=t=out:st=1.6:d=0.4,format=yuv420p" \
    -r 30 -c:v libx264 -preset veryfast -crf 18 -pix_fmt yuv420p \
    -c:a aac -ar 48000 -ac 2 -shortest "intro_$NUM.mp4" -loglevel error

  # body: re-encode the segment so it concats cleanly
  ffmpeg -y -ss "$START" -to "$END" -i "$V" \
    -map 0:v:0 -map 0:a:0 \
    -vf "scale=1920:1080,fps=30,format=yuv420p" \
    -c:v libx264 -preset veryfast -crf 20 -pix_fmt yuv420p \
    -c:a aac -ar 48000 -ac 2 "body_$NUM.mp4" -loglevel error

  printf "file 'intro_%s.mp4'\nfile 'body_%s.mp4'\n" "$NUM" "$NUM" > "list_$NUM.txt"
  ffmpeg -y -f concat -safe 0 -i "list_$NUM.txt" -c copy "$OUT/$NUM-$SLUG.mp4" -loglevel error

  DUR=$(ffprobe -v error -show_entries format=duration -of csv=p=0 "$OUT/$NUM-$SLUG.mp4")
  echo "    done -> $NUM-$SLUG.mp4  (${DUR}s)"
}

# args: num start end slug  (no intro card — X-thread cuts, one-off snips)
cut_plain () {
  NUM="$1"; START="$2"; END="$3"; SLUG="$4"
  echo ">>> $NUM ($START -> $END) $SLUG [no card]"
  ffmpeg -y -ss "$START" -to "$END" -i "$V" \
    -map 0:v:0 -map 0:a:0 \
    -vf "scale=1920:1080,fps=30,format=yuv420p" \
    -c:v libx264 -preset veryfast -crf 20 -pix_fmt yuv420p \
    -c:a aac -ar 48000 -ac 2 "$OUT/$NUM-$SLUG.mp4" -loglevel error
  DUR=$(ffprobe -v error -show_entries format=duration -of csv=p=0 "$OUT/$NUM-$SLUG.mp4")
  echo "    done -> $NUM-$SLUG.mp4  (${DUR}s)"
}

# ------- FILL IN the confirmed split map (from the real SRT, sentence-snapped): -------
# cut_one   2.5.1 00:00:00 00:01:57 two-types-of-agents
# cut_plain 1     00:03:12 00:03:41 the-hook-moment

echo "ALL DONE"
ls -la "$OUT"
