# Builder Brief — Read This Instead Of The Whole Doc Set

For a subagent that builds one or more b-roll clips from a build spec. It holds every rule a builder needs. Read the docs it links only when the task needs them. (Distilled from a past batch: 18 clips for one edit, 6 parallel builders.)

## Read

1. Your **build spec** (one markdown file per edit, for example `<video>.build-specs.md`). It gives each shot its clip duration and cue times in **clip time**. The spec wins over every other doc on timing.
2. The **shot list** for the visual intent and the setup/payoff pairs.
3. `docs/RECIPES.md` and its catalog. **Look there before you draw anything.** Import a recipe; do not copy code out of old clips.
4. Only if your shot needs it: your mascot doc (if the workspace defines one), the `hyperframes-clip` skill (HyperFrames), the `motion-kit` skill (Remotion), `docs/SOUND-DESIGN.md` (sound choice).

## Boundaries

- Stay inside the workspace. Temp files go in the session temp folder. Never read the home folder (that includes `~/.npm`).
- Do not touch DaVinci Resolve. Do not commit. Never write into `media/`.
- **Other builders run at the same time.** Do not edit `kit/`, `hyperframes/lib/` (except a new shared file your brief names), `remotion/src/Root.tsx`, `remotion/src/index.ts`, or any existing comp or clip. Copy, do not edit. If you need a kit change, stop and report it.

## Build

| | Remotion | HyperFrames |
| --- | --- | --- |
| Files | `remotion/src/<project>/<CompId>.tsx`, `<name>.beats.json` (`"id"` = folder name), and a private `entry-<CompId>.tsx` that registers only your comp | `bash tools/new-hf-clip.sh <name> <sec>`, then edit `hyperframes/clips/<name>/` |
| Canvas | `remotion/src/brand.ts` is **already 3840×2160**. Always `--scale=1` (`broll.mjs` refuses more than 4K) | Author at 1920×1080, render with `--resolution=4k` |
| Frame rate | Set `"fps"` in the beat sheet to the timeline rate (`23.976023976` for 23.976; verified) | `--fps=24000/1001` for a 23.976 timeline |
| Stills | `npx remotion still src/<p>/entry-<Id>.tsx <Id> <tmp>/x.png --frame=N --scale=0.25` | `npm --prefix hyperframes run snapshot -- clips/<name> --at 0.2,5,10` |
| Final | `node tools/broll.mjs remotion <Id> <beats.json> --entry=src/<p>/entry-<Id>.tsx --name=<name>` | `node tools/broll.mjs hf hyperframes/clips/<name> --resolution=4k` |

- Validate every beat sheet: `node tools/beats.mjs <beats.json | clip-dir>`. Fix every warning.
- `broll.mjs` checks free disk space (8 GB minimum), streams HyperFrames frames, masters to −16 LUFS / −1.5 dBTP, and writes the −15 dB edit copy. **Do not pass `--lufs` to fix a quiet clip.** The mixer adds make-up gain itself.
- Render the final 4K at most twice per shot. Iterate on stills.

## Look Rules

- Palette: the tokens in `kit/src/brand.ts` only (the neutral starter is bg `#0B0D12`, accent `#5B9DFF`, accent2 `#7CF2C8`, text `#EDEFF5` — replace with the project's brand). Inter for words, JetBrains Mono for labels (or the project's two fonts). Sentence case. Hairlines and glow. No drop shadows, glitch, logos, real prices, or invented numbers. A mascot appears only where the spec says.
- Headline captions have no final period (`remotion/DESIGN.md`). Two-beat statements ("Built. Never shipped.") are fine.
- Captions use the per-word rise (`RiseWords` in Remotion, the kit's HTML equivalent in HyperFrames), with one accent word that glows.
- The first element is visible by 0.2 s. Nothing is still for more than 1 s. Idle motion runs to the last frame. Long holds stay alive with a slow camera drift, breathing glows, and ambient particles, with no new events.
- Dimmed elements stay at 55 % brightness or more. Mono labels are 22 px or larger at 1080p.
- Characters and moving parts never cross words. Loops and leader lines route around labels.
- At most about 4 SFX per second and 2 stings per clip. Every important entrance has a sound.

## Check

- `bash tools/contact-sheet.sh <name> 0.3 <each key event> <last-0.2>`: one image per clip. Open it.
- Open `out/broll/<name>/sync/strip.jpg`: each event must be on its cue frame.
- Measure doubtful edges with `magick … -trim` before you change anything.

## Done

`out/broll/<name>/<name>.mp4` at 3840×2160 and the timeline frame rate, duration = spec ±0.1 s, `sync/report.txt` shows 0 failures, about −16 LUFS and −1.5 dBTP or lower.

## Report (Short)

Per shot: output path, measured duration, sync result, loudness and true peak, what you checked by eye, each deviation from the spec and why, and what is still open. Say "I cannot listen" once.
