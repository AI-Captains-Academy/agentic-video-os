#!/usr/bin/env node
// sync-check.mjs — prove sound lands on picture. Measures, never trusts.
//
//   node tools/sync-check.mjs <beats.json> <video-or-audio> [--tol=40] [--strip] [--frames=out/sync]
//
// 1. Audio: matched filter — each cue's own sound is cross-correlated against the delivered
//    audio near the cue time; the lag of best match is the sync error. Reports the offset in ms.
//    Pass if |offset| ≤ tol (default 40 ms ≈ 1 frame at 30 fps + ear tolerance).
// 2. Picture (with --strip): extracts the frame AT each cue time plus ±2 frames into a strip, so
//    you can SEE that the visual event (reveal, click, land) happens on the cue frame.
// Writes out/sync/<id>/report.txt and strip.jpg.

import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { SR, envelope, readAudio } from "../sound/scripts/lib/dsp.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const [bp, mp] = process.argv.slice(2).filter((a) => !a.startsWith("--"));
const args = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith("--")).map((a) => { const [k, v] = a.replace(/^--/, "").split("="); return [k, v ?? true]; }));
if (!bp || !mp) { console.error("usage: sync-check.mjs <beats.json> <video|audio> [--tol=40] [--strip]"); process.exit(2); }
const sheet = JSON.parse(readFileSync(resolve(bp), "utf8"));
const man = JSON.parse(readFileSync(join(root, "sound/library/manifest.json"), "utf8"));
const tol = +(args.tol ?? 40) / 1000;
const outDir = resolve(String(args.frames ?? join(root, "out/sync", sheet.id)));
mkdirSync(outDir, { recursive: true });

// If stems exist next to the file (stems/<base>.sfx.wav + .music.wav from mix.mjs --stems), check
// each cue against ITS bus: overlapping cues on different buses then can't mask each other.
const base = resolve(mp).replace(/\.(mp4|mov|webm|mkv|wav)$/i, "").replace(/\.mix$/, "");
const stemDir = join(dirname(base), "stems"), stemBase = base.split("/").pop();
const stemPaths = { sfx: join(stemDir, `${stemBase}.sfx.wav`), music: join(stemDir, `${stemBase}.music.wav`) };
const useStems = !args["no-stems"] && existsSync(stemPaths.sfx) && existsSync(stemPaths.music);

// Onset detection: rise in log energy (5 ms hops) relative to the recent floor (last 60 ms).
// Relative-to-floor catches a soft pop riding on a ringing sting, which a global gate misses.
const audio = readAudio(resolve(mp));
const { e, win } = envelope(audio, 0.005);
const le = Array.from(e, (v) => 20 * Math.log10(v + 1e-7));
const onsets = [];
const back = Math.round(0.06 / win), refr = Math.round(0.07 / win);
let last = -1e9;
for (let i = back; i < le.length - 1; i++) {
  let floor = Infinity; for (let k = i - back; k < i - 1; k++) floor = Math.min(floor, le[k]);
  const rise = le[i] - floor;
  if (rise > 6 && le[i] > -60 && le[i] >= le[i - 1] && i - last > refr) { onsets.push((i - 1) * win); last = i; }
}

// Matched-filter alignment: for each cue, cross-correlate the cue's OWN sound (a 90 ms window
// around its hit) against the delivered audio within ±200 ms of the cue time, at 12 kHz.
// This finds *that* sound even when other onsets are nearby. Onsets are the fallback.
const DS = 4, sr = SR / DS;
const mono = (b) => { const n = Math.floor(b.L.length / DS), m = new Float32Array(n); for (let i = 0; i < n; i++) { let s = 0; for (let k = 0; k < DS; k++) s += b.L[i * DS + k] + b.R[i * DS + k]; m[i] = s / (2 * DS); } return m; };
const A_MIX = mono(audio);
const A_BUS = useStems ? { sfx: mono(readAudio(stemPaths.sfx)), music: mono(readAudio(stemPaths.music)) } : null;
let A = A_MIX;
const tplCache = new Map();
function tpl(id) {
  if (tplCache.has(id)) return tplCache.get(id);
  const m = man.sounds[id], x = mono(readAudio(join(root, "sound/library", m.file)));
  const a = Math.max(0, Math.round((m.hit - 0.01) * sr)), b = Math.min(x.length, a + Math.round(0.09 * sr));
  const t = { x: x.slice(a, b), lead: (m.hit - a / sr) };
  tplCache.set(id, t); return t;
}
function align(id, tc, radius = 0.2) {
  const { x, lead } = tpl(id), n = x.length; if (n < 8) return null;
  let ex = 0; for (let i = 0; i < n; i++) ex += x[i] * x[i];
  const c0 = Math.round((tc - lead) * sr), R = Math.max(1, Math.round(radius * sr));
  let best = -1, bl = 0;
  for (let l = -R; l <= R; l++) {
    const o = c0 + l; if (o < 0 || o + n >= A.length) continue;
    let xy = 0, ey = 0; for (let i = 0; i < n; i++) { const y = A[o + i]; xy += x[i] * y; ey += y * y; }
    const r = xy / Math.sqrt(ex * ey + 1e-12);
    if (r > best) { best = r; bl = l; }
  }
  return { d: bl / sr, r: best };
}

const lines = [];
let pass = 0, fail = 0, skipped = 0;
const { resolveCues } = await import(join(root, "kit/dist/bk.mjs"));
const all = resolveCues(sheet.cues, man.variants || {});
const textureN = all.filter((c) => c.texture).length;
const timed = all.filter((c) => (c.sfx || c.sting) && !c.texture);
for (const [ci, c] of timed.entries()) {
  const id0 = c.sfx || c.sting; if (!id0) continue;
  // search radius: never reach a neighbouring cue (identical keystrokes would match each other)
  const gaps = [timed[ci - 1] ? c.t - timed[ci - 1].t : 1, timed[ci + 1] ? timed[ci + 1].t - c.t : 1];
  const radius = Math.min(0.2, 0.45 * Math.min(...gaps));
  const group = man.variants?.[id0];
  const cands = group || [id0];
  if (!man.sounds[cands[0]]) continue;
  const cat = man.sounds[cands[0]].cat;
  if (["ambience"].includes(cat)) { skipped++; lines.push(`  ~ ${c.id.padEnd(18)} ${c.t.toFixed(3).padStart(7)}s  ${id0} (bed — not checked)`); continue; }
  A = A_BUS ? (c.sting || man.sounds[cands[0]].kind === "sting" ? A_BUS.music : A_BUS.sfx) : A_MIX;
  let best = null, bid = id0;
  for (const id of cands) { const a = align(id, c.t, radius); if (a && (!best || a.r > best.r)) { best = a; bid = id; } }
  if (!best || best.r < 0.35) {
    // fallback: nearest onset
    let o = null; for (const x of onsets) if (o == null || Math.abs(x - c.t) < Math.abs(o - c.t)) o = x;
    const d = o == null ? Infinity : o - c.t, ok = Math.abs(d) <= tol;
    ok ? pass++ : fail++;
    lines.push(`  ${ok ? "✓" : "✗"} ${c.id.padEnd(18)} ${c.t.toFixed(3).padStart(7)}s  ${bid.padEnd(18)} onset-fallback  Δ ${isFinite(d) ? (d * 1000).toFixed(0).padStart(4) + " ms" : "—"}  (match r=${best ? best.r.toFixed(2) : "—"})`);
    continue;
  }
  const ok = Math.abs(best.d) <= tol;
  ok ? pass++ : fail++;
  lines.push(`  ${ok ? "✓" : "✗"} ${c.id.padEnd(18)} ${c.t.toFixed(3).padStart(7)}s  ${bid.padEnd(18)} matched  Δ ${(best.d * 1000).toFixed(0).padStart(4)} ms  r=${best.r.toFixed(2)}`);
}
const report = `sync-check ${sheet.id} · ${mp}${useStems ? " (per-bus stems)" : ""}\n  tolerance ±${(tol * 1000).toFixed(0)} ms · ${onsets.length} onsets detected · ${textureN} texture cues (keystrokes) not checked\n${lines.join("\n")}\n  ${pass} pass · ${fail} fail · ${skipped} swells (manual)\n`;
writeFileSync(join(outDir, "report.txt"), report);
console.log(report);

const hasMagick = spawnSync("magick", ["-version"]).status === 0;
const STRIP_FONT = join(root, "remotion/public/fonts/Inter-Medium.ttf");
if (args.strip && /\.(mp4|mov|webm|mkv)$/i.test(mp)) {
  const fps = sheet.fps || 30, tmp = join(outDir, ".f"); mkdirSync(tmp, { recursive: true });
  const picks = timed.slice(0, +(args.max ?? 12));
  const rowsImgs = [];
  picks.forEach((c, r) => {
    const row = [];
    for (const k of [-2, 0, 2]) {
      const t = Math.max(0, c.t + k / fps), f = join(tmp, `${r}_${k + 2}.jpg`);
      execFileSync("ffmpeg", ["-y", "-v", "error", "-ss", t.toFixed(4), "-i", resolve(mp), "-frames:v", "1", "-vf", "scale=384:-1", f]);
      row.push(f);
    }
    const rf = join(tmp, `row${r}.jpg`), label = `${c.id} @ ${c.t.toFixed(2)}s  (−2f · cue · +2f)  ${c.sfx || c.sting}`;
    if (hasMagick) {
      execFileSync("magick", [...row, "+append", "-background", "#0B0D12", "-gravity", "north", "-splice", "0x26", "-fill", "#5B9DFF", "-pointsize", "16", "-annotate", "+0+4", label, rf]);
    } else {
      // No ImageMagick: the same row with ffmpeg (hstack, a 26 px header, drawtext from a file to avoid escaping).
      const tf = join(tmp, `row${r}.txt`); writeFileSync(tf, label);
      execFileSync("ffmpeg", ["-y", "-v", "error", ...row.flatMap((f) => ["-i", f]), "-filter_complex",
        `[0][1][2]hstack=inputs=3,pad=iw:ih+26:0:26:color=0x0B0D12,drawtext=fontfile=${STRIP_FONT}:textfile=${tf}:x=(w-tw)/2:y=4:fontsize=16:fontcolor=0x5B9DFF`, rf]);
    }
    rowsImgs.push(rf);
  });
  if (hasMagick) execFileSync("magick", [...rowsImgs, "-append", join(outDir, "strip.jpg")]);
  else execFileSync("ffmpeg", ["-y", "-v", "error", ...rowsImgs.flatMap((f) => ["-i", f]), "-filter_complex",
    rowsImgs.length > 1 ? `vstack=inputs=${rowsImgs.length}` : "null", join(outDir, "strip.jpg")]);
  rmSync(tmp, { recursive: true, force: true });
  console.log("strip " + join(outDir, "strip.jpg"));
}
process.exit(fail ? 1 : 0);
