#!/usr/bin/env node
// doctor.mjs — checks a machine before the first render, and says how to fix what is missing.
//
//   node tools/doctor.mjs        (or: npm run doctor)
//
// Required: Node 22+, ffmpeg + ffprobe on PATH, an ffmpeg that can write raw float audio (f32le),
// the Remotion deps, the built kit, and the synth half of the sound library.
// Optional: ImageMagick (the sync-check strip falls back to ffmpeg), VENICE_API_KEY (Venice only).
// Exit code: 0 when every required check passes, 1 otherwise.

import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
let failed = 0;
const ok = (label, detail = "") => console.log(`✓ ${label}${detail ? ` — ${detail}` : ""}`);
const bad = (label, fix) => { failed++; console.log(`✗ ${label}\n    fix: ${fix}`); };
const note = (label, detail) => console.log(`· ${label} — ${detail}`);
const run = (cmd, args) => {
  try { return execFileSync(cmd, args, { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }); }
  catch { return null; }
};

// Node
const major = +process.versions.node.split(".")[0];
if (major >= 22) ok("Node", process.versions.node);
else bad(`Node ${process.versions.node} (need 22+)`, "install Node 22 or newer (https://nodejs.org)");

// ffmpeg + ffprobe
const ffv = run("ffmpeg", ["-hide_banner", "-version"]);
if (!ffv) bad("ffmpeg not on PATH", "install a full ffmpeg build (https://ffmpeg.org/download.html) and put it on PATH");
else {
  ok("ffmpeg", ffv.split("\n")[0].replace(/^ffmpeg version /, "").split(" ")[0]);
  // The mixer reads raw 32-bit float audio. Remotion's bundled ffmpeg cannot write it: a full build is required.
  const muxers = run("ffmpeg", ["-hide_banner", "-muxers"]) || "";
  const demuxers = run("ffmpeg", ["-hide_banner", "-demuxers"]) || "";
  if (/\sf32le\s/.test(muxers) && /\sf32le\s/.test(demuxers)) ok("ffmpeg writes and reads f32le (raw float audio)");
  else bad("this ffmpeg cannot write or read f32le", "use a full ffmpeg build, not a minimal one (Remotion's bundled ffmpeg is minimal)");
}
if (run("ffprobe", ["-hide_banner", "-version"])) ok("ffprobe");
else bad("ffprobe not on PATH", "it ships with ffmpeg: install a full ffmpeg build and put its bin folder on PATH");

// Remotion deps (also provide esbuild for the kit build)
if (existsSync(join(root, "remotion/node_modules/remotion/package.json"))) ok("Remotion deps installed");
else bad("Remotion deps missing", "npm run setup   (or: cd remotion && npm ci)");

// The kit build
if (existsSync(join(root, "hyperframes/lib/bk.js"))) ok("kit built (hyperframes/lib/bk.js)");
else bad("kit not built", "npm run setup   (or: node kit/build.mjs)");

// The synth half of the sound library
try {
  const { RECIPES } = await import(pathToFileURL(join(root, "sound/scripts/synth.mjs")).href);
  const want = Object.keys(RECIPES);
  const man = JSON.parse(readFileSync(join(root, "sound/library/manifest.json"), "utf8"));
  const have = new Set(Object.keys(man.sounds || {}).filter((id) => existsSync(join(root, "sound/library", man.sounds[id].file))));
  const missing = want.filter((id) => !have.has(id));
  if (!missing.length) ok("sound library", `${have.size} sounds, all ${want.length} synth recipes built`);
  else bad(`sound library: ${missing.length} of ${want.length} synth sounds not built`, "npm run sounds   (or: node sound/scripts/build-library.mjs --synth-only)");
} catch (e) {
  bad("sound library unreadable", `npm run sounds   (${String(e.message || e).slice(0, 120)})`);
}

// Optional
if (run("magick", ["-version"]) || run("convert", ["-version"])) ok("ImageMagick (optional)");
else note("ImageMagick not found (optional)", "the sync-check picture strip falls back to ffmpeg");
if (process.env.VENICE_API_KEY || existsSync(join(root, ".env"))) note("Venice key", "present (only Venice generation uses it)");
else note("Venice key not set (optional)", "only Venice generation and vision QA need VENICE_API_KEY");

console.log(failed ? `\n${failed} required check(s) failed.` : "\nReady: npm run example");
process.exit(failed ? 1 : 0);
