# Agentic Video OS

A template workspace for making b-roll, explainer animations, motion graphics, and CTAs with synced sound — built for AI agents to operate. Two renderers (Remotion + HyperFrames) share one motion kit and one beat-sheet-driven sound pipeline, plus DaVinci Resolve control (MCP), live Fusion comp generation, Openverse sound sourcing, and Venice AI media generation.

**Brand-neutral by design.** It ships with a neutral starter palette and no brand rules. Set your own look in `remotion/DESIGN.md` and the token files it lists.

## Why Use It

- **Your agent runs the pipeline.** `AGENTS.md` and the skills in `.claude/skills/` tell a coding agent how to plan a clip, build it, look at it, then render and mix it. You describe the shot.
- **Sound lands on the beat.** Every cue comes from one beat sheet, and `tools/broll.mjs` ends every render with a sync check.
- **Two renderers, one look.** Remotion and HyperFrames share the motion kit, so a recipe works in both.
- **No key to start.** Both renderers, the kit, the synth sounds, Openverse sourcing, mixing, and the sync check run without an API key.
- **Made for the edit.** Deliver MP4s, or editable Fusion comps on a DaVinci Resolve timeline.

## Quickstart

```bash
npm run doctor      # checks Node 22+, a full ffmpeg, and what still needs building; says how to fix each
npm run setup       # Remotion deps, the shared kit, and the synth sound library (56 sounds), then the doctor again
npm run example     # renders the example comp, mixes its beat sheet, proves audio sync, strips metadata
```

The output lands in `out/broll/example/`. On a clean machine `npm run setup` takes a few minutes, mostly `npm ci`. The first render downloads Remotion's headless Chrome.

Look at frames without re-bundling for each one:

```bash
npm run stills -- Example --frames=0,45,90   # PNGs in out/qa/Example/, one bundle for all of them
```

## Make Something

```bash
bash tools/new-hf-clip.sh my-clip 10        # scaffold a HyperFrames clip
node sound/scripts/openverse.mjs search "whoosh"   # find CC-licensed SFX
node tools/broll.mjs hf hyperframes/clips/my-clip # render + mix + sync-check + strip metadata
```

For editable b-roll on a DaVinci Resolve timeline (live Fusion comps, not MP4s), see `docs/FUSION.md` and the `fusion-broll` skill. For filling b-roll markers across an edited timeline, see the `edit-to-broll` skill.

## Layout

| Path | What |
| --- | --- |
| `AGENTS.md` | The agent operating manual — **start here** |
| `docs/` | Pipeline, motion language, sound design, recipes, Fusion contract, measured gotchas |
| `kit/` | Shared motion/recipe/cue kit (pure functions of time) |
| `remotion/` | Remotion project (tokens, fonts, kit adapters, example comp) |
| `hyperframes/` | HyperFrames project (clip template, lib, clips/) |
| `sound/` | Sound library + sourcing/mixing scripts |
| `tools/` | One-command pipeline, beat validation, sync proof, edit + fusion tooling |
| `.claude/skills/` | The skills (broll-director is the orchestrator) |
| `media/` | Your footage (gitignored, never written by agents) |
| `out/` | Renders and QA images (gitignored) |

## Requirements

- Node 22+.
- A full ffmpeg build, with ffprobe, on your PATH. Remotion's bundled ffmpeg is not enough: the mixer reads raw float audio (`f32le`), which it cannot write. `npm run doctor` checks this.
- Chrome for rendering: Remotion downloads its own headless Chrome on the first render. On a minimal Linux server it needs a few system libraries; Remotion's docs list them.
- Optional: ImageMagick (the sync-check strip falls back to ffmpeg), DaVinci Resolve (the MCP and Fusion paths; point `opencode.json` at your install and set `"enabled": true`).
- `VENICE_API_KEY` in env or a gitignored root `.env`, only for Venice generation and vision QA.
- No key needed for: both renderers, the kit, Openverse sourcing, synth sounds, mixing, sync-check.

Delivered `.mp4` files have their metadata stripped (titles, comments, creation times, encoder tags), because some platforms reject uploads that carry it. Pass `--keep-meta` to `tools/broll.mjs` to keep it, or strip any file yourself: `npm run strip-meta -- <file.mp4|file.png>`.

## Rules Of The House

1. Plan → beat sheet → build → look → render + mix + sync-check. No step is optional.
2. Sound timing comes from the beat sheet only.
3. Every element has a life (enter → idle → exit). Nothing is still for more than 1 s.
4. Deliver to `out/broll/`, never into `media/`.
5. Switch it up: vary transitions and sounds. No seam twice in a row, no single default seam, and variant groups for swishes and pops.

Full details in `AGENTS.md` and `docs/`.
