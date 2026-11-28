// transitions.ts — scene-to-scene seams, geometric and deterministic.
// Every seam gets a transition (ClaudeAnimationBase rule 6). A hard cut is fine ONLY on action
// or as a deliberate smash cut.
//
// Each transition is a function of progress p (0 → 1) and returns:
//   out:     Look for the OUTGOING scene
//   in:      Look for the INCOMING scene
//   overlay: optional SVG VNode drawn above both (design grid)
//   cut:     p at which the incoming scene should become the visible one (for covering wipes)
// Usage: const T = seamAt(kind, seg(t, at, at + SEAM_DUR[kind])); render outgoing with T.out, incoming with T.in, then T.overlay.
// Pick kinds with seamPlan(n): vary them, never the same twice in a row (house rule).

import { h, g, VNode } from "./vnode";
import { C } from "./brand";
import { clamp, ease, easeIn, easeInOut, expoOut, hash2, houseInOut, houseOut, lerp, r2, seg } from "./core";
import { Look } from "./motion";

export type Seam = { out: Look; in: Look; overlay?: VNode | null; cut: number };
/** Optional colour overrides, so a comp with its own brand props can draw any seam in its palette. */
export type SeamColors = { accent?: string; accent2?: string; bg?: string; raised?: string };

const W = 1920, H = 1080;

/** The signature seam: a block cursor (secondary accent) sweeps across the frame, revealing the next scene behind it. */
export function caretWipe(p: number, dir: 1 | -1 = 1, o: { barW?: number; trail?: boolean; colors?: SeamColors } = {}): Seam {
  const bw = o.barW ?? 34, a2 = o.colors?.accent2 ?? C.accent2;
  const k = houseInOut(clamp(p));
  const x = dir > 0 ? lerp(-bw * 2, W + bw, k) : lerp(W + bw, -bw * 2, k);
  const pct = clamp((dir > 0 ? x + bw / 2 : W - x + bw / 2) / W) * 100;
  const inClip = dir > 0 ? `inset(0 ${r2(100 - pct)}% 0 0)` : `inset(0 0 0 ${r2(100 - pct)}%)`;
  const id = "seam-caret";
  const overlay = p <= 0 || p >= 1 ? null : g({},
    h("defs", {}, h("linearGradient", { id, x1: dir > 0 ? "1" : "0", x2: dir > 0 ? "0" : "1", y1: "0", y2: "0" },
      h("stop", { offset: "0%", "stop-color": a2, "stop-opacity": 0.35 }), h("stop", { offset: "100%", "stop-color": a2, "stop-opacity": 0 }))),
    o.trail === false ? null : h("rect", { x: r2(dir > 0 ? x - 260 : x + bw), y: 0, width: 260, height: H, fill: `url(#${id})` }),
    h("rect", { x: r2(x), y: 0, width: bw, height: H, fill: a2 }),
  );
  const outClip = dir > 0 ? `inset(0 0 0 ${r2(pct)}%)` : `inset(0 ${r2(pct)}% 0 0)`;
  return { out: p <= 0 ? {} : { clip: outClip }, in: { clip: inClip }, overlay, cut: 0 };
}

/** Terminal-cell block wipe: rounded cells fill the frame in a diagonal stagger, cut under cover, then clear. */
export function blockWipe(p: number, o: { cols?: number; seed?: number; color?: string; colors?: SeamColors } = {}): Seam {
  const cols = o.cols ?? 16, rows = Math.ceil(cols * H / W), cw = W / cols, ch = H / rows, s = o.seed ?? 4;
  const cells: VNode[] = [];
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const d = (c / cols) * 0.55 + (r / rows) * 0.25 + hash2(s, r * cols + c) * 0.2; // 0..1 delay
    const kin = expoOut(clamp((p * 2 - d * 0.8) / 0.35));
    const kout = p < 0.5 ? 0 : easeIn(clamp(((p - 0.5) * 2 - d * 0.8) / 0.35));
    const k = Math.min(kin, 1 - kout);
    if (k <= 0.01) continue;
    const sz = k, wv = cw * sz, hv = ch * sz;
    const lit = hash2(s + 9, r * cols + c) > 0.93;
    cells.push(h("rect", { x: r2(c * cw + (cw - wv) / 2), y: r2(r * ch + (ch - hv) / 2), width: r2(wv + 0.6), height: r2(hv + 0.6), rx: r2(6 * (1 - k)), fill: lit ? (o.colors?.accent2 ?? C.accent2) : (o.color ?? o.colors?.raised ?? C.bgRaised) }));
  }
  return { out: {}, in: {}, overlay: p <= 0 || p >= 1 ? null : g({}, ...cells), cut: 0.5 };
}

/** Iris that closes on a focal point, holds black, and re-opens on the next scene. */
export function irisTo(p: number, cx: number, cy: number, o: { hold?: number; colors?: SeamColors } = {}): Seam {
  const hold = o.hold ?? 0.12, a = (1 - hold) / 2;
  const R = Math.hypot(Math.max(cx, W - cx), Math.max(cy, H - cy)) + 20;
  const r = p < a ? lerp(R, 0, easeIn(p / a)) : p < a + hold ? 0 : lerp(0, R, houseOut((p - a - hold) / a));
  const ccx = p < 0.5 ? cx : W / 2, ccy = p < 0.5 ? cy : H / 2;
  const id = "seam-iris";
  const overlay = p <= 0 || p >= 1 ? null : g({},
    h("defs", {}, h("mask", { id }, h("rect", { x: 0, y: 0, width: W, height: H, fill: "#fff" }), h("circle", { cx: r2(ccx), cy: r2(ccy), r: r2(Math.max(0, r)), fill: "#000" }))),
    h("rect", { x: 0, y: 0, width: W, height: H, fill: o.colors?.bg ?? C.bg, mask: `url(#${id})` }),
    r > 2 ? h("circle", { cx: r2(ccx), cy: r2(ccy), r: r2(r), fill: "none", stroke: o.colors?.accent2 ?? C.accent2, "stroke-width": 2, opacity: 0.6 }) : null,
  );
  return { out: {}, in: {}, overlay, cut: 0.5 };
}

/** Glow push: outgoing pushes forward and blurs into a soft accent bloom; incoming settles from 96%. */
export function glowPush(p: number, colors: SeamColors = {}): Seam {
  const acc = colors.accent ?? C.accent;
  const ko = easeIn(seg(p, 0, 0.55)), ki = houseOut(seg(p, 0.4, 1));
  const bloom = Math.sin(clamp(p) * Math.PI);
  const overlay = p <= 0 || p >= 1 ? null : g({},
    h("defs", {}, h("radialGradient", { id: "seam-bloom" }, h("stop", { offset: "0%", "stop-color": acc, "stop-opacity": r2(0.55 * bloom) }), h("stop", { offset: "100%", "stop-color": acc, "stop-opacity": 0 }))),
    h("ellipse", { cx: W / 2, cy: H / 2, rx: W * 0.6, ry: H * 0.7, fill: "url(#seam-bloom)" }),
  );
  return { out: { scale: 1 + 0.08 * ko, blur: 14 * ko, opacity: 1 - ko }, in: { scale: lerp(0.96, 1, ki), blur: 10 * (1 - ki), opacity: ki }, overlay, cut: 0.5 };
}

/** Hairline scan: an accent line sweeps down; the incoming scene is revealed above it. */
export function scanReveal(p: number, colors: SeamColors = {}): Seam {
  const k = houseInOut(clamp(p)), y = lerp(-4, H + 4, k), a2 = colors.accent2 ?? C.accent2;
  const overlay = p <= 0 || p >= 1 ? null : g({},
    h("rect", { x: 0, y: r2(y - 90), width: W, height: 90, fill: a2, opacity: 0.05 }),
    h("rect", { x: 0, y: r2(y - 1), width: W, height: 2, fill: a2, opacity: 0.9 }),
  );
  return { out: { opacity: 1 - seg(p, 0.85, 1) }, in: { clip: `inset(0 0 ${r2(100 - (y / H) * 100)}% 0)` }, overlay, cut: 0 };
}

/** Slide push with a hairline gap between scenes (good for "next step" beats). */
export function slidePush(p: number, dir: 1 | -1 = 1, colors: SeamColors = {}): Seam {
  const k = houseInOut(clamp(p));
  const gap = 0;
  return { out: { x: -dir * (W + gap) * k }, in: { x: dir * (W + gap) * (1 - k) }, cut: 0, overlay: p <= 0 || p >= 1 ? null :
    h("rect", { x: r2(dir > 0 ? W * (1 - k) - 1 : W * k - 1), y: 0, width: 2, height: H, fill: colors.accent2 ?? C.accent2, opacity: 0.6 }) };
}

/** Fade through the ground colour (the quiet default). */
export function dip(p: number): Seam {
  return { out: { opacity: 1 - ease(seg(p, 0, 0.5)) }, in: { opacity: ease(seg(p, 0.5, 1)) }, cut: 0.5 };
}

/** Cross-dissolve with a slight push (for related scenes). */
export function dissolve(p: number): Seam {
  const k = easeInOut(clamp(p));
  return { out: { opacity: 1 - k, scale: 1 + 0.02 * k }, in: { opacity: k, scale: lerp(1.02, 1, k) }, cut: 0.5 };
}

export const SEAMS = { caretWipe, blockWipe, irisTo, glowPush, scanReveal, slidePush, dip, dissolve };
export type SeamKind = keyof typeof SEAMS;
/** Default seam durations (s). */
export const SEAM_DUR: Record<SeamKind, number> = { caretWipe: 0.75, blockWipe: 0.9, irisTo: 1.0, glowPush: 0.7, scanReveal: 0.8, slidePush: 0.6, dip: 0.6, dissolve: 0.6 };

// ---------- switching it up ------------------------------------------------------------
// House rule: vary the transitions. Never the same seam twice in a row, and no single seam is "the" default.
// caretWipe is in the catalogue but not in the default pool; add it to a pool on purpose if you want it.

/** The pool seamPlan draws from by default (no caretWipe, no dip). */
export const DEFAULT_SEAM_POOL: SeamKind[] = ["blockWipe", "glowPush", "scanReveal", "irisTo", "slidePush", "dissolve"];

/** n seam kinds for a clip: every kind in the pool is used before any repeats, never the same twice in a row.
 *  Deterministic for a seed. Write the result into the beat sheet ("seam" on each seam cue). */
export function seamPlan(n: number, o: { pool?: SeamKind[]; seed?: number } = {}): SeamKind[] {
  const pool = (o.pool ?? DEFAULT_SEAM_POOL).slice(), out: SeamKind[] = [];
  let round = 0;
  while (out.length < n) {
    const deck = pool.map((k, i) => ({ k, r: hash2((o.seed ?? 7) + round * 31, i) })).sort((a, b) => a.r - b.r).map((x) => x.k);
    if (out.length && deck[0] === out[out.length - 1] && deck.length > 1) deck.push(deck.shift()!);
    out.push(...deck);
    round++;
  }
  return out.slice(0, n);
}

/** One call for any seam kind. cx/cy focus the iris; dir sets the slide direction; colors override the kit palette. */
export function seamAt(kind: SeamKind, p: number, o: { cx?: number; cy?: number; dir?: 1 | -1; colors?: SeamColors; seed?: number } = {}): Seam {
  const s = seamRaw(kind, p, o);
  // Seams that cut under cover: the outgoing scene hides after the cut, the incoming one before it.
  if (s.cut > 0) return { ...s, out: p >= s.cut ? { ...s.out, opacity: 0 } : s.out, in: p < s.cut ? { ...s.in, opacity: 0 } : s.in };
  return s;
}
function seamRaw(kind: SeamKind, p: number, o: { cx?: number; cy?: number; dir?: 1 | -1; colors?: SeamColors; seed?: number }): Seam {
  const c = o.colors ?? {};
  switch (kind) {
    case "caretWipe": return caretWipe(p, o.dir ?? 1, { colors: c });
    case "blockWipe": return blockWipe(p, { seed: o.seed, colors: c });
    case "irisTo": return irisTo(p, o.cx ?? W / 2, o.cy ?? H / 2, { colors: c });
    case "glowPush": return glowPush(p, c);
    case "scanReveal": return scanReveal(p, c);
    case "slidePush": return slidePush(p, o.dir ?? 1, c);
    case "dip": return dip(p);
    default: return dissolve(p);
  }
}

/** The sound that matches each seam (library ids or variant groups). Put it on the seam cue. */
export const SEAM_SFX: Record<SeamKind, string> = {
  caretWipe: "caret-sweep", blockWipe: "cell-fill", irisTo: "whoosh-deep", glowPush: "rev-swell",
  scanReveal: "scan", slidePush: "swish", dip: "swish", dissolve: "swish",
};
