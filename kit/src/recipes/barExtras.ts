// recipes/barExtras.ts — accents drawn ON TOP of opusBar (kit/src/opus/bar.ts), for the Project Bar family.
// bar = the same { x, y, w, h?, split? } you gave opusBar (x, y = left end of the centre line).
// empty-half dash + lazy pulse outline, barShots glint + coin streak, ghost ring pulse.

import { h, g, VNode } from "../vnode";
import { C } from "../brand";
import { backOutS, clamp, easeIn, easeOut, hash, houseInOut, lerp, mixCol, r2, rgba, seg } from "../core";
import { OPUS_BAR_H, OPUS_COIN_R } from "../opus/bar";
import { f2, glowPool, Kid } from "./util";

export type BarGeom = { x: number; y: number; w: number; h?: number; split?: number };

/** Useful numbers of a bar: X0 (left), XS (split), X1 (right), top, bot, hh (height). */
export function barGeom(b: BarGeom): { X0: number; XS: number; X1: number; top: number; bot: number; hh: number } {
  const hh = b.h ?? OPUS_BAR_H;
  return { X0: b.x, XS: b.x + b.w * (b.split ?? 0.5), X1: b.x + b.w, top: b.y - hh / 2, bot: b.y + hh / 2, hh };
}

/** bites out of the back half: track-coloured discs clipped to the pill + back half, hairline redrawn. bites[{ cx, top, r, k }], key. */
export function barBites(o: { bar: BarGeom; bites: { cx: number; top?: boolean; r?: number; k?: number }[]; key: string }): VNode {
  const G = barGeom(o.bar);
  const holes = o.bites.filter((b) => (b.k ?? 1) > 0).map((b) => h("circle", { cx: f2(b.cx), cy: f2(b.top !== false ? G.top - 4 : G.bot + 4), r: f2((b.r ?? 48) * (0.35 + 0.65 * easeOut(clamp(b.k ?? 1)))), fill: C.bgRaised }));
  return g({},
    h("defs", {},
      h("clipPath", { id: `${o.key}-pill` }, h("rect", { x: G.X0, y: f2(G.top), width: o.bar.w, height: G.hh, rx: G.hh / 2 })),
      h("clipPath", { id: `${o.key}-back` }, h("rect", { x: f2(G.XS + 1), y: f2(G.top - 2), width: f2(G.X1 - G.XS + 4), height: G.hh + 4 }))),
    g({ "clip-path": `url(#${o.key}-pill)` }, g({ "clip-path": `url(#${o.key}-back)` }, ...holes)),
    h("rect", { x: G.X0, y: f2(G.top), width: o.bar.w, height: G.hh, rx: G.hh / 2, fill: "none", stroke: C.border, "stroke-width": 1 }));
}

/** Mask defs that hide opusBar's back half so cliffDrop can redraw it. Wrap opusBar in g({ mask: `url(#${key}-cliff)` }). */
export function cliffMask(bar: BarGeom, key: string): VNode {
  const G = barGeom(bar);
  return h("defs", {}, h("mask", { id: `${key}-cliff`, maskUnits: "userSpaceOnUse", x: 0, y: 0, width: 4000, height: 4000 },
    h("rect", { x: -1000, y: -1000, width: 6000, height: 6000, fill: "#fff" }),
    h("rect", { x: G.XS + 1, y: G.top - 3, width: G.X1 - G.XS + 12, height: G.hh + 6, fill: "#000" })));
}

/** cliff: the back half falls (k 0..1 eased in) and tilts, grey wash, cliff face, falling bits. drop px, grey 0..1, empty 0..1 (dashed slot), age (s since start) for bits. */
export function cliffDrop(o: { bar: BarGeom; k: number; drop?: number; settle?: number; grey?: number; empty?: number; ghost?: number; age?: number }): VNode {
  const G = barGeom(o.bar), RR = G.hh / 2, ck = clamp(o.k), drop = o.drop ?? 140, greyK = clamp(o.grey ?? ck), emptyK = clamp(o.empty ?? 0);
  const dy = drop * easeIn(ck) + (o.settle ?? 0), tilt = 2.2 * easeIn(ck), GREY = mixCol(C.bgRaised, C.muted, 0.2);
  const ghostX = G.X1 - (OPUS_COIN_R + 6), ghostY = G.top - OPUS_COIN_R - 12, gp = o.ghost ?? 0;
  const seg_ = `M${G.XS} ${G.top}H${G.X1 - RR}A${RR} ${RR} 0 0 1 ${G.X1 - RR} ${G.bot}H${G.XS}Z`;
  const kids: Kid[] = [];
  if (ck > 0) {
    kids.push(h("defs", {}, h("linearGradient", { id: "bkr-cliff-wash", x1: "0", x2: "0", y1: "0", y2: "1" }, h("stop", { offset: "0%", "stop-color": C.muted, "stop-opacity": 0 }), h("stop", { offset: "100%", "stop-color": C.muted, "stop-opacity": 0.14 }))));
    kids.push(h("rect", { x: G.XS, y: G.bot, width: G.X1 - G.XS, height: f2(Math.max(0, dy - 2)), fill: "url(#bkr-cliff-wash)", opacity: r2(greyK) }));
    kids.push(h("path", { d: `M${G.XS} ${G.bot}V${f2(G.top + dy + 2)}`, stroke: C.muted, "stroke-width": 1.5, opacity: r2(0.8 * Math.min(1, ck * 3)) }));
    const a = o.age ?? 0;
    if (a > 0 && a < 0.9) for (let i = 0; i < 7; i++) {
      const x = G.XS + 10 + 40 * hash(i * 2.3) + 60 * a * (hash(i * 4.1) - 0.3), y = G.bot + 4 + 600 * a * a * (0.6 + 0.4 * hash(i * 5.9)), s = 4 + 4 * hash(i * 1.3);
      kids.push(h("rect", { x: f2(x), y: f2(y), width: f2(s), height: f2(s), rx: 1, fill: C.muted, opacity: r2(0.8 * (1 - a / 0.9)) }));
    }
  }
  kids.push(g({ transform: `translate(0 ${f2(dy)}) rotate(${f2(tilt)} ${G.XS} ${o.bar.y})` },
    h("path", { d: seg_, fill: mixCol(C.bgRaised, GREY, greyK), stroke: mixCol(C.border, C.muted, 0.55 * greyK), "stroke-width": 1 + 0.5 * greyK }),
    emptyK > 0.01 ? h("path", { d: `M${G.XS + 24} ${o.bar.y}H${G.X1 - 24}`, stroke: C.muted, "stroke-width": 1.5, "stroke-dasharray": "6 9", opacity: r2(emptyK * 0.6) }) : null,
    emptyK > 0.01 ? h("circle", { cx: f2(ghostX), cy: f2(ghostY), r: f2(OPUS_COIN_R * (1 + 0.12 * gp)), fill: "none", stroke: C.muted, "stroke-width": 1.5, "stroke-dasharray": "5 7", opacity: r2(clamp(0.75 * emptyK * (1 - 0.3 * greyK) + 0.25 * gp)) }) : null));
  return g({}, ...kids);
}

/** reversed fill: accent2 grows from the RIGHT end toward the split (k 0..1), bright head, glow pool. glow 0..1, key. */
export function reversedFill(o: { bar: BarGeom; k: number; glow?: number; key: string }): VNode | null {
  const G = barGeom(o.bar), k = clamp(o.k);
  if (k <= 0.001) return null;
  const w = (G.X1 - G.XS) * k, x0 = G.X1 - w, bg = clamp(o.glow ?? 0.3), head = k < 0.995 ? Math.min(1, (1 - k) * 6) : 0;
  return g({},
    h("defs", {},
      h("clipPath", { id: `${o.key}-rpill` }, h("rect", { x: G.X0, y: f2(G.top), width: o.bar.w, height: G.hh, rx: G.hh / 2 })),
      h("linearGradient", { id: `${o.key}-rb`, gradientUnits: "userSpaceOnUse", x1: G.XS, x2: G.X1, y1: 0, y2: 0 }, h("stop", { offset: "0%", "stop-color": C.accent2, "stop-opacity": 0.92 }), h("stop", { offset: "100%", "stop-color": C.accent2, "stop-opacity": 0.5 })),
      h("radialGradient", { id: `${o.key}-rhead` }, h("stop", { offset: "0%", "stop-color": "#F4FFD6", "stop-opacity": 0.95 }), h("stop", { offset: "100%", "stop-color": C.accent2, "stop-opacity": 0 }))),
    glowPool((x0 + G.X1) / 2, o.bar.y, w * 0.64 + 10, G.hh * (3.4 + 2.2 * bg), C.accent2, 0.07 + 0.25 * bg),
    g({ "clip-path": `url(#${o.key}-rpill)` },
      h("rect", { x: f2(x0), y: f2(G.top), width: f2(w), height: G.hh, fill: `url(#${o.key}-rb)` }),
      head > 0.01 ? h("ellipse", { cx: f2(x0), cy: o.bar.y, rx: 60, ry: 24, fill: `url(#${o.key}-rhead)`, opacity: r2(head) }) : null),
    h("path", { d: `M${f2(G.XS)} ${f2(G.top - 12)}V${f2(G.bot + 12)}`, stroke: C.text, "stroke-width": 1, opacity: 0.4 }));
}

/** heavy slab: a thicker striped accent2 slab over the back half (k 0..1 with overshoot), sag px, pulse 0..1. key. */
export function heavySlab(o: { bar: BarGeom; k: number; sag?: number; pulse?: number; key: string }): VNode | null {
  const G = barGeom(o.bar), k = backOutS(1.6)(clamp(o.k));
  if (o.k <= 0.001) return null;
  const pulse = o.pulse ?? 0, hh = G.hh + 22 * k + 4 * pulse, y = o.bar.y + (o.sag ?? 0) + 3 * pulse, top = y - hh / 2, xa = G.XS + 2, w = G.X1 - xa;
  const stripes: Kid[] = [];
  for (let x = xa - 60; x < G.X1 + 20; x += 16) stripes.push(h("path", { d: `M${f2(x)} ${f2(top + hh)}L${f2(x + hh * 0.8)} ${f2(top)}`, stroke: "#7FA81A", "stroke-width": 3, opacity: 0.55 }));
  return g({ opacity: r2(Math.min(1, k * 1.2)) },
    h("defs", {},
      h("linearGradient", { id: `${o.key}-heavy`, x1: "0", x2: "1", y1: "0", y2: "0" }, h("stop", { offset: "0%", "stop-color": C.accent2, "stop-opacity": 0.95 }), h("stop", { offset: "100%", "stop-color": "#A8D92E", "stop-opacity": 0.8 })),
      h("clipPath", { id: `${o.key}-hclip` }, h("rect", { x: f2(xa), y: f2(top), width: f2(w), height: f2(hh), rx: f2(hh / 2) }))),
    h("rect", { x: f2(xa), y: f2(top), width: f2(w), height: f2(hh), rx: f2(hh / 2), fill: `url(#${o.key}-heavy)` }),
    g({ "clip-path": `url(#${o.key}-hclip)` }, ...stripes),
    h("rect", { x: f2(xa), y: f2(top), width: f2(w), height: f2(hh), rx: f2(hh / 2), fill: "none", stroke: "#E4FF9E", "stroke-width": 1, opacity: 0.5 }));
}

/** Outline pulse around one half ("lazy" back half, empty front half). half "front"|"back", k 0..1, color, fill tint. */
export function halfOutline(o: { bar: BarGeom; half?: "front" | "back"; k: number; color?: string; tint?: number }): VNode | null {
  if (o.k <= 0.01) return null;
  const G = barGeom(o.bar), back = (o.half ?? "back") === "back", col = o.color ?? (back ? C.accent2 : C.accent);
  const x = back ? G.XS + 2 : G.X0, w = back ? G.X1 - G.XS + 4 : G.XS - G.X0;
  return h("rect", { x: f2(x), y: f2(G.top - (back ? 6 : 0)), width: f2(w), height: G.hh + (back ? 12 : 0), rx: back ? 22 : G.hh / 2, fill: o.tint ? rgba(col, o.tint * o.k) : "none", stroke: col, "stroke-width": 2, opacity: r2(Math.min(1, o.k)) });
}

/** Dashed muted hairline across an empty half (k 0..1 opacity, lit 0..1 tints it accent2). */
export function emptyDash(o: { bar: BarGeom; half?: "front" | "back"; k: number; lit?: number }): VNode | null {
  if (o.k <= 0.01) return null;
  const G = barGeom(o.bar), back = (o.half ?? "back") === "back", lit = clamp(o.lit ?? 0);
  const xa = back ? G.XS + 22 : G.X0 + 22, xb = back ? G.X1 - 22 : G.XS - 22;
  return h("path", { d: `M${f2(xa)} ${o.bar.y}H${f2(xb)}`, stroke: mixCol(C.muted, C.accent2, 0.6 * lit), "stroke-width": 1.5, "stroke-dasharray": "6 9", opacity: r2(o.k * (0.6 + 0.35 * lit)) });
}

/** A soft light running along the bar from xa to xb (k 0..1, eased), clipped to the pill. strength, color, key. */
export function barGlint(o: { bar: BarGeom; k: number; xa?: number; xb?: number; strength?: number; color?: string; key: string }): VNode | null {
  if (o.k <= 0 || o.k >= 1) return null;
  const G = barGeom(o.bar), col = o.color ?? C.accent2, gx = lerp(o.xa ?? G.X0, o.xb ?? G.X1, houseInOut(o.k)), a = Math.sin(o.k * Math.PI) * (o.strength ?? 1);
  return g({},
    h("defs", {},
      h("clipPath", { id: `${o.key}-gpill` }, h("rect", { x: G.X0, y: f2(G.top), width: o.bar.w, height: G.hh, rx: G.hh / 2 })),
      h("radialGradient", { id: `${o.key}-gl` }, h("stop", { offset: "0%", "stop-color": col === C.accent2 ? "#F4FFD6" : "#E6CCFA", "stop-opacity": 0.9 }), h("stop", { offset: "100%", "stop-color": col, "stop-opacity": 0 }))),
    g({ "clip-path": `url(#${o.key}-gpill)` }, h("ellipse", { cx: f2(gx), cy: o.bar.y, rx: 120, ry: 26, fill: `url(#${o.key}-gl)`, opacity: r2(0.9 * a) })));
}

/** Accent2 speed streaks trailing a rolling coin (no blur). Centre (cx, cy), speed 0..1, dir +1 trails right, key. */
export function coinStreak(cx: number, cy: number, speed: number, key: string, dir = 1): VNode | null {
  if (speed <= 0.05) return null;
  const len = 260 * speed, out: Kid[] = [h("defs", {}, h("linearGradient", { id: `${key}-streak`, x1: dir > 0 ? "0" : "1", x2: dir > 0 ? "1" : "0" }, h("stop", { offset: "0%", "stop-color": C.accent2, "stop-opacity": 0.55 }), h("stop", { offset: "100%", "stop-color": C.accent2, "stop-opacity": 0 })))];
  for (const [dy, w, op] of [[-14, 3, 0.7], [2, 2, 0.5], [16, 3, 0.7]] as const) {
    const x = dir > 0 ? cx + 10 : cx - 10 - len;
    out.push(h("rect", { x: f2(x), y: f2(cy + dy - w / 2), width: f2(len), height: w, rx: w / 2, fill: `url(#${key}-streak)`, opacity: r2(op * speed) }));
  }
  return g({}, ...out);
}

/** Four corner brackets that snap in around a target (k 0..1 with overshoot) and breathe. Centre (cx, cy), r half-size, t, color. */
export function lockBrackets(cx: number, cy: number, r: number, k: number, t = 0, color: string = C.accent2, arm = 16): VNode | null {
  if (k <= 0) return null;
  const e = backOutS(1.8)(clamp(k)), s = r + 26 * (1 - e) + 2 * Math.sin(t * 2.4), parts: Kid[] = [];
  for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
    const x = cx + sx * s, y = cy + sy * s;
    parts.push(h("path", { d: `M${f2(x)} ${f2(y - sy * arm)}L${f2(x)} ${f2(y)}L${f2(x - sx * arm)} ${f2(y)}`, stroke: color, "stroke-width": 2.5, fill: "none", "stroke-linecap": "round" }));
  }
  return g({ opacity: r2(seg(k, 0, 0.4)) }, ...parts);
}

/** Ghost slot that brightens on a pulse (dashed ring + faint fill). Centre (cx, cy), r, pulse 0..1, color. Pair with fx.pulseRing({ dash }) for the outward ripple. */
export function ghostRing(cx: number, cy: number, pulse: number, r: number = OPUS_COIN_R, color: string = C.text): VNode | null {
  if (pulse <= 0.01) return null;
  return h("circle", { cx: f2(cx), cy: f2(cy), r: f2(r * (1 + 0.12 * pulse)), fill: rgba(color, 0.05 * pulse), stroke: color, "stroke-width": 1.5, "stroke-dasharray": "5 7", opacity: r2(0.8 * pulse) });
}
