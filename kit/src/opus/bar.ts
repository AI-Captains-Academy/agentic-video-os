// opus/bar.ts — the Project Bar + reward coin (Shiny Object Syndrome hero visual), "opus" bakeoff build.
//
// Kept OUT of kit/src/index.ts on purpose: a parallel build owns kit/src/projectBar.ts. Import this
// file directly:  import { opusBar } from "../../../kit/src/opus/bar";
//
// The bar: a horizontal track split into a accent FRONT half (where you make the thing) and a accent2
// BACK half (where the thing becomes real), with a reward coin resting on top at position `coin.at`
// (0 = left end, 1 = right end). Every input is a plain number the caller animates from t, so the
// drawing stays a pure function of time. Reuse in S07 S10 S12 S13 S15 S18 by changing the numbers.
//
// Geometry: (x, y) is the LEFT end of the bar's centre line. No SVG filters (cheap to rasterize at
// 4K): glows are radial gradients, structure is 1 px C.border hairlines.

import { h, g, VNode } from "../vnode";
import { C } from "../brand";
import { clamp, r2, TAU } from "../core";
import { starPts, polyPath } from "../shapes";

export type OpusCoin = {
  at?: number; // 0..1 along the bar
  lift?: number; // px above the resting spot
  dx?: number; // px extra x offset (lean / overshoot)
  scale?: number;
  opacity?: number;
  spin?: number; // turns; a flip fakes a 3D coin roll via x-scale
  sq?: number; // squash (+) / stretch (−)
  glow?: number; // 0..1 extra halo
  rot?: number; // degrees; face-on roll (the star turns)
  r?: number;
};

export type OpusBarOpts = {
  x: number;
  y: number;
  w: number;
  h?: number;
  t: number;
  split?: number; // where the halves meet, 0..1
  track?: number; // track reveal 0..1 (grows from the left)
  front?: number; // accent fill 0..1 (left → split)
  back?: number; // accent2 fill 0..1 (split → right)
  frontLevel?: number; // fill strength 0..1 (dims without hiding)
  backLevel?: number;
  frontGlow?: number; // emphasis 0..1
  backGlow?: number;
  ends?: { left?: string; right?: string; k?: number }; // small mono end labels
  halves?: { front?: string; back?: string; k?: number }; // half labels (S07)
  ghost?: { at: number; k: number }; // dashed empty slot where a coin used to sit
  coin?: OpusCoin | null;
  key?: string;
};

export const OPUS_BAR_H = 36;
export const OPUS_COIN_R = 46;
const MONO = "'JetBrains Mono', ui-monospace, monospace";

/** Resting centre of a coin on the bar at position `at`. */
export function opusCoinRest(o: Pick<OpusBarOpts, "x" | "y" | "w" | "h">, at: number, r = OPUS_COIN_R): [number, number] {
  const hh = o.h ?? OPUS_BAR_H, inset = r + 6;
  return [o.x + inset + clamp(at) * (o.w - 2 * inset), o.y - hh / 2 - r - 12];
}

/** The reward coin: accent2 disc, faint ink ring, ink 4-point star, soft accent2 halo. Centre (cx, cy). */
export function opusCoin(cx: number, cy: number, o: OpusCoin & { t?: number; key?: string } = {}): VNode | null {
  const op = o.opacity ?? 1;
  if (op <= 0.001) return null;
  const r = o.r ?? OPUS_COIN_R, s = o.scale ?? 1, sq = o.sq ?? 0, glow = clamp(o.glow ?? 0), key = o.key ?? "ocoin";
  const flip = Math.cos((o.spin ?? 0) * TAU), fx = Math.max(0.05, Math.abs(flip));
  const sx = s * fx * (1 + sq * 0.5), sy = s * (1 - sq);
  const t = o.t ?? 0, breathe = 1 + 0.05 * Math.sin((t / 3.2) * TAU);
  const halo = r * (2.2 + 1.2 * glow) * breathe * s;
  return g({ opacity: r2(op) },
    h("defs", {},
      h("radialGradient", { id: `${key}-halo` }, h("stop", { offset: "0%", "stop-color": C.accent2, "stop-opacity": r2(0.3 + 0.4 * glow) }), h("stop", { offset: "100%", "stop-color": C.accent2, "stop-opacity": 0 })),
      h("radialGradient", { id: `${key}-face`, cx: "36%", cy: "32%", r: "72%" }, h("stop", { offset: "0%", "stop-color": "#E4FF9E" }), h("stop", { offset: "58%", "stop-color": C.accent2 }), h("stop", { offset: "100%", "stop-color": "#9FD022" })),
    ),
    h("circle", { cx: r2(cx), cy: r2(cy), r: r2(halo), fill: `url(#${key}-halo)` }),
    g({ transform: `translate(${r2(cx)} ${r2(cy)}) scale(${r2(sx * 1000) / 1000} ${r2(sy * 1000) / 1000}) rotate(${r2(o.rot ?? 0)})` },
      h("circle", { cx: 0, cy: 0, r, fill: `url(#${key}-face)` }),
      h("circle", { cx: 0, cy: 0, r: r2(r * 0.76), fill: "none", stroke: C.bg, "stroke-width": 2, opacity: 0.3 }),
      flip >= 0 ? h("path", { d: polyPath(starPts(0, 0, r * 0.44, 0.34, 4)), fill: C.bg, opacity: 0.8 }) : null,
    ),
  );
}

/** The Project Bar. One group; draw it on any 1920x1080 SVG layer. */
export function opusBar(o: OpusBarOpts): VNode {
  const key = o.key ?? "obar";
  const hh = o.h ?? OPUS_BAR_H, rr = hh / 2, split = o.split ?? 0.5;
  const track = clamp(o.track ?? 1), front = clamp(o.front ?? 1), back = clamp(o.back ?? 1);
  const fl = o.frontLevel ?? 1, bl = o.backLevel ?? 1, fg = clamp(o.frontGlow ?? 0), bg = clamp(o.backGlow ?? 0);
  const X0 = o.x, X1 = o.x + o.w, XS = o.x + o.w * split, top = o.y - rr, tw = o.w * track;
  const kids: (VNode | null)[] = [];

  kids.push(h("defs", {},
    h("linearGradient", { id: `${key}-f`, x1: "0", x2: "1", y1: "0", y2: "0" }, h("stop", { offset: "0%", "stop-color": C.accent, "stop-opacity": r2(0.5 * fl) }), h("stop", { offset: "100%", "stop-color": C.accent, "stop-opacity": r2(0.95 * fl) })),
    h("linearGradient", { id: `${key}-b`, x1: "0", x2: "1", y1: "0", y2: "0" }, h("stop", { offset: "0%", "stop-color": C.accent2, "stop-opacity": r2(0.92 * bl) }), h("stop", { offset: "100%", "stop-color": C.accent2, "stop-opacity": r2(0.5 * bl) })),
    h("radialGradient", { id: `${key}-fg` }, h("stop", { offset: "0%", "stop-color": C.accent, "stop-opacity": r2(0.14 + 0.36 * fg) }), h("stop", { offset: "100%", "stop-color": C.accent, "stop-opacity": 0 })),
    h("radialGradient", { id: `${key}-bg` }, h("stop", { offset: "0%", "stop-color": C.accent2, "stop-opacity": r2(0.07 + 0.25 * bg) }), h("stop", { offset: "100%", "stop-color": C.accent2, "stop-opacity": 0 })),
    h("clipPath", { id: `${key}-clip` }, h("rect", { x: r2(X0), y: r2(top), width: r2(Math.max(0, tw)), height: hh, rx: rr })),
  ));

  // glow pools under each half — emphasis lives in light, not in heavier fills
  if (front > 0.01) kids.push(h("ellipse", { cx: r2((X0 + XS) / 2), cy: r2(o.y), rx: r2((XS - X0) * 0.64), ry: r2(hh * (3.4 + 2.2 * fg)), fill: `url(#${key}-fg)`, opacity: r2(front * fl) }));
  if (back > 0.01) kids.push(h("ellipse", { cx: r2((XS + X1) / 2), cy: r2(o.y), rx: r2((X1 - XS) * 0.64), ry: r2(hh * (3.4 + 2.2 * bg)), fill: `url(#${key}-bg)`, opacity: r2(back * bl) }));

  if (track > 0.001) {
    kids.push(h("rect", { x: r2(X0), y: r2(top), width: r2(tw), height: hh, rx: rr, fill: C.bgRaised, stroke: C.border, "stroke-width": 1 }));
    kids.push(g({ "clip-path": `url(#${key}-clip)` },
      front > 0.001 ? h("rect", { x: r2(X0), y: r2(top), width: r2((XS - X0) * front), height: hh, fill: `url(#${key}-f)` }) : null,
      back > 0.001 ? h("rect", { x: r2(XS), y: r2(top), width: r2((X1 - XS) * back), height: hh, fill: `url(#${key}-b)` }) : null,
    ));
    if (tw > XS - X0) kids.push(h("path", { d: `M${r2(XS)} ${r2(top - 12)}V${r2(top + hh + 12)}`, stroke: C.text, "stroke-width": 1, opacity: 0.4 }));
    kids.push(h("path", { d: `M${r2(X0)} ${r2(top - 9)}V${r2(top + hh + 9)}`, stroke: C.border, "stroke-width": 1 }));
    if (track > 0.98) kids.push(h("path", { d: `M${r2(X1)} ${r2(top - 9)}V${r2(top + hh + 9)}`, stroke: C.border, "stroke-width": 1 }));
  }

  if (o.ends && (o.ends.k ?? 1) > 0.01) {
    const k = o.ends.k ?? 1, ly = o.y + rr + 52;
    if (o.ends.left) kids.push(h("text", { x: r2(X0), y: r2(ly), "font-family": MONO, "font-size": 28, fill: C.muted, opacity: r2(k) }, o.ends.left));
    if (o.ends.right) kids.push(h("text", { x: r2(X1), y: r2(ly), "font-family": MONO, "font-size": 28, fill: C.muted, "text-anchor": "end", opacity: r2(k) }, o.ends.right));
  }
  if (o.halves && (o.halves.k ?? 1) > 0.01) {
    const k = o.halves.k ?? 1, ly = o.y + rr + 48;
    if (o.halves.front) kids.push(h("text", { x: r2((X0 + XS) / 2), y: r2(ly), "font-family": MONO, "font-size": 24, fill: C.accent, "text-anchor": "middle", opacity: r2(k) }, o.halves.front));
    if (o.halves.back) kids.push(h("text", { x: r2((XS + X1) / 2), y: r2(ly), "font-family": MONO, "font-size": 24, fill: C.accent2, "text-anchor": "middle", opacity: r2(k) }, o.halves.back));
  }

  if (o.ghost && o.ghost.k > 0.01) {
    const [gx, gy] = opusCoinRest(o, o.ghost.at);
    kids.push(h("circle", { cx: r2(gx), cy: r2(gy), r: OPUS_COIN_R, fill: "none", stroke: C.muted, "stroke-width": 1.5, "stroke-dasharray": "5 7", opacity: r2(0.7 * o.ghost.k) }));
  }

  if (o.coin && (o.coin.opacity ?? 1) > 0.001) {
    const r = o.coin.r ?? OPUS_COIN_R, [cx0, cy] = opusCoinRest(o, o.coin.at ?? 1, r), cx = cx0 + (o.coin.dx ?? 0);
    const lift = o.coin.lift ?? 0, contact = clamp(1 - lift / 40) * (o.coin.opacity ?? 1);
    // contact: a thin accent2 light-line on the bar top under the coin (reads as "resting on" — no drop shadow)
    if (contact > 0.02) kids.push(h("ellipse", { cx: r2(cx), cy: r2(top - 1), rx: r2(r * 0.8), ry: 3, fill: C.accent2, opacity: r2(0.4 * contact) }));
    kids.push(opusCoin(cx, cy - lift + r * (o.coin.sq ?? 0), { ...o.coin, r, t: o.t, key: `${key}-coin` }));
  }
  return g({}, ...kids);
}
