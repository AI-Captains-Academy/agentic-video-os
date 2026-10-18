// M2 proof: fusion life() subtrees → comps whose motion must equal BK.life() at every frame.
//   node tools/fusion/m2-proof.mjs [--retime]
// Writes out/fusion/m2/<id>.comp and out/fusion/m2/manifest.json (per element: rest geometry + the expected look at
// every frame). Import each comp on a 120-frame item, render the item to a PNG sequence, then run
//   python3 tools/fusion/m2-measure.py <manifest.json> <case id> <png dir> [frame offset]
// to compare the rendered frames with the expected looks.
import { mkdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import * as BK from "../../kit/dist/bk.mjs";

const { h, g, C, fusion: F } = BK;
const out = fileURLToPath(new URL("../../out/fusion/m2/", import.meta.url));
mkdirSync(out, { recursive: true });
const FPS = 23.976, DUR = 120;
const fr = (n) => n / FPS; // frames → seconds (proof lives start on whole frames)
const sq = (cx, cy, w, hh, fill = "#FFFFFF") => h("rect", { x: cx - w / 2, y: cy - hh / 2, width: w, height: hh, fill });

// kind: how m2-measure.py reads the element ("solid": centroid / size / opacity / rotation; "clip": visible box; "iris": visible width)
const cases = {
  // Three basic lives side by side.
  A_basic: () => [
    { kind: "solid", node: F.life({ name: "Rise", at: fr(4), until: fr(84), enter: "rise", idle: "float", exit: "fade", seed: 3 }, sq(400, 540, 200, 200)) },
    { kind: "solid", node: F.life({ name: "Pop", at: fr(8), until: fr(88), enter: "pop", idle: "breathe", exit: "shrink", seed: 5 }, sq(960, 540, 200, 200)) },
    { kind: "solid", node: F.life({ name: "Slide", at: fr(12), until: fr(92), enter: "slide-left", idle: "card", exit: "sink", seed: 9 }, sq(1520, 540, 200, 200)) },
  ],
  // A 3-row stagger (BK.staggerAt, 80 ms) with rotation idles, under unmarked root content (a frame line).
  B_stagger: () => [
    // outside every row's measurement window (bbox ± 110 px)
    { kind: "root", node: h("rect", { x: 300, y: 100, width: 1320, height: 880, fill: "none", stroke: "#5B9DFF", "stroke-width": 2 }) },
    ...["drift", "sway", "hover"].map((idle, i) => ({
      kind: "solid",
      node: F.life({ name: `Row${i + 1}`, at: Math.round(BK.staggerAt(i, 3, fr(6), 0.08) * FPS) / FPS, until: fr(80 + 2 * i), enter: "rise", idle, exit: "lift", seed: 20 + i, idleStrength: 3 },
        sq(960, 300 + 240 * i, 640, 90)),
    })),
  ],
  // Clip looks: mask-up → wipe-right exit; iris → mask-down exit; wipe-left → blur exit.
  C_clips: () => [
    { kind: "clip", node: F.life({ name: "MaskUp", at: fr(4), until: fr(70), enter: "mask-up", idle: "float", exit: "wipe-right", seed: 2 }, sq(400, 540, 300, 300)) },
    { kind: "iris", node: F.life({ name: "Iris", at: fr(8), until: fr(80), enter: "iris", exit: "shrink" }, sq(960, 540, 300, 300)) },
    { kind: "clip", node: F.life({ name: "WipeL", at: fr(12), until: fr(90), enter: "wipe-left", idle: "breathe", exit: "blur", seed: 4 }, sq(1520, 540, 300, 300)) },
  ],
  // Filter and scale looks.
  D_fx: () => [
    { kind: "solid", gray: 128, node: F.life({ name: "Snap", at: fr(4), until: fr(90), enter: "snap", idle: "drift", exit: "blur", seed: 6 }, sq(240, 540, 180, 180, "#808080")) },
    { kind: "solid", node: F.life({ name: "Unfold", at: fr(6), until: fr(92), enter: "unfold", idle: "card", exit: "fade", seed: 7 }, sq(600, 540, 180, 180)) },
    { kind: "solid", node: F.life({ name: "ScaleX", at: fr(8), until: fr(94), enter: "scale-x", exit: "fade" }, sq(960, 540, 180, 180)) },
    { kind: "solid", node: F.life({ name: "Drop", at: fr(10), until: fr(96), enter: "drop", idle: "float", exit: "lift", seed: 8 }, sq(1320, 540, 180, 180)) },
    { kind: "solid", node: F.life({ name: "Blur", at: fr(12), until: fr(98), enter: "blur", idle: "breathe", exit: "fade", seed: 1 }, sq(1680, 540, 180, 180)) },
  ],
  // Real recipes (look only): staggered chips + a checklist panel that unfolds from its top edge.
  E_recipe: () => [
    ...["draft 1 · feels finished", "rule 2", "shipped"].map((label, i) => ({
      kind: "look",
      node: F.life({ name: `Chip${i + 1}`, at: BK.staggerAt(i, 3, 0.25, 0.09), until: 4.2, enter: "rise", idle: "card", exit: "sink", seed: 40 + i },
        BK.monoChip({ x: 520, y: 380 + 150 * i, label, dot: i === 2 ? "check" : undefined, color: i === 1 ? C.violet : undefined })),
    })),
    { kind: "look", node: F.life({ name: "Panel", at: 0.6, until: 4.3, enter: "unfold", idle: "card", exit: "fade", seed: 50, origin: ["50%", "0%"] },
      BK.checklistPanel({ x: 1000, y: 260, w: 720, title: "Ownership check", question: "Who holds the keys?", glow: 0.6, rows: [{ label: "AI assisted", k: 1 }, { label: "AI replaced me", kind: "cross", k: 1, strike: 1, dim: 0.5 }] })) },
  ],
};
// Retime test: the same comp as A_basic after "Rise In" is changed from 4 to 20 IN RESOLVE (no re-import).
// Only its expectations are used; its .comp is written too but is not the one on the timeline.
cases.A_retime = () => cases.A_basic().map((e, i) => (i === 0 ? { ...e, node: F.life({ ...JSON.parse(e.node.attrs["data-fu-life"]), at: fr(20) }, ...e.node.kids) } : e));
// Performance: 12 lives (rise + card + fade, staggered) and the same drawing with no motion.
const grid = (lives, enter, idle = "card") => Array.from({ length: 12 }, (_, i) => {
  const node = sq(360 + (i % 4) * 400, 300 + Math.floor(i / 4) * 240, 220, 140, i % 2 ? C.violet : C.lime);
  return { kind: "look", node: lives ? F.life({ name: `G${i + 1}`, at: BK.staggerAt(i, 12, 0.1, 0.06), until: 4.4, enter: enter ?? (i % 3 ? "rise" : "pop"), idle, exit: "fade", seed: i }, node) : node };
});
cases.F_perf = () => grid(true);
cases.F_static = () => grid(false);
cases.F_fade = () => grid(true, "fade"); // no Blur tools, Transform per element (card idle)
cases.F_opacity = () => grid(true, "fade", "still"); // no Blur, no Transform: only the Blend expression

const manifest = { fps: FPS, duration: DUR, cases: {} };
for (const [id, make] of Object.entries(cases)) {
  const els = make();
  const tree = g({}, ...els.map((e) => e.node));
  const r = F.toFusion(tree, { name: `M2_${id}`, duration: DUR, fps: FPS, motion: id === "F_static" ? false : undefined });
  writeFileSync(out + `${id}.comp`, r.comp);
  const root = r.lives[0];
  const lifeEls = els.filter((e) => e.node.attrs["data-fu-life"]);
  manifest.cases[id] = {
    tools: r.group.tools.length, warnings: r.warnings, lint: r.lint,
    controls: r.group.published.filter((p) => /In$|Out$|Frame$/.test(p.id)).map((p) => `${p.name}=${p.default}`),
    elements: lifeEls.map((e, i) => {
      const lf = r.lives[i + 1];
      const [x0, y0, x1, y1] = lf.bbox;
      return {
        id: lf.id, kind: e.kind, gray: e.gray ?? 255, bbox: lf.bbox, origin: lf.origin, clipPad: F.CLIP_PAD, inCtl: lf.inCtl, inFrame: lf.inFrame,
        // expected look at every frame (element life merged with the root life's opacity)
        expect: Array.from({ length: DUR }, (_, f) => {
          const L = BK.merge(BK.life(f / FPS, lf.opts)), R = BK.merge(BK.life(f / FPS, root.opts));
          const clip = L.clip && L.clip !== "none" ? L.clip : null;
          return { op: Math.min(1, Math.max(0, L.opacity)) * Math.min(1, Math.max(0, R.opacity)), x: L.x, y: L.y, sx: L.scale * L.sx, sy: L.scale * L.sy, rot: L.rot, blur: L.blur, bright: L.bright, clip };
        }),
        opts: lf.opts,
        w: x1 - x0, h: y1 - y0,
      };
    }),
  };
  console.log(id.padEnd(9), `tools ${String(r.group.tools.length).padStart(3)}`, "lint", JSON.stringify(r.lint), "warn", JSON.stringify(r.warnings));
}
writeFileSync(out + "manifest.json", JSON.stringify(manifest));
// Print the sampled looks the handoff asks for (frames 0, 3, 6, 12, 24, mid-hold, exit frames) for case A.
for (const e of manifest.cases.A_basic.elements) {
  const at = e.inFrame, un = Math.round(e.opts.until * FPS);
  const fs = [0, 3, 6, 12, 24, 50, un, un + 3, un + 6, un + 9];
  console.log(e.id, fs.map((f) => { const x = e.expect[f]; return `f${f}: op ${x.op.toFixed(3)} y ${x.y.toFixed(2)} s ${x.sx.toFixed(4)}`; }).join(" | "));
}
