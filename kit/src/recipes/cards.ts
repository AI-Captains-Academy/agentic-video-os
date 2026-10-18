// recipes/cards.ts — window / terminal frames, prototype cards, idea + ghost cards, feed (slop) cards,
// demo app card, pinned note card, copies icon, scrolling feed rows, trending list, edit timeline strip.
// idea card, slop cards, habit demo, note card, trending list, montage quads.

import { h, g, VNode } from "../vnode";
import { C, FONT } from "../brand";
import { clamp, frac, hash, mixCol, r2, rgba } from "../core";
import { polyPath, starPts } from "../shapes";
import { f2, glowPool, monoText, place, Kid } from "./util";

export type WindowOpts = { x: number; y: number; w: number; h: number; head?: number; title?: string; rx?: number; glow?: number; glowColor?: string; border?: string; fillOpacity?: number; dots?: "filled" | "hollow"; clipKey?: string };

/** Window frame: raised panel, header rule, three dots, mono title. clipKey → also emits clipPath id `${clipKey}` for the body. */
export function windowFrame(o: WindowOpts): VNode {
  const hd = o.head ?? 64, rx = o.rx ?? 24, kids: Kid[] = [];
  if (o.clipKey) kids.push(h("defs", {}, h("clipPath", { id: o.clipKey }, h("rect", { x: o.x + 1, y: o.y + hd + 1, width: o.w - 2, height: o.h - hd - 2 }))));
  kids.push(h("rect", { x: o.x, y: o.y, width: o.w, height: o.h, rx, fill: C.bgRaised, "fill-opacity": o.fillOpacity ?? 0.86, stroke: o.border ?? C.border, "stroke-width": 1 }));
  if ((o.glow ?? 0.5) > 0.01) kids.push(glowPool(o.x + o.w * 0.4, o.y + o.h * 0.3, o.w * 0.55, o.h * 0.55, o.glowColor ?? C.accent, 0.16 * (o.glow ?? 0.5) * 2));
  kids.push(h("path", { d: `M${o.x} ${o.y + hd}H${o.x + o.w}`, stroke: C.border, "stroke-width": 1 }));
  const dy = o.y + hd / 2, hollow = o.dots === "hollow";
  [0, 1, 2].forEach((i) => kids.push(h("circle", { cx: o.x + 30 + i * 22, cy: dy, r: 6, fill: hollow ? "none" : C.border, stroke: hollow ? C.muted : undefined, "stroke-width": hollow ? 1.2 : undefined })));
  if (o.title) kids.push(monoText(o.x + 110, dy + 7, o.title, 20, C.muted));
  return g({}, ...kids);
}

export type TerminalOpts = { cx: number; cy: number; w?: number; h?: number; title?: string; cmd?: string; cursorOn?: boolean; lines?: number[]; t?: number; preview?: boolean; scale?: number; opacity?: number; rot?: number };

/** terminal card: frame, "$ cmd" + block cursor, placeholder lines, optional live preview cells. Centre (cx, cy). */
export function terminalCard(o: TerminalOpts): VNode | null {
  const W = o.w ?? 600, H = o.h ?? 400, x0 = -W / 2, y0 = -H / 2, t = o.t ?? 0, cmd = o.cmd ?? "$ run demo";
  const kids: Kid[] = [
    h("rect", { x: x0, y: y0, width: W, height: H, rx: 22, fill: C.bgRaised, stroke: C.border, "stroke-width": 1.5 }),
    glowPool(x0 + W * 0.3, y0 + H * 0.35, W * 0.53, H * 0.5, C.accent, 0.16),
    h("path", { d: `M${x0} ${y0 + 52}H${-x0}`, stroke: C.border, "stroke-width": 1.5 }),
    ...[0, 1, 2].map((i) => h("circle", { cx: x0 + 32 + i * 22, cy: y0 + 26, r: 6, fill: C.border })),
    monoText(x0 + 112, y0 + 33, o.title ?? "prototype", 20, C.muted),
    monoText(x0 + 40, y0 + 110, cmd, 24, C.text, "start", 0.9),
  ];
  if (o.cursorOn ?? true) kids.push(h("rect", { x: f2(x0 + 40 + cmd.length * 14.4 + 6), y: y0 + 88, width: 3, height: 28, fill: C.text, opacity: 0.8 }));
  (o.lines ?? [300, 220]).forEach((lw, i) => kids.push(h("rect", { x: x0 + 40, y: y0 + 142 + i * 24, width: lw, height: 10, rx: 5, fill: C.muted, opacity: r2(0.45 - 0.13 * i) })));
  if (o.preview ?? true) for (let i = 0; i < 3; i++) {
    const on = 0.35 + 0.35 * (0.5 + 0.5 * Math.sin(t * 2.2 + i * 1.7));
    kids.push(h("rect", { x: -x0 - 200, y: y0 + 88 + i * 46, width: 160, height: 32, rx: 8, fill: C.accent, opacity: r2(on * 0.5), stroke: C.accent, "stroke-width": 1 }));
  }
  return place(o.cx, o.cy, o, ...kids);
}

/** Big "demo ✓" badge : accent2 outline pill + glow. Centre (cx, cy), label, scale, opacity. */
export function demoBadge(cx: number, cy: number, label = "demo ✓", scale = 1, opacity = 1): VNode | null {
  const w = Math.max(240, label.length * 21.6 + 60);
  return place(cx, cy, { scale, opacity },
    glowPool(0, 0, w * 0.9, 90, C.accent2, 0.16),
    h("rect", { x: -w / 2, y: -38, width: w, height: 76, rx: 16, fill: rgba(C.accent2, 0.08), stroke: C.accent2, "stroke-width": 2 }),
    h("text", { x: 0, y: 13, "text-anchor": "middle", "font-family": FONT.mono, "font-size": 36, "font-weight": 500, fill: C.accent2 }, label));
}

export type ProtoOpts = { cx: number; cy: number; stage?: 0 | 1 | 2; k?: number; label?: string; glow?: number; glint?: number; w?: number; h?: number; scale?: number; opacity?: number; key?: string };

/** prototype card. stage 0 mock-up (wireframe) · 1 half-baked (half solid) · 2 working (UI + "demo ✓"). k 0..1 content fill (0 = dashed blank). glint 0..1 sweep. */
export function protoCard(o: ProtoOpts): VNode | null {
  const W = o.w ?? 300, H = o.h ?? 210, x0 = -W / 2, y0 = -H / 2, k = clamp(o.k ?? 1), st = o.stage ?? 2, gl = o.glow ?? 0, key = o.key ?? `proto${st}`;
  const kids: Kid[] = [];
  const bord = mixCol(C.border, C.accent2, Math.min(1, 0.85 * gl + (st === 2 ? 0.35 * k : 0)));
  if (gl > 0.01) kids.push(glowPool(0, 0, W * 0.83, H * 0.9, C.accent2, 0.2 * gl));
  kids.push(h("rect", { x: x0, y: y0, width: W, height: H, rx: 16, fill: C.bgRaised, stroke: k > 0.01 || gl > 0 ? bord : C.muted, "stroke-width": 1.5, "stroke-dasharray": k > 0.5 ? undefined : "6 6" }));
  kids.push(h("path", { d: `M${x0} ${y0 + 34}H${-x0}`, stroke: C.border, "stroke-width": 1 }));
  for (let d = 0; d < 3; d++) kids.push(h("circle", { cx: x0 + 20 + d * 16, cy: y0 + 17, r: 4.5, fill: "none", stroke: C.muted, "stroke-width": 1.2, opacity: 0.8 }));
  if (k > 0.01) {
    const c: Kid[] = [], ix = -128, iy = -58, iw = 110, ih = 86;
    const bar = (y: number, w: number, col: string, op: number, dash?: string) => h("path", { d: `M-4 ${y}H${-4 + w}`, stroke: col, "stroke-width": 6, "stroke-linecap": "round", "stroke-dasharray": dash, opacity: op });
    if (st === 0) {
      c.push(h("rect", { x: ix, y: iy, width: iw, height: ih, rx: 6, fill: "none", stroke: C.muted, "stroke-width": 1.4 }));
      c.push(h("path", { d: `M${ix} ${iy}L${ix + iw} ${iy + ih}M${ix + iw} ${iy}L${ix} ${iy + ih}`, stroke: C.muted, "stroke-width": 1, opacity: 0.7 }));
      c.push(bar(-50, 120, C.muted, 0.8, "2 10"), bar(-32, 92, C.muted, 0.8, "2 10"), bar(-14, 108, C.muted, 0.8, "2 10"));
      c.push(h("rect", { x: -4, y: 2, width: 82, height: 24, rx: 6, fill: "none", stroke: C.muted, "stroke-width": 1.4, "stroke-dasharray": "4 4" }));
    } else if (st === 1) {
      c.push(h("rect", { x: ix, y: iy, width: iw, height: ih, rx: 6, fill: C.accent, "fill-opacity": 0.35, stroke: C.accent, "stroke-width": 1.4 }));
      c.push(bar(-50, 120, C.text, 0.75), bar(-32, 74, C.text, 0.55), bar(-14, 108, C.muted, 0.8, "2 10"));
      c.push(h("rect", { x: -4, y: 2, width: 82, height: 24, rx: 6, fill: "none", stroke: C.accent2, "stroke-width": 1.4, "stroke-dasharray": "4 4", opacity: 0.8 }));
    } else {
      c.push(h("rect", { x: ix, y: iy, width: iw, height: ih, rx: 6, fill: C.accent, "fill-opacity": 0.5, stroke: C.accent, "stroke-width": 1.4 }));
      c.push(h("path", { d: `M${ix + 14} ${iy + ih - 16}L${ix + 44} ${iy + 40}L${ix + 64} ${iy + 58}L${ix + 96} ${iy + 22}`, fill: "none", stroke: C.text, "stroke-width": 2, "stroke-linejoin": "round", opacity: 0.85 }));
      c.push(bar(-50, 120, C.text, 0.9), bar(-32, 92, C.text, 0.7), bar(-14, 108, C.text, 0.7));
      c.push(h("rect", { x: -4, y: 2, width: 82, height: 24, rx: 6, fill: C.accent2 }), h("text", { x: 37, y: 19, "text-anchor": "middle", "font-family": FONT.mono, "font-size": 14, fill: C.bg }, "run"));
      c.push(monoText(-x0 - 16, y0 + 23, "demo ✓", 15, C.accent2, "end"));
    }
    kids.push(g({ opacity: r2(k) }, ...c));
  }
  kids.push(h("path", { d: `M${x0} ${y0 + H - 50}H${-x0}`, stroke: C.border, "stroke-width": 1 }));
  if (k > 0.01 && o.label) kids.push(monoText(x0 + 20, y0 + H - 18, o.label, 22, st === 2 ? C.accent2 : C.text, "start", k));
  if (k < 0.99) kids.push(h("path", { d: `M${x0 + 20} ${y0 + H - 25}H${x0 + 150}`, stroke: C.muted, "stroke-width": 6, "stroke-linecap": "round", "stroke-dasharray": "2 10", opacity: r2(0.7 * (1 - k)) }));
  const gk = o.glint ?? 0;
  if (gk > 0 && gk < 1) {
    kids.push(h("defs", {}, h("clipPath", { id: `${key}-clip` }, h("rect", { x: x0, y: y0, width: W, height: H, rx: 16 })),
      h("linearGradient", { id: `${key}-gl`, x1: "0", x2: "1" }, h("stop", { offset: "0%", "stop-color": "#F4FFD6", "stop-opacity": 0 }), h("stop", { offset: "50%", "stop-color": "#F4FFD6", "stop-opacity": 0.35 }), h("stop", { offset: "100%", "stop-color": "#F4FFD6", "stop-opacity": 0 }))));
    kids.push(g({ "clip-path": `url(#${key}-clip)` }, h("rect", { x: f2(x0 - 140 + (W + 180) * gk), y: y0 - 20, width: 70, height: H + 40, fill: `url(#${key}-gl)`, transform: "skewX(-18)", opacity: r2(0.5 * Math.sin(gk * Math.PI)) })));
  }
  return place(o.cx, o.cy, o, ...kids);
}

/** idea card: small abstract card (header dots + three bars). Centre (cx, cy), w, h, accent2 0..1 border, scale, opacity. */
export function miniCard(o: { cx: number; cy: number; w?: number; h?: number; accent2: number; scale?: number; opacity?: number; rot?: number }): VNode | null {
  const W = o.w ?? 150, H = o.h ?? 104, accent2 = clamp(o.accent2 ?? 0);
  return place(o.cx, o.cy, o,
    accent2 > 0.01 ? glowPool(0, 0, W * 0.9, H * 0.9, C.accent2, 0.2 * accent2) : null,
    h("rect", { x: -W / 2, y: -H / 2, width: W, height: H, rx: 12, fill: C.bgRaised, stroke: mixCol(C.border, C.accent2, accent2), "stroke-width": f2(1.2 + 0.6 * accent2) }),
    h("path", { d: `M${-W / 2} ${-H / 2 + 20}H${W / 2}`, stroke: C.border, "stroke-width": 1 }),
    ...[0, 1, 2].map((i) => h("circle", { cx: -W / 2 + 12 + i * 9, cy: -H / 2 + 10, r: 2.6, fill: C.muted, opacity: 0.6 })),
    h("rect", { x: -W / 2 + 12, y: -6, width: W * 0.41, height: 8, rx: 4, fill: C.accent, opacity: 0.6 }),
    h("rect", { x: -W / 2 + 12, y: 10, width: W * 0.59, height: 6, rx: 3, fill: C.muted, opacity: 0.45 }),
    h("rect", { x: -W / 2 + 12, y: 24, width: W * 0.32, height: 6, rx: 3, fill: C.muted, opacity: 0.32 }));
}

/** ghost card: accent hairline card with a mono title ("new thing"). Centre (cx, cy), label, scale, opacity. */
export function ghostCard(o: { cx: number; cy: number; label?: string; scale?: number; opacity?: number; rot?: number }): VNode | null {
  return place(o.cx, o.cy, o,
    h("rect", { x: -150, y: -100, width: 300, height: 200, rx: 16, fill: C.bgRaised, "fill-opacity": 0.6, stroke: C.accent, "stroke-width": 1.5 }),
    h("path", { d: "M-150 -66H150", stroke: C.accent, "stroke-width": 1, opacity: 0.6 }),
    ...[0, 1, 2].map((i) => h("circle", { cx: -128 + i * 14, cy: -83, r: 4, fill: C.accent, opacity: 0.7 })),
    monoText(-126, -14, o.label ?? "new thing", 22, C.text, "start", 0.85),
    h("rect", { x: -126, y: 14, width: 180, height: 8, rx: 4, fill: C.muted, opacity: 0.45 }),
    h("rect", { x: -126, y: 54, width: 100, height: 26, rx: 8, fill: "none", stroke: C.muted, "stroke-width": 1, opacity: 0.6 }));
}

export type FeedCardOpts = { x: number; y: number; kind?: "video" | "app"; label?: string; cta?: string; sy?: number; scale?: number; opacity?: number; border?: string };

/** slop card 320×150: "video" = play thumbnail + title bars, "app" = star icon + "try free". Top-left (x, y); sy squash about the bottom. */
export function feedCard(o: FeedCardOpts): VNode | null {
  const CW = 320, CH = 150, s = o.scale ?? 1, op = o.opacity ?? 1;
  if (op <= 0.001) return null;
  const kids: Kid[] = [h("rect", { x: 0, y: 0, width: CW, height: CH, rx: 16, fill: C.bgRaised, stroke: o.border ?? C.border, "stroke-width": 1.2 })];
  if ((o.kind ?? "video") === "video") {
    kids.push(h("rect", { x: 16, y: 16, width: 128, height: 118, rx: 10, fill: C.accent, "fill-opacity": 0.32 }),
      h("path", { d: "M66 58L66 92L94 75Z", fill: C.text, opacity: 0.85 }),
      h("rect", { x: 160, y: 26, width: 136, height: 10, rx: 5, fill: C.muted, opacity: 0.55 }),
      h("rect", { x: 160, y: 46, width: 96, height: 10, rx: 5, fill: C.muted, opacity: 0.38 }),
      monoText(160, 112, o.label ?? "ai tutorial", 20, C.text, "start", 0.85));
  } else {
    kids.push(h("rect", { x: 16, y: 16, width: 72, height: 72, rx: 18, fill: C.accent, "fill-opacity": 0.5 }),
      h("path", { d: polyPath(starPts(52, 52, 20, 0.3, 4)), fill: C.text, opacity: 0.9 }),
      monoText(104, 46, o.label ?? "gpt wrapper", 20, C.text, "start", 0.85),
      h("rect", { x: 104, y: 62, width: 120, height: 9, rx: 4.5, fill: C.muted, opacity: 0.45 }),
      h("rect", { x: 16, y: 106, width: 104, height: 28, rx: 14, fill: "none", stroke: C.muted, "stroke-width": 1, opacity: 0.7 }),
      monoText(68, 125, o.cta ?? "try free", 15, C.muted, "middle"));
  }
  return g({ transform: `translate(${f2(o.x + (CW * s) / 2)} ${f2(o.y + CH * s)}) scale(${r2(s * 1000) / 1000} ${r2(s * (o.sy ?? 1) * 1000) / 1000}) translate(${-CW / 2} ${-CH})`, opacity: op < 1 ? r2(op) : undefined }, ...kids);
}

export type HabitAppOpts = { x: number; y: number; w?: number; h?: number; t?: number; fill?: number; rows?: string[]; done?: number[]; url?: string; title?: string; bar?: number; scale?: number; opacity?: number };

/** demo app card ("Habits"): browser header, rows of dots that fill (fill 0..1), progress bar. Top-left (x, y). */
export function habitApp(o: HabitAppOpts): VNode | null {
  const W = o.w ?? 360, H = o.h ?? 262, t = o.t ?? 0, rows = o.rows ?? ["read", "run", "write"], done = o.done ?? [5, 6, 4], fk = clamp(o.fill ?? 1);
  const kids: Kid[] = [
    h("rect", { x: 0, y: 0, width: W, height: H, rx: 20, fill: C.bgRaised, stroke: mixCol(C.border, C.accent2, 0.4), "stroke-width": 1 }),
    h("path", { d: `M0 44H${W}`, stroke: C.border, "stroke-width": 1 }),
    h("circle", { cx: 22, cy: 22, r: 4.5, fill: C.accent2, opacity: r2(0.6 + 0.4 * (0.5 + 0.5 * Math.sin(t * 3))) }),
    monoText(36, 28, o.url ?? "localhost:3000", 16, C.muted),
    h("text", { x: 22, y: 82, "font-family": FONT.sans, "font-size": 22, "font-weight": 600, fill: C.text }, o.title ?? "Habits"),
  ];
  const n = rows.length * 7;
  rows.forEach((lab, r) => {
    kids.push(monoText(22, 118 + r * 44, lab, 18, C.text));
    for (let i = 0; i < 7; i++) {
      const cx = 132 + i * 30, cy = 112 + r * 44, idx = r * 7 + i;
      const on = clamp(fk * n - idx) * (i < (done[r] ?? 7) ? 1 : 0);
      const sweep = 0.5 + 0.5 * Math.sin(t * 1.3 - i * 0.55 - r * 0.8);
      kids.push(h("circle", { cx, cy, r: 9, fill: C.accent2, opacity: r2(on * (0.7 + 0.3 * sweep)) }));
      kids.push(h("circle", { cx, cy, r: 9, fill: "none", stroke: on > 0.5 ? C.accent2 : C.muted, "stroke-width": 1.2, opacity: r2(on > 0.5 ? 0.6 : 0.55 + (i === done[r] ? 0.35 * sweep : 0)) }));
    }
  });
  const bk = clamp(o.bar ?? fk);
  kids.push(h("rect", { x: 22, y: H - 26, width: W - 44, height: 6, rx: 3, fill: C.border }));
  if (bk > 0.01) kids.push(h("rect", { x: 22, y: H - 26, width: f2((W - 44) * bk * (0.72 + 0.06 * Math.sin(t * 0.9))), height: 6, rx: 3, fill: C.accent }));
  return place(o.x, o.y, o, ...kids);
}

/** Copies icon : n stacked mini cards, front one accent. Top-left (x, y), w, step px. */
export function copiesIcon(x: number, y: number, w = 64, n = 3, step = 12): VNode {
  const hh = w * 0.69, kids: Kid[] = [];
  for (let i = n - 1; i >= 0; i--) {
    const cx = x + i * step, cy = y + i * step;
    kids.push(h("rect", { x: cx, y: cy, width: w, height: f2(hh), rx: w / 8, fill: C.bgRaised, stroke: i === 0 ? C.accent : C.border, "stroke-width": 1.2 }),
      h("rect", { x: f2(cx + w / 8), y: f2(cy + hh / 5), width: f2(w * 0.34), height: f2(hh * 0.32), rx: 3, fill: C.accent, opacity: 0.55 }));
  }
  return g({}, ...kids);
}

export type NoteOpts = { cx: number; top: number; w?: number; h?: number; kicker?: string; title?: string; sub?: string; copies?: boolean; rot?: number; scale?: number; opacity?: number };

/** note card. Pivot = TOP CENTRE (cx, top), so rot swings it on a pin. Kicker dot + mono kicker, big sans title, mono sub, copies icon. */
export function noteCard(o: NoteOpts): VNode | null {
  const W = o.w ?? 300, H = o.h ?? 160, sc = W / 300;
  return place(o.cx, o.top, o,
    glowPool(-60 * sc, 50 * sc, 220 * sc, 140 * sc, C.accent, 0.32),
    g({ transform: sc !== 1 ? `scale(${r2(sc)})` : undefined },
      h("rect", { x: -150, y: 0, width: 300, height: H / sc, rx: 20, fill: C.bgRaised, stroke: C.accent, "stroke-width": 1.5 }),
      h("circle", { cx: -120, cy: 30, r: 5, fill: C.accent2 }), monoText(-106, 36, o.kicker ?? "noted", 17, C.muted),
      h("text", { x: -124, y: 104, "font-family": FONT.sans, "font-size": 62, "font-weight": 600, "letter-spacing": "-0.03em", fill: C.text }, o.title ?? "Slop"),
      o.sub ? monoText(-122, 140, o.sub, 19, C.text, "start", 0.85) : null,
      o.copies === false ? null : copiesIcon(46, 34, 64, 3, 12)));
}

export type FeedRowsOpts = { x: number; y: number; w: number; h: number; kind?: "post" | "commit"; offset?: number; rowH?: number; items?: string[]; clipKey: string };

/** scrolling rows clipped to a box: "post" (avatar, bars, heart count) or "commit" (sha, message, age). offset = scroll px (t × speed). */
export function feedRows(o: FeedRowsOpts): VNode {
  const R = o.rowH ?? 96, off = o.offset ?? 0, first = Math.floor(off / R), out: Kid[] = [], W = o.w;
  const msgs = o.items ?? ["feat: add dark mode", "wip: try a new auth lib", "chore: rename everything", "feat: ai summary button", "fix: typo in readme", "feat: v2 landing page"];
  for (let i = first; i < first + Math.ceil(o.h / R) + 1; i++) {
    const y = o.y + i * R - off + 18, hc = hash(i * 2.3);
    if (o.kind === "commit") {
      const sha = Math.floor(hash(i * 9.1) * 0xffffff).toString(16).padStart(6, "0");
      out.push(g({},
        monoText(o.x + 40, y + 40, sha, 24, C.accent2, "start", 0.85),
        monoText(o.x + 170, y + 40, msgs[((i % msgs.length) + msgs.length) % msgs.length], 24, C.text),
        monoText(o.x + W - 40, y + 40, `${1 + Math.floor(hash(i * 4.4) * 58)}m ago`, 18, C.muted, "end"),
        h("path", { d: `M${o.x + 28} ${f2(y + R - 12)}H${o.x + W - 28}`, stroke: C.border, "stroke-width": 1 })));
    } else {
      out.push(g({},
        h("circle", { cx: o.x + 52, cy: f2(y + 32), r: 20, fill: hc > 0.5 ? C.accent : C.muted, opacity: 0.55 }),
        h("rect", { x: o.x + 88, y: f2(y + 16), width: f2(Math.min(W - 260, 180 + 260 * hash(i * 5.1))), height: 10, rx: 5, fill: C.text, opacity: 0.55 }),
        h("rect", { x: o.x + 88, y: f2(y + 38), width: f2(Math.min(W - 260, 120 + 300 * hash(i * 7.7))), height: 8, rx: 4, fill: C.muted, opacity: 0.45 }),
        heart(o.x + W - 100, y + 30, 1, C.accent),
        monoText(o.x + W - 80, y + 37, `${(1 + 9 * hc).toFixed(1)}k`, 18, C.muted),
        h("path", { d: `M${o.x + 28} ${f2(y + R - 12)}H${o.x + W - 28}`, stroke: C.border, "stroke-width": 1 })));
    }
  }
  return g({}, h("defs", {}, h("clipPath", { id: o.clipKey }, h("rect", { x: o.x, y: o.y, width: W, height: o.h }))), g({ "clip-path": `url(#${o.clipKey})` }, ...out));
}

/** Heart glyph (feed likes). Centre-ish (x, y), s scale, fill. */
export function heart(x: number, y: number, s = 1, fill: string = C.accent): VNode {
  return h("path", { d: `M${f2(x)} ${f2(y + 6 * s)}C${f2(x - 14 * s)} ${f2(y - 6 * s)} ${f2(x - 4 * s)} ${f2(y - 16 * s)} ${f2(x)} ${f2(y - 7 * s)}C${f2(x + 4 * s)} ${f2(y - 16 * s)} ${f2(x + 14 * s)} ${f2(y - 6 * s)} ${f2(x)} ${f2(y + 6 * s)}Z`, fill });
}

export type TrendOpts = { x: number; y: number; w: number; h: number; head?: number; title?: string; names?: string[]; offset?: number; highlight?: number; match?: string; key: string; opacity?: number };

/** trending list: panel, trend glyph + mono title, scrolling repo rows (offset px), matching names tint accent2 by highlight 0..1, bottom fade. */
export function trendPanel(o: TrendOpts): VNode | null {
  const hd = o.head ?? 64, R = 64, off = o.offset ?? 0, names = o.names ?? ["gpt-wrapper-7", "ai-tutor-gpt", "chat-with-pdf-ai", "gpt-wrapper-12", "prompt-pack-pro", "auto-reel-ai"];
  const re = new RegExp(o.match ?? "wrapper|gpt"), rows: Kid[] = [], n0 = Math.floor(off / R);
  for (let j = n0; j < n0 + Math.ceil(o.h / R) + 1; j++) {
    const name = names[((j % names.length) + names.length) % names.length], y = o.y + hd + 14 + j * R - off, hl = re.test(name) ? clamp(o.highlight ?? 0) : 0;
    rows.push(g({},
      h("rect", { x: o.x + 26, y: f2(y), width: 30, height: 30, rx: 8, fill: C.accent, "fill-opacity": 0.45 }),
      monoText(o.x + 72, y + 21, name, 21, mixCol(C.text, C.accent2, 0.8 * hl)),
      h("rect", { x: o.x + 72, y: f2(y + 34), width: f2(150 + 60 * hash(j)), height: 7, rx: 3.5, fill: C.muted, opacity: 0.4 }),
      h("path", { d: `M${o.x + o.w - 96} ${f2(y + 22)}l9 -12l9 12`, fill: "none", stroke: C.accent2, "stroke-width": 2, "stroke-linecap": "round", "stroke-linejoin": "round", opacity: 0.75 }),
      h("rect", { x: o.x + o.w - 70, y: f2(y + 12), width: 36, height: 8, rx: 4, fill: C.muted, opacity: 0.45 }),
      h("path", { d: `M${o.x + 26} ${f2(y + R - 12)}H${o.x + o.w - 26}`, stroke: C.border, "stroke-width": 1 })));
  }
  return g({ opacity: o.opacity != null && o.opacity < 1 ? r2(o.opacity) : undefined },
    h("defs", {}, h("clipPath", { id: `${o.key}-clip` }, h("rect", { x: o.x + 1, y: o.y + hd + 1, width: o.w - 2, height: o.h - hd - 2 })),
      h("linearGradient", { id: `${o.key}-fade`, x1: 0, y1: 0, x2: 0, y2: 1 }, h("stop", { offset: "0%", "stop-color": C.bgRaised, "stop-opacity": 0 }), h("stop", { offset: "100%", "stop-color": C.bgRaised, "stop-opacity": 0.95 }))),
    h("rect", { x: o.x, y: o.y, width: o.w, height: o.h, rx: 22, fill: C.bgRaised, "fill-opacity": 0.86, stroke: C.border, "stroke-width": 1.2 }),
    h("path", { d: `M${o.x} ${o.y + hd}H${o.x + o.w}`, stroke: C.border, "stroke-width": 1.2 }),
    h("path", { d: `M${o.x + 26} ${o.y + 40}l10 -10l8 6l12 -14`, fill: "none", stroke: C.accent, "stroke-width": 2.4, "stroke-linecap": "round", "stroke-linejoin": "round" }),
    monoText(o.x + 70, o.y + 38, o.title ?? "trending · repos", 21, C.muted),
    g({ "clip-path": `url(#${o.key}-clip)` }, ...rows),
    h("rect", { x: o.x + 1, y: o.y + o.h - 60, width: o.w - 2, height: 59, fill: `url(#${o.key}-fade)` }));
}

/** edit timeline strip: ruler ticks, three tracks of clips (gaps dashed until done), accent2 playhead. Left (x), top (y), w, t, done. */
export function timelineStrip(o: { x: number; y: number; w: number; t?: number; done?: boolean; period?: number }): VNode {
  const k: Kid[] = [], X1 = o.x + o.w, t = o.t ?? 0;
  for (let x = 0; x <= o.w; x += 27) k.push(h("path", { d: `M${f2(o.x + x)} ${o.y}V${o.y + (x % 108 === 0 ? 10 : 6)}`, stroke: C.muted, "stroke-width": 1, opacity: 0.6 }));
  ([[22, C.accent, 0.55], [66, C.muted, 0.35], [110, C.muted, 0.25]] as const).forEach(([dy, col, op], tr) => {
    let x = o.x, n = 0;
    while (x < X1 - 20) {
      const w = 50 + 90 * hash(tr * 31 + n * 7.1), w2 = Math.min(w, X1 - x), cut = o.done ? 0 : hash(tr * 13 + n) > 0.62 ? 1 : 0;
      k.push(h("rect", { x: f2(x), y: o.y + dy, width: f2(Math.max(8, w2 - 6)), height: 32, rx: 6, fill: col, "fill-opacity": cut ? 0 : op, stroke: cut ? C.muted : col, "stroke-width": 1, "stroke-dasharray": cut ? "4 4" : undefined, opacity: 0.9 }));
      x += w; n++;
    }
  });
  const px = o.x + o.w * frac(t / (o.period ?? 7) + 0.1);
  k.push(h("path", { d: `M${f2(px)} ${o.y - 4}V${o.y + 150}`, stroke: C.accent2, "stroke-width": 2 }), h("path", { d: `M${f2(px - 7)} ${o.y - 8}H${f2(px + 7)}L${f2(px)} ${o.y + 2}Z`, fill: C.accent2 }));
  return g({}, ...k);
}
