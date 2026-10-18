# Learnings — Measured Gotchas

Each item was measured in a real workspace of this system, not guessed. Add new ones at the top with the date.

## 2026-10-17 — Fusion Shot Builder

Full contract: `docs/FUSION.md` "Shot Builder".

1. **Measure layout tables from the font files the renderer uses.** HyperFrames draws `hyperframes/assets/fonts`. Advances measured from the installed system font (a variable font at another optical size) put a two-colour caption 7 px off (region SSIM 0.635). With advances from the asset files (fontTools, exact), both runs landed within 1 px (SSIM 0.902).
2. **A size factor is per font AND style.** Text+ Inter was 0.8 % (Regular) to 1.5 % (SemiBold) narrower than Chrome, mono 0.6 %. One white-on-black calibration comp per weight and size, measured on ink widths, fixed all of them to ±0.2 %.
3. **Do not guess a cause from one picture.** A suspected Text+ half-space shift had a written fix before a calibration comp showed no shift; the real cause was item 1. The fix was removed.
4. **A squashed big glow shows the image edge.** `Aspect` < 1 on a full-frame gradient pulled the image's top and bottom edge into the frame. Draw the short radius and only scale up.
5. **Find what a beat drives by moving it.** The builder moves one cue reference by one frame, rebuilds, and diffs the hub controls — exact controls per beat for every port and life, with no per-port mapping code.
6. **Keep the known-good pair fair when lives move.** Pin each life's box and origin from the final drawing; otherwise a port baked at another time moves the default origin and the comparison is not fair.
7. **`SetDomain` helps lives, not ports.** −40 % render time where lives dominate, about −5 % on a meter shot (its 30 live cells are full-frame images). A fixed domain also cuts a label that an editor makes longer, so it stays opt-in.

## 2026-10-17 — Fusion Recipe Ports + Parity Check

Full contract: `docs/FUSION.md` "Recipe Ports".

1. **Give every Lua helper a JS twin with the same arithmetic.** The offline check (fengari + primitives against the JS recipe) then matched to 0.000 px on 12 of 13 ports, and Resolve matched HyperFrames within 0.0002 SSIM of the known-good pair.
2. **`x-${n}` with a negative `n` is the Lua comment `x--121.2`.** Wrap negative literals in parentheses; `lintComp` refuses `--`.
3. **Fusion clamps user controls to ±1e6 by default.** A counter "To" of 1,284,000 read back as 1,000,000. The offline check could not see it, so read back numbers in Resolve before the renders. Fixed with `INP_MinAllowed` / `INP_MaxAllowed`.
4. **`render start` without job ids renders the whole queue and switches the current timeline.** Always check ids, `TimelineName`, and one frame.
5. **A baseline from one rest frame is not a fair known-good pair.** Render the generic translation of the SAME frame as the known-good pair, then use a tight margin (0.01).
6. **Snapshot times must not round down onto a beat.** `--at` values with 6 decimals landed just before an impact frame and a cursor's first frame. Add 2 µs to every HyperFrames sample time.
7. **Inter in Text+ is narrower than in Chrome** (1.7 % at 600 / 96 px, 0.6 % at 500 / 64 px; mono ≤ 0.5 %). Calibrate the Text+ size factor against Chrome, not rsvg.
8. **Dashes work as one polyline per dash.** The rect / ellipse outline must start where SVG starts its dash pattern (rect: (x + rx, y), clockwise).

## 2026-10-17 — Fusion Motion Translation

Full contract: `docs/FUSION.md` "Motion".

1. **Do not fit the easings. Write them in Lua.** Multi-statement Lua expressions (local functions, `for` loops, `math.*`) work. `houseOut`, `fbm`, and `hash` read back bit-identical to the kit.
2. **Write expression literals with `String(n)` (shortest round-trip form).** A 12-digit `luaNum` is too short for seeds: `hash()` multiplies by about 5.6 million before `fract`, so a 1e-12 change in a seed moves the result by up to 1e-3.
3. **`RectangleMask` Height is a fraction of image HEIGHT, but `EllipseMask` Height is a fraction of image WIDTH.** Both Widths are fractions of image width. A 200 px clip drew 112 px when this was assumed uniform.

## 2026-10-17 — Fusion `toFusion` Emitter

Full contract: `docs/FUSION.md`. Every item was found by a frame capture that disagreed with the rsvg reference.

1. **Transform `Center` is a translation.** `Pivot` is only the scale/rotate origin. Center = pivot = anchor moved a panel 112 px.
2. **Text+ size depends on the font.** Inter drew 16 % wider than the browser at the mono factor (1.0833 is right for JetBrains Mono only). Inter needs 1.265.
3. **`CharacterSpacing` is strong:** ±0.1 changed a line's width by ±31 %. Map CSS letter-spacing with `charSpacing()`.
4. **Estimated Inter widths break multi-colour runs.** The emitter uses rsvg-measured advances (`interMetrics.ts`).
5. **Gradient stop colours are premultiplied.** A straight accent2 stop with alpha 0 turned the whole frame accent2.
6. **A soft EllipseMask is not a radial gradient.** Its solid middle made flat glows far too bright. A gradient Background + Transform `Aspect` matched exactly.
7. **CapStyle is 0 butt, 1 round, 2 square** (a first guess swapped round and square).
8. **rsvg ignores `pathLength`.** A half-drawn cross showed as a full cross in the reference while Fusion was right. Check draw-on marks by reasoning, not by the rsvg frame.

## 2026-10-16 — Fusion Spike (Editable Comps On The Timeline)

Full contract: `docs/FUSION.md`.

1. **A MediaOut wired to a group output fails the render.** Wire it to the group's inner output tool.
2. **An unknown font name fails the whole Fusion render job.** "JetBrains Mono" and "Inter" (Regular, Medium) work; "Inter 28pt" fails. Test the font name in Resolve before you blame the install.
3. **Text+ draws about 1.083× bigger than the browser** at the same nominal size. Use `Size = fontPx / 1080 / 1.0833` to match the kit's text.
4. **Lua `string.len` counts bytes.** "·" is 2 bytes. Count characters with `string.len(string.gsub(s, '[\128-\191]', ''))`.
5. **A tool named like its group's published input breaks expressions** (`Label.Size` → nil). Name the Text+ tool `Txt`.
6. **`Txt.StyledText.Value`** is the only form that read the label string in a Lua expression. It makes auto-width mono chips possible.
7. **`set_track_enable(true)` does not turn a track back on** (it reports success). Use item-level `set_clip_enabled`.
8. **Placement:** carrier Fusion clip (made on a scratch timeline) → `append_to_timeline` on V2 at `record_frame` → `import_comp`. Each instance keeps its own comp.

## 2026-10-16 — An 18-Marker Edit, 6 Parallel Builders

1. **Time b-roll from the cut, not the raw take.** The edit shortened pauses and reordered takes, so raw-SRT spans were wrong by seconds. Word timings of the edited audio (`tools/edit/transcribe_words.py` → `tools/edit/shot_windows.py`) gave cue times that landed on the word in Resolve on the first try (checked with a timeline frame capture).
2. **The Remotion canvas is already 3840×2160.** `--scale=2` rendered 7680×4320 files (two builders hit it). `broll.mjs` now refuses any output wider than 3840 px.
3. **Parallel 4K HyperFrames renders filled the disk** (30 GB → 1.2 GB free; one render failed its 5 GB temp check). `HF_CAPTURE_PARALLEL_STREAM=true` streams frames to the encoder instead. `broll.mjs` sets it by default and refuses to render below 8 GB free.
4. **True peak went over in the mp4.** A 48 kHz limiter at −1.5 dBFS gave −1.2 … −0.6 dBTP after the AAC mux. The limiter now runs 4× oversampled with a −2 dBFS ceiling: measured −1.9 / −1.7 dBTP in the mp4.
5. **Sparse clips mixed 1–5 dB quiet.** The limiter ate the gain; builders worked around it with `--lufs=-15.2`. `mix.mjs` now adds make-up gain in up to 3 passes.
6. **Render at the timeline rate.** 30 fps clips on a 23.976 timeline cause a frame-drop cadence. Remotion renders `fps: 23.976023976` as 24000/1001 (verified). HyperFrames takes `--fps=24000/1001`.
7. **A WAV can end one frame after its video** on the timeline. The next clip's audio then collides on A2. Start that audio one frame later.
8. **Resolve MCP:** `safe_project_export` refuses names that do not start with `_mcp_`; `export_project` works. Markers cannot be recoloured; delete and re-add them. Wrap a placement batch in `timeline_versioning begin_run/end_run` for one archive, not one per call.
9. **Private Remotion entry files** (`entry-<CompId>.tsx`, one comp each) let 3 builders bundle and render in one project at the same time with no clashes. No webpack cache errors were seen.
10. **What cost the most:** each builder re-reading about 10 docs, and copying drawing code out of old clips. Fixed with `docs/BUILDER-BRIEF.md` and the recipe library (`docs/RECIPES.md`).
11. **Homebrew can break ffmpeg mid-batch** (`libhogweed` missing during a `brew` upgrade). Remotion's bundled ffprobe/ffmpeg is a fallback for checks.


## HyperFrames

1. **The renderer ignores `<audio>` that an external script creates.** HyperFrames 0.8.150 mixes `<audio>` that is in the HTML, or that an inline script creates. The same element created by `lib/hf-kit.js` is in the DOM (we logged it), but `render` reports `audioCount: 0` and the output has no audio stream. **Fix:** `tools/beats.mjs` writes static `<audio>` tags between `<!-- hf-cues:begin -->` and `<!-- hf-cues:end -->` in the clip's `index.html`.
2. **HF lint looks for the literal timeline assignment.** `window.__timelines["main"] = HFK.scene({...})` must be in the clip. If the assignment happens inside the helper, `check` fails with `missing_timeline_registry`.
3. **Overlapping `<audio>` on one track index is a lint warning.** `beats.mjs` packs cues into lanes (tracks 10+), like layers in an NLE.
4. **Symlinked `lib/` and `assets/` folders work** in `snapshot`, `check` and `render`.
5. **A GSAP proxy tween's `onUpdate` gets the exact seek time**, so `render(t)` is frame-exact.
6. Always set `HYPERFRAMES_NO_TELEMETRY=1`.

## Remotion

7. **TypeScript outside `src/` bundles fine** (the kit is imported from `../../kit/src`). JSON imports need `resolveJsonModule` in `tsconfig.json`.
8. **`public/` symlinks are served** (`public/sfx → ../../sound/library`).
9. **`broll.mjs` names the output from the beat-sheet FILE name, not the sheet `id`.** Pass `--name=` to control the output folder.

## Audio

10. **ffmpeg `loudnorm` drops the last ~100 ms** of a file in dynamic mode, and `-t` does not pad it back. `-shortest` in the mux then cut the video by 0.2 s. **Fix:** `mix.mjs` masters in two passes (compressor → measure with `ebur128` → exact gain + limiter), and the mux uses the video's length with `apad`.
11. **Short transients overshoot an RMS target.** A 3 ms tick normalized to −24 dB RMS peaked at −6 dBFS. `build-library.mjs` has per-category peak caps.
12. **Onset detection is not enough for sync proof.** A pop on top of a ringing sting has no clear onset. `sync-check.mjs` uses a matched filter (it cross-correlates each cue's own sound near the cue time). Identical keystrokes 150 ms apart matched each other until the search radius was limited to 45 % of the gap to the neighbouring cue. Cues on different buses that start at the same time are checked on their own stems.
13. **Negative control works.** A pop moved 100 ms late was caught (Δ 103 ms, fail).

## Motion And Layout

14. **A push-in shrinks edge margins** (the render-review skill has the maths). Keep the camera push at 3 % or less.
15. **Measure text edges. Do not guess them.** A caret target was once 150 px off until it was measured with `magick -threshold 50% -trim`.
16. **The cheap vision model overcalls.** It has flagged "title off-centre" (measured: centred to the pixel), "text overlap" (cards in flight over a panel, which is intended), and "clipping" on a fade-to-black frame. Verify every flag with a crop or a trim measurement before you fix it.
17. **Characters and pointers must not cross words.** Route them under the line of text, then up into position.
18. **A counter that grows with no picture change does not read as a timelapse.** Tie the picture (e.g. stack thickness) to the same number the counter shows.
19. **A shot's action is much shorter than the line it supports.** End shots with a hold tail (7 s or more) with live idle motion. To extend a clip, raise `duration` in `beats.json` (and `data-duration` in a HyperFrames `index.html`), then make sure no motion ends on a fixed time (`seg(t, a, OLD_DURATION)`).

## Venice

20. The music and SFX models are under `GET /models?type=music`. ElevenLabs SFX costs about $0.01 per 1–2 s clip, ElevenLabs Music v2.5 about $0.69 per clip of up to 60 s, Stable Audio 2.5 about $0.19.
21. An inference key cannot read `/billing/balance` (it needs an admin key). The spend ledger in `sound/raw/ledger.json` is the record.

## Openverse

22. Anonymous API access works for search + download (rate limits apply). Always record the license and attribution in the spec — CC-BY sounds need a credit line in the shipped video's description.

## Sync-Check

23. **A cue placed very close to t=0 fails sync-check even when the mix is right.** Measured 2026-10-16: a whoosh at t=0.1 (start 0.044 s) matched at 0.000 with r=0.54, Δ 80 ms — the matched filter's search window clamps at 0 and the correlation degrades at the boundary. The same sound passed at t=0.6. Keep the first cue at t ≥ 0.5, or accept a manual check there.

