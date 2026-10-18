// Design tokens, in code. Every value here should mirror DESIGN.md. Import these instead of
// hard-coding hex/fonts so anything you build in this project stays consistent.
// The shipped values are a NEUTRAL STARTER PALETTE — replace them with your brand's.

// ---- Canvas ----------------------------------------------------------------
// The shipped compositions author at a 1920x1080 design size and render at 4K.
export const FPS = 30;
export const WIDTH = 3840;
export const HEIGHT = 2160;

// The internal layout grid the compositions are designed against (then scaled to
// WIDTH/HEIGHT). Keep new layouts on this grid so they compose cleanly.
export const DESIGN_WIDTH = 1920;
export const DESIGN_HEIGHT = 1080;

// ---- Color -----------------------------------------------------------------
// Neutral dark-mode starter palette. Mirrors kit/src/brand.ts (the kit reads its own copy;
// keep the two in sync, or better: import { C } from "../../kit/src" and re-export).
export const COLORS = {
  bg: "#0B0D12", // background (dark canvas)
  bgRaised: "#141822", // raised surface
  border: "#242B3A", // border / hairlines
  text: "#EDEFF5", // body text
  textMuted: "#8B93A7", // muted text / labels
  primary: "#5B9DFF", // primary accent
  accent: "#7CF2C8", // secondary accent / signal
  amber: "#FFB347", // spare semantic accent
} as const;

// ---- Type ------------------------------------------------------------------
// One sans for text, one mono for labels/code. Weights 400/500/600.
export const FONTS = {
  sans: "Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
  mono: "'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, monospace",
} as const;

// Type scale for the 1920x1080 design grid (video sizes — larger than web).
export const TYPE_SCALE = {
  hero: 120,
  display: 88,
  h1: 64,
  h2: 44,
  body: 30,
  label: 22,
  micro: 16,
} as const;
