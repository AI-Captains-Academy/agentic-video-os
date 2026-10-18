#!/usr/bin/env node
// rm-stills.mjs — render many Remotion stills from ONE bundle, plus a labelled contact sheet.
//   node tools/rm-stills.mjs <entry.ts> <CompId> <outDir> --frames=10,30,50 [--scale=0.5]
// Output: <outDir>/f<N>.png for each frame and <outDir>/sheet.jpg (3 columns, labelled).
// `npx remotion still` re-bundles on every call; this bundles once (the Look step gets fast).

import { mkdirSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { dirname, join, resolve } from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const rmDir = join(root, "remotion");
const require = createRequire(join(rmDir, "package.json"));
const { bundle } = require("@remotion/bundler");
const { renderStill, selectComposition } = require("@remotion/renderer");

const pos = process.argv.slice(2).filter((a) => !a.startsWith("--"));
const args = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith("--")).map((a) => { const [k, v] = a.replace(/^--/, "").split("="); return [k, v ?? true]; }));
const [entry, id, outArg] = pos;
if (!entry || !id || !outArg || !args.frames) { console.error("usage: rm-stills.mjs <entry.ts> <CompId> <outDir> --frames=10,30 [--scale=0.5]"); process.exit(2); }
const out = resolve(outArg);
mkdirSync(out, { recursive: true });
const frames = String(args.frames).split(",").map(Number);
const scale = Number(args.scale ?? 0.5);

const serveUrl = await bundle({ entryPoint: resolve(rmDir, entry), publicDir: join(rmDir, "public") });
const composition = await selectComposition({ serveUrl, id, inputProps: {} });
const files = [];
for (const f of frames) {
  const file = join(out, `f${f}.png`);
  await renderStill({ composition, serveUrl, output: file, frame: f, scale, inputProps: {}, overwrite: true });
  files.push(file);
}
execFileSync("montage", [...files.flatMap((p, i) => ["-label", `f${frames[i]} · ${(frames[i] / composition.fps).toFixed(2)}s`, p]),
  "-tile", "3x", "-geometry", "640x360+6+6", "-background", "#222", "-fill", "#ddd", "-pointsize", "16", join(out, "sheet.jpg")]);
console.log(`${files.length} stills → ${out}/sheet.jpg`);
