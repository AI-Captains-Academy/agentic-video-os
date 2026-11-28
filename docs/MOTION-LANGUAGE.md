# Motion Language

The house rules for how things move. The code for every rule is in `kit/src/motion.ts`. Both renderers use the same code, so a rule looks the same in Remotion and in HyperFrames.

## The Three Goals

Adapted from the ClaudeAnimationBase guide (MIT), tuned for a geometric, dark-mode look.

1. **Alive.** Nothing on screen is ever fully still. Static elements idle.
2. **Clear.** The viewer sees each idea one time, at full speed. Give each idea time to land.
3. **One piece.** A clip is one film, not a pile of effects. Plan it before you build it. Link every scene to the next.

## Law 1: Every Element Has A Life

Each element enters, idles, and exits. Use `BK.life()`.

```ts
BK.life(t, { at: 1.2, enter: "rise", idle: "card", until: 6.0, exit: "sink", seed: 3 })
```

| Phase | Default | Rule |
| --- | --- | --- |
| Enter | `rise`, 0.7 s, `houseOut` easing | Fast out of the gate, long gentle settle. Never linear. |
| Idle | `card` (float + breathe) | Starts after the entrance settles. 2 to 6 px of drift. Less than 1.5 % scale. 0.1 to 0.4 Hz. |
| Exit | `fade`, 0.4 s, ease-in | Exits are faster than entrances. They leave with purpose. |

## Law 2: Subtle Idle Motion

The viewer must feel the idle motion. The viewer must not watch it.

| Idle | Use it for | Amount |
| --- | --- | --- |
| `card` | Panels, cards, chips | float 0.8 + breathe 0.7 |
| `float` | Titles, labels | 2.5 px x, 4 px y |
| `drift` | Large background shapes | 6 px x, 4 px y, slow |
| `breathe` | A single focal object | 0.8 % scale |
| `hover` | Things that "hang" in the air | 5 px bob, 0.35 deg tilt |
| `sway` | Tall, thin things | 0.6 deg rotation |

- Give each element its own `seed`. Neighbours that move in sync look mechanical (this is called "twinning").
- The scene camera adds life too. Use `BK.camera(t, { dur, push: 0.025 })`. Keep the push at 3 % or less. A larger push cuts off edge content.
- The background (`BK.houseBg`) is never dead. It has a drifting glow field, a hairline grid with pulsing nodes, and slow dust — all in your palette's two accents.

## Law 3: Entrances

| Entrance | Use it for |
| --- | --- |
| `rise` | The default. Text, cards, rows. |
| `pop` | Small, important things: badges, chips, emotes. Has overshoot. |
| `snap` | A key reveal. Starts bright and large, then settles. Use one per clip. |
| `unfold` | Panels and windows. Grows wide first, then tall. |
| `mask-up`, `mask-down` | Text blocks and code. |
| `wipe-right` | Bars, underlines, progress. |
| `blur` | Soft, calm reveals. |
| `drop` | Things that land. |
| `slide-left`, `slide-right` | Items that come from a direction with a meaning. |
| `iris` | Rare. A spotlight reveal. |

- Stagger related items 60 to 120 ms apart (`BK.staggerAt`). Unrelated items get their own beat.
- Words: `SplitText` (Remotion) or `HFK.splitWords` (HyperFrames) with `BK.enter("rise", …)` per word, 70 ms apart.
- Typing: `BK.typed()` gives human typing with jitter, punctuation pauses, and a block cursor that blinks at the macOS rate (0.53 s on, 0.53 s off). The `typing` cue macro sounds each key at the same time as each letter.
- Mono labels only: `BK.decode()` resolves characters left to right. Use it rarely.

## Law 4: Transitions At Every Seam

Every seam gets a transition. A hard cut is correct only on action or as a planned smash cut.

**Switch it up.** Never use the same seam twice in a row, and no seam is the default. Plan a clip's seams with `BK.seamPlan(n)` (it uses every kind in the pool before repeating, never back to back, and leaves `caretWipe` out unless you add it). Write each kind on its seam cue in the beat sheet (`"seam": "blockWipe"`), draw it with `BK.seamAt(kind, p, { colors })`, and give the cue the matching sound from `BK.SEAM_SFX`.

| Seam | When |
| --- | --- |
| `caretWipe` | A block-cursor bar crosses the frame and reveals the next scene. One option, not a default, and not in the default pool. |
| `blockWipe` | Cells fill the frame, then clear. Good for "the system did a lot of work". |
| `irisTo` | Close on a focal point, then open the next scene. |
| `glowPush` | The old scene pushes into an accent bloom. Calm topic changes. |
| `scanReveal` | An accent scan line reveals the next scene from the top. |
| `slidePush` | "Next step" beats. |
| `dip`, `dissolve` | Quiet defaults. |

Each seam returns looks for the outgoing scene, the incoming scene, and an overlay. See `kit/src/transitions.ts`.

## Law 5: Timing For The Viewer

You know what happens. The viewer does not. Time each moment for a first viewing.

- **Write the reads.** For each shot, list what the viewer must understand, in order. Each item is a read.
- **One read at a time.** Do not start a new read while the last one still lands.
- **Fast actions, slow meanings.** A move can be quick if something anticipates it. Hold the result.
- **Lead the eye.** Before a key read, move the eye there: a pointer looks at it, an element lights up first, or the camera drifts toward it.
- **Let the reads set the length.** Do not squeeze reads. Do not pad a shot whose reads have landed. The last read needs time before the clip ends.

## Law 6: A Defined Posture In Motion

The kit ships with a geometric, dark-mode default posture. Define yours in `remotion/DESIGN.md` and `kit/src/brand.ts`, then hold to it:

- Geometric and diagrammatic. Boxes, lines, arrows, dots, glows, hairlines.
- Glow gradients for emphasis. 1 px hairlines for structure. Generous negative space.
- One palette everywhere (two accents max). Sentence case. One sans for text, one mono for labels and code.
- A short anti-list you enforce (the default: no glitch, no holographic gradients, no drop shadows, no stock imagery).
- At most one mascot character, if any. Keep it in b-roll and explainers, never in chrome.

## Checklist Before You Render

- [ ] Every element has an entrance, an idle (or a reason to be still), and an exit or a held final frame.
- [ ] No element is fully still for more than 1 s.
- [ ] Every seam has a transition.
- [ ] Each shot's reads are in the beat sheet, one at a time.
- [ ] The camera push is 3 % or less, and edge content keeps 48 px of margin per 5 % of zoom.
- [ ] The first frame is not a hard pop, and the last frame is a held, readable composition.
