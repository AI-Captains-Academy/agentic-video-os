import { z } from "zod";

// Theme tokens — the one file to edit when applying your own brand.
// Every component reads colors from here; never hard-code hex values in comps.
export const PALETTE = {
  bg: "#0B0D12",
  card: "#141822",
  border: "#242B3A",
  text: "#EDEFF5",
  muted: "#8B93A7",
  primary: "#5B9DFF",
  secondary: "#7CF2C8",
} as const;

// Anchor points on the frame. Upper-third by default because the talking-head
// subject occupies the lower-center (hands + mic). See SKILL.md §Framing.
export const AnchorSchema = z.enum([
  "upper-center",
  "upper-right",
  "upper-left",
]);

export const ChipStyleSchema = z.enum([
  "rect", // dark chip — carries its own card bg, contrast-safe anywhere
  "cmd", // command-line "> …" — accent-colored, transparent; use over dark areas only
]);

// One text callout cue.
export const CueSchema = z.object({
  kind: z.literal("callout").default("callout"),
  text: z.string(),
  style: ChipStyleSchema.default("rect"),
  anchor: AnchorSchema.default("upper-center"),
  // Optional trailing/leading glyph for the cmd style ("↑", "↓", "→"). Ignored for rect unless in brackets.
  caret: z.string().optional(),
  inSec: z.number(),
  outSec: z.number(),
});

// One roadmap step (for the build-on plan panel).
export const StepSchema = z.object({
  label: z.string(), // e.g. "SEE THE ECOSYSTEM"
  revealSec: z.number(), // when this step fades/rises in
});

// The plan panel: a build-on roadmap that reveals steps one at a time.
export const PlanSchema = z.object({
  kind: z.literal("plan"),
  title: z.string().default("WHAT WE'LL BUILD"),
  steps: z.array(StepSchema),
  anchor: AnchorSchema.default("upper-right"),
  inSec: z.number(), // panel container fades in
  outSec: z.number(), // whole panel fades out
});

export const CalloutTrackSchema = z.object({
  cues: z.array(CueSchema).default([]),
  plans: z.array(PlanSchema).default([]),
  fps: z.number().default(30),
});

export type Cue = z.infer<typeof CueSchema>;
export type Plan = z.infer<typeof PlanSchema>;
export type Step = z.infer<typeof StepSchema>;
export type CalloutTrackProps = z.infer<typeof CalloutTrackSchema>;
