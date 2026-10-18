---
name: terminal-video
description: "Render a styled macOS terminal video with Remotion — shell commands type themselves one at a time (prompt, block cursor, step chip, scroll-snapped output) on a configurable dark theme. Use when the user asks for a terminal/screencast-style clip, a commands walkthrough video, an install/uninstall/setup clip, or any 'show these commands typing' asset for X/YouTube."
---

# Terminal video — self-typing terminal clips (Remotion)

A self-typing macOS terminal window on a dark themed background. Commands type
char-by-char after a `~ ❯` prompt, an accent-colored block cursor tracks the
typing and blinks when idle, a title-bar chip tracks `STEP n/N — LABEL`,
output lines fade in muted, and the scrollback snaps to whole lines like a
real terminal.

## Theme (one tokens file)

The workspace ships a neutral default theme. Colors live in a single tokens
file — `remotion/src/brand.ts` inside the clip project. Edit the defaults
there to apply your own brand; never hard-code hex values inside the comp.

Shipped defaults: bg `#0B0D12` · card `#141822` · border `#242B3A` ·
text `#EDEFF5` · muted `#8B93A7` · accent `#7CF2C8` (cursor, prompt chevron,
carets) · accent-2 `#5B9DFF` (step chip, brackets).

Fonts: JetBrains Mono for everything on screen (Inter for UI text if ever
needed) — the shipped defaults, both replaceable. Bundle the TTFs in
`remotion/public/fonts/` — offline, no CDN. Load via the
`delayRender`/`FontFace` pattern in `Root.tsx`.

## Non-negotiable style rules

- **NEVER FADE OUT.** Entrance animation only (`enter()` from
  `remotion/src/motion.ts` — fade-IN + 8px rise + 1.04 settle). The last frame
  freezes on the finished terminal, cursor blinking on an empty prompt. No
  crossfades, no opacity→0 anywhere.
- Calm timing, anti-hype: ~20 chars/sec typing, 0.5s "reading beat" after
  each command, 3s end hold. No speed-typing gimmicks.

## Build recipe (new clip)

```bash
NEW=my-topic-video
mkdir -p $NEW/remotion/src $NEW/remotion/public/fonts $NEW/out
cd $NEW/remotion
npm init -y
npm install remotion@4 @remotion/cli@4 react react-dom
npm install -D typescript @types/react
```

Then write:

- `src/brand.ts` — the theme tokens above, as one exported object.
- `src/motion.ts` — the `enter()` helper (fade-in + 8px rise + 1.04 settle,
  ease-out, all durations in frames).
- `src/index.ts` — `registerRoot`.
- `src/Root.tsx` — font loader + one `Composition` with
  `durationInFrames={DURATION}` (the comp exports `DURATION`, derived from the
  data, so the timeline never drifts from the composition length).
- `src/Terminal.tsx` — the comp, driven by the data model below.
- `remotion.config.ts` — h264/yuv420p mp4, crf 16.

Drop the font TTFs into `public/fonts/`.

## The data model (the only thing you edit per video)

```ts
type Line =
  | { kind: "cmd"; text: string }     // typed, theme text color, after a prompt
  | { kind: "comment"; text: string } // typed, dimmed (real shell comments)
  | { kind: "output"; text: string }; // NOT typed — fades in muted after the command runs

type Step = { label: string; lines: Line[] };
const STEPS: Step[] = [ /* the script, in order */ ];
```

The timeline is **derived, never hand-timed**: `INTRO` → per line
`typeFrames = ceil(len × CHAR_FRAMES) + HOLD_AFTER_TYPE + GAP_NEXT`, outputs
`OUTPUT_IN + HOLD_AFTER_OUTPUT`, then `HOLD_END`. Export `DURATION` for
`Root.tsx`.

Timing constants that read well (frames @30fps): `CHAR_FRAMES 1.3`,
`HOLD_AFTER_TYPE 12`, `GAP_NEXT 14`, `OUTPUT_IN 8`, `HOLD_AFTER_OUTPUT 18`,
`INTRO 30`, `HOLD_END 90`. ~35s for a 12-line script, ~54s for a 26-line
script — both fine for X. If a script runs hot, tighten
`CHAR_FRAMES`/holds before cutting content.

## Layout that works (1920×1080)

- Window 1600×820 centered, radius 16, card bg, 1px border — leaves room for
  a muted letterspaced kicker top-left (`MY CLI TOOL — FULL SETUP — MACOS`
  style).
- Title bar 64px: classic mac dots (`#FF5F57/#FEBC2E/#28C840` — keep them
  classic, they're the "this is a terminal" tell), centered title in muted,
  step chip right-aligned in accent-2.
- Text: 40px JetBrains Mono, line-height 60, padding 48 → ~62 chars/line.
  Keep every line ≤ 55 chars or widen the window, not the font (40px is the
  floor for phone viewing).
- Prompt is neutral: `~ ❯` (muted path, accent chevron). Never a real username.
- Cursor: accent block, `0.6em` wide, inline after the text (flex row — no
  pixel-measuring). Solid while typing, ~530ms blink when idle.
- Scroll: `shift = max(0, (rows − floor(areaH/lineH)) × lineH)` — **snapped
  to whole lines**. A half-clipped row reads as a rendering bug, not a
  terminal.

## Verify before final render (required — you cannot eyeball frames yourself)

```bash
# mid-typing frame + end-hold frame
npx remotion still src/index.ts Terminal /tmp/t-mid.png --frame 200 --concurrency=1
npx remotion still src/index.ts Terminal /tmp/t-end.png --frame <DURATION-60> --concurrency=1

# then, from the workspace root:
node .claude/skills/render-review/scripts/frame-review.mjs /tmp/t-mid.png         # layout
node .claude/skills/render-review/scripts/frame-review.mjs --ocr /tmp/t-end.png   # every command verbatim
```

`frame-review.mjs` (from the `render-review` skill; Venice vision) sources
`VENICE_API_KEY` from the environment or a gitignored `.env` at the workspace
root — never printed. Check: every command verbatim, the step chip matches the
visible lines, the cursor sits after the actively-typed line, the final frame
holds on the finished terminal. Pass a stronger `--model` when verbatim text
matters.

## Render

```bash
npx remotion render src/index.ts Terminal out/terminal.mp4 --concurrency=1
```

Gotchas: `--concurrency=1` (parallel headless pages are known to hang), and
h264/yuv420p mp4 via `remotion.config.ts` (crf 16). Grab a poster frame at
~85% through (`npx remotion still … --frame <N>`) and inspect it before
shipping.

Preview while editing: `cd remotion && npx remotion studio`.

## Pairing with written content

The terminal video usually ships alongside a thread/post containing the same
commands. Keep the on-screen commands **verbatim-identical** to the written
ones — the video is the proof, the post is the copy-paste source. Run the
written half through your usual content checks before publishing.
