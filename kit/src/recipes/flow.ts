// recipes/flow.ts — paths that draw on, arrow heads, glow dots, sorting gate, lanes, go/no-go gate, cage,
// scan beam, hairline leaders/tethers, flight trails, hairline arrows, conveyor belt.
// publish cage, scan lines, hairline leaders, connectors, tether + flight trail,
// reversed arrow, conveyor belt.

import { h, g, VNode } from "../vnode";
import { C } from "../brand";
import { arcPt, backOutS, clamp, lerp, mixCol, r2, rgba } from "../core";
import { bendPt, polyPath, smoothOpen, Pt } from "../shapes";
import { f2, glowPool, Kid } from "./util";

/** Sample a cubic Bézier into n+1 points. p0, p1, p2, p3, n. */
export function cubicPts(p0: Pt, p1: Pt, p2: Pt, p3: Pt, n = 48): Pt[] {
  const out: Pt[] = [];
  for (let i = 0; i <= n; i++) {
    const u = i / n, v = 1 - u;
    out.push([v * v * v * p0[0] + 3 * v * v * u * p1[0] + 3 * v * u * u * p2[0] + u * u * u * p3[0], v * v * v * p0[1] + 3 * v * v * u * p1[1] + 3 * v * u * u * p2[1] + u * u * u * p3[1]]);
  }
  return out;
}

/** Sample a straight line into n+1 points (so it joins cubicPts paths). a, b, n. */
export const linePts = (a: Pt, b: Pt, n = 24): Pt[] => Array.from({ length: n + 1 }, (_, i) => [lerp(a[0], b[0], i / n), lerp(a[1], b[1], i / n)] as Pt);

/** Join point lists (drops the duplicate joint point). */
export const joinPts = (...parts: Pt[][]): Pt[] => parts.reduce<Pt[]>((acc, p, i) => acc.concat(i ? p.slice(1) : p), []);

/** Point at fraction k (0..1) of the arc length of a polyline. Returns { p, dir (radians), i }. */
export function pathAt(pts: Pt[], k: number): { p: Pt; dir: number; i: number } {
  const c = [0];
  for (let i = 1; i < pts.length; i++) c.push(c[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const L = c[c.length - 1] * clamp(k);
  let i = 1;
  while (i < c.length - 1 && c[i] < L) i++;
  const u = (L - c[i - 1]) / Math.max(1e-6, c[i] - c[i - 1]);
  return { p: [lerp(pts[i - 1][0], pts[i][0], u), lerp(pts[i - 1][1], pts[i][1], u)], dir: Math.atan2(pts[i][1] - pts[i - 1][1], pts[i][0] - pts[i - 1][0]), i };
}

/** The first k of a polyline as a path string + its tip and direction. null when k ≈ 0. */
export function pathPartial(pts: Pt[], k: number): { d: string; tip: Pt; dir: number } | null {
  if (k <= 0.001) return null;
  const a = pathAt(pts, k), out = pts.slice(0, a.i);
  out.push(a.p);
  return { d: polyPath(out, false), tip: a.p, dir: a.dir };
}

/** A path that draws on (k 0..1) with a soft wide under-stroke glow. pts, k, color, width, glow 0..1, dash, head (arrow), dot (glow dot at tip). */
export function route(o: { pts: Pt[]; k?: number; color?: string; width?: number; glow?: number; dash?: string; head?: boolean; dot?: number }): VNode | null {
  const P = pathPartial(o.pts, o.k ?? 1);
  if (!P) return null;
  const col = o.color ?? C.accent, w = o.width ?? 5, gl = o.glow ?? 1;
  return g({},
    gl > 0 ? h("path", { d: P.d, fill: "none", stroke: col, "stroke-width": w * 4, "stroke-linecap": "round", "stroke-linejoin": "round", opacity: r2(0.14 * gl) }) : null,
    h("path", { d: P.d, fill: "none", stroke: col, "stroke-width": w, "stroke-linecap": "round", "stroke-linejoin": "round", "stroke-dasharray": o.dash }),
    o.head ? arrowHead(P.tip[0], P.tip[1], P.dir, col, clamp((o.k ?? 1) * 6)) : null,
    o.dot ? glowDot(P.tip[0], P.tip[1], o.dot, col) : null);
}

/** Filled arrow head pointing along dir (radians). Tip at (x, y), color, scale. */
export function arrowHead(x: number, y: number, dir: number, color: string = C.accent, scale = 1): VNode | null {
  if (scale <= 0.001) return null;
  return h("path", { d: "M0 0L-18 -10L-18 10Z", fill: color, transform: `translate(${f2(x)} ${f2(y)}) rotate(${f2((dir * 180) / Math.PI)}) scale(${r2(scale)})` });
}

/** Dot with a soft halo (3× radius). Centre (x, y), r, color, opacity. */
export function glowDot(x: number, y: number, r = 6, color: string = C.accent2, opacity = 1): VNode | null {
  if (opacity <= 0.001) return null;
  return g({}, h("circle", { cx: f2(x), cy: f2(y), r: f2(r * 3), fill: color, opacity: r2(0.16 * opacity) }), h("circle", { cx: f2(x), cy: f2(y), r: f2(r), fill: color, opacity: r2(Math.min(1, opacity)) }));
}

/** A light with a short comet tail running along a polyline. pts, k 0..1 head position, color, r, tail (n dots). */
export function pathComet(pts: Pt[], k: number, color: string = C.accent2, r = 7, tail = 6, spacing = 0.018): VNode {
  const out: Kid[] = [];
  for (let j = tail - 1; j >= 0; j--) out.push(glowDot(...pathAt(pts, Math.max(0, k - j * spacing)).p, r - j * (r / (tail + 1)), color, (1 - j / tail) * (j ? 0.5 : 1)));
  return g({}, ...out);
}

/** sorting gate: rounded box, a flap that swings (flip −1 = left … +1 = right), two outlet ports, landing ring. Centre (x, y). */
export function sortGate(o: { x: number; y: number; w?: number; h?: number; flip?: number; lit?: number; ring?: number }): VNode {
  const W = o.w ?? 230, H = o.h ?? 64, lit = clamp(o.lit ?? 0), a = (lerp(-38, 38, backOutS(1.4)(clamp(((o.flip ?? -1) + 1) / 2))) * Math.PI) / 180, fl = 26, rg = o.ring ?? -1;
  return g({},
    h("rect", { x: o.x - W / 2, y: o.y - H / 2, width: W, height: H, rx: 18, fill: C.bgRaised, stroke: mixCol(C.border, lit > 0.5 ? C.accent2 : C.accent, 0.55), "stroke-width": 1.5 }),
    h("line", { x1: o.x, y1: o.y - 8, x2: f2(o.x + Math.sin(a) * fl), y2: f2(o.y - 8 + Math.cos(a) * fl), stroke: mixCol(C.accent, C.accent2, lit), "stroke-width": 4, "stroke-linecap": "round" }),
    h("circle", { cx: o.x, cy: o.y - 8, r: 5, fill: C.text }),
    h("circle", { cx: o.x - W / 4, cy: o.y + H / 2, r: 5, fill: mixCol(C.accent, C.muted, lit) }),
    h("circle", { cx: o.x + W / 4, cy: o.y + H / 2, r: 5, fill: mixCol(C.border, C.accent2, lit) }),
    rg >= 0 && rg < 1 ? h("rect", { x: f2(o.x - W / 2 - 30 * rg), y: f2(o.y - H / 2 - 30 * rg), width: f2(W + 60 * rg), height: f2(H + 60 * rg), rx: 24, fill: "none", stroke: C.accent2, "stroke-width": 2, opacity: r2(0.7 * (1 - rg)) }) : null);
}

/** lane: tall rounded zone. Dashed + dim until lit > 0.5. Top-left (x, y), w, h, color, lit 0..1, glow. */
export function lane(o: { x: number; y: number; w: number; h: number; color?: string; lit?: number; glow?: number }): VNode {
  const col = o.color ?? C.accent, lit = clamp(o.lit ?? 1);
  return g({},
    glowPool(o.x + o.w / 2, o.y + o.h / 2, o.w * 0.85, o.h * 0.6, col, (o.glow ?? 0.12) * lit),
    h("rect", { x: o.x, y: o.y, width: o.w, height: o.h, rx: 28, fill: rgba(C.bgRaised, 0.35 + 0.2 * lit), stroke: mixCol(C.border, col, 0.5 * lit), "stroke-width": 1.5, "stroke-dasharray": lit > 0.5 ? undefined : "8 10" }));
}

/** go/no-go gate: two posts, a bar that retracts up (open 0..1), status light accent → accent2 (go 0..1), waiting pulse. x, top, bot. */
export function goGate(o: { x: number; top: number; bot: number; open?: number; go?: number; pulse?: number; t?: number }): VNode {
  const open = clamp(o.open ?? 0), go = clamp(o.go ?? 0), col = mixCol(C.accent, C.accent2, go), barBot = lerp(o.bot - 12, o.top + 12, open), t = o.t ?? 0;
  return g({},
    h("rect", { x: o.x - 18, y: o.top - 8, width: 36, height: 12, rx: 6, fill: C.bgRaised, stroke: mixCol(C.border, col, 0.6), "stroke-width": 1.5 }),
    h("rect", { x: o.x - 18, y: o.bot - 4, width: 36, height: 12, rx: 6, fill: C.bgRaised, stroke: mixCol(C.border, col, 0.6), "stroke-width": 1.5 }),
    h("line", { x1: o.x - 30, y1: o.bot + 30, x2: o.x + 30, y2: o.bot + 30, stroke: C.border, "stroke-width": 1.5 }),
    h("line", { x1: o.x, y1: o.top + 12, x2: o.x, y2: f2(barBot), stroke: col, "stroke-width": 6, "stroke-linecap": "round", opacity: r2(1 - 0.6 * open) }),
    h("line", { x1: o.x, y1: o.top + 12, x2: o.x, y2: f2(barBot), stroke: col, "stroke-width": 18, "stroke-linecap": "round", opacity: r2((0.1 + 0.12 * (o.pulse ?? 0)) * (1 - open)) }),
    h("circle", { cx: o.x, cy: o.top - 66, r: 9, fill: col }),
    h("circle", { cx: o.x, cy: o.top - 66, r: 22, fill: col, opacity: r2(clamp(0.15 + 0.12 * Math.sin(t * 2.2) + 0.3 * go)) }));
}

/** cage: three bars that slide up out of a clipped box (open 0..1) + accent outline that fades. Top-left (x, y), w, h, key. */
export function cage(o: { x: number; y: number; w: number; h: number; open?: number; bars?: number; key: string }): VNode {
  const open = clamp(o.open ?? 0), n = o.bars ?? 3, cx = o.x + o.w / 2, dy = -open * (o.h + 6), step = o.w / (n + 1);
  return g({},
    h("defs", {}, h("clipPath", { id: o.key }, h("rect", { x: o.x, y: o.y, width: o.w, height: o.h }))),
    g({ "clip-path": `url(#${o.key})` }, ...Array.from({ length: n }, (_, i) => h("path", { d: `M${f2(cx + (i - (n - 1) / 2) * step)} ${f2(o.y + dy)}V${f2(o.y + o.h + dy)}`, stroke: mixCol(C.muted, C.text, 0.65), "stroke-width": 4, "stroke-linecap": "round", opacity: 0.9 }))),
    h("rect", { x: o.x, y: o.y, width: o.w, height: o.h, rx: 10, fill: "none", stroke: mixCol(C.accent, C.muted, 0.5 * open), "stroke-width": 2, opacity: r2(1 - 0.5 * open) }));
}

/** Scan beam across a box: bright 3–4 px line + soft trailing band. dir "x" sweeps left→right , "y" top→bottom (S08/S03). k 0..1, key (clip). */
export function scanBeam(o: { x: number; y: number; w: number; h: number; k: number; dir?: "x" | "y"; color?: string; band?: number; rx?: number; key: string }): VNode | null {
  const k = o.k;
  if (k <= 0 || k >= 1) return null;
  const col = o.color ?? C.accent2, a = Math.sin(k * Math.PI), band = o.band ?? 70, kids: Kid[] = [];
  kids.push(h("defs", {}, h("clipPath", { id: `${o.key}-c` }, h("rect", { x: o.x, y: o.y, width: o.w, height: o.h, rx: o.rx ?? 0 })),
    h("linearGradient", { id: `${o.key}-g`, x1: 0, y1: 0, x2: o.dir === "y" ? 0 : 1, y2: o.dir === "y" ? 1 : 0 }, h("stop", { offset: "0%", "stop-color": col, "stop-opacity": 0 }), h("stop", { offset: "100%", "stop-color": col, "stop-opacity": 0.4 }))));
  if (o.dir === "y") {
    const y = o.y + k * o.h;
    kids.push(g({ "clip-path": `url(#${o.key}-c)` }, h("rect", { x: o.x, y: f2(y - band), width: o.w, height: band, fill: `url(#${o.key}-g)`, opacity: r2(a) }), h("rect", { x: o.x, y: f2(y - 1.5), width: o.w, height: 3, fill: col, opacity: r2(0.85 * a + 0.15) })));
  } else {
    const x = lerp(o.x - 20, o.x + o.w + 20, k);
    kids.push(g({ "clip-path": `url(#${o.key}-c)` }, h("rect", { x: f2(x - band), y: o.y, width: band, height: o.h, fill: `url(#${o.key}-g)`, opacity: r2(a) }), h("rect", { x: f2(x - 1.5), y: o.y, width: 4, height: o.h, fill: col, opacity: r2(a) })));
  }
  return g({}, ...kids);
}

/** Hairline leader that draws on from a to b (k 0..1), optional bend (fraction of length), anchor dot, dash. */
export function leader(o: { a: Pt; b: Pt; k?: number; bend?: number; color?: string; width?: number; dash?: string; dot?: boolean; opacity?: number }): VNode | null {
  const k = clamp(o.k ?? 1);
  if (k <= 0.001) return null;
  const col = o.color ?? mixCol(C.border, C.accent2, 0.55), pts: Pt[] = [];
  if (o.bend) for (let i = 0; i <= 24; i++) pts.push(bendPt(o.a, o.b, o.bend, (i / 24) * k));
  else pts.push(o.a, [lerp(o.a[0], o.b[0], k), lerp(o.a[1], o.b[1], k)]);
  return g({ opacity: o.opacity != null && o.opacity < 1 ? r2(o.opacity) : undefined },
    h("path", { d: polyPath(pts, false), fill: "none", stroke: col, "stroke-width": o.width ?? 1.5, "stroke-dasharray": o.dash }),
    o.dot === false ? null : h("circle", { cx: f2(o.a[0]), cy: f2(o.a[1]), r: 3.5, fill: col }));
}

/** Dashed accent2 flight trail along a thrown arc (arcPt). p0, p1, peak h px, k 0..1 drawn, ease for the spacing, opacity. */
export function arcTrail(p0: Pt, p1: Pt, peak: number, k: number, opacity = 0.5, color: string = C.accent2, e: (x: number) => number = (x) => x): VNode | null {
  if (k <= 0.001 || opacity <= 0.001) return null;
  const pts: Pt[] = [];
  for (let q = 0; q <= k + 1e-4; q += 0.04) pts.push(arcPt(p0, p1, peak, e(q)));
  if (pts.length < 2) return null;
  return h("path", { d: smoothOpen(pts), fill: "none", stroke: color, "stroke-width": 2, "stroke-dasharray": "4 10", "stroke-linecap": "round", opacity: r2(opacity) });
}

/** Hairline arrow from a toward b, drawn by k (0..1), open chevron head (reversed arrow, "link below"). */
export function arrowLine(a: Pt, b: Pt, k = 1, color: string = C.accent2, width = 2, head = 14): VNode | null {
  if (k <= 0.001) return null;
  const x = lerp(a[0], b[0], k), y = lerp(a[1], b[1], k), dir = Math.atan2(b[1] - a[1], b[0] - a[0]);
  const hx = (s: number) => x - Math.cos(dir + s) * head, hy = (s: number) => y - Math.sin(dir + s) * head;
  return g({},
    h("path", { d: `M${f2(a[0])} ${f2(a[1])}L${f2(x)} ${f2(y)}`, stroke: color, "stroke-width": width, "stroke-linecap": "round", opacity: 0.85 }),
    h("path", { d: `M${f2(hx(0.7))} ${f2(hy(0.7))}L${f2(x)} ${f2(y)}L${f2(hx(-0.7))} ${f2(hy(-0.7))}`, stroke: color, "stroke-width": width, fill: "none", "stroke-linecap": "round", "stroke-linejoin": "round" }));
}

/** conveyor belt: raised belt, moving accent dashes, two turning rollers, two legs. x0, x1, y (top), travel px (t × speed). */
export function conveyorBelt(o: { x0: number; x1: number; y: number; h?: number; travel?: number }): VNode {
  const H = o.h ?? 24, tr = o.travel ?? 0, DP = 56, ph = ((tr % DP) + DP) % DP, dashes: string[] = [];
  for (let x = o.x0 + 30 - ph + DP; x < o.x1 - 30; x += DP) dashes.push(`M${f2(x)} ${o.y + 12}h22`);
  const kids: Kid[] = [
    h("rect", { x: o.x0, y: o.y, width: o.x1 - o.x0, height: H, rx: 12, fill: C.bgRaised, stroke: C.border, "stroke-width": 1.2 }),
    h("path", { d: `M${o.x0 + 12} ${o.y}H${o.x1 - 12}`, stroke: C.text, "stroke-width": 1, opacity: 0.35 }),
    dashes.length ? h("path", { d: dashes.join(""), stroke: C.accent, "stroke-width": 2, "stroke-linecap": "round", opacity: 0.55 }) : null,
  ];
  for (const rx of [o.x0 + 12, o.x1 - 12]) {
    const a = -tr / 12;
    kids.push(h("circle", { cx: rx, cy: o.y + 12, r: 12, fill: C.bg, stroke: C.muted, "stroke-width": 1.5 }),
      h("path", { d: `M${f2(rx - 9 * Math.cos(a))} ${f2(o.y + 12 - 9 * Math.sin(a))}L${f2(rx + 9 * Math.cos(a))} ${f2(o.y + 12 + 9 * Math.sin(a))}`, stroke: C.muted, "stroke-width": 1.5 }));
  }
  for (const lx of [o.x0 + 120, o.x1 - 120]) kids.push(h("path", { d: `M${lx} ${o.y + H}V${o.y + 90}M${lx - 26} ${o.y + 90}H${lx + 26}`, stroke: C.border, "stroke-width": 1.5 }));
  return g({}, ...kids);
}
