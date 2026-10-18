# Remotion Or HyperFrames

Both renderers draw from the same kit (`kit/`), so the look and the motion are the same in each. Pick the renderer that fits the job.

| Use Remotion when | Use HyperFrames when |
| --- | --- |
| You change or extend one of the existing comps | You start a new, self-contained clip (no React needed) |
| You need React structure: many components, shared data, props | The clip is one scene or a short sequence that reads well as one HTML file |
| You need `@remotion/motion-blur`, `<Video>` with complex trims, or Studio props | You want GSAP, CSS animations, Lottie or Three.js adapters |
| You want 4K output at `--scale=1` (comps author at 1920 and scale ×2) | You want to scrub and adjust in HyperFrames Studio (`npm run preview`) |
| The clip has VO timing modules | You want `check` to audit layout, contrast and motion for you |

## Measured Example (M3 Max)

| Clip | Renderer | Length | Render time |
| --- | --- | --- | --- |
| Kit showcase | Remotion, 1920×1080 (`--scale=0.5`) | ~15 s | ~9 s |
| Kit showcase | Remotion, 3840×2160 | ~15 s | ~28 s |
| Card-routing clip | HyperFrames, 1920×1080, `--quality looks` | ~14 s | ~11 s |

## The Same In Both

- Time is in seconds. Remotion: `useT()`. HyperFrames: the `t` passed to `render(t)`.
- Author at the 1920×1080 design grid. Remotion: wrap in `<DesignStage>`. HyperFrames: the root is 1920×1080.
- Draw kit VNodes. Remotion: `<Svg nodes={[…]} />`. HyperFrames: `HFK.svg("#layer", […])`.
- Move DOM elements with kit looks. Remotion: `<Look look={BK.life(…)}>`. HyperFrames: `HFK.look(el, BK.life(…))`.
- Sound: one beat sheet, mixed by `sound/scripts/mix.mjs` for both.

## One Command For Either

```bash
node tools/broll.mjs remotion <CompositionId> <path/to/beats.json>
node tools/broll.mjs hf hyperframes/clips/<name>
```

## Porting

- Remotion → HyperFrames: see `.claude/skills/hyperframes-vendor/remotion-to-hyperframes/`. For kit-based comps it is mostly mechanical: JSX → DOM + `HFK.look`, `useT()` → `render(t)`.
- HyperFrames → Remotion: move `render(t)` logic into a component that calls `useT()`, and turn each `HFK.look(el, L)` into `<Look look={L}>`.
