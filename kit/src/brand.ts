// brand.ts — THE ONE FILE TO REPLACE WITH YOUR OWN BRAND.
// Every kit module imports tokens from here; comps and clips never hard-code hex values.
// The shipped palette is a neutral dark-mode starter (slate ground, blue + mint accents).
// Swap the values — keep the token names — and every comp, clip and tool follows.

export const C = {
  bg: "#0B0D12", // background (dark canvas)
  bgRaised: "#141822", // raised surface
  border: "#242B3A", // border / hairlines
  text: "#EDEFF5", // body text
  muted: "#8B93A7", // muted text / labels
  accent: "#5B9DFF", // primary accent (used for structure, fronts, blooms)
  accent2: "#7CF2C8", // secondary accent (signal color: scans, sweeps, lands)
  amber: "#FFB347", // spare semantic accent (warnings, highlights)
} as const;

export const FONT = {
  sans: "Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
  mono: "'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, monospace",
} as const;

// Type scale for VIDEO at the 1920x1080 design grid. Web sizes are for pages;
// a frame read on a phone needs larger type. Sentence case, weights 400/500/600.
export const VTYPE = {
  hero: 120, // one-line title card
  display: 88,
  h1: 64,
  h2: 44,
  body: 30,
  label: 22, // mono labels / metadata
  micro: 16, // mono, only for decorative metadata
} as const;
