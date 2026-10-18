---
name: render-review
description: Layout QA of rendered video frames (Remotion comps, motion graphics, b-roll) using a cheap Venice vision model. Catches clipping, edge-bleed, overlap, misalignment, and text overflow before a clip ships. Use after rendering any Remotion composition or motion graphic — "review the render", "check the frames", "layout QA this clip", or as the verification step after building/fixing a comp.
---

# Render Review — Cheap-Vision Layout QA

Rendered frames must be checked by a vision model before a clip ships. This
skill is the fast, cheap loop: extract frames → vision critique of LAYOUT only
→ fix → re-verify. It complements (does not replace) a strong-model OCR pass
that verifies text content verbatim (the script's `--ocr` mode covers quick
transcription; pass a stronger `--model` for verbatim-critical checks).

## Run It

```bash
node .claude/skills/render-review/scripts/frame-review.mjs <frame.jpg|png> [...]
node .claude/skills/render-review/scripts/frame-review.mjs --video out/clip.mp4 --frame 2 --frame 148
```

- `--video` extracts frames from a rendered mp4 via ffmpeg (default frame 0,
  width 1280px — enough for layout, cheap on tokens). Multiple `--video` flags OK.
- `--model <id>` overrides the vision model. Default `mistral-small-3-2-24b-instruct`
  (~$0.09/M in, vision-capable — the cheap end of Venice `/models`; fallback
  `qwen3-5-9b`). Or set `VISION_MODEL`.
- `--ocr` switches to transcribe-everything mode (still the cheap model — for
  real text verification pass a stronger vision `--model`, e.g. qwen3-vl).
- `--prompt "<text>"` fully overrides the review prompt.
- API key: set `VENICE_API_KEY` in the environment (e.g. a gitignored `.env`
  at the workspace root — the script also reads it from there). Never printed.
  Do not read `.env` files outside this workspace.

## Upgraded Workspace (2026-10-12)

- One command renders, mixes and proves sync, with a picture strip at every
  sound cue: `node tools/broll.mjs remotion <Id> <beats.json>` (or `hf <clip-dir>`).
  Read `out/broll/<name>/sync/strip.jpg` as part of the review. The visual
  event must land on the middle frame of each row.
- HyperFrames clips: run `npm --prefix hyperframes run check -- clips/<name>`
  first. It audits layout, contrast and motion for free.
- Character comps: check every frame where a character sits near text (it must
  never cover words) and every hand/contact frame (`handPos`).
- Measured false positives from past runs: "title off-centre" (it was centred
  to the pixel), "text overlap" on cards in flight (intended), "cut off" on a
  fade-to-black last frame. Measure with
  `magick f.png -crop … -threshold 50% -trim -format "%X %Y %w %h" info:`.

## Which Frames To Check

- **First and last frame, always.** Zoom/push-in animations end at their most
  extreme scale on the last frame — that is where edge furniture (meters,
  toasts, headers, prompt bars) gets clipped or jammed. The first frame must
  also match any hard-cut predecessor's last frame (continuity).
- Any frame where a new element enters (badge, toast, card).
- Any frame right after a state change (send, delete, tick).

## The Workflow (do all steps)

1. Render/extract the frames (the script does this for `--video`; for Remotion
   comps prefer `npx remotion still <id> out.png --frame=N` on the REAL comp).
2. Run the review. Treat output as **leads, not verdicts**.
3. **Verify every claim before fixing.** Cheap vision models hallucinate
   positions and overcall. Crop the claimed region with ffmpeg and read it with
   the strong OCR model before touching code:

   ```bash
   ffmpeg -y -v error -i frame.jpg -vf "crop=iw*0.30:ih*0.35:iw*0.70:ih*0.12" crop.jpg
   node .claude/skills/render-review/scripts/frame-review.mjs --ocr crop.jpg  # add --model <strong-vision-model> when verbatim matters
   ```

4. Fix confirmed issues in the comp; re-render stills; re-run the review.
5. Accept **design-intent flags** explicitly: corner meters, bottom-anchored
   chat inputs, and right-aligned chat bubbles all sit near edges BY DESIGN.
   Note them as accepted and move on.

## Known False Positives (cheap vision models)

- **Right-aligned chat bubbles** get flagged "cut off at right edge" — the
  bubble ending mid-frame reads as truncation. Verify with a crop; if the
  region past the bubble is empty, it's a misread.
- **Position estimates are coarse** (±15% of frame). "95% width" can mean
  "right of center". Trust geometry math over the model's coordinates.
- **Window chrome at frame edge** (header bars, traffic-light dots) gets
  flagged; full-bleed chrome is normal in screen-capture-style comps.

## The Zoom-Eats-Margins Trap (real bug class this skill exists to catch)

A push-in (`scale > 1` around a center origin) shrinks every edge margin:
`screenPos = origin + (designPos − origin) × zoom`. An element at `top: 26px`
is 25px off-frame at zoom 1.05. When a comp has a push-in:

- Start the zoom at **exactly 1.0** unless continuity demands otherwise.
- Keep edge furniture ≥ 48px from the design edge per 5% of max zoom.
- Hard-cut sequel comps must start at the predecessor's final zoom.
- Check the LAST frame, not just the first.

## Gotchas

- Review the RENDERED output (mp4 or `remotion still`), never a preview
  screenshot — scaling and fonts differ.
- The review model never sees your code or intent. Pair every fix with the
  geometry computation so the fix is provably right, not model-pleasing.
