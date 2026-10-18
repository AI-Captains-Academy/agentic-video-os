// recipes/graveyard.ts — arch tombstones (labelled + small), ground lines, drifting fog, motes, sky pool, the gem.
// A graveyard of abandoned things: arch tombstones (labelled + small), ground lines, drifting fog, motes,
// sky pool, the gem. Generalised: positions, sizes,
// labels and ground lines are parameters. The original file stays as it is (those clips still load it).

import { h, g, VNode } from "../vnode";
import { C, FONT } from "../brand";
import { clamp, easeOut, fbm, frac, hash, houseOut, lerp, mixCol, r2, rgba, TAU } from "../core";
import { polyPath, starPts, Pt } from "../shapes";
import { f2, glowDefs, glowUrl, Kid } from "./util";

/** Arch-topped tombstone outline (base centre at 0,0). inset > 0 → the open inner hairline. Body runs 16 px below ground. */
export function archPath(w: number, hh: number, inset = 0): string {
  const W = w / 2 - inset, top = -hh + inset, r = W;
  if (inset) return `M${f2(-W)} 4V${f2(top + r)}A${f2(r)} ${f2(r)} 0 0 1 ${f2(W)} ${f2(top + r)}V4`;
  return `M${f2(-W)} 16V${f2(top + r)}A${f2(r)} ${f2(r)} 0 0 1 ${f2(W)} ${f2(top + r)}V16Z`;
}

/** Ground clip: everything in the group is cut at line y (stones "rise out of the ground"). key, y. Use g({"clip-path": `url(#${key})`}). */
export function groundClip(key: string, y: number): VNode {
  return h("defs", {}, h("clipPath", { id: key }, h("rect", { x: -400, y: -2000, width: 2720, height: 2000 + y + 1 })));
}

export type TombOpts = {
  x: number; y: number; // base centre on the ground line
  w?: number; h?: number; lines?: string[]; lean?: number;
  rise?: number; // 0 under ground → 1 standing
  dx?: number; dy?: number; rot?: number; scale?: number; opacity?: number;
  built?: number; // 0..1 accent chip glow
  ship?: number; // 0..1 accent2 slot glow
  ring?: number; // 0..1 dashed pulse ring phase on the slot
  shipK?: number; // slot base brightness
  chip?: string | null; slot?: string | null; // labels ("built ✓", "shipped"); null hides it
};

/** Labelled tombstone : arch body + inset hairline, mono label rows, accent "built ✓" chip, empty accent2 "shipped" slot. */
export function tombstone(o: TombOpts): VNode | null {
  const W = o.w ?? 340, H = o.h ?? 330, rise = o.rise ?? 1, built = o.built ?? 0, ship = o.ship ?? 0, ring = o.ring ?? 0, lines = o.lines ?? ["side project"];
  const kids: Kid[] = [glowDefs(C.accent, 0.7), glowDefs(C.accent2, 0.5)];
  kids.push(h("path", { d: archPath(W, H), fill: C.bgRaised, stroke: C.text, "stroke-width": 1.6, "stroke-opacity": 0.72 }));
  kids.push(h("path", { d: archPath(W, H, 12), fill: "none", stroke: C.border, "stroke-width": 1.4 }));
  const slotY = -64, chipY = -126, n = lines.length, l0 = -176 - (n - 1) * 32;
  lines.forEach((ln, j) => kids.push(h("text", { x: 0, y: l0 + j * 32, "text-anchor": "middle", "font-family": FONT.mono, "font-size": 24, fill: C.text, opacity: 0.94 }, ln)));
  kids.push(h("path", { d: `M-46 ${l0 + (n - 1) * 32 + 20}H46`, stroke: C.border, "stroke-width": 1.4 }));
  if (o.chip !== null) {
    if (built > 0.001) kids.push(h("ellipse", { cx: 0, cy: chipY, rx: f2(130 + 40 * built), ry: f2(48 + 18 * built), fill: glowUrl(C.accent, 0.7), opacity: r2(built) }));
    kids.push(h("rect", { x: -74, y: chipY - 19, width: 148, height: 38, rx: 19, fill: rgba(C.accent, 0.2 + 0.32 * built), stroke: mixCol(C.accent, "#C99BF0", 0.6 * built), "stroke-width": 1.5 }));
    kids.push(h("text", { x: 0, y: chipY + 8, "text-anchor": "middle", "font-family": FONT.mono, "font-size": 22, fill: C.text }, o.chip ?? "built ✓"));
  }
  if (o.slot !== null) {
    const sa = clamp((0.62 + 0.38 * ship) * (o.shipK ?? 1));
    if (ship > 0.001) kids.push(h("ellipse", { cx: 0, cy: slotY, rx: 150, ry: 46, fill: glowUrl(C.accent2, 0.5), opacity: r2(0.5 * ship) }));
    if (ring > 0.001 && ring < 1) {
      const rs = 1 + 0.32 * easeOut(ring);
      kids.push(h("rect", { x: f2(-96 * rs), y: f2(slotY - 21 * rs), width: f2(192 * rs), height: f2(42 * rs), rx: 10, fill: "none", stroke: C.accent2, "stroke-width": 1.5, "stroke-dasharray": "7 6", opacity: r2(0.6 * (1 - ring)) }));
    }
    kids.push(h("rect", { x: -96, y: slotY - 21, width: 192, height: 42, rx: 10, fill: "none", stroke: C.accent2, "stroke-width": 1.5, "stroke-dasharray": "7 6", opacity: r2(sa) }));
    kids.push(h("text", { x: -22, y: slotY + 8, "text-anchor": "middle", "font-family": FONT.mono, "font-size": 22, fill: C.accent2, opacity: r2(sa * 0.9) }, o.slot ?? "shipped"));
    kids.push(h("rect", { x: 48, y: slotY - 11, width: 22, height: 22, rx: 4, fill: "none", stroke: C.accent2, "stroke-width": 1.4, "stroke-dasharray": "4 3", opacity: r2(sa) }));
  }
  const yUnder = (1 - rise) * (H + 12), op = o.opacity ?? 1;
  if (op <= 0.001) return null;
  return g({ transform: `translate(${f2(o.x + (o.dx ?? 0))} ${f2(o.y + yUnder + (o.dy ?? 0))}) rotate(${f2((o.lean ?? 0) + (o.rot ?? 0))}) scale(${f2(o.scale ?? 1)})`, opacity: op < 1 ? r2(op) : undefined }, ...kids);
}

/** Small far-row stone: plain, with a accent check tag (glow / glint 0..1), or a dashed ghost. Base centre (x, y). */
export function smallStone(o: { x: number; y: number; w?: number; h?: number; lean?: number; rise?: number; glint?: number; glow?: number; ghost?: boolean; dx?: number; dy?: number; rot?: number; scale?: number; opacity?: number }): VNode | null {
  const W = o.w ?? 64, H = o.h ?? 100, rise = o.rise ?? 1, gl = o.glint ?? 0, gw = o.glow ?? 0, kids: Kid[] = [];
  const tagY = -H * 0.42, tw = W * 0.46;
  if (o.ghost) kids.push(h("path", { d: archPath(W, H), fill: rgba(C.accent, 0.06), stroke: C.muted, "stroke-width": 1.3, "stroke-dasharray": "5 5" }));
  else {
    kids.push(h("path", { d: archPath(W, H), fill: C.bgRaised, stroke: C.muted, "stroke-width": 1.3, "stroke-opacity": 0.85 }));
    if (gw > 0.001) kids.push(glowDefs(C.accent, 0.7), h("ellipse", { cx: 0, cy: f2(tagY), rx: f2(tw * 1.9), ry: 22, fill: glowUrl(C.accent, 0.7), opacity: r2(0.85 * gw) }));
    const cw = Math.min(36, W * 0.6);
    kids.push(h("rect", { x: f2(-cw / 2), y: f2(tagY - 7), width: f2(cw), height: 14, rx: 7, fill: rgba(C.accent, 0.3 + 0.35 * Math.max(gl, gw)), stroke: mixCol(C.accent, "#D9B8F5", 0.8 * gl + 0.4 * gw), "stroke-width": 1.2 }));
    kids.push(h("path", { d: `M-5 ${f2(tagY)}L-1.5 ${f2(tagY + 3.5)}L5.5 ${f2(tagY - 3.5)}`, fill: "none", stroke: C.text, "stroke-width": 1.5, "stroke-linecap": "round", "stroke-linejoin": "round", opacity: 0.9 }));
    if (gl > 0.001) kids.push(h("path", { d: polyPath(starPts(cw / 2 - 1, tagY - 6, 4 + 11 * gl, 0.22, 4)), fill: C.text, opacity: r2(0.95 * gl) }));
  }
  const op = o.opacity ?? 1;
  if (op <= 0.001) return null;
  return g({ transform: `translate(${f2(o.x + (o.dx ?? 0))} ${f2(o.y + (1 - rise) * (H + 8) + (o.dy ?? 0))}) rotate(${f2((o.lean ?? 0) + (o.rot ?? 0))}) scale(${f2(o.scale ?? 1)})`, opacity: op < 1 ? r2(op) : undefined }, ...kids);
}

/** Ground: front line (draws out from cx by draw 0..1), fading strata, darker earth, optional far line. y, backY, cx, draw, back, dim, key. */
export function graveGround(o: { y: number; backY?: number; cx?: number; draw?: number; back?: number; dim?: number; key?: string }): VNode {
  const d = o.draw ?? 1, back = o.back ?? 1, dim = o.dim ?? 0, cx = o.cx ?? 960, half = cx * houseOut(d), key = o.key ?? "bkr-earth", out: Kid[] = [];
  out.push(h("defs", {}, h("linearGradient", { id: key, x1: 0, y1: 0, x2: 0, y2: 1 }, h("stop", { offset: "0%", "stop-color": C.bg, "stop-opacity": 0.55 }), h("stop", { offset: "100%", "stop-color": C.bg, "stop-opacity": 0.9 }))));
  out.push(h("rect", { x: -400, y: o.y, width: 2720, height: 600, fill: `url(#${key})`, opacity: r2(clamp(d * 3)) }));
  if (o.backY != null && back > 0.001) out.push(h("path", { d: `M-200 ${o.backY}H2120`, stroke: C.muted, "stroke-width": 1, opacity: r2(0.32 * back * (1 - 0.25 * dim)) }));
  ([[34, 0.16], [86, 0.11], [164, 0.07]] as const).forEach(([dy, a]) => out.push(h("path", { d: `M${f2(cx - half * 1.1 - 200 * d)} ${o.y + dy}H${f2(cx + half * 1.1 + 200 * d)}`, stroke: C.muted, "stroke-width": 1, opacity: r2(a * (1 - 0.25 * dim) * clamp(d * 1.5)) })));
  out.push(h("path", { d: `M${f2(cx - half - 200 * d)} ${o.y}H${f2(cx + half + 200 * d)}`, stroke: C.text, "stroke-width": 1.5, opacity: r2(0.42 * (1 - 0.2 * dim)) }));
  return g({}, ...out);
}

const FOG: number[][] = [[-22, 520, 70, 0, 14, 0.2, 0], [4, 460, 62, 620, 10, 0.17, 1], [-10, 560, 78, 1250, 16, 0.19, 0], [18, 420, 56, 1880, 12, 0.15, 1], [-30, 380, 48, 300, -7, 0.13, 0], [26, 500, 66, 980, 9, 0.16, 0], [-4, 340, 44, 1600, -9, 0.12, 1]];

/** Fog puffs drifting along a line y. t, strength, pull 0..1 (drawn toward cx), size (0.8 for a far layer), seed. */
export function fogBand(t: number, o: { y: number; strength?: number; pull?: number; cx?: number; size?: number; seed?: number }): VNode {
  const k = o.strength ?? 1, pull = o.pull ?? 0, cx = o.cx ?? 960, sz = o.size ?? 1, sd = o.seed ?? 820, span = 2920, out: Kid[] = [glowDefs(C.muted, 1), glowDefs(C.accent, 1)];
  FOG.forEach(([dy, rx, ry, x0, sp, op, vi], i) => {
    let x = ((x0 + sp * t + hash(sd) * 400) % span + span) % span - 500;
    x = lerp(x, cx, pull * 0.6);
    const y = o.y + dy * sz + fbm(t, sd + i, 0.07) * 8, br = 0.85 + 0.15 * Math.sin(t * (0.3 + 0.05 * i) + i * 1.7);
    out.push(h("ellipse", { cx: f2(x), cy: f2(y), rx: f2(rx * sz * (1 + 0.05 * Math.sin(t * 0.21 + i)) * (1 - 0.4 * pull)), ry: f2(ry * sz), fill: vi ? glowUrl(C.accent, 1) : glowUrl(C.muted, 1), opacity: r2(Math.min(1, op * 1.6 * k * br)) }));
  });
  return g({}, ...out);
}

/** Slow twinkling motes (fireflies) in a box. t, x, y, w, h, n, strength. */
export function motes(t: number, o: { x?: number; y?: number; w?: number; h?: number; n?: number; strength?: number; seed?: number } = {}): VNode {
  const X = o.x ?? 120, Y = o.y ?? 380, W = o.w ?? 1680, H = o.h ?? 470, k = o.strength ?? 1, sd = o.seed ?? 900, out: Kid[] = [];
  for (let i = 0; i < (o.n ?? 26); i++) {
    const x = X + W * hash(i * 1.37 + 9 + sd) + 60 * fbm(t, sd + i, 0.06);
    const y = Y + H * hash(i * 4.11 + 2 + sd) + 30 * fbm(t, sd + 50 + i, 0.08) - ((t * (3 + 4 * hash(i))) % 60);
    const tw = Math.pow(0.5 + 0.5 * Math.sin((t * (0.25 + 0.2 * hash(i * 3.3)) + hash(i * 7.7)) * TAU), 2);
    const r = 1.6 + 1.8 * hash(i * 6.1), col = i % 4 === 0 ? C.accent2 : C.text, a = (0.2 + 0.45 * tw) * k;
    out.push(h("circle", { cx: f2(x), cy: f2(y), r: f2(r * 3.4), fill: col, opacity: r2(a * 0.12) }), h("circle", { cx: f2(x), cy: f2(y), r: f2(r), fill: col, opacity: r2(a * 0.7) }));
  }
  return g({}, ...out);
}

/** The gem : brilliant-cut outline, hairline facets, accent2/accent glow, travelling highlight, glint. Centre (cx, cy), size, k 0..1, glow, flash. */
export function gem(t: number, cx: number, cy: number, size = 150, o: { k?: number; glow?: number; flash?: number; key?: string } = {}): VNode | null {
  const k = o.k ?? 1, glow = o.glow ?? 1, flash = o.flash ?? 0, S = size, key = o.key ?? "bkr-gem";
  if (k < 0.001) return null;
  const P = (x: number, y: number): Pt => [f2(x * S), f2(y * S)];
  const T1 = P(-0.3, -0.4), T2 = P(0.3, -0.4), M = P(0, -0.4), G1 = P(-0.6, -0.12), G2 = P(-0.21, -0.12), G3 = P(0.21, -0.12), G4 = P(0.6, -0.12), Q = P(0, 0.62);
  const L = (a: Pt, b: Pt) => `M${a[0]} ${a[1]}L${b[0]} ${b[1]}`;
  const br = 1 + 0.08 * Math.sin(t * 1.6) + 0.04 * Math.sin(t * 3.1 + 1), out: Kid[] = [glowDefs(C.accent, 0.7), glowDefs(C.accent2, 0.5)];
  out.push(h("defs", {}, h("linearGradient", { id: key, x1: 0, y1: 0, x2: 0, y2: 1 }, h("stop", { offset: "0%", "stop-color": C.accent2, "stop-opacity": 0.42 }), h("stop", { offset: "55%", "stop-color": C.accent2, "stop-opacity": 0.16 }), h("stop", { offset: "100%", "stop-color": C.accent, "stop-opacity": 0.3 }))));
  out.push(h("ellipse", { cx: 0, cy: f2(0.05 * S), rx: f2(S * 3.2 * br), ry: f2(S * 2.4 * br), fill: glowUrl(C.accent, 0.7), opacity: r2(0.55 * glow) }));
  out.push(h("ellipse", { cx: 0, cy: f2(0.05 * S), rx: f2(S * 1.7 * br), ry: f2(S * 1.4 * br), fill: glowUrl(C.accent2, 0.5), opacity: r2(Math.min(1, (0.55 + 0.45 * flash) * glow)) }));
  out.push(h("path", { d: polyPath([T1, T2, G4, Q, G1]), fill: `url(#${key})`, stroke: C.accent2, "stroke-width": 2.4, "stroke-linejoin": "round" }));
  out.push(h("path", { d: [L(G1, G4), L(T1, G2), L(G2, M), L(M, G3), L(G3, T2), L(G2, Q), L(G3, Q), L(G1, Q), L(G4, Q)].join(""), stroke: C.accent2, "stroke-width": 1.2, opacity: 0.6, fill: "none" }));
  const ph = frac(t / 2.6);
  if (ph < 0.45) { const q = ph / 0.45, hx = lerp(-0.5, 0.5, q) * S; out.push(h("path", { d: `M${f2(hx - 0.06 * S)} ${f2(-0.4 * S)}L${f2(hx + 0.08 * S)} ${f2(-0.12 * S)}`, stroke: C.text, "stroke-width": 2, opacity: r2(0.55 * Math.sin(q * Math.PI)), "stroke-linecap": "round" })); }
  const tw = Math.pow(Math.max(0, Math.sin(t * 1.9 + 0.6)), 6) + flash;
  if (tw > 0.02) out.push(h("path", { d: polyPath(starPts(T2[0], T2[1], 6 + 16 * Math.min(1, tw), 0.2, 4)), fill: C.text, opacity: r2(Math.min(1, tw)) }));
  return g({ transform: `translate(${f2(cx)} ${f2(cy)}) scale(${r2(k * 1000) / 1000})` }, ...out);
}
