#!/usr/bin/env node
// sound-sheet.mjs — visual QA for the sound library (an agent can't listen; it can look).
//
//   node tools/sound-sheet.mjs [--only=tick,pop] [--cat=whoosh] [--cols=6] [--out=out/sound/sheet.png]
//
// One cell per sound: spectrogram (0–12 kHz, log-ish) with the waveform on top, a marker line at
// the manifest hit point, and a red edge if the peak is ≥ -0.5 dBFS. Read it like this:
//   - the marker line must sit on the attack (one-shots) or the peak (whooshes/risers)
//   - energy above ~9 kHz should be faint (the house palette is soft, never harsh)
//   - tails should taper, not stop dead
// Also writes out/sound/audition.html — every sound with a player, for a human listen.

import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const args = Object.fromEntries(process.argv.slice(2).map((a) => { const [k, v] = a.replace(/^--/, "").split("="); return [k, v ?? true]; }));
const man = JSON.parse(readFileSync(join(root, "sound/library/manifest.json"), "utf8"));
let ids = Object.keys(man.sounds);
if (args.only) { const s = new Set(String(args.only).split(",")); ids = ids.filter((i) => s.has(i)); }
if (args.cat) ids = ids.filter((i) => man.sounds[i].cat === args.cat);
const cols = +(args.cols ?? 6), CW = 360, CH = 200;
const outDir = join(root, "out/sound"), tmp = join(outDir, ".cells");
mkdirSync(tmp, { recursive: true });

const cells = [];
for (const id of ids) {
  const m = man.sounds[id], f = join(root, "sound/library", m.file), png = join(tmp, id + ".png");
  // spectrogram + waveform overlay, fixed time axis per sound
  execFileSync("ffmpeg", ["-y", "-v", "error", "-i", f, "-filter_complex",
    `[0:a]aformat=channel_layouts=mono,showspectrumpic=s=${CW}x${CH - 40}:legend=0:fscale=log:color=magma:stop=12000:gain=3[sp];` +
    `[0:a]aformat=channel_layouts=mono,showwavespic=s=${CW}x${CH - 40}:colors=#5B9DFF@0.55[wv];` +
    `[sp][wv]overlay=format=auto[o]`, "-map", "[o]", "-frames:v", "1", png]);
  cells.push({ id, m, png });
}
// compose with ImageMagick: label + hit line
const rows = Math.ceil(cells.length / cols);
const parts = [];
for (const c of cells) {
  const x = Math.round((c.m.hit / c.m.dur) * CW);
  const peakDb = spawnSync("ffmpeg", ["-hide_banner", "-i", join(root, "sound/library", c.m.file), "-af", "volumedetect", "-f", "null", "-"], { encoding: "utf8" }).stderr || "";
  const pk = +(/max_volume:\s*(-?[\d.]+)/.exec(peakDb)?.[1] ?? -99);
  const cell = join(tmp, c.id + "-cell.png");
  execFileSync("magick", [c.png, "-background", "#0B0D12", "-gravity", "north", "-splice", "0x40",
    "-fill", "#5B9DFF", "-draw", `line ${x},40 ${x},${CH}`,
    "-fill", "#EDEFF5", "-font", join(root, "hyperframes/assets/fonts/JetBrainsMono-Regular.ttf"), "-pointsize", "15", "-gravity", "northwest", "-annotate", "+8+6", c.id,
    "-fill", "#8B93A7", "-pointsize", "12", "-annotate", "+8+24", `${c.m.cat} · ${c.m.dur.toFixed(2)}s · hit ${c.m.hit.toFixed(2)} · pk ${pk.toFixed(1)}`,
    ...(pk >= -0.5 ? ["-bordercolor", "#FF4D4D", "-border", "3"] : ["-bordercolor", "#2A1A3F", "-border", "3"]),
    cell]);
  parts.push(cell);
}
const out = args.out || join(outDir, `sheet${args.cat ? "-" + args.cat : ""}.png`);
execFileSync("magick", ["montage", ...parts, "-tile", `${cols}x${rows}`, "-geometry", "+4+4", "-background", "#0B0D12", out]);
rmSync(tmp, { recursive: true, force: true });

// audition page
const rel = (p) => relative(outDir, p).split("\\").join("/");
const html = `<!doctype html><meta charset="utf-8"><title>Sound library — audition</title>
<style>body{background:#0B0D12;color:#EDEFF5;font:15px Inter,system-ui,sans-serif;margin:32px;max-width:1100px}
h1{font-weight:600;font-size:26px}h2{color:#8B93A7;font:500 13px 'JetBrains Mono',monospace;margin:28px 0 8px;text-transform:lowercase}
.r{display:grid;grid-template-columns:200px 330px 1fr;gap:12px;align-items:center;padding:6px 0;border-bottom:1px solid #2A1A3F}
code{color:#5B9DFF;font:13px 'JetBrains Mono',monospace}.d{color:#8B93A7;font-size:13px}audio{width:320px;height:32px}</style>
<h1>Sound library — audition</h1><p class="d">${Object.keys(man.sounds).length} sounds · press play, judge in context with the clip renders.</p>
${[...new Set(Object.values(man.sounds).map((s) => s.cat))].map((cat) => `<h2>${cat}</h2>` + Object.entries(man.sounds).filter(([, s]) => s.cat === cat).map(([id, s]) =>
  `<div class="r"><code>${id}</code><audio controls preload="none" src="${rel(join(root, "sound/library", s.file))}"></audio><span class="d">${s.desc || ""} <em>(${s.source}, ${s.dur}s, hit ${s.hit}s)</em></span></div>`).join("")).join("")}`;
writeFileSync(join(outDir, "audition.html"), html);
console.log(out + "\n" + join(outDir, "audition.html"));
