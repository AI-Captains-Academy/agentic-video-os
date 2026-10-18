// recipes/fx.ts — one-shot accents: expanding ring, expanding rect ring, particle burst (confetti / crumbs / dust),
// 4-point sparkle, ripple ellipse.
// thump dust puff, superpower sparkle, bounce ripples.

import { h, g, VNode } from "../vnode";
import { C } from "../brand";
import { clamp, easeOut, hash, r2, seg, TAU } from "../core";
import { polyPath, starPts } from "../shapes";
import { f2, glowPool, Kid } from "./util";

/** Expanding ring for progress k (0..1, eased inside): r0 → r0 + grow, fades out. color, width, alpha, dash. */
export function pulseRing(cx: number, cy: number, k: number, o: { r0?: number; grow?: number; color?: string; width?: number; alpha?: number; dash?: string } = {}): VNode | null {
  if (k <= 0 || k >= 1) return null;
  const e = easeOut(k);
  return h("circle", { cx: f2(cx), cy: f2(cy), r: f2((o.r0 ?? 46) + (o.grow ?? 70) * e), fill: "none", stroke: o.color ?? C.accent2, "stroke-width": o.width ?? 2, "stroke-dasharray": o.dash, opacity: r2((o.alpha ?? 0.7) * (1 - e)) });
}

/** Ring progress helper: k for a ring that starts at t0 and lives dur s (feed it to pulseRing / pulseRect). */
export const ringK = (t: number, t0: number, dur = 0.6): number => (t < t0 || t >= t0 + dur ? -1 : (t - t0) / dur);

/** Expanding rounded-rect ring around a box (landing / "accepted" pulse). Box x, y, w, h, k 0..1, grow px, rx, color, rot. */
export function pulseRect(x: number, y: number, w: number, hh: number, k: number, o: { grow?: number; rx?: number; color?: string; width?: number; alpha?: number; rot?: number } = {}): VNode | null {
  if (k <= 0 || k >= 1) return null;
  const e = easeOut(k), gr = (o.grow ?? 26) * e;
  return h("rect", { x: f2(x - gr), y: f2(y - gr), width: f2(w + 2 * gr), height: f2(hh + 2 * gr), rx: (o.rx ?? 24) + gr * 0.2, fill: "none", stroke: o.color ?? C.accent2, "stroke-width": o.width ?? 2, opacity: r2((o.alpha ?? 0.6) * (1 - e)), transform: o.rot ? `rotate(${o.rot} ${f2(x + w / 2)} ${f2(y + hh / 2)})` : undefined });
}

export type BurstOpts = { n?: number; speed?: number; spread?: number; dir?: number; gravity?: number; size?: number; colors?: string[]; life?: number; seed?: number; shape?: "square" | "dot" };

/** Particle burst at age a (s since impact). Default = radial confetti . dir (radians) + spread → a cone (crumbs, dust). */
export function burst(cx: number, cy: number, a: number, o: BurstOpts = {}): VNode | null {
  const life = o.life ?? 1.1;
  if (a < 0 || a > life) return null;
  const n = o.n ?? 16, sd = o.seed ?? 0, cols = o.colors ?? [C.accent2, C.accent2, C.accent2, C.text], k = easeOut(a / life), out: Kid[] = [];
  for (let i = 0; i < n; i++) {
    const ang = o.spread == null ? (i / n) * TAU + hash(i * 3.1 + sd) * 0.4 : (o.dir ?? -Math.PI / 2) + (hash(i * 2.7 + sd) - 0.5) * o.spread;
    const sp = (o.speed ?? 240) * (0.7 + 0.6 * hash(i * 7.7 + sd));
    const x = cx + Math.cos(ang) * sp * k, y = cy + Math.sin(ang) * sp * k + (o.gravity ?? 0) * a * a;
    const s = (o.size ?? 7) * (0.7 + 0.6 * hash(i * 1.7 + sd)), op = 1 - seg(a, life * 0.4, life);
    const col = cols[i % cols.length];
    out.push(o.shape === "dot"
      ? h("circle", { cx: f2(x), cy: f2(y), r: f2(s / 3.5), fill: col, opacity: r2(0.8 * op) })
      : h("rect", { x: f2(x - s / 2), y: f2(y - s / 2), width: f2(s), height: f2(s), rx: 1.5, fill: col, opacity: r2(op), transform: `rotate(${f2(ang * 57 + a * 300)} ${f2(x)} ${f2(y)})` }));
  }
  return g({}, ...out);
}

/** 4-point sparkle with a small glow. Centre (x, y), k 0..1 life (grows then fades), r, spin. */
export function sparkle(x: number, y: number, k: number, r = 26, spin = 0.8): VNode | null {
  if (k <= 0 || k >= 1) return null;
  const a = Math.sin(k * Math.PI);
  return g({},
    glowPool(x, y, 40 * a, 40 * a, C.accent2, 0.2 * a),
    h("path", { d: polyPath(starPts(x, y, r * (0.5 + 0.5 * a), 0.28, 4, -Math.PI / 2 + k * spin)), fill: "#F4FFD6", opacity: r2(0.95 * a) }));
}

/** Flat ripple ellipse on a surface (bounce). Centre (cx, cy), k 0..1, color, width. */
export function ripple(cx: number, cy: number, k: number, color: string = C.accent, width = 3): VNode | null {
  if (k <= 0 || k >= 1) return null;
  const e = easeOut(clamp(k));
  return h("ellipse", { cx: f2(cx), cy: f2(cy), rx: f2(30 + 110 * e), ry: f2(8 + 30 * e), fill: "none", stroke: color, "stroke-width": width, opacity: r2(0.95 * (1 - e)) });
}
