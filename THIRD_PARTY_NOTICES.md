# Third-Party Notices

Agentic Video OS is MIT-licensed (see `LICENSE`). The parts below come from others and keep their own licenses.

## Bundled In This Repository

| Part | Where | License | Source |
| --- | --- | --- | --- |
| Inter font | `remotion/public/fonts/`, `hyperframes/assets/fonts/`, `.claude/skills/video-callouts/remotion/public/fonts/`, `.claude/skills/hyperframes-vendor/hyperframes-creative/frame-presets/code-editorial/fonts/` | SIL Open Font License 1.1, in `OFL-inter.txt` beside the files | `github.com/rsms/inter` |
| JetBrains Mono font | The same four folders | SIL Open Font License 1.1, in `OFL-jetbrains-mono.txt` beside the files | `github.com/JetBrains/JetBrainsMono` |
| EB Garamond font | `.claude/skills/hyperframes-vendor/hyperframes-creative/frame-presets/code-editorial/fonts/` | SIL Open Font License 1.1, in `OFL-eb-garamond.txt` beside the files | `github.com/octaviopardo/EBGaramond12` |
| HyperFrames skills | `.claude/skills/hyperframes-vendor/` | Apache License 2.0, in `LICENSE` in that folder | `github.com/heygen-com/hyperframes`, commit `8b27935` (see `VENDOR.md` there) |
| "Swipe Whoosh" sound | `sound/library/whoosh-swipe.wav`, `sound/raw/whoosh-swipe.mp3` | CC0 1.0 (public domain) | qubodup, `freesound.org/people/qubodup/sounds/60007` |

The 56 synth sounds that `npm run setup` adds to `sound/library/` are made by this repository's own code, under its MIT license.

## Installed Or Downloaded, Not Bundled

| Part | License |
| --- | --- |
| Remotion (`remotion`, `@remotion/*`) | Remotion License, not an open-source license. Free for individuals, for-profit companies with up to 3 employees, and non-profits. Other companies need a Remotion Company License. Terms: `remotion.dev/license`. |
| Remotion's agent skills (`remotion-dev/skills`, part of `@remotion/skills`), which `npm run setup` installs into `.claude/skills/remotion-*/` | Remotion License, as Remotion above. Gitignored; never part of this repository. |
| The `skills` installer (`skills@1.5.26`), which `npm run setup` runs to install them | MIT |
| HyperFrames CLI (`hyperframes@0.8.150`), which `npx` downloads the first time a HyperFrames script runs | Apache License 2.0 |
| Other npm packages | Each package's own license, listed in the `package-lock.json` files |

## Not Included

Mirage's Tesseract skills (`tesseract-video`, `tesseract-motion`) are not open source, so this repository does not ship them. Neither does it ship the other optional add-ons in the README's "Enhance Your Studio" section: each user installs them from their own repositories, under their own terms.

## Sounds You Fetch

Sounds fetched with `sound/scripts/openverse.mjs` carry their license and attribution in `sound/library/manifest.json`. A CC BY sound needs a credit line in the description of any video that uses it (`AGENTS.md`, rule 8).
