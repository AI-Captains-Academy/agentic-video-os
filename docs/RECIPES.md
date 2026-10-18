# Drawing Recipes

`kit/src/recipes/` holds the drawings that a past batch of 28 clips copied from clip to clip. Each drawing is now one function. Import it. Do not copy an old clip.

**Rule:** Look at the catalog before you draw something new. If you draw something that a second clip can use, add it to `kit/src/recipes/` and to this file.

## The Catalog

Six pages. Each cell shows the recipe name, its file, and the drawing.

| Page | Contents |
| --- | --- |
| 1 | Chips, stamps, marks, rows, lists, badges, caption rise, icons |
| 2 | Windows, terminal, prototype cards, feed cards, demo app, note card, feed rows, trending list |
| 3 | Timeline strip, paper, pen, manuscript, page stack, shelf, signature, graveyard, gem |
| 4 | Paths, gates, lanes, cage, scan beam, leaders, trails, arrows, conveyor, odometer |
| 5 | Meters, tile grid, progress bar, sparkline, rings, burst, sparkle, ripple, pin, hat |
| 6 | Project Bar extras (on top of `opusBar`) |

The catalog images are not shipped with the template (they were rendered in the source project's palette). Regenerate the catalog from your palette with the recipe sheet tooling: a HyperFrames clip `hyperframes/clips/kit-recipes-catalog/` that draws one cell per recipe, one page per second, from an `R` list of rows `[name, file, boxW, boxH, () => nodes]`. Then snapshot it:

```bash
node kit/build.mjs
npm --prefix hyperframes run snapshot -- clips/kit-recipes-catalog --at 0.5,1.5,2.5,3.5,4.5,5.5 --no-end --describe false
for i in 0 1 2 3 4 5; do cp hyperframes/clips/kit-recipes-catalog/snapshots/frame-0$i-at-$i.5s.png docs/img/recipes-catalog-$((i+1)).png; done
```

To add a cell, add one row to the `R` list in that `index.html`.

## How To Use A Recipe

Every recipe is a pure function. It returns BK VNodes (an SVG tree). You calculate the numbers from `t` and the beat sheet. The recipe only draws.

**Remotion:**

```tsx
import { BK, Svg, useT } from "../kit/react";
const t = useT(), k = BK.houseOut(BK.seg(t, B("tag") - 0.12, B("tag") + 0.3));
<Svg nodes={[BK.monoChip({ x: 960, y: 540, label: "rule 2", scale: k, opacity: k })]} />
```

**HyperFrames** (`lib/bk.js` is loaded, so every recipe is on `window.BK`):

```js
const k = BK.houseOut(BK.seg(t, B("tag") - 0.12, B("tag") + 0.3));
HFK.svg("#fx", [BK.monoChip({ x: 960, y: 540, label: "rule 2", scale: k, opacity: k })]);
```

**Motion on top:** draw the recipe at (0, 0) and move it with a kit look: `BK.placeLook(x, y, BK.life(t, {...}), node)`. Or pass the look values (`scale`, `opacity`, `rot`) into the recipe options. Many recipes accept `scale`, `opacity` and `rot` directly.

## Conventions

- Coordinates are on the 1920×1080 design grid. Each row of the tables says which point `(x, y)` is (centre, top-left, base centre, nib tip…).
- A `k` parameter is a 0..1 progress value (draw-on, reveal, ring life). You ease it. The recipe does not.
- A `key` parameter names a `clipPath` or gradient. Give each copy on screen a different key.
- Glows are radial gradients made by `glowDefs(color, alpha)`. The same colour and alpha always give the same id, so many copies are safe.
- No SVG filters. Hairlines are 1–1.5 px in `C.border`. Colours come from `BK.C`. Labels are JetBrains Mono, sentence case.
- `t` (when a recipe asks for it) only drives a subtle idle (breathing, a blinking cursor, drifting fog). Pass the scene time.

## Shared Helpers (`util.ts`)

| Name | What it does | Key params |
| --- | --- | --- |
| `glowPool` | Soft glow ellipse (radial gradient) | `cx, cy, rx, ry, color, opacity` |
| `glowDefs` · `glowUrl` | The gradient defs and its `url(#…)` | `color, alpha` |
| `monoText` | One mono text node | `x, y, text, size, color, anchor, opacity` |
| `place` | Group with translate, rotate, scale, opacity | `x, y, { rot, scale, sx, sy, opacity }, ...kids` |
| `placeLook` | `place` that also adds a Look's `x`/`y` offsets (for `BK.life()` looks) | `x, y, look, ...kids` |
| `monoWidth` · `sansWidth` | Text width estimate for layout | `text, size` |
| `f2` | Round to 2 decimals | `n` |

## Chips, Stamps, Marks (`chips.ts`)

| Recipe | Draws | Key params | Call |
| --- | --- | --- | --- |
| `monoChip` | Mono pill chip with a dot, check, plus or hollow marker; optional second text run in the accent | `x, y, label, tail, size, color, dot, glow, dim, anchor, scale, opacity` | `BK.monoChip({ x, y, label: "rule 2", color: C.accent2 })` |
| `chipWidth` | Width of a chip (to lay out a row) | `label, tail, size, dot` | `BK.chipWidth({ label })` |
| `stamp` | Boxed stamp, mono or sans, accent word, glow | `x, y, text, size, sans, accentWord, color, rot, scale, opacity, glow` | `BK.stamp({ x, y, text: "risk", ...BK.stampLook(t, B("risk")) })` |
| `stampLook` | Slam-in motion: scale 1.7 → 1 + settle | `t, at, dur` | `BK.stampLook(t, at)` |
| `zeroStamp` | The boxed "0" counter stamp | stamp options | `BK.zeroStamp({ x, y, ...BK.stampLook(t, at) })` |
| `checkMark` · `crossMark` | Draw-on check / cross (two strokes) | `x, y, size, k, color, width` | `BK.checkMark(x, y, 52, k)` |
| `checkRow` | Hairline box + mark + sans label + strike-through | `x, y, label, kind, k, strike, dim, size` | `BK.checkRow({ x, y, label, kind: "cross", strike })` |
| `checklistPanel` | Framed panel: title, hairline rule, question, check rows | `x, y, w, title, question, rows[], glow, rule` | `BK.checklistPanel({ x, y, w: 800, title, rows })` |
| `questionList` | "?" rows that turn into accent checks | `x, y, items[{ text, tick, opacity, dy }], size, gap` | `BK.questionList({ x, y, items })` |
| `liveChip` | Pulsing "live" chip that becomes a "held" pause chip | `x, y, held, pulse, labels` | `BK.liveChip(x, y, held, BK.CLOCK.pulse(t, 2))` |
| `pauseBadge` | Glow, ring, two pause bars | `cx, cy, scale, opacity` | `BK.pauseBadge(cx, cy, L.scale, L.opacity)` |
| `checkBadge` | Accent disc with an ink check | `cx, cy, r, scale, opacity` | `BK.checkBadge(cx, cy)` |

## Cards And Panels (`cards.ts`)

| Recipe | Draws | Key params | Call |
| --- | --- | --- | --- |
| `windowFrame` | Window: panel, header rule, three dots, mono title; optional body clip | `x, y, w, h, head, title, glow, clipKey` | `BK.windowFrame({ x, y, w, h, title: "feed · trending", clipKey: "win" })` |
| `terminalCard` | Terminal: "$ cmd" + cursor, placeholder lines, live preview cells | `cx, cy, w, h, title, cmd, cursorOn, t` | `BK.terminalCard({ cx, cy, t, cursorOn: BK.frac(t / 1.06) < 0.5 })` |
| `demoBadge` | Big accent "demo ✓" pill with glow | `cx, cy, label, scale, opacity` | `BK.demoBadge(cx, cy, "demo ✓", s, o)` |
| `protoCard` | Prototype card: stage 0 wireframe, 1 half-baked, 2 working; blank → filled; glint sweep | `cx, cy, stage, k, label, glow, glint, scale, key` | `BK.protoCard({ cx, cy, stage: 2, k, label: "working prototype" })` |
| `miniCard` | Small abstract idea card | `cx, cy, w, h, lime` | `BK.miniCard({ cx, cy, lime })` |
| `ghostCard` | Hairline "new thing" card | `cx, cy, label, scale, opacity` | `BK.ghostCard({ cx, cy })` |
| `feedCard` | Slop card 320×150: "video" thumbnail or "app" with star icon | `x, y, kind, label, cta, sy (squash), scale` | `BK.feedCard({ x, y, kind: "app", sy })` |
| `habitApp` | Working demo app: browser bar, rows of dots that fill, progress bar | `x, y, w, h, t, fill, rows, done, url` | `BK.habitApp({ x, y, t, fill: k })` |
| `noteCard` | Pinned note. Pivot = top centre, so `rot` swings it on a pin | `cx, top, kicker, title, sub, copies, rot, scale` | `BK.noteCard({ cx, top, title: "Slop", rot })` |
| `copiesIcon` | Stack of mini cards ("copies of copies") | `x, y, w, n, step` | `BK.copiesIcon(x, y)` |
| `heart` | Heart glyph | `x, y, s, fill` | `BK.heart(x, y)` |
| `feedRows` | Scrolling rows in a clip: "post" (avatar, bars, likes) or "commit" (sha, message, age) | `x, y, w, h, kind, offset, items, clipKey` | `BK.feedRows({ x, y, w, h, kind: "commit", offset: t * 170, clipKey: "rows" })` |
| `trendPanel` | Trending list: glyph + title, scrolling repo rows, matches tint in the accent, bottom fade | `x, y, w, h, names, offset, highlight, match, key` | `BK.trendPanel({ x, y, w, h, offset: t * 52, key: "trend" })` |
| `timelineStrip` | Edit timeline: ruler, three tracks, dashed gaps, accent playhead | `x, y, w, t, done` | `BK.timelineStrip({ x, y, w: 520, t, done })` |

## Paper (`paper.ts`)

| Recipe | Draws | Key params | Call |
| --- | --- | --- | --- |
| `PAPER` | The sheet geometry (460×620, 9 ruled lines) | — | `BK.PAPER.w` |
| `handwriting` | Ink path of page `k` written to progress `p`, and the nib point | `k, p` → `{ d, tip }` | `const { tip } = BK.handwriting(k, p)` |
| `paperSheet` | Ruled sheet, margin, handwriting, landing flash | `x, y, page, p, scale, rot, opacity, flash` | `BK.paperSheet({ x, y, page: k, p })` |
| `pen` | The pen. `(x, y)` = nib tip | `x, y, rot, opacity, scale` | `BK.pen(tip[0], tip[1], 32)` |
| `manuscript` | The sheet stood upright, page edges behind, mono label band; `grey` = stopped | `x, y (centre-bottom), scale, sx, sy, rot, page, back, label, grey, glow` | `BK.manuscript({ x, y, label: "draft 1 · 200 pp", grey })` |
| `pageStack` | Stack whose thickness follows a page count | `x, y, depth (0..96), page, lime, scale` | `BK.pageStack({ x, y, depth: 96 * (n / 200) ** 0.8 })` |
| `shelf` | Shelf board that draws left → right, two brackets | `x0, x1, y, k` | `BK.shelf(380, 1540, 720, k)` |
| `spine` | Book spine on a shelf | `x, y (centre-bottom), h, w, accent, rot, opacity` | `BK.spine(x, 720, 250, 48)` |
| `signature` | "×", sign line, accent signature that draws on | `x, y, lineK, inkK, w, color` | `BK.signature(x, y, lineK, inkK)` |

## Graveyard (`graveyard.ts`)

| Recipe | Draws | Key params | Call |
| --- | --- | --- | --- |
| `tombstone` | Arch stone, inset hairline, label rows, "built ✓" chip, empty "shipped" slot | `x, y (base), w, h, lines, lean, rise, built, ship, ring, chip, slot` | `BK.tombstone({ x, y: 840, lines: ["web directory"], rise })` |
| `smallStone` | Small stone: plain, accent tag glow, glint, or dashed ghost | `x, y, w, h, lean, rise, glow, glint, ghost` | `BK.smallStone({ x, y: 600, glow })` |
| `archPath` | The arch outline as a path string | `w, h, inset` | `BK.archPath(340, 330)` |
| `groundClip` | Clip that cuts stones at the ground (they rise out of it) | `key, y` | `BK.groundClip("gc", 840)` |
| `graveGround` | Ground line that draws out from the centre, strata, earth | `y, backY, cx, draw, back, dim` | `BK.graveGround({ y: 840, backY: 600, draw })` |
| `fogBand` | Drifting fog puffs along a line; `pull` draws them to a point | `t, { y, strength, pull, cx, size }` | `BK.fogBand(t, { y: 840 })` |
| `motes` | Slow twinkling fireflies in a box | `t, { x, y, w, h, n, strength }` | `BK.motes(t)` |
| `gem` | Brilliant-cut gem, facets, glow, moving highlight, glint | `t, cx, cy, size, { k, glow, flash }` | `BK.gem(t, 960, 620, 150, { k })` |

## Flow (`flow.ts`)

| Recipe | Draws | Key params | Call |
| --- | --- | --- | --- |
| `cubicPts` · `linePts` · `joinPts` | Point lists for paths | `p0..p3, n` / `a, b, n` / `...parts` | `BK.cubicPts(a, b, c, d)` |
| `pathAt` · `pathPartial` | Point / partial path at arc-length fraction `k` | `pts, k` | `BK.pathAt(pts, k).p` |
| `route` | Path that draws on, soft under-glow, optional arrow head and tip dot | `pts, k, color, width, glow, dash, head, dot` | `BK.route({ pts, k, head: true })` |
| `arrowHead` | Filled arrow head along a direction | `x, y, dir, color, scale` | `BK.arrowHead(x, y, dir)` |
| `glowDot` | Dot with a soft halo | `x, y, r, color, opacity` | `BK.glowDot(x, y, 6)` |
| `pathComet` | Light with a comet tail running a path | `pts, k, color, r, tail` | `BK.pathComet(loop, BK.easeInOut(u))` |
| `sortGate` | Sorting gate: box, swinging flap, two ports, ring | `x, y, w, h, flip (−1..1), lit, ring` | `BK.sortGate({ x: 960, y: 232, flip, lit })` |
| `lane` | Tall zone, dashed until lit | `x, y, w, h, color, lit, glow` | `BK.lane({ x, y, w: 460, h: 588, color: C.accent2, lit })` |
| `goGate` | Go/no-go posts, bar that retracts, status light | `x, top, bot, open, go, pulse, t` | `BK.goGate({ x, top, bot, open, go })` |
| `cage` | Cage bars that slide up and out | `x, y, w, h, open, bars, key` | `BK.cage({ x, y, w: 120, h, open, key: "cage" })` |
| `scanBeam` | Bright line + trailing band across a box, x or y | `x, y, w, h, k, dir, color, band, key` | `BK.scanBeam({ x, y, w, h, k, key: "scan" })` |
| `leader` | Hairline that draws on, straight or bent, anchor dot, dash | `a, b, k, bend, color, dash, dot` | `BK.leader({ a, b, k })` |
| `arcTrail` | Dashed trail along a thrown arc | `p0, p1, peak, k, opacity, color, ease` | `BK.arcTrail(p0, p1, 110, f)` |
| `arrowLine` | Hairline arrow with an open chevron | `a, b, k, color, width, head` | `BK.arrowLine([1530, 520], [770, 520], k)` |
| `conveyorBelt` | Belt, moving dashes, turning rollers, legs | `x0, x1, y, h, travel` | `BK.conveyorBelt({ x0, x1, y, travel: V * t })` |

## Counters And Meters (`counters.ts`)

| Recipe | Draws | Key params | Call |
| --- | --- | --- | --- |
| `odometer` | Rolling digits; higher columns roll on the carry; fractional `v` rolls | `x, y (baseline), v, size, color, anchor, sans, weight, lineH, key` | `BK.odometer({ x: 1730, y, v: views, key: "views" })` |
| `segMeter` | Row of hairline cells that fill to `level` | `x, y, w, h, n, level, color, shimmer` | `BK.segMeter({ x, y, w, level })` |
| `meterPanel` | Panel + label + meter + big readout | `x, y, w, label, level, readout, readoutK, shimmer` | `BK.meterPanel({ x, y, w, label, level, readout: "$0.00" })` |
| `tileGrid` | Column-major tiles; first `lit` fill; `pops[i]` pops a tile | `x, y, cols, rows, cell, pitch, lit, pops, litStyle, empty` | `BK.tileGrid({ x, y, cols: 18, rows: 5, lit })` |
| `progressBar` | Track + accent fill | `x, y, w, p, { h, color, done }` | `BK.progressBar(x, y, w, p, { done })` |
| `sparkline` | Line that climbs, end dot, freezes muted | `x0, x1, y, h, k, frozen, label` | `BK.sparkline({ x0, x1, y, k })` |

## Accents (`fx.ts`)

| Recipe | Draws | Key params | Call |
| --- | --- | --- | --- |
| `pulseRing` · `ringK` | Expanding ring that fades; `ringK(t, t0, dur)` gives its `k` | `cx, cy, k, { r0, grow, color, width, alpha, dash }` | `BK.pulseRing(cx, cy, BK.ringK(t, B("lock"), 0.7), { grow: 80 })` |
| `pulseRect` | Expanding rounded-rect ring round a box | `x, y, w, h, k, { grow, rx, color, rot }` | `BK.pulseRect(x, y, w, h, BK.ringK(t, at))` |
| `burst` | Particles: radial confetti, or a cone with gravity (crumbs, dust) | `cx, cy, age, { n, speed, spread, dir, gravity, size, colors, life, shape }` | `BK.burst(cx, cy, t - B("hit"))` |
| `sparkle` | 4-point star with a glow | `x, y, k, r, spin` | `BK.sparkle(x, y, BK.seg(t, at, at + 1.4))` |
| `ripple` | Flat ellipse ripple on a surface | `cx, cy, k, color, width` | `BK.ripple(cx, cy, BK.seg(t, bt, bt + 0.6))` |

## Props And Icons (`props.ts`)

| Recipe | Draws | Key params | Call |
| --- | --- | --- | --- |
| `pushPin` | Accent push pin. `(x, y)` = needle tip | `x, y, rot, opacity, scale, key` | `BK.pushPin(x, y)` |
| `hardHat` | Accent hard hat. `(x, y)` = brim bottom centre | `x, y, rot, opacity, scale, key` | `BK.hardHat(x, y, rot)` |
| `icon` | Line icon: book, play, feed, cycle, bolt, chip, arrow-down, check, cross | `kind, x, y, size, color` | `BK.icon("bolt", x, y, 56)` |

## Project Bar Extras (`barExtras.ts`)

Draw these after `BK.opusBar(...)`. Give them the same `bar` object (`{ x, y, w, h?, split? }`).

| Recipe | Draws | Key params | Call |
| --- | --- | --- | --- |
| `barGeom` | X0, XS (split), X1, top, bot, height of a bar | `bar` | `const { XS, X1 } = BK.barGeom(BAR)` |
| `barBites` | Bites out of the back half, hairline redrawn | `bar, bites[{ cx, top, r, k }], key` | `BK.barBites({ bar: BAR, bites, key: "bites" })` |
| `cliffMask` + `cliffDrop` | The back half falls away as a grey cliff, with bits and a ghost slot | `bar, k, drop, settle, grey, empty, ghost, age` | `g({ mask: "url(#c-cliff)" }, BK.opusBar(...))`, `BK.cliffDrop({ bar, k })` |
| `reversedFill` | Accent fills from the ship end back to the split, bright head | `bar, k, glow, key` | `BK.reversedFill({ bar: BAR, k, key: "rf" })` |
| `heavySlab` | Thick striped accent slab over the back half, sag, pulse | `bar, k, sag, pulse, key` | `BK.heavySlab({ bar: BAR, k, sag, key: "hv" })` |
| `halfOutline` | Outline pulse round one half | `bar, half, k, color, tint` | `BK.halfOutline({ bar: BAR, half: "front", k })` |
| `emptyDash` | Dashed hairline across an empty half | `bar, half, k, lit` | `BK.emptyDash({ bar: BAR, k })` |
| `barGlint` | Soft light that runs along the bar | `bar, k, xa, xb, strength, color, key` | `BK.barGlint({ bar: BAR, k, key: "gl" })` |
| `coinStreak` | Speed streaks behind a rolling coin | `cx, cy, speed, key, dir` | `BK.coinStreak(cx, cy, speed, "st")` |
| `lockBrackets` | Four corner brackets that snap round a target | `cx, cy, r, k, t, color, arm` | `BK.lockBrackets(cx, cy - 7, BK.OPUS_COIN_R + 12, k, t)` |
| `ghostRing` | Dashed ghost slot that brightens on a pulse | `cx, cy, pulse, r, color` | `BK.ghostRing(gx, gy, pulse)` |

## Caption Rise (`text.ts`)

This is the HTML twin of the Remotion `RiseWords` component (`remotion/src/kit/react.tsx`). Same numbers: 70 ms between words, 26 px rise, the line floats, the accent glow fades in 0.3–0.9 s after the line starts.

| Recipe | What it does | Key params |
| --- | --- | --- |
| `riseWordsHTML` | HTML string: one `<span class="w">` per word, glow span on accent words | `words[], { glowColor, br: [indexes for <br>] }` |
| `riseWordsStyle` | Inline style for the caption line (Inter 600, tight tracking) | `size` |
| `riseWordsApply` | Applies the rise to the spans for time `t` (call it in `render(t)`) | `el, t, t0 or starts[], { step, dist, seed, glowK, look }` |
| `riseWordLooks` · `riseGlowK` | The pure looks behind it (use them in any renderer) | `n, t, t0, step, dist` |

```js
const cap = HFK.$("#cap");                               // positioned div, text-align: center
cap.innerHTML = BK.riseWordsHTML(["Research", { w: "first.", color: BK.C.accent2, glow: true }]);
// in render(t):
BK.riseWordsApply(cap, t, B("caption") - 0.08, { seed: 71 });
```

## Fusion Ports

13 recipes also exist as **Fusion ports** (`kit/src/fusion/ports.ts`): on the Resolve timeline their label edits resize the drawing and their beat controls retime the inner animation. Ports: `monoChip`, `checkMark`, `crossMark`, `checkRow`, `checklistPanel`, `stamp`, `meterPanel`, `progressBar`, `route`, `leader`, `arrowLine`, plus two drawings that are new with M3: `counter` (`countText`, a `countTo` value through `fmtCount`) and `typed` (`typedLine`, `typed()` text + block cursor).

- In a drawing for `toFusion`: `BK.fusion.ports.checkMark({ name: "Tick", x, y, draw: { at: 1.2, dur: 0.6 } })`.
- The same port at time t in HyperFrames or Remotion: `BK.fusion.portAt("checkMark", opts, t, fps)`.

**Port options.** Beat options (ramps: `{ at, dur | until, from, to, ease }`, or a number = `at`) are in **bold**: only these animate and become controls. Every other option is fixed for the whole shot (a look such as `glow` or `dim` cannot change on a beat: put a separate element with its own `life` on top). Every port also takes `name` (the Inspector label). Source: `kit/src/fusion/ports.ts`.

| Port | Anchor | Options |
| --- | --- | --- |
| `monoChip` | `x, y` = centre (`anchor: "start"`: left edge), vertical centre | `label`, `tail`, `size` (24), `color`, `dot` (`"none"` hides it), `glow`, `dim`, `fill`, `border` |
| `checkMark` · `crossMark` | `x, y` | `size` (40), `color`, `width`, **`draw`** |
| `checkRow` | `x` = left, `y` = centre | `label`, `kind` (`"check"` / `"cross"`), `size` (42), `dim`, `glow`, **`mark`**, **`strike`** |
| `checklistPanel` | `x, y` = top-left | `w`, `h`, `title`, `question`, `rows` (checkRow options without `x, y`), `glow`, **`rule`**. The title, the question and every row label show from the panel's first frame; only the marks, strikes and the rule animate. For rows that appear one by one, use separate `checkRow` ports, each in its own `life` |
| `stamp` | `x, y` = centre | `text`, `size` (40), `sans`, `accentWord` + `accent`, `color`, `textColor`, `rot`, `glow`, `fill`, **`hit`** (the slam) |
| `meterPanel` | `x, y` = top-left | `w`, `h`, `label`, `n` (cells), `readout`, `readoutColor`, `count` (`{ decimals, sep, prefix, suffix, ramp }`), **`level`**, **`readoutK`** |
| `progressBar` | `x, y` = left, centre | `w`, `h`, `color`, `done`, **`fill`** |
| `route` | `pts` (design px) | `color`, `width`, `glow`, `head`, `dot`, **`draw`** (a `dash` draws solid) |
| `leader` | `a`, `b` (`[x, y]`) | `bend`, `color`, `width`, `dot`, `opacity`, **`draw`** |
| `arrowLine` | `a`, `b` | `color`, `width`, `head`, **`draw`** |
| `counter` | `x, y` (baseline), `anchor` | `size`, `mono`, `weight`, `color`, `decimals`, `sep`, `prefix`, `suffix`, **`count`** |
| `typed` | `x, y` (baseline) | `text`, `cps`, `jitter`, `seed`, `size`, `mono`, `color`, `cursor`, **`type`** (or `at`) |

A port inside a scaled or rotated group is drawn baked (warned). Use translation only above a port, and `life()` for motion.

- In a shot spec (JSON): `{ "port": "checkMark", "name": "Tick", "x": 890, "y": 156, "size": 30, "draw": { "at": "@done-1", "dur": 0.35 } }`.

Beats are `{ at, dur, from, to, ease }` in seconds (or cue references in a spec). Contract, controls and limits: `docs/FUSION.md` "Recipe Ports". The whole loop (spec → build → Resolve → sync → handoff): the `fusion-broll` skill.

## Not Extracted (And Why)

- **The coin and the Project Bar.** They already live in the kit (`kit/src/opus/`, `projectBar.ts`). A mascot, if you define one, belongs in its own kit module, not in a recipe.
- **Scene choreography.** Flight poses, a graveyard collapse, page-turn timing, a card flip and dot streams from past clips are timing for one shot. They are not drawings. Read the clip you are retrofitting for the motion idea.
- **HTML layouts from past batches** (feed tabs, source cards, HTML chips, a lower third). `monoChip` and `icon` cover their look in SVG. A lower third with a real font measure is better as HTML in the clip.
- **One-off montage panels** (thumbnail picker, headline card, metadata form). Each was used once. `timelineStrip`, `progressBar` and `checkBadge` are the reusable parts.
- **Prompt box and typing.** The kit already has `typed()` and the Remotion `<Typed>` adapter. The box itself is a `windowFrame`.
- **Per-shot coin states.** They are per-shot coin motion on top of the Project Bar recipes.
