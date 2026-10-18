import React from "react";
import { useCurrentFrame } from "remotion";
import { PALETTE, type Plan } from "./types";
import { enter, exitOpacity } from "./motion";

const MONO = "'JetBrains Mono'";
const SCALE = 2;

// The build-on roadmap panel. Steps reveal one at a time (each with the
// standard fade+rise+settle) as the VO names them.
// A vertical numbered list — calmer than a 2×2 graph and never covers the face
// when anchored upper-right over dark negative space.
export const PlanPanel: React.FC<{ plan: Plan; fps: number }> = ({
  plan,
  fps,
}) => {
  const frame = useCurrentFrame();
  const inF = Math.round(plan.inSec * fps);
  const outF = Math.round(plan.outSec * fps);
  const life = outF - inF;
  const local = frame - inF;
  if (local < 0 || frame > outF) return null;

  const container = enter(local, 12);
  const fadeOut = exitOpacity(local, life, 12);

  return (
    <div
      style={{
        opacity: container.opacity * fadeOut,
        transform: `translateY(${container.translateY}px) scale(${container.scale})`,
        transformOrigin: "top right",
        background: PALETTE.card,
        border: `${1 * SCALE}px solid ${PALETTE.border}`,
        borderRadius: 20 * SCALE,
        padding: `${44 * SCALE}px ${52 * SCALE}px`,
        minWidth: 620 * SCALE,
      }}
    >
      <div
        style={{
          fontFamily: MONO,
          fontWeight: 700,
          fontSize: 30 * SCALE,
          letterSpacing: "0.14em",
          color: PALETTE.secondary,
          marginBottom: 30 * SCALE,
        }}
      >
        {plan.title.toUpperCase()}
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 26 * SCALE }}>
        {plan.steps.map((step, i) => {
          const sLocal = frame - Math.round(step.revealSec * fps);
          const s = enter(sLocal, 10);
          return (
            <div
              key={i}
              style={{
                display: "flex",
                alignItems: "center",
                gap: 26 * SCALE,
                opacity: s.opacity,
                transform: `translateY(${s.translateY}px)`,
              }}
            >
              <span
                style={{
                  fontFamily: MONO,
                  fontWeight: 700,
                  fontSize: 40 * SCALE,
                  color: PALETTE.primary,
                  minWidth: 54 * SCALE,
                }}
              >
                {String(i + 1).padStart(2, "0")}
              </span>
              <span
                style={{
                  fontFamily: MONO,
                  fontWeight: 500,
                  fontSize: 40 * SCALE,
                  color: PALETTE.text,
                  letterSpacing: "0.02em",
                }}
              >
                {step.label}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
};
