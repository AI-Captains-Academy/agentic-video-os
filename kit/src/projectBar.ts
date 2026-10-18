// projectBar.ts — the recurring "Project Bar" hero diagram (Shiny Object Syndrome).
//
// A horizontal pill split into an accent FRONT half (left, "where you make the thing")
// and a accent2 BACK half (right, "where the thing becomes real"), with a reward coin
// that sits at one end. Built once here so every renderer draws it identically:
// Remotion (S02 S07 S12 S13 S15 S18) and HyperFrames (S10) both call projectBar().
//
// Pure drawing: every input is a number the caller computes from the beat sheet.
// No time math inside — pass t only for the subtle boil wobble.

import { C, FONT } from "./brand";
import { backOutS, clamp, easeOut, lerp, r2 } from "./core";
import { h, type VNode } from "./vnode";
import { rrBoil } from "./shapes";

export type ProjectBarOpts = {
  x: number; // left edge of the bar (1920 grid)
  y: number; // top edge of the bar
  w: number; // full width (both halves)
  h?: number; // bar height (default 64)
  t?: number; // time, for the 12 fps boil wobble (omit = perfectly still)
  frontK?: number; // 0..1 reveal of the accent front half (wipes from the left)
  backK?: number; // 0..1 reveal of the accent2 back half (wipes from the right)
  coin?: number | null; // 0..1 position along the bar (0 = front/left end, 1 = back/right end); null = no coin
  coinIn?: number; // 0..1 coin entrance progress (drop + pop); default 1 (already in)
  labelFront?: string; // mono label under the front half
  labelBack?: string; // mono label under the back half
  labelK?: number; // 0..1 label reveal
  glowFront?: number; // 0..1 extra emphasis glow on the front half
  glowBack?: number; // 0..1 extra emphasis glow on the back half
  dim?: number; // 0..1 dim the whole diagram (for background reuse)
  seed?: string | number; // boil key
};

/** The Project Bar as SVG VNodes. Drop into <Svg nodes={...}/> or HFK.svg(). */
export function projectBar(o: ProjectBarOpts): VNode[] {
  const x = o.x, y = o.y, w = o.w, bh = o.h ?? 64;
  const r = bh / 2;
  const key = "pb-" + String(o.seed ?? "bar");
  const t = o.t ?? 0;
  const frontK = clamp(o.frontK ?? 1);
  const backK = clamp(o.backK ?? 1);
  const labelK = clamp(o.labelK ?? 0);
  const glowF = clamp(o.glowFront ?? 0), glowB = clamp(o.glowBack ?? 0);
  const dim = o.dim ?? 0;
  const cy = y + r;
  const uid = key.replace(/[^a-zA-Z0-9_-]/g, "");

  const pill = rrBoil(x, y, w, bh, r, t, key, 0.6);
  const gradFront = h("linearGradient", { id: `pbfg-${uid}`, x1: "0", y1: "0", x2: "1", y2: "0" },
    h("stop", { offset: "0", "stop-color": C.accent, "stop-opacity": 0.25 }),
    h("stop", { offset: "1", "stop-color": "#C77DFF", "stop-opacity": 0.55 }),
  );
  const gradBack = h("linearGradient", { id: `pbbg-${uid}`, x1: "1", y1: "0", x2: "0", y2: "0" },
    h("stop", { offset: "0", "stop-color": C.accent2, "stop-opacity": 0.3 }),
    h("stop", { offset: "1", "stop-color": "#E4FF9E", "stop-opacity": 0.5 }),
  );
  const defs = h("defs", {},
    h("clipPath", { id: `pbclip-${uid}` }, h("path", { d: pill })),
    h("filter", { id: `pbblur-${uid}`, x: "-40%", y: "-120%", width: "180%", height: "340%" },
      h("feGaussianBlur", { stdDeviation: 16 })),
    gradFront, gradBack,
  );

  // half fills live inside the pill clip; each wipes from its own end
  const halfW = w / 2;
  const front = h("g", { "clip-path": `url(#pbclip-${uid})` },
    h("rect", { x, y, width: r2(halfW * frontK), height: bh, fill: C.accent, "fill-opacity": 0.92 }),
    // soft inner gradient: brighter toward the centre seam
    h("rect", {
      x, y, width: r2(halfW * frontK), height: bh, fill: `url(#pbfg-${uid})`,
    }),
  );
  const back = h("g", { "clip-path": `url(#pbclip-${uid})` },
    h("rect", { x: r2(x + w - halfW * backK), y, width: r2(halfW * backK), height: bh, fill: C.accent2, "fill-opacity": 0.9 }),
    h("rect", { x: r2(x + w - halfW * backK), y, width: r2(halfW * backK), height: bh, fill: `url(#pbbg-${uid})` }),
  );

  // glow copies (behind the pill), scaled by the emphasis values
  const glow = (k: number, side: "f" | "b") => {
    if (k <= 0.01) return null;
    const gx = side === "f" ? x : x + w / 2, gw = side === "f" ? halfW * frontK : halfW * backK;
    const rx = side === "f" ? gx : x + w - gw;
    return h("rect", {
      x: r2(rx), y: r2(y - bh * 0.35), width: r2(gw), height: r2(bh * 1.7), rx: r,
      fill: side === "f" ? C.accent : C.accent2, opacity: r2(0.28 * k),
      filter: `url(#pbblur-${uid})`,
    });
  };
  // baseline glow that follows the fill itself (always some life under the bar)
  const baseGlow = (k: number, side: "f" | "b") => {
    if (frontK <= 0.01 && backK <= 0.01) return null;
    const gw = (side === "f" ? halfW * frontK : halfW * backK);
    if (gw <= 0.5) return null;
    const rx = side === "f" ? x : x + w - gw;
    return h("rect", {
      x: r2(rx), y: r2(y - bh * 0.3), width: r2(gw), height: r2(bh * 1.6), rx: r,
      fill: side === "f" ? C.accent : C.accent2, opacity: r2(0.16 + 0.2 * k),
      filter: `url(#pbblur-${uid})`,
    });
  };

  // centre seam tick
  const tick = frontK > 0.02 && backK > 0.02
    ? h("line", { x1: r2(x + halfW), y1: r2(y - 10), x2: r2(x + halfW), y2: r2(y + bh + 10), stroke: C.border, "stroke-width": 1.5 })
    : null;

  // the reward coin
  const coinNodes: VNode[] = [];
  if (o.coin != null) {
    const cin = clamp(o.coinIn ?? 1);
    if (cin > 0.01) {
      const pos = clamp(o.coin);
      const cr = r * 0.52 * lerp(0.4, 1, backOutS(1.6)(cin));
      const cx = x + pos * w;
      const drop = (1 - easeOut(cin)) * bh * 0.9;
      const op = clamp(cin * 3);
      coinNodes.push(
        h("circle", { cx: r2(cx), cy: r2(cy + drop), r: r2(cr * 1.9), fill: C.accent2, opacity: r2(0.3 * op), filter: `url(#pbblur-${uid})` }),
        h("circle", { cx: r2(cx), cy: r2(cy + drop), r: r2(cr), fill: C.accent2, opacity: r2(op) }),
        h("circle", { cx: r2(cx), cy: r2(cy + drop), r: r2(cr), fill: "none", stroke: C.accent, "stroke-width": 3, opacity: r2(op) }),
        h("circle", { cx: r2(cx), cy: r2(cy + drop), r: r2(cr * 0.55), fill: "none", stroke: C.bg, "stroke-width": 2, opacity: r2(0.55 * op) }),
      );
    }
  }

  // labels under the halves, centred on each half (mono ≈ 0.6 em per char)
  const labels: VNode[] = [];
  if (labelK > 0.01) {
    const ly = y + bh + 46;
    const lab = (s: string, cx: number, col: string): VNode[] => {
      const tw = s.length * 14.4;
      return [
        h("circle", { cx: r2(cx - tw / 2 - 20), cy: r2(ly - 8), r: 5, fill: col, opacity: r2(labelK) }),
        h("text", {
          x: r2(cx), y: r2(ly), fill: C.muted, "font-family": FONT.mono,
          "font-size": 24, opacity: r2(labelK), "text-anchor": "middle",
        }, s),
      ];
    };
    if (o.labelFront) labels.push(...lab(o.labelFront, x + halfW / 2, C.accent));
    if (o.labelBack) labels.push(...lab(o.labelBack, x + w - halfW / 2, C.accent2));
  }

  return [
    defs,
    h("g", { opacity: r2(1 - dim * 0.75) },
      baseGlow(glowF, "f"), baseGlow(glowB, "b"),
      glow(glowF, "f"), glow(glowB, "b"),
      front, back, tick,
      h("path", { d: pill, fill: "none", stroke: C.border, "stroke-width": 1.5 }),
      ...coinNodes,
      ...labels,
    ),
  ];
}
