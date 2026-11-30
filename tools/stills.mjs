#!/usr/bin/env node
// stills.mjs — many QA stills of one Remotion composition from ONE bundle.
// `npx remotion still` re-bundles the whole project for every frame (about 15 s each); this bundles once.
//
//   node tools/stills.mjs <CompositionId> --frames=0,30,90 [--scale=0.25] [--entry=src/index.ts] [--props=x.json] [--out=dir]
//   node tools/stills.mjs <CompositionId> --every=30 [--scale=0.25]       # one still every 30 frames
//   (or: npm run stills -- <CompositionId> --frames=0,30,90)
//
// Output: out/qa/<CompositionId>/<CompositionId>-f<frame>.png (or --out). Paths print one per line.
// Uses the Remotion packages installed in remotion/ (npm run setup).

import { mkdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const pos = process.argv.slice(2).filter((a) => !a.startsWith("--"));
const args = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith("--")).map((a) => { const [k, v] = a.replace(/^--/, "").split("="); return [k, v ?? true]; }));
const id = pos[0];
if (!id || (!args.frames && !args.every)) {
  console.error("usage: stills.mjs <CompositionId> --frames=0,30,90 | --every=N  [--scale=0.25] [--entry=src/index.ts] [--props=x.json] [--out=dir]");
  process.exit(2);
}
const every = args.every === undefined ? undefined : Number(args.every);
if (every !== undefined && (typeof args.every !== "string" || !Number.isInteger(every) || every <= 0)) {
  console.error(`✗ --every needs a whole number of frames above 0, got ${args.every}`);
  process.exit(2);
}

const req = createRequire(join(root, "remotion/package.json"));
let bundler, renderer;
try {
  bundler = await import(pathToFileURL(req.resolve("@remotion/bundler")).href);
  renderer = await import(pathToFileURL(req.resolve("@remotion/renderer")).href);
} catch {
  console.error("✗ Remotion packages not found in remotion/node_modules. Run: npm run setup");
  process.exit(1);
}

const entry = resolve(join(root, "remotion"), String(args.entry ?? "src/index.ts"));
const inputProps = args.props ? JSON.parse(readFileSync(resolve(String(args.props)), "utf8")) : {};
const scale = +(args.scale ?? 0.25);
const outDir = resolve(String(args.out ?? join(root, "out/qa", id)));
mkdirSync(outDir, { recursive: true });

const t0 = Date.now();
const serveUrl = await bundler.bundle({ entryPoint: entry, onProgress: () => {} });
const composition = await renderer.selectComposition({ serveUrl, id, inputProps });
const last = composition.durationInFrames - 1;
const frames = every
  ? Array.from({ length: Math.floor(last / every) + 1 }, (_, i) => i * every)
  : String(args.frames).split(",").map((f) => +f.trim());
const bad = frames.filter((f) => !Number.isInteger(f) || f < 0 || f > last);
if (bad.length) { console.error(`✗ frame(s) ${bad.join(", ")} outside 0–${last} for ${id}`); process.exit(2); }
console.error(`▸ bundled ${id} once (${((Date.now() - t0) / 1000).toFixed(1)} s); rendering ${frames.length} still(s) at scale ${scale}`);

for (const frame of frames) {
  const output = join(outDir, `${id}-f${frame}.png`);
  await renderer.renderStill({ serveUrl, composition, frame, output, scale, inputProps, imageFormat: "png", overwrite: true });
  console.log(output);
}
console.error(`✓ ${frames.length} still(s) in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
