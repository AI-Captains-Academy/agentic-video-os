// M3 parity cases: recipe ports with beats. Shared by m3-proof.mjs (Fusion comps + manifest) and the HyperFrames
// parity clip (hyperframes/clips/fusion-m3-parity reads the generated cases.js).
// Times are seconds; each case is one 120-frame comp at 23.976 fps. Frames are sampled around every beat.
import * as BK from "../../kit/dist/bk.mjs";

const { C } = BK;
export const FPS = 23.976, DUR = 120;
const fr = (n) => n / FPS;

// kind + opts per port; `sample` = frames to compare (chosen around the beats)
export const CASES = {
  A_chips: {
    ports: [
      { kind: "monoChip", o: { name: "Chip", x: 960, y: 300, label: "draft 1 · ", tail: "feels finished", glow: 0.7 } },
      { kind: "monoChip", o: { name: "Rule", x: 960, y: 470, label: "rule 2", color: C.violet, dot: "round", size: 30 } },
      { kind: "monoChip", o: { name: "Ship", x: 960, y: 640, label: "shipped", dot: "check", size: 36 } },
      { kind: "monoChip", o: { name: "Keep", x: 420, y: 820, label: "keep prototyping", dot: "plus", anchor: "start" } },
    ],
    sample: [10],
  },
  B_marks: {
    ports: [
      { kind: "checkMark", o: { name: "Tick", x: 360, y: 300, size: 160, draw: { at: fr(10), dur: fr(20) } } },
      { kind: "crossMark", o: { name: "Cross", x: 680, y: 300, size: 160, draw: { at: fr(14), dur: fr(24) } } },
      { kind: "checkRow", o: { name: "RowA", x: 980, y: 260, label: "AI assisted me", mark: { at: fr(18), dur: fr(16) } } },
      { kind: "checkRow", o: { name: "RowB", x: 980, y: 380, label: "AI replaced me", kind: "cross", dim: 0.5, mark: { at: fr(24), dur: fr(16) }, strike: { at: fr(44), dur: fr(14) } } },
      { kind: "progressBar", o: { name: "Bar", x: 360, y: 640, w: 1200, h: 16, fill: { at: fr(8), dur: fr(60), to: 0.85 } } },
      { kind: "progressBar", o: { name: "Done", x: 360, y: 760, w: 1200, h: 16, done: true, fill: { at: fr(30), dur: fr(30) } } },
    ],
    sample: [0, 12, 16, 20, 26, 30, 36, 46, 52, 70, 110],
  },
  C_panel: {
    ports: [
      { kind: "checklistPanel", o: { name: "Panel", x: 520, y: 180, w: 880, title: "Ownership check", question: "Who holds the keys?", glow: 0.6, rule: { at: fr(6), dur: fr(18) },
        rows: [{ label: "AI assisted", mark: { at: fr(24), dur: fr(16) } }, { label: "AI replaced me", kind: "cross", dim: 0.5, mark: { at: fr(34), dur: fr(16) }, strike: { at: fr(56), dur: fr(14) } }] } },
    ],
    sample: [0, 10, 16, 26, 30, 38, 44, 60, 72, 110],
  },
  D_stamp: {
    ports: [
      { kind: "stamp", o: { name: "Risk", x: 600, y: 360, text: "risk", hit: { at: fr(20) } } },
      { kind: "stamp", o: { name: "Ship", x: 1180, y: 640, text: "Publishing isn't shipping.", sans: true, accentWord: "shipping", size: 44, glow: 0.6, rot: -3, hit: { at: fr(40) } } },
    ],
    sample: [0, 17, 18, 19, 20, 22, 26, 37, 38, 40, 44, 60, 110],
  },
  E_meter: {
    ports: [
      { kind: "meterPanel", o: { name: "Cost", x: 300, y: 200, w: 1320, label: "cost to spin up a prototype", level: { at: fr(8), dur: fr(40), from: 30, to: 2 },
        count: { ramp: { at: fr(8), dur: fr(40), from: 4800, to: 0.37 }, decimals: 2, sep: ",", prefix: "$" }, readoutK: { at: fr(4), dur: fr(8) } } },
      { kind: "counter", o: { name: "Views", x: 960, y: 640, anchor: "middle", size: 96, count: { at: fr(20), dur: fr(48), from: 0, to: 1284000 }, sep: ",", suffix: " views" } },
      { kind: "counter", o: { name: "Pct", x: 1500, y: 860, anchor: "end", mono: true, weight: 500, size: 72, color: C.lime, count: { at: fr(30), dur: fr(30), to: 99.5, ease: "houseOut" }, decimals: 1, suffix: "%" } },
    ],
    sample: [0, 6, 10, 16, 24, 32, 40, 48, 56, 70, 110],
  },
  F_flow: {
    ports: [
      { kind: "route", o: { name: "Route", pts: BK.cubicPts([260, 760], [600, 300], [1000, 900], [1300, 420]), head: true, dot: 6, draw: { at: fr(8), dur: fr(36) } } },
      { kind: "leader", o: { name: "Bend", a: [1400, 300], b: [1700, 520], bend: 0.25, draw: { at: fr(12), dur: fr(24) } } },
      { kind: "leader", o: { name: "Hair", a: [1400, 640], b: [1760, 640], width: 2, draw: { at: fr(18), dur: fr(20) } } },
      { kind: "arrowLine", o: { name: "Back", a: [1700, 860], b: [1300, 860], draw: { at: fr(24), dur: fr(24) } } },
    ],
    sample: [0, 9, 12, 16, 20, 26, 32, 38, 44, 50, 110],
  },
  G_typed: {
    ports: [
      { kind: "typed", o: { name: "Cmd", x: 300, y: 420, text: "$ npm run render -- --fps=24", at: fr(6), size: 48 } },
      { kind: "typed", o: { name: "Say", x: 300, y: 640, text: "Publishing isn't shipping.", at: fr(20), cps: 18, mono: false, weight: 500, size: 64, seed: 3 } },
    ],
    sample: [0, 6, 8, 14, 22, 30, 38, 46, 54, 62, 80, 100],
  },
};

// Live-edit variants: the HyperFrames side draws the edited case; Resolve gets the SAME comp with a control changed.
export const EDITS = {
  A_label: { base: "A_chips", set: { ChipLabel: "draft 12 · ", RuleLabel: "a much longer rule" }, patch: (c) => { c.ports[0].o.label = "draft 12 · "; c.ports[1].o.label = "a much longer rule"; }, sample: [10] },
  B_beat: { base: "B_marks", set: { TickDrawAt: 30, RowBStrikeAt: 70 }, patch: (c) => { c.ports[0].o.draw.at = fr(30); c.ports[3].o.strike.at = fr(70); }, sample: [30, 36, 40, 52, 72, 76] },
  E_count: { base: "E_meter", set: { ViewsCountTo: 42 }, patch: (c) => { c.ports[1].o.count.to = 42; }, sample: [40, 70] },
  G_text: { base: "G_typed", set: { CmdText: "$ ls" }, patch: (c) => { c.ports[0].o.text = "$ ls"; }, sample: [8, 14, 40] },
};

export const caseNode = (c) => BK.g({}, ...c.ports.map((p) => BK.fusion.port(p.kind, p.o)));
export const caseAt = (c, t) => BK.g({}, ...c.ports.map((p) => BK.fusion.portAt(p.kind, p.o, t, FPS)));
