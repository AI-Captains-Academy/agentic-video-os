# Fusion — Editable B-Roll On The Resolve Timeline

Graphic b-roll goes onto the Resolve timeline as **live Fusion comps**, not as rendered MP4s. Each element is a macro with **published controls** (label, colours, position, beat frames). To retime or reword a shot, change a control in the Inspector. Nothing renders.

**To make a shot, use the `fusion-broll` skill** (`.claude/skills/fusion-broll/SKILL.md`): the loop in order, with copy-paste `execute` blocks for every Resolve step. This file is the contract the skill links to.

Status: **M0 (Feasibility) done, 2026-10-16. M1 (`toFusion` emitter) done, 2026-10-17. M2 (motion translation) done, 2026-10-17. M3 (recipe ports + parity check) done, 2026-10-17. M4 (shot builder) done, 2026-10-17. M5 (Resolve integration + sync from Fusion) done, 2026-10-17. M6 (character layers + editor handoff) done, 2026-10-17. M7 (`fusion-broll` skill + routing + playback numbers) done, 2026-10-18.** M0–M4 were measured on DaVinci Resolve Studio 21.1.1.10 in the disposable project `_fusion_spike_m0` (M1 tests are on its timeline `m1_tests`, M2 tests on `m2_tests`, M3 tests on `m3_tests`, M4 tests on `m4_tests`). M5 was measured in a real edit ("Example Timeline") on the duplicate timeline `Example Timeline - Fusion M5` and the scratch timeline `_fusion_carriers_long` (the user's `Example Timeline` was not changed). Everything is proven with rendered frames (`timeline_frame capture`, or a render measured with numpy / `sync-check.mjs`).

## The Emitter (M1)

`kit/src/fusion/` turns any kit drawing (the `VNode` SVG tree the recipes return) into a `.comp`. It is in the kit bundle as `BK.fusion` (its own name: `merge` and `transform` clash with `motion.ts`).

```js
import * as BK from "../../kit/dist/bk.mjs";
const F = BK.fusion;
const r = F.toFusion(BK.g({},
  F.life({ name: "Chip", at: 0.5, until: 4.2, enter: "rise", idle: "card", exit: "sink", seed: 3 }, BK.monoChip({ x: 960, y: 420, label: "rule 2" })),
  F.life({ name: "Panel", at: 0.6, enter: "unfold", idle: "card", origin: ["50%", "0%"] }, BK.checklistPanel({ /* … */ })),
), { name: "Shot", duration: 120, fps: 23.976 });
// r.comp → write to a .comp and import_comp it. r.warnings: what was not translated. r.lint: contract problems (must be empty).
// r.lives: every life with its controls ("Chip In" / "Chip Out"), frames, and the BK.life() opts that give the same look.
```

`F.life(opts, ...kids)` takes the same options as `BK.life()` (seconds), plus `name` (the Inspector label) and `origin` (the scale/rotate origin: design px, or `"50%"`-style percentages of the subtree's box; default = box centre, like CSS). It returns a normal SVG `<g data-fu-life="…">`, so the same drawing still renders in HyperFrames and Remotion. The `motion` option is the group's own life, in frames (see "Motion").

| File | Does |
| --- | --- |
| `setting.ts` | Writes Fusion's Lua-table text (`lua.typed`, `lua.ordered`, `lua.fuid`) |
| `units.ts` | Design px → Fusion units, per-font Text+ size, `charSpacing`, colour parsing |
| `tools.ts` | Tool builders (`sRectangle`, `sEllipse`, `sPolygon`, `textPlus`, `radialGlow`, `merge`, `transform`, `loader`, …), groups with published inputs, `compText` |
| `svg.ts` | `translate(tree)` → layers in draw order; `stack()` merges them; `pathPoints()` flattens path data; `interWidth()` |
| `interMetrics.ts` | GENERATED Inter glyph advances (`node tools/fusion/measure-inter.mjs`) |
| `life.ts` | `life()` subtree marks; `resolveLife()` (seconds → frames + exact `BK.life` opts); `lifeExprs()` (a life → Lua expressions) |
| `macro.ts` | `toFusion()` (one group, published controls, one motion chain per life) and `lintComp()` |
| `luax.ts` | Lua helpers for ports, each with a JS twin of the same arithmetic: beat ramps, UTF-8 text widths (`MW` mono, `SW` sansWidth, `IW` Inter advances), `FMT` number format (M3) |
| `ports.ts` | Recipe ports: 13 kit recipes whose inner parameters stay live (M3, see "Recipe Ports") |
| `layer.ts` | Movie layers (M6): `movieLayer()` (a baked ProRes 4444 layer such as a character movie), `layerTools()`, `layerFrameAt()` (see "Character Layers") |
| `spec.ts` | Shot specs (M4): `resolveSpec()` (cue references → frames), `shotTree()`, `bakePorts()`, `drawAt()` / `shotAt()` = the JS reference of a comp at any frame (see "Shot Builder") |

What it translates: `rect`, `circle`, `ellipse`, `line`, `polyline`, `polygon`, `path` (all commands; curves and arcs flattened to points), `text` with `tspan` colour runs, `g` transforms (translate, rotate, scale, matrix) and opacity, `stroke-linecap` / `-linejoin`, the kit's draw-on idiom (`pathLength=1` + dash → `WriteLength`), other dashes (M3: split into one polyline per dash; rect and ellipse outlines start where SVG starts its dash pattern), radial-gradient glows. It reports, and does not draw: clip paths, masks, filters, holes in filled multi-subpath shapes, skew, `style` attributes, tspan `x/y/dx/dy`, a dash together with `pathLength`.

Published controls on every group: **Position** (an offset; 0.5, 0.5 = where it was drawn), **Scale**, **In Frame**, **Out Frame**, **"<Name> In" / "<Name> Out"** per `life()` (frames), **Text N** (every text run), and one **colour swatch per distinct colour** (palette-token colours get their token name, e.g. "Accent", "Accent2"; other tools in the same colour follow the swatch by expression, so one change recolours them all). Glow colours are baked (they live in the gradient stops).

Limits: a generic translation bakes geometry, so a pill does not resize when its label changes, and recipe-internal animation (`checkMark(k)` draw-on, counters, `typed()`) is drawn at the value it had when it was translated. Use a recipe port for those (M3, "Recipe Ports").

Proof: `node tools/fusion/m1-proof.mjs` writes 5 cases (chips, checklist panel, stamp + marks + caps, flow + tombstone + meter, type parity) to `out/fusion/m1/` with an rsvg `.ref.png` for each. All 5 matched their reference in Resolve; live edits of Text, a colour swatch, Position and In Frame changed the render with no re-import.

## Motion (M2)

Every life (the group root, and each `life()` subtree) becomes one chain, and nested lives compose like nested CSS transforms:

```
<E>Mrg…  the element's own layers and child elements, stacked over Ctl in draw order
<E>Cut   Merge over Ctl + RectangleMask / EllipseMask (EffectMask) = clip looks, in the element's local coordinates
<E>Mo    Transform: x, y (Center), scale or sx/sy (Size, or XSize/YSize with UseSizeAndAspect = 0), rot (Angle), Pivot = origin
<E>Blur  Blur, XBlurSize = blur / 1.145          (only when a look uses blur: rise, snap, blur)
<E>Br    BrightnessContrast, Gain = bright        (only for snap)
<E>Fade  Merge of the chain over the PARENT's stack, Blend = opacity
```

Only the tools a life needs are written (a `fade` + `still` life is a stack and a Fade, nothing else). The root adds `Xf` (published Position, Size = Scale) after its `Mo`; the root `Fade` is the group output.

**Timing.** Each input is one Lua expression that evaluates the `motion.ts` formulas in seconds: `t = time / fps`, `a = Ctl.<Name>In / fps`, `u = Ctl.<Name>Out / fps`. Lives start on whole frames: `In = round(at · fps)`. `r.lives[i].opts` are the `BK.life()` options that give the same look (at = In / fps). Out defaults to the comp length, so an editor adds an exit just by setting Out (the exit kind defaults to `fade`).

**Root defaults.** With `life()` subtrees in the drawing, the root is `enter: "none", idle: "still", exit: "fade"` (unmarked content is just there; the root's Out fades everything). Without them: `rise` + `card` + `fade`. `motion: { inFrame, outFrame, enter, idle, exit, … }` (frames for In/Out, seconds for durations) overrides it; `motion: false` = no group motion.

**Exactness.** Every channel is exact, not fitted: `houseOut` / `houseInOut` (the same 6-step Newton solve), `backOutS`, `expoOut`, smoothstep, and the idle noise (`hash`, `noise1`, `fbm`) are written in Lua. Seeds are written with full precision (`luaNum`'s 12 digits would move `hash()` by up to 1e-3). Named easings for `ease`: `houseOut` (default), `houseInOut`, `quartOut`, `quintOut`, `easeOut`, `easeIn`, `easeInOut`, `expoOut`, `backOut`, `ease`, `linear`.

**Measured (M2):**

| Check | Result |
| --- | --- |
| Offline: every expression in a Lua VM (fengari) vs `BK.life()`, 17 enters × 7 idles × 9 exits, frames 0–90 | max error 1e-13 px, 5e-16 opacity; clip insets 5e-5 (CSS rounds its string to 0.01 %) |
| Resolve `get_input` readback of `houseOut`, `fbm`, `hash` | bit-identical to JS |
| Rendered frames, 4 cases, 14 elements, all 120 frames (`m2-measure.py`) | position ≤ 0.03 px, size ≤ 0.3 %, opacity ≤ 0.002, rotation 0.000°, clip edges ≤ 0.3 px, iris width ≤ 0.5 px |
| Retime: "Rise In" 4 → 20 set on the group in Resolve, no re-import | the entrance moved exactly 16 frames and matched `BK.life(at = 20 / fps)`; the other elements did not change |

**Cost (4K render, 12 elements, per frame):** static 18 ms · 12 lives with opacity only 39 ms · + a Transform each 68 ms · + Blur on 8 of them 88 ms. The full-frame Transform per element is the main cost; the Lua expressions are cheap.

Proof: `node tools/fusion/m2-proof.mjs` writes `out/fusion/m2/<case>.comp` and `manifest.json` (rest geometry + the expected look at every frame). Import each comp on a 120-frame item of `m2_tests`, render the item to a PNG sequence (`render prepare_render_job`, `require_temp_target: false`, a folder under the session temp dir), then `python3 tools/fusion/m2-measure.py out/fusion/m2/manifest.json <case> <png dir> [--prefix NAME_]`.

## Recipe Ports (M3)

A port draws a kit recipe from Fusion tools with Lua expressions on its **own** controls. A label edit resizes the drawing, and a beat control retimes the recipe's inner animation. Nothing is re-imported.

```js
const P = BK.fusion.ports;
const tree = BK.g({},
  P.monoChip({ name: "Chip", x: 960, y: 300, label: "draft 1 · ", tail: "feels finished", glow: 0.7 }),
  F.life({ name: "Card", at: 0.4, enter: "rise" },          // ports nest inside life() like any drawing
    P.checklistPanel({ name: "Panel", x: 520, y: 180, w: 880, title: "Shipping check", rule: { at: 0.25, dur: 0.75 },
      rows: [{ label: "AI assisted", mark: { at: 1.0 } }, { label: "AI replaced me", kind: "cross", mark: { at: 1.4 }, strike: { at: 2.3 } }] })),
  P.counter({ name: "Views", x: 960, y: 640, anchor: "middle", count: { at: 0.8, dur: 2, to: 1284000 }, sep: ",", suffix: " views" }));
const r = F.toFusion(tree, { name: "Shot", duration: 120, fps: 23.976 });  // fps is required with ports
// r.ports: per port its id, kind, hub control ids and the resolved options (beats snapped to frames)
// HyperFrames / Remotion: draw the SAME port at time t → BK.fusion.portAt("counter", opts, t, fps)
```

- `P.<kind>(opts)` returns a normal SVG `<g data-fu-port>` holding the recipe at its final pose, so the drawing still renders anywhere. `toFusion` builds the port instead of translating the drawing. Only translation is allowed above a port. A port under a scaled or rotated group is drawn baked, with a warning (use `life()` for motion).
- **Beats are ramps:** `{ at, dur, from, to, ease }` in seconds, or just a number (= `at`). Each ramp becomes hub controls `"<Name> <Beat> At"` / `"Dur"` (frames, `round(s · fps)`), plus `"From"` / `"To"` where the value matters (levels, counts, fills). `portAt()` snaps the same way, so the JS reference and the comp agree to the frame.
- **Text is published as `"<Name> Label"`, `"Title"`, `"Text"` …** (group input ids `<Name>Label`, …). Port texts are never published as a generic `"Text N"`.
- Every Lua helper has a JS twin with the same arithmetic (`luax.ts`), so a port reproduces the kit's own rounding (`r2`), `sansWidth`, Inter advances and number format.

| Port | Live in Fusion | Controls (besides text) |
| --- | --- | --- |
| `monoChip` | Label (+ tail) → pill width, dot, text runs and glow follow (mono 0.6 em, exact) | — |
| `checkMark` · `crossMark` | Draw-on (`WriteLength`; cross = two strokes one after the other) | Draw At / Dur |
| `checkRow` | Mark draw-on; strike-through width = `sansWidth(label)` × strike | Check (Cross) At / Dur, Strike At / Dur |
| `checklistPanel` | Title, question, rule draw-on, every row as `checkRow` | Rule At / Dur, Row N … |
| `stamp` | Text → box and glow width (mono or `sansWidth`); accent word as 3 runs; `stampLook` slam (scale + settle wobble + opacity) | Hit At / Dur |
| `meterPanel` (+ `segMeter`) | Level fills the cells; readout fade + its dotted placeholder; readout as a live counter | Level At/Dur/From/To, Readout At/Dur, Count At/Dur/From/To |
| `progressBar` | Fill width | Fill At/Dur/From/To |
| `route` | Draw-on of both strokes, arrow head along the path (`pathAt` over baked arc lengths), tip glow dot | Draw At / Dur |
| `leader` | Draw-on, straight or bent (the curve PARAMETER is mapped to an arc-length `WriteLength` through a baked table) | Draw At / Dur |
| `arrowLine` | Draw-on, the chevron rides the tip | Draw At / Dur |
| `counter` (new: `countText`) | `countTo` value as text: `fmtCount` (round half up, `decimals`, `sep`, `prefix`, `suffix`) | Count At/Dur/From/To |
| `typed` (new: `typedLine`) | `typed()` text (per-character jitter + punctuation pauses, a Lua loop) + block cursor at the typed width, solid while typing, 1.06 s blink after | Type At, Chars/Sec, Text (a hidden source Text+) |

Not ported (and why): `pauseBadge`, `checkBadge` (no inner animation; `life()` covers them), `tombstone` (next candidate: rise + built / ship glows), `odometer` (clip path), `scanBeam` (clip + linear gradient). Route / leader dashes draw solid (a dash on a live `WriteLength` is not built).

**Building blocks (proven in M3):** a Lua `StyledText` expression returning `Text(…)` (counters, typed text); reading an **unconnected** Text+ (`Src.StyledText.Value`) as a string control; Background gradient `Start` / `End` and Transform `Pivot` / `Aspect` as expressions (a glow that follows a label); shapes → `sRender` → an image Transform with `Center` / `Angle` / `Size` expressions (a "movable": arrow head, chevron, chip check dot, the whole stamp); `WriteLength` is the arc-length fraction of an open `sPolygon` (route and leader matched HyperFrames at SSIM 0.999 mid-draw).

**Measured (M3):**

| Check | Result |
| --- | --- |
| Offline (`tools/fusion/m3-offline.mjs`, fengari): every expression of 7 cases + 4 edit runs at every sample frame, as primitives against the JS recipe at the same time | all matched; worst 0.022 px (bent leader), text strings identical, opacity ≤ 0.01 |
| Resolve readback (`get_input`) | pill width, typed text, counters, `WriteLength`, stamp scale equal to JS (after the ±1e6 fix below) |
| Resolve renders vs HyperFrames (`m3-measure.py`), 41 port regions × 81 sample frames | port SSIM never more than **0.0002** below the known-good pair of the same frame (threshold 0.01); lit edges 0–5 px (9 px on a 96 px Inter counter) |
| Live edits on the published group inputs, no re-import (`fusion_comp set_input` on the group) | "Chip Label" → pill +14.4 px per character; "Tick Draw At" 10 → 30 and "RowB Strike At" 44 → 70 moved the draw-ons; "Views Count To" → 42; "Cmd Text" → "$ ls". Every edited render matched the HyperFrames render of the edited drawing |

**The known-good pair** is the generic M1 translation of the JS drawing at the SAME frame (rendered in Resolve), against the HyperFrames frame. Its SSIM shows how far Text+ and Fusion shapes are from Chrome on that picture (chips 0.96–0.99, strokes 0.999, Inter 600 at 96 px 0.69). A port passes when it is within 0.01 of that, so the port adds no error of its own. A baseline from one rest frame is not enough: a longer string later in the shot lowers SSIM for both.

Proof: `node tools/fusion/m3-proof.mjs` writes `out/fusion/m3/<case>.comp`, `<case>__static.comp`, `static/<run>_f<NNN>.comp` (the known-good comps), `manifest.json`, and `hyperframes/clips/fusion-m3-parity/cases.js`. Snapshot the parity clip at `manifest.hfTimes`; in Resolve import each port comp on a 120-frame item of `m3_tests` (record frames 0, 150, …), render `P_<case>_` PNGs over the samples, the statics as `S_<run>_f<NNN>_`, the edit runs (after `set_input` on the group) as `E_<run>_`; then `python3 tools/fusion/m3-measure.py out/fusion/m3/manifest.json out/fusion/m3/hf <png dir> [--dump DIR]`.

## Shot Builder (M4)

One command turns a shot spec (JSON) into a finished comp:

```bash
node tools/fusion/build-comp.mjs <spec.json> [--statics] [--beats FILE] [--name N] [--out DIR] [--domain PX]
#  → out/fusion/shots/<name>.comp, <name>.report.json, <name>.preview.json, and hyperframes/clips/fusion-shots/
```

```json
{ "name": "S03a_Fall", "fps": 23.976, "frames": 120, "start": 12.6,
  "beats": "../../../hyperframes/clips/cost-meter/beats.json",
  "background": { "house": { "seed": 3 } },
  "elements": [
    { "port": "meterPanel", "name": "Cost", "x": 340, "y": 426, "w": 1240, "label": "cost to spin up a prototype", "readout": "$0.00",
      "level": { "at": "@fall", "until": "@zero", "from": 30, "to": 0, "ease": "houseInOut" }, "readoutK": { "at": "@zero", "dur": 0.3 } },
    { "name": "Blank1", "life": { "at": "@step-1", "enter": "pop", "idle": "float" }, "recipe": "miniCard", "cx": 604, "cy": 740 } ] }
```

- **Elements:** `{ port: kind, …opts }` (a recipe port, live in Fusion), `{ recipe: name, args? | …opts }` (any kit recipe, drawn baked), `{ svg: tag, attrs, content?, kids? }`, `{ group: [...] }`. Any element may have `life` (the `fusion life()` options), `transform`, `opacity`, `name`. `background`: a colour, or `{ house: { seed, grid, glow } }` (the house background frozen at t = 0, without dust and vignette).
- **Beats** are seconds, or **cue references** to the clip's `beats.json`: `"@fall"` = the cue's time − `start` (the clip time of comp frame 0); `"@fall+0.2"`, `"@fall-3f"` add seconds or frames; `"@roll..@land"` is a span. Cue ids may contain `-` (`"@panels-2-0.42"` = cue `panels-2` − 0.42 s; the longest matching id wins). Every reference is snapped to a whole frame first, so a span is a difference of frames. Inside port options a ramp may give `until` instead of `dur`.
- **Palette tokens:** `"$accent"`, `"$accent2"`, `"$bgRaised"`, `"$muted"`, … = `BK.C`; `"$sans"`, `"$mono"` = `BK.FONT`.
- **Lives are pinned:** `shotTree()` writes each life's box and origin (design px, from the drawing with the ports at their final pose) into its options (`FuLife.box`). The known-good comps (ports baked at a frame) then move about the same origin and clip the same box.
- **The root** defaults to `enter: "none", idle: "still", exit: "fade"` with Out = the comp length (no fade inside the shot; an editor sets Out to fade). `motion` in the spec overrides it (seconds or cue references).

**The report** (`<name>.report.json`): every published control (id, Inspector name, default), the lint result (must be empty: the builder exits 1), every warning, the **beat table** (each reference: path in the spec, cue, cue time, offset, frame, and the controls it drives), the lives, the ports, the offline check, the sample frames and the measurement regions. The builder finds the controls of each beat by moving that one reference by one frame, rebuilding, and diffing the hub control defaults, so the table is exact for any port or life. A reference that drives no control (a life `enterDur` span, a seed) is warned: that timing is baked.

**Cue references outside the comp** (probe 3): a cue before frame 0 or after the last frame is kept as is (a negative In, a frame past the end) and warned ("lands after the comp's last frame (153 > 119): that beat is not seen in this shot"). Resolve reads both back unchanged (`PanelAIn` −4, `MetaTickDrawAt` 153): user controls allow ±1e12.

**The preview:** `hyperframes/clips/fusion-shots/` (generated) draws every built shot with `BK.fusion.shotAt()`, one shot per segment; `times.json` holds the snapshot time of each sample frame. Look at a shot there before Resolve.

**Measured (M4):** three shots rebuilt from a past batch, 23.976 fps, 120 frames each — `S01_Counter` (two panels unfold, a counter port rolls 0 → 147 while the tile grid wipes in, +1 creeps, a chip port), `S03a_Fall` (three chip ports in cards, the meter port falls on `@fall..@zero`, three cards pop on `@step-1..3`, the readout lands on `@zero`), `S11_Montage` (four progress-bar ports crawl from `@crawl` and fill on `@done-1..4`, four check-mark ports, done outlines).

| Check | Result |
| --- | --- |
| `lintComp` | clean on every comp and every known-good comp |
| Offline (Lua VM): every expression at every sample frame vs `shotAt()` | all matched; worst 0.084 px, opacity 0, texts identical |
| Imports | all 3 shots, the retime and 47 known-good comps imported with no edits |
| Resolve renders vs HyperFrames (`m4-measure.py`), 4 runs, 47 sample frames, 37 element regions + the full frame | the shot SSIM is never more than **0.0016** below the known-good pair (threshold 0.01). Shot SSIM 0.90 (the Inter 600 caption) to 0.998 |
| Retime: `done-2` 6.15 → 6.6 s and `done-4` 7.3 → 9.0 s in a copy of the beats file, rebuild | exactly 6 controls moved: `ThumbBarFillDur` 73 → 84, `ThumbTickDrawAt` / `ThumbDoneIn` 85 → 96, `MetaBarFillDur` 101 → 141, `MetaTickDrawAt` / `MetaDoneIn` 113 → 153. In the render the thumbnail tick is still empty at f95 and drawn at f98 (before the retime: drawn from f86); the metadata tick never draws (past the end); the retimed comp matched the HyperFrames preview of the retimed spec (gap 0.0000) |

**Text calibration (probe 2).** Two calibration comps (`z-cala.json`, `z-calb.json`: one line per weight and size, white on black) against HyperFrames:

| | Before (M1 factor, rsvg advances) | After (M4) |
| --- | --- | --- |
| Text+ ink width / Chrome, 28–110 px | Inter 400 0.992, 500 0.989, 600 0.985; JetBrains Mono 0.994 | 0.998–1.002 for every weight and size |
| Multi-colour runs (two Inter 600 runs at 64 px, centred) | the first run 7 px right, the second 4 px left; region SSIM 0.635 | both runs within 1 px; SSIM 0.902 |
| Mono runs and the chip port (label + tail) | — | within 1 px |

The cause of the run error: `interMetrics.ts` came from rsvg + the installed Inter (a variable font, optical size 14), but HyperFrames draws `hyperframes/assets/fonts` ("Inter 28pt", another optical size). `measure-inter.mjs` now reads 400–600 from those files with fontTools (hmtx, exact). The Text+ size factor is now per style (`TEXT_FACTOR_STYLE` in `units.ts`). Text+ itself still draws the installed variable Inter, so single glyphs differ a little from Chrome; the line widths match.

**Glow edge fix.** A large flat glow (the house glow field: rx 806, ry 594) showed hard horizontal lines at y 102 and y 898: `radialGlow` squashed a circle of radius rx with `Aspect` < 1, which pulled the image's own top and bottom edge into the frame. It now draws the circle with the SHORT radius and scales only up (`XSize` or `YSize` ≥ 1), so an image edge never moves into the frame. Ports keep their live `Aspect` (their glows are small).

**Cost (probe 1).** 4K PNG render of 120 frames; the PNG write + job overhead is 19 ms/frame (a solid comp). Above that:

| Shot | Tools | Lives / ports | ms per frame | With `--domain 48` |
| --- | --- | --- | --- | --- |
| S01_Counter | 299 | 6 / 2 (counter, chip) | 38–47 | 21–30 |
| S03a_Fall | 263 | 7 / 4 (meter, 3 chips) | 96–109 | 88–108 |
| S11_Montage | 207 | 8 / 8 (4 bars, 4 checks) | 58–71 | — |

`--domain N` (`toFusion` `domain`) adds a `SetDomain` (Mode `Set`, Left / Bottom / Right / Top 0..1) after each life's stack, so its Transform, Blur and Fade work only on the life's box + N px. The pictures were identical (one 1 px column differed by up to 25 / 255 during a wipe clip in one run). It saves time where lives dominate (S01: −40 %) and almost nothing where ports dominate (the meter: 30 live cells, each a full-frame image). It stays **opt-in**: a label edit that grows past the box + N px is cut. Real-time playback at 23.976 needs < 42 ms per frame in total, so port-heavy shots need the Fusion cache or a render cache on the timeline.

Proof: `node tools/fusion/build-comp.mjs <spec.json> --statics` for the three shots and the two calibration comps, and `--beats <retimed beats.json> --name S11_Retime --statics` for the retime. Snapshot the preview clip at `times.json`; in Resolve import each comp on a 120-frame item of `m4_tests` (record frames 0, 150, …, as listed in `out/fusion/shots/resolve-plan.json`), render `P_<name>_` over the 120 frames and `S_<name>_f<NNN>_` (one frame each); then `python3 tools/fusion/m4-measure.py <png dir>`.

## Resolve Integration + Sync From Fusion (M5)

A built shot goes onto the edit, and an editor's beat change moves its sound. The beat sheet stays the only timing source (Hard Rule 2): the sync tool writes a new sheet, then `mix.mjs` makes the new SFX.

```bash
python3 tools/edit/word_beats.py <edit_words.json> <template beats.json> --rec=R --frames=N \
    --map="crawl=favorite,heavy=fun,done-1=reward,coin=payment,caption=finishing" --out=<dir>/beats.r1.json
node tools/fusion/build-comp.mjs <spec.json> --beats <dir>/beats.r1.json --out out/fusion/m5 --preview fusion-m5
node tools/fusion/place-shot.mjs <report.json> --rec R [--track 2] --dir <dir>          # → placement.json + SFX r1
# Resolve: place carrier + SFX, import_comp, capture (edit-to-broll "Fusion Shots")
# editor changes a beat control → export_comp to <dir>/readback/x.comp, then:
node tools/fusion/sync-from-fusion.mjs <dir>/placement.json --comp <dir>/readback/x.comp --item-start S   # → beats.r2, SFX r2, sync-r2.json
# Resolve: apply sync-r2.json "a2" (delete the old SFX item, append the new one), read back V2/A2
```

| File | Does |
| --- | --- |
| `tools/edit/word_beats.py` | The per-shot sheet from the CUT's word timings, in SHOT time (comp frame / fps, frame-snapped). A mapped cue lands on its word (`word`, `word#2`, `+0.1`, `-3f`). An unmapped cue keeps its design gap to the nearest earlier mapped cue (a rhythm group moves with its anchor); cues before the first anchor keep the design time. Each cue records its source (`src`) |
| `tools/fusion/place-shot.mjs` | Report + sheet → mix (`mix.mjs`, stems) → `sync-check` → the −15 dB edit copy → `placement.json` (carrier and SFX rows for `append_to_timeline`, the record frame of every cue). Refuses a shot longer than the carrier |
| `tools/fusion/sync-from-fusion.mjs` | Exported comp (or `get_input` values) → inverts the report's beat table → `beats.r<N+1>.json` → mix + sync-check + edit copy → `sync-r<N+1>.json` (the A2 swap, every cue's record frame, conflicts, and `align`) |
| `tools/fusion/shot-sound.mjs` | The shared mix step |
| The M5 example shot | A full 16.3 s shot (390 frames): grid, 4 quadrant pops, 4 bars + ticks, a coin drop, a caption word rise — 287 tools, 23 lives, 8 ports, lint clean, offline worst 0.076 px |

**How the inversion works.** Every beat control is `default + Σ delta · shift(cue)` (the report's beat table). A control with one cue ("At", a life "In" / "Out") gives that cue's shift. A CHANGED control with two cues (a ramp "Dur") then gives the cue that is still free (the end cue). A cue frame is its BUILD frame + its shift, and a move is the difference from the CURRENT sheet: a second run after a sync finds nothing, and a control set back moves the sound back. When only some controls of a cue moved ("Thumb Tick Draw At" but not "ThumbDone In"), the sound follows the move and the tool prints a `partial` note; `align` lists the other controls with their values for the same beat (optional, set them on the group). A cue that drives no control (the montage shot's `heavy`) never moves here.

**Measured (M5):**

| Check | Result |
| --- | --- |
| Word anchors (the montage shot, 13 cues: 5 on words, 3 follow `done-1`, 5 design) | every word-timed cue within 0.06 s of the hand-made design sheet (`crawl` 3.086 vs 3.10, `coin` 8.508 vs 8.50) |
| Placement on `Example Timeline - Fusion M5` | the old shot MP4 (V2) + its SFX (A2) deleted; carrier 0..390 and `S11_Full.r1.sfx-15dB.wav` at rec 11768; import_comp. Captures at comp f140 / f212 / f300 / f389 = the HyperFrames preview (tick, coin landed, caption, hold) |
| Read back an API edit | `set_input` on the group 146 → 150: `get_input` on `Ctl` and on the group both 150; the exported comp holds `ThumbTickDrawAt = Input { Value = 150 }` |
| Read back a UI edit (the user, Fusion page Inspector, 146 → 160) | `Ctl` 160, group 160, `ThumbDoneIn` still 146; the exported comp holds 160 |
| `sync-from-fusion` | `done-2` f146 → f160 by `ThumbTickDrawAt`, `partial` note, `align` = `ThumbBarFillDur` 72 → 86, `ThumbDoneIn` 146 → 160. New mix 13 pass / 0 fail |
| A2 swap (delete + append in one versioning run) | new SFX item 11768..12158; V2 identical before and after; A2 27 items before and after; only the one item changed |
| Timeline render of the shot's range (A1 voice items disabled for the render, then enabled again and read back) | `sync-check` with `beats.r2`: 13 pass / 0 fail, every cue +2 ms. With `beats.r1` on the same render: `done-2` fails (−439 ms: no sound at the old frame). The picture strip: the thumbnail tick is empty 2 frames before f160 and draws from f160 |
| Head trim in the UI after the import (24 frames) | `GetLeftOffset` 24, comp `RenderRange { 24, 239 }`: the item's first frame shows comp frame 24 (comp frame 0 stays source frame 0) |
| Comp imported onto an item placed with `start_frame` 24 | `GetLeftOffset` 24, but `RenderRange { 0, 119 }`, `GlobalRange { −24, 1775 }`: the item's first frame shows comp frame 0 |

So the left offset alone does not say where comp frame 0 is. **The comp frame on the item's first frame is the comp's `RenderRange` start**; `sync-from-fusion` reads it from the exported comp, and comp frame 0 = item start − that value. A trim or a slide of the carrier re-cuts the SFX item (same file, no re-mix).

**Playback:** not measurable through the API. `timeline_item_fusion set_cache` returns false on a Fusion Clip carrier (`get_cache_enabled` −1). A 4K H.264 render of the shot's range on the timeline (camera on V1 + S11_Full on V2) took about 70 s for 390 frames (about 180 ms per frame, the encode included): far from real time without a render cache.

## Character Layers + Editor Handoff (M6)

A mascot or character stays a baked movie (decision 2026-10-16). M6 puts it INSIDE a shot comp with a time-offset beat control, and makes the shot relink on the editor's machine.

```bash
# 1. the layer: a HyperFrames clip with the character ALONE on a transparent frame, authored at 24000/1001 (layer time:
#    frame 0 = the layer's first frame; beats.json "layer": { "frames": 168, "baseline": [214, 640], "u": 20 })
node tools/fusion/render-layer.mjs hyperframes/clips/character-layer-s11 --out out/fusion/layers/S11_Full.layer.mov --frames 390
# 2. the shot spec: one element, anchored to a cue of the shot sheet (here: layer frame 0 = coin − 24 frames)
#    { "layer": "../../../hyperframes/clips/character-layer-s11", "name": "Layer", "file": "../../../out/fusion/layers/S11_Full.layer.mov", "at": "@coin-24f", "source": "item" }
node tools/fusion/build-comp.mjs tools/fusion/shots/s11-layer.json --beats out/edit/<p>/fusion/s11b/beats.r1.json --out out/fusion/m6 --preview fusion-m6
# 3. place: the layer's sound cues go INTO the shot sheet ("Layer.pop", "Layer.cheer", "Layer.bye"), one mix for all
node tools/fusion/place-shot.mjs out/fusion/m6/S11_Layer.report.json --rec 11768 --dir out/edit/<p>/fusion/s11b
# Resolve: import the layer movie + the SFX, append the MOVIE (video.media) on V2 instead of the Fusion Clip carrier, import_comp
# 4. after an edit of "Layer At" on the Fusion page: export_comp, then sync-from-fusion as in M5 (all layer cues move together)
# 5. handoff: python3 tools/edit/handoff.py <Package> <placement.json | sync-rN.json>  (layer movie → Media/Fusion Layers/)
```

**What toFusion builds** (`kit/src/fusion/layer.ts`, `BK.fusion.movieLayer()`; the spec element `{ layer }`):

```
MediaIn1   (top level)  the timeline item's own media = the layer movie          source "item" (default, one per comp)
<Id>Ld     (top level)  Loader, absolute path                                    source "loader" (a second layer; does not relink)
<Id>Ts     TimeStretcher  SourceTime = clamp(time − Ctl.<Id>At, 0, frames − 1)    layer frame k on comp frame At + k
<Id>Xf     Transform      Center = "<Name> Position", Size = "<Name> Scale", Pivot = the layer's baseline point
merge      over the stack where the element sits; Blend = 1 while At ≤ time ≤ At + frames − 1, else 0
```

Published: **"<Name> At"** (frames, a hub control on `Ctl`), **"<Name> Position"**, **"<Name> Scale"**. The element draws nothing in SVG, so the HyperFrames preview and the offline JS reference do not show the character (the builder says so); `build-comp` checks SourceTime and Blend in Lua against `layerFrameAt()` at the samples and the layer's edge frames.

**The beat table.** The layer's `at` reference ANCHORS it: a rebuild with a new sheet moves the layer with that cue. But "Layer At" does not move the anchor cue (`coin`); its row keeps `anchor` + `anchorControls` and has no controls. Each layer SOUND cue gets its own row, `"<Layer>.<cue>"` on comp frame At + its layer frame, driven by "<Id>At" with delta 1. `sync-from-fusion` treats a layer control as rigid: every cue of the layer gets the same shift.

**Measured (M6):**

| Check | Result |
| --- | --- |
| Loader inside a group (`F.loader` clip fields) | the clip does not open (`Clip_Length` 1, no FormatID); the render fails |
| Loader inside a group (Resolve's own clip fields: `Length`, `Multiframe`) | the clip opens (length 168), but the render still fails at frame 0 |
| Loader at the top level, the chain inside the group (a link across the group edge) | opens; renders |
| `GlobalStart` / `GlobalEnd` in the Clips block as the offset | ignored: Resolve resets the Loader's Global In/Out to the carrier's range (0..1799) and keeps the clip's END: a 168-frame clip with an old 120-frame range read with Trim In 48 (comp frame 0 showed source frame 48) |
| TimeStretcher SourceTime = `time − Ctl.LayerAt` (frame-counter movie, Layer At 10, 200 rendered frames) | **200 / 200 frames exact**; hidden outside 10..177 |
| TimeSpeed `Delay` = `Ctl.LayerAt` | Delay reads 10 at every frame (works as a value, not tested further: TimeStretcher is simpler to clamp) |
| Alpha: the HyperFrames movie has STRAIGHT alpha | Resolve premultiplies on read: soft edges matched a straight composite (mean 0.35–0.45 / 255); Loader `PostMultiply = 1` changed nothing |
| Colour: HyperFrames writes an UNTAGGED movie with the BT.601 matrix | Resolve reads untagged UHD as Rec.709: the layer's body colour was 13/255 too dark in green. `render-layer.mjs` re-encodes 601 → 709 and tags it: max 2 / 255 against the Chrome colours |
| MediaIn (a Loader with `CustomData.MediaProps`) written at the top level of a CARRIER comp | Resolve binds it to the ITEM's own media ("Fusion Clip 2", 1800 frames), not to the `MEDIA_ID` in the file. A wrong `MEDIA_PATH` / `Filename` did not matter |
| The layer movie AS the timeline item, its MediaIn + TimeStretcher (168 frames) | **168 / 168 frames exact**, mean error 0.03 / 255; `MEDIA_ID` not needed in the file |
| The layer shot (S11_Layer) on `Example Timeline - Fusion M6` (V2 rec 11768: `S11_Full.layer.mov` + the comp; A2: the new SFX) | captures at comp f214: the character cheers left of the grid as the coin lands; clean edges. 293 tools, lint clean, offline 0.074 px, layers 48 / 48 frames |
| UI edit (the user, Fusion page): "Layer At" 180 → 168 | `Ctl` and group read 168; the exported comp holds `LayerAt = Input { Value = 168 }`; sync moves `Layer.pop` f182 → f170, `Layer.cheer` f208 → f196, `Layer.bye` f338 → f326 and nothing else (`coin` stays f204). Mix 16 / 16 |
| A2 swap | V2 identical; A2 27 items before and after; only the SFX item changed |
| Timeline render of the shot's range (A1 voice items disabled, then enabled and read back) | `sync-check` with `beats.r2`: **16 pass / 0 fail**, every cue Δ 2 ms, the layer cues r 0.98–1.00. With `beats.r1`: `Layer.bye` fails (−168 ms) and the other two only pass on weak fallbacks (r 0.56 / 0.00). The picture at f199: the character already cheers, the coin is still falling |
| Edit-page Inspector (the user) for a normal video item with a comp (the layer movie) | **no** Fusion controls on the Edit page. Edit on the Fusion page (as for the Fusion Clip carrier) |
| Handoff: `.drp` exported → `Edit-Fusion-M6.zip` (139 MB) → unzipped to another folder → imported as `_m6_handoff_test` → the two media files hidden (as on another machine) | before relink: both clips "Offline", the WHOLE shot showed "Media Offline" (the movie is the item). `safe_relink` per subfolder: both "Online"; the shot rendered with the character from the package copy; the comp kept "Layer At" 168; project lint: 0 errors, 0 warnings |

**Handoff decision.** A layer that rides the timeline item relinks with the Media Pool, like footage; the comp travels inside the `.drp`. No path map, no script on the editor's side. Limits: one item layer per shot (a second layer is a Loader with an absolute path, warned); if the movie is offline the whole shot is offline; relink each `Media/` subfolder (the API relink does not search subfolders; Resolve's "Relink Selected Clips" dialog does).

Proof: probe comps in `out/fusion/m6/probe/` (timeline `_m6_probes` in the edit project: frame counter `probe-counter.mov` through each tool, rendered to PNG and measured per frame); the shot as in the commands above; readback `out/edit/<p>/fusion/s11b/readback/ui-layer-at.comp`; package `out/handoff/Edit-Fusion-M6.zip`.

**Cost.** Padding: 222 transparent ProRes 4444 frames add 27 MB (the montage shot: 186 MB for 390 frames). A project load of the edit-project copy took 20 min (the first time) and 3.5 min (back to the edit).

## The Skill + Dry-Run Proof (M7)

`.claude/skills/fusion-broll/SKILL.md` is the loop in order: spec → per-shot sheet → build → preview → (character layer) → `place-shot` → Resolve (duplicate timeline, carrier or layer item, `import_comp`, capture) → sync after an editor's change → A2 swap → timeline-render proof → handoff. Every Resolve step has a copy-paste `execute` block. Port options (anchors, which options are beats) are in `docs/RECIPES.md` "Fusion Ports".

**Proof (dry run, 2026-10-18):** a fresh subagent read only the skill and built the shot S17 "Publishing Is Not Shipping" for the edit (rec 16631, 767 frames): spec (10 ports: 4 chips, 2 leaders, stamp, panel, 2 check rows with a cross and a strike; 15 lives) → 13 cues on words → `out/fusion/m7/S17_Ship.comp` (216 tools, lint clean, offline worst 0.109 px, no warnings) → preview `hyperframes/clips/fusion-m7/` → `out/edit/<p>/fusion/s17/placement.json` (sync 12 pass / 0 fail). Its gap report changed the skill: only beats animate (port looks and panel rows are fixed: use separate elements), no scale above a port, `shot_windows.md` offsets are from the marker, contractions do not match, delete old snapshots. Not placed in Resolve (the user: dry run).

## Decisions (2026-10-16)

| Topic | Decision |
| --- | --- |
| Editability | Published controls per element (text, colours, position, In/Out frames) |
| Character layer | Baked ProRes 4444 alpha layer with Transform and time-offset controls. M6: the layer movie is the timeline item (its MediaIn), so it relinks with the Media Pool |
| Install | Workspace only. Nothing goes into Resolve's Templates folder. Macros live inside each shot's `.comp` |
| Deliverable | Fusion only. No MP4 renders for graphic b-roll. QA uses timeline frame captures |

## The Placement Recipe (Proven)

1. **Make one LONG carrier on a scratch timeline** (never on the edit timeline):
   `media_pool create_timeline("_fusion_carriers_long", if_exists=reuse)` → 15 × (`timeline_markers set_current_timecode("01:00:00:00")` + `timeline insert_fusion_composition`) → `timeline create_fusion_clip([all 15 item ids])`. The new Media Pool item ("Fusion Clip N", 1800 frames = 75 s at 23.976) is the carrier. In the original edit it was "Fusion Clip 2" (id `148c0518-4afe-42de-abe5-a846a9bcf92f` — an id like this is per project; find yours with `folder get_clips`).
   - **The carrier must be at least as long as the shot** (M5). A carrier made from ONE composition is 120 frames. An item of it can be 390 frames long, but the comp's `GlobalRange` stays 0..119 and every frame after 119 shows comp frame 119. `fusion_comp set_frame_range` does not change it. `place-shot.mjs` refuses a shot longer than `--carrier-frames` (default 1800).
2. **Switch back** to the edit timeline: `timeline set_current(name=...)`.
3. **Place** the carrier: `media_pool append_to_timeline(clip_infos=[{clip_id, start_frame: 0, end_frame: N, record_frame, track_index: 2, media_type: 1}])`.
   - `record_frame` is relative to the timeline start. Do not pass `record_frame_mode="absolute"` with an absolute frame: it adds the start again (86400 + 86448 = 172848).
   - `end_frame` is exclusive.
   - The track must exist. A missing track gives "missing timeline item id at index 0".
4. **Import** the generated comp onto that timeline item: `timeline_item_fusion import_comp(track_type, track_index, item_index, path)`. The import **replaces** the item's comp.
5. **Prove** it with `timeline_frame capture` (never readback).

**Where the editor edits** (M5): on the **Edit page the Inspector's Fusion tab is not available** for a Fusion Clip carrier. Edit the controls on the **Fusion page**: select the clip, open the Fusion page, click the shot's group node, and change the control in the Inspector. The change is read back on `Ctl` and on the group.

One carrier serves every shot. **Each timeline instance keeps its own comp** (measured: a second instance of the same carrier did not show the first instance's comp). A carrier instance with no imported comp fails to render, so always import.

## The `.comp` File Contract (Proven)

Keep reference exports of the proven cases under `docs/fusion/` as you make them: a published-control macro + expressions (`monochip-reference.comp`), an alpha `.mov` in a Loader (`loader-alpha-reference.comp`), Resolve's own MediaIn export (`mediain-reference.comp`, M6), and a minimum valid comp (`solid-reference.comp`).

1. **MediaOut must connect to a real tool, never to a group output.** `Input = Input { SourceOp = "MonoChip", Source = "MainOutput1" }` is accepted, but the render job fails. Wire MediaOut to the group's inner output tool (`SourceOp = "Fade", Source = "Output"`). Resolve's own export does the same.
2. `MediaOut1 = MediaOut { ... }` and Resolve's exported `MediaOut1 = Saver { ... }` both work. The `Prefs` block and `GlobalOut` are not needed.
3. **Image tools need a full frame.** Set `UseFrameFormatSettings = 1` on Background, Text+ and sRender. A Merge takes its size from its Background input, so a transparent full-frame `Background` is the base for the final fade merge.
4. **Comp time 0 = the first frame of the timeline item.** Beat frames are clip-relative.
5. **Published controls:** `GroupOperator.Inputs = ordered() { Key = InstanceInput { SourceOp, Source, Name, Default, ControlGroup } }`. A colour is 3 InstanceInputs (R, G, B) with the same `ControlGroup`. Custom numbers (In/Out frames) are `UserControls` on a hub tool (`Ctl`), published through the group.
6. **Name collision:** a tool must not have the same name as a published input on its group. A tool called `Label` under a published `Label` input made `Label.X` resolve to nil in expressions. Name the Text+ tool `Txt`.
7. **An unknown font name fails the whole render job** ("The Fusion composition … could not be processed"). It does not fall back. Proven names: `Font = "JetBrains Mono"` with `Style = "Regular"`, `"Medium"` or `"SemiBold"`, and `Font = "Inter"` with `"Regular"`, `"Medium"`, `"SemiBold"` or `"Bold"` (SemiBold/Bold proven in M1; `lintComp` refuses any other pair). `"Inter 28pt"` (the family name inside our static Inter files) fails. Always write the font in the `.comp` file. (In M0, one render failed right after `JetBrains Mono` was set through the API on a comp built node by node. The cause is not known. The same font set in the file renders every time.)

8. **Transform `Center` is a translation, not the pivot** (M1). `Center = 0.5, 0.5` leaves the image where it is; `Pivot` is only the origin of Size and Angle. Setting both to the anchor moved a panel by (anchor − frame centre).
9. **Text+ baseline anchoring** (M1): `VerticalTopCenterBottom = -1` + `CenterOnBaseOfFirstLine = 1` puts `Center` on the baseline, like SVG `y`. `HorizontalLeftCenterRight` −1 / 0 / 1 = SVG `text-anchor` start / middle / end. All three measured on markers.
10. **Shape strokes** (M1): `CapStyle` 0 butt, 1 round, 2 square. `WriteLength` 0..1 draws that fraction of the outline (the kit's `pathLength` draw-on). An open polyline is `Polyline { Closed = false, Points = { { Linear = true, X, Y }, … } }` with `Solid = 0`.
11. **Background gradient stop colours are premultiplied** (M1). A straight colour with alpha 0 at the edge ADDED that colour to the whole frame. Write `[0] = { r·a, g·a, b·a, a }`, `[1] = { 0, 0, 0, 0 }`. A radial gradient + a Transform with `Aspect = ry / rx` (pivot at the centre) matched the kit's `glowPool` exactly, including flat ellipses. (An EllipseMask with SoftEdge was tried first: it has a solid middle and reads far too bright on flat glows.)
12. **Multi-colour text = one Text+ per run.** Each run starts where the previous one ends. Mono widths are exact (0.6 em). Inter widths come from `interMetrics.ts` (M4: the advances of the HyperFrames font files, so runs land where Chrome puts them); `recipes/util.ts sansWidth` was too rough (it hid a "." under the previous word).
13. **User controls need an allowed range** (M3). Without `INP_MinAllowed` / `INP_MaxAllowed` Fusion clamps a user control to ±1e6: a counter "To" of 1,284,000 read back as 1,000,000. `tools.ts` writes ±1e12 on every user control; `lintComp` refuses a default outside it.
14. **`--` in a Lua expression is a comment** (M3). `x-${n}` with a negative `n` wrote `x--121.2`: the rest of the expression was lost. Ports write negative literals in parentheses; `lintComp` refuses `--` outside strings.
15. **A Loader must be at the top level of the comp** (M6). Inside a group it does not open its clip (or opens it and the render fails). Put the Loader / MediaIn at the top level and link the chain inside the group to it: a link across the group edge works. `lintComp` refuses a Loader in a group and a Loader without a `Clips` block.
16. **A top-level MediaIn is the item's own media** (M6). Resolve binds it to the timeline item's clip on import, whatever `MEDIA_ID` / `MEDIA_PATH` the file says. Reference: Resolve's own MediaIn export (a `Loader` with `CustomData.MediaProps`). Only one can work per comp (`lintComp`).
17. **Time offsets: a TimeStretcher, not the Clips block** (M6). Resolve resets a Loader's Global In/Out to the comp range; `SourceTime` as a Lua expression on a hub control is frame-exact.
18. **Movie colours** (M6): Resolve reads an untagged UHD movie as Rec.709. Tag layer movies `bt709` (and encode them with that matrix): `render-layer.mjs` does it.

## Units (Measured At 3840×2160)

| Thing | Unit | Design px (1920 grid) → Fusion |
| --- | --- | --- |
| Shape `Width`, `Height`, `BorderWidth`, `Translate.X/Y` (sRectangle etc.) | fraction of **image width**, both axes, origin at centre | `px / 1920` |
| Shape `CornerRadius` | 0..1 of the short side (1 = full pill) | `rx / (h/2)` |
| `sPolygon` polyline points (`X`, `Y`) | the same as shape `Translate`: fraction of image width, origin at centre, y up (M1) | `((x − 960) / 1920, −(y − 540) / 1920)` |
| Text+ `Size` | fraction of **image height**, times a **per-font, per-style** factor (M1, recalibrated against Chrome in M4) | `fontPx / 1080 / k`; k = 1.0772 JetBrains Mono; Inter 1.2549 Regular, 1.2507 Medium, 1.2460 SemiBold (Bold: SemiBold's, not measured) |
| Text+ `CharacterSpacing` | adds (value − 1) × 1.786 × the Text+ size in px to each advance (M1: ±0.1 → ±31% width at 88 px) | `1 + lsPx / (1.786 × Size × 1080)` |
| Text+ / Transform `Center` | 0..1, origin bottom-left, y up | `(x / 1920, 1 − y / 1080)` |
| Background radial gradient `Start` / `End` | the same as `Center`; the radius is circular in pixels (M1) | `End = Center(cx + r, cy)` |
| Transform `UseSizeAndAspect = 0` → `XSize`, `YSize` | independent x / y scale about `Pivot` (M2) | `XSize = scale · sx`, `YSize = scale · sy` |
| `Blur` `XBlurSize` | Gaussian sigma = 1.145 × XBlurSize design px (M2, 10 → 11.5 px, 20 → 22.8 px; 3840-wide frame only) | `XBlurSize = cssBlurPx / 1.145` |
| `RectangleMask` `Width` / `Height` | Width = fraction of image **width**, Height = fraction of image **height** (M2: 200/1920 drew 112 px) | `Width = px / 1920`, `Height = px / 1080` |
| `EllipseMask` `Width` / `Height` | both fractions of image **width** (M2: 300/1920 drew a 300 px circle) | `px / 1920` |
| `BrightnessContrast` `Gain` | multiplies the stored values, like CSS `brightness()` (M2: accent × 1.6 = 251, 125, 255) | `Gain = bright` |
| Merge `Blend` | exact (M2: 0.5 on white = 128) | `Blend = opacity` |

## Expressions (Proven)

- **Simple expressions** reference sibling tools and work for numbers: `sR.Width`, `sStroke.Red`, `pow`, `min`, `max`, `sin`, `time`.
  Enter (house-out approximation) + idle + exit, all from the hub's In/Out frames:
  `Size = 0.9 + 0.1 * (1 - pow(1 - min(max((time - Ctl.InFrame) / 12, 0), 1), 4)) + 0.006 * sin(time / 23.976 * 3.14159)`
  `Blend = (1 - pow(1 - min(max((time - Ctl.InFrame) / 12, 0), 1), 4)) * (1 - min(max((time - Ctl.OutFrame) / 8, 0), 1))`
- **Lua expressions** (`: return ...`) can read a Text+ string with **`Txt.StyledText.Value`**. That gives auto-sizing: a mono chip's pill width follows its label length.
  `Width = : return (string.len(string.gsub(Txt.StyledText.Value, '[\128-\191]', '')) * 28.8 + 117.6) / 1920`
  `string.len` counts **bytes**. The `gsub` drops UTF-8 continuation bytes, so "·" counts as 1 character, not 2. Inside a `.comp` file, write the backslash twice: `'[\\128-\\191]'`.
  These do NOT work: `string.len(Txt.StyledText)`, `Txt.StyledText[time]`, `comp:FindTool(...)` (method calls return nil).
- **Multi-statement Lua expressions work** (M2): `: local function HO(x) … for i = 1, 6 do … end … end local t = time/23.976 … return …` (about 1.5 k characters is fine). `math.floor`, `math.sin`, `math.abs`, `math.max`, `^` work. `Ctl.InFrame` in Lua is a plain number. A Lua expression can return `Point(x, y)` (Transform Center, mask Center) and `Text(string.format(…))` (Text+ StyledText — useful for numeric probes on screen).
- **`fusion_comp get_input(tool, input, time)` evaluates expressions at any frame.** Use it for numbers; prove the picture with a render.
- **Render frames to files for pixel measurement:** `render prepare_render_job(target_dir, require_temp_target: false, format: "png" or "tif", codec: "RGB8", settings: { MarkIn, MarkOut })` → `start` → poll `get_job_status`. The target folder must exist. About 20–90 ms per 4K frame.
- Not needed, not tested: reading a number at another time (`Ctl.Curve[t]`). Exact Lua made a lookup spline unnecessary.
- Retiming test: published `InFrame` 12 → 40 moved the entrance. Frame 30 rendered empty, frame 46 mid-entrance, frame 60 settled. A label change widened the pill. No render step.

## Fusion Tools That Map To The Kit

| Kit (SVG) | Fusion |
| --- | --- |
| `rect` (fill, stroke, rx) | `sRectangle` (`Solid`, `BorderWidth`, `CornerRadius`, `Red/Green/Blue`, `Opacity`) — stroke = a second sRectangle with `Solid = 0` |
| `circle` / `ellipse` | `sEllipse` |
| `path` / `line` / `polyline` / `polygon` | `sPolygon` with straight points (curves and arcs flattened, ~8 px per segment) |
| radial-gradient glow | Background `Type = Gradient`, `GradientType = Radial` → Transform `Aspect` |
| group of shapes | `sMerge` (`Input1..N`) → `sRender` (one image) |
| `text` / `tspan` | `TextPlus` (`StyledText`, `Font`, `Style`, `Size`, `Red1/Green1/Blue1`, `Center`) |
| group transform / opacity | `Transform` (`Center`, `Size`, `Angle`) + final `Merge.Blend` over a transparent Background |
| `BK.life()` look (M2) | per life: `Cut` (mask clip) → `Mo` Transform → `Blur` → `Br` gain → `Fade` Merge — see "Motion" |
| baked layer (a character movie) | the item's own `MediaIn1` (top level) → `TimeStretcher` → `Transform` → merge (M6, "Character Layers"); a second layer: a TOP-LEVEL `Loader` with a `Clips` block |

## Resolve MCP Traps Found In M0

1. **Never use `set_track_enable` on a real project.** `enabled=false` works, but `enabled=true` reports success and the track stays off (every parameter form was tried). Use item-level `timeline_item set_clip_enabled` (round-trips correctly).
2. **`insert_fusion_composition` goes to the playhead on the auto-selected track** and ripple-inserts. Over an existing item it split the item and inserted a 1-frame comp. Locking V1 does not redirect it to V2 (nothing is inserted). Only use it on the scratch carrier timeline.
3. **Generators cannot be duplicated** (`duplicate_clips`: "no MediaPoolItem"). Fusion clips can.
4. **A `.comp` file cannot be imported into the Media Pool** (`safe_import_media` imports 0).
5. Captures move the playhead. Set the playhead again right before any playhead-based call.
6. A Loader whose clip is set through `set_input("Clip", path)` gets a zero-length clip and fails the render. Write the Loader's `Clips` block in the file instead.
7. **`render start` with no job ids renders the WHOLE queue** (M3), including old jobs on other timelines, and Resolve then makes the last job's timeline current. Jobs prepared after that rendered the wrong timeline (`m2_tests` instead of `m3_tests`). Always pass `job_ids`, check that each id is not null, and check `list_jobs` → `TimelineName` before `start`.
8. **`prepare_render_job` returns `job_id: null`** when the target folder does not exist, and while a render is running. It does not raise.
9. **A published group input is set with `fusion_comp set_input(tool_name = <group name>, input_name = <published id>)`** and reaches the inner tool (M3, read back on the inner Text+ and `Ctl`).
10. **`export_comp` can return `success: false`** on its first call after an import, and the file can appear a moment after `success: true` (M5). Retry once, and wait for the file before you read it. In the exported comp a control equal to its default has no `Input { Value }` line (use `UserControls.<id>.INP_Default`), and after the comp was opened on the Fusion page the whole `UserControls` block is on ONE line.
11. **Each destructive MCP call archives the timeline** (`<name>_archived_vNN`). M5 added 11 archive timelines to the edit project. Wrap a batch in `timeline_versioning begin_run` / `end_run` to make one archive per batch.
12. **`timeline duplicate` makes the duplicate the current timeline.** Check `get_current` before the next mutation.
13. **Render targets:** `prepare_render_job` refused a folder in the workspace ("does not exist"; the path has a space) and accepted the session temp folder. The `wav` + `lpcm` format pair is refused: render `mov` + `H264` with `AudioCodec: "lpcm"`.
14. **A timeline audio render with the voice on does not prove SFX sync**: the matched filter failed 6 of 13 cues under the voice. Disable the voice items in the range (`timeline_item set_clip_enabled`, it round-trips; never `set_track_enable`), render, enable them again and read back.
15. **A successful `timeline_frame capture` returns the image to the agent, not data** (M6: `execute` gets `null`). For pixel measurements render PNGs with `prepare_render_job`.
16. **`media_pool relink` / `safe_relink` does not search subfolders** (M6): relink each folder that holds the files. A clip's "Online Status" can read stale right after a relink; read it again.
17. **`export_comp` fails silently when the target folder does not exist** (M6). Create it first.
18. **`media_pool` has no `create folder` action under `folder`**: use `media_pool add_subfolder {parent_path, name}`.

## Open Items

- **Fine layout parity:** M1 checked 5 cases by eye against rsvg references (all matched; text widths on markers). M3 compares Fusion frames against HyperFrames frames (SSIM). Not yet measured: whether `BorderWidth` is centred on the edge like an SVG stroke, and `JoinStyle` values (assumed 0 miter, 1 round, 2 bevel).
- **Dashes:** done in M3 for the generic translator (one polyline per dash). Not done for live draw-on ports (route / leader dashes draw solid, warned).
- **Inter in Text+ vs Chrome:** done in M4 (per-style size factor, advances from the HyperFrames font files). Inter Bold has no Chrome reference yet (no Inter Bold in `hyperframes/assets/fonts`).
- **Captures in a shared Resolve:** during M1 someone switched the project in the UI and the next imports failed with `NO_CURRENT_TIMELINE`. Check `project_manager get_current` before a batch of imports.
- **Editor handoff:** done in M6 for one layer per shot (the layer movie is the item; relinks with the Media Pool). Not built: a second layer in one shot relinks only through its absolute Loader path (no path map was tried).
- **Sound sync:** done in M5 (`sync-from-fusion.mjs`). Not built: span references (`"@a..@b"`) are skipped by the inversion; a cue that drives no control never moves; sync runs on request, not on every edit.
- **Motion cost:** measured in M4 ("Shot Builder", cost table). `SetDomain` per life is opt-in (`--domain`). Not built: a domain per port image (the meter's 30 live cells are the biggest cost). Playback in the Resolve viewer is not measured (no API; `set_cache` fails on a Fusion Clip carrier). **Measured by the user (M7, 2026-10-18), the layer shot on `Example Timeline - Fusion M6`, Edit page, Timeline Proxy Resolution Half: render cache off 17.6 fps (not real time); Render Cache User + "Render Cache Fusion Output" On: the cache filled in 1–2 min and the shot played at 24 fps (real time).** Deliver Fusion shots with the instruction to turn the render cache on. The layer shot's timeline render (camera + shot, 4K H.264, 390 frames) took 92 s (about 240 ms per frame, the encode included).
- **Edit-page Inspector:** the published controls are not reachable on the Edit page for a Fusion Clip carrier (M5) nor for a normal video item with a comp (M6). Not tested: a plain Fusion Composition item (not made into a Fusion Clip). Editors use the Fusion page.
- **Character layer limits (M6):** a baked layer moves as one block: "Layer At" shifts all of the layer's acting and sounds; the layer's inner beats (the cheer) do not follow a single shot cue that the editor moves (a rebuild with the new sheet does, through the anchor). The layer is not drawn in the HyperFrames preview. A layer cue that lands outside the comp is warned and cut.
- **Slides:** a UI slide of the carrier was not tested; the comp is item-relative, so `sync-from-fusion --item-start` covers it.
- **Life durations are baked:** `enterDur` / `exitDur` (and spans used there) are numbers in the expressions, not controls. Only In / Out retime a life. The builder warns when a cue reference drives no control.
- **Motion limits:** an `iris` entrance with a clip exit (`wipe-*`, `mask-down`) drops the exit clip (warned). Clip boxes are the subtree's bbox + 4 px (`CLIP_PAD`), so strokes are not cut; CSS clips the element box, which can differ by those pixels. `skewX` is not in any life look and is not translated. The blur unit was measured on a 3840-wide frame only; check it on an HD timeline before use there. Kit clips set `transform-origin` per element (centre, `50% 0%`, fixed px): pass the same `origin` to `life()`.

## Milestones

| | Milestone | Status |
| --- | --- | --- |
| M0 | Feasibility spike | **Done** |
| M1 | `toFusion` emitter (`kit/src/fusion/`) | **Done** |
| M2 | Motion translation (easings, `life()`) → expressions on beat controls | **Done** |
| M3 | Port the top ~10 recipes + SSIM check against HyperFrames frames | **Done** (13 ports) |
| M4 | Shot builder `tools/fusion/build-comp.mjs <spec.json>` | **Done** (3 shots, retime, text calibration) |
| M5 | Resolve integration in `edit-to-broll` + `sync-from-fusion` | **Done** (a full shot on a duplicate of the edit timeline, UI edit → SFX moved, timeline render 13/13) |
| M6 | Character alpha layers + handoff | **Done** (the layer shot on a duplicate of the edit timeline, UI "Layer At" edit → layer SFX moved, timeline render 16/16, `.drp` handoff relinked with no offline media; playback fps: waiting for the user) |
| M7 | `fusion-broll` skill + docs routing | **Done** (skill + routing; dry-run proof: a fresh subagent with only the skill built the S17 shot — spec, word sheet, build, preview, SFX + placement — lint clean, offline ok, sync 12/0; playback: 17.6 fps cache off, 24 fps with the Fusion render cache, half proxy) |
