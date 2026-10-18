// recipes/util.ts — small shared helpers for the recipe library.
//
// Rules for every recipe (same as opus/bar.ts):
//   - Pure drawing. Every input is a plain number the caller animates from t. No clocks, no state.
//   - No SVG filters. Glows are radial gradients. Structure is 1 px C.border hairlines.
//   - Brand colours come from brand.ts (C). Mono labels use FONT.mono, sentence case.
//   - Anything that needs a clipPath takes a `key`. Use a different key for each copy on screen.

import { h, g, VNode } from "../vnode";
import { C, FONT } from "../brand";
import { r2 } from "../core";

export type Kid = VNode | null | undefined | false;

/** Round to 2 decimals (short, stable SVG numbers). */
export const f2 = r2;

/** Approx. width in px of a JetBrains Mono string (0.6 em per char). text, size px. */
export const monoWidth = (s: string, size: number): number => s.length * size * 0.6;

/** Approx. width in px of an Inter string at a weight of 500–600 (tracking −0.02 em). text, size px. */
export const sansWidth = (s: string, size: number): number => {
  let w = 0;
  for (const ch of s) w += /[ilIj.,'!|:;]/.test(ch) ? 0.27 : /[rtf]/.test(ch) ? 0.38 : /[mwMW]/.test(ch) ? 0.86 : /[A-Z]/.test(ch) ? 0.68 : ch === " " ? 0.26 : 0.55;
  return (w - 0.02 * s.length) * size;
};

const gid = (col: string, a: number) => `bkr-g-${col.replace("#", "")}-${Math.round(a * 100)}`;

/** fill="url(#…)" for a glow gradient made by glowDefs(color, alpha). */
export const glowUrl = (color: string, alpha = 1): string => `url(#${gid(color, alpha)})`;

/** Radial-gradient defs for a soft glow (colour → transparent). Same colour + alpha = same id, so copies are safe. */
export function glowDefs(color: string = C.accent2, alpha = 1): VNode {
  return h("defs", {}, h("radialGradient", { id: gid(color, alpha) },
    h("stop", { offset: "0%", "stop-color": color, "stop-opacity": alpha }),
    h("stop", { offset: "100%", "stop-color": color, "stop-opacity": 0 })));
}

/** Soft glow pool (ellipse with its own radial gradient). cx, cy, rx, ry, color, opacity 0..1. */
export function glowPool(cx: number, cy: number, rx: number, ry: number, color: string = C.accent2, opacity = 1): VNode | null {
  if (opacity <= 0.001) return null;
  return g({}, glowDefs(color, 1), h("ellipse", { cx: r2(cx), cy: r2(cy), rx: r2(rx), ry: r2(ry), fill: `url(#${gid(color, 1)})`, opacity: r2(Math.min(1, opacity)) }));
}

/** Mono text node. x, y (baseline), text, size, color, anchor, opacity. */
export function monoText(x: number, y: number, text: string, size = 22, color: string = C.muted, anchor: "start" | "middle" | "end" = "start", opacity = 1): VNode {
  return h("text", { x: r2(x), y: r2(y), "font-family": FONT.mono, "font-size": size, fill: color, "text-anchor": anchor === "start" ? undefined : anchor, opacity: opacity < 1 ? r2(opacity) : undefined }, text);
}

/** Group with translate / rotate / scale about (x, y). Skips the group when opacity is ~0. */
export function place(x: number, y: number, o: { rot?: number; scale?: number; sx?: number; sy?: number; opacity?: number }, ...kids: Kid[]): VNode | null {
  const op = o.opacity ?? 1;
  if (op <= 0.001) return null;
  const s = o.scale ?? 1, sx = (o.sx ?? 1) * s, sy = (o.sy ?? 1) * s;
  let tr = `translate(${r2(x)} ${r2(y)})`;
  if (o.rot) tr += ` rotate(${r2(o.rot)})`;
  if (sx !== 1 || sy !== 1) tr += ` scale(${r2(sx * 1000) / 1000} ${r2(sy * 1000) / 1000})`;
  return g({ transform: tr, opacity: op < 1 ? r2(op) : undefined }, ...kids);
}

/** Place drawn kids at (x, y) under a kit Look (life/enter/idle): x/y offsets add, scale/rot/opacity apply. */
export function placeLook(x: number, y: number, look: { x?: number; y?: number; rot?: number; scale?: number; sx?: number; sy?: number; opacity?: number }, ...kids: Kid[]): VNode | null {
  return place(x + (look.x ?? 0), y + (look.y ?? 0), look, ...kids);
}
