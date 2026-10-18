// kit — shared motion, recipes, transitions, ambient and cue code for Remotion + HyperFrames.
// Remotion imports this file directly (TS). HyperFrames loads dist/bk.js (window.BK).
// Build: `node kit/build.mjs` (esbuild from remotion/node_modules). Everything is a pure function of time in seconds.

export * from "./core";
export * from "./brand";
export * from "./motion";
export * from "./vnode";
export * from "./shapes";
export * from "./ambient";
export * from "./transitions";
export * from "./cues";
export * from "./projectBar";
export * from "./opus/bar";
export * from "./recipes";
// Fusion emitter lives under its own name (BK.fusion.*): several of its names (merge, transform) clash with motion.ts.
export * as fusion from "./fusion";
