// recipes/paper.ts — ruled sheet with handwriting, pen, manuscript (page stack stood upright), growing page stack,
// shelf + book spines, draw-on signature.
// first draft + closing card (generalised manuscript), signature.

import { h, g, VNode } from "../vnode";
import { C, FONT } from "../brand";
import { clamp, hash, houseOut, lerp, mixCol, r2 } from "../core";
import { polyPath, Pt } from "../shapes";
import { f2, glowPool, monoWidth, place, Kid } from "./util";

/** The sheet geometry. Every paper recipe uses it, so pages, manuscripts and the stack match. */
export const PAPER = { w: 460, h: 620, lines: 9, ly0: 96, gap: 56, lx0: 46, rx: 16 } as const;

const lineLen = (k: number, i: number) => (i === PAPER.lines - 1 ? 150 + 140 * hash(k * 13 + i) : 300 + 70 * hash(k * 13 + i));
const linePts = (k: number, i: number, upto: number): Pt[] => {
  const pts: Pt[] = [], y0 = PAPER.ly0 + i * PAPER.gap;
  for (let x = 0; x <= upto; x += 6) pts.push([PAPER.lx0 + x, y0 + Math.sin(x * 0.21 + k * 3 + i) * 5 + Math.sin(x * 0.53 + i * 7) * 3 + (hash(Math.floor(x / 34) + k * 51 + i * 7) > 0.86 ? -9 : 0)]);
  return pts;
};

/** Handwriting for page k written to progress p (0..1), in sheet coords. Returns { d, tip } — tip = pen nib point. */
export function handwriting(k: number, p = 1): { d: string; tip: Pt } {
  let total = 0;
  for (let i = 0; i < PAPER.lines; i++) total += lineLen(k, i);
  let left = clamp(p) * total, tip: Pt = [PAPER.lx0, PAPER.ly0];
  const ds: string[] = [];
  for (let i = 0; i < PAPER.lines && left > 0; i++) {
    const L = lineLen(k, i), pts = linePts(k, i, Math.min(L, left));
    if (pts.length > 1) { ds.push(polyPath(pts, false)); tip = pts[pts.length - 1]; }
    left -= L;
  }
  return { d: ds.join(""), tip };
}

const RULED = Array.from({ length: PAPER.lines }, (_, i) => `M${PAPER.lx0} ${PAPER.ly0 + i * PAPER.gap + 12}H${PAPER.w - 40}`).join("");

export type SheetOpts = { x: number; y: number; page?: number | null; p?: number; scale?: number; rot?: number; opacity?: number; edge?: string; inkWidth?: number; flash?: number };

/** Ruled paper sheet with accent margin and handwriting (page seed, progress p). Top-left (x, y); rot about its centre. */
export function paperSheet(o: SheetOpts): VNode | null {
  const s = o.scale ?? 1, op = o.opacity ?? 1;
  if (op <= 0.001) return null;
  const ink = o.page == null ? null : handwriting(o.page, o.p ?? 1);
  const sw = 1 / s;
  return g({ transform: `translate(${f2(o.x)} ${f2(o.y)}) scale(${r2(s * 1000) / 1000}) rotate(${f2(o.rot ?? 0)} ${PAPER.w / 2} ${PAPER.h / 2})`, opacity: op < 1 ? r2(op) : undefined },
    h("rect", { x: 0, y: 0, width: PAPER.w, height: PAPER.h, rx: PAPER.rx, fill: C.bgRaised, stroke: o.edge ?? C.border, "stroke-width": f2(sw) }),
    h("path", { d: RULED, stroke: C.border, "stroke-width": f2(sw), opacity: 0.9 }),
    h("path", { d: `M${PAPER.lx0 - 14} 30V${PAPER.h - 30}`, stroke: C.accent, "stroke-width": f2(sw), opacity: 0.35 }),
    ink && ink.d ? h("path", { d: ink.d, fill: "none", stroke: C.text, "stroke-width": f2((o.inkWidth ?? 2.2) / Math.sqrt(s)), "stroke-linecap": "round", "stroke-linejoin": "round", opacity: 0.85 }) : null,
    (o.flash ?? 0) > 0.01 ? h("rect", { x: 0, y: 0, width: PAPER.w, height: PAPER.h, rx: PAPER.rx, fill: "none", stroke: C.accent2, "stroke-width": f2(2 * sw), opacity: r2(0.6 * (o.flash ?? 0)) }) : null);
}

/** The pen (S05/S21): hairline body, accent2 band, ink nib. (x, y) = nib tip, rot degrees (32 = writing angle), opacity, scale. */
export function pen(x: number, y: number, rot = 32, opacity = 1, scale = 1): VNode | null {
  return place(x, y, { rot, opacity, scale },
    h("path", { d: "M0 0 L-9 -30 L9 -30 Z", fill: C.text }),
    h("rect", { x: -13, y: -250, width: 26, height: 222, rx: 13, fill: C.bgRaised, stroke: C.text, "stroke-width": 2 }),
    h("rect", { x: -13, y: -70, width: 26, height: 12, fill: C.accent2 }),
    h("path", { d: "M8 -230 V-150", stroke: C.accent2, "stroke-width": 3, "stroke-linecap": "round" }));
}

export type ManuscriptOpts = { x: number; y: number; scale?: number; sx?: number; sy?: number; rot?: number; opacity?: number; page?: number; back?: number; fan?: number; label?: string; labelOpacity?: number; grey?: number; edge?: string; glow?: number };

/** Manuscript (S06/S14b/S21): the sheet stood upright with `back` page edges behind it and a mono label band. Centre-bottom (x, y). grey 0..1 = "just stopped". */
export function manuscript(o: ManuscriptOpts): VNode | null {
  const s = o.scale ?? 0.55, nb = o.back ?? 12, grey = clamp(o.grey ?? 0), PW = PAPER.w, PH = PAPER.h, sw = 0.88 / s;
  const back: Kid[] = [];
  for (let i = nb; i >= 1; i--) back.push(h("rect", { x: f2(-PW / 2 + i * 3.4 * (o.fan ?? 1)), y: -PH, width: PW, height: PH, rx: PAPER.rx, fill: C.bgRaised, stroke: i % 4 ? C.border : C.muted, "stroke-width": f2(sw), opacity: i % 4 ? 0.95 : 0.6 }));
  const lab = mixCol(C.accent2, C.muted, 0.75 * grey), edge = o.edge ?? mixCol(C.text, C.accent2, 0.5 * clamp(o.glow ?? 0));
  const kids: Kid[] = [];
  if ((o.glow ?? 0) > 0.01) kids.push(glowPool(0, -PH * s / 2, 300, 170, C.accent2, 0.15 * (o.glow ?? 0)));
  kids.push(g({ transform: `scale(${r2(s * 1000) / 1000})` }, ...back,
    h("rect", { x: -PW / 2, y: -PH, width: PW, height: PH, rx: PAPER.rx, fill: C.bgRaised, stroke: edge, "stroke-width": f2(1.1 / s), opacity: 0.97 }),
    g({ transform: `translate(${-PW / 2} ${-PH})` },
      h("path", { d: RULED, stroke: C.border, "stroke-width": f2(sw), opacity: 0.9 }),
      h("path", { d: `M${PAPER.lx0 - 14} 30V${PH - 30}`, stroke: C.accent, "stroke-width": f2(sw), opacity: 0.4 }),
      h("path", { d: handwriting(o.page ?? 199, 1).d, fill: "none", stroke: C.text, "stroke-width": f2(1.87 / s), "stroke-linecap": "round", "stroke-linejoin": "round", opacity: r2(0.8 - 0.25 * grey) }))));
  const label = o.label === undefined ? "draft 1 · 200 pp" : o.label;
  if (label && (o.labelOpacity ?? 1) > 0.01) {
    const w = monoWidth(label, 22) + 40;
    kids.push(g({ opacity: (o.labelOpacity ?? 1) < 1 ? r2(o.labelOpacity ?? 1) : undefined },
      h("rect", { x: f2(-w / 2), y: -92, width: f2(w), height: 42, rx: 8, fill: C.bg, stroke: lab, "stroke-width": 1.5 }),
      h("text", { x: 0, y: -64, "text-anchor": "middle", "font-family": FONT.mono, "font-size": 22, fill: lab }, label)));
  }
  return place(o.x, o.y, { rot: o.rot, sx: o.sx, sy: o.sy, opacity: o.opacity }, ...kids);
}

/** growing page stack: block whose thickness = depth px (0..96), page-edge hairlines, top sheet with handwriting. Base sheet top-left (x, y). accent2 0..1 edge glow. */
export function pageStack(o: { x: number; y: number; depth: number; page?: number; accent2: number; scale?: number }): VNode {
  const PW = PAPER.w, PH = PAPER.h, d = Math.max(0, o.depth), accent2 = clamp(o.accent2 ?? 0);
  const top = { x: o.x - d * 0.35, y: o.y - d }, kids: Kid[] = [];
  if (accent2 > 0) kids.push(glowPool(o.x + PW / 2, o.y + PH / 2, 380, 440, C.accent2, 0.14 * accent2));
  if (d > 0.5) {
    kids.push(h("path", { d: `M${f2(top.x + PW)} ${f2(top.y + 16)}L${f2(o.x + PW)} ${f2(o.y + 16)}V${f2(o.y + PH)}L${f2(top.x + PW)} ${f2(top.y + PH)}Z`, fill: C.bgRaised, stroke: C.border, "stroke-width": 1 }));
    kids.push(h("path", { d: `M${f2(top.x + 16)} ${f2(top.y + PH)}L${f2(o.x + 16)} ${f2(o.y + PH)}H${f2(o.x + PW)}L${f2(top.x + PW)} ${f2(top.y + PH)}Z`, fill: C.bgRaised, stroke: C.border, "stroke-width": 1 }));
    const edges = Math.min(36, Math.round(d / 2.6));
    for (let i = 1; i < edges; i++) {
      const u = i / edges, ex = lerp(top.x, o.x, u), ey = lerp(top.y, o.y, u), j = 2 * (hash(i * 3.3) - 0.5);
      kids.push(h("path", { d: `M${f2(ex + 18 + j)} ${f2(ey + PH)}H${f2(ex + PW + j)}V${f2(ey + 18)}`, fill: "none", stroke: i % 4 ? C.border : C.muted, "stroke-width": 1, opacity: i % 4 ? 0.9 : 0.5 }));
    }
  }
  kids.push(paperSheet({ x: top.x, y: top.y, page: o.page ?? 199, p: 1, edge: mixCol(C.border, C.accent2, accent2) }));
  return o.scale && o.scale !== 1 ? g({ transform: `translate(${f2(o.x)} ${f2(o.y)}) scale(${r2(o.scale)}) translate(${f2(-o.x)} ${f2(-o.y)})` }, ...kids) : g({}, ...kids);
}

/** shelf: raised board (draws left → right by k), top hairline, two L brackets. x0, x1, y = board top, k 0..1. */
export function shelf(x0: number, x1: number, y: number, k = 1): VNode {
  const xe = lerp(x0, x1, houseOut(clamp(k))), mid = (x0 + x1) / 2, kids: Kid[] = [];
  kids.push(h("rect", { x: x0, y, width: f2(Math.max(0, xe - x0)), height: 22, rx: 4, fill: C.bgRaised, stroke: C.border, "stroke-width": 1 }));
  kids.push(h("path", { d: `M${x0} ${y}H${f2(xe)}`, stroke: C.text, "stroke-width": 1, opacity: 0.35 }));
  if (k > 0.98) for (const bx of [x0 + 70, x1 - 70]) kids.push(h("path", { d: `M${bx} ${y + 22}V${y + 80}H${bx + (bx < mid ? 40 : -40)}`, fill: "none", stroke: C.border, "stroke-width": 1.5 }));
  return g({}, ...kids);
}

/** Book spine standing on a shelf. Centre-bottom (x, y), height, width, accent 0..1 accent edge, rot, opacity. */
export function spine(x: number, y: number, hh: number, w: number, accent = 0, rot = 0, opacity = 1): VNode | null {
  return place(x, y, { rot, opacity },
    h("rect", { x: -w / 2, y: -hh, width: w, height: hh, rx: 6, fill: C.bgRaised, stroke: mixCol(C.border, C.accent, 0.5 * accent), "stroke-width": 1.5 }),
    h("path", { d: `M${-w / 2 + 10} ${-hh + 30}H${w / 2 - 10}M${-w / 2 + 10} ${-hh + 42}H${w / 2 - 22}`, stroke: C.muted, "stroke-width": 1, opacity: 0.5 }));
}

const SIG = "M0 34 C 14 6, 30 4, 34 26 S 40 52, 58 30 S 84 -2, 96 22 S 104 50, 124 34 S 150 8, 166 24 S 182 46, 204 30 S 236 12, 252 26 S 280 40, 300 22";

/** signature: "×" mark, hairline sign line, accent2 hand-signed stroke that draws on. Left (x), line (y), line k 0..1, ink k 0..1. */
export function signature(x: number, y: number, lineK = 1, inkK = 1, w = 320, color: string = C.accent2): VNode {
  return g({},
    lineK > 0 ? h("path", { d: `M${x} ${y}H${f2(x + w * clamp(lineK))}`, stroke: C.muted, "stroke-width": 1.5 }) : null,
    lineK > 0 ? h("text", { x: x - 34, y: y - 4, "font-family": FONT.mono, "font-size": 26, fill: C.muted, opacity: r2(clamp(lineK)) }, "×") : null,
    inkK > 0 ? g({ transform: `translate(${x + 10} ${y - 46}) scale(${r2((w - 20) / 300)} 1)` },
      h("path", { d: SIG, pathLength: 1, "stroke-dasharray": 1, "stroke-dashoffset": f2(1 - clamp(inkK)), stroke: color, "stroke-width": 3.2, "stroke-linecap": "round", "stroke-linejoin": "round", fill: "none", opacity: 0.95 })) : null);
}
