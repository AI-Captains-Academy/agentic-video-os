#!/usr/bin/env bash
# new-hf-clip.sh — scaffold a HyperFrames clip folder with the house template.
#   bash tools/new-hf-clip.sh <name> [duration_seconds]
# Creates hyperframes/clips/<name>/{index.html,beats.json,beats.js} and symlinks lib/ + assets/.
# Then: edit beats.json → `node tools/beats.mjs hyperframes/clips/<name>` regenerates beats.js.
set -euo pipefail
NAME="${1:?usage: new-hf-clip.sh <name> [duration]}"
DUR="${2:-10}"
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
DIR="$ROOT/hyperframes/clips/$NAME"
if [ -e "$DIR" ]; then echo "exists: $DIR" >&2; exit 1; fi
mkdir -p "$DIR"
sed "s/__DUR__/$DUR/" "$ROOT/hyperframes/templates/clip.html" > "$DIR/index.html"
cat > "$DIR/beats.json" <<EOF
{
  "id": "$NAME",
  "fps": 30,
  "duration": $DUR,
  "bpm": 110,
  "cues": [
    { "id": "open", "t": 0.6, "sfx": "whoosh-swipe", "note": "opening whoosh (seeded CC0 example — source more with sound-sourcing)" }
  ]
}
EOF
ln -s ../../lib "$DIR/lib"
ln -s ../../assets "$DIR/assets"
node "$ROOT/tools/beats.mjs" "$DIR"
echo "created $DIR"
echo "next: edit beats.json + index.html, then: npm --prefix hyperframes run snapshot -- clips/$NAME"
