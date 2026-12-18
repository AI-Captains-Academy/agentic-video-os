# Vendored HyperFrames Skills

These skills are copied from the open-source HyperFrames repository. Do not edit them here.

| Field | Value |
| --- | --- |
| Source | `github.com/heygen-com/hyperframes`, folder `skills/` |
| Commit | `8b27935e8ce336ca7bc3873c0850b5a32dcd32cf` (2026-10-12) |
| License | Apache-2.0 (full text: `LICENSE` in this folder) |
| CLI version pinned in this workspace | `hyperframes@0.8.150` |
| Skills copied | `hyperframes`, `hyperframes-core`, `hyperframes-animation`, `hyperframes-cli`, `hyperframes-keyframes`, `hyperframes-audio`, `hyperframes-creative`, `hyperframes-registry`, `motion-graphics`, `remotion-to-hyperframes` |

## Rules For This Workspace

1. The brand wins. These skills ship their own palettes, fonts and "design.md" flows. Use them for structure and technique only. Use `DESIGN.md` and `kit/src/brand.ts` for every colour and font.
2. Read `.claude/skills/hyperframes-brand/SKILL.md` first. It holds the house template, the kit glue (`lib/hf-kit.js`) and the gotchas that were measured in this workspace.
3. Do not run `npx hyperframes skills update` into this folder. To refresh, copy the folders again from a new clone and update the commit above.
4. Do not use `media-use`, HeyGen TTS, or HeyGen catalog search. The sound library in `sound/` is the house source. Venice is the house generator.
5. Telemetry: always set `HYPERFRAMES_NO_TELEMETRY=1`. The npm scripts in `hyperframes/package.json` do this.
6. The audio rule in `hyperframes-core` ("every `<audio>` needs an id") is true, but not enough. The renderer ignores `<audio>` that an external script creates. Use `tools/beats.mjs`, which writes static `<audio>` tags. See `docs/LEARNINGS.md`.
