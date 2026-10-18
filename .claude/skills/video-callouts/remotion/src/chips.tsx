import React from "react";
import { PALETTE } from "./types";

// Chip styles. Sizes here are for a 3840×2160 canvas (2× the 1920×1080 spec
// numbers), so type reads at 4K exactly as spec'd at 1080p.

const MONO = "'JetBrains Mono'";
const SCALE = 2; // spec authored @1920; we render @3840

/** rect — "[ TEXT ↓ ]" inside a solid raised dark block. Contrast-safe anywhere. */
export const RectChip: React.FC<{ text: string; caret?: string }> = ({
  text,
  caret = "↓",
}) => {
  return (
    <div
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 28 * SCALE,
        background: PALETTE.card, // raised surface
        border: `${1 * SCALE}px solid ${PALETTE.border}`,
        borderRadius: 18 * SCALE,
        padding: `${40 * SCALE}px ${72 * SCALE}px`,
        whiteSpace: "nowrap",
      }}
    >
      <span
        style={{
          fontFamily: MONO,
          fontWeight: 500,
          fontSize: 80 * SCALE,
          color: PALETTE.primary,
          lineHeight: 1,
        }}
      >
        [
      </span>
      <span
        style={{
          fontFamily: MONO,
          fontWeight: 700,
          fontSize: 64 * SCALE,
          color: PALETTE.text,
          letterSpacing: "0.04em",
          lineHeight: 1,
        }}
      >
        {text.toUpperCase()}
      </span>
      {caret ? (
        <span
          style={{
            fontFamily: MONO,
            fontWeight: 700,
            fontSize: 68 * SCALE,
            color: PALETTE.secondary,
            lineHeight: 1,
          }}
        >
          {caret}
        </span>
      ) : null}
      <span
        style={{
          fontFamily: MONO,
          fontWeight: 500,
          fontSize: 80 * SCALE,
          color: PALETTE.primary,
          lineHeight: 1,
        }}
      >
        ]
      </span>
    </div>
  );
};

/** cmd — muted "> " prompt + accent lowercase text. Transparent; use over dark areas only. */
export const CmdChip: React.FC<{ text: string; caret?: string }> = ({
  text,
  caret,
}) => {
  return (
    <div
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 20 * SCALE,
        whiteSpace: "nowrap",
      }}
    >
      <span
        style={{
          fontFamily: MONO,
          fontWeight: 500,
          fontSize: 74 * SCALE,
          color: PALETTE.muted,
          lineHeight: 1,
        }}
      >
        &gt;
      </span>
      <span
        style={{
          fontFamily: MONO,
          fontWeight: 700,
          fontSize: 74 * SCALE,
          color: PALETTE.secondary,
          letterSpacing: "0.04em",
          lineHeight: 1,
        }}
      >
        {text.toLowerCase()}
      </span>
      {caret ? (
        <span
          style={{
            fontFamily: MONO,
            fontWeight: 700,
            fontSize: 74 * SCALE,
            color: PALETTE.primary,
            lineHeight: 1,
          }}
        >
          {caret}
        </span>
      ) : null}
    </div>
  );
};
