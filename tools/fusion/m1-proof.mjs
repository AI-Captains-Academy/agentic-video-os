// M1 proof: real kit recipes → toFusion() comps + SVG reference frames.
//   node tools/fusion/m1-proof.mjs
// Writes out/fusion/m1/<id>.comp, <id>.svg and <id>.ref.png (rsvg-convert, 1280 px, on black like the Resolve viewer).
// Import each .comp onto a timeline item, capture a frame after the entrance, and compare with the .ref.png.
import { mkdirSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import * as BK from "../../kit/dist/bk.mjs";

const { h, g, C, fusion: F } = BK;
const out = fileURLToPath(new URL("../../out/fusion/m1/", import.meta.url));
mkdirSync(out, { recursive: true });

const cases = {
  chip: () => g({},
    BK.monoChip({ x: 960, y: 420, label: "draft 1 · ", tail: "feels finished", glow: 0.7 }),
    BK.monoChip({ x: 960, y: 560, label: "rule 2", color: C.violet, dot: "round", size: 30 }),
    BK.monoChip({ x: 960, y: 690, label: "shipped", dot: "check", size: 36 })),
  panel: () => BK.checklistPanel({
    x: 560, y: 220, w: 800, title: "Ownership check", question: "Who holds the keys?", glow: 0.6,
    rows: [{ label: "AI assisted", k: 1 }, { label: "AI replaced me", kind: "cross", k: 1, strike: 1, dim: 0.5 }],
  }),
  marks: () => g({},
    BK.stamp({ x: 600, y: 360, text: "Publishing isn't shipping.", sans: true, accentWord: "shipping", size: 44, glow: 0.6 }),
    BK.pauseBadge(1450, 380),
    BK.checkBadge(1450, 700, 40),
    BK.checkMark(1150, 700, 120, 1),
    BK.crossMark(1300, 700, 120, 0.75),
    // stroke caps: butt / square / round
    ...["butt", "square", "round"].map((cap, i) => h("path", { d: `M300 ${640 + i * 90}H700`, stroke: C.lime, "stroke-width": 36, "stroke-linecap": cap, fill: "none" })),
    ...[0, 1, 2].map((i) => h("path", { d: `M300 ${625 + i * 90}V${655 + i * 90}M700 ${625 + i * 90}V${655 + i * 90}`, stroke: C.text, "stroke-width": 2, fill: "none" }))),
  flow: () => {
    const pts = BK.cubicPts([260, 760], [600, 300], [1000, 900], [1300, 420]);
    return g({},
      BK.route({ pts, k: 1, head: true, dot: true }),
      BK.leader({ a: [1400, 300], b: [1700, 520], k: 1, bend: 0.25 }),
      BK.arrowLine([1700, 820], [1350, 820], 1),
      BK.tombstone({ x: 560, y: 1000, w: 300, h: 300, lines: ["web directory"], rise: 1, built: 1 }),
      BK.meterPanel({ x: 1180, y: 600, w: 560, label: "cost to spin up", level: 0.7, readout: "$0.00", readoutK: 1 }));
  },
};

// Type parity: each row has hairline markers at the measured start and end of its advance width.
cases.type = () => {
  const rows = [
    { s: "Publishing isn't shipping", w: 600, ls: 0, y: 250, size: 88 },
    { s: "Publishing isn't shipping", w: 600, ls: -0.03, y: 450, size: 88 },
    { s: "Who holds the keys?", w: 500, ls: 0, y: 640, size: 64 },
  ];
  const kids = rows.flatMap((r) => {
    const W = F.interWidth(r.s, r.size, r.w, r.ls);
    return [
      h("text", { x: 200, y: r.y, "font-family": BK.FONT.sans, "font-size": r.size, "font-weight": r.w, "letter-spacing": r.ls ? `${r.ls}em` : undefined, fill: C.text }, r.s),
      h("path", { d: `M200 ${r.y - r.size}V${r.y + 20}M${200 + W} ${r.y - r.size}V${r.y + 20}`, stroke: C.lime, "stroke-width": 2, fill: "none" }),
    ];
  });
  kids.push(h("text", { x: 200, y: 830, "font-family": BK.FONT.mono, "font-size": 60, fill: C.muted }, "mono · 0.6 em per char"),
    h("path", { d: `M200 760V850M${200 + BK.monoWidth("mono · 0.6 em per char", 60)} 760V850`, stroke: C.lime, "stroke-width": 2, fill: "none" }));
  return g({}, ...kids);
};

const report = {};
for (const [id, make] of Object.entries(cases)) {
  const tree = make();
  const r = F.toFusion(tree, { name: `M1_${id}`, duration: 48, fps: 23.976, motion: { inFrame: 0, outFrame: 48 } });
  writeFileSync(out + `${id}.comp`, r.comp);
  const svg = BK.toSVG(BK.svgRoot(1920, 1080, h("rect", { x: 0, y: 0, width: 1920, height: 1080, fill: "#000" }), tree));
  writeFileSync(out + `${id}.svg`, svg);
  execFileSync("rsvg-convert", ["-w", "1280", "-o", out + `${id}.ref.png`, out + `${id}.svg`]);
  report[id] = { tools: r.group.tools.length, published: r.group.published.map((p) => p.name).filter(Boolean), warnings: r.warnings, lint: r.lint };
}
console.log(JSON.stringify(report, null, 2));
