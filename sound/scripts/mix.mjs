#!/usr/bin/env node
// mix.mjs — beat sheet → sample-accurate sound mix, stems, and (optionally) a muxed video.
//
//   node sound/scripts/mix.mjs <beats.json> [--video=in.mp4] [--out=out/x.mp4] [--stems] [--lufs=-16]
//                                           [--bed=v-ambience-room] [--bed-db=-34] [--vo=vo.wav]
//
// What it does, per cue:
//   start = cue.t − manifest.hit      (the sound's impact lands EXACTLY on the visual event)
//   level = cue.gain + manifest.gain  (library is pre-normalized per category)
//   pan, rate (pitch), variant groups (e.g. "key" → key-1..6 chosen per cue, never the same twice)
// Stings duck the SFX bus by cue.duck dB (default 4) while they ring. With --vo, the whole
// SFX+music bus ducks under speech (sidechain), so b-roll SFX never fight the user's voice.
// Master: gentle bus compression → exact gain to target (default −16 LUFS integrated for a
// standalone b-roll clip; use −20 when it will sit UNDER a VO edit) → true-peak limit −1 dBTP.
//
// Outputs (next to --out, or out/mix/<id>/):
//   <id>.mix.wav            the full mix (48 k / 24-bit)
//   stems/<id>.sfx.wav       SFX bus only          (with --stems)
//   stems/<id>.music.wav     stings only           (with --stems)
//   <id>.cues.csv           cue list with resolved start times (for DaVinci markers / review)
//   <out>.mp4               video + mix, if --video given (video stream copied, no re-encode)

import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { SR, addStereo, dbToGain, lenSec, loudness, peak, rateShift, readAudio, scale, stereo, writeWav } from "./lib/dsp.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const ROOT = join(here, "..", "..");
const LIB = join(ROOT, "sound/library");
const args = Object.fromEntries(process.argv.slice(3).map((a) => { const [k, v] = a.replace(/^--/, "").split("="); return [k, v ?? true]; }));
const beatsPath = resolve(process.argv[2] || "");
if (!process.argv[2] || !existsSync(beatsPath)) { console.error("usage: mix.mjs <beats.json> [--video=in.mp4] [--out=out.mp4] [--stems] [--lufs=-16] [--vo=vo.wav]"); process.exit(2); }

const sheet = JSON.parse(readFileSync(beatsPath, "utf8"));
const man = JSON.parse(readFileSync(join(LIB, "manifest.json"), "utf8"));
const S = man.sounds, VAR = man.variants || {};
const dur = +(args.dur ?? sheet.duration);
const outVideo = args.out ? resolve(String(args.out)) : null;
const outDir = outVideo ? dirname(outVideo) : join(ROOT, "out/mix", sheet.id);
mkdirSync(outDir, { recursive: true });
const base = outVideo ? basename(outVideo).replace(/\.[^.]+$/, "") : sheet.id;

const cache = new Map();
const load = (id) => { if (!cache.has(id)) cache.set(id, readAudio(join(LIB, S[id].file))); return cache.get(id); };

const sfxBus = stereo(dur + 0.001), musBus = stereo(dur + 0.001);
const rows = [["cue", "t", "sound", "start", "hit", "gain_db", "bus", "note"]];
const errors = [];
const stingWindows = [];

// Variant groups ("key" → key-1..6) resolve through the SAME kit function the previews use.
const { resolveCues } = await import(join(ROOT, "kit/dist/bk.mjs"));
for (const c of resolveCues(sheet.cues, VAR)) {
  for (const kind of ["sfx", "sting"]) {
    const id = c[kind];
    if (!id) continue;
    const m = S[id];
    if (!m) { errors.push(`cue ${c.id}: unknown sound "${id}"`); continue; }
    let buf = load(id);
    const rate = c.rate ?? 1;
    if (rate !== 1) buf = rateShift(buf, rate);
    const hit = (m.hit || 0) / rate;
    const start = c.t - hit;
    let g = dbToGain((c.gain ?? 0) + (m.gain ?? 0));
    // equal-power pan by scaling channels
    const pan = Math.max(-1, Math.min(1, c.pan ?? 0));
    let src = buf;
    if (pan) { const a = (pan + 1) * Math.PI / 4; src = { L: buf.L.map((v) => v * Math.cos(a) * Math.SQRT2), R: buf.R.map((v) => v * Math.sin(a) * Math.SQRT2) }; }
    // a sound that would start before 0 is trimmed (its hit still lands on time)
    if (start < 0) { const o = Math.round(-start * SR); src = { L: src.L.slice(o), R: src.R.slice(o) }; }
    const bus = kind === "sting" || m.kind === "sting" ? musBus : sfxBus;
    addStereo(bus, src, Math.max(0, start), g);
    if (bus === musBus) stingWindows.push({ a: Math.max(0, start), b: Math.max(0, start) + lenSec(buf), duck: c.duck ?? 4 });
    rows.push([c.id, c.t.toFixed(3), id, start.toFixed(3), hit.toFixed(3), ((c.gain ?? 0) + (m.gain ?? 0)).toFixed(1), bus === musBus ? "music" : "sfx", (c.note || "").replace(/,/g, ";")]);
  }
}
if (errors.length) { for (const e of errors) console.error("ERROR:", e); process.exit(1); }

// Duck SFX under stings (smooth 60 ms ramps) — the sting is the moment; ticks get out of its way.
if (stingWindows.length) {
  const n = sfxBus.L.length, g = new Float32Array(n).fill(1), ramp = Math.round(0.06 * SR);
  for (const w of stingWindows) {
    const a = Math.round(w.a * SR), b = Math.round(Math.min(w.b, w.a + 2.5) * SR), d = dbToGain(-w.duck);
    for (let i = Math.max(0, a - ramp); i < Math.min(n, b + ramp); i++) {
      const k = i < a ? 1 - (a - i) / ramp : i > b ? 1 - (i - b) / ramp : 1;
      g[i] = Math.min(g[i], 1 - (1 - d) * Math.max(0, Math.min(1, k)));
    }
  }
  for (let i = 0; i < n; i++) { sfxBus.L[i] *= g[i]; sfxBus.R[i] *= g[i]; }
}

// Optional ambience bed (very low, fades in/out) so silence between hits never feels dead.
const bedId = args.bed === true ? "v-ambience-room" : args.bed;
if (bedId && S[bedId]) {
  const bed = load(bedId), bdb = +(args["bed-db"] ?? -10), n = sfxBus.L.length;
  const fade = Math.round(0.8 * SR);
  for (let i = 0; i < n; i++) {
    const j = i % bed.L.length, k = Math.min(1, i / fade, (n - i) / fade) * dbToGain(bdb);
    musBus.L[i] += bed.L[j] * k; musBus.R[i] += bed.R[j] * k;
  }
}

// Sum, with a short fade at the very end so a ringing sting never cuts off dead.
const mix = stereo(dur + 0.001);
addStereo(mix, sfxBus, 0, 1);
addStereo(mix, musBus, 0, 1);
{ const fo = Math.round(+(args.fadeout ?? 0.35) * SR), n = mix.L.length; for (let i = 0; i < fo && i < n; i++) { const k = i / fo; mix.L[n - 1 - i] *= k; mix.R[n - 1 - i] *= k; } }

// Write the raw sum (pre-scaled below 0 dBFS), then master it.
const tmpRaw = join(outDir, `${base}.raw.wav`);
const pk = peak(mix); if (pk > 0.98) scale(mix, 0.98 / pk);
writeWav(tmpRaw, mix, 24);
const target = +(args.lufs ?? -16);
const mixPath = join(outDir, `${base}.mix.wav`);

// Mastering, in two length-preserving passes (ffmpeg loudnorm is NOT used: in dynamic mode it
// silently drops the last ~100 ms of the file).
//   pass 1  glue compressor (+ VO sidechain duck and VO sum when --vo)   → tmp1
//   measure integrated loudness (ebur128)
//   pass 2  exact gain to the target + look-ahead peak limiter (−1.5 dBFS) → mix.wav
const comp = `acompressor=threshold=-18dB:ratio=2:attack=8:release=120:makeup=1`;
const tmp1 = join(outDir, `${base}.pass1.wav`);
if (args.vo) {
  const vo = resolve(String(args.vo));
  const fc = `[0:a]${comp}[bus];[1:a]aresample=48000,asplit=2[vo1][vo2];[bus][vo1]sidechaincompress=threshold=0.03:ratio=6:attack=15:release=250[ducked];[ducked][vo2]amix=inputs=2:normalize=0:duration=first[o]`;
  execFileSync("ffmpeg", ["-y", "-v", "error", "-i", tmpRaw, "-i", vo, "-filter_complex", fc, "-map", "[o]", "-ar", "48000", "-c:a", "pcm_f32le", "-t", String(dur), tmp1]);
} else {
  execFileSync("ffmpeg", ["-y", "-v", "error", "-i", tmpRaw, "-af", comp, "-ar", "48000", "-c:a", "pcm_f32le", "-t", String(dur), tmp1]);
}
const L1 = loudness(tmp1);
let gainDb = L1.lufs == null || !isFinite(L1.lufs) ? 0 : Math.max(-30, Math.min(30, target - L1.lufs));
// The limiter runs 4x oversampled (192 kHz) so it also catches inter-sample peaks, and its ceiling is
// −2 dBFS: the AAC encode in the mux adds up to ~0.5 dB, so the delivered mp4 stays at about −1.5 dBTP.
// (Measured 2026-10-16: a 48 kHz limiter at −1.5 dBFS gave −1.2 … −0.6 dBTP in the mp4.)
// Sparse clips (a few clicks) lose loudness in the limiter, so pass 2 repeats with make-up gain
// (max 3 extra passes, max +8 dB) until the result is within 0.4 LU of the target.
const limit = `aresample=192000,alimiter=limit=0.794:attack=2:release=60:level=0,aresample=48000`;
const master = (g) => execFileSync("ffmpeg", ["-y", "-v", "error", "-i", tmp1, "-af", `volume=${g.toFixed(2)}dB,${limit}`, "-ar", "48000", "-c:a", "pcm_s24le", "-t", String(dur), mixPath]);
master(gainDb);
for (let i = 0, extra = 0; i < 3; i++) {
  const Lm = loudness(mixPath);
  const short = Lm.lufs == null || !isFinite(Lm.lufs) ? 0 : target - Lm.lufs;
  if (short <= 0.4 || extra >= 8) break;
  const add = Math.min(short * 1.15, 8 - extra);
  extra += add; gainDb += add; master(gainDb);
}
execFileSync("rm", ["-f", tmp1]);
execFileSync("rm", ["-f", tmpRaw]);

if (args.stems) {
  const sd = join(outDir, "stems"); mkdirSync(sd, { recursive: true });
  writeWav(join(sd, `${base}.sfx.wav`), sfxBus, 24);
  writeWav(join(sd, `${base}.music.wav`), musBus, 24);
}
writeFileSync(join(outDir, `${base}.cues.csv`), rows.map((r) => r.join(",")).join("\n") + "\n");

const L = loudness(mixPath);
console.log(`mix   ${mixPath}\n      ${sheet.cues.length} cues · ${dur}s · ${L.lufs} LUFS · TP ${L.truePeak} dBFS (target ${target})`);

if (args.video) {
  const vin = resolve(String(args.video)), vout = outVideo || join(outDir, `${base}.mp4`);
  if (vin === vout) { console.error("refusing to overwrite the input video; pass a different --out"); process.exit(1); }
  // The VIDEO sets the length: never -shortest (it silently trims picture). Pad/trim audio to it.
  const vdur = +execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", vin], { encoding: "utf8" }).trim();
  if (Math.abs(vdur - dur) > 0.05) console.warn(`warn: video is ${vdur}s, beat sheet says ${dur}s — audio padded/trimmed to the video`);
  execFileSync("ffmpeg", ["-y", "-v", "error", "-i", vin, "-i", mixPath, "-map", "0:v:0", "-map", "1:a:0", "-c:v", "copy", "-af", "apad", "-t", String(vdur), "-c:a", "aac", "-b:a", "256k", "-movflags", "+faststart", vout]);
  const Lv = loudness(vout);
  console.log(`video ${vout}\n      after AAC: ${Lv.lufs} LUFS · TP ${Lv.truePeak} dBFS`);
}
