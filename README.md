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

**With your agent:** paste this repo's link into your AI agent and say "let's set this up". It follows the First Run steps in `AGENTS.md`: a checkup, the install, and a first example clip.

Or run the three commands yourself:

```bash
npm run doctor      # checks Node 22+, a full ffmpeg, and what still needs building; says how to fix each
npm run setup       # Remotion deps, the shared kit, the synth sound library (56 sounds), and Remotion's agent skills, then the doctor again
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
| `CLAUDE.md` | One line that makes Claude Code read `AGENTS.md` |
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

## License

MIT, see `LICENSE`. The fonts, the HyperFrames skills, and one bundled sound come from others and keep their own licenses: see `THIRD_PARTY_NOTICES.md`.

Remotion, which `npm run setup` installs, is not MIT. It is free for individuals, for companies with up to 3 employees, and for non-profits. Other companies need a Remotion Company License (`remotion.dev/license`).

Setup also installs Remotion's own agent skills from `remotion-dev/skills` into `.claude/skills/remotion-*/`, under the same Remotion License. They are not part of this repo, and `.gitignore` keeps them out of git: don't share them in a copy of this studio. To refresh them, run `npm run remotion-skills`.

## Enhance Your Studio

These optional add-ons give your agent more to work with. None ships with this studio: each one is someone else's project, with its own terms, and you install it from its own page.

| Add-On | What It Adds | Terms | Needs |
| --- | --- | --- | --- |
| [Tesseract](https://github.com/mirage-hq/Tesseract), by Mirage | Edits footage into a finished video, and makes editable motion graphics, in a local engine | Mirage's own terms: free to use, but a business with US$1M or more a year in revenue needs Mirage's agreement for business use. You may not share copies. | Nothing to start |
| [MCP For Blender](https://github.com/ahujasid/mcp-for-blender) | Lets your agent build, light, and render 3D scenes in Blender | GPL-3.0 | Blender; keys only for its optional AI 3D-model makers |
| [Pocket TTS](https://github.com/kyutai-labs/pocket-tts), by Kyutai | Voiceover made on your own computer, no graphics card needed | MIT; each voice has its own license | Nothing for the built-in voices |
| [ACE-Step 1.5](https://github.com/ACE-Music/ACE-Step-1.5) | Music made on your own computer, from 10 seconds to 10 minutes | MIT | Best with a graphics card (GPU) |

To add them, open your agent in this folder and paste this. Delete the lines you don't want.

```text
Add these optional add-ons to this video studio, one at a time.
For each one: read its README and license at the link. Tell me in one line what it adds, its terms, and what it needs (keys, apps, a graphics card). Ask me before you install anything, and before you change anything outside this folder.
Install it the way its README says for the agent you are. Then add a row for it to the Start Here table in AGENTS.md, and run one short test that shows it works.
Keep the add-ons' own files out of any copy of this studio you share: each has its own terms.

https://github.com/mirage-hq/Tesseract
https://github.com/ahujasid/mcp-for-blender
https://github.com/kyutai-labs/pocket-tts
https://github.com/ACE-Music/ACE-Step-1.5
```

## Made By AI Captains

Agentic Video OS is free, from AI Captains.
Building with AI is better with a crew. Join the crew: [aicaptains.ai](https://aicaptains.ai)
