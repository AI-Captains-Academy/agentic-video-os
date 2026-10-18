---
name: hyperframes-clip
description: Build HyperFrames clips (HTML + GSAP, rendered to MP4) in this agentic video workspace — the clip template, the shared kit glue (lib/bk.js + lib/hf-kit.js), static audio cue tags, check/snapshot/render commands, and the measured gotchas. Use when making a new self-contained b-roll clip, a motion graphic, or anything the user asks to do "in HyperFrames".
---

# HyperFrames — The House Way

HyperFrames renders HTML to video. This workspace pins `hyperframes@0.8.150` and drives every clip with the shared kit, so HyperFrames clips match the Remotion comps. The upstream skills are vendored in `.claude/skills/hyperframes-vendor/` (read `VENDOR.md` there). This skill overrides them where they disagree.

## Start A Clip

```bash
bash tools/new-hf-clip.sh my-clip 12       # → hyperframes/clips/my-clip/{index.html, beats.json, beats.js} + lib/ assets/ links
```

Edit `beats.json` first (see the `sfx-sync` skill), then `index.html`.

## The Clip Contract

```html
<script src="lib/gsap.min.js"></script>
<script src="lib/bk.js"></script>        <!-- the kit (generated: node kit/build.mjs) -->
<script src="lib/hf-kit.js"></script>    <!-- HFK glue -->
<script src="beats.js"></script>         <!-- window.BEATS (generated: node tools/beats.mjs) -->
<script src="lib/manifest.js"></script>  <!-- window.SFX_MANIFEST -->
…
<div id="root" data-composition-id="main" data-start="0" data-duration="12" data-width="1920" data-height="1080">
  <!-- hf-cues:begin --><!-- hf-cues:end -->      <!-- beats.mjs writes static <audio> tags here -->
  <svg id="bg" class="layer" viewBox="0 0 1920 1080"></svg>
  <div id="stage" class="layer"> … DOM … </div>
</div>
<script>
  const B = BK.beats(BEATS);
  window.__timelines["main"] = HFK.scene({      // keep this literal: lint looks for it
    id: "main", duration: BEATS.duration,
    render(t) {                                  // pure function of t (seconds)
      HFK.svg("#bg", BK.houseBg(t));
      HFK.look("#stage", BK.camera(t, { dur: BEATS.duration }));
      HFK.look("#title", BK.life(t, { at: B("title-in"), enter: "rise", idle: "float" }));
    },
  });
</script>
```

- `@font-face` blocks for the two brand fonts must be inside the clip (lint rule). The template has them (Inter + JetBrains Mono by default — swap with your own).
- `data-duration` on the root sets the length. Keep it equal to `beats.json` `duration`.
- Use the `.layer` class for full-frame SVG or DOM layers at 1920×1080.
- `render(t)` sets styles on existing elements. Create DOM once, before `HFK.scene`, never inside `render`.
- Use `build(tl)` only for native GSAP tweens on elements that `render` does not touch.

## Commands (Run From `hyperframes/`)

| Step | Command |
| --- | --- |
| Validate cues + write audio tags | `node ../tools/beats.mjs clips/<name>` |
| Audit (lint, runtime, layout, motion, contrast) | `npm run check -- clips/<name>` |
| Frames to look at | `npm run snapshot -- clips/<name> --at 1,2.5,4 --no-end` |
| Studio (scrub and edit live) | `npm run preview` → open the printed `#project/<name>` URL |
| Full pipeline | `node ../tools/broll.mjs hf clips/<name>` (from the workspace root) |

`check` must show 0 lint errors. Treat `layout` "info" findings as leads. Confirm each one with a snapshot.

## Gotchas (Measured, See `docs/LEARNINGS.md`)

1. `<audio>` created by `lib/hf-kit.js` (an external script) is NOT mixed by `render`. The static tags from `beats.mjs` are. Never hand-edit between the `hf-cues` markers.
2. Overlapping `<audio>` on one `data-track-index` is a lint warning. `beats.mjs` packs lanes (tracks 10+).
3. No CSS `transform` on an element that GSAP also tweens. With the kit, `HFK.look` owns `transform`, so do not set it in CSS for those elements. Put static offsets on a wrapper.
4. Do not tween `.clip` visibility. The kit never uses `.clip`. Keep it that way.
5. Always set `HYPERFRAMES_NO_TELEMETRY=1` (the npm scripts do).
6. The audio in `render` output is a preview mix. The deliverable mix comes from `sound/scripts/mix.mjs` (via `broll.mjs`).
7. **4K for an edit:** author at 1920×1080 and pass `--resolution=4k` to `broll.mjs` (`node ../tools/broll.mjs hf clips/<name> --resolution=4k`). To match a 23.976 timeline, also pass `--fps=24000/1001`.
8. **Disk:** a 4K render needs about 5 GB of temp frames unless frames stream. `broll.mjs` sets `HF_CAPTURE_PARALLEL_STREAM=true` and refuses below 8 GB free.
9. **Shared drawing for a setup/payoff pair** (two clips that must match): first look for a kit recipe (`docs/RECIPES.md`). If none fits, put it in ONE new file in `hyperframes/lib/` and load it with a `<script>` tag in both clips. When it is general, move it into `kit/src/recipes/`.
10. A frame can show 0 % opacity for one frame at a fade start (open at ~35 % and fade up over 0.15 s instead). Keep the first element visible by 0.2 s.
