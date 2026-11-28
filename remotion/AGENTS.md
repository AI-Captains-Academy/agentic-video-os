YOU MAY NEVER LEAVE THIS DIRECTORY TREE (the workspace root is the parent folder).

# Remotion — Agent Guide

This is a [Remotion](https://www.remotion.dev) project for making programmable video. It ships design tokens (`src/brand.ts`), font loading (`src/load-fonts.ts`), React adapters for the shared motion kit (`src/kit/react.tsx`), the retrofit wrapper (`src/kit/Upgrade.tsx`), one worked example composition, and a helper that generates media with the Venice API.

## The one rule that matters: use the tokens

`DESIGN.md` in this folder is the design-system authority — **it ships as a placeholder; fill it in with the user's brand before making real clips.** The tokens live in `src/brand.ts` (and `../../kit/src/brand.ts` for the kit) — **import `COLORS`, `FONTS`, `TYPE_SCALE`, and the canvas constants from there; never hard-code hex values or font names.**

## Layout

| Path | Role |
| --- | --- |
| `DESIGN.md` | Design rules. Placeholder until the user fills it in. |
| `src/brand.ts` | Tokens in code — `COLORS`, `FONTS`, `TYPE_SCALE`, canvas size. |
| `src/load-fonts.ts` | Registers the fonts (`useBrandFonts()`); call it at the top of every composition. |
| `src/Example.tsx` + `src/example.beats.json` | The worked example: kit background, SplitText, Typed, counter, a slidePush seam (via `BK.seamAt`), 3 synced cues. |
| `src/Root.tsx` | Registers compositions (the Remotion entry surface). |
| `src/kit/react.tsx` | React adapters for the shared kit (`useT`, `DesignStage`, `HouseBg`, `Look`, `Svg`, `SplitText`, `Typed`, `SfxTrack`). **New comps use these — never hand-roll easing/idle/camera.** |
| `src/kit/Upgrade.tsx` | Wrap an existing comp with intro/outro, camera, breath, ambient and preview audio (the retrofit pattern). |
| `scripts/generate-assets.mjs` | Generates an image + image-to-video clip via the Venice API. Needs `VENICE_API_KEY`. |
| `public/` | Static assets: `fonts/`, `sfx/` (symlink → `../../sound/library`). Add your own media here. |

## Workflow

```bash
npm install
npm run studio       # preview/edit at http://localhost:3000
npm run render       # render the example (silent) -> out/example.mp4
```

- The example renders with the bundled assets — **no API key needed** to preview or render.
- `npm run generate` (with `VENICE_API_KEY` in env or the workspace-root `.env`) generates media with the Venice API. It is paid and slow for high-res/video; price it first (`--quote` where offered).
- Dev server: kill stray node processes first, run studio on **port 3000**.

## Adding a new composition

1. Read `DESIGN.md`.
2. Create `src/<Name>.tsx`. Call `useBrandFonts()` at the top. Import colors/fonts from `src/brand.ts`.
3. Register it in `src/Root.tsx` with a `<Composition>` (width/height from `brand.ts`).
4. **Motion + sound:** use the shared kit (`src/kit/react.tsx`), write a beat sheet, and ship with `node ../tools/broll.mjs remotion <Id> <beats.json>` (render silent → mix → sync-check). Start at `../.claude/skills/broll-director/SKILL.md`.
5. **Layout-QA the render** with the `render-review` skill (`../.claude/skills/render-review/`): a cheap vision model reviews the first + last frames for clipping/overlap/edge-bleed. Verify each flag with a cropped measurement before fixing. Push-in zooms shrink edge margins — check the last frame.
