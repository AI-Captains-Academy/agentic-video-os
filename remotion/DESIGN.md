# DESIGN.md — Your Design System (Fill This In)

This file is the authority for how videos from this workspace look. **It ships as a placeholder.**
Before making real clips, replace this file with your own design system, then mirror its values in:

- `kit/src/brand.ts` — the tokens the shared kit uses (`C`, `FONT`, `VTYPE`)
- `remotion/src/brand.ts` — the same tokens for Remotion comps (`COLORS`, `FONTS`, `TYPE_SCALE`, canvas size)
- `remotion/src/load-fonts.ts` + `remotion/public/fonts/` — the font files
- `hyperframes/templates/clip.html` — the clip template's `@font-face` blocks and base colors

## What To Define

1. **Palette.** A dark or light ground, raised surface, border hairline, text, muted text, and ONE or TWO accents. (Neutral shipped default: `#0B0D12` ground, `#5B9DFF` primary, `#7CF2C8` signal.)
2. **Type.** One sans for text, one mono for labels/code. Weights 400/500/600. Sentence case.
3. **Shape language.** The shipped kit is geometric and diagrammatic: boxes, lines, arrows, dots, glows, hairlines. Keep or redefine.
4. **Texture rules.** Shipped default: glow gradients for emphasis, 1 px hairlines for structure, generous negative space.
5. **Anti-list.** What you will never draw. Shipped default: no glitch, no holographic gradients, no drop shadows, no stock imagery.
6. **Character policy.** At most one mascot, in b-roll/explainers only — or none. There is no mascot in the template.

## The Only Hard Rule

Comps and clips import tokens from `brand.ts`. Nothing hard-codes a hex or a font name. If a build asks for something off-system, change the tokens — not the comp.
