---
name: sfx-sync
description: Sync sound effects and musical stings (5 s max) to generated b-roll — beat sheets, hit-point alignment, mixing, mastering, stems, VO ducking, and measured sync proof. Use whenever the user asks to add/sync SFX, add a sting, "make the sounds hit on the beat", fix sound that feels early/late, export stems for DaVinci Resolve, or prepare b-roll to sit under a voiceover.
---

# SFX Sync

The law: one beat sheet drives both picture and sound. Sound is placed by the mixer, never by ear. Sync is measured, never assumed. Background reading: `docs/SOUND-DESIGN.md`.

## 1. Write The Beat Sheet

```json
{ "id": "my-clip", "fps": 30, "duration": 12, "bpm": 110, "cues": [
  { "id": "open",    "t": 0.45, "sting": "sting-open-soft", "gain": -5 },
  { "id": "card-in", "t": 1.20, "sfx": "pop", "pan": 0.3, "note": "card pops" },
  { "id": "type",    "t": 2.00, "sfx": "key", "gain": -7, "typing": { "text": "read the workspace", "cps": 16, "seed": 3 } },
  { "id": "reveal",  "t": 5.10, "sfx": "impact-soft" }
]}
```

- `t` is when the VISUAL event lands (the impact, the click, the full size), not when the sound starts. The mixer subtracts the sound's `hit`.
- For swells and risers, `t` is the PEAK.
- `typing` expands to one key per letter, timed by `typedKeyTimes()`. The animation reads the same cue with `BK.typingOf(sheet, "type")`, so letters and keys cannot drift.
- `"sfx": "key"` is a variant group (key-1 … key-6). It never plays the same take twice in a row.
- `texture: true`: a bed-like or dense cue (runs, sweeteners). It is exempt from density warnings and sync-check.
- Optional per cue: `gain` (dB), `pan` (−1…1), `rate` (pitch), `duck` (stings: dB to duck SFX, default 4), `note`.

Validate it. Fix or justify every warning:

```bash
node tools/beats.mjs path/to/beats.json
```

## 2. Read The Sheet In The Animation

```ts
const SHEET = beatsJson as BK.BeatSheet;   // Remotion: import beatsJson from "./x.beats.json"
const B = BK.beats(SHEET);                  // HyperFrames: const B = BK.beats(BEATS) (beats.js)
BK.life(t, { at: B("card-in") - 0.05, enter: "pop" })   // the pop's overshoot peaks on the sound
```

Entrance timing tip: a `pop` entrance reads "landed" about 0.05 to 0.1 s after it starts. A `rise` reads at about 40 % of its duration. Start the entrance a hair before the cue.

## 3. Render Silent, Mix, Verify

```bash
node tools/broll.mjs remotion <CompId> <beats.json>          # or: node tools/broll.mjs hf hyperframes/clips/<name>
node tools/broll.mjs remotion <CompId> <beats.json> --skip-render   # after a sound-only change
```

Or the parts by hand:

```bash
node sound/scripts/mix.mjs beats.json --video=silent.mp4 --out=final.mp4 --stems [--lufs=-16] [--vo=vo.wav] [--bed]
node tools/sync-check.mjs beats.json final.mp4 --strip
```

## 4. Read The Proof

- `sync/report.txt`: every cue matched (the cue's own sound cross-correlated near its time) with Δ in ms. Pass: |Δ| ≤ 40 ms. With stems present, each cue is checked on its own bus.
- `sync/strip.jpg`: three frames per cue (−2 frames, the cue frame, +2 frames). The visual event must happen on the middle frame. If the sound is right but the picture is late, fix the animation's `at`, not the cue.
- The mixer line: integrated LUFS (target −16, or −20 under VO) and true peak (−1.5 dBFS or lower).

## Loudness Targets

| Use | Flag | Why |
| --- | --- | --- |
| Stand-alone clip (social, preview) | default `--lufs=-16` | Matches common platform playback |
| Under a voiceover in the NLE | `--lufs=-20` (or deliver stems) | Leaves headroom; the editor rides it under the voice |
| With the VO file at hand | `--vo=voice.wav` | Sidechain ducks the b-roll bus under speech, sums the VO |
| Placed in a Resolve edit (A2) | automatic: `broll.mjs` writes `<name>.sfx-15dB.wav` | The edit uses the mix 15 dB down (about −31 LUFS under a −19 LUFS voice). `--edit-gain=<dB>` changes it, `0` skips it |

Mastering: the limiter runs 4× oversampled with a −2 dBFS ceiling, so the mp4 lands at about −1.5 dBTP after the AAC encode. The mixer prints both numbers ("after AAC"). Sparse clips get make-up gain automatically. **Do not** pass a hotter `--lufs` to fix a quiet clip.

## Common Fixes

| Symptom | Fix |
| --- | --- |
| Sound feels early | The visual lands late. Move the entrance earlier (`at` 0.03 to 0.08 s before the cue). |
| A sound is missing in a HyperFrames render | Re-run `node tools/beats.mjs clips/<name>` (it writes the static `<audio>` tags). Script-made `<audio>` is never mixed. |
| A cluster sounds like noise | More than 4 per second. Sound every other item, or use one texture (`keys-run`, `cell-fill`). |
| A sting cuts off at the end | Move it earlier. The mixer fades the last 0.35 s. `beats.mjs` warns when the body is cut. |
| A riser misses the hit | Put the riser's `t` on the hit (its hit point is its peak). |
| Everything is too loud under VO | `--lufs=-20` or deliver `stems/` and mix in the NLE. |

## Never

- Never move a sound by hand in the final file. Change the beat sheet and re-mix.
- Never ship without a sync-check pass and a look at the strip.
- Never use more than 2 stings in a clip, or a sting longer than 5 s.
