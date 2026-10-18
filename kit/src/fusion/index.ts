// fusion/ — emit DaVinci Resolve Fusion comps from kit drawings. Contract and measurements: docs/FUSION.md.
//   setting.ts  Lua-table writer (.comp / .setting text)
//   units.ts    design px → Fusion units, colour parsing
//   tools.ts    tool builders, groups with published controls, the .comp writer
//   svg.ts      kit drawing (VNode SVG tree) → layers of Fusion tools
//   life.ts     life(opts, ...kids) subtree marks; BK.life() → Fusion Lua expressions
//   luax.ts     Lua helpers for ports: beat ramps, UTF-8 text widths, number format
//   ports.ts    recipe ports: kit recipes with live inner parameters (label → size, beat → draw-on / fill / count)
//   macro.ts    toFusion(): drawing → one group with published controls + per-life motion; lintComp()
//   layer.ts    movieLayer(): a baked ProRes 4444 layer (e.g. a character) with a time-offset control
//   spec.ts     shot specs: JSON + beat sheet → drawing; drawAt() = the JS reference of a comp at time t
export * from "./setting";
export * from "./units";
export * from "./tools";
export * from "./svg";
export * from "./life";
export * from "./macro";
export * from "./luax";
export * from "./ports";
export * from "./layer";
export * from "./spec";
