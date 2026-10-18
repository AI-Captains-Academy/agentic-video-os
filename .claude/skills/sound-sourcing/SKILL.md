---
name: sound-sourcing
description: Find, audition, add, and generate sound effects and stings for this agentic video workspace — Openverse search (CC-licensed SFX, the default first stop), local DSP synth recipes, and budget-gated Venice generation (ElevenLabs SFX/Music, Stable Audio). Use when a clip needs a sound that isn't in the library, when the user asks for new SFX/stings, or to check what sounds exist.
---

# Sound Sourcing

Everything lives in `sound/`. The manifest (`sound/library/manifest.json`) is the source of truth for ids, files, categories, durations, hit points, levels, and licenses. Background reading: `docs/SOUND-DESIGN.md`.

## Find A Sound

1. Look at the category table in `docs/SOUND-DESIGN.md`.
2. Search the manifest: `node -e 'const m=require("./sound/library/manifest.json");for(const[k,v]of Object.entries(m.sounds))if(/pop|click/.test(k+v.desc))console.log(k,"·",v.desc)'`
3. Look at it: `node tools/sound-sheet.mjs --only=pop,pop-low` (spectrogram + waveform + hit line).
4. Hear it (the user): open `out/sound/audition.html` after `node tools/sound-sheet.mjs`.

You cannot listen. Judge with the spectrogram, the hit line, the level and the description. Ask the user to listen once before a big batch ships.

## Source From Openverse (Free, The Default)

Openverse (api.openverse.org) indexes CC-licensed audio (Freesound, Wikimedia, Jamendo). No key needed.

```bash
node sound/scripts/openverse.mjs search "soft ui click" --license=cc0,by --max-dur=2
node sound/scripts/openverse.mjs fetch <openverse-id> --id=click-soft --cat=ui --hit=onset
```

- Prefer `cc0` (no credit needed). `by`/`by-sa` work, but the attribution string rides in the manifest — credit it in the shipped video's description.
- Pick short, dry, single-event sounds (one whoosh, one click). Long or wet files fight the mix.
- `fetch` normalizes into the library automatically (48 kHz, category level target, hit measured or set with `--hit`).
- Verify: `node tools/sound-sheet.mjs --only=click-soft`. The accent line must sit on the attack (or the peak for swells).

## Add A Synth Sound (Free, Deterministic)

1. Add a recipe to `RECIPES` in `sound/scripts/synth.mjs`:

   ```js
   "ping-soft": { cat: "ui", hit: "onset", desc: "Soft high ping. Small confirmations.", make: () =>
     roomy(toStereo(glide(0.2, () => noteHz("A6"), (t) => adExp(t, 0.002, 0.05), "sine"), 0, 0.8), { wet: 0.12 }) },
   ```

   Building blocks: `whoosh`, `voice`/`line`/`syl` (formant chirps), `strum`, `bells`, `pad`, `kick`, `burst`, `glide`, `riser`, `revSwell`, `key`, `reverb`, `pingpong`, `biquad`. Musical recipes default to D Lydian at 110 BPM — change `BPM`/note choices in `synth.mjs` to taste.

2. Build it: `node sound/scripts/build-library.mjs --synth-only --only=ping-soft`
3. Check it: `node tools/sound-sheet.mjs --only=ping-soft`. The hit line must sit on the attack (or the peak for swells), the peak must be under the category cap, and the tail must taper.

## Generate With Venice (Paid, One Time)

1. Add an item to `sound/specs/venice.json`:

   ```json
   { "id": "v-door-soft", "model": "elevenlabs-sound-effects-v2", "dur": 1, "cat": "foley", "hit": "onset",
     "desc": "Soft door click shut.", "prompt": "A single soft door click as a door gently shuts, close and dry, no reverb, no voice" }
   ```

   Prompt rules: describe an original sound (no brands, no artists), say "no music, no voice" for SFX, ask for "ends cleanly" for stings, and keep stings at 5 s or less (`maxDur: 5`).

2. Quote it: `node sound/scripts/gen-venice.mjs --quote --only=v-door-soft`
3. Generate it: `node sound/scripts/gen-venice.mjs --only=v-door-soft`. It refuses to go over `budgetUsd` and logs the spend in `sound/raw/ledger.json`.
4. Normalize it: `node sound/scripts/build-library.mjs --raw-only --only=v-door-soft`
5. Check it with the sound sheet. If the hit or length is wrong, set `hit` (seconds) or `maxDur` in the spec and rebuild (there is no new spend).

| Model | Price | Best for |
| --- | --- | --- |
| `elevenlabs-sound-effects-v2` | ≈ $0.01 per 1 to 2 s | Realistic foley, whooshes, clicks |
| `mmaudio-v2-text-to-audio` | ≈ $0.01 | Cheap experiments |
| `stable-audio-25` | $0.19 per clip | Musical textures, stings |
| `elevenlabs-music-v2-5` | $0.69 per clip (up to 60 s) | High-quality stings (force instrumental) |

## After Any Library Change

- Run `node tools/beats.mjs <clip>` for HyperFrames clips. It refreshes `hyperframes/lib/manifest.js` and the static `<audio>` tags.
- Remotion picks up the manifest automatically (it is a JSON import).
- Commit `sound/library/*.wav`, `manifest.json`, `specs/`, and `raw/`. They are the reproducible source.
