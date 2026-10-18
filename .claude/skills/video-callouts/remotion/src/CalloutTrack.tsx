import React from "react";
import {
  AbsoluteFill,
  useCurrentFrame,
  useVideoConfig,
  getInputProps,
} from "remotion";
import { CalloutTrackSchema, type CalloutTrackProps, type Cue } from "./types";
import { RectChip, CmdChip } from "./chips";
import { PlanPanel } from "./PlanPanel";
import { enter, exitOpacity } from "./motion";

// Safe-area insets for a 3840×2160 frame. Upper-third placement; generous
// margins so nothing hugs the edge (broadcast-safe + YouTube UI-safe).
const MARGIN = 150;
const TOP = 170;

function anchorStyle(anchor: string): React.CSSProperties {
  const base: React.CSSProperties = { position: "absolute", top: TOP };
  switch (anchor) {
    case "upper-right":
      // sit tighter to the top so a taller element (the plan panel) clears a raised hand
      return { ...base, top: 110, right: MARGIN, alignItems: "flex-end" };
    case "upper-left":
      return { ...base, left: MARGIN, alignItems: "flex-start" };
    case "upper-center":
    default:
      return {
        ...base,
        left: 0,
        right: 0,
        display: "flex",
        justifyContent: "center",
      };
  }
}

const CalloutEl: React.FC<{ cue: Cue; fps: number }> = ({ cue, fps }) => {
  const frame = useCurrentFrame();
  const inF = Math.round(cue.inSec * fps);
  const outF = Math.round(cue.outSec * fps);
  const life = outF - inF;
  const local = frame - inF;
  if (local < 0 || frame > outF) return null;

  const e = enter(local, 12);
  const fadeOut = exitOpacity(local, life, 9);
  const opacity = e.opacity * fadeOut;

  const chip =
    cue.style === "cmd" ? (
      <CmdChip text={cue.text} caret={cue.caret} />
    ) : (
      <RectChip text={cue.text} caret={cue.caret} />
    );

  return (
    <div style={anchorStyle(cue.anchor)}>
      <div
        style={{
          opacity,
          transform: `translateY(${e.translateY}px) scale(${e.scale})`,
          transformOrigin:
            cue.anchor === "upper-right" ? "top right" : "top center",
        }}
      >
        {chip}
      </div>
    </div>
  );
};

export const CalloutTrack: React.FC<CalloutTrackProps> = (defaults) => {
  const { fps } = useVideoConfig();
  // Merge CLI --props over composition defaults.
  const input = getInputProps() as Partial<CalloutTrackProps>;
  const merged = CalloutTrackSchema.parse({ ...defaults, ...input });

  return (
    <AbsoluteFill style={{ backgroundColor: "transparent" }}>
      {merged.plans.map((plan, i) => (
        <div key={`plan-${i}`} style={anchorStyle(plan.anchor)}>
          <PlanPanel plan={plan} fps={fps} />
        </div>
      ))}
      {merged.cues.map((cue, i) => (
        <CalloutEl key={`cue-${i}`} cue={cue} fps={fps} />
      ))}
    </AbsoluteFill>
  );
};
