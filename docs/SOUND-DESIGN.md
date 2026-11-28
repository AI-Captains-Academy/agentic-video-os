# Sound Design

How b-roll sounds, and how sound stays in sync with picture.

## The Sync Law

Never time a sound by ear against a finished render. Put every event in the **beat sheet** (`*.beats.json`). The animation reads its times from the beat sheet. `sound/scripts/mix.mjs` places each sound at the same time, offset by the sound's measured **hit point**. Then `tools/sync-check.mjs` measures the result.

```
beats.json ──► animation code reads B("cue-id")
          └──► mix.mjs: start = cue.t − manifest.hit   (the impact lands on the visual frame)
                      └──► sync-check.mjs: matched filter per cue, ±40 ms tolerance
```

## The Palette (Set Your Own)

The defaults below are a starting point, not a law. Change them to fit your material — then hold to them.

| Rule | Default | Why |
| --- | --- | --- |
| One musical key + tempo for stings | D Lydian, 110 BPM (set in `synth.mjs`) | Every musical sound fits with every other one. |
| Soft transients, little energy above 9 kHz | on | Harsh highs tire the ear. |
| One shared small room reverb | on | Everything sits in one space. |
| No glitch, bitcrush, or "cyber" FX | on | Keep it tasteful, not noisy. |
| Short tails | on | b-roll cuts fast; long tails smear into the next shot. |

## The Library

`sound/library/` holds the sounds you have sourced, and `sound/library/manifest.json` lists each one with its file, category, duration, hit point, level, source, and license. The template ships nearly empty (one CC0 whoosh as a worked example) — **source sounds as you need them** (see "Making New Sounds"). To hear them all, open `out/sound/audition.html` (run `node tools/sound-sheet.mjs` first).

| Category | Level target | Use |
| --- | --- | --- |
| `ui` | −24 dB RMS, peak cap −9 | ticks, clicks, keys, blips, confirms |
| `pop` | −22 | pops for entrances, badges |
| `whoosh` | −24 | moves, slides, seam sweeps |
| `impact` | −17 | hits, lands, the one big reveal |
| `riser` | −21 | risers and swells (hit point = peak) |
| `sparkle` | −25 | glints, idea beats |
| `foley` | −24 | real-world textures (paper, doors, cloth) |
| `ambience` | −30 | room-tone beds (use `--bed` in the mix) |
| `sting` | −19 | musical stings, 5 s max |

## Stings (5 s Max)

Rules: one sting per clip, two at most (an opener and a button). Stings duck the SFX bus by 4 dB while they ring (`duck` on the cue to change it). Synth stings (`sting-open`, `sting-reveal`, `sting-button`, …) are recipes in `sound/scripts/synth.mjs`; generated or sourced stings join them via the library.

## Cue Rules

| Rule | Value |
| --- | --- |
| Minimum gap between SFX hits | 120 ms |
| Maximum density | About 4 hits per second. More reads as noise. |
| Dense runs (8 cards pop in 1 s) | Sound every other item, or one `keys-run`/`cell-fill` texture |
| Typing | Use the `typing` macro. One key per letter, from the same `typedKeyTimes()` the animation uses. |
| Swells and risers | Put the cue time on the PEAK. The hit point of a riser is its end. |
| Sounds that start before 0 | Move the cue so `t ≥ hit` (beats.mjs warns). |
| Texture cues | Mark them `texture: true`. They are exempt from density warnings and sync-check. |
| Variants | `"sfx": "key"` picks key-1 … key-6 deterministically, never the same one twice in a row. `"swish"` (swish-1 … 5) and `"pop"` (pop-1 … 5) work the same way. |
| Switch it up | Use the variant groups for every swish and pop. Do not repeat one file on every entrance. Seam sounds follow the seam kind (`BK.SEAM_SFX`). |
| Pan | Match the sound to where the event is on screen (−1 left … 1 right), subtly. |

## Mastering

`mix.mjs` sums the SFX bus and the music bus, then:

1. a gentle glue compressor (2:1 above −18 dB),
2. exact gain to the target loudness (−16 LUFS for a stand-alone clip, `--lufs=-20` when it will sit under a voiceover),
3. a look-ahead limiter at −1.5 dBFS,
4. a 0.35 s fade at the very end.

With `--vo=voice.wav`, the b-roll bus ducks under the voice (sidechain) and the voice is summed on top. With `--stems`, it also writes `stems/<name>.sfx.wav` and `stems/<name>.music.wav` for DaVinci Resolve.

## Making New Sounds

Three sources, in the order you should reach for them:

- **Openverse (free, CC-licensed):** `node sound/scripts/openverse.mjs search "whoosh" --license=cc0,by`, then `… fetch <id> --id=<library-id> --cat=<cat> --hit=peak`. It downloads to `sound/raw/`, records license + attribution in `sound/specs/openverse.json`, and normalizes into the library. CC0 needs no credit; CC-BY rides in the manifest entry — credit it in your video description.
- **Synth (free, deterministic):** add a recipe to `RECIPES` in `sound/scripts/synth.mjs`, then `node sound/scripts/build-library.mjs --synth-only --only=<id>`. Building blocks: `whoosh`, `voice`/`line`/`syl`, `strum`, `bells`, `pad`, `kick`, `burst`, `glide`, `riser`, `revSwell`, `key`, `reverb`, `pingpong`, `biquad`.
- **Venice (paid, one time):** add an item to `sound/specs/venice.json`, then `node sound/scripts/gen-venice.mjs --quote` and then without `--quote`. The script refuses to go over the budget and logs every spend in `sound/raw/ledger.json`. Then run `node sound/scripts/build-library.mjs`.

**Check every new sound:** `node tools/sound-sheet.mjs --only=<id>`. The accent line on the spectrogram must sit on the attack (one-shots) or the peak (whooshes, risers).
