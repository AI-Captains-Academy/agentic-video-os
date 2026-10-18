// recipes/counters.ts — odometer digits, segmented meter, meter panel ("cost to …" ticker), lit tile grid,
// progress bar, sparkline.
// prototype tiles, montage progress bars, "new posts" sparkline.

import { h, g, VNode } from "../vnode";
import { C, FONT } from "../brand";
import { clamp, hash, noise1, r2 } from "../core";
import { polyPath, Pt } from "../shapes";
import { f2, glowPool, monoText, Kid } from "./util";

export type OdometerOpts = { x: number; y: number; v: number; size?: number; color?: string; anchor?: "start" | "end"; cols?: number; weight?: number; sans?: boolean; lineH?: number; key: string; opacity?: number };

/** Rolling odometer. Every digit strip rolls; higher strips roll on the 9 → 0 carry. v may be fractional. (x, y) = baseline at anchor. key = clip id. */
export function odometer(o: OdometerOpts): VNode | null {
  const s = o.size ?? 40, H = Math.round(s * (o.lineH ?? 1.2)), cw = s * (o.sans ? 0.62 : 0.6), v = Math.max(0, o.v), n = Math.floor(v);
  const cols = Math.max(o.cols ?? 1, String(n).length), W = cols * cw;
  const x0 = (o.anchor ?? "end") === "end" ? o.x - W : o.x, top = o.y - s * 0.365 - H / 2;
  const strips: Kid[] = [];
  for (let j = cols - 1; j >= 0; j--) {
    const p = v / Math.pow(10, j), base = Math.floor(p) % 10;
    const roll = j === 0 ? p - Math.floor(p) : clamp((p - Math.floor(p)) * 10 - 9);
    const pos = base + roll, cx = x0 + (cols - 1 - j) * cw + cw / 2;
    const digits: Kid[] = [];
    const d0 = Math.floor(pos);
    for (let d = d0; d <= d0 + 1; d++) digits.push(h("text", { x: f2(cx), y: f2(o.y + (d - pos) * H), "text-anchor": "middle", "font-family": o.sans ? FONT.sans : FONT.mono, "font-size": s, "font-weight": o.weight ?? 500, fill: o.color ?? C.text }, String(d % 10)));
    strips.push(...digits);
  }
  return g({ opacity: o.opacity != null && o.opacity < 1 ? r2(o.opacity) : undefined },
    h("defs", {}, h("clipPath", { id: o.key }, h("rect", { x: f2(x0 - 4), y: f2(top), width: f2(W + 8), height: H }))),
    g({ "clip-path": `url(#${o.key})` }, ...strips));
}

/** Segmented meter : n hairline cells, the first `level` cells fill (fractional OK), optional accent2 shimmer cell index. x, y, w, h. */
export function segMeter(o: { x: number; y: number; w: number; h?: number; n?: number; level: number; color?: string; gap?: number; shimmer?: number }): VNode {
  const n = o.n ?? 30, H = o.h ?? 30, pitch = o.w / n, sw = pitch - (o.gap ?? 7), col = o.color ?? C.accent, kids: Kid[] = [];
  for (let i = 0; i < n; i++) {
    const lit = clamp(o.level - i), x = o.x + i * pitch;
    kids.push(h("rect", { x: f2(x), y: o.y, width: f2(sw), height: H, rx: 5, fill: "none", stroke: C.border, "stroke-width": 1 }));
    if (lit > 0.01) kids.push(h("rect", { x: f2(x), y: o.y, width: f2(sw * lit), height: H, rx: 5, fill: col, opacity: r2(0.55 + 0.4 * (i / n)) }));
  }
  if (o.shimmer != null && o.shimmer >= 0) {
    const xi = Math.floor(o.shimmer);
    for (let j = -2; j <= 2; j++) { const ii = xi + j; if (ii < 0 || ii >= n) continue; kids.push(h("rect", { x: f2(o.x + ii * pitch), y: o.y, width: f2(sw), height: H, rx: 5, fill: "none", stroke: C.accent2, "stroke-width": 1.2, opacity: r2(0.35 * (1 - Math.abs(j) / 3)) })); }
  }
  return g({}, ...kids);
}

/** ticker panel: raised panel, mono label, segMeter, right readout (text) in accent2 with a glow. Top-left (x, y), w, h. */
export function meterPanel(o: { x: number; y: number; w: number; h?: number; label: string; level: number; n?: number; readout?: string; readoutK?: number; readoutColor?: string; shimmer?: number }): VNode {
  const H = o.h ?? 120, mx0 = o.x + 32, mx1 = o.x + o.w - 320, my = o.y + 50, rk = clamp(o.readoutK ?? 1), n = o.n ?? 30;
  const rx = o.x + o.w - 34, ry = my + 30;
  return g({},
    glowPool((mx0 + mx1) / 2, my + 15, 640, 120, C.accent, 0.3 * clamp(o.level / n)),
    h("rect", { x: o.x, y: o.y, width: o.w, height: H, rx: 22, fill: C.bgRaised, stroke: C.border, "stroke-width": 1 }),
    monoText(mx0, o.y + 34, o.label, 21, C.muted),
    segMeter({ x: mx0, y: my, w: mx1 - mx0, n, level: o.level, shimmer: o.shimmer }),
    o.readout && rk > 0.01 ? glowPool(rx - 85, ry - 18, 170, 80, o.readoutColor ?? C.accent2, 0.2 * rk) : null,
    o.readout && rk > 0.01 ? h("text", { x: rx, y: ry, "text-anchor": "end", "font-family": FONT.sans, "font-weight": 600, "font-size": 54, "letter-spacing": "-1", fill: o.readoutColor ?? C.accent2, opacity: r2(rk) }, o.readout) : null,
    !o.readout || rk <= 0.01 ? h("path", { d: `M${rx - 120} ${ry - 12}H${rx}`, stroke: C.muted, "stroke-width": 6, "stroke-linecap": "round", "stroke-dasharray": "2 12", opacity: 0.6 }) : null);
}

export type TileGridOpts = { x: number; y: number; cols: number; rows: number; cell?: number; pitch?: number; lit: number; pops?: number[]; color?: string; empty?: "solid" | "dashed"; litStyle?: "fill" | "dashed"; opacity?: number; shadeSeed?: number };

/** tile grid: column-major cells; the first `lit` cells fill (varied shade). pops[i] 0..1 scales a cell up (pop on light). */
export function tileGrid(o: TileGridOpts): VNode {
  const cell = o.cell ?? 26, pitch = o.pitch ?? 34, col = o.color ?? C.accent, kids: Kid[] = [];
  for (let i = 0; i < o.cols * o.rows; i++) {
    const cx = Math.floor(i / o.rows), ry = i % o.rows, on = i < o.lit;
    const pop = on ? Math.sin(clamp(o.pops?.[i] ?? 0) * Math.PI) * 0.35 : 0, s = cell * (1 + pop), off = (cell - s) / 2;
    const x = o.x + cx * pitch + off, y = o.y + ry * pitch + off;
    if (on && (o.litStyle ?? "fill") === "fill") {
      const shade = 0.5 + 0.5 * hash(i * 7.3 + (o.shadeSeed ?? 0));
      kids.push(h("rect", { x: f2(x), y: f2(y), width: f2(s), height: f2(s), rx: 6, fill: col, "fill-opacity": r2(shade) }));
    } else {
      const dashed = on || o.empty === "dashed";
      kids.push(h("rect", { x: f2(x), y: f2(y), width: f2(s), height: f2(s), rx: 6, fill: "none", stroke: on ? C.muted : C.border, "stroke-width": on ? 1.5 : 1, "stroke-dasharray": dashed ? "4 5" : undefined, opacity: 0.6 }));
    }
  }
  return g({ opacity: o.opacity != null && o.opacity < 1 ? r2(o.opacity) : undefined }, ...kids);
}

/** Progress bar : hairline track, accent2 fill p 0..1 (min width = height), brighter when done. Top-left (x, y), w, h. */
export function progressBar(x: number, y: number, w: number, p: number, o: { h?: number; color?: string; done?: boolean; level?: number } = {}): VNode {
  const H = o.h ?? 12, pk = clamp(p);
  return g({},
    h("rect", { x, y, width: w, height: H, rx: H / 2, fill: C.bg, stroke: C.border, "stroke-width": 1 }),
    pk > 0.004 ? h("rect", { x, y, width: f2(Math.max(H, w * pk)), height: H, rx: H / 2, fill: o.color ?? C.accent2, opacity: r2(o.done ? 1 : (o.level ?? 0.6)) }) : null);
}

/** Sparkline that climbs (k 0..1 drawn), with an end dot; frozen → muted line + accent dot. x0, x1, base y, height, label. */
export function sparkline(o: { x0: number; x1: number; y: number; h?: number; k: number; frozen?: boolean; label?: string; color?: string }): VNode | null {
  if (o.k <= 0) return null;
  const H = o.h ?? 30, pts: Pt[] = [];
  for (let i = 0; i <= 40; i++) { const k = (i / 40) * clamp(o.k); pts.push([o.x0 + (o.x1 - o.x0) * k, o.y - H * (0.08 + 0.85 * k * k + 0.08 * noise1(k * 9, 3, 1))]); }
  const end = pts[pts.length - 1], col = o.color ?? C.accent;
  return g({},
    o.label ? monoText(o.x0 - 120, o.y - 6, o.label, 18, C.muted) : null,
    h("path", { d: polyPath(pts, false), fill: "none", stroke: o.frozen ? C.muted : col, "stroke-width": 2, "stroke-linejoin": "round" }),
    h("circle", { cx: f2(end[0]), cy: f2(end[1]), r: 4.5, fill: o.frozen ? col : C.text }));
}
