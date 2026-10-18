// shapes.ts — geometry → SVG path strings, with an optional hand-made "boil".
//
// Boil (from ClaudeAnimationBase): linework is redrawn 12 times a second with a tiny,
// deterministic wobble, like hand-drawn animation. On a geometric brand we keep it SUBTLE:
// amplitude ≈ 0.5–1.5 px at the 1920 grid. Each element has its own key, so one moving
// element never re-boils the others.

import { hash2, seedOf, TAU } from "./core";

export type Pt = [number, number];

export const BOIL_FPS = 12;
export const boilFrame = (t: number, fps = BOIL_FPS): number => Math.floor(t * fps + 1e-6);

/** Deterministic jitter in -amp..amp for (time, key, index). Changes 12×/s. */
export function jit(t: number, key: string | number, i: number, amp: number): number {
  if (!amp) return 0;
  return (hash2(seedOf(key) + boilFrame(t) * 7.77, i) * 2 - 1) * amp;
}

/** Boil a point list. */
export const boil = (pts: Pt[], t: number, key: string | number, amp: number): Pt[] =>
  amp ? pts.map(([x, y], i) => [x + jit(t, key, i * 2, amp), y + jit(t, key, i * 2 + 1, amp)]) : pts;

/** Rounded-rect outline as points (corners sampled as arcs). */
export function rrPts(x: number, y: number, w: number, h: number, r: number, seg = 4): Pt[] {
  r = Math.max(0, Math.min(r, w / 2, h / 2));
  const p: Pt[] = [];
  const corner = (cx: number, cy: number, a0: number) => {
    for (let i = 0; i <= seg; i++) { const a = a0 + (i / seg) * (Math.PI / 2); p.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]); }
  };
  corner(x + w - r, y + r, -Math.PI / 2);
  p.push([x + w, y + h / 2]);
  corner(x + w - r, y + h - r, 0);
  p.push([x + w / 2, y + h]);
  corner(x + r, y + h - r, Math.PI / 2);
  p.push([x, y + h / 2]);
  corner(x + r, y + r, Math.PI);
  p.push([x + w / 2, y]);
  return p;
}

export function ellPts(cx: number, cy: number, rx: number, ry: number, n = 24, rot = 0): Pt[] {
  const p: Pt[] = [];
  for (let i = 0; i < n; i++) { const a = rot + (i / n) * TAU; p.push([cx + Math.cos(a) * rx, cy + Math.sin(a) * ry]); }
  return p;
}

export function starPts(cx: number, cy: number, r: number, inner = 0.38, n = 4, rot = -Math.PI / 2): Pt[] {
  const p: Pt[] = [];
  for (let i = 0; i < n * 2; i++) { const a = rot + (i * Math.PI) / n, q = i % 2 ? r * inner : r; p.push([cx + Math.cos(a) * q, cy + Math.sin(a) * q]); }
  return p;
}

const f = (n: number) => (Math.round(n * 100) / 100).toString();

/** Straight polygon/polyline path. */
export function polyPath(pts: Pt[], closed = true): string {
  if (!pts.length) return "";
  return "M" + pts.map(([x, y]) => `${f(x)} ${f(y)}`).join("L") + (closed ? "Z" : "");
}

/** Smooth closed path through the points (Catmull-Rom → cubic Bézier). tension 0..1 (0.5 = standard). */
export function smoothClosed(pts: Pt[], tension = 0.5): string {
  const n = pts.length;
  if (n < 3) return polyPath(pts);
  const k = tension / 3;
  let d = `M${f(pts[0][0])} ${f(pts[0][1])}`;
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n], p1 = pts[i], p2 = pts[(i + 1) % n], p3 = pts[(i + 2) % n];
    const c1: Pt = [p1[0] + (p2[0] - p0[0]) * k, p1[1] + (p2[1] - p0[1]) * k];
    const c2: Pt = [p2[0] - (p3[0] - p1[0]) * k, p2[1] - (p3[1] - p1[1]) * k];
    d += `C${f(c1[0])} ${f(c1[1])} ${f(c2[0])} ${f(c2[1])} ${f(p2[0])} ${f(p2[1])}`;
  }
  return d + "Z";
}

/** Smooth open path through the points. */
export function smoothOpen(pts: Pt[], tension = 0.5): string {
  const n = pts.length;
  if (n < 3) return polyPath(pts, false);
  const k = tension / 3;
  let d = `M${f(pts[0][0])} ${f(pts[0][1])}`;
  for (let i = 0; i < n - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(n - 1, i + 2)];
    const c1: Pt = [p1[0] + (p2[0] - p0[0]) * k, p1[1] + (p2[1] - p0[1]) * k];
    const c2: Pt = [p2[0] - (p3[0] - p1[0]) * k, p2[1] - (p3[1] - p1[1]) * k];
    d += `C${f(c1[0])} ${f(c1[1])} ${f(c2[0])} ${f(c2[1])} ${f(p2[0])} ${f(p2[1])}`;
  }
  return d;
}

/** Quadratic arc from a to b bending by `bend` (fraction of length, + = left of travel). */
export function bendPath(a: Pt, b: Pt, bend: number): string {
  const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2, dx = b[0] - a[0], dy = b[1] - a[1];
  const cx = mx - dy * bend, cy = my + dx * bend;
  return `M${f(a[0])} ${f(a[1])}Q${f(cx)} ${f(cy)} ${f(b[0])} ${f(b[1])}`;
}
/** Point on that quadratic at k (0..1). */
export function bendPt(a: Pt, b: Pt, bend: number, k: number): Pt {
  const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2, dx = b[0] - a[0], dy = b[1] - a[1];
  const c: Pt = [mx - dy * bend, my + dx * bend], u = 1 - k;
  return [u * u * a[0] + 2 * u * k * c[0] + k * k * b[0], u * u * a[1] + 2 * u * k * c[1] + k * k * b[1]];
}
/** Approx length of that quadratic. */
export function bendLen(a: Pt, b: Pt, bend: number): number {
  let L = 0, prev = a;
  for (let i = 1; i <= 12; i++) { const p = bendPt(a, b, bend, i / 12); L += Math.hypot(p[0] - prev[0], p[1] - prev[1]); prev = p; }
  return L;
}

/**
 * Boiled rounded rect path. The four corners (and edge midpoints) wobble a little, but edges stay
 * straight-ish and corners stay true arcs — geometric first, hand-made second. amp in px.
 */
export function rrBoil(x: number, y: number, w: number, h: number, r: number, t: number, key: string | number, amp: number): string {
  r = Math.max(0, Math.min(r, w / 2, h / 2));
  const J = (i: number) => jit(t, key, i, amp);
  // corners: TL, TR, BR, BL (jittered), plus a tiny bow on each edge midpoint
  const c: Pt[] = [[x + J(0), y + J(1)], [x + w + J(2), y + J(3)], [x + w + J(4), y + h + J(5)], [x + J(6), y + h + J(7)]];
  const bow = [J(8) * 0.6, J(9) * 0.6, J(10) * 0.6, J(11) * 0.6];
  const rr = r + J(12) * 0.4;
  const along = (a: Pt, b: Pt, d: number): Pt => { const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [a[0] + ((b[0] - a[0]) / L) * d, a[1] + ((b[1] - a[1]) / L) * d]; };
  let d = "";
  for (let i = 0; i < 4; i++) {
    const p = c[i], n = c[(i + 1) % 4], nn = c[(i + 2) % 4];
    const s = along(p, n, rr), e = along(n, p, rr), s2 = along(n, nn, rr);
    const mx = (s[0] + e[0]) / 2, my = (s[1] + e[1]) / 2;
    // normal of edge for the bow
    const dx = n[0] - p[0], dy = n[1] - p[1], L = Math.hypot(dx, dy) || 1, nx = -dy / L, ny = dx / L;
    if (i === 0) d += `M${f(s[0])} ${f(s[1])}`;
    d += `Q${f(mx + nx * bow[i])} ${f(my + ny * bow[i])} ${f(e[0])} ${f(e[1])}`;
    d += `Q${f(n[0])} ${f(n[1])} ${f(s2[0])} ${f(s2[1])}`;
  }
  return d + "Z";
}
