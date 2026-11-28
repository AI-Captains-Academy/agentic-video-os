# Agentic Video OS

A template workspace for making b-roll, explainer animations, motion graphics, and CTAs with synced sound — built for AI agents to operate. Two renderers (Remotion + HyperFrames) share one motion kit and one beat-sheet-driven sound pipeline, plus DaVinci Resolve control (MCP), live Fusion comp generation, Openverse sound sourcing, and Venice AI media generation.

**Brand-neutral by design.** It ships with a neutral starter palette and no brand rules. Set your own look in `remotion/DESIGN.md` and the token files it lists.

## Quickstart

```bash
cd remotion && npm ci && cd ..     # Remotion deps (also provide esbuild for the kit)
node kit/build.mjs                 # build the shared kit → hyperframes/lib/bk.js
node tools/broll.mjs remotion Example remotion/src/example.beats.json --scale=0.5
```

That renders the example comp, mixes its beat sheet, and proves audio sync — output in `out/broll/example/`.

## Make Something

```bash
bash tools/new-hf-clip.sh my-clip 10        # scaffold a HyperFrames clip
node sound/scripts/openverse.mjs search "whoosh"   # find CC-licensed SFX
node tools/broll.mjs hf hyperframes/clips/my-clip # render + mix + sync-check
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

- Node 22+, ffmpeg + ImageMagick, DaVinci Resolve (for the MCP + Fusion paths), Chrome (Remotion/HyperFrames rendering)
- `VENICE_API_KEY` in env or a gitignored root `.env` — only for Venice generation and vision QA
- No key needed for: both renderers, the kit, Openverse sourcing, synth sounds, mixing, sync-check

## Rules Of The House

1. Plan → beat sheet → build → look → render + mix + sync-check. No step is optional.
2. Sound timing comes from the beat sheet only.
3. Every element has a life (enter → idle → exit). Nothing is still for more than 1 s.
4. Deliver to `out/broll/`, never into `media/`.
5. Switch it up: vary transitions and sounds. No seam twice in a row, no single default seam, and variant groups for swishes and pops.

Full details in `AGENTS.md` and `docs/`.
