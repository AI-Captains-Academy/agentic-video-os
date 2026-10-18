#!/usr/bin/env node
// build-library.mjs — renders the synth recipes, ingests any Venice-generated raw files, and
// writes the normalized library + manifest.json that every other tool reads.
//
//   node sound/scripts/build-library.mjs            # synth + ingest everything
//   node sound/scripts/build-library.mjs --only=tick,pop
//   node sound/scripts/build-library.mjs --synth-only
//
// Output:  sound/library/<id>.wav   (48 kHz / 24-bit stereo, leading silence trimmed, DC-blocked)
//          sound/library/manifest.json
// Levels:  every one-shot is normalized to a per-category TARGET (max 50 ms RMS, dBFS) so a cue
//          with gain 0 lands at a sensible level in the mix. Stings target a LUFS-ish level instead.
// Hit:     seconds from file start to the moment that syncs with the visual (onset / peak / fixed).

import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, dirname, extname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { dbToGain, dcBlock, edgeFade, firstSound, hitPoint, lenSec, maxRmsDb, peak, readAudio, scale, sliceFrom, trimTail, writeWav } from "./lib/dsp.mjs";
import { RECIPES, VARIANTS } from "./synth.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const SOUND = join(here, "..");
const LIB = join(SOUND, "library");
const RAW = join(SOUND, "raw"); // Venice downloads land here (gitignored? no — small, tracked)
const SPECS = join(SOUND, "specs", "venice.json");
mkdirSync(LIB, { recursive: true });

const args = Object.fromEntries(process.argv.slice(2).map((a) => { const [k, v] = a.replace(/^--/, "").split("="); return [k, v ?? true]; }));
const only = args.only ? new Set(String(args.only).split(",")) : null;

// Per-category level targets (max 50 ms RMS, dBFS). Tuned so the loudest category (impacts)
// sits ~6 dB under a -14 LUFS VO, and tiny UI ticks stay felt-not-heard.
const TARGET = { ui: -24, pop: -22, whoosh: -24, impact: -17, riser: -21, sparkle: -25, sting: -19, ambience: -30, foley: -24 };
const PEAK_CEIL = -1.0; // dBFS, absolute
// Per-category peak caps. Short transients (a 3 ms tick) have little RMS, so an RMS target alone
// pushes their peaks too hot. The cap wins when it is lower.
const PEAK_CAP = { ui: -9, pop: -10, sparkle: -10, whoosh: -8, impact: -3, riser: -6, sting: -3, ambience: -12, foley: -9 };

const manPath = join(LIB, "manifest.json");
const old = existsSync(manPath) ? JSON.parse(readFileSync(manPath, "utf8")) : { sounds: {} };
const sounds = { ...(old.sounds || {}) };

function finish(id, buf, meta) {
  buf = dcBlock(buf);
  // trim leading silence (keep 4 ms pre-roll), measure hit, trim tail, level, edge-fade
  const lead = Math.max(0, firstSound(buf, -54) - 0.004);
  buf = sliceFrom(buf, lead);
  let hit = typeof meta.hit === "number" ? Math.max(0, meta.hit - lead) : hitPoint(buf, meta.hit || "onset");
  buf = trimTail(buf, -64, 40);
  const target = meta.target ?? TARGET[meta.cat] ?? -24;
  const cur = maxRmsDb(buf);
  let g = dbToGain(target - cur);
  const cap = Math.min(PEAK_CEIL, meta.peakCap ?? PEAK_CAP[meta.cat] ?? PEAK_CEIL);
  const pk = peak(buf) * g;
  if (pk > dbToGain(cap)) g *= dbToGain(cap) / pk; // never clip, never spike
  scale(buf, g);
  buf = edgeFade(buf, 0.5, 12);
  const file = `${id}.wav`;
  writeWav(join(LIB, file), buf, 24);
  const dur = +lenSec(buf).toFixed(3);
  sounds[id] = {
    file, kind: meta.cat === "sting" ? "sting" : "sfx", cat: meta.cat, hit: +hit.toFixed(3), dur,
    gain: 0, level: +maxRmsDb(buf).toFixed(1), source: meta.source, desc: meta.desc, ...(meta.prompt ? { prompt: meta.prompt } : {}),
    ...(meta.license ? { license: meta.license } : {}), ...(meta.attribution ? { attribution: meta.attribution } : {}),
  };
  if (meta.cat === "sting" && dur > 5.05) console.warn(`warn: sting ${id} is ${dur}s (> 5 s) — trim the recipe`);
  console.log(`${id.padEnd(22)} ${meta.source.padEnd(7)} ${meta.cat.padEnd(8)} dur ${dur.toFixed(2)}s  hit ${hit.toFixed(3)}s  lvl ${sounds[id].level} dB`);
}

// 1) synth recipes
if (args["venice-only"] == null && args["raw-only"] == null) {
  for (const [id, r] of Object.entries(RECIPES)) {
    if (only && !only.has(id)) continue;
    finish(id, r.make(), { cat: r.cat, hit: r.hit, desc: r.desc, source: "synth" });
  }
}

// 2) Raw downloads (sound/raw/<id>.<ext>) described in specs/venice.json and specs/openverse.json
if (!args["synth-only"] && existsSync(RAW)) {
  const specFiles = [["venice", join(SOUND, "specs", "venice.json")], ["openverse", join(SOUND, "specs", "openverse.json")]];
  const byId = {};
  for (const [source, sf] of specFiles) {
    if (!existsSync(sf)) continue;
    for (const s of JSON.parse(readFileSync(sf, "utf8")).items) byId[s.id] = { ...s, source };
  }
  for (const f of readdirSync(RAW).filter((x) => /\.(mp3|wav|m4a|aac|flac|ogg)$/i.test(x))) {
    const id = basename(f, extname(f));
    if (only && !only.has(id)) continue;
    const s = byId[id];
    if (!s) { console.warn(`skip raw ${f}: no spec in venice.json or openverse.json`); continue; }
    let buf = readAudio(join(RAW, f));
    if (s.maxDur && lenSec(buf) > s.maxDur) buf = { L: buf.L.slice(0, Math.round(s.maxDur * 48000)), R: buf.R.slice(0, Math.round(s.maxDur * 48000)) };
    finish(id, buf, { cat: s.cat, hit: s.hit ?? "onset", desc: s.desc, source: s.source, prompt: s.prompt, license: s.license, attribution: s.attribution });
  }
}

const manifest = {
  version: 1,
  note: "Generated by sound/scripts/build-library.mjs. hit = seconds into the file that syncs with the visual. level = max 50 ms RMS (dBFS). gain = extra trim (dB) applied by every mixer.",
  sampleRate: 48000,
  variants: VARIANTS,
  sounds: Object.fromEntries(Object.entries(sounds).sort(([a], [b]) => a.localeCompare(b))),
};
writeFileSync(manPath, JSON.stringify(manifest, null, 2) + "\n");
console.log(`\n${Object.keys(manifest.sounds).length} sounds → ${manPath}`);
