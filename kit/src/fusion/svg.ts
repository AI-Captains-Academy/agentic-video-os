// fusion/svg.ts — translate a kit drawing (VNode SVG tree, 1920×1080 design px) into Fusion tools.
//
//   rect / circle / ellipse      → sRectangle / sEllipse (fill and stroke are two shapes)
//   line / polyline / polygon / path → sPolygon (curves and arcs are flattened to straight points)
//   text (+ tspan runs)          → one Text+ per run
//   fill="url(#radialGradient)"  → glow: a radial-gradient Background squashed to the ellipse by a Transform
//   g transform / opacity        → baked into each element (opacity multiplies; overlap inside a faded group differs a little)
//
// Shapes that follow each other in draw order share one sMerge → sRender. Each text, glow, and shape run is one
// layer, merged in draw order over a transparent full-frame base, so the stacking is the same as the SVG.
// Anything the translator cannot do goes into `warnings` (clip paths, filters, dashes, holes, unknown tags).

import type { VNode } from "../vnode";
import { monoWidth } from "../recipes/util";
import { INTER_ADVANCE } from "./interMetrics";
import { Frame, Tool, merge, radialGlow, sEllipse, sMerge, sPolygon, sRectangle, sRender, textPlus, ShapeStyle } from "./tools";
import { center, charSpacing, corner, len, parseColor, RGBA, shapeXY, textSize } from "./units";
import type { FuLife } from "./life";
import type { MovieLayer } from "./layer";

/** Width in px of an Inter string (measured advances, kerning ignored). weight 400/500/600/700, letter-spacing in em. */
export function interWidth(s: string, size: number, weight = 400, lsEm = 0): number {
  const w = weight >= 700 ? 700 : weight >= 600 ? 600 : weight >= 500 ? 500 : 400, adv = INTER_ADVANCE[w];
  let e = 0;
  for (const ch of s) e += adv[ch] ?? 0.55;
  return (e + lsEm * [...s].length) * size;
}

// ---------- affine matrices ([a b c d e f], SVG order) ----------------------------------
export type Mat = [number, number, number, number, number, number];
export const IDENT: Mat = [1, 0, 0, 1, 0, 0];
export const mul = (m: Mat, n: Mat): Mat => [
  m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1],
  m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3],
  m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5],
];
const ap = (m: Mat, x: number, y: number): [number, number] => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];

/** Parse an SVG transform attribute. Skew is not supported (reported). */
export function parseTransform(s: string, warn: (w: string) => void = () => {}): Mat {
  let m: Mat = IDENT;
  const re = /(matrix|translate|scale|rotate|skewX|skewY)\s*\(([^)]*)\)/g;
  let r: RegExpExecArray | null;
  while ((r = re.exec(s))) {
    const a = r[2].split(/[\s,]+/).filter(Boolean).map(Number);
    let n: Mat = IDENT;
    if (r[1] === "matrix") n = a.slice(0, 6) as Mat;
    else if (r[1] === "translate") n = [1, 0, 0, 1, a[0] ?? 0, a[1] ?? 0];
    else if (r[1] === "scale") n = [a[0], 0, 0, a[1] ?? a[0], 0, 0];
    else if (r[1] === "rotate") {
      const t = ((a[0] ?? 0) * Math.PI) / 180, c = Math.cos(t), sn = Math.sin(t), cx = a[1] ?? 0, cy = a[2] ?? 0;
      n = mul(mul([1, 0, 0, 1, cx, cy], [c, sn, -sn, c, 0, 0]), [1, 0, 0, 1, -cx, -cy]);
    } else warn(`transform ${r[1]} is not supported (ignored)`);
    m = mul(m, n);
  }
  return m;
}

/** Split a matrix into scale, rotation (degrees, SVG clockwise) and a uniform stroke scale. */
const decompose = (m: Mat) => {
  const sx = Math.hypot(m[0], m[1]), det = m[0] * m[3] - m[1] * m[2], sy = sx ? det / sx : Math.hypot(m[2], m[3]);
  return { sx, sy, rot: (Math.atan2(m[1], m[0]) * 180) / Math.PI, k: Math.sqrt(Math.abs(det)) };
};

// ---------- path data → point lists ------------------------------------------------------
type Sub = { pts: [number, number][]; closed: boolean };

const segN = (l: number) => Math.max(4, Math.min(48, Math.ceil(l / 8)));

function arcPts(x1: number, y1: number, rx: number, ry: number, phi: number, fa: number, fs: number, x2: number, y2: number): [number, number][] {
  if (!rx || !ry) return [[x2, y2]];
  rx = Math.abs(rx); ry = Math.abs(ry);
  const p = (phi * Math.PI) / 180, cp = Math.cos(p), sp = Math.sin(p);
  const dx = (x1 - x2) / 2, dy = (y1 - y2) / 2, x1p = cp * dx + sp * dy, y1p = -sp * dx + cp * dy;
  const lam = (x1p * x1p) / (rx * rx) + (y1p * y1p) / (ry * ry);
  if (lam > 1) { rx *= Math.sqrt(lam); ry *= Math.sqrt(lam); }
  const num = rx * rx * ry * ry - rx * rx * y1p * y1p - ry * ry * x1p * x1p, den = rx * rx * y1p * y1p + ry * ry * x1p * x1p;
  const co = (fa === fs ? -1 : 1) * Math.sqrt(Math.max(0, num / den));
  const cxp = (co * rx * y1p) / ry, cyp = (-co * ry * x1p) / rx;
  const cx = cp * cxp - sp * cyp + (x1 + x2) / 2, cy = sp * cxp + cp * cyp + (y1 + y2) / 2;
  const ang = (ux: number, uy: number, vx: number, vy: number) => Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy);
  const t1 = ang(1, 0, (x1p - cxp) / rx, (y1p - cyp) / ry);
  let dt = ang((x1p - cxp) / rx, (y1p - cyp) / ry, (-x1p - cxp) / rx, (-y1p - cyp) / ry);
  if (!fs && dt > 0) dt -= 2 * Math.PI; else if (fs && dt < 0) dt += 2 * Math.PI;
  const n = segN(Math.abs(dt) * Math.max(rx, ry)), out: [number, number][] = [];
  for (let i = 1; i <= n; i++) {
    const t = t1 + (dt * i) / n;
    out.push([cx + rx * Math.cos(t) * cp - ry * Math.sin(t) * sp, cy + rx * Math.cos(t) * sp + ry * Math.sin(t) * cp]);
  }
  return out;
}

/** Path data → subpaths of points (design px). Curves and arcs are flattened. */
export function pathPoints(d: string): Sub[] {
  const tok = d.match(/[MmLlHhVvCcSsQqTtAaZz]|[-+]?(?:\d*\.\d+|\d+\.?\d*)(?:[eE][-+]?\d+)?/g) ?? [];
  const subs: Sub[] = [];
  let i = 0, cmd = "", x = 0, y = 0, sx = 0, sy = 0, cur: Sub | null = null;
  let lc: [number, number] | null = null, lq: [number, number] | null = null; // last control points (S, T)
  const num = () => Number(tok[i++]);
  const isNum = () => i < tok.length && !/^[A-Za-z]$/.test(tok[i]);
  const add = (p: [number, number]) => { if (!cur) { cur = { pts: [[x, y]], closed: false }; subs.push(cur); } cur.pts.push(p); };
  const cubic = (c1: [number, number], c2: [number, number], e: [number, number]) => {
    const n = segN(Math.hypot(c1[0] - x, c1[1] - y) + Math.hypot(c2[0] - c1[0], c2[1] - c1[1]) + Math.hypot(e[0] - c2[0], e[1] - c2[1]));
    const x0 = x, y0 = y;
    for (let k = 1; k <= n; k++) {
      const t = k / n, u = 1 - t;
      add([u * u * u * x0 + 3 * u * u * t * c1[0] + 3 * u * t * t * c2[0] + t * t * t * e[0], u * u * u * y0 + 3 * u * u * t * c1[1] + 3 * u * t * t * c2[1] + t * t * t * e[1]]);
    }
  };
  while (i < tok.length) {
    if (!isNum()) cmd = tok[i++];
    const rel = cmd === cmd.toLowerCase(), C = cmd.toUpperCase();
    const ox = rel ? x : 0, oy = rel ? y : 0;
    if (C === "Z") {
      if (cur) { (cur as Sub).closed = true; x = sx; y = sy; }
      cur = null; lc = lq = null;
      continue;
    }
    if (C === "M") {
      x = ox + num(); y = oy + num(); sx = x; sy = y;
      cur = { pts: [[x, y]], closed: false }; subs.push(cur);
      cmd = rel ? "l" : "L"; lc = lq = null;
    } else if (C === "L") { const p: [number, number] = [ox + num(), oy + num()]; add(p); [x, y] = p; lc = lq = null; }
    else if (C === "H") { const p: [number, number] = [ox + num(), y]; add(p); x = p[0]; lc = lq = null; }
    else if (C === "V") { const p: [number, number] = [x, oy + num()]; add(p); y = p[1]; lc = lq = null; }
    else if (C === "C" || C === "S") {
      const c1: [number, number] = C === "C" ? [ox + num(), oy + num()] : lc ? [2 * x - lc[0], 2 * y - lc[1]] : [x, y];
      const c2: [number, number] = [ox + num(), oy + num()], e: [number, number] = [ox + num(), oy + num()];
      cubic(c1, c2, e); [x, y] = e; lc = c2; lq = null;
    } else if (C === "Q" || C === "T") {
      const q: [number, number] = C === "Q" ? [ox + num(), oy + num()] : lq ? [2 * x - lq[0], 2 * y - lq[1]] : [x, y];
      const e: [number, number] = [ox + num(), oy + num()];
      cubic([x + (2 / 3) * (q[0] - x), y + (2 / 3) * (q[1] - y)], [e[0] + (2 / 3) * (q[0] - e[0]), e[1] + (2 / 3) * (q[1] - e[1])], e);
      [x, y] = e; lq = q; lc = null;
    } else if (C === "A") {
      const rx = num(), ry = num(), phi = num(), fa = num(), fs = num(), e: [number, number] = [ox + num(), oy + num()];
      for (const p of arcPts(x, y, rx, ry, phi, fa, fs, e[0], e[1])) add(p);
      [x, y] = e; lc = lq = null;
    } else break; // unknown command: stop
  }
  return subs.filter((s) => s.pts.length > 1);
}

/**
 * Split a polyline into SVG dashes (M3; sPolygon has no dash input). dashes = the dasharray (an odd list repeats
 * twice, like SVG), offset = stroke-dashoffset. The pattern restarts on each subpath. Returns open polylines.
 */
export function dashSplit(pts: [number, number][], closed: boolean, dashes: number[], offset = 0): [number, number][][] {
  const pat = dashes.length % 2 ? [...dashes, ...dashes] : dashes, P = pat.reduce((s, x) => s + x, 0);
  if (!(P > 0) || pat.some((x) => x < 0)) return [pts];
  const path = closed ? [...pts, pts[0]] : pts;
  let pos = ((offset % P) + P) % P, i = 0;
  while (pos >= pat[i]) { pos -= pat[i]; i = (i + 1) % pat.length; }
  let on = i % 2 === 0, left = pat[i] - pos;
  const out: [number, number][][] = [];
  let cur: [number, number][] | null = on ? [path[0]] : null;
  for (let k = 1; k < path.length; k++) {
    let [ax, ay] = path[k - 1];
    const [bx, by] = path[k];
    let seg = Math.hypot(bx - ax, by - ay);
    while (seg > 1e-9) {
      const step = Math.min(seg, left), u = step / seg, px = ax + (bx - ax) * u, py = ay + (by - ay) * u;
      if (on) cur!.push([px, py]);
      seg -= step; left -= step; ax = px; ay = py;
      if (left <= 1e-9) {
        if (on && cur) { out.push(cur); cur = null; }
        i = (i + 1) % pat.length; on = i % 2 === 0; left = pat[i];
        if (on) cur = [[ax, ay]];
      }
    }
  }
  if (cur && cur.length > 1) out.push(cur);
  return out.filter((d) => d.length > 1);
}

/** The outline of an SVG rect (with rx) / ellipse as points, starting where SVG starts its dash pattern. */
function outlinePts(kind: "rect" | "ellipse", cx: number, cy: number, w: number, h: number, rx: number): [number, number][] {
  if (kind === "ellipse") {
    const a = w / 2, b = h / 2, nSeg = Math.max(24, Math.min(160, Math.ceil((Math.PI * (a + b)) / 6)));
    return Array.from({ length: nSeg }, (_, i) => [cx + a * Math.cos((i / nSeg) * 2 * Math.PI), cy + b * Math.sin((i / nSeg) * 2 * Math.PI)] as [number, number]);
  }
  const x = cx - w / 2, y = cy - h / 2, r = Math.max(0, Math.min(rx, w / 2, h / 2)), out: [number, number][] = [];
  const arc = (ox: number, oy: number, a0: number) => { if (!r) { out.push([ox, oy]); return; } for (let i = 0; i <= 8; i++) { const a = a0 + (i / 8) * (Math.PI / 2); out.push([ox + r * Math.cos(a), oy + r * Math.sin(a)]); } };
  out.push([x + r, y]);
  arc(x + w - r, y + r, -Math.PI / 2);
  arc(x + w - r, y + h - r, 0);
  arc(x + r, y + h - r, Math.PI / 2);
  arc(x + r, y + r, Math.PI);
  return out;
}

// ---------- the walk ----------------------------------------------------------------------
type Ctx = {
  m: Mat;
  opacity: number;
  a: Record<string, string>; // inherited presentation attributes
};

const INHERIT = ["fill", "stroke", "stroke-width", "fill-opacity", "stroke-opacity", "stroke-linecap", "stroke-linejoin", "font-family", "font-size", "font-weight", "text-anchor", "letter-spacing", "stroke-dasharray", "stroke-dashoffset"];

/** Text+ font for a CSS font-family + weight. Only names proven to render in Resolve (docs/FUSION.md). */
export function fusionFont(family: string | undefined, weight: string | number | undefined, warn: (w: string) => void = () => {}): { font: string; style: string; mono: boolean } {
  const fam = (family ?? "").toLowerCase(), w = Number(weight ?? 400) || (String(weight) === "bold" ? 700 : 400);
  const mono = /mono|monospace|menlo|courier/.test(fam);
  if (/fraunces|serif/.test(fam) && !/sans/.test(fam)) warn("serif text (Fraunces) is drawn in Inter");
  if (mono) return { font: "JetBrains Mono", style: w >= 600 ? "SemiBold" : w >= 500 ? "Medium" : "Regular", mono };
  return { font: "Inter", style: w >= 700 ? "Bold" : w >= 600 ? "SemiBold" : w >= 500 ? "Medium" : "Regular", mono };
}

/** Fonts measured to render (an unknown name fails the whole render job). */
export const PROVEN_FONTS: Record<string, string[]> = {
  "JetBrains Mono": ["Regular", "Medium", "SemiBold"],
  Inter: ["Regular", "Medium", "SemiBold", "Bold"],
};

/** sPolygon / sRectangle CapStyle and JoinStyle. */
export const CAP: Record<string, number> = { butt: 0, round: 1, square: 2 }; // measured M1
export const JOIN: Record<string, number> = { miter: 0, round: 1, bevel: 2 };

export type Layer =
  | { kind: "shape"; tool: Tool }
  // pub false = not published as a generic "Text N" (recipe ports publish their own). blend = Merge Blend (Lua).
  | { kind: "text"; tool: Tool; text: string; pub?: false; blend?: string }
  // An image made of several tools (a glow, a moved sub-drawing); `out` is the last one.
  | { kind: "glow"; tools: Tool[]; out: string; blend?: string }
  // A tool that is in the group but not drawn (a text source that expressions read).
  | { kind: "aux"; tool: Tool }
  // A subtree marked with fusion life(): its layers follow until the matching "close". bbox is filled at the close.
  | { kind: "open"; life: Partial<FuLife>; bbox: [number, number, number, number] }
  | { kind: "close" }
  // A baked movie (from fusion movieLayer()): toFusion builds its TimeStretcher / Transform / merge.
  | { kind: "movie"; spec: MovieLayer };

export type Translated = {
  layers: Layer[];
  bbox: [number, number, number, number]; // x0, y0, x1, y1 in design px
  warnings: string[];
};

type Grad = { color: RGBA; opacity: number };

/** A recipe port met in the drawing: build its layers (ox, oy = the group translation it sits under). null = not handled. */
export type PortHook = (spec: { kind: string; o: unknown }, at: { ox: number; oy: number }, warn: (w: string) => void) => Layer[] | null;

/** Walk a drawing and return its layers in draw order. Tool names are unique and start with `prefix`. */
export function translate(tree: VNode, o: { frame: Frame; prefix?: string; port?: PortHook }): Translated {
  const f = o.frame, pre = o.prefix ?? "";
  const warnings = new Set<string>();
  let quiet = false;
  const warn = (w: string) => { if (!quiet) warnings.add(w); };
  let layers: Layer[] = [];
  const grads: Record<string, Grad> = {};
  const count: Record<string, number> = {};
  const nm = (k: string) => `${pre}${k}${(count[k] = (count[k] ?? 0) + 1)}`;
  let bx0 = Infinity, by0 = Infinity, bx1 = -Infinity, by1 = -Infinity;
  const open: number[][] = []; // bboxes of the life() subtrees being walked
  const grow = (x: number, y: number) => {
    bx0 = Math.min(bx0, x); by0 = Math.min(by0, y); bx1 = Math.max(bx1, x); by1 = Math.max(by1, y);
    for (const b of open) { b[0] = Math.min(b[0], x); b[1] = Math.min(b[1], y); b[2] = Math.max(b[2], x); b[3] = Math.max(b[3], y); }
  };

  // Gradients first (defs may come after use).
  const collect = (n: VNode) => {
    if (n.tag === "radialGradient" || n.tag === "linearGradient") {
      const stops = n.kids.filter((k): k is VNode => typeof k !== "string" && k.tag === "stop");
      const s0 = stops[0], c = s0 ? parseColor(String(s0.attrs["stop-color"] ?? "#000")) : null;
      if (c && n.attrs.id != null) grads[String(n.attrs.id)] = { color: c, opacity: Number(s0.attrs["stop-opacity"] ?? 1) * c.a };
      if (n.tag === "linearGradient") warn("linear gradients are drawn as a soft glow in their first stop colour");
    }
    for (const k of n.kids) if (typeof k !== "string") collect(k);
  };
  collect(tree);

  const num = (v: unknown, d = 0) => (v == null || v === "" ? d : Number(v));

  type SStyle = ShapeStyle & { dash?: number[]; dashOff?: number };
  const style = (ctx: Ctx, which: "fill" | "stroke"): SStyle | null => {
    const raw = ctx.a[which] ?? (which === "fill" ? "#000000" : undefined);
    if (raw == null) return null;
    const c = parseColor(raw);
    if (!c) return null;
    const op = ctx.opacity * c.a * num(ctx.a[`${which}-opacity`], 1);
    if (op <= 0.001) return null;
    if (which === "fill") return { color: { ...c, a: 1 }, opacity: op };
    const k = decompose(ctx.m).k, sw = num(ctx.a["stroke-width"], 1) * k;
    if (sw <= 0) return null;
    const s: SStyle = { color: { ...c, a: 1 }, opacity: op, solid: false, border: len(sw) };
    if (ctx.a["stroke-linecap"]) s.cap = CAP[ctx.a["stroke-linecap"]];
    if (ctx.a["stroke-linejoin"]) s.join = JOIN[ctx.a["stroke-linejoin"]];
    const dash = ctx.a["stroke-dasharray"];
    if (dash && dash !== "none") {
      // The kit's draw-on idiom: pathLength=1, dasharray=1, dashoffset=1-k  →  WriteLength = k.
      if (Number(dash) === 1 && ctx.a.__pathLength === "1") s.writeLength = Math.max(0, Math.min(1, 1 - num(ctx.a["stroke-dashoffset"], 0)));
      else {
        // Other dashes: the stroke is split into one polyline per dash (M3).
        const d = dash.split(/[\s,]+/).filter(Boolean).map(Number);
        if (ctx.a.__pathLength) warn(`stroke-dasharray "${dash}" with pathLength is drawn solid`);
        else if (d.every((x) => Number.isFinite(x) && x >= 0) && d.some((x) => x > 0)) { s.dash = d.map((x) => x * k); s.dashOff = num(ctx.a["stroke-dashoffset"], 0) * k; }
        else warn(`stroke-dasharray "${dash}" is drawn solid`);
      }
    }
    return s;
  };

  /** Push a dashed stroke (px points) as one sPolygon per dash. */
  const dashed = (pts: [number, number][], closed: boolean, s: SStyle) => {
    const { dash, dashOff, ...plain } = s;
    for (const d of dashSplit(pts, closed, dash!, dashOff)) layers.push({ kind: "shape", tool: sPolygon(nm("Dash"), d.map(([x, y]) => shapeXY(x, y)), false, plain) });
  };

  const gradOf = (ctx: Ctx): Grad | null => {
    const fill = ctx.a.fill;
    const m = fill && /^url\(#([^)]+)\)$/.exec(fill.trim());
    return m ? grads[m[1]] ?? null : null;
  };

  /** A soft glow pool for a gradient-filled shape: colour at the centre, transparent at the edge (approximate). */
  const glow = (ctx: Ctx, cx: number, cy: number, rx: number, ry: number, gr: Grad) => {
    const d = decompose(ctx.m), [px, py] = ap(ctx.m, cx, cy), RX = rx * Math.abs(d.sx), RY = ry * Math.abs(d.sy);
    const alpha = ctx.opacity * gr.opacity * num(ctx.a["fill-opacity"], 1);
    if (alpha <= 0.001 || RX <= 0 || RY <= 0) return;
    // Radial gradient (premultiplied stops) squashed to the ellipse: matches the SVG glow (measured M1).
    const tools = radialGlow(nm("Glow"), f, { cx: px, cy: py, rx: RX, ry: RY, color: gr.color, alpha, angle: d.rot ? -d.rot : undefined });
    layers.push({ kind: "glow", tools, out: tools[1].name });
    grow(px - RX, py - RY); grow(px + RX, py + RY);
  };

  const box = (ctx: Ctx, kind: "rect" | "ellipse", cx: number, cy: number, w: number, h: number, rx: number) => {
    const d = decompose(ctx.m), [px, py] = ap(ctx.m, cx, cy), [tx, ty] = shapeXY(px, py);
    const W = len(w * Math.abs(d.sx)), H = len(h * Math.abs(d.sy)), angle = d.rot ? -d.rot : undefined;
    for (const which of ["fill", "stroke"] as const) {
      const s = style(ctx, which);
      if (!s) continue;
      if (s.dash) { dashed(outlinePts(kind, cx, cy, w, h, rx).map(([x, y]) => ap(ctx.m, x, y)), true, s); continue; }
      const name = nm(kind === "rect" ? (which === "fill" ? "Rect" : "RectLine") : which === "fill" ? "Ell" : "EllLine");
      const tool = kind === "rect"
        ? sRectangle(name, { tx, ty, w: W, h: H, corner: corner(rx, w, h), angle }, s)
        : sEllipse(name, { tx, ty, w: W, h: H, angle }, s);
      layers.push({ kind: "shape", tool });
    }
    const hw = (w * Math.abs(d.sx)) / 2, hh = (h * Math.abs(d.sy)) / 2, r = Math.hypot(hw, hh);
    grow(px - (d.rot ? r : hw), py - (d.rot ? r : hh)); grow(px + (d.rot ? r : hw), py + (d.rot ? r : hh));
  };

  const poly = (ctx: Ctx, subs: Sub[], forceClosed = false) => {
    if (!subs.length) return;
    const fill = style(ctx, "fill"), stroke = style(ctx, "stroke");
    if (fill && subs.length > 1) warn("a filled path with several subpaths is drawn as separate filled shapes (holes are lost)");
    for (const sb of subs) {
      const pts = sb.pts.map(([x, y]) => ap(ctx.m, x, y));
      pts.forEach(([x, y]) => grow(x, y));
      const fp = pts.map(([x, y]) => shapeXY(x, y));
      // A fill with no area (a straight stroke that only inherits SVG's default black fill) draws nothing: skip it.
      let area = 0;
      for (let i = 0; i < pts.length; i++) { const p = pts[i], q = pts[(i + 1) % pts.length]; area += p[0] * q[1] - q[0] * p[1]; }
      if (fill && Math.abs(area / 2) > 1) layers.push({ kind: "shape", tool: sPolygon(nm("Poly"), fp, true, fill) });
      if (stroke?.dash) dashed(pts, sb.closed || forceClosed, stroke);
      else if (stroke) layers.push({ kind: "shape", tool: sPolygon(nm("Line"), fp, sb.closed || forceClosed, stroke) });
    }
  };

  const text = (ctx: Ctx, n: VNode) => {
    // Runs: the text's own strings plus tspans (each may set its own fill / weight).
    type Run = { s: string; a: Record<string, string>; op: number };
    const runs: Run[] = [];
    const take = (node: VNode, a: Record<string, string>, op: number) => {
      for (const k of node.kids) {
        if (typeof k === "string") { if (k) runs.push({ s: k, a, op }); continue; }
        if (k.tag !== "tspan") { warn(`<${k.tag}> inside text is ignored`); continue; }
        if (k.attrs.x != null || k.attrs.y != null || k.attrs.dx != null || k.attrs.dy != null) warn("tspan x/y/dx/dy is ignored (runs are laid out in one line)");
        const ka = inherit(a, k);
        take(k, ka, op * num(k.attrs.opacity, 1));
      }
    };
    take(n, ctx.a, 1);
    if (!runs.length) return;
    const d = decompose(ctx.m);
    const x0 = num(n.attrs.x), y0 = num(n.attrs.y);
    const anchor = ctx.a["text-anchor"] ?? "start";
    if (ctx.a["dominant-baseline"]) warn("dominant-baseline is ignored (text y is the baseline)");
    const meas = runs.map((r) => {
      const fz = num(r.a["font-size"], 16), ff = fusionFont(r.a["font-family"], r.a["font-weight"], warn);
      const ls = r.a["letter-spacing"], lsEm = ls ? (ls.endsWith("em") ? parseFloat(ls) : parseFloat(ls) / fz) : 0;
      // JetBrains Mono: 0.6 em per character (exact). Inter: measured advances (interMetrics.ts).
      const w = ff.mono ? monoWidth(r.s, fz) + lsEm * fz * [...r.s].length : interWidth(r.s, fz, Number(r.a["font-weight"] ?? 400) || 400, lsEm);
      return { fz, ff, lsEm, w };
    });
    const total = meas.reduce((s, m) => s + m.w, 0);
    let x = anchor === "middle" ? x0 - total / 2 : anchor === "end" ? x0 - total : x0;
    runs.forEach((r, i) => {
      const m = meas[i];
      const c = parseColor(r.a.fill ?? "#000000");
      const op = ctx.opacity * r.op * (c?.a ?? 1) * num(r.a["fill-opacity"], 1);
      const single = runs.length === 1;
      // One run: let Text+ anchor it (exact). Several runs: each starts where the previous one ends (estimated for Inter).
      const at = single ? x0 : x, hA = single ? (anchor === "middle" ? 0 : anchor === "end" ? 1 : -1) : -1;
      const [px, py] = ap(ctx.m, at, y0);
      if (c && op > 0.001 && r.s.trim()) {
        const tool = textPlus(nm("Txt"), f, {
          text: r.s, font: m.ff.font, style: m.ff.style, size: textSize(m.fz * d.k, m.ff.font, m.ff.style), center: center(px, py),
          color: { ...c, a: 1 }, opacity: op, hAnchor: hA as -1 | 0 | 1, baseline: true, angle: d.rot ? -d.rot : undefined,
          spacing: m.lsEm ? charSpacing(m.lsEm * m.fz, m.fz, m.ff.font, m.ff.style) : undefined,
        });
        layers.push({ kind: "text", tool, text: r.s });
      }
      x += m.w;
    });
    const [ax, ay] = ap(ctx.m, anchor === "middle" ? x0 - total / 2 : anchor === "end" ? x0 - total : x0, y0);
    const fz = meas[0].fz * d.k;
    grow(ax, ay - fz * 0.8); grow(ax + total * d.k, ay + fz * 0.25);
  };

  const inherit = (a: Record<string, string>, n: VNode): Record<string, string> => {
    const out = { ...a };
    for (const k of INHERIT) if (n.attrs[k] != null && n.attrs[k] !== false) out[k] = String(n.attrs[k]);
    if (n.attrs.pathLength != null) out.__pathLength = String(n.attrs.pathLength); else delete out.__pathLength;
    if (n.attrs["dominant-baseline"] != null) out["dominant-baseline"] = String(n.attrs["dominant-baseline"]);
    return out;
  };

  const walkPort = (n: VNode, parent: Ctx): boolean => {
    const pa = n.attrs["data-fu-port"];
    if (pa == null || pa === false || !o.port) return false;
    const m = n.attrs.transform ? mul(parent.m, parseTransform(String(n.attrs.transform))) : parent.m;
    if (Math.abs(m[0] - 1) > 1e-9 || Math.abs(m[3] - 1) > 1e-9 || Math.abs(m[1]) > 1e-9 || Math.abs(m[2]) > 1e-9) {
      warn("a recipe port under a scaled or rotated group is drawn baked (only translation is supported; use life() for motion)");
      return false;
    }
    if (parent.opacity * num(n.attrs.opacity, 1) < 0.999) warn("a recipe port under a faded group ignores the group opacity (use life())");
    let spec: { kind: string; o: unknown };
    try { spec = JSON.parse(String(pa)); } catch { warn("a data-fu-port attribute is not valid JSON (drawn baked)"); return false; }
    const built = o.port(spec, { ox: m[4], oy: m[5] }, warn);
    if (!built) return false;
    // The marked node still holds the recipe drawing (final pose): walk it only for the bounding box.
    const keep = layers;
    layers = [];
    quiet = true;
    walkNode(n, parent);
    quiet = false;
    layers = keep;
    layers.push(...built);
    return true;
  };

  const walkLayer = (n: VNode, parent: Ctx): boolean => {
    const la = n.attrs["data-fu-layer"];
    if (la == null || la === false) return false;
    const m = n.attrs.transform ? mul(parent.m, parseTransform(String(n.attrs.transform))) : parent.m;
    if (m.some((v, i) => Math.abs(v - IDENT[i]) > 1e-9)) warn("a movie layer under a transformed group is drawn as rendered (use its Position / Scale controls)");
    if (parent.opacity * num(n.attrs.opacity, 1) < 0.999) warn("a movie layer under a faded group ignores the group opacity (use life())");
    try { layers.push({ kind: "movie", spec: JSON.parse(String(la)) as MovieLayer }); } catch { warn("a data-fu-layer attribute is not valid JSON (skipped)"); }
    return true;
  };

  const walk = (n: VNode, parent: Ctx) => {
    if (walkLayer(n, parent)) return;
    if (walkPort(n, parent)) return;
    const lf = n.attrs["data-fu-life"];
    if (lf == null || lf === false) return walkNode(n, parent);
    let life: Partial<FuLife> = {};
    try { life = JSON.parse(String(lf)); } catch { warn("a data-fu-life attribute is not valid JSON (its subtree follows its parent)"); return walkNode(n, parent); }
    const box = [Infinity, Infinity, -Infinity, -Infinity];
    const mark: Extract<Layer, { kind: "open" }> = { kind: "open", life, bbox: [0, 0, 0, 0] };
    layers.push(mark);
    open.push(box);
    walkNode(n, parent);
    open.pop();
    mark.bbox = Number.isFinite(box[0]) ? [box[0], box[1], box[2], box[3]] : [0, 0, 0, 0];
    layers.push({ kind: "close" });
  };

  const walkNode = (n: VNode, parent: Ctx) => {
    const A = n.attrs;
    if (n.tag === "defs" || n.tag === "radialGradient" || n.tag === "linearGradient" || n.tag === "clipPath" || n.tag === "title") return;
    if (A.display === "none" || A.visibility === "hidden") return;
    if (A["clip-path"]) warn("clip-path is ignored (the clipped part is drawn in full)");
    if (A.filter) warn("SVG filters are ignored");
    if (A.mask) warn("SVG masks are ignored");
    if (A.style) warn("style attributes are ignored (use presentation attributes)");
    if (A["mix-blend-mode"]) warn("mix-blend-mode is ignored");
    let m = parent.m;
    if (n.tag === "svg" && (A.x != null || A.y != null)) m = mul(m, [1, 0, 0, 1, num(A.x), num(A.y)]);
    if (A.transform) m = mul(m, parseTransform(String(A.transform), warn));
    const ctx: Ctx = { m, opacity: parent.opacity * num(A.opacity, 1), a: inherit(parent.a, n) };
    if (ctx.opacity <= 0.001) return;
    switch (n.tag) {
      case "svg": case "g": case "a":
        for (const k of n.kids) if (typeof k !== "string") walk(k, ctx);
        return;
      case "rect": {
        const x = num(A.x), y = num(A.y), w = num(A.width), h = num(A.height);
        if (w <= 0 || h <= 0) return;
        const gr = gradOf(ctx);
        if (gr) { glow(ctx, x + w / 2, y + h / 2, w / 2, h / 2, gr); const s = style(ctx, "stroke"); if (s) box({ ...ctx, a: { ...ctx.a, fill: "none" } }, "rect", x + w / 2, y + h / 2, w, h, num(A.rx ?? A.ry)); return; }
        box(ctx, "rect", x + w / 2, y + h / 2, w, h, num(A.rx ?? A.ry));
        return;
      }
      case "circle": case "ellipse": {
        const cx = num(A.cx), cy = num(A.cy), rx = n.tag === "circle" ? num(A.r) : num(A.rx), ry = n.tag === "circle" ? num(A.r) : num(A.ry ?? A.rx);
        if (rx <= 0 || ry <= 0) return;
        const gr = gradOf(ctx);
        if (gr) { glow(ctx, cx, cy, rx, ry, gr); const s = style(ctx, "stroke"); if (s) box({ ...ctx, a: { ...ctx.a, fill: "none" } }, "ellipse", cx, cy, rx * 2, ry * 2, 0); return; }
        box(ctx, "ellipse", cx, cy, rx * 2, ry * 2, 0);
        return;
      }
      case "line":
        poly({ ...ctx, a: { ...ctx.a, fill: "none" } }, [{ pts: [[num(A.x1), num(A.y1)], [num(A.x2), num(A.y2)]], closed: false }]);
        return;
      case "polyline": case "polygon": {
        const v = String(A.points ?? "").trim().split(/[\s,]+/).map(Number), pts: [number, number][] = [];
        for (let i = 0; i + 1 < v.length; i += 2) pts.push([v[i], v[i + 1]]);
        if (pts.length > 1) poly(ctx, [{ pts, closed: n.tag === "polygon" }]);
        return;
      }
      case "path": {
        if (gradOf(ctx)) warn("a gradient-filled path is drawn without its fill");
        const c2 = gradOf(ctx) ? { ...ctx, a: { ...ctx.a, fill: "none" } } : ctx;
        poly(c2, pathPoints(String(A.d ?? "")));
        return;
      }
      case "text":
        text(ctx, n);
        return;
      default:
        warn(`<${n.tag}> is not supported (skipped)`);
    }
  };

  walk(tree, { m: IDENT, opacity: 1, a: {} });
  return { layers, bbox: Number.isFinite(bx0) ? [bx0, by0, bx1, by1] : [0, 0, 0, 0], warnings: [...warnings] };
}

/**
 * Stack layers over `base` (a transparent full-frame Background) in draw order.
 * Consecutive shapes share one sMerge → sRender. Returns the tools and the last merge (the drawing's output).
 */
export function stack(layers: Layer[], base: string, f: Frame, prefix = ""): { tools: Tool[]; out: string } {
  const tools: Tool[] = [];
  let run: Tool[] = [], prev = base, nRun = 0, nM = 0;
  const over = (img: string, blend?: string) => { const m = merge(`${prefix}Mrg${++nM}`, prev, img, { blend }); tools.push(m); prev = m.name; };
  const flush = () => {
    if (!run.length) return;
    nRun++;
    const sm = sMerge(`${prefix}sM${nRun}`, run.map((t) => t.name)), sr = sRender(`${prefix}sRen${nRun}`, f, sm.name);
    tools.push(...run, sm, sr);
    over(sr.name);
    run = [];
  };
  for (const l of layers) {
    if (l.kind === "open" || l.kind === "close") continue; // flat stack: life() marks are ignored (toFusion builds them)
    if (l.kind === "movie") continue; // movie layers are images from outside the drawing (toFusion builds them)
    if (l.kind === "shape") { run.push(l.tool); continue; }
    if (l.kind === "aux") { tools.push(l.tool); continue; }
    flush();
    if (l.kind === "text") { tools.push(l.tool); over(l.tool.name, l.blend); }
    else { tools.push(...l.tools); over(l.out, l.blend); }
  }
  flush();
  return { tools, out: prev };
}
