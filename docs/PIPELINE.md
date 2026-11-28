# Pipeline — From Idea To Synced B-Roll

## 1. Plan (Before Any Code)

Write a short storyboard in the clip folder (`STORYBOARD.md`) or at the top of the comp:

```
Logline:   one sentence. What the viewer learns.
Reads:     t0–t1  the first thing the viewer must understand
           t1–t2  the next read (where is the eye when it starts?)
Character: the emotion keys across the clip (if you have a mascot in it)
Seams:     the transition at each scene change
Ending:    how the last frame rhymes with the first
```

Check it: one read at a time, an event in every shot, a transition at every seam, no text that repeats the VO.

## 2. Beat Sheet

Write `beats.json` from the reads. Every visual event that matters gets a cue with the sound that sells it. See `docs/SOUND-DESIGN.md` for which sound and how dense.

```bash
node tools/beats.mjs <beats.json>          # validate (ids, sounds, density, stings ≤ 5 s)
```

For HyperFrames, `beats.mjs` also writes `beats.js` and the static `<audio>` tags into `index.html`.

## 3. Build

- **Remotion:** `remotion/src/<Name>.tsx`. Import `{ BK, DesignStage, HouseBg, Look, Svg, SplitText, Typed, SfxTrack, useT }` from `./kit/react`. Import the beat sheet JSON. Read times with `const B = BK.beats(SHEET)`. Register it in `Root.tsx`.
- **HyperFrames:** `bash tools/new-hf-clip.sh <name> <seconds>`, then edit `hyperframes/clips/<name>/index.html` inside `render(t)`.
- **Retrofit an old comp:** wrap it in `<Upgrade sheet=… intro=… camera=…>` (`remotion/src/kit/Upgrade.tsx`) and add small opt-in `v2` props for fixes. The original must still render exactly as before.

## 4. Look (The Review Loop)

You cannot see motion by reading code. Render frames and look at them.

| What | Command |
| --- | --- |
| Remotion stills | `node tools/stills.mjs <Id> --frames=0,30,90 --scale=0.25` (one bundle for all frames; `npx remotion still <Id> out.png --frame=N` re-bundles per frame) |
| HyperFrames frames | `npm --prefix hyperframes run snapshot -- clips/<name> --at 1.2,3.4` |
| HyperFrames audit | `npm --prefix hyperframes run check -- clips/<name>` (lint, runtime, layout, motion, contrast) |
| Layout QA (cheap vision) | `.claude/skills/render-review` (needs `VENICE_API_KEY` in env or root `.env`) |
| Measure, do not trust | `magick frame.png -crop … -threshold 50% -trim info:` for real text edges |

Check the first frame, the last frame, every entrance, every seam, and every place where something must touch something else.

## 5. Render, Mix, Verify

```bash
node tools/broll.mjs remotion <Id> <beats.json> [--scale=0.5]     # or: hf hyperframes/clips/<name>
node tools/broll.mjs … --skip-render                              # re-mix only, after a sound-only edit
```

This validates, renders silent, mixes and masters (`mix.mjs`), muxes, and runs `sync-check.mjs` with a picture strip at each cue. The outputs go to `out/broll/<name>/`:

| File | What |
| --- | --- |
| `<name>.mp4` | Picture + mastered sound |
| `<name>.mix.wav` | The mix alone (48 kHz, 24-bit) |
| `stems/<name>.sfx.wav`, `stems/<name>.music.wav` | Stems for DaVinci Resolve |
| `<name>.cues.csv` | Every cue with its resolved start time (for markers) |
| `sync/report.txt`, `sync/strip.jpg` | Sync proof (audio) and the frames at each cue (picture) |

Pass criteria: 0 sync failures, about −16 LUFS (or −20 under VO), true peak at −1.5 dBFS or lower.

## 6. Deliver

Nothing here overwrites your media library. When a clip is approved, copy `out/broll/<name>/<name>.mp4` into `media/` (or your editor's watch folder) by hand — that folder is not in git.

## Where Things Live

| Path | Role |
| --- | --- |
| `kit/src/` | The shared kit. Run `node kit/build.mjs` after you change it (HyperFrames reads `hyperframes/lib/bk.js`). |
| `remotion/src/kit/` | React adapters (`react.tsx`) and the retrofit wrapper (`Upgrade.tsx`) |
| `hyperframes/` | HyperFrames project: `lib/` (gsap, bk.js, hf-kit.js, manifest.js), `assets/`, `templates/`, `clips/` |
| `sound/` | `library/` + `manifest.json`, `scripts/` (Openverse search/fetch, synth, Venice, build, mix), `specs/`, `raw/` (downloads + spend ledger) |
| `tools/` | `broll.mjs`, `beats.mjs`, `sync-check.mjs`, `sound-sheet.mjs`, `new-hf-clip.sh` |
| `out/` | All renders and QA images (not in git) |
| `media/` | Your footage library (not in git, never written by agents) |
