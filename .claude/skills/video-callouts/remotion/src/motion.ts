import { interpolate, Easing } from "remotion";

// The default motion language:
//   fade + 8px rise + subtle 1.0 → 1.04 settle on the way in; ease-out; NO bounce/overshoot.
// Calm, not motion-graphics-flashy. All durations here are in FRAMES.

const RISE_PX = 8;
const SETTLE_MAX = 1.04;

// ease-out cubic — snappy in, soft stop.
const EASE_OUT = Easing.out(Easing.cubic);

export interface Enter {
  opacity: number;
  translateY: number; // px
  scale: number;
}

/**
 * Enter animation for a chip/step, driven by the element's local frame.
 * @param local   frames since this element started (0 = its inSec)
 * @param inDur   fade/rise duration in frames (default 12 ≈ 0.4s @30fps)
 */
export function enter(local: number, inDur = 12): Enter {
  const opacity = interpolate(local, [0, inDur], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: EASE_OUT,
  });
  const translateY = interpolate(local, [0, inDur], [RISE_PX, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: EASE_OUT,
  });
  // 1.0 → 1.04 → 1.0 settle across the entrance, peaking ~60% through. No overshoot past 1.04.
  const scale = interpolate(
    local,
    [0, inDur * 0.6, inDur],
    [1.0, SETTLE_MAX, 1.0],
    { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: EASE_OUT },
  );
  return { opacity, translateY, scale };
}

/**
 * Fade the element out near the end of its life. Linear, quiet.
 * @param local     frames since start
 * @param lifeDur   total frames the element is on screen
 * @param outDur    fade-out duration in frames (default 9 ≈ 0.3s)
 */
export function exitOpacity(local: number, lifeDur: number, outDur = 9): number {
  return interpolate(
    local,
    [lifeDur - outDur, lifeDur],
    [1, 0],
    { extrapolateLeft: "clamp", extrapolateRight: "clamp" },
  );
}

/** Linear left→right (or any-direction) wipe for arrows. 0→1 across `wipeDur` frames. */
export function wipe(local: number, delay = 4, wipeDur = 8): number {
  return interpolate(local, [delay, delay + wipeDur], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: Easing.linear,
  });
}
