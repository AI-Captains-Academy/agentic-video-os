// recipes/props.ts — small objects and glyphs: push pin, hard hat, line icons (book, play, feed, cycle, bolt,
// chip, arrow-down).

import { h, g, VNode } from "../vnode";
import { C } from "../brand";
import { mixCol } from "../core";
import { place } from "./util";

const toneLt = mixCol(C.accent2, "#FFFFFF", 0.42), toneDk = mixCol(C.accent2, "#000000", 0.18);

/** Front-on push pin: accent2 head, hairline needle. (x, y) = needle tip, rot (−16), opacity, scale, key (gradient id). */
export function pushPin(x: number, y: number, rot = -16, opacity = 1, scale = 1, key = "bkr-pin"): VNode | null {
  return place(x, y, { rot, opacity, scale },
    h("defs", {}, h("radialGradient", { id: key, cx: "35%", cy: "30%", r: "70%" }, h("stop", { offset: "0%", "stop-color": toneLt }), h("stop", { offset: "100%", "stop-color": C.accent2 }))),
    h("path", { d: "M0 0V-20", stroke: C.text, "stroke-width": 2, "stroke-linecap": "round", opacity: 0.8 }),
    h("ellipse", { cx: 0, cy: -21, rx: 11, ry: 3.5, fill: toneDk }),
    h("rect", { x: -6, y: -36, width: 12, height: 15, rx: 3, fill: C.accent2 }),
    h("circle", { cx: 0, cy: -42, r: 13, fill: `url(#${key})` }));
}

/** hard hat (accent2, geometric). (x, y) = bottom centre of the brim, rot, opacity, scale, key. */
export function hardHat(x: number, y: number, rot = 0, opacity = 1, scale = 1, key = "bkr-hat"): VNode | null {
  return place(x, y, { rot, opacity, scale },
    h("defs", {}, h("linearGradient", { id: key, x1: "0", y1: "0", x2: "0.3", y2: "1" }, h("stop", { offset: "0%", "stop-color": toneLt }), h("stop", { offset: "100%", "stop-color": toneDk }))),
    h("path", { d: "M-62 -14 C-62 -78 62 -78 62 -14 Z", fill: `url(#${key})` }),
    h("rect", { x: -9, y: -72, width: 18, height: 58, rx: 6, fill: toneLt, opacity: 0.8 }),
    h("rect", { x: -86, y: -16, width: 172, height: 16, rx: 8, fill: C.accent2 }),
    h("path", { d: "M-80 -16H80", stroke: C.bg, "stroke-width": 1.5, opacity: 0.35 }));
}

export type IconKind = "book" | "play" | "feed" | "cycle" | "bolt" | "chip" | "arrow-down" | "check" | "cross";

/** Line icon on a 56 px grid. kind, centre (x, y), size px, color. Geometric, hairline, no logos. */
export function icon(kind: IconKind, x: number, y: number, size = 56, color: string = C.accent): VNode | null {
  const s = size / 56, sw = 2.2;
  const body = (() => {
    switch (kind) {
      case "book": return [h("rect", { x: -15, y: -18, width: 30, height: 36, rx: 3, fill: "none", stroke: color, "stroke-width": sw }), h("path", { d: "M-8 -18V18", stroke: color, "stroke-width": sw }), h("path", { d: "M-3 -8H9M-3 -1H7", stroke: C.muted, "stroke-width": 2 })];
      case "play": return [h("circle", { cx: 0, cy: 0, r: 17, fill: "none", stroke: color, "stroke-width": sw }), h("path", { d: "M-4 -8L8 0L-4 8Z", fill: color })];
      case "feed": return [h("path", { d: "M-14 -9H14", stroke: color, "stroke-width": 3, "stroke-linecap": "round" }), h("path", { d: "M-14 0H8M-14 9H11", stroke: C.muted, "stroke-width": 3, "stroke-linecap": "round" })];
      case "cycle": return [h("circle", { cx: 0, cy: 0, r: 19, fill: "none", stroke: color, "stroke-width": sw, "stroke-dasharray": "90 30" }), h("path", { d: "M15 -14L19 -5L10 -5Z", fill: color }), h("circle", { cx: 0, cy: 0, r: 4, fill: C.text })];
      case "bolt": return [h("path", { d: "M4 -22L-14 3H-1L-5 22L14 -5H1Z", fill: "none", stroke: color, "stroke-width": sw, "stroke-linejoin": "round" }), h("path", { d: "M4 -22L-14 3H-1Z", fill: color, opacity: 0.45 })];
      case "chip": return [h("rect", { x: -16, y: -16, width: 32, height: 32, rx: 6, fill: "none", stroke: color, "stroke-width": sw }), h("rect", { x: -7, y: -7, width: 14, height: 14, rx: 3, fill: color, opacity: 0.6 }), h("path", { d: "M-8 -16V-22M0 -16V-22M8 -16V-22M-8 16V22M0 16V22M8 16V22M-16 -8H-22M-16 0H-22M-16 8H-22M16 -8H22M16 0H22M16 8H22", stroke: C.muted, "stroke-width": 2, "stroke-linecap": "round" })];
      case "arrow-down": return [h("path", { d: "M0 -14V12M-9 3L0 12L9 3", stroke: color, "stroke-width": 2.6, "stroke-linecap": "round", "stroke-linejoin": "round", fill: "none" })];
      case "check": return [h("path", { d: "M-12 1L-3 10L13 -9", stroke: color, "stroke-width": 3.5, "stroke-linecap": "round", "stroke-linejoin": "round", fill: "none" })];
      case "cross": return [h("path", { d: "M-10 -10L10 10M10 -10L-10 10", stroke: color, "stroke-width": 3.5, "stroke-linecap": "round", fill: "none" })];
    }
  })();
  return g({ transform: `translate(${x} ${y}) scale(${Math.round(s * 1000) / 1000})` }, ...body);
}
