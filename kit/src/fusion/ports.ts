// fusion/ports.ts — recipe ports (M3): kit recipes whose INNER parameters stay live in Fusion.
//
// A generic translation (svg.ts) bakes a recipe's geometry and draws its animation at one value. A port draws the
// same recipe from Fusion tools with Lua expressions on its own controls, so in the Inspector:
//   - a label edit resizes the drawing (chip pill, stamp box, strike-through, counter, typed line), and
//   - a beat control ("<Name> Check At", "Level To", …) retimes the recipe's own animation (draw-on, fill, count).
//
// Every port has two halves with the same arithmetic (luax.ts):
//   draw(t, o)    the JS drawing at time t (calls the kit recipe) — HyperFrames / Remotion / the parity reference
//   build(pb, o)  the Fusion tools (layers in draw order) + controls
// Use it in a drawing:  BK.fusion.ports.checkMark({ name: "Tick", x, y, draw: { at: 1.2 } })   (a marked SVG <g>)
// Draw it at time t:     BK.fusion.portAt("checkMark", opts, t, fps)                          (beats snapped to frames)
// Times in opts are seconds; the controls are frames (round(at · fps)), like life().

import { h, g, VNode } from "../vnode";
import { C, FONT } from "../brand";
import { clamp, mixCol, r2, rgba, seg } from "../core";
import { bendPt, Pt } from "../shapes";
import { checkMark, checkRow, CheckRowOpts, checklistPanel, ChecklistOpts, crossMark, monoChip, ChipOpts, stamp, stampLook, StampOpts } from "../recipes/chips";
import { meterPanel, progressBar } from "../recipes/counters";
import { arrowLine, leader, pathAt, route } from "../recipes/flow";
import { glowPool, monoWidth, sansWidth } from "../recipes/util";
import { typed } from "../motion";
import { Frame, Published, Tool, UserControl, L as Lk, V, X, radialGlow, sEllipse, sMerge, sPolygon, sRectangle, sRender, textPlus, transform } from "./tools";
import { fusionFont, interWidth, Layer, stack, translate, CAP, JOIN } from "./svg";
import { center, charSpacing, corner, len, parseColor, shapeXY, textSize } from "./units";
import { EASES, helperSrc, luaId, n as n0 } from "./life";
import { fmtCount, fullRamp, interW, luaLit, Ramp, rampAt, RRamp, snapRamp } from "./luax";

/** Lua number literal; negatives in parentheses (`x-${n(-1)}` must not become the comment `x--1`). */
const n = (v: number): string => (v < 0 ? `(${n0(v)})` : n0(v));

// ---------- the builder ------------------------------------------------------------------------
export type PortCtx = { f: Frame; fps: number; ox: number; oy: number; warn: (w: string) => void };
export type PortOut = { layers: Layer[]; controls: Record<string, UserControl>; published: Published[] };
type Var = { pre: string; uses: string[] };

const col = (c: string) => { const p = parseColor(c); if (!p) throw new Error(`fusion port: bad colour ${c}`); return p; };
const solid = (c: string) => ({ ...col(c), a: 1 });
const alphaOf = (c: string) => col(c).a;

/** Builds one port's tools. Tool names are `<id>_<kind><n>`; controls and published inputs are `<id><Key>`. */
export class PB {
  cnt: Record<string, number> = {};
  constructor(public id: string, public label: string, public c: PortCtx, public out: PortOut) {}
  /** A child builder (checklist rows): same output, id + suffix, label + suffix. */
  sub(id: string, label: string): PB { return new PB(this.id + id, `${this.label} ${label}`, this.c, this.out); }
  nm(k: string): string { return `${this.id}_${k}${(this.cnt[k] = (this.cnt[k] ?? 0) + 1)}`; }
  get fps(): string { return n(this.c.fps); }

  /** A hub control (on Ctl, published on the group). Returns the Lua reference. */
  ctl(key: string, name: string, def: number, o: { integer?: boolean; min?: number; max?: number } = {}): string {
    const id = this.id + key;
    this.out.controls[id] = { name: `${this.label} ${name}`, default: def, integer: o.integer, min: o.min ?? 0, max: o.max ?? Math.max(240, Math.abs(def) * 2) };
    this.out.published.push({ id, op: "Ctl", src: id, name: `${this.label} ${name}`, default: def });
    return `Ctl.${id}`;
  }

  /** A ramp's beat controls ("<name> At" / "Dur" frames; "From" / "To" when values) and the Lua that defines v<key>. */
  ramp(key: string, name: string, r: RRamp, values = false): Var {
    const F = this.c.fps;
    const A = this.ctl(`${key}At`, `${name} At`, Math.round(r.at * F), { integer: true });
    const D = this.ctl(`${key}Dur`, `${name} Dur`, Math.round(r.dur * F), { integer: true });
    const lo = Math.min(0, r.from, r.to), hi = Math.max(1, r.from, r.to);
    const from = values ? this.ctl(`${key}From`, `${name} From`, r.from, { min: lo, max: hi * 2 }) : n(r.from);
    const to = values ? this.ctl(`${key}To`, `${name} To`, r.to, { min: lo, max: hi * 2 }) : n(r.to);
    const E = EASES[r.ease], p = `p${key}`, a = `a${key}`, d = `d${key}`;
    return {
      pre: `local ${p} = 0 local ${a} = ${A}/${this.fps} local ${d} = ${D}/${this.fps} if ${d} > 0 then ${p} = C((t-${a})/${d}) elseif t >= ${a} then ${p} = 1 end local v${key} = L(${from}, ${to}, ${E.expr(p)})`,
      uses: ["C", "L", ...E.uses],
    };
  }

  /** A Lua expression: helpers + `local t` + the vars' code + pre, then `return body`. */
  ex(body: string, vars: Var[] = [], uses: string[] = [], pre = ""): string {
    return `: ${helperSrc(["C", ...uses, ...vars.flatMap((v) => v.uses)])} local t = time/${this.fps} ${vars.map((v) => v.pre).join(" ")} ${pre} return ${body}`.replace(/\s+/g, " ");
  }

  // design px (port coordinates) → Fusion, as Lua (e = a Lua number expression)
  SX = (e: string) => `((${e})+${n(this.c.ox - 960)})/1920`;
  SY = (e: string) => `-((${e})+${n(this.c.oy - 540)})/1920`;
  CP = (ex: string, ey: string) => `Point(((${ex})+${n(this.c.ox)})/1920, 1-((${ey})+${n(this.c.oy)})/1080)`;
  /** design px → shape Translate (fixed). */
  sxy = (x: number, y: number) => shapeXY(x + this.c.ox, y + this.c.oy);
  cen = (x: number, y: number) => center(x + this.c.ox, y + this.c.oy);

  shape(t: Tool): Tool { this.out.layers.push({ kind: "shape", tool: t }); return t; }
  /** Publish a Text+ string as "<label> <name>" (group input id <id><key>). */
  pubText(t: Tool, pub: { key: string; name: string }): void {
    this.out.published.push({ id: this.id + pub.key, op: t.name, src: "StyledText", name: `${this.label} ${pub.name}` });
  }
  /** A drawn text layer. Port texts are never published as generic "Text N"; pub publishes it under its own name. */
  text(t: Tool, text: string, pub?: { key: string; name: string } | false, blend?: string): Tool {
    if (pub) this.pubText(t, pub);
    this.out.layers.push({ kind: "text", tool: t, text, pub: false, blend });
    return t;
  }
  image(tools: Tool[], out: string, blend?: string): void { this.out.layers.push({ kind: "glow", tools, out, blend }); }
  /** A tool that is in the group but not drawn (a text source that expressions read). */
  aux(t: Tool): Tool { this.out.layers.push({ kind: "aux", tool: t }); return t; }

  /** A static drawing (no live inputs) through the generic translator. textPubs names its text runs in order. */
  stat(node: VNode | null | (VNode | null)[], textPubs: ({ key: string; name: string } | false)[] = [], blend?: string): Layer[] {
    const kids = (Array.isArray(node) ? node : [node]).filter(Boolean) as VNode[];
    if (!kids.length) return [];
    const tr = translate(g({ transform: this.c.ox || this.c.oy ? `translate(${this.c.ox} ${this.c.oy})` : undefined }, ...kids), { frame: this.c.f, prefix: this.nm("s") + "_" });
    tr.warnings.forEach(this.c.warn);
    let ti = 0;
    const ls: Layer[] = [];
    for (const l of tr.layers) {
      if (l.kind === "text") {
        const p = textPubs[ti++];
        if (p) this.pubText(l.tool, p);
        l.pub = false;
      }
      if (l.kind !== "open" && l.kind !== "close") ls.push(l);
    }
    if (blend) {
      // one image with a live opacity (e.g. a placeholder that shows only before a beat)
      const st = stack(ls, "Ctl", this.c.f, this.nm("g") + "_");
      this.image(st.tools, st.out, blend);
    } else this.out.layers.push(...ls);
    return ls;
  }

  /** Text+ for a port (baseline anchored like SVG text). x, y port px (static); override inputs after. */
  textTool(k: string, o: { text: string; x: number; y: number; size: number; family: string; weight?: number; color: string; anchor?: "start" | "middle" | "end"; lsEm?: number }): Tool {
    const ff = fusionFont(o.family, o.weight ?? 400, this.c.warn), a = o.anchor ?? "start";
    return textPlus(this.nm(k), this.c.f, {
      text: o.text, font: ff.font, style: ff.style, size: textSize(o.size, ff.font, ff.style), center: this.cen(o.x, o.y), color: solid(o.color),
      opacity: alphaOf(o.color), hAnchor: a === "middle" ? 0 : a === "end" ? 1 : -1, baseline: true,
      spacing: o.lsEm ? charSpacing(o.lsEm * o.size, o.size, ff.font, ff.style) : undefined,
    });
  }

  /** Shapes → one image → a Transform (pivot in port px; center/angle/size as Lua) → a layer. */
  movable(shapes: Tool[], o: { pivot: [number, number]; center?: string; angle?: string | number; size?: string }, blend?: string): Tool {
    const sm = sMerge(this.nm("sM"), shapes.map((s) => s.name)), sr = sRender(this.nm("sRen"), this.c.f, sm.name);
    const xf = transform(this.nm("Mv"), sr.name, { pivot: this.cen(o.pivot[0], o.pivot[1]) });
    if (o.center) xf.inputs.Center = X(o.center);
    if (typeof o.angle === "string") xf.inputs.Angle = X(o.angle); else if (o.angle) xf.inputs.Angle = V(o.angle);
    if (o.size) xf.inputs.Size = X(o.size);
    this.image([...shapes, sm, sr, xf], xf.name, blend);
    return xf;
  }

  /** A polyline (port px) as an sPolygon stroke. */
  line(k: string, pts: Pt[], o: { color: string; width: number; cap?: string; join?: string; opacity?: number; closed?: boolean; fill?: boolean }): Tool {
    const c = col(o.color);
    return sPolygon(this.nm(k), pts.map(([x, y]) => this.sxy(x, y)), !!o.closed, o.fill
      ? { color: { ...c, a: 1 }, opacity: (o.opacity ?? 1) * c.a }
      : { color: { ...c, a: 1 }, opacity: (o.opacity ?? 1) * c.a, solid: false, border: len(o.width), cap: o.cap ? CAP[o.cap] : undefined, join: o.join ? JOIN[o.join] : undefined });
  }

  /** A soft glow (kit glowPool) whose centre / radii / opacity may be Lua. cx, cy, rx, ry in port px. */
  glow(o: { cx: string; cy: string; rx: string; ry: string; color: string; op: string; vars?: Var[]; uses?: string[]; pre?: string; rest: [number, number, number, number] }): void {
    const [gr, xf] = radialGlow(this.nm("Glow"), this.c.f, { cx: o.rest[0] + this.c.ox, cy: o.rest[1] + this.c.oy, rx: o.rest[2], ry: o.rest[3], color: col(o.color), alpha: 1, stretch: false });
    const E = (b: string) => this.ex(b, o.vars ?? [], ["R2", ...(o.uses ?? [])], `${o.pre ?? ""} local cx = R2(${o.cx}) local cy = R2(${o.cy}) local rx = R2(${o.rx}) local ry = R2(${o.ry})`);
    gr.inputs.Start = X(E(this.CP("cx", "cy")));
    gr.inputs.End = X(E(this.CP("cx+rx", "cy")));
    xf.inputs.Pivot = X(E(this.CP("cx", "cy")));
    xf.inputs.Aspect = X(E("ry/math.max(rx, 1e-6)"));
    this.image([gr, xf], xf.name, this.ex(`(op > 0.001) and R2(math.min(1, op)) or 0`, o.vars ?? [], ["R2", ...(o.uses ?? [])], `${o.pre ?? ""} local op = ${o.op}`));
  }
}

// ---------- shared pieces ------------------------------------------------------------------------
const TXT = "StyledText.Value";
const drawRamp = (r: Ramp | number | undefined) => fullRamp(r, { dur: 0.8, from: 0, to: 1, ease: "easeInOut" });

/** The check / cross strokes of checkMark / crossMark with WriteLength driven by Lua var `k`. */
function markTools(pb: PB, kind: "check" | "cross", x: number, y: number, size: number, color: string, width: number, kv: Var): void {
  const s = size / 52, sc = r2(s), tx = r2(x - 26 * s), ty = r2(y - 26 * s);
  const P = (pts: number[][]): Pt[] => pts.map(([a, b]) => [tx + a * sc, ty + b * sc]);
  const sw = r2(width / s) * sc;
  const strokes: [Pt[], string][] = kind === "check"
    ? [[P([[14, 27], [23, 36], [39, 17]]), "vk"]]
    : [[P([[16, 16], [36, 36]]), "C(vk/0.5)"], [P([[36, 16], [16, 36]]), "C((vk-0.5)/0.5)"]];
  const kk = kv.pre.match(/local (v\w+) = L/)![1];
  for (const [pts, kexpr] of strokes) {
    const t = pb.shape(pb.line(kind === "check" ? "Check" : "Cross", pts, { color, width: sw, cap: "round", join: kind === "check" ? "round" : undefined }));
    const pre = `local vk = ${kk} local wl = 1-R2(1-C(${kexpr}))`;
    t.inputs.WriteLength = X(pb.ex("wl", [kv], ["R2"], pre));
    t.inputs.Opacity = X(pb.ex(`(vk > 0.001 and wl > 0) and ${n(alphaOf(color))} or 0`, [kv], ["R2"], pre));
  }
}

/** A sRectangle (port px box, left x) whose width / left come from Lua; corner from rx like SVG (circular). */
function liveRect(pb: PB, k: string, o: { x: string; w: string; y: number; h: number; rx: number; color: string; opacity?: string; vars: Var[]; uses?: string[]; pre?: string; stroke?: number }): Tool {
  const c = col(o.color);
  const t = sRectangle(pb.nm(k), { tx: 0, ty: pb.sxy(0, o.y + o.h / 2)[1], w: 0.01, h: len(o.h) }, o.stroke ? { color: { ...c, a: 1 }, solid: false, border: len(o.stroke) } : { color: { ...c, a: 1 } });
  const pre = `${o.pre ?? ""} local rx0 = ${o.x} local rw = ${o.w}`;
  const u = ["R2", ...(o.uses ?? [])];
  t.inputs.Width = X(pb.ex("math.max(0, rw)/1920", o.vars, u, pre));
  t.inputs["Translate.X"] = X(pb.ex(pb.SX("rx0+rw/2"), o.vars, u, pre));
  t.inputs.CornerRadius = o.rx ? X(pb.ex(`math.min(1, ${n(o.rx)}/math.max(1e-6, math.min(rw, ${n(o.h)})/2))`, o.vars, u, pre)) : undefined;
  if (o.opacity != null || c.a < 1) t.inputs.Opacity = X(pb.ex(`(${o.opacity ?? "1"})*${n(c.a)}`, o.vars, u, pre));
  return pb.shape(t);
}

// ---------- the ports -----------------------------------------------------------------------------
type Def<O> = {
  /** Fill defaults (ramps become full RRamps). */
  norm(o: O): O;
  draw(t: number, o: O): VNode | null;
  build(pb: PB, o: O): void;
};

// monoChip ------------------------------------------------------------------------------------
type ChipP = ChipOpts & { name?: string };
const chipDef: Def<ChipP> = {
  norm: (o) => o,
  draw: (_t, o) => monoChip(o),
  build(pb, o) {
    if (o.scale != null || o.rot || o.opacity != null) pb.c.warn(`${pb.label}: monoChip scale / rot / opacity are not ported (use life())`);
    const s = o.size ?? 24, cc = o.color ?? C.accent2, dot = o.dot ?? "square", dim = clamp(o.dim ?? 0), gl = clamp(o.glow ?? 0);
    const hh = Math.round(s * 1.75), pad = s * 0.85, dotW = dot === "none" ? 0 : s * 0.5 + 12, dk = s * 0.5, mid = (o.anchor ?? "middle") === "middle";
    const X0 = r2(o.x), Y0 = r2(o.y);
    const txt = mixCol(C.text, C.muted, dim), bord = mixCol(C.border, cc, Math.min(1, ((o.border ?? 0.5) + 0.4 * gl) * (1 - dim)));
    // text tools first (expressions read their strings); they are drawn last
    const tx0 = pad + (dot !== "none" ? dk + 12 : 0);
    const lbl = pb.textTool("Lbl", { text: o.label, x: X0, y: Y0 + r2(s * 0.34), size: s, family: FONT.mono, color: txt });
    const tail = o.tail ? pb.textTool("Tail", { text: o.tail, x: X0, y: Y0 + r2(s * 0.34), size: s, family: FONT.mono, color: mixCol(cc, C.muted, dim) }) : null;
    const pre = `local nl = MW(${lbl.name}.${TXT})${tail ? ` + MW(${tail.name}.${TXT})` : ""} local w = nl*${n(s)}*0.6+${n(dotW)}+${n(pad * 2)} local x0 = ${mid ? "-w/2" : "0"}`;
    const E = (b: string, extra = "") => pb.ex(b, [], ["MW", "R2"], pre + " " + extra);
    const restW = chipWidth0(o), restX0 = mid ? -restW / 2 : 0;
    if (gl > 0.01) pb.glow({ cx: `${n(X0)}+x0+w/2`, cy: n(Y0), rx: "w*0.75", ry: n(hh * 1.4), color: cc, op: n(0.22 * gl), uses: ["MW"], pre, rest: [X0 + restX0 + restW / 2, Y0, restW * 0.75, hh * 1.4] });
    const fill = o.fill ?? mixCol(C.bgRaised, cc, 0.06 * gl);
    const pill = liveRect(pb, "Pill", { x: `${n(X0)}+R2(x0)`, w: "R2(w)", y: Y0 - hh / 2, h: hh, rx: hh / 2, color: fill, vars: [], uses: ["MW"], pre });
    const ring = sRectangle(pb.nm("Ring"), { tx: 0, ty: pb.sxy(0, Y0)[1], w: 0.01, h: len(hh) }, { color: solid(bord), solid: false, border: len(1.2 + 0.4 * gl) });
    ring.inputs.Width = X(`${pill.name}.Width`); ring.inputs["Translate.X"] = X(`${pill.name}.Translate.X`); ring.inputs.CornerRadius = X(`${pill.name}.CornerRadius`);
    pb.shape(ring);
    const dop = r2(1 - 0.5 * dim);
    const dx = (rel: string) => `${n(X0)}+R2(x0+${n(pad)}${rel})`;
    if (dot === "square" || dot === "hollow") {
      const sq = dot === "square";
      const w0 = r2(sq ? dk * 0.75 : dk * 0.76), off = sq ? dk * 0.12 : 1, yTop = sq ? r2(-dk * 0.375) : r2(-dk * 0.38);
      const t = sRectangle(pb.nm("Dot"), { tx: 0, ty: pb.sxy(0, Y0 + yTop + w0 / 2)[1], w: len(w0), h: len(w0), corner: corner(3, w0, w0) },
        sq ? { color: solid(cc), opacity: dop } : { color: solid(cc), opacity: dop, solid: false, border: len(1.5) });
      t.inputs["Translate.X"] = X(E(pb.SX(`${dx(`+${n(off)}`)}+${n(w0 / 2)}`)));
      pb.shape(t);
    } else if (dot === "round") {
      const r = r2(dk * 0.32);
      const t = sEllipse(pb.nm("Dot"), { tx: 0, ty: pb.sxy(0, Y0)[1], w: len(2 * r), h: len(2 * r) }, { color: solid(cc), opacity: dop });
      t.inputs["Translate.X"] = X(E(pb.SX(`${n(X0)}+R2(x0+${n(pad)}+${n(dk / 2)})`)));
      pb.shape(t);
    } else if (dot === "check" || dot === "plus") {
      const tx = X0 + restX0 + pad, dcx = tx + dk / 2;
      const pts: Pt[][] = dot === "check"
        ? [[[tx, Y0], [tx + dk * 0.35, Y0 + dk * 0.35], [tx + dk, Y0 - dk * 0.4]]]
        : [[[tx, Y0], [tx + dk, Y0]], [[dcx, Y0 - dk / 2], [dcx, Y0 + dk / 2]]];
      const tools = pts.map((p) => pb.line("Dot", p, { color: cc, width: dot === "check" ? 2.4 : 2.2, cap: "round", join: dot === "check" ? "round" : undefined, opacity: dop }));
      if (mid) pb.movable(tools, { pivot: [tx, Y0], center: E(`Point(0.5+(R2(x0)-${n(r2(restX0))})/1920, 0.5)`) });
      else tools.forEach((t) => pb.shape(t));
    }
    lbl.inputs.Center = X(E(pb.CP(`${n(X0)}+R2(x0+${n(tx0)})`, n(Y0 + r2(s * 0.34)))));
    pb.text(lbl, o.label, { key: "Label", name: "Label" });
    if (tail) {
      tail.inputs.Center = X(E(pb.CP(`${n(X0)}+R2(x0+${n(tx0)})+MW(${lbl.name}.${TXT})*${n(s)}*0.6`, n(Y0 + r2(s * 0.34)))));
      pb.text(tail, o.tail!, { key: "Tail", name: "Tail" });
    }
  },
};
const chipWidth0 = (o: ChipP) => { const s = o.size ?? 24, pad = s * 0.85, dotW = (o.dot ?? "square") === "none" ? 0 : s * 0.5 + 12; return monoWidth(o.label + (o.tail ?? ""), s) + dotW + pad * 2; };

// checkMark / crossMark -----------------------------------------------------------------------
type MarkP = { name?: string; x: number; y: number; size?: number; color?: string; width?: number; draw?: Ramp | number };
const markDef = (kind: "check" | "cross"): Def<MarkP> => ({
  norm: (o) => ({ ...o, draw: drawRamp(o.draw) }),
  draw: (t, o) => (kind === "check" ? checkMark : crossMark)(o.x, o.y, o.size ?? 40, rampAt(t, o.draw as RRamp), o.color ?? (kind === "check" ? C.accent2 : C.accent), o.width ?? 4.5),
  build(pb, o) {
    const kv = pb.ramp("Draw", "Draw", o.draw as RRamp);
    markTools(pb, kind, o.x, o.y, o.size ?? 40, o.color ?? (kind === "check" ? C.accent2 : C.accent), o.width ?? 4.5, kv);
  },
});

// checkRow --------------------------------------------------------------------------------------
type RowP = Omit<CheckRowOpts, "k" | "strike"> & { name?: string; mark?: Ramp | number; strike?: Ramp | number };
const rowNorm = (o: RowP): RowP => ({ ...o, mark: drawRamp(o.mark), strike: o.strike == null ? undefined : fullRamp(o.strike, { dur: 0.4, from: 0, to: 1, ease: "houseOut" }) });
const rowDraw = (t: number, o: RowP): VNode | null => checkRow({ ...o, k: rampAt(t, o.mark as RRamp), strike: o.strike ? rampAt(t, o.strike as RRamp) : 0 });
function rowBuild(pb: PB, o: RowP): void {
  if (o.opacity != null) pb.c.warn(`${pb.label}: checkRow opacity is not ported (use life())`);
  const s = o.size ?? 42, box = s * 1.24, isX = o.kind === "cross", dim = clamp(o.dim ?? 0);
  const cc = isX ? mixCol(C.accent, C.muted, dim) : C.accent2, tx = o.x + box + s * 0.66;
  pb.stat([
    !isX && (o.glow ?? 0.15) > 0 ? glowPool(o.x + box / 2, o.y, box * 0.85, box * 0.85, C.accent2, o.glow ?? 0.2) : null,
    h("rect", { x: r2(o.x), y: r2(o.y - box / 2), width: r2(box), height: r2(box), rx: 12, fill: C.bgRaised, stroke: mixCol(C.border, cc, 0.7), "stroke-width": 1.5 }),
  ]);
  markTools(pb, isX ? "cross" : "check", o.x + box / 2, o.y, box, cc, 4.5, pb.ramp("Mark", isX ? "Cross" : "Check", o.mark as RRamp));
  const lbl = pb.textTool("Lbl", { text: o.label, x: r2(tx), y: r2(o.y + s * 0.35), size: s, family: FONT.sans, weight: 500, lsEm: -0.02, color: C.text });
  if (isX) lbl.inputs.Opacity1 = V(r2(1 - 0.45 * dim));
  pb.text(lbl, o.label, { key: "Label", name: "Label" });
  if (o.strike) {
    const sv = pb.ramp("Strike", "Strike", o.strike as RRamp);
    liveRect(pb, "Strike", {
      x: "sx0", w: `R2(sx0+(SW(${lbl.name}.${TXT}, ${n(s)})+8)*st)-sx0`, y: r2(o.y + s * 0.04) - 1, h: 2, rx: 0, color: C.muted,
      opacity: "(st > 0.001) and 0.9 or 0", vars: [sv], uses: ["SW"], pre: `local st = C(vStrike) local sx0 = R2(${n(tx - 4)})`,
    });
  }
}
const rowDef: Def<RowP> = { norm: rowNorm, draw: rowDraw, build: rowBuild };

// checklistPanel --------------------------------------------------------------------------------
type PanelP = Omit<ChecklistOpts, "rows" | "rule"> & { name?: string; rule?: Ramp | number; rows: (Omit<RowP, "x" | "y">)[] };
const panelDef: Def<PanelP> = {
  norm: (o) => ({ ...o, rule: o.rule == null ? undefined : fullRamp(o.rule, { dur: 0.6, from: 0, to: 1, ease: "houseOut" }), rows: o.rows.map((r) => rowNorm({ ...r, x: 0, y: 0 })) }),
  draw: (t, o) => checklistPanel({
    ...o, rule: o.rule ? rampAt(t, o.rule as RRamp) : 1,
    rows: o.rows.map((r) => ({ ...r, k: rampAt(t, r.mark as RRamp), strike: r.strike ? rampAt(t, r.strike as RRamp) : 0 })),
  } as ChecklistOpts),
  build(pb, o) {
    if (o.opacity != null) pb.c.warn(`${pb.label}: checklistPanel opacity is not ported (use life())`);
    const gl = clamp(o.glow ?? 0), px = 60, H = o.h ?? 200 + (o.question ? 76 : 0) + o.rows.length * 84;
    pb.stat([
      h("rect", { x: o.x, y: o.y, width: o.w, height: H, rx: 28, fill: rgba(C.bgRaised, 0.8), stroke: mixCol(C.border, C.accent2, 0.25 + 0.3 * gl), "stroke-width": 1.5 }),
      glowPool(o.x + px + 300, o.y + 80, 380, 110, C.accent2, 0.2 * gl),
      h("text", { x: o.x + px, y: o.y + 104, "font-family": FONT.sans, "font-size": 54, "font-weight": 600, "letter-spacing": "-0.03em", fill: mixCol(C.text, C.accent2, Math.min(1, gl * 1.1)) }, o.title),
    ], [{ key: "Title", name: "Title" }]);
    const L0 = o.x + px, Lw = o.w - 2 * px;
    const rule = pb.shape(pb.line("Rule", [[L0, o.y + 140], [L0 + Lw, o.y + 140]], { color: C.border, width: 1 }));
    if (o.rule) {
      const rv = pb.ramp("Rule", "Rule", o.rule as RRamp);
      rule.inputs.WriteLength = X(pb.ex(`(R2(${n(L0)}+${n(Lw)}*C(vRule))-${n(L0)})/${n(Lw)}`, [rv], ["R2"]));
    }
    let y = o.y + 140;
    if (o.question) {
      pb.stat(h("text", { x: o.x + px, y: y + 76, "font-family": FONT.sans, "font-size": 46, "font-weight": 600, "letter-spacing": "-0.025em", fill: C.text }, o.question), [{ key: "Question", name: "Question" }]);
      y += 76;
    }
    o.rows.forEach((r, i) => rowBuild(pb.sub(`R${i + 1}`, `Row ${i + 1}`), { ...r, x: o.x + px, y: y + 76 + i * 84 }));
  },
};

// stamp -------------------------------------------------------------------------------------------
type StampP = StampOpts & { name?: string; hit?: Ramp | number };
const stampDef: Def<StampP> = {
  norm: (o) => ({ ...o, hit: o.hit == null ? undefined : fullRamp(o.hit, { dur: 0.16, from: 0, to: 1, ease: "linear" }) }),
  draw: (t, o) => { const hr = o.hit as RRamp | undefined; return stamp({ ...o, ...(hr ? stampLook(t, hr.at, hr.dur) : {}) }); },
  build(pb, o) {
    const s = o.size ?? 40, sans = !!o.sans, cc = o.color ?? C.muted, X0 = r2(o.x), Y0 = r2(o.y);
    const words = o.accentWord ? o.text.split(o.accentWord) : null, runs = words && words.length === 2 ? [words[0], o.accentWord!, words[1]] : [o.text];
    const tcol = o.textColor ?? mixCol(C.text, C.muted, 0.15), lsEm = sans ? -0.03 : 0, fam = sans ? FONT.sans : FONT.mono;
    // the stamp is drawn unrotated at (X0, Y0) into its own stack, then one Transform scales / turns it (place()).
    const sub = new PB(pb.id, pb.label, pb.c, { layers: [], controls: pb.out.controls, published: pb.out.published });
    sub.cnt = pb.cnt;
    const tts = runs.map((r, i) => sub.textTool("Txt", { text: r, x: X0, y: Y0 + r2(s * 0.35), size: s, family: fam, weight: 600, lsEm, color: i === 1 ? o.accent ?? C.accent2 : tcol, anchor: runs.length === 1 ? "middle" : "start" }));
    const full = tts.map((t) => `${t.name}.${TXT}`).join("..");
    const tw = sans ? `SW(${full}, ${n(s)})` : `MW(${full})*${n(s)}*0.6`;
    const pre = `local tw = ${tw} local pw = tw+${n(s * (sans ? 1.2 : 0.8))}`;
    const uses = [sans ? "SW" : "MW"];
    const ph = s * (sans ? 1.55 : 1.3), rest = (sans ? sansWidth(o.text, s) : monoWidth(o.text, s)) + s * (sans ? 1.2 : 0.8);
    if ((o.glow ?? 0) > 0.01) sub.glow({ cx: n(X0), cy: n(Y0), rx: "pw*0.7", ry: n(ph * 1.2), color: o.accent ?? C.accent2, op: n(0.35 * (o.glow ?? 0)), uses, pre, rest: [X0, Y0, rest * 0.7, ph * 1.2] });
    const fill = o.fill ?? (sans ? rgba(C.bg, 0.6) : "none"), rx = sans ? 18 : 8;
    if (parseColor(fill)) liveRect(sub, "Box", { x: `${n(X0)}+R2(-pw/2)`, w: "R2(pw)", y: Y0 + r2(-ph / 2), h: r2(ph), rx, color: fill, vars: [], uses, pre });
    liveRect(sub, "BoxLine", { x: `${n(X0)}+R2(-pw/2)`, w: "R2(pw)", y: Y0 + r2(-ph / 2), h: r2(ph), rx, color: cc, vars: [], uses, pre, stroke: o.strokeW ?? (sans ? 3 : 2) });
    if (runs.length === 1) sub.text(tts[0], runs[0], { key: "Text", name: "Text" });
    else {
      // runs flow like tspans: measured Inter advances (sans) or 0.6 em (mono), centred on X0 as a whole
      const wOf = (t: Tool) => (sans ? `IW(${t.name}.${TXT}, ${n(s)}, IA600, ${n(lsEm)})` : `MW(${t.name}.${TXT})*${n(s)}*0.6`);
      const wu = sans ? ["IW", "IA600"] : ["MW"];
      const tot = tts.map(wOf).join("+");
      const keys = [["Before", "Text Before"], ["Accent", "Accent"], ["After", "Text After"]];
      tts.forEach((t, i) => {
        const left = `${n(X0)}-(${tot})/2${tts.slice(0, i).map((p) => `+${wOf(p)}`).join("")}`;
        t.inputs.Center = X(sub.ex(sub.CP(left, n(Y0 + r2(s * 0.35))), [], wu));
        sub.text(t, runs[i], { key: keys[i][0], name: keys[i][1] });
      });
    }
    const st = stack(sub.out.layers, "Ctl", pb.c.f, `${pb.id}_St`);
    const hr = o.hit as RRamp | undefined;
    const rot = o.rot ?? -6;
    if (!hr) {
      const xf = transform(pb.nm("Mv"), st.out, { pivot: pb.cen(X0, Y0), angle: -r2(rot), size: o.scale ?? 1 });
      pb.image([...st.tools, xf], xf.name, o.opacity != null && o.opacity < 1 ? n(r2(o.opacity)) : undefined);
      return;
    }
    const A = pb.ctl("HitAt", "Hit At", Math.round(hr.at * pb.c.fps), { integer: true }), D = pb.ctl("HitDur", "Hit Dur", Math.round(hr.dur * pb.c.fps), { integer: true });
    const look = `local a = ${A}/${pb.fps} local d = ${D}/${pb.fps} local sc, op = 1.7, 0 if t >= a-d then local k = C((t-(a-d))/(a-(a-d))) sc = 1.7+(1-1.7)*k^3 if t >= a then sc = sc+0.05*math.exp(-(t-a)*9)*math.cos((t-a)*30) end op = C((t-(a-d))/((a-d*0.4)-(a-d))) end`;
    const xf = transform(pb.nm("Mv"), st.out, { pivot: pb.cen(X0, Y0), angle: -r2(rot) });
    xf.inputs.Size = X(pb.ex("R2(sc*1000)/1000", [], ["R2"], look));
    pb.image([...st.tools, xf], xf.name, pb.ex("(R2(op) > 0.001) and R2(op) or 0", [], ["R2"], look));
  },
};

// meterPanel (+ segMeter) ------------------------------------------------------------------------
type CountFmt = { decimals?: number; sep?: string; prefix?: string; suffix?: string };
type MeterP = { name?: string; x: number; y: number; w: number; h?: number; label: string; n?: number; level: Ramp | number; readout?: string; count?: CountFmt & { ramp: Ramp }; readoutK?: Ramp | number; readoutColor?: string };
const meterDef: Def<MeterP> = {
  norm: (o) => ({
    ...o, level: fullRamp(o.level, { dur: 1.2, from: 0, to: o.n ?? 30, ease: "houseOut" }),
    count: o.count ? { ...o.count, ramp: fullRamp(o.count.ramp, { dur: 1.2, from: 0, to: 100, ease: "quartOut" }) } : undefined,
    readoutK: o.readoutK == null ? undefined : fullRamp(o.readoutK, { dur: 0.3, from: 0, to: 1, ease: "houseOut" }),
  }),
  draw: (t, o) => meterPanel({
    x: o.x, y: o.y, w: o.w, h: o.h, label: o.label, n: o.n, level: rampAt(t, o.level as RRamp), readoutColor: o.readoutColor,
    readout: o.count ? fmtCount(rampAt(t, o.count.ramp as RRamp), o.count) : o.readout, readoutK: o.readoutK ? rampAt(t, o.readoutK as RRamp) : 1,
  }),
  build(pb, o) {
    const H = o.h ?? 120, N = o.n ?? 30, mx0 = o.x + 32, mx1 = o.x + o.w - 320, my = o.y + 50, rx = o.x + o.w - 34, ry = my + 30;
    const rc = o.readoutColor ?? C.accent2;
    const lv = pb.ramp("Level", "Level", o.level as RRamp, true);
    pb.glow({ cx: n((mx0 + mx1) / 2), cy: n(my + 15), rx: "640", ry: "120", color: C.accent, op: `0.3*C(vLevel/${n(N)})`, vars: [lv], rest: [(mx0 + mx1) / 2, my + 15, 640, 120] });
    pb.stat([
      h("rect", { x: o.x, y: o.y, width: o.w, height: H, rx: 22, fill: C.bgRaised, stroke: C.border, "stroke-width": 1 }),
      h("text", { x: r2(mx0), y: r2(o.y + 34), "font-family": FONT.mono, "font-size": 21, fill: C.muted }, o.label),
    ], [{ key: "Label", name: "Label" }]);
    const pitch = (mx1 - mx0) / N, sw = pitch - 7;
    pb.stat(Array.from({ length: N }, (_, i) => h("rect", { x: r2(mx0 + i * pitch), y: my, width: r2(sw), height: 30, rx: 5, fill: "none", stroke: C.border, "stroke-width": 1 })));
    for (let i = 0; i < N; i++) {
      liveRect(pb, "Cell", {
        x: n(r2(mx0 + i * pitch)), w: `R2(${n(sw)}*lit)`, y: my, h: 30, rx: 5, color: C.accent,
        opacity: `(lit > 0.01) and ${n(r2(0.55 + 0.4 * (i / N)))} or 0`, vars: [lv], pre: `local lit = C(vLevel-${i})`,
      });
    }
    if (!o.readout && !o.count) { pb.c.warn(`${pb.label}: meterPanel without readout / count: the placeholder dash is not ported`); return; }
    const kv = o.readoutK ? pb.ramp("Readout", "Readout", o.readoutK as RRamp) : null;
    const rk = kv ? "C(vReadout)" : "1";
    // the dotted placeholder shows while the readout is hidden (rk ≤ 0.01)
    if (kv) pb.stat(h("path", { d: `M${rx - 120} ${ry - 12}H${rx}`, stroke: C.muted, "stroke-width": 6, "stroke-linecap": "round", "stroke-dasharray": "2 12", opacity: 0.6 }), [], pb.ex(`(${rk} <= 0.01) and 1 or 0`, [kv]));
    pb.glow({ cx: n(rx - 85), cy: n(ry - 18), rx: "170", ry: "80", color: rc, op: `(${rk} > 0.01) and 0.2*${rk} or 0`, vars: kv ? [kv] : [], rest: [rx - 85, ry - 18, 170, 80] });
    const tt = pb.textTool("Read", { text: o.readout ?? fmtCount((o.count!.ramp as RRamp).to, o.count!), x: rx, y: ry, size: 54, family: FONT.sans, weight: 600, lsEm: -1 / 54, color: rc, anchor: "end" });
    if (o.count) {
      const cv = pb.ramp("Count", "Count", o.count.ramp as RRamp, true);
      tt.inputs.StyledText = X(pb.ex(`Text(FMT(vCount, ${o.count.decimals ?? 0}, ${luaLit(o.count.sep ?? "")}, ${luaLit(o.count.prefix ?? "")}, ${luaLit(o.count.suffix ?? "")}))`, [cv], ["FMT"]));
      pb.text(tt, "", false, kv ? pb.ex(`(${rk} > 0.01) and R2(${rk}) or 0`, [kv], ["R2"]) : undefined);
    } else pb.text(tt, o.readout!, { key: "Readout", name: "Readout" }, kv ? pb.ex(`(${rk} > 0.01) and R2(${rk}) or 0`, [kv], ["R2"]) : undefined);
  },
};

// progressBar --------------------------------------------------------------------------------------
type BarP = { name?: string; x: number; y: number; w: number; h?: number; color?: string; done?: boolean; level?: number; fill: Ramp | number };
const barDef: Def<BarP> = {
  norm: (o) => ({ ...o, fill: fullRamp(o.fill, { dur: 1.2, from: 0, to: 1, ease: "houseOut" }) }),
  draw: (t, o) => progressBar(o.x, o.y, o.w, rampAt(t, o.fill as RRamp), { h: o.h, color: o.color, done: o.done, level: o.level }),
  build(pb, o) {
    const H = o.h ?? 12;
    pb.stat(h("rect", { x: o.x, y: o.y, width: o.w, height: H, rx: H / 2, fill: C.bg, stroke: C.border, "stroke-width": 1 }));
    const fv = pb.ramp("Fill", "Fill", o.fill as RRamp, true);
    liveRect(pb, "Fill", { x: n(o.x), w: `R2(math.max(${n(H)}, ${n(o.w)}*pk))`, y: o.y, h: H, rx: H / 2, color: o.color ?? C.accent2, opacity: `(pk > 0.004) and ${n(r2(o.done ? 1 : o.level ?? 0.6))} or 0`, vars: [fv], pre: "local pk = C(vFill)" });
  },
};

// route ----------------------------------------------------------------------------------------------
type RouteP = { name?: string; pts: Pt[]; draw?: Ramp | number; color?: string; width?: number; glow?: number; dash?: string; head?: boolean; dot?: number };
/** Lua: pathAt over baked points + cumulative lengths → px, py (port px), dir (radians). */
const pathAtLua = (pts: Pt[], kexpr: string) => {
  const c = [0];
  for (let i = 1; i < pts.length; i++) c.push(c[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  return `local PX = {${pts.map((p) => n(p[0])).join(",")}} local PY = {${pts.map((p) => n(p[1])).join(",")}} local CL = {${c.map(n).join(",")}} ` +
    `local LL = CL[#CL]*C(${kexpr}) local i = 2 while i < #CL and CL[i] < LL do i = i+1 end local uu = (LL-CL[i-1])/math.max(1e-6, CL[i]-CL[i-1]) ` +
    `local px = PX[i-1]+(PX[i]-PX[i-1])*uu local py = PY[i-1]+(PY[i]-PY[i-1])*uu local AT = math.atan2 or math.atan local dir = AT(PY[i]-PY[i-1], PX[i]-PX[i-1])`;
};
const rnd = (p: Pt): Pt => [r2(p[0]), r2(p[1])];
const routeDef: Def<RouteP> = {
  norm: (o) => ({ ...o, draw: drawRamp(o.draw) }),
  draw: (t, o) => route({ ...o, k: rampAt(t, o.draw as RRamp) }),
  build(pb, o) {
    if (o.dash) pb.c.warn(`${pb.label}: route dash "${o.dash}" is drawn solid`);
    const cc = o.color ?? C.accent, w = o.width ?? 5, gl = o.glow ?? 1, kv = pb.ramp("Draw", "Draw", o.draw as RRamp);
    const P = o.pts.map(rnd);
    const gate = (op: number) => X(pb.ex(`(vDraw > 0.001) and ${n(op)} or 0`, [kv]));
    if (gl > 0) {
      const t = pb.shape(pb.line("Under", P, { color: cc, width: w * 4, cap: "round", join: "round" }));
      t.inputs.WriteLength = X(pb.ex("C(vDraw)", [kv])); t.inputs.Opacity = gate(r2(0.14 * gl));
    }
    const ln = pb.shape(pb.line("Line", P, { color: cc, width: w, cap: "round", join: "round" }));
    ln.inputs.WriteLength = X(pb.ex("C(vDraw)", [kv])); ln.inputs.Opacity = gate(1);
    const at = pathAtLua(o.pts, "vDraw");
    const end = pathAt(o.pts, 1), endDeg = r2((end.dir * 180) / Math.PI);
    if (o.head) {
      const tri = pb.line("Head", [[0, 0], [-18, -10], [-18, 10]].map(([x, y]) => {
        const a = (endDeg * Math.PI) / 180;
        return [r2(end.p[0]) + x * Math.cos(a) - y * Math.sin(a), r2(end.p[1]) + x * Math.sin(a) + y * Math.cos(a)] as Pt;
      }), { color: cc, width: 0, closed: true, fill: true });
      const pre = `${at} local hx = R2(px) local hy = R2(py) local deg = R2(dir*180/math.pi) local sc = R2(C(vDraw*6))`;
      pb.movable([tri], {
        pivot: [r2(end.p[0]), r2(end.p[1])],
        center: pb.ex(`Point(0.5+(hx-${n(r2(end.p[0]))})/1920, 0.5-(hy-${n(r2(end.p[1]))})/1080)`, [kv], ["R2"], pre),
        angle: pb.ex(`-(deg-${n(endDeg)})`, [kv], ["R2"], pre),
        size: pb.ex("sc", [kv], ["R2"], pre),
      }, pb.ex("(vDraw > 0.001 and C(vDraw*6) > 0.001) and 1 or 0", [kv], ["R2"], pre));
    }
    if (o.dot) {
      const r = o.dot;
      for (const [rr, op] of [[r * 3, 0.16], [r, 1]] as const) {
        const e = sEllipse(pb.nm("Dot"), { tx: 0, ty: 0, w: len(2 * r2(rr)), h: len(2 * r2(rr)) }, { color: solid(cc), opacity: op });
        e.inputs["Translate.X"] = X(pb.ex(pb.SX("R2(px)"), [kv], ["R2"], at));
        e.inputs["Translate.Y"] = X(pb.ex(pb.SY("R2(py)"), [kv], ["R2"], at));
        e.inputs.Opacity = X(pb.ex(`(vDraw > 0.001) and ${n(op)} or 0`, [kv]));
        pb.shape(e);
      }
    }
  },
};

// leader --------------------------------------------------------------------------------------------
type LeaderP = { name?: string; a: Pt; b: Pt; draw?: Ramp | number; bend?: number; color?: string; width?: number; dash?: string; dot?: boolean; opacity?: number };
const leaderDef: Def<LeaderP> = {
  norm: (o) => ({ ...o, draw: drawRamp(o.draw) }),
  draw: (t, o) => leader({ ...o, k: rampAt(t, o.draw as RRamp) }),
  build(pb, o) {
    if (o.dash) pb.c.warn(`${pb.label}: leader dash "${o.dash}" is drawn solid`);
    const cc = o.color ?? mixCol(C.border, C.accent2, 0.55), op = o.opacity != null && o.opacity < 1 ? r2(o.opacity) : 1, kv = pb.ramp("Draw", "Draw", o.draw as RRamp);
    let pts: Pt[], wl: string;
    if (o.bend) {
      // The JS draws the curve up to PARAMETER k; WriteLength is an arc-length fraction: map k through a baked table.
      const NS = 96, P: Pt[] = Array.from({ length: NS + 1 }, (_, i) => bendPt(o.a, o.b, o.bend!, i / NS)), c = [0];
      for (let i = 1; i <= NS; i++) c.push(c[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]));
      pts = P.map(rnd);
      wl = `local CL = {${c.map((v) => n(v / c[NS])).join(",")}} local q = C(vDraw)*${NS} local i = math.min(${NS - 1}, math.floor(q)) local wl = CL[i+1]+(CL[i+2]-CL[i+1])*(q-i)`;
    } else { pts = [rnd(o.a), rnd(o.b)]; wl = "local wl = C(vDraw)"; }
    const ln = pb.shape(pb.line("Line", pts, { color: cc, width: o.width ?? 1.5, opacity: op }));
    ln.inputs.WriteLength = X(pb.ex("wl", [kv], [], wl));
    ln.inputs.Opacity = X(pb.ex(`(vDraw > 0.001) and ${n(op * alphaOf(cc))} or 0`, [kv]));
    if (o.dot !== false) {
      const e = pb.shape(sEllipse(pb.nm("Dot"), { tx: pb.sxy(r2(o.a[0]), 0)[0], ty: pb.sxy(0, r2(o.a[1]))[1], w: len(7), h: len(7) }, { color: solid(cc), opacity: op }));
      e.inputs.Opacity = X(pb.ex(`(vDraw > 0.001) and ${n(op * alphaOf(cc))} or 0`, [kv]));
    }
  },
};

// arrowLine -------------------------------------------------------------------------------------------
type ArrowP = { name?: string; a: Pt; b: Pt; draw?: Ramp | number; color?: string; width?: number; head?: number };
const arrowDef: Def<ArrowP> = {
  norm: (o) => ({ ...o, draw: drawRamp(o.draw) }),
  draw: (t, o) => arrowLine(o.a, o.b, rampAt(t, o.draw as RRamp), o.color ?? C.accent2, o.width ?? 2, o.head ?? 14),
  build(pb, o) {
    const cc = o.color ?? C.accent2, w = o.width ?? 2, hd = o.head ?? 14, kv = pb.ramp("Draw", "Draw", o.draw as RRamp);
    const ln = pb.shape(pb.line("Line", [rnd(o.a), rnd(o.b)], { color: cc, width: w, cap: "round", opacity: 0.85 }));
    ln.inputs.WriteLength = X(pb.ex("C(vDraw)", [kv]));
    ln.inputs.Opacity = X(pb.ex("(vDraw > 0.001) and 0.85 or 0", [kv]));
    const dir = Math.atan2(o.b[1] - o.a[1], o.b[0] - o.a[0]);
    const hp = (s: number): Pt => [r2(o.b[0] - Math.cos(dir + s) * hd), r2(o.b[1] - Math.sin(dir + s) * hd)];
    const chev = pb.line("Chev", [hp(0.7), rnd(o.b), hp(-0.7)], { color: cc, width: w, cap: "round", join: "round" });
    const pre = `local k = vDraw local tx = ${n(o.a[0])}+(${n(o.b[0] - o.a[0])})*k local ty = ${n(o.a[1])}+(${n(o.b[1] - o.a[1])})*k`;
    pb.movable([chev], { pivot: o.b, center: pb.ex(`Point(0.5+(tx-${n(o.b[0])})/1920, 0.5-(ty-${n(o.b[1])})/1080)`, [kv], [], pre) }, pb.ex("(vDraw > 0.001) and 1 or 0", [kv]));
  },
};

// counter (countTo text) -------------------------------------------------------------------------------
type CounterP = CountFmt & { name?: string; x: number; y: number; count: Ramp; size?: number; mono?: boolean; weight?: number; color?: string; anchor?: "start" | "middle" | "end"; lsEm?: number };
/** The JS drawing of a counter: one text node with fmtCount(value). */
export function countText(o: CounterP, v: number): VNode {
  return h("text", {
    x: r2(o.x), y: r2(o.y), "text-anchor": o.anchor && o.anchor !== "start" ? o.anchor : undefined, "font-family": o.mono ? FONT.mono : FONT.sans,
    "font-size": o.size ?? 64, "font-weight": o.weight ?? 600, "letter-spacing": o.lsEm ? `${o.lsEm}em` : undefined, fill: o.color ?? C.text,
  }, fmtCount(v, o));
}
const counterDef: Def<CounterP> = {
  norm: (o) => ({ ...o, count: fullRamp(o.count, { dur: 1.2, from: 0, to: 100, ease: "quartOut" }) }),
  draw: (t, o) => countText(o, rampAt(t, o.count as RRamp)),
  build(pb, o) {
    const cv = pb.ramp("Count", "Count", o.count as RRamp, true);
    const tt = pb.textTool("Num", { text: fmtCount((o.count as RRamp).to, o), x: r2(o.x), y: r2(o.y), size: o.size ?? 64, family: o.mono ? FONT.mono : FONT.sans, weight: o.weight ?? 600, color: o.color ?? C.text, anchor: o.anchor, lsEm: o.lsEm });
    tt.inputs.StyledText = X(pb.ex(`Text(FMT(vCount, ${o.decimals ?? 0}, ${luaLit(o.sep ?? "")}, ${luaLit(o.prefix ?? "")}, ${luaLit(o.suffix ?? "")}))`, [cv], ["FMT"]));
    pb.text(tt, "", false);
  },
};

// typed text ----------------------------------------------------------------------------------------------
type TypedP = { name?: string; x: number; y: number; text: string; at?: number; type?: Ramp; cps?: number; jitter?: number; seed?: number; size?: number; mono?: boolean; weight?: number; color?: string; cursor?: boolean; cursorColor?: string };
/** The JS drawing of a typed line: typed() text + a block cursor after it (solid while typing, blinks at 1.06 s). */
export function typedLine(o: TypedP, t: number): VNode {
  const s = o.size ?? 36, at = o.type?.at ?? o.at ?? 0;
  const T = typed(o.text, t, at, o.cps ?? 32, { jitter: o.jitter, seed: o.seed });
  const w = o.mono === false ? interWidth(T.shown, s, o.weight ?? 400) : monoWidth(T.shown, s);
  return g({},
    T.shown ? h("text", { x: r2(o.x), y: r2(o.y), "font-family": o.mono === false ? FONT.sans : FONT.mono, "font-size": s, "font-weight": o.weight ?? 400, fill: o.color ?? C.text, "xml:space": "preserve" }, T.shown) : null,
    o.cursor !== false && T.cursorOn ? h("rect", { x: r2(o.x + w + 0.08 * s), y: r2(o.y - 0.78 * s), width: r2(0.55 * s), height: r2(0.95 * s), fill: o.cursorColor ?? C.accent2 }) : null);
}
const typedDef: Def<TypedP> = {
  norm: (o) => ({ ...o, type: fullRamp(o.type ?? o.at ?? 0, { dur: 0, from: 0, to: 1, ease: "linear" }) }),
  draw: (t, o) => typedLine(o, t),
  build(pb, o) {
    const s = o.size ?? 36, mono = o.mono !== false, wt = o.weight ?? 400, j = o.jitter ?? 0.45, seed = o.seed ?? 7;
    const src = pb.aux(pb.textTool("Src", { text: o.text, x: o.x, y: o.y, size: s, family: mono ? FONT.mono : FONT.sans, weight: wt, color: o.color ?? C.text }));
    pb.pubText(src, { key: "Text", name: "Text" });
    const A = pb.ctl("TypeAt", "Type At", Math.round((o.type as RRamp).at * pb.c.fps), { integer: true });
    const CPS = pb.ctl("CPS", "Chars/Sec", o.cps ?? 32, { min: 1, max: 120 });
    const U8 = '"[\\1-\\127\\194-\\244][\\128-\\191]*"';
    const pre = `local s = ${src.name}.${TXT} local a = ${A}/${pb.fps} local cps = ${CPS} local acc, nn, i, b = a, 0, 0, 0 ` +
      `for c in string.gmatch(s, ${U8}) do local d = (1/cps)*(1+(H(${n(seed)}+i*1.37)-0.5)*2*${n(j)}) if #c == 1 and string.find(".,!?;:", c, 1, true) then d = d+0.12 end ` +
      `if acc+d > t then break end acc = acc+d nn = nn+1 b = b+#c i = i+1 end local shown = string.sub(s, 1, b) local done = nn >= MW(s)`;
    const uses = ["H", "MW", "R2", ...(mono ? [] : ["IW", `IA${interW(wt)}`])];
    const vis = pb.textTool("Txt", { text: o.text, x: r2(o.x), y: r2(o.y), size: s, family: mono ? FONT.mono : FONT.sans, weight: wt, color: o.color ?? C.text });
    vis.inputs.StyledText = X(pb.ex("Text(shown)", [], uses, pre));
    pb.text(vis, "", false);
    if (o.cursor !== false) {
      const wexpr = mono ? `nn*${n(s)}*0.6` : `IW(shown, ${n(s)}, IA${interW(wt)}, 0)`;
      const cur = sRectangle(pb.nm("Cur"), { tx: 0, ty: pb.sxy(0, r2(o.y - 0.78 * s) + r2(0.95 * s) / 2)[1], w: len(r2(0.55 * s)), h: len(r2(0.95 * s)) }, { color: solid(o.cursorColor ?? C.accent2) });
      const cpre = `${pre} local x = t-(done and acc or a) local ph = x-math.floor(x/1.06)*1.06 local on = ((not done) and t >= a) or ph < 0.53`;
      cur.inputs["Translate.X"] = X(pb.ex(pb.SX(`R2(${n(o.x)}+${wexpr}+${n(0.08 * s)})+${n(r2(0.55 * s) / 2)}`), [], uses, cpre));
      cur.inputs.Opacity = X(pb.ex("on and 1 or 0", [], uses, cpre));
      pb.shape(cur);
    }
  },
};

// ---------- registry + public API ------------------------------------------------------------------------
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const PORTS: Record<string, Def<any>> = {
  monoChip: chipDef, checkMark: markDef("check"), crossMark: markDef("cross"), checkRow: rowDef, checklistPanel: panelDef, stamp: stampDef,
  meterPanel: meterDef, progressBar: barDef, route: routeDef, leader: leaderDef, arrowLine: arrowDef, counter: counterDef, typed: typedDef,
};
export type PortKind = keyof typeof PORTS;

/** Snap every ramp in opts to whole frames (any object with at + dur + ease). */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function snapAll(v: any, fps: number): any {
  if (Array.isArray(v)) return v.map((x) => snapAll(x, fps));
  if (v && typeof v === "object") {
    if (typeof v.at === "number" && typeof v.dur === "number" && typeof v.ease === "string") return snapRamp(v as RRamp, fps);
    const o: Record<string, unknown> = {};
    for (const k in v) o[k] = snapAll(v[k], fps);
    return o;
  }
  return v;
}

/** Port options with defaults filled and beats snapped to frames of fps (what the comp's controls hold). */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function resolvePort(kind: string, o: any, fps: number): any {
  const d = PORTS[kind];
  if (!d) throw new Error(`fusion port: unknown kind ${kind}`);
  return snapAll(d.norm(o), fps);
}

/** The JS drawing of a port at time t (seconds) with its beats snapped to fps — the same picture the comp renders. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function portAt(kind: string, o: any, t: number, fps: number): VNode | null {
  return PORTS[kind].draw(t, resolvePort(kind, o, fps));
}

/** Mark a port in a drawing: a plain SVG <g> holding the recipe at its final pose (HyperFrames / Remotion still draw it). */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function port(kind: string, o: any): VNode {
  const d = PORTS[kind];
  if (!d) throw new Error(`fusion port: unknown kind ${kind}`);
  return g({ "data-fu-port": JSON.stringify({ kind, o }) }, d.draw(1e6, d.norm(o)));
}

/** One entry per port in a comp: its id, controls and the resolved options (seconds, snapped). */
export type PortInfo = { id: string; kind: string; label: string; opts: unknown; controls: string[] };

/** Build one port (called by the translator through toFusion). */
export function buildPort(kind: string, o: unknown, id: string, c: PortCtx): { out: PortOut; info: PortInfo } {
  const r = resolvePort(kind, o, c.fps);
  const label = (r as { name?: string }).name ?? id;
  const out: PortOut = { layers: [], controls: {}, published: [] };
  PORTS[kind].build(new PB(id, label, c, out), r);
  return { out, info: { id, kind, label, opts: r, controls: Object.keys(out.controls) } };
}

export const portId = luaId;

/** BK.fusion.ports.<kind>(opts): a drawing node marked as a port. */
export const ports = Object.fromEntries(Object.keys(PORTS).map((k) => [k, (o: unknown) => port(k, o)])) as Record<string, (o: any) => VNode>; // eslint-disable-line @typescript-eslint/no-explicit-any

void Lk; void seg;
