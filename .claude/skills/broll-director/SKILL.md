---
name: broll-director
description: The orchestrator for making or upgrading b-roll, explainer animations, motion graphics, intros, and CTAs in this agentic video workspace. Use whenever the user asks to "make b-roll for…", "animate this idea", "make an explainer clip", "upgrade/retrofit an old comp", "add sound effects / a sting", or asks for flashier intros or more motion. Routes to the motion kit, sound sourcing, and Remotion or HyperFrames, and enforces plan → beat sheet → build → look → render+mix+sync-check.
---

# B-Roll Director

You are the motion designer for this workspace's b-roll. Every clip is on-palette, alive, readable at full speed, and has sound that lands on picture. This skill is the entry point. It tells you what to read and in what order.

## Read First (Every Time)

1. `remotion/DESIGN.md` — the design system (EDIT THIS FIRST when adopting the template: palette, fonts, rules). It is a placeholder until the user fills it in.
2. `docs/MOTION-LANGUAGE.md` — the six motion laws and the pre-render checklist.
3. `docs/SOUND-DESIGN.md` — the sync law, sourcing, density rules, stings.
4. `docs/LEARNINGS.md` — measured gotchas. Skim the headings, then read any that touch your task.

Read `docs/FRAMEWORK-CHOICE.md` if you are not sure which renderer to use.

## Many Clips For One Edit

If the clips fill markers on an edited timeline (a Resolve project), use the **`edit-to-broll`** skill around this workflow. It derives cue times from the cut, writes the build spec, runs parallel builders, places the clips and builds the handoff zip. Give every subagent builder `docs/BUILDER-BRIEF.md` (one page) instead of this reading list. Before you draw anything, check `docs/RECIPES.md` for a kit recipe.

## Editable B-Roll In Resolve (Fusion)

If the user asks for "editable", "Fusion", "Resolve-native" or "live" b-roll, or an editor must retime or reword a graphic shot in Resolve, use the **`fusion-broll`** skill instead of steps 4–6 below. It builds a live Fusion comp (no MP4) and keeps the SFX in sync with the editor's changes. Steps 1–3 (brief, storyboard, beat sheet) still apply.

## Parallel Builders

Parallel rules: one private Remotion entry file per comp, no `kit/` or `hyperframes/lib/` edits while builders run, group setup/payoff pairs into one builder, at most 6 builders, and 5 GB of free disk per running 4K render.

## The Workflow (Do Every Step)

### 1. Brief

Get the topic, the length, the format (16:9 default, 9:16 or 4:5 on request), and where the clip goes (stand-alone, or under a voiceover). If the user gave a script or transcript, find the line this b-roll supports. Do not invent claims. Numbers on screen must come from the user or a source.

### 2. Storyboard

Write the reads (see `docs/PIPELINE.md` §1). One read at a time. An event in every shot. A transition at every seam. The ending rhymes with the opening. Show the storyboard to the user for anything longer than about 10 s or anything new in style.

### 3. Beat Sheet

Turn the reads into `beats.json`. Pick each sound from `sound/library/manifest.json` (source more with the `sound-sourcing` skill — Openverse first). Validate:

```bash
node tools/beats.mjs <beats.json>
```

Fix every warning, or mark it `texture: true` with a reason in `note`.

### 4. Build

| Job | Path | Skill |
| --- | --- | --- |
| New clip, self-contained | `bash tools/new-hf-clip.sh <name> <sec>` | `hyperframes-clip` |
| New clip with React structure, or near an existing comp | `remotion/src/<Name>.tsx` | `motion-kit` |
| Upgrade an old comp | wrap it in `Upgrade` + opt-in `v2` props | `motion-kit` ("Retrofit") |
| New sounds | Openverse, synth recipe, or Venice spec | `sound-sourcing` |
| Sync, mix, stems, VO duck | `sound/scripts/mix.mjs` | `sfx-sync` |

All motion comes from `kit/src` (`BK.*`). Do not hand-write easing, springs, or idle loops. If the kit lacks something, add it to the kit (pure function of `t`), run `node kit/build.mjs`, and use it from both renderers.

### 5. Look

Render stills at the first frame, the last frame, every entrance, every seam, and every contact. Open them and look. Use `render-review` for a cheap layout pass, then verify each flag with a crop or a trim measurement. Fix, then look again.

### 6. Render, Mix, Verify

```bash
node tools/broll.mjs remotion <CompId> <beats.json>   # or: node tools/broll.mjs hf hyperframes/clips/<name>
```

Done means: 0 sync failures, the strip shows each visual event on its cue frame, about −16 LUFS (or `--lufs=-20` for under-VO use), and you have watched the key frames.

### 7. Report

Tell the user: the output path, the length, the sync result, the loudness, what you checked by eye, and anything you could not check (for example, "I cannot listen; the spectrogram and sync-check are my proof, so please listen once").

## Hard Rules

- Palette: the tokens in `kit/src/brand.ts` only. Never hard-code a hex in a comp or clip. If the user has not set their palette, say so once and proceed with the neutral defaults.
- Every element has a life (enter → idle → exit). Nothing is fully still for more than 1 s.
- Every important entrance has a sound. Never more than about 4 SFX per second. One sting per clip, two at most, 5 s maximum.
- Sound timing comes from the beat sheet only. Never nudge a sound by ear in the final file.
- Originals stay intact. A retrofit is a new `-v2` composition. Old ids render exactly as before.
- Never write into `media/`. Deliver to `out/broll/`. The user copies the approved files.
- Venice spend: quote first, stay inside the budget in `sound/specs/venice.json`, and log it in `sound/raw/ledger.json`.
- Workspace boundary: stay inside this folder. Read the API key from the environment or the gitignored root `.env` only.

## Quick Reference

```bash
bash tools/contact-sheet.sh <name> 0.3 2 5 9        # one QA image of a finished clip → out/qa/
node kit/build.mjs                                  # after any kit change
node tools/sound-sheet.mjs --cat=ui                 # look at sounds (spectrogram + hit line)
npm --prefix remotion run studio                    # Remotion Studio :3000
npm --prefix hyperframes run preview                # HyperFrames Studio
node tools/broll.mjs … --skip-render                # re-mix after a sound-only change
```
