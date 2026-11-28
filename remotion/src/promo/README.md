# Promo60 And Promo60V2

Two promo templates for any product.

- **Promo60** (58 s): hook (a two-line headline and a promise) → the product in action (a request and a typed reply) → how it works (six steps) → results (four typed lines and a stamp) → two options (two cards and a note) → call to action.
- **Promo60V2** (58 s), the problem → solution cut: the problem (two pain lines, eight pain chips, a progress bar that stalls) → the turn (the product and its promise) → the solution (the product in the center, four parts around it) → features (five tiles) → the product in action → how it works (six steps) → call to action. Its props are `PROMO60V2_DEFAULTS` in `Promo60V2.tsx`. Extra sounds: `sting-tension,counter-roll,error,rev-swell,pop-high,shimmer,impact-hit`.

Brand and copy are props, so the template stays brand-neutral. The default copy is placeholder text ("Your Product", "Your one-line promise.", "Feature one"): replace every line. Each instance is one JSON file with the shape of `PROMO60_DEFAULTS` in `Promo60.tsx`. Keep it outside this repo when it holds a client's or your own brand.

The copy keys are grouped by scene. The comments on `PromoCopy` and `PromoV2Copy` say what each group shows. The key names are a stable contract for instance files, so they do not change with the story.

## Render

```bash
# once: the synth sounds the beat sheet uses, and the music bed
node sound/scripts/build-library.mjs --synth-only --only=bed-lydian-60,sting-open-soft,whoosh-soft,swish-up,swish-down,blip,blip-up,tick,tick-soft,caret-sweep,pop,pop-low,notify,keys-run,confirm,scan,slide,thump,impact-soft,sparkle,sting-button

# neutral template (the defaults)
node tools/broll.mjs remotion Promo60 remotion/src/promo/promo60.beats.json --scale=0.5 --bed=bed-lydian-60 --bed-db=0

# the problem → solution cut
node tools/broll.mjs remotion Promo60V2 remotion/src/promo/promo60v2.beats.json --scale=0.5 --bed=bed-lydian-60 --bed-db=0

# an instance
node tools/broll.mjs remotion Promo60 remotion/src/promo/promo60.beats.json --scale=0.5 \
  --props=path/to/promo60.props.json --bed=bed-lydian-60 --bed-db=0 --name=my-promo60
```

`--scale=0.5` renders 1920×1080. Use `--scale=1` for 4K.

## Rules

- Titles, subtitles, and buttons render in Title Case (`titleCase.ts`): every word capitalized, acronyms kept ("A Step-By-Step FAQ For You."). Write copy normally; the template applies it. Messages, chips, and typed lines stay as written.
- Connector lines are drawn before boxes, and boxes have solid fills, so no line crosses a label.

- Timing lives in `promo60.beats.json`. Copy changes do not move cues, so keep line lengths close to the defaults.
- Six steps, four typed result lines, eight pain chips, four parts. Longer lists are cut.
- At most five feature tiles: `promo60v2.beats.json` has five `feat` cues, so a sixth is cut.
- An empty `ctaUrl` hides the URL line.
