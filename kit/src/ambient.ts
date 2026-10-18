// ambient.ts — backgrounds that are never dead. Subtle by law: the eye should feel life, not watch it.
// Each returns an SVG VNode sized to the design grid (default 1920x1080). Draw it FIRST, under everything.
// Keep it tasteful: no glitch, no holographic gradients, no sensory overload.

import { h, g, VNode } from "./vnode";
import { C } from "./brand";
import { fbm, frac, hash, hash2, noise1, r2, TAU } from "./core";

export type AmbientOpts = { w?: number; h?: number; seed?: number; strength?: number };

/** Two very soft glow fields (primary + secondary accent) drifting slowly. A "glow gradient" in motion. */
export function glowField(t: number, o: AmbientOpts & { accent?: number; accent2?: number; cx?: number; cy?: number } = {}): VNode {
  const W = o.w ?? 1920, H = o.h ?? 1080, s = o.seed ?? 3, k = o.strength ?? 1;
  const vx = (o.cx ?? 0.32) * W + fbm(t, s, 0.05) * W * 0.06, vy = (o.cy ?? 0.36) * H + fbm(t, s + 2, 0.06) * H * 0.06;
  const lx = (1 - (o.cx ?? 0.32)) * W + fbm(t, s + 5, 0.05) * W * 0.05, ly = 0.7 * H + fbm(t, s + 7, 0.05) * H * 0.05;
  const breathe = 1 + Math.sin(t * 0.35 * TAU / 3) * 0.04;
  const id = `amb-glow-${s}`;
  return g({},
    h("defs", {},
      h("radialGradient", { id: id + "v" }, h("stop", { offset: "0%", "stop-color": C.accent, "stop-opacity": r2(0.22 * k * (o.accent ?? 1)) }), h("stop", { offset: "100%", "stop-color": C.accent, "stop-opacity": 0 })),
      h("radialGradient", { id: id + "l" }, h("stop", { offset: "0%", "stop-color": C.accent2, "stop-opacity": r2(0.07 * k * (o.accent2 ?? 1)) }), h("stop", { offset: "100%", "stop-color": C.accent2, "stop-opacity": 0 })),
    ),
    h("ellipse", { cx: r2(vx), cy: r2(vy), rx: r2(W * 0.42 * breathe), ry: r2(H * 0.55 * breathe), fill: `url(#${id}v)` }),
    h("ellipse", { cx: r2(lx), cy: r2(ly), rx: r2(W * 0.3 / breathe), ry: r2(H * 0.4 / breathe), fill: `url(#${id}l)` }),
  );
}

/** Hairline grid that drifts a few px and has a few nodes that softly pulse. */
export function gridField(t: number, o: AmbientOpts & { cell?: number; nodes?: number } = {}): VNode {
  const W = o.w ?? 1920, H = o.h ?? 1080, s = o.seed ?? 5, cell = o.cell ?? 96, k = o.strength ?? 1;
  const ox = frac(t * 0.004) * cell + noise1(t, s, 0.05) * 6, oy = noise1(t, s + 3, 0.05) * 6;
  const lines: string[] = [];
  for (let x = -cell + (ox % cell); x <= W + cell; x += cell) lines.push(`M${r2(x)} 0V${H}`);
  for (let y = -cell + (oy % cell); y <= H + cell; y += cell) lines.push(`M0 ${r2(y)}H${W}`);
  const nodes: VNode[] = [];
  const n = o.nodes ?? 14;
  for (let i = 0; i < n; i++) {
    const gx = Math.floor(hash2(s, i) * (W / cell)) * cell + (ox % cell), gy = Math.floor(hash2(s + 1, i) * (H / cell)) * cell + (oy % cell);
    const ph = frac(t * (0.12 + hash2(s + 2, i) * 0.12) + hash2(s + 3, i));
    const a = Math.pow(Math.sin(ph * Math.PI), 6);
    if (a < 0.02) continue;
    nodes.push(h("circle", { cx: r2(gx), cy: r2(gy), r: r2(2 + a * 1.5), fill: i % 4 === 0 ? C.accent2 : C.accent, opacity: r2(a * 0.55 * k) }));
  }
  return g({}, h("path", { d: lines.join(""), stroke: C.border, "stroke-width": 1, opacity: r2(0.55 * k), fill: "none" }), ...nodes);
}

/** Sparse drifting dust (bokeh-like specks). Count stays low on purpose. */
export function dustField(t: number, o: AmbientOpts & { count?: number } = {}): VNode {
  const W = o.w ?? 1920, H = o.h ?? 1080, s = o.seed ?? 9, k = o.strength ?? 1, n = o.count ?? 22;
  const kids: VNode[] = [];
  for (let i = 0; i < n; i++) {
    const sp = 6 + hash2(s, i) * 10; // px/s upward drift
    const x = hash2(s + 1, i) * W + fbm(t, s + i, 0.08) * 30;
    const y = H - frac(hash2(s + 2, i) + (t * sp) / H) * (H + 40) + 20;
    const r = 1.2 + hash2(s + 3, i) * 2.6;
    const tw = 0.4 + 0.6 * Math.abs(Math.sin((t * 0.3 + hash2(s + 4, i)) * TAU));
    kids.push(h("circle", { cx: r2(x), cy: r2(y), r: r2(r), fill: i % 5 === 0 ? C.accent2 : C.muted, opacity: r2(0.18 * tw * k) }));
  }
  return g({}, ...kids);
}

/** A soft vignette so edges never compete with the centre. */
export function vignette(o: AmbientOpts & { amt?: number } = {}): VNode {
  const W = o.w ?? 1920, H = o.h ?? 1080, id = `vig-${o.seed ?? 0}`;
  return g({},
    h("defs", {}, h("radialGradient", { id, cx: "50%", cy: "48%", r: "75%" },
      h("stop", { offset: "55%", "stop-color": "#000", "stop-opacity": 0 }),
      h("stop", { offset: "100%", "stop-color": "#000", "stop-opacity": r2(o.amt ?? 0.55) }))),
    h("rect", { x: 0, y: 0, width: W, height: H, fill: `url(#${id})` }),
  );
}

/** The full house background: base fill + glow field + grid + dust + vignette. */
export function houseBg(t: number, o: AmbientOpts & { grid?: boolean; dust?: boolean; glow?: boolean } = {}): VNode {
  const W = o.w ?? 1920, H = o.h ?? 1080;
  return g({},
    h("rect", { x: 0, y: 0, width: W, height: H, fill: C.bg }),
    o.glow === false ? null : glowField(t, o),
    o.grid === false ? null : gridField(t, { ...o, strength: (o.strength ?? 1) * 0.8 }),
    o.dust === false ? null : dustField(t, o),
    vignette(o),
  );
}

/** Scan sweep: a single soft accent line that crosses a panel every `period` s (system "alive" signal). */
export function scanSweep(t: number, x: number, y: number, w: number, hh: number, period = 4.5, seed = 0): VNode | null {
  const ph = frac(t / period + hash(seed));
  if (ph > 0.35) return null;
  const k = ph / 0.35, yy = y + k * hh, a = Math.sin(k * Math.PI);
  return h("rect", { x: r2(x), y: r2(yy - 1), width: r2(w), height: 2, fill: C.accent2, opacity: r2(0.18 * a) });
}

