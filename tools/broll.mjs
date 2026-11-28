#!/usr/bin/env node
// broll.mjs — one command from composition to a finished, sound-synced b-roll file.
//
//   node tools/broll.mjs remotion <CompositionId> <beats.json> [--name=x] [--scale=1] [--crf=16] [--lufs=-16] [--entry=src/x/index.ts]
//                                 [--props=instance.props.json] [--bed=<library id>] [--bed-db=-10] [--concurrency=N]
//   node tools/broll.mjs hf <clip-dir> [--name=x] [--quality=looks] [--lufs=-16] [--resolution=4k] [--fps=24000/1001]
//   add --skip-render to re-mix only (reuses out/broll/<name>/<name>.silent.mp4) after a sound-only edit
//   add --keep-meta to keep the metadata in the delivered .mp4 (by default it is stripped: tools/strip-meta.mjs)
//
// Guards (added 2026-10-16, measured on a past batch):
//   - Remotion: the brand canvas (src/brand.ts) is ALREADY 3840x2160. --scale=1 gives 4K. A scale that would
//     give more than 3840 px wide is refused (--scale=2 silently made 7680x4320 files).
//   - Disk: a 4K HyperFrames render can need ~5 GB of temp frames. The render is refused when the data volume
//     has less than --min-free-gb (default 8) free. HyperFrames frames stream to the encoder by default
//     (HF_CAPTURE_PARALLEL_STREAM=true); pass --no-stream to turn that off.
//   - --edit-gain=-15 (default) also writes <name>.sfx-15dB.wav: the mix at the level the NLE edit uses under
//     the VO (A2 track). Pass --edit-gain=0 to skip it.
//   - --fps (HyperFrames) renders at another frame rate, e.g. 24000/1001 to match a 23.976 timeline. For
//     Remotion, set "fps": 23.976023976 in the beat sheet (the comps read SHEET.fps; renders as 24000/1001).
//
// Steps (stops at the first failure):
//   1. validate the beat sheet (tools/beats.mjs: ids, sound ids, density, sting ≤ 5 s)
//   2. render the picture SILENT (Remotion --muted / HyperFrames render)
//   3. mix the beat sheet (sound/scripts/mix.mjs): hit-aligned, mastered, stems, cue CSV, mux
//   4. sync-check the result (tools/sync-check.mjs, per-bus stems) + a picture strip at the cues
//   5. strip the delivered .mp4's metadata (stream copy: the picture and sound do not change)
// Output: out/broll/<name>/<name>.mp4  (+ .mix.wav, stems/, .cues.csv, sync/report.txt, sync/strip.jpg)
// Delivered files never overwrite the user's media library; copy them over by hand when approved.

import { availableParallelism } from "node:os";
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, rmSync, readFileSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const [kind, target, beatsArg] = process.argv.slice(2).filter((a) => !a.startsWith("--"));
const args = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith("--")).map((a) => { const [k, v] = a.replace(/^--/, "").split("="); return [k, v ?? true]; }));
if (!kind || !target || (kind === "remotion" && !beatsArg)) {
  console.error("usage: broll.mjs remotion <CompId> <beats.json> | broll.mjs hf <clip-dir>  [--name=] [--scale=] [--crf=] [--lufs=]");
  process.exit(2);
}
const env = { ...process.env, HYPERFRAMES_NO_TELEMETRY: "1" };
if (!args["no-stream"]) env.HF_CAPTURE_PARALLEL_STREAM = env.HF_CAPTURE_PARALLEL_STREAM ?? "true";
const die = (msg) => { console.error(`✗ ${msg}`); process.exit(2); };
const freeGb = (dir) => {
  try { const out = execFileSync("df", ["-k", dir], { encoding: "utf8" }).trim().split("\n").pop().split(/\s+/); return +out[3] / 1048576; }
  catch { return Infinity; }
};
const step = (label, cmd, a, opts = {}) => {
  const t0 = Date.now();
  process.stdout.write(`▸ ${label} … `);
  const r = spawnSync(cmd, a, { encoding: "utf8", env, maxBuffer: 1 << 28, ...opts });
  const ok = r.status === 0;
  console.log(ok ? `ok (${((Date.now() - t0) / 1000).toFixed(1)} s)` : "FAILED");
  if (!ok || args.verbose) { process.stdout.write((r.stdout || "").slice(-4000)); process.stderr.write((r.stderr || "").slice(-4000)); }
  if (!ok && !opts.allowFail) process.exit(1);
  return r;
};

let beats, name, silent;
if (kind === "remotion") {
  beats = resolve(beatsArg);
  name = args.name || basename(beats).replace(/\.beats\.json$|\.json$/, "");
} else {
  const dir = resolve(target);
  beats = join(dir, "beats.json");
  name = args.name || basename(dir);
}
const outDir = join(root, "out/broll", name);
mkdirSync(outDir, { recursive: true });
silent = join(outDir, `${name}.silent.mp4`);
const final = join(outDir, `${name}.mp4`);

step("validate beats", "node", [join(root, "tools/beats.mjs"), beats, "--quiet"]);
const reuse = args["skip-render"] && existsSync(silent);
if (!reuse) {
  const need = +(args["min-free-gb"] ?? 8), have = freeGb(outDir);
  if (have < need) die(`only ${have.toFixed(1)} GB free on the data volume (need ${need}). Free space first, or pass --min-free-gb=<n> if you know the render is small.`);
}
if (kind === "remotion" && !reuse) {
  const brand = readFileSync(join(root, "remotion/src/brand.ts"), "utf8");
  const w = +((brand.match(/export const WIDTH\s*=\s*(\d+)/) || [])[1] || 1920);
  const sc = +(args.scale ?? 1);
  if (w * sc > 3840) die(`--scale=${sc} on a ${w}px canvas would render ${w * sc}px wide (over 4K). The brand canvas is already ${w}px — use --scale=1.`);
}
if (reuse) console.log(`▸ render … skipped (--skip-render, reusing ${basename(silent)})`);
else if (kind === "remotion") {
  // beats.mjs writes beats.js next to the sheet (for HF). Remotion doesn't need it.
  const bj = join(dirname(beats), "beats.js");
  if (existsSync(bj) && dirname(beats).includes("remotion")) rmSync(bj);
  const scale = String(args.scale ?? 1);
  // --entry=src/x/index.ts renders from a separate Remotion root (default: the project's src/index.ts)
  const entry = args.entry ? [String(args.entry)] : [];
  step(`render ${target} (silent, scale ${scale})`, "npx", ["remotion", "render", ...entry, target, silent, "--muted", `--scale=${scale}`, `--crf=${args.crf ?? 16}`, `--concurrency=${args.concurrency ?? Math.min(6, availableParallelism())}`, ...(args.props ? [`--props=${resolve(String(args.props))}`] : []), "--log=error"], { cwd: join(root, "remotion") });
} else if (!reuse) {
  step(`render ${basename(target)} (HyperFrames)`, "npx", ["-y", "hyperframes@0.8.150", "render", resolve(target), "-o", silent, "--quality", String(args.quality ?? "looks"), ...(args.resolution ? ["--resolution", String(args.resolution)] : []), ...(args.fps ? ["--fps", String(args.fps)] : [])], { cwd: join(root, "hyperframes") });
}
if (!reuse) {
  const dims = execFileSync("ffprobe", ["-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height", "-of", "csv=p=0", silent], { encoding: "utf8" }).trim();
  if (+dims.split(",")[0] > 3840) die(`the silent render is ${dims} — over 4K. Check --scale / --resolution.`);
}
const mix = step("mix + master + mux", "node", [join(root, "sound/scripts/mix.mjs"), beats, `--video=${silent}`, `--out=${final}`, "--stems", `--lufs=${args.lufs ?? -16}`, ...(args.bed ? [`--bed=${args.bed}`, `--bed-db=${args["bed-db"] ?? -10}`] : [])]);
const sync = step("sync-check (+ picture strip)", "node", [join(root, "tools/sync-check.mjs"), beats, final, "--strip", `--frames=${join(outDir, "sync")}`, "--max=16"], { allowFail: true });
const editGain = +(args["edit-gain"] ?? -15);
if (editGain !== 0) {
  const mixWav = join(outDir, `${name}.mix.wav`), editWav = join(outDir, `${name}.sfx${editGain}dB.wav`);
  if (existsSync(mixWav)) execFileSync("ffmpeg", ["-v", "error", "-y", "-i", mixWav, "-af", `volume=${editGain}dB`, "-c:a", "pcm_s24le", editWav]);
}
if (!args["keep-meta"]) step("strip metadata", "node", [join(root, "tools/strip-meta.mjs"), final]);
const line = (s, re) => (s.match(re) || [""])[0].trim();
console.log(`\n${final}`);
console.log("  " + line(mix.stdout, /\d+ cues .*LUFS.*/));
console.log("  sync: " + line(sync.stdout, /\d+ pass · \d+ fail.*/));
console.log(`  strip: ${join(outDir, "sync/strip.jpg")}`);
if (sync.status !== 0) { console.log("  ✗ sync failures — read sync/report.txt"); process.exit(1); }
