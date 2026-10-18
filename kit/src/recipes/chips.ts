// recipes/chips.ts — mono chips, tags, stamps, check/cross marks, check rows, checklist panel, question list,
// live/held badge, pause badge, check badge.
// check rows + checklist panel, question list, live/held chip + pause badge, check badge.

import { h, g, VNode } from "../vnode";
import { C, FONT } from "../brand";
import { clamp, easeIn, lerp, mixCol, r2, rgba, seg } from "../core";
import { f2, glowPool, monoWidth, place, sansWidth, Kid } from "./util";

export type ChipDot = "square" | "round" | "check" | "hollow" | "plus" | "none";

export type ChipOpts = {
  x: number; y: number; // centre (anchor "middle") or left edge (anchor "start"), vertical centre
  label: string;
  tail?: string; // second text run in the accent colour ("draft 1 · " + "feels finished")
  size?: number; // mono px (24)
  color?: string; // accent: dot + border tint (accent2)
  dot?: ChipDot;
  glow?: number; // 0..1 accent2-ish halo + stronger border
  dim?: number; // 0..1 fade text/border to muted
  fill?: string; // pill fill (C.bgRaised)
  border?: number; // 0..1 how much the border takes the accent colour (0.5)
  anchor?: "middle" | "start";
  scale?: number; opacity?: number; rot?: number;
};

/** Width in px of a monoChip with these options (for layout rows). label, tail, size, dot. */
export function chipWidth(o: Pick<ChipOpts, "label" | "tail" | "size" | "dot">): number {
  const s = o.size ?? 24, pad = s * 0.85, dotW = (o.dot ?? "square") === "none" ? 0 : s * 0.5 + 12;
  return monoWidth(o.label + (o.tail ?? ""), s) + dotW + pad * 2;
}

/** Mono pill chip with a dot / check / plus marker. See ChipOpts (x, y, label, color, dot, glow, dim, anchor). */
export function monoChip(o: ChipOpts): VNode | null {
  const s = o.size ?? 24, col = o.color ?? C.accent2, dot = o.dot ?? "square", dim = clamp(o.dim ?? 0), gl = clamp(o.glow ?? 0);
  const w = chipWidth(o), hh = Math.round(s * 1.75), pad = s * 0.85;
  const x0 = (o.anchor ?? "middle") === "middle" ? -w / 2 : 0;
  const txt = mixCol(C.text, C.muted, dim), bord = mixCol(C.border, col, Math.min(1, ((o.border ?? 0.5) + 0.4 * gl) * (1 - dim)));
  const kids: Kid[] = [];
  if (gl > 0.01) kids.push(glowPool(x0 + w / 2, 0, w * 0.75, hh * 1.4, col, 0.22 * gl));
  kids.push(h("rect", { x: f2(x0), y: f2(-hh / 2), width: f2(w), height: hh, rx: hh / 2, fill: o.fill ?? mixCol(C.bgRaised, col, 0.06 * gl), stroke: bord, "stroke-width": 1.2 + 0.4 * gl }));
  let tx = x0 + pad;
  const dk = s * 0.5, dcx = tx + dk / 2, dop = 1 - 0.5 * dim;
  if (dot === "square") kids.push(h("rect", { x: f2(tx + dk * 0.12), y: f2(-dk * 0.375), width: f2(dk * 0.75), height: f2(dk * 0.75), rx: 3, fill: col, opacity: r2(dop) }));
  else if (dot === "round") kids.push(h("circle", { cx: f2(dcx), cy: 0, r: f2(dk * 0.32), fill: col, opacity: r2(dop) }));
  else if (dot === "hollow") kids.push(h("rect", { x: f2(tx + 1), y: f2(-dk * 0.38), width: f2(dk * 0.76), height: f2(dk * 0.76), rx: 3, fill: "none", stroke: col, "stroke-width": 1.5, opacity: r2(dop) }));
  else if (dot === "check") kids.push(h("path", { d: `M${f2(tx)} 0L${f2(tx + dk * 0.35)} ${f2(dk * 0.35)}L${f2(tx + dk)} ${f2(-dk * 0.4)}`, fill: "none", stroke: col, "stroke-width": 2.4, "stroke-linecap": "round", "stroke-linejoin": "round", opacity: r2(dop) }));
  else if (dot === "plus") kids.push(h("path", { d: `M${f2(tx)} 0H${f2(tx + dk)}M${f2(dcx)} ${f2(-dk / 2)}V${f2(dk / 2)}`, stroke: col, "stroke-width": 2.2, "stroke-linecap": "round", opacity: r2(dop) }));
  if (dot !== "none") tx += dk + 12;
  kids.push(h("text", { x: f2(tx), y: f2(s * 0.34), "font-family": FONT.mono, "font-size": s, fill: txt },
    o.label, o.tail ? h("tspan", { fill: mixCol(col, C.muted, dim) }, o.tail) : null));
  return place(o.x, o.y, o, ...kids);
}

/** Slam-in motion for a stamp: scale 1.7 → 1 over `dur`, a small settle wobble, opacity in. t, at (impact time). */
export function stampLook(t: number, at: number, dur = 0.16): { scale: number; opacity: number } {
  if (t < at - dur) return { scale: 1.7, opacity: 0 };
  const k = seg(t, at - dur, at);
  const s = lerp(1.7, 1, easeIn(k)) + (t >= at ? 0.05 * Math.exp(-(t - at) * 9) * Math.cos((t - at) * 30) : 0);
  return { scale: s, opacity: seg(t, at - dur, at - dur * 0.4) };
}

export type StampOpts = { x: number; y: number; text: string; size?: number; color?: string; textColor?: string; sans?: boolean; accent?: string; accentWord?: string; rot?: number; scale?: number; opacity?: number; glow?: number; strokeW?: number; fill?: string };

/** Boxed stamp ("0", "risk", "Publishing isn't shipping."). Centre (x, y). Animate with stampLook(t, at). */
export function stamp(o: StampOpts): VNode | null {
  const s = o.size ?? 40, sans = !!o.sans, col = o.color ?? C.muted;
  const tw = sans ? sansWidth(o.text, s) : monoWidth(o.text, s);
  const pw = tw + s * (sans ? 1.2 : 0.8), ph = s * (sans ? 1.55 : 1.3);
  const words = o.accentWord ? o.text.split(o.accentWord) : null;
  const kids: Kid[] = [];
  if ((o.glow ?? 0) > 0.01) kids.push(glowPool(0, 0, pw * 0.7, ph * 1.2, o.accent ?? C.accent2, 0.35 * (o.glow ?? 0)));
  kids.push(h("rect", { x: f2(-pw / 2), y: f2(-ph / 2), width: f2(pw), height: f2(ph), rx: sans ? 18 : 8, fill: o.fill ?? (sans ? rgba(C.bg, 0.6) : "none"), stroke: col, "stroke-width": o.strokeW ?? (sans ? 3 : 2) }));
  kids.push(h("text", { x: 0, y: f2(s * 0.35), "text-anchor": "middle", "font-family": sans ? FONT.sans : FONT.mono, "font-size": s, "font-weight": 600, "letter-spacing": sans ? "-0.03em" : undefined, fill: o.textColor ?? mixCol(C.text, C.muted, 0.15) },
    words && words.length === 2 ? [words[0], h("tspan", { fill: o.accent ?? C.accent2 }, o.accentWord!), words[1]] : o.text));
  return place(o.x, o.y, { rot: o.rot ?? -6, scale: o.scale, opacity: o.opacity }, ...kids);
}

/** The boxed "0" counter stamp . Centre (x, y), scale, opacity, rot (−7). */
export const zeroStamp = (o: Omit<StampOpts, "text"> & { text?: string }): VNode | null => stamp({ text: "0", size: 40, rot: -7, color: C.muted, textColor: C.text, ...o });

/** Draw-on check mark. Centre (x, y), size px, k 0..1 draw progress, color, width. */
export function checkMark(x: number, y: number, size = 40, k = 1, color: string = C.accent2, width = 4.5): VNode | null {
  if (k <= 0.001) return null;
  const s = size / 52;
  return g({ transform: `translate(${f2(x - 26 * s)} ${f2(y - 26 * s)}) scale(${f2(s)})` },
    h("path", { d: "M14 27L23 36L39 17", pathLength: 1, "stroke-dasharray": 1, "stroke-dashoffset": f2(1 - clamp(k)), stroke: color, "stroke-width": f2(width / s), "stroke-linecap": "round", "stroke-linejoin": "round", fill: "none" }));
}

/** Draw-on cross mark (two strokes, one after the other). Centre (x, y), size, k 0..1, color, width. */
export function crossMark(x: number, y: number, size = 40, k = 1, color: string = C.accent, width = 4.5): VNode | null {
  if (k <= 0.001) return null;
  const s = size / 52;
  return g({ transform: `translate(${f2(x - 26 * s)} ${f2(y - 26 * s)}) scale(${f2(s)})` },
    h("path", { d: "M16 16L36 36", pathLength: 1, "stroke-dasharray": 1, "stroke-dashoffset": f2(1 - seg(k, 0, 0.5)), stroke: color, "stroke-width": f2(width / s), "stroke-linecap": "round", fill: "none" }),
    h("path", { d: "M36 16L16 36", pathLength: 1, "stroke-dasharray": 1, "stroke-dashoffset": f2(1 - seg(k, 0.5, 1)), stroke: color, "stroke-width": f2(width / s), "stroke-linecap": "round", fill: "none" }));
}

export type CheckRowOpts = { x: number; y: number; label: string; kind?: "check" | "cross"; k?: number; strike?: number; dim?: number; size?: number; glow?: number; opacity?: number };

/** row: hairline box + draw-on check/cross + sans label (+ strike-through). Left (x), centre (y), k, strike 0..1. */
export function checkRow(o: CheckRowOpts): VNode | null {
  const s = o.size ?? 42, box = s * 1.24, isX = o.kind === "cross", dim = clamp(o.dim ?? 0);
  const col = isX ? mixCol(C.accent, C.muted, dim) : C.accent2, tx = o.x + box + s * 0.66;
  const kids: Kid[] = [];
  if (!isX && (o.glow ?? 0.15) > 0) kids.push(glowPool(o.x + box / 2, o.y, box * 0.85, box * 0.85, C.accent2, o.glow ?? 0.2));
  kids.push(h("rect", { x: f2(o.x), y: f2(o.y - box / 2), width: f2(box), height: f2(box), rx: 12, fill: C.bgRaised, stroke: mixCol(C.border, col, 0.7), "stroke-width": 1.5 }));
  kids.push(isX ? crossMark(o.x + box / 2, o.y, box, o.k ?? 1, col) : checkMark(o.x + box / 2, o.y, box, o.k ?? 1, col));
  kids.push(h("text", { x: f2(tx), y: f2(o.y + s * 0.35), "font-family": FONT.sans, "font-size": s, "font-weight": 500, "letter-spacing": "-0.02em", fill: C.text, opacity: isX ? r2(1 - 0.45 * dim) : undefined }, o.label));
  const st = clamp(o.strike ?? 0);
  if (st > 0.001) kids.push(h("path", { d: `M${f2(tx - 4)} ${f2(o.y + s * 0.04)}H${f2(tx - 4 + (sansWidth(o.label, s) + 8) * st)}`, stroke: C.muted, "stroke-width": 2, opacity: 0.9 }));
  return g({ opacity: o.opacity != null && o.opacity < 1 ? r2(o.opacity) : undefined }, ...kids);
}

export type ChecklistOpts = { x: number; y: number; w: number; h?: number; title: string; question?: string; rows: Omit<CheckRowOpts, "x" | "y">[]; glow?: number; rule?: number; opacity?: number };

/** checklist panel: framed card, sans title, hairline rule (rule 0..1 draws it), question line, check rows. */
export function checklistPanel(o: ChecklistOpts): VNode | null {
  const gl = clamp(o.glow ?? 0), px = 60, H = o.h ?? 200 + (o.question ? 76 : 0) + o.rows.length * 84;
  const kids: Kid[] = [
    h("rect", { x: o.x, y: o.y, width: o.w, height: H, rx: 28, fill: rgba(C.bgRaised, 0.8), stroke: mixCol(C.border, C.accent2, 0.25 + 0.3 * gl), "stroke-width": 1.5 }),
    glowPool(o.x + px + 300, o.y + 80, 380, 110, C.accent2, 0.2 * gl),
    h("text", { x: o.x + px, y: o.y + 104, "font-family": FONT.sans, "font-size": 54, "font-weight": 600, "letter-spacing": "-0.03em", fill: mixCol(C.text, C.accent2, Math.min(1, gl * 1.1)) }, o.title),
    h("path", { d: `M${o.x + px} ${o.y + 140}H${f2(o.x + px + (o.w - 2 * px) * clamp(o.rule ?? 1))}`, stroke: C.border, "stroke-width": 1 }),
  ];
  let y = o.y + 140;
  if (o.question) { kids.push(h("text", { x: o.x + px, y: y + 76, "font-family": FONT.sans, "font-size": 46, "font-weight": 600, "letter-spacing": "-0.025em", fill: C.text }, o.question)); y += 76; }
  o.rows.forEach((r, i) => kids.push(checkRow({ ...r, x: o.x + px, y: y + 76 + i * 84 })));
  return g({ opacity: o.opacity != null && o.opacity < 1 ? r2(o.opacity) : undefined }, ...kids);
}

/** question list: "?" (accent) turns into "✓" (accent2) when tick > 0.5. Left (x), first row centre (y). */
export function questionList(o: { x: number; y: number; items: { text: string; tick?: number; opacity?: number; dy?: number }[]; size?: number; gap?: number }): VNode {
  const s = o.size ?? 30, gap = o.gap ?? 54;
  return g({}, ...o.items.map((it, i) => {
    const y = o.y + i * gap + (it.dy ?? 0), on = (it.tick ?? 0) > 0.5, op = it.opacity ?? 1;
    if (op <= 0.001) return null;
    return g({ opacity: op < 1 ? r2(op) : undefined },
      on ? checkMark(o.x + 15, y, s * 1.1, 1, C.accent2, 3.5) : h("text", { x: o.x + 15, y: f2(y + s * 0.35), "text-anchor": "middle", "font-family": FONT.mono, "font-size": s, fill: C.accent }, "?"),
      h("text", { x: o.x + 48, y: f2(y + s * 0.35), "font-family": FONT.mono, "font-size": s, fill: C.text }, it.text));
  }));
}

/** header chip: pulsing accent2 "live" that turns into a accent "held" pause. x, y (top-left), held 0..1, pulse 0..1. */
export function liveChip(x: number, y: number, held = 0, pulse = 1, labels: [string, string] = ["live", "held"]): VNode {
  const w = 128, hh = 34;
  return g({},
    h("rect", { x, y, width: w, height: hh, rx: 17, fill: mixCol(C.bgRaised, C.accent, 0.18 * held), stroke: held > 0.5 ? C.accent : C.border, "stroke-width": 1 }),
    held < 0.5
      ? g({ opacity: r2(1 - held * 2) }, h("circle", { cx: x + 24, cy: y + 17, r: 6, fill: C.accent2, opacity: r2(0.55 + 0.45 * pulse) }), h("text", { x: x + 40, y: y + 23, "font-family": FONT.mono, "font-size": 18, fill: C.accent2 }, labels[0]))
      : g({ opacity: r2(held * 2 - 1) }, h("rect", { x: x + 18, y: y + 10, width: 4, height: 14, rx: 1.5, fill: C.accent }), h("rect", { x: x + 26, y: y + 10, width: 4, height: 14, rx: 1.5, fill: C.accent }), h("text", { x: x + 40, y: y + 23, "font-family": FONT.mono, "font-size": 18, fill: C.text }, labels[1])));
}

/** pause badge: accent glow + ring + two bars. Centre (cx, cy), scale, opacity. */
export function pauseBadge(cx: number, cy: number, scale = 1, opacity = 1): VNode | null {
  return place(cx, cy, { scale, opacity },
    glowPool(0, 0, 150, 150, C.accent, 0.45),
    h("circle", { cx: 0, cy: 0, r: 62, fill: C.bgRaised, stroke: C.accent, "stroke-width": 2 }),
    h("rect", { x: -20, y: -24, width: 13, height: 48, rx: 4, fill: C.text }),
    h("rect", { x: 7, y: -24, width: 13, height: 48, rx: 4, fill: C.text }));
}

/** done badge: accent2 disc with an ink check. Centre (cx, cy), r, scale, opacity. */
export function checkBadge(cx: number, cy: number, r = 16, scale = 1, opacity = 1): VNode | null {
  const s = r / 16;
  return place(cx, cy, { scale: scale * s, opacity },
    h("circle", { cx: 0, cy: 0, r: 16, fill: C.accent2 }),
    h("path", { d: "M-7 0L-2 5L7 -5", fill: "none", stroke: C.bg, "stroke-width": 3, "stroke-linecap": "round", "stroke-linejoin": "round" }));
}
