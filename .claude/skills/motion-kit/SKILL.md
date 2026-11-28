---
name: motion-kit
description: API reference and recipes for the shared motion kit (kit/src, window.BK) used by both Remotion and HyperFrames in this agentic video workspace — entrances, subtle idle motion, camera, transitions, typing, counters, ambient backgrounds, and the Upgrade wrapper for retrofitting old comps. Use when writing or editing any animation code here, when a comp "feels static", or when asked for better intros or sleeker movement.
---

# Motion Kit

`kit/src/` holds every motion rule as a pure function of time (seconds). Remotion imports it directly. HyperFrames loads the bundle `hyperframes/lib/bk.js` (`window.BK`). After any change to `kit/src`, run `node kit/build.mjs`.

## The Core Pattern

```ts
// a DOM element's whole life
const L = BK.life(t, { at: B("title-in"), enter: "rise", idle: "float", until: B("out"), exit: "sink", seed: 3 });
// Remotion:    <Look look={L} style={{ position: "absolute", left: 120, top: 200 }}>Title</Look>
// HyperFrames: HFK.look("#title", L);
```

Combine looks with `BK.merge(a, b, …)`: opacity multiplies, x/y add, scale multiplies, rotation adds, blur adds.

## API

| Area | Functions |
| --- | --- |
| Easing | `houseOut` (default), `houseInOut`, `expoOut`, `quartOut`, `backOutS(s)`, `elasticOut`, `bezier(x1,y1,x2,y2)` |
| Time | `seg(t,a,b)`, `tween(t,a,b,from,to,ease)`, `kf(t, keys, ease)`, `spring(t,t0)`, `ring(t,[…])`, `settle`, `onTwos`, `beatClock(bpm)` |
| Noise | `hash`, `noise1`, `fbm` (organic drift, deterministic) |
| Entrances | `enter(kind, t, t0, {dur, dist})`, `enterAt(kind, p)` — kinds: fade, rise, drop, pop, snap, blur, slide-left, slide-right, mask-up, mask-down, wipe-right, wipe-left, scale-x, scale-y, iris, unfold |
| Idles | `idle(kind, t, seed, strength)` — card, float, breathe, drift, sway, hover |
| Exits | `exit(kind, t, t1)` — fade, sink, lift, shrink, blur, wipe-right, wipe-left, mask-down |
| Life | `life(t, opts)`, `alive(t, opts)` |
| Stagger | `staggerAt(i, n, t0, step, from)`, `splitLooks(text, t, t0, {by, step, kind})` |
| Text | `typed(text, t, t0, cps)`, `typedEnd`, `typedKeyTimes`, `decode(text, t, t0)`, `countTo(t, t0, dur, from, to)` |
| Camera | `camera(t, {dur, push ≤ 0.03})`, `punch(t, t0)`, `flash(t, t0)`, `impact(t, t0)` (shake, use rarely) |
| SVG | `h`, `g`, `toSVG`, `svgRoot`, shapes: `rrPts`, `ellPts`, `starPts`, `smoothClosed`, `smoothOpen`, `bendPath`, `bendPt`, `rrBoil`, `boil` |
| Ambient | `houseBg(t)`, `glowField`, `gridField`, `dustField`, `vignette`, `scanSweep` |
| Seams | `caretWipe`, `blockWipe`, `irisTo`, `glowPush`, `scanReveal`, `slidePush`, `dip`, `dissolve` → `{ out, in, overlay, cut }` |
| Cues | `beats(sheet)`, `typingOf(sheet, id)`, `expandCues`, `resolveCues`, `quantize`, `crowded` |
| Colour | `C` (palette tokens), `mixCol(a, b, k)`, `rgba(hex, a)`, `FONT`, `VTYPE` (video type scale) |
| Drawings | `kit/src/recipes/` — chips, stamps, cards, paper, graveyard, gates/paths, counters, accents, props, Project Bar extras, caption rise. Full list: `docs/RECIPES.md` |

## Remotion Adapters (`remotion/src/kit/react.tsx`)

`useT()`, `<DesignStage camera background>`, `<HouseBg t>`, `<Look look>`, `<Svg nodes>`, `<SplitText>`, `<Typed>`, `<SfxTrack sheet manifest>` (preview audio only).

## HyperFrames Glue (`hyperframes/lib/hf-kit.js`)

`window.__timelines["main"] = HFK.scene({ id, duration, render(t) {…}, build(tl) {…} })`, plus `HFK.svg(el, nodes)`, `HFK.look(el, look)`, `HFK.text(el, s)`, `HFK.splitWords(el)`. See the `hyperframes-clip` skill.

## Recipes

**Scene with a seam:**

```ts
// Vary seams across a clip (never the same twice in a row): plan with BK.seamPlan(n), store the kind on the cue.
const kind = "blockWipe"; // from the beat sheet cue: "seam": "blockWipe"
const seam = BK.seamAt(kind, BK.seg(t, 4.6, 4.6 + BK.SEAM_DUR[kind]), { colors: { accent2: "#7CF2C8" } });
// outgoing scene wrapper gets seam.out, incoming gets seam.in, draw seam.overlay on top
```

**A counter that lands:** `Math.round(BK.countTo(t, B("count"), 1.2, 0, 128))`, plus `BK.punch(t, B("count-done"))` and the `counter-roll` and `confirm` sounds.

**A panel that never freezes:** `BK.life(t, { at, enter: "unfold", idle: "card", seed })`.

**A list:** `items.map((x, i) => BK.life(t, { at: BK.staggerAt(i, n, t0, 0.08), enter: "slide-right", idle: "float", seed: i }))`.

## Drawing Recipes

`kit/src/recipes/` holds the reusable drawings extracted from a past batch: mono chips, stamps, check rows, window/terminal/prototype/feed cards, the note card and pin, paper sheets with handwriting, the pen, manuscripts, shelves, tombstones and the gem, gates, lanes, scan beams, leaders, odometers, meters, tile grids, rings, bursts, and the Project Bar extras (bites, cliff, reversed fill, lock brackets). They are pure functions that return VNodes, on `BK.*` in both renderers.

- Read `docs/RECIPES.md` (names, params, one-line call each).
- The visual catalog images are not shipped with the template; regenerate the catalog from your palette with the recipe sheet tooling (`docs/RECIPES.md` "The Catalog").
- **Rule: check the catalog before you draw anything new. Add new reusable drawings to `kit/src/recipes/`** (and a row in `docs/RECIPES.md` and a cell in the catalog clip). Do not copy drawing code from an old clip.

```ts
// Remotion
<Svg nodes={[BK.placeLook(960, 540, BK.life(t, { at: B("rule"), enter: "pop", idle: "float", seed: 4 }), BK.monoChip({ x: 0, y: 0, label: "rule 2" }))]} />
// HyperFrames
HFK.svg("#fx", [BK.stamp({ x: 960, y: 540, text: "risk", ...BK.stampLook(t, B("risk")) })]);
```

**Fusion ports:** 13 recipes also exist as live Fusion ports (labels resize, beats are controls on the Resolve timeline). The list is in `docs/RECIPES.md` "Fusion Ports". To put a shot on the Resolve timeline as a live comp, use the `fusion-broll` skill.

Captions in HyperFrames: `BK.riseWordsHTML(words)` once, then `BK.riseWordsApply(el, t, t0)` in `render(t)` (the twin of the Remotion `RiseWords`).

## Retrofit An Old Comp

Do not rewrite a working comp. Wrap it:

```tsx
<Upgrade sheet={SHEET} intro="caret" outro="dip" focus="55% 45%" camera={{ push: 0.022 }} ambient="over">
  <OldComp v2 />
</Upgrade>
```

- `intro`: caret | iris | glow | rise | none. `outro`: dip | caret | none.
- `ambient="behind"` only works where the old comp is see-through. Use `"over"` (screen-blended dust) for opaque comps.
- Fix real bugs inside the old comp behind an opt-in `v2` prop, so the original id still renders exactly as before. Comment what the bug was and how you measured it.
- Write the beat sheet from the comp's exact frames: keep a `make-beats.mjs` pattern (a `s(frame)` helper converts frames to seconds).

## Rules

- Pure functions of `t` only. No `Math.random`, no `Date.now`, no state between frames.
- Seeds on every idle, so neighbours never move in sync.
- Camera push 3 % or less. Check the last frame for edge clipping.
- Never hard-code hex values in new code. Use `BK.C` (the tokens in `kit/src/brand.ts`).
