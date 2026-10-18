// Bundles kit/src → dist/bk.js (IIFE, window.BK, for HyperFrames) and dist/bk.mjs (ESM, for node tools).
// Uses the esbuild binary that Remotion already installed (no extra deps).
import { build } from "../remotion/node_modules/esbuild/lib/main.js";
import { mkdirSync, copyFileSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
mkdirSync(join(here, "dist"), { recursive: true });
const common = { entryPoints: [join(here, "src/index.ts")], bundle: true, target: "es2020", legalComments: "none", logLevel: "warning" };
await build({ ...common, format: "iife", globalName: "BK", outfile: join(here, "dist/bk.js"), banner: { js: "/* bk-kit — generated from kit/src by kit/build.mjs. Do not edit. */" } });
await build({ ...common, format: "esm", platform: "neutral", outfile: join(here, "dist/bk.mjs") });
// HyperFrames clips read the kit from hyperframes/lib/ (symlinked into each clip).
const hfLib = join(here, "..", "hyperframes", "lib");
if (existsSync(hfLib)) copyFileSync(join(here, "dist/bk.js"), join(hfLib, "bk.js"));
console.log("kit built → dist/bk.js, dist/bk.mjs" + (existsSync(hfLib) ? " (+ hyperframes/lib/bk.js)" : ""));
